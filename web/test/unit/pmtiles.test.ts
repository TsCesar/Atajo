import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import { PMTiles } from 'pmtiles';
import { joinTiles } from '../../src/offline/mvt.ts';
import { covered, landsIn, mapsFor, regionTile, setOpener } from '../../src/offline/pmtiles.ts';
import type { RegionManifest } from '../../src/offline/regions.ts';

// Fichero de prueba con dos teselas (z0 y z10 sobre León), hecho con el escritor de PMTiles de Python
const buf = fs.readFileSync(path.join(import.meta.dirname, '../fixtures/mapa-mini.pmtiles'));
const source = { getKey: () => 'mini', getBytes: async (offset: number, length: number) => ({ data: buf.buffer.slice(buf.byteOffset + offset, buf.byteOffset + offset + length) }) };
setOpener(() => new PMTiles(source));
const reg = (id: string, bbox: RegionManifest['bbox'], map = true): RegionManifest => ({ format: 1, id, name: id, kind: 'mapa', version: '2026-12-22', bbox, modes: [], counts: {}, files: map ? { 'map.pmtiles': { size: buf.length, sha256: '0'.repeat(64) } } : {}, attribution: '' });

test('mapa descargado: la tesela sale del fichero de la región', async () => {
  const l = [reg('mapa-castilla-y-leon', [-7.1, 40.0, -1.7, 43.3])];
  const t = await regionTile(l, 10, 496, 377);
  assert.equal(new TextDecoder().decode(t!.b), 'tesela-leon');
});

test('fuera de la región o sin esa tesela: se sigue con la red (null)', async () => {
  const l = [reg('mapa-castilla-y-leon', [-7.1, 40.0, -1.7, 43.3])];
  assert.equal(await regionTile(l, 10, 10, 10), null); // otra parte del mundo
  assert.equal(await regionTile(l, 10, 497, 377), null); // dentro del recuadro, pero sin tesela
  assert.equal(await regionTile([reg('leon', [-7.1, 42.0, -4.7, 43.3], false)], 10, 496, 377), null); // paquete sin mapa
});

test('con varias regiones, primero la más pequeña que toca la tesela', () => {
  const big = reg('mapa-espana', [-18, 27, 5, 44]), small = reg('mapa-castilla-y-leon', [-7.1, 40.0, -1.7, 43.3]), other = reg('mapa-cataluna', [0.1, 40.5, 3.4, 42.9]);
  assert.deepEqual(mapsFor([big, other, small], 10, 496, 377).map((r) => r.id), ['mapa-castilla-y-leon', 'mapa-espana']);
});

// --- fronteras: la tesela 12/1972/1521 de verdad, como viene en el mapa de Zamora y en el de Braganza ---------------------------------
const req = createRequire(import.meta.url), { VectorTile } = req('@mapbox/vector-tile'), pbf = req('pbf'), Pbf = pbf.default ?? pbf.PbfReader ?? pbf;
const tile = (cc: string) => { const b = zlib.gunzipSync(fs.readFileSync(path.join(import.meta.dirname, `../fixtures/frontera-${cc}.mvt.gz`))); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; };
/** Todo lo que trae una tesela: capa, dibujo y etiquetas. */
const read = (b: ArrayBuffer): { l: string; g: string; p: string }[] => Object.entries<any>(new VectorTile(new Pbf(new Uint8Array(b))).layers).flatMap(([l, x]) => Array.from({ length: x.length }, (_, i) => { const f = x.feature(i); return { l, g: `${l} ${f.type} ${JSON.stringify(f.loadGeometry())}`, p: JSON.stringify(Object.entries(f.properties).sort()) }; }));
/** La tesela que tiene un punto. */
const at = (lng: number, lat: number, z = 14): [number, number, number] => { const s = Math.sin((lat * Math.PI) / 180); return [z, Math.floor(((lng + 180) / 360) * 2 ** z), Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z)]; };
const [Z, X, Y] = [12, 1972, 1521], MADRID = at(-3.7, 40.4, 12), ES = tile('es'), PT = tile('pt');

test('dos países en una tesela: está lo de los dos, y lo que traen igual, una vez', () => {
  const a = read(ES), b = read(PT), j = read(joinTiles([ES, PT])), all = new Set(j.map((x) => x.g + x.p)), drawn = new Set(j.map((x) => x.g));
  assert.ok(a.every((x) => all.has(x.g + x.p)), 'falta algo del primero, o ha cambiado de etiquetas');
  assert.ok(b.every((x) => drawn.has(x.g)), 'falta algo del segundo');
  const mine = new Set(a.map((x) => x.g)), news = b.filter((x) => !mine.has(x.g));
  assert.ok(news.length > 10 && news.every((x) => all.has(x.g + x.p)), 'lo del segundo ha perdido sus etiquetas');
  assert.equal(j.length, a.length + news.length); assert.ok(j.length < a.length + b.length, 'hay repetidos');
  assert.equal(joinTiles([ES]), ES);
});

test('qué países coge una tesela', () => {
  assert.deepEqual(landsIn(Z, X, Y)!.slice().sort(), ['ES', 'PT']);
  assert.deepEqual(landsIn(...MADRID), ['ES'], 'Madrid'); assert.ok(['ES', 'PT'].every((c) => landsIn(...at(-7.2, 41.9, 7))!.includes(c)), 'de lejos, varios'); assert.equal(landsIn(...at(-3.7, 40.4, 5)), null, 'más lejos no se mira');
  assert.deepEqual(landsIn(...at(-40, 35, 10)), [], 'el Atlántico');
});

test('con un país descargado, la tesela de la frontera está a medias; con los dos, entera', async () => {
  const zone = (id: string, cc: string, bbox: RegionManifest['bbox'], outline?: string[]) => ({ ...reg(id, bbox), cc, ...(outline ? { outline } : {}) }), es = zone('es-zamora', 'ES', [-7.1, 41, -5.2, 42.3]), pt = zone('pt-braganca', 'PT', [-7.4, 40.9, -6.1, 42]), asked: string[] = [];
  setOpener((id) => ({ getZxy: async () => { asked.push(id); return { data: id.startsWith('es') ? ES : PT }; } }) as unknown as PMTiles);
  try {
    const one = await regionTile([es], Z, X, Y); assert.equal(one!.whole, false); assert.equal(one!.b, ES);
    const two = await regionTile([es, pt], Z, X, Y); assert.equal(two!.whole, true); assert.equal(read(two!.b).length, read(joinTiles([PT, ES])).length);
    // En Madrid no hay nada que juntar: se lee un solo fichero
    asked.length = 0; const far = [zone('es-madrid', 'ES', [-4.6, 39.8, -3, 41.2]), zone('pt-todo', 'PT', [-9.6, 36.9, -3, 42.2])];
    assert.equal((await regionTile(far, ...MADRID))!.whole, true); assert.deepEqual(asked, ['es-madrid']);
  } finally { setOpener(() => new PMTiles(source)); }
});

test('lo que ya está dentro de una región descargada no se vuelve a bajar al empezar una ruta', () => {
  // Un cuadrado de 41 a 42 y de -6 a -5, con el contorno codificado como lo publica el catálogo
  const enc = (l: [number, number][]) => { let a = 0, b = 0, o = ''; const n = (v: number) => { let k = v < 0 ? ~(v << 1) : v << 1, s = ''; while (k >= 32) { s += String.fromCharCode((32 | (k & 31)) + 63); k >>= 5; } return s + String.fromCharCode(k + 63); }; for (const [x, y] of l) { const p = Math.round(y * 100), q = Math.round(x * 100); o += n(p - a) + n(q - b); a = p; b = q; } return o; };
  const r = { ...reg('es-x', [-6, 41, -5, 42]), cc: 'ES', outline: [enc([[-6, 41], [-5, 41], [-5, 42], [-6, 42], [-6, 41]])] };
  assert.equal(covered([r], ...at(-5.5, 41.5)), true); assert.equal(covered([r], ...at(-5.5, 42.3)), false, 'fuera'); assert.equal(covered([r], ...at(-5.0001, 41.5)), false, 'a caballo del borde'); assert.equal(covered([r], ...at(-5.5, 41.5, 6)), false, 'de lejos no cabe entera');
});
