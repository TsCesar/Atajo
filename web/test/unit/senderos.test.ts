import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromOsmFeature } from '../../../tools/atlas/leer.ts';
import { writePack } from '../../../tools/atlas/paquete.ts';
import { stayOf, walkTime, type Sight } from '../../src/api/explore.ts';
import { LAYERS, type AtlasPlace } from '../../src/atlas/format.ts';
import { categoryTest, kindOfCat, layersOf } from '../../src/atlas/kinds.ts';
import { AtlasFile, fromBuffer } from '../../src/atlas/reader.ts';
import { candidates, type TripPrefs } from '../../src/explore/planner.ts';
import { SECTIONS, TYPES } from '../../src/explore/sections.ts';
import { dedupe, sightOf } from '../../src/explore/sights.ts';
import { chain, trailRoute } from '../../src/explore/trails.ts';
import { CATEGORIES } from '../../src/search/catalog.ts';
import { decodePolyline, dist, type LngLat } from '../../src/util/geo.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LINEA = 'go_cGraq`@g^{TgEfYod@gYgEfYod@gYgEfYod@gYgEfYoKwG';
const feat = (id: string, o: Record<string, string> = {}, at: LngLat = [-5.4993, 42.601]) => ({ id, geometry: { type: 'Point', coordinates: at }, properties: { '@timestamp': 1777593600, name: 'Ruta de los Molinos', route: 'hiking', network: 'lwn', ref: 'PR-LE 1', ascent: '240', 'atajo:km': '4.6', 'atajo:linea': LINEA, ...o } });

test('senderos: del mapa al paquete, con el trazado solo en su capa', async () => {
  const p = fromOsmFeature(feat('r101'))!;
  assert.equal(p.cat, 'route:hiking');
  assert.equal(p.tags!.km, '4.6');
  assert.equal(p.tags!.linea, LINEA);
  assert.deepEqual(layersOf(p.cat, p.name, p.tags), ['turismo', 'senderos']);
  // Las capas van por número en el índice de nombres: la nueva tiene que ser la última o los paquetes viejos se leerían mal
  assert.equal(LAYERS[LAYERS.length - 1], 'senderos');
  assert.deepEqual(kindOfCat(p.cat, p.name), { kind: 'Ruta a pie', icon: 'person-simple-walk' });
  const muni = { id: 1, name: 'León', region: 'León', box: [-5.7, 42.5, -5.4, 42.7] as [number, number, number, number], n: 0 };
  const other: AtlasPlace = { id: 'w5', name: 'Catedral de León', at: [-5.5667, 42.5994], cat: 'building:cathedral', q: 90, state: 'confirmado', date: 202611, src: 1, muni: 1, imp: 0.9 };
  const f = path.join(os.tmpdir(), `senderos-${process.pid}.atl`);
  writePack(f, { cc: 'ES', name: 'España', version: '2026-12-28', data: {}, places: [{ ...p, muni: 1 }, other], munis: [muni], license: 'ODbL' });
  const a = new AtlasFile(fromBuffer(new Uint8Array(fs.readFileSync(f)))), box: [number, number, number, number] = [-5.7, 42.5, -5.4, 42.7];
  fs.unlinkSync(f);
  const read = async (l: 'turismo' | 'senderos') => a.cells(l, (await a.cellsIn(l, box)).map((c) => c.i));
  const seen = (await read('turismo')).find((x) => x.id === 'r101')!, full = (await read('senderos')).find((x) => x.id === 'r101')!;
  assert.ok(seen && !seen.tags!.linea, 'en la capa general no va el trazado, que pesa');
  assert.equal(full.tags!.linea, LINEA);
  assert.ok(decodePolyline(full.tags!.linea, 5).length > 5);
  assert.equal((await read('senderos')).length, 1, 'en su capa solo hay rutas a pie');
  // «Rutas de senderismo» en el buscador
  const test1 = categoryTest(CATEGORIES.find((c) => c.id === 'trail')!);
  assert.ok(test1(seen) && !test1(other));
});

test('senderos: ficha con su longitud, el tiempo andando y lo que falta', () => {
  const s = sightOf(fromOsmFeature(feat('r101'))!, 'ES', 'v')!;
  assert.deepEqual(s.trail, { km: 4.6, up: 240, ref: 'PR-LE 1', net: 'lwn' });
  assert.equal(s.kind, 'sendero');
  // 4,6 km a 4 km/h y 240 m de subida: 69 min y 24 min más
  assert.equal(walkTime(s.trail!), 95);
  assert.equal(stayOf(s), 95);
  assert.equal(walkTime({ km: 8 }), 120);
  const half = sightOf(fromOsmFeature(feat('r102', { 'atajo:circular': 'si', 'atajo:cortes': 'si', ascent: '' }))!, 'ES', 'v')!;
  assert.deepEqual(half.trail, { km: 4.6, ring: true, ref: 'PR-LE 1', net: 'lwn', gaps: true });
  // La subida de una travesía de la que aquí solo hay un trozo, o una que no puede ser, no se cuenta
  assert.equal(sightOf(fromOsmFeature(feat('r103', { 'atajo:cortes': 'si', ascent: '900' }))!, 'ES', 'v')!.trail!.up, undefined);
  assert.equal(sightOf(fromOsmFeature(feat('r104', { ascent: '3500' }))!, 'ES', 'v')!.trail!.up, undefined);
});

test('senderos: cómo están pintadas las marcas no es lo que hay que contar de la ruta', () => {
  const says = (description: string) => { const s = sightOf(fromOsmFeature(feat('r105', { description }))!, 'ES', 'v')!; return s.description ?? s.summary; };
  for (const x of ['white strip on top of yellow strip', 'Franja blanca y amarilla', 'balises jaunes']) assert.equal(says(x), undefined, x);
  assert.equal(says('Senda por el cañón, con puentes colgantes'), 'Senda por el cañón, con puentes colgantes');
});

test('senderos: no se confunden con lo que hay donde empiezan ni se cuelan en un itinerario', () => {
  const at: LngLat = [-5.4993, 42.601], mk = (id: string, name: string, o: Partial<Sight> = {}): Sight => ({ id, name, at, kind: 'religioso', importance: 0.3, sources: ['datos'], ...o });
  const walk = (id: string, name: string, km: number, ref = 'PR 1') => mk(id, name, { kind: 'sendero', importance: 0.05, trail: { km, ref } });
  const l = dedupe([mk('a', 'Santuario de los Molinos'), walk('b', 'Santuario de los Molinos', 8), walk('c', 'Santuario de los Molinos', 8.2), walk('d', 'Santuario de los Molinos', 21), walk('e', 'Gran travesía', 180)]);
  assert.deepEqual(l.map((x) => x.id).sort(), ['a', 'b', 'd', 'e'], 'la ermita y la ruta que sale de ella son dos sitios; la misma ruta dos veces, uno');
  const sec = SECTIONS.find((x) => x.id === 'senderos')!;
  assert.deepEqual(sec.pick([l.find((x) => x.id === 'e')!, l.find((x) => x.id === 'b')!, l[0]]).map((x) => x.id), ['b', 'e'], 'primero las de un día');
  assert.ok(!SECTIONS[0].pick(l).some((x) => x.trail), 'no son «imprescindibles» de la ciudad');
  assert.ok(TYPES.every((t) => !t.pick([l.find((x) => x.id === 'b')!]).length));
  const p: TripPrefs = { start: at, startAt: 0, days: 1, minutes: 480, mode: 'foot', pace: 'normal', maxKm: 5, meal: 0, parking: 0, night: 0, perKm: 0, lunch: false, dinner: false, people: 1 };
  assert.deepEqual(candidates(l, p).map((x) => x.id), ['a']);
  assert.ok(candidates(l, { ...p, kinds: ['sendero'] }).length === 3, 'si se piden, sí');
  assert.ok(candidates(l, { ...p, must: ['b'] }).some((x) => x.id === 'b'), 'y si se ha elegido una, también');
});

test('senderos: seguirla andando exige el trazado entero', () => {
  const a: LngLat[] = [[0, 0], [0, 0.001], [0, 0.002]], b: LngLat[] = [[0, 0.004], [0, 0.003], [0, 0.002]], c: LngLat[] = [[0, 0.004], [0.001, 0.004]], far: LngLat[] = [[0.01, 0.004], [0.011, 0.004]];
  const one = chain([a, b, c]);
  assert.equal(one.length, 1);
  assert.deepEqual(one[0], [[0, 0], [0, 0.001], [0, 0.002], [0, 0.003], [0, 0.004], [0.001, 0.004]], 'el camino dibujado al revés se da la vuelta');
  assert.deepEqual(chain([[...a].reverse(), b])[0], [[0, 0], [0, 0.001], [0, 0.002], [0, 0.003], [0, 0.004]], 'también el primero');
  assert.equal(chain([a, b, c, far]).length, 2, 'con un hueco de un kilómetro no se inventa el camino');
  const s: Sight = { id: 'osm:r1', name: 'Ruta', at: [0, 0], kind: 'sendero', importance: 0.1, sources: ['datos'], trail: { km: 0.55, ref: 'PR 9' } }, r = trailRoute(s, one[0]);
  assert.equal(r.source, 'sendero');
  assert.equal(r.mode, 'foot');
  assert.ok(Math.abs(r.distance - 556) < 5, `mide ${r.distance}`);
  assert.equal(r.times.length, one[0].length);
  assert.ok(Math.abs(r.times[r.times.length - 1] - r.duration) < 1);
  assert.ok(dist(r.line.coords[0], s.at) < 1);
});
