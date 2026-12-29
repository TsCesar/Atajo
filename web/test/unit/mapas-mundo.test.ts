/** Mapas sin conexión por su nombre: qué zonas hacen falta para tener una región entera, y qué se compara con lo instalado. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { placesEntry, validWorld, zonesIn, zonesOfRegion, type CountryDetail, type WorldZone } from '../../src/offline/world.ts';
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

test('lo que se ve en el mapa son todas las zonas que entran, no solo las de las esquinas y el centro', async () => {
  // Una cuadrícula de 5 por 5 zonas en mitad de la península, cada una de 0,8 grados, y Portugal al lado
  const sha = 'a'.repeat(64), z = (id: string, b: number[]) => ({ id, n: id, b, v: '2026-12-22', f: `${id}.atz`, files: { 'map.pmtiles': [0, 100, sha] }, c: {} });
  const es = [z('es-ba', [-7.4, 38, -5.6, 39.4]), ...[0, 1, 2, 3, 4].flatMap((i) => [0, 1, 2, 3, 4].map((j) => z(`es-${i}${j}`, [-5.5 + i * 0.8, 38.5 + j * 0.8, -4.7 + i * 0.8, 39.3 + j * 0.8])))], old = globalThis.fetch;
  const docs: Record<string, unknown> = {
    'mapas.json': { v: 2, generado: '', redes: [], paises: [{ cc: 'ES', n: 'España', k: 'Europa', v: '2026-12-22', t: 1, z: 25, b: [-18, 27, 5, 44], f: 'zonas-es.json' }, { cc: 'PT', n: 'Portugal', k: 'Europa', v: '2026-12-22', t: 1, z: 1, b: [-10, 36, -6, 43], f: 'zonas-pt.json' }] },
    'zonas-es.json': { v: 2, cc: 'ES', n: 'España', k: 'Europa', datos: '', t: 1, b: [-18, 27, 5, 44], base: 'https://x/', zonas: es }, 'zonas-pt.json': { v: 2, cc: 'PT', n: 'Portugal', k: 'Europa', datos: '', t: 1, b: [-10, 36, -6, 43], base: 'https://x/', zonas: [z('pt-1', [-10, 36, -6, 43])] },
  };
  globalThis.fetch = (async (u: any) => { const d = docs[String(u.url ?? u).split('/').pop()!]; return new Response(JSON.stringify(d ?? {}), { status: d ? 200 : 404 }); }) as typeof fetch;
  try {
    const all = (await zonesIn([-5.4, 38.6, -1.6, 42.4])).map((x) => x.zone.id).sort();
    assert.deepEqual(all, es.map((x) => x.id).filter((x) => x !== 'es-ba').sort());
    assert.deepEqual((await zonesIn([-3.6, 40.2, -3.3, 40.8])).map((x) => x.zone.id).sort(), ['es-22'], 'una vista pequeña, una zona');
    assert.deepEqual((await zonesIn([-20, 30, -19.5, 30.5])).length, 0, 'en mitad del mar no hay nada');
    // Badajoz y Elvas: la zona portuguesa llega hasta aquí, pero la española también hace falta
    assert.deepEqual((await zonesIn([-7.3, 38.8, -6.8, 39])).map((x) => x.zone.id).sort(), ['es-ba', 'pt-1']);
  } finally { globalThis.fetch = old; }
});
