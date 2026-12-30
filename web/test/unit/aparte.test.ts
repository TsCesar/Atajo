// El buscador en su propio hilo: lo mismo que aquí, cancelar corta lo que se está leyendo y, si se cae, no se queda esperando
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { writePack } from '../../../tools/atlas/paquete.ts';
import type { AtlasPlace } from '../../src/atlas/format.ts';
import { AtlasFile, fromBuffer, type ByteSource } from '../../src/atlas/reader.ts';
import { AtlasSet } from '../../src/atlas/set.ts';
import { runSearch, type Env, type Progress } from '../../src/search/engine.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import { WorldRegions } from '../../src/search/regions.ts';
import { connect, serve, type Host, type Port } from '../../src/search/remote.ts';
import type { LngLat } from '../../src/util/geo.ts';

const MADRID: LngLat = [-3.7038, 40.4168], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aparte-')), text = (f: string) => fs.readFileSync(new URL(`../../public/${f}`, import.meta.url), 'utf8');
const place = (id: string, name: string, at: LngLat, cat: string, town: string): AtlasPlace => ({ id, name, at, cat, q: 80, state: 'confirmado', date: 202612, src: 1, town });
const file = path.join(dir, 'lugares-es-x.atl');
writePack(file, { cc: 'ES', name: 'España', version: '2026-12-28', data: {}, munis: [], license: 'ODbL', places: [
  place('n1', 'Karting Norte', [-3.72, 40.45], 'leisure:karting', 'Madrid'), place('n2', 'Farmacia Tello', [-3.7, 40.42], 'amenity:pharmacy', 'Madrid'), place('n3', 'Casa Rufo', [-5.57, 42.6], 'amenity:restaurant', 'León'),
  ...Array.from({ length: 300 }, (_, i) => place(`b${i}`, `Bar ${i}`, [-3.7 + i * 1e-3, 40.4], 'amenity:bar', 'Madrid')),
] });
const bytes = new Uint8Array(fs.readFileSync(file)), source: ByteSource = { read: async (o, l) => fromBuffer(bytes.slice()).read(o, l) };
const cut: string[] = [];
const host = (o: Partial<Host> = {}): Host => ({
  get: async () => { throw Object.assign(new Error('http 503'), { kind: 'http', status: 503 }); },
  locate: async (cc) => (cc === 'ES' ? { key: 'es', ver: 'x' } : null), source: (k) => (k === 'es' ? source : null), words: async () => null,
  towns: async () => ({ towns: text('ciudades.json'), regions: text('regiones.json') }), offline: async () => [], known: async () => [], found: () => {}, turn: async () => {}, overpass: async () => [], ...o,
});
const ports: MessagePort[] = [];
const pair = (h: Host) => { const { port1, port2 } = new MessageChannel(); ports.push(port1, port2); const r = connect(port1 as unknown as Port, h); serve(port2 as unknown as Port); return r; };
after(() => { for (const p of ports) p.close(); });
const go = (r: ReturnType<typeof pair>, q: string, o: { signal?: AbortSignal; deep?: boolean; online?: boolean } = {}, on: (p: Progress) => void = () => {}) => r.run(q, { near: MADRID, deep: o.deep ?? true, signal: o.signal ?? new AbortController().signal, online: o.online ?? true, offline: false }, on);

test('aparte: da lo mismo que buscando en la interfaz, y avisa según llega', async () => {
  const G = new Gazetteer(JSON.parse(text('ciudades.json')), new WorldRegions(JSON.parse(text('regiones.json'))));
  const env: Env = { get: host().get, online: () => true, atlas: new AtlasSet(async (cc) => (cc === 'ES' ? { cc, ver: 'x', file: new AtlasFile(source) } : null)), towns: async () => G, nominatimTurn: async () => {}, overpass: async () => [], words: async () => null, known: async () => [] };
  const r = pair(host()), seen: Progress[] = [];
  for (const q of ['Karting Norte', 'Farmacia Tello Madrid', 'Casa Rufo León', 'nada que exista aqui']) {
    const a = await go(r, q, {}, (p) => seen.push(p)), b = await runSearch(env, q, { near: MADRID, deep: true });
    assert.deepEqual(a.hits.map((p) => [p.name, p.quality]), b.hits.map((p) => [p.name, p.quality]), q);
    assert.deepEqual([a.sure, a.why, a.place?.name, a.done], [b.sure, b.why, b.place?.name, true], q);
  }
  assert.ok(seen.some((p) => p.hits.length > 0)); assert.equal(r.ready, true);
});
test('aparte: cancelar contesta en el momento y corta lo que se estaba leyendo', async () => {
  let started = () => {}; const reading = new Promise<void>((ok) => { started = ok; });
  const slow: ByteSource = { read: (_o, _l, s) => new Promise((_ok, no) => { started(); s?.addEventListener('abort', () => { cut.push('corte'); no(new DOMException('x', 'AbortError')); }); }) };
  const r = pair(host({ source: () => slow })), ctl = new AbortController(), p = go(r, 'Karting Norte', { signal: ctl.signal });
  await reading; const t = Date.now(); ctl.abort();
  const x = await p; assert.ok(Date.now() - t < 50); assert.deepEqual(x.hits, []);
  await new Promise((ok) => setTimeout(ok, 60)); assert.ok(cut.length > 0, 'la lectura a medias se corta');
});
test('aparte: los fallos de un servicio llegan con su motivo, y si se cae no se queda esperando', async () => {
  const r = pair(host()), a = await go(r, 'Karting Norte'); assert.ok(a.failed.includes('osm')); assert.equal(a.hits[0].name, 'Karting Norte');
  const never = pair(host({ locate: () => new Promise(() => {}) })), p = go(never, 'Karting Norte').then(() => 'bien', (e) => e.kind);
  setTimeout(() => never.close(), 30); assert.equal(await p, 'aparte');
});
test('aparte: sin conexión busca en lo descargado', async () => {
  const r = pair(host()), a = await go(r, 'Farmacia Tello', { online: false }); assert.deepEqual([a.hits[0].name, a.failed], ['Farmacia Tello', []]);
});
test('aparte: si la pantalla necesita el procesador, lo que prepara para la primera búsqueda se deja para después; lo que se pide, no', async () => {
  let loads = 0; const files = host().towns, r = pair(host({ towns: () => { loads++; return files(); } }));
  r.hush(60000); await new Promise((ok) => setTimeout(ok, 150)); assert.equal(loads, 0);
  assert.equal((await go(r, 'Karting Norte')).hits[0].name, 'Karting Norte'); assert.equal(loads, 1);
  let after = 0; pair(host({ towns: () => { after++; return files(); } })); await new Promise((ok) => setTimeout(ok, 150)); assert.equal(after, 1);
});
