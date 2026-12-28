// Encontrar un sitio en cualquier parte: índice mundial de palabras, parejas de palabras corrientes y cuándo se da por seguro el primero
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { SHARD, writePack } from '../../../tools/atlas/paquete.ts';
import type { AtlasPlace } from '../../src/atlas/format.ts';
import { decodePairs, encodePairs, pairsOf, pairWords } from '../../src/atlas/pairs.ts';
import { AtlasFile, fromBuffer, type ByteSource } from '../../src/atlas/reader.ts';
import { AtlasSet } from '../../src/atlas/set.ts';
import { decodeWords, encodeWords, level, WorldWords } from '../../src/atlas/worldwords.ts';
import { ranked, runSearch, type Env, type TailPlace } from '../../src/search/engine.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import { inRegion, regionNamed, WorldRegions } from '../../src/search/regions.ts';
import { tokens } from '../../src/search/text.ts';
import type { Place } from '../../src/types.ts';
import type { LngLat } from '../../src/util/geo.ts';

const MADRID: LngLat = [-3.7038, 40.4168], root = new URL('../../..', import.meta.url).pathname, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mundo-'));
const place = (id: string, name: string, at: LngLat, cat = 'amenity:restaurant', o: Partial<AtlasPlace> = {}): AtlasPlace => ({ id, name, at, cat, q: 60, state: 'confirmado', date: 202611, src: 1, ...o });
const pack = (cc: string, places: AtlasPlace[]) => { const f = path.join(dir, `lugares-${cc.toLowerCase()}-x.atl`); writePack(f, { cc, name: cc, version: '2026-12-28', data: {}, places, munis: [], license: 'ODbL' }); return f; };
const run = (tool: string, ...a: string[]) => execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', path.join(root, 'tools/atlas', tool), ...a], { encoding: 'utf8' });

// Italia: 1.600 «Pizzeria» conocidas y 1.600 «Michele» conocidos dejan fuera del índice al de Nápoles, que no es famoso
const NAPLES: LngLat = [14.2633, 40.8497];
const italy = [
  ...Array.from({ length: SHARD + 200 }, (_, i) => place(`n${i}`, `Pizzeria Uno${i}`, [9 + (i % 40) * 0.05, 44 + Math.floor(i / 40) * 0.02], 'amenity:restaurant', { q: 95, imp: 0.2 })),
  ...Array.from({ length: SHARD + 200 }, (_, i) => place(`w${i}`, `Michele Due${i}`, [12 + (i % 40) * 0.02, 41.5 + Math.floor(i / 40) * 0.02], 'shop:clothes', { q: 95, imp: 0.2 })),
  place('n99001', 'Pizzeria Michele', NAPLES, 'amenity:restaurant', { town: 'Nápoles' }),
  place('n99002', 'Trattoria Zì Teresa', [14.25, 40.83], 'amenity:restaurant', { town: 'Nápoles' }),
];
const spain = [place('n1', 'Bar Michele', [-3.7, 40.42], 'amenity:bar', { town: 'Madrid' }), place('n2', 'Arlequino', [-3.69, 40.42], 'amenity:ice_cream', { town: 'Madrid' }), place('n3', 'Arlequino', [-3.72, 40.43], 'amenity:restaurant', { town: 'Madrid' }), place('n4', 'Casa Rufo', [-3.71, 40.41], 'amenity:restaurant', { town: 'Madrid' })];
const files: Record<string, string> = { IT: pack('IT', italy), ES: pack('ES', spain) };
let read = 0;
const source = (f: string): ByteSource => { const b = new Uint8Array(fs.readFileSync(f)), s = fromBuffer(b); return { read: (o, l, x) => { read += l; return s.read(o, l, x); } }; };
for (const cc of ['IT', 'ES']) run('palabras.ts', files[cc], path.join(dir, `palabras-${cc.toLowerCase()}.gz`));
const atw = path.join(dir, 'palabras.atw'); run('palabras-unir.ts', dir, atw, 'prueba');
const world = () => new WorldWords(source(atw)), set = () => new AtlasSet(async (cc) => (files[cc] ? { cc, ver: 'x', file: new AtlasFile(source(files[cc])) } : null));
const towns = new Gazetteer({ n: ['Madrid', 'Nápoles|Napoli'], x: [-3704, 14268], y: [40417, 40852], c: 'ES IT', p: [3300, 960], l: [300, 250] });
const env = (o: Partial<Env> = {}): Env => ({ get: async () => { throw new Error('sin red'); }, online: () => true, atlas: set(), towns: async () => towns, nominatimTurn: async () => {}, ...o });

test('índice mundial: lo escrito se lee igual, con cuántos sitios hay por potencias de dos', () => {
  const l = [{ w: 'crep', at: [[0, 1], [3, 9]] as [number, number][] }, { w: 'crepes', at: [[3, 400]] as [number, number][] }, { w: 'lion', at: [[0, 1], [3, 9]] as [number, number][] }];
  assert.deepEqual([...decodeWords(encodeWords(l))], [['crep', [[0, 1], [3, 8]]], ['crepes', [[3, 256]]], ['lion', [[0, 1], [3, 8]]]]);
  assert.deepEqual([1, 2, 3, 4, 1023, 1024].map(level), [0, 1, 1, 2, 9, 10]);
});
test('índice mundial: dice en qué países hay sitios con esas palabras, y la que nadie lleva no descarta a ninguno', async () => {
  const w = world();
  assert.deepEqual([...(await w.of(['teresa', 'michele', 'nadie'])).entries()], [['teresa', [['IT', 1]]], ['michele', [['ES', 1], ['IT', 1024]]]]);
  assert.deepEqual((await w.countries(['pizzeria', 'michele'], new Set())).map((c) => [c.cc, c.hits]), [['IT', 2]]);
  assert.deepEqual((await w.countries(['trattoria', 'xqzt', 'teresa'], new Set(['ES']))).map((c) => c.cc), ['IT']);
  assert.deepEqual(await w.countries(['de', '12', 'x'], new Set()), []);
  // Japonés, coreano o tailandés: lo dice la letra (aquí no hay paquetes de esos países)
  assert.deepEqual(await w.countries(['東京タワー'], new Set()), []);
});
test('búsqueda: un restaurante de Nápoles sale desde Madrid sin ningún buscador ajeno', async () => {
  const r = await runSearch(env({ words: async () => world() }), 'Trattoria Zi Teresa', { near: MADRID, deep: true });
  assert.equal(r.hits[0]?.name, 'Trattoria Zì Teresa'); assert.equal(r.sure, true);
  const no = await runSearch(env(), 'Trattoria Zi Teresa', { near: MADRID, deep: true }); assert.ok(!no.hits.some((h) => h.name === 'Trattoria Zì Teresa'), 'sin el índice no debería salir');
});
test('búsqueda: escribiendo no se abren paquetes de otros países; al pulsar Buscar, sí', async () => {
  let asked = 0; const w = world(), words = async () => ({ countries: (...a: Parameters<WorldWords['countries']>) => { asked++; return w.countries(...a); } });
  await runSearch(env({ words }), 'Trattoria Zi Teresa', { near: MADRID }); assert.equal(asked, 0);
  await runSearch(env({ words }), 'Casa Rufo', { near: MADRID, deep: true }); assert.equal(asked, 0, 'el de aquí es seguro: no hace falta mirar fuera');
  await runSearch(env({ words }), 'Trattoria Zi Teresa', { near: MADRID, deep: true }); assert.equal(asked, 1);
});

test('parejas: ida y vuelta, y solo dos a dos', () => {
  assert.deepEqual(pairsOf(pairWords('L\'Antica Pizzeria da Michele 3')).length, 6, 'lantica, pizzeria, da y michele: «3» no cuenta');
  const l = [{ k: 'da michele', c: [3, 9, 40] }, { k: 'da pizzeria', c: [9] }]; assert.deepEqual([...decodePairs(encodePairs(l))], [['da michele', [3, 9, 40]], ['da pizzeria', [9]]]);
  assert.throws(() => decodePairs({ w: ['0a'], c: [] }), /dañado/);
});
test('un nombre hecho de palabras corrientes, que no cabe en la lista de ninguna, se encuentra por la pareja', async () => {
  const f = new AtlasFile(source(files.IT)), d = await f.dir();
  const rows = (await Promise.all((d.names?.p ?? []).map((_, i) => f.shard(i)))).flatMap((s) => s.rows); assert.ok(!rows.some((r) => r.name === 'Pizzeria Michele'), 'la prueba no sirve: está en el índice');
  assert.equal((await f.pairCells(['pizzeria', 'michele'])).length, 1); assert.deepEqual(await f.pairCells(['pizzeria']), []); assert.deepEqual(await f.pairCells(['pizzeria', 'cordoba']), []);
  const r = await set().byName(tokens('pizzeria michele'), { ccs: ['IT'] }); assert.equal(r.places[0]?.name, 'Pizzeria Michele');
  const far = await runSearch(env({ words: async () => world() }), 'Pizzeria Michele Napoles', { near: MADRID, deep: true }); assert.deepEqual([far.hits[0]?.name, far.place?.cc, far.sure], ['Pizzeria Michele', 'IT', true]);
});
test('parejas añadidas a un paquete ya publicado: lo demás no cambia', async () => {
  // Un paquete como los de la RC3, sin la sección
  const old = path.join(dir, 'viejo.atl'), out = path.join(dir, 'nuevo.atl'), b = fs.readFileSync(files.IT), { gunzipSync, gzipSync } = await import('node:zlib');
  const n = b.readUInt32LE(8), j = JSON.parse(gunzipSync(b.subarray(12, 12 + n)).toString()), pairs = j.pairs; delete j.pairs;
  const h = gzipSync(JSON.stringify(j)), head = Buffer.from(b.subarray(0, 12)); head.writeUInt32LE(h.length, 8);
  fs.writeFileSync(old, Buffer.concat([head, h, b.subarray(12 + n, 12 + n + pairs.off)]));
  assert.match(run('parejas.ts', old, out, '2026-12-28b'), /IT: 1 de \d+ fuera/);
  const f = new AtlasFile(source(out)), d = await f.dir(); assert.equal(d.version, '2026-12-28b'); assert.equal(d.n, italy.length);
  const [c] = await f.pairCells(['michele', 'pizzeria']); assert.ok((await f.cells(c.layer, [c.i])).some((p) => p.name === 'Pizzeria Michele'));
  assert.equal((await f.byName(['teresa'])).rows[0].name, 'Trattoria Zì Teresa');
});

// --- cuándo se da por seguro -------------------------------------------------------------------------------------------------
const hit = (name: string, km: number, o: Partial<Place> = {}): Place => ({ id: `${name}${km}`, name, at: [MADRID[0] + km / 84.8, MADRID[1]], kind: 'Restaurante', icon: 'restaurant', src: ['atlas', 'osm'], conf: 0.9, ...o });
const ask = (q: string, l: Place[], tail?: TailPlace, address = false) => { const r = ranked(tokens(q), q, [l], MADRID, tail, address); return [r.hits[0]?.id, r.sure, r.why]; };
test('seguro: el nombre exacto y único; con dos iguales en la misma ciudad, no se sabe cuál', () => {
  assert.deepEqual(ask('Casa Rufo', [hit('Casa Rufo', 2), hit('Casa Rufino', 1)]), ['Casa Rufo2', true, undefined]);
  assert.deepEqual(ask('Arlequino', [hit('Arlequino', 2), hit('Arlequino', 3)]), ['Arlequino2', false, 'varios']);
  assert.deepEqual(ask('Arlequino', [hit('Arlequino', 2), hit('Arlequino', 400)]), ['Arlequino2', true, undefined], 'el de aquí al lado, y no el de otra provincia');
  assert.deepEqual(ask('Alhambra', [hit('Alhambra', 2), hit('Alhambra', 360, { kind: 'Palacio', imp: 0.95 })]), ['Alhambra360', true, undefined], 'la conocida');
});
test('seguro: lo que solo se parece no se da por bueno', () => {
  assert.deepEqual(ask('Cuatrecasas Abogados', [hit('Elia Cuatrecasas Abogados', 500)]).slice(1), [false, 'parecido'], 'le sobra una palabra y está a 500 km');
  assert.equal(ask('Mercadona', [hit('Mercado de Abastos', 1)])[1], false, '«Mercadona» no es «mercado»');
  assert.equal(ask('Kiosko Rosalia', [hit('Quiosco Rosaura', 1)])[1], false);
  assert.deepEqual(ask('Parque Nacional de Yelowstone', [hit('Parque Nacional Yellowstone', 8000, { kind: 'Parque', imp: 0.9 })]).slice(1), [true, undefined], 'una errata en algo muy conocido');
});
test('seguro: una dirección sin su portal, o un nombre lejos de la población escrita, no', () => {
  const st = (name: string, km: number, kind = 'Dirección') => hit(name, km, { kind, address: `${name}, Madrid` });
  assert.deepEqual(ask('Calle Huesca 19', [st('Calle Huesca 19', 3)], undefined, true).slice(1), [true, undefined]);
  assert.deepEqual(ask('Calle Huesca 19', [st('Calle Huesca', 3, 'Calle')], undefined, true).slice(1), [false, 'portal']);
  const leon: TailPlace = { name: 'León', at: [-5.5667, 42.5994], cc: 'ES', town: true, strong: true, r: 6000 };
  assert.equal(ask('Mezquita de León', [hit('Mezquita', 2)], leon)[1], false);
});

// --- regiones y países detrás del nombre (con el nomenclátor y las regiones de verdad) -----------------------------------------
const json = (f: string) => JSON.parse(fs.readFileSync(path.join(root, 'web/public', f), 'utf8')), W = new WorldRegions(json('regiones.json')), G = new Gazetteer(json('ciudades.json'), W);
const tail = (t: string) => { const x = G.tail(t, MADRID, 'ES'); return x && [x.head, x.town.name, x.town.cc, !!x.town.whole]; };
test('regiones: por cualquiera de sus nombres, y la de un país primero', () => {
  assert.deepEqual(['Toscana', 'Bayern', 'Florida', 'Normandía', 'Braga', 'Kyoto'].map((n) => W.named(n)[0]?.cc), ['IT', 'DE', 'US', 'FR', 'PT', 'JP']);
  assert.equal(W.named('Amazonas', 'PE')[0].cc, 'PE'); assert.equal(W.named('Cuartoscuro').length, 0);
  assert.ok(inRegion(W.named('Toscana')[0], [11.25, 43.77]) && !inRegion(W.named('Toscana')[0], [12.48, 41.9]));
  assert.ok(inRegion(regionNamed('Gipuzkoa')!, [-1.984, 43.322]), 'San Sebastián, en la orilla');
});
test('«Springfield, Illinois», «Petra, Illes Balears», «León, México»: la región o el país dicen cuál', () => {
  assert.deepEqual(tail('Springfield, Illinois'), ['Springfield', 'Illinois', 'US', true]);
  assert.deepEqual(tail('Austin TX'), ['Austin', 'Texas', 'US', true]);
  assert.deepEqual(tail('Petra, Illes Balears')?.slice(0, 1), ['Petra']);
  assert.deepEqual(tail('León, México'), ['León', 'México', 'MX', true]);
  assert.deepEqual(tail('Benamaurel, Granada'), ['Benamaurel', 'Granada', 'ES', true]);
  // Con la población dentro de la región, la población
  assert.deepEqual(tail('Museo Guggenheim Bilbao, Bizkaia'), ['Museo Guggenheim', 'Bilbao', 'ES', false]);
  assert.deepEqual(tail('Hotel Ritz París, Francia'), ['Hotel Ritz', 'París', 'FR', false]);
});
test('regiones: el nombre de un negocio que acaba en una no es una dirección', () => {
  for (const t of ['Restaurante México', 'Bar Francia', 'Hotel Portugal']) assert.equal(tail(t), null, t);
  assert.deepEqual(tail('Centro de Salud Prosperidad Madrid'), ['Centro de Salud Prosperidad', 'Madrid', 'ES', false], 'Madrid es la ciudad, y Prosperidad, uno de sus barrios');
  assert.notEqual(tail('Hotel Florida')?.[2], 'US');
});
test('búsqueda en una región: el de dentro gana al que se llama igual fuera', async () => {
  const files2: Record<string, string> = { ES: pack('E2', [place('n1', 'Ermita de San Roque', [-3.43, 40.14], 'historic:church', { imp: 0.14 }), place('n2', 'Ermita de San Roque', [-2.67, 42.85], 'historic:church')]) };
  const e = env({ towns: async () => G, atlas: new AtlasSet(async (cc) => (files2[cc] ? { cc, ver: 'x', file: new AtlasFile(source(files2[cc])) } : null)) });
  const r = await runSearch(e, 'Ermita de San Roque, Álava', { near: MADRID, deep: true });
  assert.deepEqual([r.hits[0].at[1], r.sure, r.place?.name, r.hits[1]?.away], [42.85, true, 'Álava', { town: 'Álava', km: 0 }]);
});
