/** Mapas sin conexión por su nombre: qué zonas hacen falta para tener una región entera, y qué se compara con lo instalado. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { placesEntry, validWorld, zonesOfRegion, type CountryDetail, type WorldZone } from '../../src/offline/world.ts';
import { regionNamed, WorldRegions } from '../../src/search/regions.ts';
import type { LngLat } from '../../src/util/geo.ts';

const regions = new WorldRegions(JSON.parse(fs.readFileSync(new URL('../../public/regiones.json', import.meta.url), 'utf8')));
const zone = (id: string, n: string, r: string | undefined, b: [number, number, number, number]): WorldZone => ({ id, n, ...(r ? { r } : {}), b, v: '2026-12-22', f: `${id}.atz`, files: { 'map.pmtiles': [0, 100, 'a'] }, c: {} });
const country = (cc: string, zonas: WorldZone[]) => ({ v: 2, cc, n: cc, k: 'Europa', datos: '2026-12-22', t: 0, b: [-180, -85, 180, 85], base: 'https://x/', zonas }) as unknown as CountryDetail;
const ids = (l: WorldZone[]) => l.map((z) => z.id).sort();

test('una comunidad son sus provincias, y una provincia, su zona', () => {
  const es = country('ES', [zone('es-leon', 'León', 'Castilla y León', [-7, 42, -4.7, 43.3]), zone('es-zamora', 'Zamora', 'Castilla y León', [-7, 41, -5.2, 42.2]), zone('es-sevilla', 'Sevilla', 'Andalucía', [-6.6, 36.8, -4.6, 38.2]), zone('es-madrid', 'Comunidad de Madrid', 'Comunidad de Madrid', [-4.6, 39.8, -3, 41.2])]);
  assert.deepEqual(ids(zonesOfRegion(es, regions.suggest('castilla y le', 'ES')[0], [])), ['es-leon', 'es-zamora']);
  assert.deepEqual(ids(zonesOfRegion(es, regionNamed('Castilla y León')!, [])), ['es-leon', 'es-zamora']);
  assert.deepEqual(ids(zonesOfRegion(es, regionNamed('provincia de Sevilla')!, [])), ['es-sevilla']);
  assert.deepEqual(ids(zonesOfRegion(es, regions.suggest('madrid', 'ES')[0], [])), ['es-madrid']);
});

test('una región que el país reparte de otra forma: partida en dos, junta con la vecina o dentro de una mayor', () => {
  const de = country('DE', [zone('de-n', 'Bayern norte', undefined, [9, 49, 13.8, 50.6]), zone('de-s', 'Bayern sur', undefined, [9, 47, 13.8, 49]), zone('de-h', 'Hessen', undefined, [7.7, 49.4, 10.2, 51.7])]);
  assert.deepEqual(ids(zonesOfRegion(de, regions.suggest('baviera', 'ES')[0], [])), ['de-n', 'de-s']);
  const it = country('IT', [zone('it-1', 'Toscana y Umbría', undefined, [9.6, 42.2, 13.3, 44.5]), zone('it-2', 'Lombardía y Piemonte y alrededores', undefined, [6.6, 44, 11.5, 46.7])]);
  assert.deepEqual(ids(zonesOfRegion(it, regions.suggest('toscana', 'ES')[0], [])), ['it-1']);
  // El Valle de Aosta no sale en ningún nombre: va donde caen sus poblaciones, aunque alguna del recuadro sea de la zona de al lado
  const aosta = regions.suggest('valle de aosta', 'ES')[0], towns: LngLat[] = [...Array.from({ length: 9 }, (_, i): LngLat => [7 + i * 0.08, 45.7]), [10, 43]];
  assert.ok(aosta, 'no está el Valle de Aosta'); assert.deepEqual(ids(zonesOfRegion(it, aosta, towns)), ['it-2']);
});

test('buscar regiones: por el principio o por una palabra, en español o en su idioma, primero las de aquí', () => {
  const names = (q: string) => regions.suggest(q, 'ES').map((r) => `${r.name} ${r.cc}`);
  assert.equal(names('bayern')[0], 'Baviera DE'); assert.equal(names('normand')[0], 'Normandía FR'); assert.ok(names('galicia')[0].endsWith('ES')); assert.ok(names('león').some((x) => x === 'Castilla y León ES')); assert.deepEqual(names('ca'), [], 'con dos letras no dice nada');
});

test('el índice de trozos viaja con la descarga, y un catálogo de otro formato no se da por bueno', () => {
  const e = placesEntry('ES', 'España', { f: 'lugares-es-x.atl', v: '2026-12-28', size: 10, sha256: 'a', n: 1, x: 77 }, [0, 0, 1, 1]); assert.deepEqual(e.files['lugares.atl'].idx, { url: 'https://github.com/TsCesar/Atajo/releases/download/lugares/lugares-es-x.atl.idx', off: 0, size: 77 });
  assert.equal(placesEntry('ES', 'España', { f: 'l.atl', v: '1', size: 10, sha256: 'a', n: 1 }, [0, 0, 1, 1]).files['lugares.atl'].idx, undefined);
  assert.equal(validWorld({ v: 3, paises: [] }), false);
});
