/** Zonas de bajas emisiones, límites de velocidad de los vehículos pesados y lo que se conserva de una ruta de camión. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { euroRules, nameFrom, rulesOf } from '../../../tools/camion/zonas.ts';
import { critair, crossed, dgtLabel, judge, plakette, ringsOf, verdict, zoneName, type Emitter, type LezZone } from '../../src/nav/lez.ts';
import { hazardPhrase } from '../../src/nav/sayings.ts';
import { capOf, capRoute, capsOf } from '../../src/truck/speeds.ts';
import { KINDS } from '../../src/truck/profiles.ts';
import type { Truck, TruckKind } from '../../src/truck/rules.ts';
import type { Route } from '../../src/types.ts';
import { encodePolyline, Line, pointInPolygon, type LngLat } from '../../src/util/geo.ts';

const car = (power: Emitter['power'], euro: number | null = null, who: Emitter['who'] = 'car'): Emitter => ({ who, power, euro });
const truck = (kind: TruckKind, o: Partial<Truck> = {}): Truck => ({ id: 't', name: 't', kind, ...structuredClone(KINDS[kind].make), ...o });
/** Cuadrado de unos 2 × 2 km alrededor de un punto. */
const square = ([x, y]: LngLat, k = 1): string => { const a = 0.012 * k, b = 0.009 * k; return encodePolyline([[x - a, y - b], [x + a, y - b], [x + a, y + b], [x - a, y + b], [x - a, y - b]], 5); };
const zone = (o: Partial<LezZone> = {}): LezZone => ({ id: 'z', n: 'Zona de prueba', cc: 'ES', src: 'osm', p: [square([-5.57, 42.6])], ...o });
const route = (c: LngLat[], motorway = false, limit = 50): Route => { const line = new Line(c); return { mode: 'car', line, roads: [{ d: 0, refs: [], motorway }], limits: new Int16Array(c.length - 1).fill(limit), times: Float64Array.from(line.cum, (d) => d / 15) } as unknown as Route; };
const NOW = new Date('2026-12-28T10:00:00');

test('distintivos: los de la DGT, Crit\'Air y la pegatina alemana salen de la norma Euro', () => {
  // Criterios publicados por la DGT: C = gasolina Euro 4 o más y diésel Euro 6; pesados, Euro VI
  assert.deepEqual([3, 4, 5, 6].map((n) => dgtLabel(car('gasolina', n))), ['B', 'C', 'C', 'C']);
  assert.deepEqual([3, 4, 5, 6].map((n) => dgtLabel(car('diesel', n))), ['', 'B', 'B', 'C']);
  assert.deepEqual([3, 4, 5, 6].map((n) => dgtLabel(car('diesel', n, 'truck'))), ['', 'B', 'B', 'C']);
  assert.equal(dgtLabel(car('electrico')), '0'); assert.equal(dgtLabel(car('hibrido', 6)), 'ECO'); assert.equal(dgtLabel(car('gasolina')), null);
  assert.deepEqual([2, 3, 4, 5, 6].map((n) => critair(car('diesel', n))), ['V5', 'V4', 'V3', 'V2', 'V2']);
  assert.deepEqual([3, 4, 5, 6].map((n) => critair(car('diesel', n, 'truck'))), ['V5', 'V4', 'V3', 'V2']);
  assert.deepEqual([1, 2, 4, 5].map((n) => critair(car('gasolina', n))), ['NC', 'V3', 'V2', 'V1']);
  assert.deepEqual([plakette(car('diesel', 3)), plakette(car('diesel', 4)), plakette(car('gasolina', 1))], [3, 4, 4]);
});

test('zonas: se afirma que no se puede entrar solo cuando la norma y el vehículo lo dejan claro', () => {
  const es = zone({ r: [{ who: 'all', dgt: ['B', 'C', 'ECO', '0'], when: 'Mo-Fr 07:00-20:00' }] });
  assert.equal(verdict(es, car('diesel', 3), NOW).can, 'no');
  assert.match(verdict(es, car('diesel', 3), NOW).why, /sin etiqueta/);
  assert.equal(verdict(es, car('diesel', 4), NOW).can, 'si');
  assert.equal(verdict(es, car('diesel', 3), new Date('2026-12-28T22:00:00')).can, 'si', 'de noche no rige');
  assert.equal(verdict(es, car('diesel'), NOW).can, 'duda', 'sin la norma Euro no se sabe');
  assert.equal(verdict(zone(), car('diesel', 3), NOW).can, 'norma', 'sin norma conocida no se dice que se pueda entrar');
  const fr = zone({ cc: 'FR', r: [{ who: 'car', crit: 'V3' }, { who: 'truck', crit: 'V4' }] });
  assert.deepEqual([4, 5].map((n) => verdict(fr, car('diesel', n), NOW).can), ['no', 'si']);
  assert.equal(verdict(fr, car('diesel', 5, 'truck'), NOW).can, 'si'); assert.match(verdict(fr, car('diesel', 5), NOW).why, /viñeta Crit'Air 2, que hay que llevar puesta/);
  assert.equal(verdict(zone({ r: [{ who: 'truck', crit: 'V3' }] }), car('diesel', 1), NOW).can, 'si', 'solo limita a los de mercancías');
  const de = zone({ cc: 'DE', r: [{ who: 'all', de: 4 }] });
  assert.deepEqual([verdict(de, car('diesel', 3), NOW).can, verdict(de, car('gasolina', 2), NOW).can], ['no', 'si']);
  const be = zone({ cc: 'BE', r: [{ who: 'all', fuel: 'diesel', euro: 5 }, { who: 'all', fuel: 'petrol', euro: 2 }] });
  assert.deepEqual([verdict(be, car('diesel', 4), NOW).can, verdict(be, car('gasolina', 4), NOW).can, verdict(be, car('electrico'), NOW).can], ['no', 'si', 'si']);
});

test('zonas: cuenta entrar, no bordear, ni cruzar por autopista, ni lo que aún no rige', () => {
  const z = zone(), across: LngLat[] = [[-5.6, 42.6], [-5.54, 42.6]], border: LngLat[] = [[-5.6, 42.609], [-5.54, 42.609]];
  const h = crossed(route(across), [z], NOW);
  assert.equal(h.length, 1); assert.ok(h[0].d > 1300 && h[0].d < 1700, `entra a ${h[0].d} m`); assert.ok(h[0].m > 1700 && h[0].m < 2100, `dentro ${h[0].m} m`);
  assert.equal(crossed(route(border), [z], NOW).length, 0, 'la calle del límite queda fuera');
  assert.equal(crossed(route(across, true), [z], NOW).length, 0, 'la autopista que cruza no es de la zona');
  assert.equal(crossed(route(across), [zone({ from: '2027-01-01' })], NOW).length, 0);
  assert.equal(crossed(route(across), [zone({ to: '2026-01-01' })], NOW).length, 0);
  assert.equal(crossed(route([[-3.7, 40.4], [-3.6, 40.4]]), [z], NOW).length, 0);
  // Por una ronda a 80 se cruza, pero no se afirma que esté prohibido
  const [ring] = crossed(route(across, false, 80), [zone({ r: [{ who: 'all', dgt: ['0'] }] })], NOW), [street] = crossed(route(across), [zone({ r: [{ who: 'all', dgt: ['0'] }] })], NOW);
  assert.equal(ring.slow, 0); assert.equal(judge(ring, car('diesel', 3), NOW).can, 'norma'); assert.equal(judge(street, car('diesel', 3), NOW).can, 'no');
});

test('zonas: los anillos para rodearla quedan por dentro del límite', () => {
  const [r] = ringsOf(zone()), out: LngLat[] = [[-5.582, 42.591], [-5.558, 42.591], [-5.558, 42.609], [-5.582, 42.609], [-5.582, 42.591]];
  assert.ok(r.slice(0, -1).every((p) => pointInPolygon(p, [out])), 'un vértice se sale');
  assert.ok(Math.abs(r[0][1] - 42.591) * 111320 > 20, 'no se ha metido hacia dentro');
  assert.deepEqual(r[0], r[r.length - 1]);
});

test('zonas: lo que dice OpenStreetMap se lee como norma solo si se entiende', () => {
  assert.deepEqual(rulesOf({ 'access:note': 'B,C,ECO,0', opening_hours: 'Mo-Fr 07:00-20:00' }), [{ who: 'all', dgt: ['B', 'C', 'ECO', '0'], when: 'Mo-Fr 07:00-20:00' }]);
  assert.deepEqual(rulesOf({ 'access:note': "goods,hgv @ crit'air>=5" }), [{ who: 'van', crit: 'V5' }, { who: 'truck', crit: 'V5' }]);
  assert.deepEqual(rulesOf({ access: 'green_sticker_germany' }), [{ who: 'all', de: 4 }]);
  assert.deepEqual(euroRules({ 'motor_vehicle:conditional': 'no @ (fuel=diesel AND emissions<euro_5; fuel=petrol AND emissions<euro_2)' }), [{ who: 'all', fuel: 'diesel', euro: 5 }, { who: 'all', fuel: 'petrol', euro: 2 }]);
  assert.deepEqual(rulesOf({ name: 'Zona de Bajas Emisiones', 'access:note': 'consultar ordenanza' }), []);
  assert.equal(zoneName(zone({ n: '' })), 'una zona de bajas emisiones');
  assert.equal(nameFrom({ name: 'Umweltzone' }), ''); assert.equal(nameFrom({ name: 'Umweltzone Berlin', 'name:es': 'Zona de baja emisión' }), 'Umweltzone Berlin'); assert.equal(nameFrom({ name: 'Μικρός Δακτύλιος', 'name:en': 'Little Ring' }), 'Little Ring');
});

test('camión: el límite que vale es el menor entre la señal y el del vehículo', () => {
  assert.deepEqual(capsOf('ES', truck('articulado')), [80, 90, 90]);
  assert.deepEqual(capsOf('ES', truck('cisterna')), [70, 80, 80], 'mercancías peligrosas, diez menos');
  assert.deepEqual(capsOf('ES', truck('furgoneta')), [80, 90, 90]);
  assert.equal(capsOf('ES', truck('autocaravana')), null);
  assert.deepEqual(capsOf('DE', truck('articulado')), [60, 80, 80]); assert.deepEqual(capsOf('DE', truck('rigido', { mma: 7 })), [80, 80, 80]);
  assert.equal(capsOf('FR', truck('furgoneta')), null, 'fuera de España, la furgoneta va como un coche');
  assert.equal(capsOf('MA', truck('articulado')), null, 'de lo que no se sabe no se dice nada');
  const at: LngLat = [-3.7, 40.4];
  assert.equal(capOf(at, truck('articulado'), true, 120), 90); assert.equal(capOf(at, truck('articulado'), true, 0), 90);
  assert.equal(capOf(at, truck('articulado'), false, 0), 0, 'una calle sin límite conocido no es una carretera a 80'); assert.equal(capOf(at, truck('articulado'), false, 50), 0);
  assert.equal(capOf([-3.19, 55.95], truck('articulado'), false, 96), 64, 'Escocia'); assert.equal(capOf([-1.5, 52.4], truck('articulado'), false, 96), 80, 'Inglaterra');
});

test('camión: los límites de la ruta se bajan a los suyos y se apunta dónde', () => {
  const r = route([[-3.7, 40.4], [-3.6, 40.4], [-3.5, 40.4]], true, 120); r.limits[1] = 80;
  assert.deepEqual(capRoute(r, truck('articulado')), []);
  assert.deepEqual([...r.limits], [90, 80]); assert.deepEqual([...r.ownLimit!], [1, 0]);
  const m = route([[-7.6, 33.5], [-7.5, 33.5]], true, 120);
  assert.deepEqual(capRoute(m, truck('articulado')), ['MA']); assert.equal(m.limits[0], 120); assert.equal(m.ownLimit, undefined);
  // Un radar a 120 no autoriza a un camión a ir a 120
  assert.match(hazardPhrase({ id: 'r', kind: 'radar', at: [0, 0], label: '', src: 'osm', limit: 120 }, 500, 90, true), /Límite, 90/);
  assert.match(hazardPhrase({ id: 'r', kind: 'radar', at: [0, 0], label: '', src: 'osm', limit: 60 }, 500, 90, true), /Límite, 60/);
});
