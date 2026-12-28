import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Adaptive, decide, qualityFor, Smoothness, type Power } from '../../src/map/quality.ts';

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
  assert.deepEqual(qualityFor('alta', 3), { pixelRatio: 2.4, maxFps: 60, cruiseFps: 60, extras: true, lite: false, fade: 120 }, 'igual que la 1.0');
  assert.equal(qualityFor('equilibrado', 3).pixelRatio, 2);
  assert.equal(qualityFor('equilibrado', 1.5).pixelRatio, 1.5, 'nunca más que la pantalla');
  const r = qualityFor('rendimiento', 2.75), a = qualityFor('ahorro', 2.75);
  assert.ok(r.pixelRatio <= 1.5 && !r.extras && r.lite && r.maxFps === 30 && r.fade === 0);
  assert.ok(a.pixelRatio <= 1.5 && !a.extras && a.lite && a.maxFps === 20);
  assert.equal(qualityFor('ahorro', 0).pixelRatio, 1);
});

test('fluidez: solo cuenta como tirones si el 90 % de las imágenes tarda más de 50 ms, y se mantiene', () => {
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
  // Con el perfil ligero irá fluido, pero no se vuelve al pesado: evita el ir y venir
  t += 300_000;
  run(91, 16);
  assert.deepEqual(seen, [true]);
  assert.equal(s.slow, true);
});

test('tablets: tope de píxeles por perfil; en un móvil no cambia nada', () => {
  // Móvil de 412 × 915 px CSS con densidad 2,625: igual que sin tope
  assert.equal(qualityFor('equilibrado', 2.625, 412 * 915).pixelRatio, 2);
  // Tablet de 10" (1280 × 800 px CSS, densidad 2): se recorta para no pasar de 4 y 2,4 millones
  const eq = qualityFor('equilibrado', 2, 1280 * 800).pixelRatio, fl = qualityFor('rendimiento', 2, 1280 * 800).pixelRatio;
  assert.ok(eq < 2 && eq > 1.9, String(eq));
  assert.ok(Math.abs(fl - 1.5) < 0.01, String(fl));
  assert.ok(1280 * 800 * eq ** 2 <= 4e6 + 1);
  // Nunca por debajo de 1
  assert.equal(qualityFor('ahorro', 3, 3000 * 2000).pixelRatio, 1);
  // Automático en una pantalla grande sin mucha memoria: máxima fluidez
  assert.equal(decide('auto', { memory: 4, cores: 8, pixels: 2560 * 1600 }, null, false).profile, 'rendimiento');
  assert.equal(decide('auto', { memory: 8, cores: 8, pixels: 1080 * 2400 }, null, false).profile, 'equilibrado');
});
test('resolución adaptable: donde sobra fuerza no cambia; donde falta, baja al moverse y vuelve entera al parar', () => {
  const run = (a: Adaptive, dt: number, n: number, goal?: number) => { let k = 0; for (let i = 0; i < n; i++) if (a.frame(dt, goal)) k++; return k; };
  const fast = new Adaptive(); assert.equal(run(fast, 16.7, 300), 0); assert.equal(fast.scale, 1);
  const mid = new Adaptive(); assert.equal(run(mid, 38, 5), 1); assert.equal(mid.scale, 0.8, 'un poco lento: un escalón');
  const slow = new Adaptive(); run(slow, 120, 5); assert.equal(slow.scale, 0.64, 'muy lento: dos de golpe'); run(slow, 120, 20); assert.equal(slow.scale, 0.5, 'y no baja de la mitad');
  // Ya va bien: se queda, y solo tras un buen rato sobrado se prueba con más al volver a moverlo
  slow.rest(); run(slow, 17, 20); slow.rest(); assert.equal(slow.scale, 0.5); run(slow, 17, 80); assert.equal(slow.scale, 0.5, 'en medio del gesto no se sube'); slow.rest(); assert.equal(slow.scale, 0.64);
  // Siguiendo al coche a 30 imágenes por segundo, 33 ms no es ir lento
  const nav = new Adaptive(); assert.equal(run(nav, 33, 100, 33.3), 0); assert.equal(run(nav, 70, 5, 33.3), 1);
  // Los parones de carga no cuentan
  const load = new Adaptive(); for (let i = 0; i < 40; i++) load.frame(i % 4 ? 17 : 900); assert.equal(load.scale, 1);
});
test('en recta bastan la mitad de imágenes, salvo en Alta calidad', () => {
  assert.deepEqual((['alta', 'equilibrado', 'rendimiento', 'ahorro'] as const).map((p) => qualityFor(p, 2).cruiseFps), [60, 30, 24, 15]);
});

