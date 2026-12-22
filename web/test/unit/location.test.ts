import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoutes } from '../../src/api/routing.ts';
import { NavEngine, Simulator } from '../../src/nav/engine.ts';
import { JumpFilter, qualityOf } from '../../src/nav/fixes.ts';
import type { Fix } from '../../src/types.ts';
import { real } from './valhalla.fixture.ts';

const T0 = 1_800_000_000_000;
const at = (lat: number, lng: number, acc: number, t: number, extra: Partial<Fix> = {}): Fix => ({ lat, lng, acc, speed: null, brg: null, t, ...extra });
/** Desplaza una posición `m` metros hacia el este. */
const east = (f: Fix, m: number, acc: number, dt: number): Fix => at(f.lat, f.lng + m / (111_195 * Math.cos((f.lat * Math.PI) / 180)), acc, f.t + dt);

test('calidad de la posición: exacta, aproximada, vieja o ninguna', () => {
  const f = at(40.4, -3.7, 8, T0);
  assert.equal(qualityOf(null, T0, true), 'none');
  assert.equal(qualityOf(f, T0 + 1000, true), 'gps');
  assert.equal(qualityOf(f, T0 + 1000, false), 'approx', 'con permiso aproximado nunca se presenta como exacta');
  assert.equal(qualityOf({ ...f, acc: 400 }, T0 + 1000, true), 'approx', 'una posición de antenas no es exacta');
  assert.equal(qualityOf(f, T0 + 46_000, true), 'old', 'sin novedades en 45 s pasa a ser vieja');
  assert.equal(qualityOf({ ...f, old: true }, T0, true), 'old', 'la última conocida de Android llega marcada como vieja');
  assert.equal(qualityOf({ ...f, src: 'sim', t: T0 - 999_999 }, T0, true), 'gps', 'la simulación no envejece');
});

test('filtro de saltos: descarta una posición imposible y acepta el movimiento normal', () => {
  const j = new JumpFilter(), a = at(40.4, -3.7, 10, T0);
  assert.ok(j.accept(a, east(a, 30, 10, 1000)), '30 m en 1 s (108 km/h) es normal');
  assert.ok(!j.accept(a, east(a, 2000, 40, 3000)), '2 km en 3 s no es real');
  assert.ok(j.accept(a, east(a, 2000, 20, 3000)), 'una posición muy precisa (≤ 25 m) se acepta siempre');
  assert.ok(j.accept({ ...a, old: true }, east(a, 2000, 40, 3000)), 'si la anterior era vieja no hay con qué comparar');
  assert.ok(j.accept({ ...a, acc: 120 }, east(a, 2000, 40, 3000)), 'si la anterior era mala tampoco');
  assert.ok(j.accept(null, a));
});

test('filtro de saltos: si varias posiciones seguidas coinciden, el error era la anterior', () => {
  const j = new JumpFilter(), a = at(40.4, -3.7, 10, T0);
  const far = east(a, 3000, 40, 2000);
  assert.ok(!j.accept(a, far));
  assert.ok(!j.accept(a, { ...east(far, 10, 40, 1000) }));
  assert.ok(j.accept(a, { ...east(far, 15, 40, 2000) }), 'la tercera que coincide se acepta');
  // Y tras aceptarla, el filtro empieza de cero
  assert.ok(!j.accept(a, east(a, 5000, 40, 9000)));
});

test('filtro de saltos: saltos que no coinciden entre sí no se aceptan nunca', () => {
  const j = new JumpFilter(), a = at(40.4, -3.7, 10, T0);
  for (let i = 1; i <= 6; i++) assert.ok(!j.accept(a, east(a, 2000 * i, 40, 1000 * i)), `salto ${i}`);
});

/** Conduce por la ruta real del fixture y corta el GPS entre `from` y `to` metros. */
function tunnel(from: number, to: number, still = false) {
  const r = parseRoutes(real, 'car', 'valhalla')[0], e = new NavEngine(r, { say: () => {}, onOffRoute: () => {}, onArrive: () => {} });
  const sim = new Simulator(r), out: { d: number; real: number; est: boolean; unc: number }[] = [];
  let t = T0;
  for (let i = 0; i < 3000; i++) {
    const f = sim.step(1, t, 0);
    if (!f) break;
    const silent = sim.d > from && sim.d < to;
    if (silent && still) e.setMotion('still');
    const s = silent ? e.tick(t) : e.update(f);
    out.push({ d: s.d, real: sim.d, est: s.estimated, unc: s.uncertainty });
    t += 1000;
    if (sim.d > to + 300 || s.status === 'arrived') break;
  }
  return out;
}

test('sin GPS la posición estimada lleva un margen de error que crece, y se borra al volver el GPS', () => {
  const x = tunnel(2100, 2400), est = x.filter((s) => s.est);
  assert.ok(est.length > 5, `estimadas: ${est.length}`);
  assert.ok(est.every((s) => s.unc >= 12), 'una estimación nunca se presenta como exacta');
  assert.ok(est.at(-1)!.unc > est[0].unc, `el margen crece: ${est[0].unc} → ${est.at(-1)!.unc}`);
  // El margen anunciado cubre el error real de la estimación
  assert.ok(est.every((s) => Math.abs(s.d - s.real) <= s.unc), JSON.stringify(est.map((s) => [Math.round(s.d - s.real), s.unc])));
  const back = x.filter((s) => s.real > 2450);
  assert.ok(back.length && back.every((s) => !s.est && s.unc === 0), 'con GPS otra vez la posición vuelve a ser medida');
});

test('si el acelerómetro dice que el coche está parado, la estimación no avanza', () => {
  const x = tunnel(2100, 2400, true), est = x.filter((s) => s.est);
  assert.ok(est.length > 3);
  const first = est[0].d;
  assert.ok(est.every((s) => Math.abs(s.d - first) < 1), `avanza parado: ${est.map((s) => Math.round(s.d)).join(' ')}`);
});
