import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, qualityFor, Smoothness, type Power } from '../../src/map/quality.ts';

const ok: Power = { save: false, level: 80, charging: false, thermal: 0 };
const strong = { memory: 8, cores: 8 };

test('automático: equilibrado si todo va bien, nunca alta calidad por su cuenta', () => {
  assert.equal(decide('auto', strong, ok, false).profile, 'equilibrado');
  assert.equal(decide('auto', strong, { ...ok, charging: true, level: 100 }, false).profile, 'equilibrado');
  assert.equal(decide('auto', strong, null, false).profile, 'equilibrado', 'en el navegador no hay datos de batería');
});

test('automático: lo que protege el teléfono va primero', () => {
  assert.deepEqual(decide('auto', strong, { ...ok, save: true }, false), { profile: 'ahorro', why: 'El teléfono está en modo ahorro de batería' });
  assert.equal(decide('auto', strong, { ...ok, thermal: 3 }, false).profile, 'ahorro');
  assert.equal(decide('auto', strong, { ...ok, thermal: 2 }, false).profile, 'rendimiento');
  assert.equal(decide('auto', strong, { ...ok, level: 12 }, false).profile, 'ahorro');
  assert.match(decide('auto', strong, { ...ok, level: 12 }, false).why, /12 %/);
  assert.equal(decide('auto', strong, { ...ok, level: 12, charging: true }, false).profile, 'equilibrado', 'cargando no hace falta ahorrar');
  assert.equal(decide('auto', strong, { ...ok, level: -1 }, false).profile, 'equilibrado', 'nivel desconocido no es poca batería');
});

test('automático: tirones medidos o teléfono modesto llevan a rendimiento', () => {
  assert.equal(decide('auto', strong, ok, true).profile, 'rendimiento');
  assert.equal(decide('auto', { memory: 2, cores: 8 }, ok, false).profile, 'rendimiento');
  assert.equal(decide('auto', { memory: 4, cores: 4 }, ok, false).profile, 'rendimiento');
  assert.equal(decide('auto', {}, ok, false).profile, 'equilibrado', 'sin datos del teléfono no se supone lo peor');
});

test('un perfil elegido a mano se respeta siempre', () => {
  for (const p of ['alta', 'equilibrado', 'rendimiento', 'ahorro'] as const) assert.deepEqual(decide(p, { memory: 1, cores: 2 }, { ...ok, save: true, thermal: 4 }, true), { profile: p, why: '' });
});

test('qué recorta cada perfil', () => {
  assert.deepEqual(qualityFor('alta', 3), { pixelRatio: 2.4, maxFps: 60, extras: true, lite: false, fade: 120 }, 'igual que la 1.0');
  assert.equal(qualityFor('equilibrado', 3).pixelRatio, 2);
  assert.equal(qualityFor('equilibrado', 1.5).pixelRatio, 1.5, 'nunca más que la pantalla');
  const r = qualityFor('rendimiento', 2.75), a = qualityFor('ahorro', 2.75);
  assert.ok(r.pixelRatio <= 1.5 && !r.extras && r.lite && r.maxFps === 30 && r.fade === 0);
  assert.ok(a.pixelRatio <= 1.5 && !a.extras && a.lite && a.maxFps === 20);
  assert.equal(qualityFor('ahorro', 0).pixelRatio, 1);
});

test('fluidez: solo cuenta como tirones si el 90 % de las imágenes tarda más de 50 ms', () => {
  const seen: boolean[] = [], s = new Smoothness((x) => seen.push(x), 30);
  let t = 0;
  const run = (n: number, dt: number) => { for (let i = 0; i < n; i++) s.frame((t += dt)); };
  run(31, 16);
  assert.deepEqual(seen, [], '60 por segundo no son tirones');
  run(31, 40);
  assert.deepEqual(seen, [], '25 por segundo tampoco');
  // Pausas largas (mapa quieto) no cuentan como imágenes lentas
  for (let i = 0; i < 40; i++) { t += 2000; s.frame(t); }
  assert.deepEqual(seen, []);
  run(31, 80);
  assert.deepEqual(seen, [true], '12 por segundo sí');
  // Para volver pide holgura y al menos dos minutos desde el último cambio
  run(31, 16);
  assert.deepEqual(seen, [true], 'antes de dos minutos no cambia');
  t += 130_000;
  s.frame(t);
  run(31, 30);
  assert.deepEqual(seen, [true], 'a 33 por segundo todavía no hay holgura');
  run(61, 16);
  assert.deepEqual(seen, [true, false]);
});
