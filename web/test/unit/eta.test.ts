import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoutes } from '../../src/api/routing.ts';
import { bandOf, emptyModel, factor, kindOf, learn, MIN_TRIPS, remaining, timeAt, TripLog, type EtaModel } from '../../src/nav/eta.ts';
import type { Route } from '../../src/types.ts';
import { real } from './valhalla.fixture.ts';

const T0 = new Date(2026, 11, 22, 11, 0, 0).getTime(); // mediodía, hora local
const route = (): Route => parseRoutes(real, 'car', 'valhalla')[0];

/** Metro de la ruta al que se llega en `secs` segundos previstos (búsqueda binaria). */
function dAt(r: Route, secs: number): number {
  let lo = 0, hi = r.line.length;
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (timeAt(r, m) < secs) lo = m;
    else hi = m;
  }
  return lo;
}

/** Recorre la ruta tardando `slow` veces lo previsto; `pause` = [segundo, duración] de una parada. */
function drive(r: Route, slow: number, pause?: [number, number]): TripLog {
  const log = new TripLog(r), total = timeAt(r, r.line.length) * slow;
  let t = T0;
  for (let s = 0; s <= total + 1; s++) {
    // Durante la parada el coche no avanza y el reloj sí
    if (pause && s === pause[0]) for (let k = 0; k < pause[1]; k += 10) log.sample(dAt(r, s / slow), (t += 10000));
    log.sample(dAt(r, Math.min(total, s) / slow), (t += 1000));
  }
  return log;
}

test('tipo de vía y franja horaria', () => {
  assert.equal(kindOf(120, 0), 'autovia');
  assert.equal(kindOf(90, 0), 'carretera');
  assert.equal(kindOf(50, 0), 'urbana');
  assert.equal(kindOf(0, 30), 'autovia', 'sin límite conocido se mira la velocidad prevista');
  assert.equal(kindOf(0, 10), 'urbana');
  assert.deepEqual([3, 8, 12, 18, 23].map(bandOf), ['madrugada', 'manana', 'mediodia', 'tarde', 'noche']);
});

test('aprende que tardas un 25 % más de lo previsto, y lo aplica a lo que queda', () => {
  const r = route();
  let m: EtaModel = emptyModel();
  for (let i = 0; i < MIN_TRIPS; i++) m = learn(m, drive(r, 1.25));
  const keys = Object.keys(m.cells);
  assert.ok(keys.length >= 1, 'alguna casilla');
  const usable = keys.map((k) => factor(m, k)).filter((f): f is number => f !== null);
  // La ruta de prueba es corta (unos minutos): solo cuentan las casillas con 10 minutos de datos
  for (const f of usable) assert.ok(Math.abs(f - 1.25) < 0.05, `factor ${f}`);
  assert.ok(usable.length >= 1, `ninguna casilla con datos suficientes: ${JSON.stringify(m.cells)}`);
  const rem = remaining(r, 0, m, 12);
  assert.equal(rem.learned, true);
  assert.ok(rem.secs > rem.base * 1.05, `${rem.secs} frente a ${rem.base}`);
});

test('nunca supone que conduces por encima del límite legal', () => {
  const r = route();
  // Ir el doble de rápido de lo previsto es ilegal en vías urbanas: el factor no baja de lo legal
  let m: EtaModel = emptyModel();
  for (let i = 0; i < 6; i++) m = learn(m, drive(r, 0.5));
  for (const [k, c] of Object.entries(m.cells)) {
    assert.ok(c.f >= c.min - 1e-9, `${k}: ${c.f} < ${c.min}`);
    assert.ok(c.min > 0.5, `${k}: el mínimo legal (${c.min}) no permite ir al doble`);
  }
});

test('un semáforo cuenta; una parada larga no', () => {
  const r = route(), real = (l: TripLog) => Object.values(l.cells).reduce((s, c) => s + c.real, 0);
  const a = real(drive(r, 1)), light = real(drive(r, 1, [60, 60])), coffee = real(drive(r, 1, [60, 300]));
  assert.ok(Math.abs(light - a - 60) < 15, `semáforo de 60 s: ${a} → ${light}`);
  assert.ok(Math.abs(coffee - a) < 15, `parada de 5 min: ${a} → ${coffee}`);
});

test('sin viajes suficientes no corrige nada', () => {
  const r = route();
  const m = learn(emptyModel(), drive(r, 1.5));
  const rem = remaining(r, 0, m, 12);
  assert.equal(rem.learned, false);
  assert.equal(rem.secs, rem.base);
});

test('guarda el error medio del servidor y del aprendido para compararlos', () => {
  const r = route(), log = drive(r, 1.2);
  const m = learn(emptyModel(), log, { base: 600, learned: 700, real: 720 });
  assert.ok(Math.abs(m.err.base - 120 / 720) < 1e-9);
  assert.ok(Math.abs(m.err.learned - 20 / 720) < 1e-9);
  assert.equal(m.err.n, 1);
});
