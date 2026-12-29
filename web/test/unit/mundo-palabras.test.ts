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
import { muniTails, ranked, runSearch, type Env, type TailPlace } from '../../src/search/engine.ts';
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
  // Es el único que se llama así, pero está a 1.700 km y no se ha dicho dónde: se enseña, y no se abre sin preguntar
  assert.equal(r.hits[0]?.name, 'Trattoria Zì Teresa'); assert.deepEqual([r.sure, r.why], [false, 'fuera']);
  const said = await runSearch(env({ words: async () => world() }), 'Trattoria Zi Teresa Napoli', { near: MADRID, deep: true }); assert.equal(said.hits[0]?.name, 'Trattoria Zì Teresa');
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
test('«Lion Crep»: con sitios que se llaman así, la Rue du Lion de Crépy-en-Valois solo se parece', () => {
  const crep = hit('Lion Crep', 2), rue = hit('Rue du Lion', 985, { kind: 'Calle', address: 'Crépy-en-Valois, Hauts-de-France, France', src: ['photon'] }), say = (l: Place[], q = 'Lion Crep') => ranked(tokens(q), q, [l], MADRID).hits.map((p) => `${p.name}: ${p.quality}`);
  assert.deepEqual(say([rue, crep]), ['Lion Crep: exact', 'Rue du Lion: partial']);
  assert.deepEqual(say([rue]), ['Rue du Lion: complete'], 'sin otro, puede ser lo que se está escribiendo');
  assert.ok(say([rue, crep], 'Lion Crépy').includes('Rue du Lion: complete'), 'con el pueblo escrito entero, vale');
});
test('seguro: una dirección sin su portal, o un nombre lejos de la población escrita, no', () => {
  const st = (name: string, km: number, kind = 'Dirección') => hit(name, km, { kind, address: `${name}, Madrid` });
  assert.deepEqual(ask('Calle Huesca 19', [st('Calle Huesca 19', 3)], undefined, true).slice(1), [true, undefined]);
  assert.deepEqual(ask('Calle Huesca 19', [st('Calle Huesca', 3, 'Calle')], undefined, true).slice(1), [false, 'portal']);
  const leon: TailPlace = { name: 'León', at: [-5.5667, 42.5994], cc: 'ES', town: true, strong: true, r: 6000 };
  assert.equal(ask('Mezquita de León', [hit('Mezquita', 2)], leon)[1], false);
});

test('seguro: con palabras que nadie ha pedido puede ser otro sitio, salvo que digan qué es, dónde está o sea muy conocido', () => {
  assert.deepEqual(ask('The Lookout', [hit('Lookout Two Harbour', 2)]).slice(1), [false, 'parecido']);
  assert.equal(ask('The Lookout', [hit('Lookout Two Harbour', 2, { kind: 'Mirador', imp: 0.6 })])[1], false, 'conocido, pero de su nombre solo se ha dicho una de tres');
  assert.equal(ask('Bernal', [hit('Estadio Aurelio Bernal', 2, { kind: 'Estadio', imp: 0.8 })])[1], true, 'lo conocido, por la mitad de su nombre');
  assert.equal(ask('Karting Norte', [hit('Karting Norte (Villalba)', 2, { kind: 'Karting', address: '28400, Villalba, Madrid' })])[1], true, 'lo que sobra es su pueblo');
  assert.equal(ask('Clínica Fuentes', [hit('Fuentes Clínica Dental', 2, { kind: 'Clínica dental' })])[1], true, 'lo que sobra es qué es');
  // Del nombre de su población solo se ha dicho un trozo
  assert.equal(ask('gare de Sous le Val', [hit('Les Rosiers-sous-Val', 2, { kind: 'Estación de tren', address: 'Les Rosiers-sous-Val', imp: 0.4 })])[1], false);
});
test('seguro: si se ha dicho qué es, tiene que serlo', () => {
  const sierra = hit('Loma El Robledal', 2, { kind: 'Ruta a pie', tags: { alt_name: 'El Robledal train station' } });
  assert.equal(ask('estación de Robledal', [sierra])[1], false, 'una ruta a pie no es una estación');
  assert.deepEqual(ask('estación de Robledal', [sierra, hit('Robledal', 9, { kind: 'Estación de tren' })]).slice(0, 2), ['Robledal9', true]);
  assert.equal(ask('estación de Per', [hit('Repsol', 2, { kind: 'Gasolinera', tags: { alt_name: 'Estación de Servicio Repsol GESLA-PER' } })])[1], false);
});
test('seguro: el tipo y la población no dicen cuál cuando hay varios en cualquier pueblo', () => {
  const t: TailPlace = { name: 'Astorga', at: [MADRID[0] + 0.02, MADRID[1]], cc: 'ES', town: true, strong: true, r: 5000 };
  assert.deepEqual(ask('Farmacia de Astorga', [hit('Farmacia', 2, { kind: 'Farmacia', address: 'Astorga' })], t).slice(1), [false, 'varios']);
  assert.equal(ask('Estación de Astorga', [hit('Astorga', 2, { kind: 'Estación de tren', address: 'Astorga' })], t)[1], true, 'estación solo hay una');
  // La población se ha supuesto a partir de lo escrito a medias: «Gran» puede ser Granollers o el nombre de la farmacia
  assert.equal(ask('Farmacia Gran', [hit('Farmacia', 2, { kind: 'Farmacia', address: 'Granollers' })], { ...t, name: 'Granollers', said: ['gran'], strong: false, guess: true })[1], false);
});
test('seguro: corregida una errata, los demás que también encajan corrigiéndola cuentan', () => {
  assert.equal(ask('Tabarna del Viejo Meliso', [hit('Taberna del Viejo Meliso', 2)])[1], true);
  assert.deepEqual(ask('Tabarna del Viejo Meliso', [hit('Taberna del Viejo Meliso', 2), hit('Taberna del Viejo Meliso', 6)]).slice(1), [false, 'varios']);
});
test('aeropuertos: un código de tres letras sin mayúsculas es una palabra a medias, salvo en los muy conocidos', () => {
  const air = (name: string, code: string, km: number, imp: number) => hit(name, km, { kind: 'Aeropuerto', imp, tags: { alt_name: `${code} airport|Aeropuerto ${code}` } });
  assert.equal(ask('aeropuerto de Ixt', [air('Aeropuerto de Pasighat', 'IXT', 8000, 0.59), air('Aeropuerto de Ixtapa', 'ZIH', 7000, 0.6)])[1], false);
  assert.equal(ask('aeropuerto IXT', [air('Aeropuerto de Pasighat', 'IXT', 8000, 0.59), air('Aeropuerto de Ixtapa', 'ZIH', 7000, 0.6)])[1], true, 'en mayúsculas es el código');
  assert.equal(ask('aeropuerto bcn', [air('Aeropuerto de Barcelona', 'BCN', 500, 0.84)])[1], true);
});

// --- cuando nada lleva todas las palabras ----------------------------------------------------------------------------------------
test('rescate: lo que lleva una parte de lo pedido, y nada más, sale como parecido y nunca como exacto', async () => {
  const f2: Record<string, string> = { ES: pack('E3', [place('n1', 'Monasterio de Valdecuna', [-4, 40.5], 'amenity:monastery'), place('n2', 'Valle', [-4.2, 43.1], 'place:hamlet', { imp: 0.02 }), place('n3', 'Valdecuna Textil Norte', [-3.8, 40.5], 'shop:clothes')]) };
  const e = env({ atlas: new AtlasSet(async (cc) => (f2[cc] ? { cc, ver: 'x', file: new AtlasFile(source(f2[cc])) } : null)) });
  const r = await runSearch(e, 'Monasterio de Valdecuna y valle alto del Azarbe', { near: MADRID, deep: true });
  assert.deepEqual([r.hits[0]?.name, r.hits[0]?.quality, r.sure, r.why], ['Monasterio de Valdecuna', 'partial', false, 'parecido']);
  assert.ok(!r.hits.some((p) => p.name === 'Valdecuna Textil Norte'), 'el que añade palabras que nadie ha pedido es otro');
  const off = await runSearch({ ...e, online: () => false }, 'Monasterio de Valdecuna y valle alto del Azarbe', { near: MADRID, deep: true });
  assert.equal(off.hits[0]?.name, 'Monasterio de Valdecuna', 'sin conexión, también');
});
test('municipios que no están en el nomenclátor: con su otro nombre, con una errata o a medias', async () => {
  const muni = (id: number, name: string, box: [number, number, number, number], alt?: string) => ({ id, name, region: 'Vizcaya', box, n: 5, ...(alt ? { alt } : {}) });
  const munis = [muni(1, 'Rigoitia', [-2.77, 43.3, -2.7, 43.36], 'Errigoiti'), muni(2, 'Berástegui', [-2.01, 43.1, -1.95, 43.15], 'Berastegi'), muni(3, 'Mora', [-3.82, 39.6, -3.7, 39.72])] as never[], BILBAO: LngLat = [-2.93, 43.26];
  const t = (q: string) => { const [x] = muniTails(q, munis, BILBAO); return x ?  [x.head, x.muni.name, x.guess] : null; };
  assert.deepEqual(t('Etxezuri Errigoiti'), ['Etxezuri', 'Rigoitia', false]);
  assert.deepEqual(t('Etxezuri en Erigoiti'), ['Etxezuri', 'Rigoitia', true]);
  assert.deepEqual(t('Arrieta Brastegi'), ['Arrieta', 'Berástegui', true]);
  assert.deepEqual(t('Arrieta Berast'), ['Arrieta', 'Berástegui', true]); assert.deepEqual(muniTails('Arrieta Berast', munis, MADRID), [], 'a medias, solo si no está lejos');
  assert.deepEqual(t('Etxezuri Rigo'), ['Etxezuri', 'Rigoitia', true]);
  assert.equal(t('Errigoiti'), null, 'solo el nombre del pueblo no es algo de allí');
  const f3 = path.join(dir, 'lugares-e4-x.atl'); writePack(f3, { cc: 'ES', name: 'España', version: 'x', data: {}, places: [place('n1', 'Etxezuri', [-2.73, 43.31], 'tourism:hotel', { town: 'Rigoitia', muni: 1 }), place('n2', 'Casa Mora', [-3.7, 40.42], 'amenity:restaurant', { town: 'Madrid' })], munis, license: 'ODbL' });
  const e = env({ atlas: new AtlasSet(async (cc) => (cc === 'ES' ? { cc, ver: 'x', file: new AtlasFile(source(f3)) } : null)) });
  const a = await runSearch(e, 'Etxezuri Errigoiti', { near: BILBAO, deep: true }); assert.deepEqual([a.hits[0]?.name, a.sure, a.place?.name], ['Etxezuri', true, 'Rigoitia']);
  const b = await runSearch(e, 'Etxezuri Erigoiti', { near: BILBAO, deep: true }); assert.deepEqual([b.hits[0]?.name, b.sure, b.place?.name], ['Etxezuri', true, 'Rigoitia'], 'corregido el pueblo, allí hay uno que se llama justo así');
  const d = await runSearch(e, 'Hotel Rigo', { near: BILBAO, deep: true }); assert.equal(d.sure, false, 'con el pueblo a medias y solo qué es, no se sabe cuál');
  const c = await runSearch(e, 'Casa Mora', { near: MADRID, deep: true }); assert.deepEqual([c.hits[0]?.name, c.place], ['Casa Mora', undefined], 'un negocio que se llama como un pueblo no se busca en ese pueblo');
});
test('erratas al principio de la palabra: dos letras cambiadas de orden', async () => {
  // Bastantes nombres que empiezan parecido para que el trozo bueno no sea el único
  const many = Array.from({ length: 900 }, (_, i) => place(`c${i}`, `Cr${'aeiou'[i % 5]}${'bcdfglmnprst'[i % 12]}${'aeiou'[(i * 7) % 5]}${'lnrst'[i % 5]}a${i % 9} Taller`, [-3 - (i % 30) * 0.05, 40 + (i % 17) * 0.05], 'shop:car_repair'));
  const f4: Record<string, string> = { ES: pack('E5', [...many, place('n1', 'Ciruelares del Pinar', [-2.2, 41], 'place:village', { imp: 0.3 })]) };
  const e = env({ atlas: new AtlasSet(async (cc) => (f4[cc] ? { cc, ver: 'x', file: new AtlasFile(source(f4[cc])) } : null)) });
  const r = await runSearch(e, 'Criuelares del Pinar', { near: MADRID, deep: true });
  assert.equal(r.hits[0]?.name, 'Ciruelares del Pinar');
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

// --- orden y dudas con el nomenclátor de verdad ---------------------------------------------------------------------------------
test('nada encaja entero: gana lo que lleva las palabras que dicen cuál, y no cien sitios del mismo tipo', () => {
  const l = [hit('Casa Museo de Tudela', 4, { kind: 'Museo' }), hit('Museo del Taller', 3, { kind: 'Museo' }), hit('Museo Plantero-Moraleda', 1300, { kind: 'Museo', imp: 0.7 }), hit('Sitio de la Presa', 3)];
  const q = 'Casa, talleres y museo Plantero', w = new Map([['casa', 3], ['taller', 4], ['museo', 4], ['plantero', 14]]);
  const r = ranked(tokens(q), q, [l], MADRID, undefined, false, w); assert.deepEqual([r.hits[0]?.name, r.hits[0]?.quality, r.sure], ['Museo Plantero-Moraleda', 'partial', false]);
  assert.ok(!r.hits.some((p) => p.name === 'Sitio de la Presa'));
  // Con la población escrita, lo que dice el tipo ya sirve si está allí
  const t: TailPlace = { name: 'Astorga', at: [MADRID[0] + 0.02, MADRID[1]], cc: 'ES', town: true, strong: true, r: 5000 };
  assert.equal(ranked(tokens('Conjunto del bazar histórico de Astorga'), 'Conjunto del bazar histórico de Astorga', [[hit('Bazar de Astorga', 2, { kind: 'Atracción', imp: 0.5, address: 'Astorga' }), hit('Conjunto Histórico de Baza', 300)]], MADRID, t).hits[0]?.name, 'Bazar de Astorga');
});
test('entre lo conocido, el del país de quien busca; y el nombre del país no lo hace otro sitio', () => {
  const es = hit('Biblioteca Nacional de España', 2, { kind: 'Biblioteca', imp: 0.7 }), br: Place = { ...hit('Biblioteca Nacional', 0, { kind: 'Biblioteca', imp: 0.7 }), id: 'rio', at: [-43.1754, -22.9097] };
  assert.deepEqual(ask('Biblioteca Nacional', [br, es]).slice(0, 2), ['Biblioteca Nacional de España2', true]);
  const eiffel: Place = { ...hit('Torre Eiffel', 0, { kind: 'Torre', imp: 0.97 }), id: 'paris', at: [2.2945, 48.8584] };
  assert.equal(ask('Torre Eiffel', [hit('Torre Eiffel', 3), eiffel])[0], 'paris', 'lo de aquí no tapa al de verdad');
});
test('direcciones: el portal no se junta con la calle entera, y el código postal no es parte del nombre', () => {
  const st = (name: string, km: number, address = 'Madrid', kind = 'Dirección') => hit(name, km, { kind, address });
  const r = ranked(tokens('Calle General Castaños 1, Madrid'), 'Calle General Castaños 1, Madrid', [[st('Calle General Castaños', 2)], [st('Calle General Castaños, 1', 2.1)]], MADRID, undefined, true);
  assert.deepEqual([r.hits[0].name, r.sure, r.hits.length], ['Calle General Castaños, 1', true, 2]);
  const dijon: TailPlace = { name: 'Dijon', at: [MADRID[0] + 0.03, MADRID[1]], cc: 'FR', town: true, strong: true, r: 6000 }, q = '23 Rue la Fontaine 21000 Dijon';
  const f = ranked(tokens(q), q, [[st('23 Rue de Fontaine-lès-Dijon', 1, '21000, Dijon'), st('23 Rue la Fontaine', 3, '21000, Dijon')]], MADRID, dijon, true);
  assert.equal(f.hits[0].name, '23 Rue la Fontaine');
  const pau = ranked(tokens("16bis rue d'Étigny"), "16bis rue d'Étigny", [[st("Rue d'Étigny", 1), st("16bis rue d'Étigny", 1.1)]], MADRID, undefined, true); assert.equal(pau.hits.length, 2, 'con el número delante, igual');
});
test('una dirección con la ciudad mal escrita se corrige y se vuelve a preguntar', async () => {
  const asked: string[] = [], e = env({ towns: async () => G, atlas: null, get: async (u) => { asked.push(decodeURIComponent(u)); return /cartociudad/.test(u) && /Barcelona/.test(decodeURIComponent(u)) ? [{ id: '1', type: 'portal', address: 'CARRER DE SANT FRUCTUOS 5, Barcelona', muni: 'Barcelona', province: 'Barcelona', tip_via: 'CARRER', lat: 41.3724, lng: 2.1482, portalNumber: 5 }] : /cartociudad/.test(u) ? [] : { features: [] }; } });
  const r = await runSearch(e, 'Sant Fructuós 5, Brcelona', { near: [2.17, 41.39], deep: true });
  assert.ok(asked.some((u) => /Fructuós 5, Barcelona/.test(u))); assert.deepEqual([r.place?.name, r.hits[0]?.at], ['Barcelona', [2.1482, 41.3724]]);
});
test('siglas y erratas que suenan a otra cosa', () => {
  assert.equal(ask('Centro Deportivo Municipal Las Eras', [hit('CDM Las Eras', 2, { kind: 'Deporte' })])[1], true);
  assert.equal(ask('CEIP Las Eras', [hit('Colegio Las Eras', 2, { kind: 'Colegio' })])[1], true);
  assert.equal(ask('Reerva Natural del Valle de Mayo', [hit('Reserva Natural del Valle de Mayo', 8000, { kind: 'Espacio natural', imp: 0.7 })])[1], true, 'una letra de menos junto a otra igual es una sola errata');
});
test('«Centro de Salud Avenida de Aragón» es una calle, y no uno de Aragón; tampoco con una errata', async () => {
  const f6: Record<string, string> = { ES: pack('E6', [place('n1', 'Centro de Salud Avenida de Aragón', [-3.64, 40.44], 'amenity:clinic', { town: 'Madrid' }), place('n2', 'Centro de Salud Aragón', [-0.88, 41.65], 'amenity:clinic', { town: 'Zaragoza' })]) };
  const e = env({ towns: async () => G, atlas: new AtlasSet(async (cc) => (f6[cc] ? { cc, ver: 'x', file: new AtlasFile(source(f6[cc])) } : null)) });
  for (const q of ['Centro de Salud Avenida de Aragón', 'Centro de Salud Avnida de Aragón']) assert.equal((await runSearch(e, q, { near: MADRID, deep: true })).hits[0]?.at[0], -3.64, q);
});

