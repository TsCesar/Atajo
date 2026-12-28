/** Coche eléctrico: gasto por velocidad, dónde cargar y qué se dice cuando no se sabe. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { chargeMinutes, energyAt, energyOf, planCharges, speedFactor, type Charger } from '../../src/nav/ev.ts';
import { choose, emptyMemory, needs, reason, type Candidate, type Context } from '../../src/nav/smartstops.ts';
import { Line, type LngLat } from '../../src/util/geo.ts';

/** Ruta recta de `km` kilómetros a velocidad constante, con un vértice cada diez. */
const road = (km: number, kmh: number) => { const n = Math.round(km / 10), line = new Line(Array.from({ length: n + 1 }, (_, i): LngLat => [-3 + (i * 10) / (111.195 * Math.cos((40 * Math.PI) / 180)), 40])); return { line, times: Float64Array.from(line.cum, (d) => d / (kmh / 3.6)) }; };
const car = { kwh: 60, use: 17, kw: 120 }, trip = { now: 80, min: 10, end: 15 };
const at = (id: string, km: number, o: Partial<Charger> = {}): Charger => ({ id, name: id, at: [0, 0], d: km * 1000, off: 100, kw: 150, fits: true, ...o });

test('gasto: a 90 km/h, el del coche; a 120, bastante más; en ciudad, algo menos', () => {
  assert.equal(speedFactor(90), 1); assert.ok(speedFactor(120) > 1.3 && speedFactor(120) < 1.45); assert.equal(speedFactor(30), 0.85);
  const r = road(100, 90), e = energyOf(r, 17); assert.ok(Math.abs(e[e.length - 1] - 17) < 0.1, `${e[e.length - 1]} kWh`);
  assert.ok(Math.abs(energyAt(r, e, r.line.length / 2) - 8.5) < 0.1);
});
test('si la batería llega, no se propone cargar', () => {
  const p = planCharges(road(150, 100), car, trip, [at('a', 70)]);
  assert.ok(p.ok); assert.equal(p.stops.length, 0); assert.ok(p.arrive > 15 && p.arrive < 40, `llega con ${p.arrive}`);
});
test('si no llega, se para lo más lejos que se puede, en un cargador rápido, con el conector y cerca de la ruta', () => {
  const p = planCharges(road(350, 110), car, trip, [at('pronto', 40), at('lento', 178, { kw: 11 }), at('otro conector', 176, { fits: false }), at('bueno', 172), at('lejos', 300)]);
  assert.ok(p.ok, 'no encuentra cómo llegar'); assert.equal(p.stops[0].c.id, 'bueno');
  assert.ok(p.stops[0].from >= 10, `llega al cargador con ${p.stops[0].from}`); assert.ok(p.stops[0].to <= 92 && p.arrive >= 15);
  assert.ok(p.stops[0].minutes > 10 && p.stops[0].minutes < 60, `${p.stops[0].minutes} min`);
});
test('viaje largo: varias cargas, y ninguna deja la batería por debajo del mínimo', () => {
  const p = planCharges(road(900, 110), car, trip, Array.from({ length: 30 }, (_, i) => at(`c${i}`, 25 + i * 30)));
  assert.ok(p.ok); assert.ok(p.stops.length >= 3 && p.stops.length <= 6, `${p.stops.length} cargas`);
  assert.ok(p.stops.every((s) => s.from >= 10 && s.to > s.from)); assert.ok(p.arrive >= 15);
});
test('sin cargadores a tiempo se dice desde dónde, no se inventa una ruta', () => {
  const p = planCharges(road(500, 110), car, trip, [at('a', 150)]);
  assert.equal(p.ok, false); assert.ok(p.stuck! >= 150000 - 1); assert.ok(p.arrive < 0);
  assert.equal(planCharges(road(500, 110), car, trip, []).stuck, 0);
});
test('una carga ya puesta en la ruta cuenta, y con ella no se pide otra', () => {
  const p = planCharges(road(300, 100), car, trip, [at('x', 200)], [at('puesta', 150, { off: 0 })]);
  assert.ok(p.ok); assert.deepEqual(p.stops.map((s) => s.d), [150000]);
});
test('sin potencia conocida se cuenta la carga como lenta', () => {
  assert.ok(chargeMinutes(car, null, 20, 60) > 100); assert.ok(chargeMinutes(car, 150, 20, 60) < 25);
});
test('paradas inteligentes: con la batería conocida solo se propone cargar si no llega', () => {
  const c: Context = { now: 1e12, hour: 11, driven: 1800, drivenM: 5e4, leftS: 9000, leftM: 25e4, d: 5e4, toNext: 1e5, speed: 30 };
  assert.equal(needs({ ...c, battery: { now: 60, arrive: 25, end: 15 } }).charge, 0);
  assert.equal(needs({ ...c, battery: { now: 30, arrive: -20, end: 15 } }).charge, 1);
  assert.match(reason('charge', { ...c, battery: { now: 30, arrive: -20, end: 15 } }), /30 % de batería, según el cálculo/);
  const l: Candidate[] = [{ id: 'g', name: 'Gasolinera', cats: ['fuel'], at: [0, 0], d: 8e4, off: 100, open: null }, { id: 'e', name: 'Cargador', cats: ['charge'], at: [0, 0], d: 9e4, off: 200, open: null }];
  const cats = { rest: false, fuel: false, charge: true, food: false, cafe: false, wc: false, sight: false, parking: false, market: false, hotel: false };
  assert.equal(choose(l, { ...c, battery: { now: 30, arrive: -20, end: 15 } }, { freq: 'relevant', cats, learn: false }, emptyMemory())?.c.id, 'e');
  assert.equal(choose(l, { ...c, battery: { now: 70, arrive: 30, end: 15 } }, { freq: 'relevant', cats, learn: false }, emptyMemory()), null);
});
