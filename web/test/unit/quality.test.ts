import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, Fit, qualityFor, Smoothness, type Power } from '../../src/map/quality.ts';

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
  assert.deepEqual(qualityFor('alta', 3), { id: 'alta', pixelRatio: 2.4, maxFps: 60, cruiseFps: 60, extras: true, lite: false, fade: 300 });
  assert.equal(qualityFor('equilibrado', 3).pixelRatio, 2);
  assert.equal(qualityFor('equilibrado', 1.5).pixelRatio, 1.5, 'nunca más que la pantalla');
  const r = qualityFor('rendimiento', 2.75), a = qualityFor('ahorro', 2.75);
  assert.ok(r.pixelRatio <= 1.5 && !r.extras && r.lite && r.maxFps === 30);
  assert.ok(a.pixelRatio <= 1.5 && !a.extras && a.lite && a.maxFps === 20);
  assert.equal(qualityFor('ahorro', 0).pixelRatio, 1);
  // Con 0, MapLibre recoloca todos los rótulos en cada imagen: los perfiles ligeros trabajaban más que los demás (RC4)
  for (const p of ['alta', 'equilibrado', 'rendimiento', 'ahorro'] as const) assert.ok(qualityFor(p, 2).fade >= 200, `${p}: los rótulos no se recolocan en cada imagen`);
});

test('fluidez: se nota al arrastrar, o el procesador no da abasto aunque el mapa esté quieto; y se mantiene', () => {
  const make = () => { const seen: boolean[] = [], s = new Smoothness((x) => seen.push(x), 30); let t = 0; return { seen, s, run: (n: number, dt: number, cpu = 0, moving = true) => { for (let i = 0; i < n; i++) s.frame((t += dt), cpu, moving); } }; };
  const a = make();
  a.run(31, 16); assert.deepEqual(a.seen, [], '60 por segundo no son tirones');
  a.run(31, 38); assert.deepEqual(a.seen, [], '26 por segundo tampoco');
  // Pausas largas (mapa quieto) no cuentan como imágenes lentas
  a.run(40, 2000); assert.deepEqual(a.seen, []);
  a.run(31, 80); assert.deepEqual(a.seen, [true], '12 por segundo sí');
  // Con el perfil ligero irá fluido, pero no se vuelve al pesado: evita el ir y venir
  a.run(91, 16); assert.deepEqual(a.seen, [true]); assert.equal(a.s.slow, true);
  // Un equipo muy lento (tres imágenes por segundo) también es ir a tirones: la RC4 lo tomaba por mapa quieto y no lo veía nunca
  const b = make(); b.run(31, 330); assert.deepEqual(b.seen, [true]);
  // Sin haber movido el mapa: si cada imagen ocupa el procesador 40 ms, el equipo es justo y se sabe ya
  const c = make(); c.run(31, 1000, 40, false); assert.deepEqual(c.seen, [true]);
  const d = make(); d.run(90, 1000, 9, false); assert.deepEqual(d.seen, []);
  // Los primeros dibujos compilan y cargan: unos pocos lentos entre muchos normales no dicen nada
  const e = make(); e.run(10, 100, 90, false); e.run(50, 100, 8, false); assert.deepEqual(e.seen, []);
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
test('resolución: solo se decide al parar, un escalón cada vez, y solo si lo que tarda es dibujar', () => {
  const move = (f: Fit, dt: number, cpu: number, n = 20) => { for (let i = 0; i < n; i++) f.frame(dt, cpu); return f.rest(); };
  const fast = new Fit(); assert.ok(!move(fast, 16.7, 6) && !move(fast, 16.7, 6) && !move(fast, 30, 6)); assert.equal(fast.scale, 1);
  const gpu = new Fit(); assert.equal(move(gpu, 90, 12), false, 'un movimiento malo puede ser casualidad'); assert.equal(gpu.scale, 1);
  assert.equal(move(gpu, 90, 12), true); assert.equal(gpu.scale, 0.85);
  assert.equal(move(gpu, 90, 12), false); assert.equal(move(gpu, 90, 12), true); assert.equal(gpu.scale, 0.72);
  move(gpu, 90, 12); assert.equal(move(gpu, 90, 12), false); assert.equal(gpu.scale, 0.72, 'y de ahí no baja');
  for (let i = 0; i < 10; i++) move(gpu, 16, 4); assert.equal(gpu.scale, 0.72, 'ni vuelve a subir: la nitidez no va y viene');
  // Si lo que falta es procesador, con menos puntos iría igual de lento y encima borroso
  const cpu = new Fit(); for (let i = 0; i < 6; i++) assert.equal(move(cpu, 90, 70), false); assert.equal(cpu.scale, 1);
  // Un toque corto no da para juzgar, y un hueco de varios segundos no es una imagen
  const few = new Fit(); for (let i = 0; i < 6; i++) assert.equal(move(few, 90, 10, 3), false); assert.equal(few.scale, 1);
  const load = new Fit(); for (let i = 0; i < 6; i++) assert.equal(move(load, 5000, 10), false); assert.equal(load.scale, 1);
  // La próxima vez empieza por donde se quedó
  assert.equal(new Fit(1).scale, 0.85); assert.equal(new Fit(9).scale, 0.72); assert.equal(new Fit(NaN).scale, 1);
});
test('resolución: una gráfica que tarda más de 160 ms en cada imagen baja del todo a la primera, también si tarda más de un segundo', () => {
  const move = (f: Fit, dt: number, cpu: number, n: number) => { for (let i = 0; i < n; i++) f.frame(dt, cpu); return f.rest(); };
  for (const dt of [200, 900, 1800]) { const f = new Fit(); assert.equal(move(f, dt, 12, 3), true, `${dt} ms`); assert.equal(f.scale, 0.72); assert.equal(move(f, dt, 12, 9), false); }
  // Recién puesto el mapa se prueba con unas imágenes seguidas, sin esperar a que alguien lo arrastre
  const slow = new Fit(); assert.equal(slow.probe([240, 260, 250], [10, 9, 11]), true); assert.equal(slow.scale, 0.72); assert.equal(slow.probe([240, 260, 250], [10, 9, 11]), false, 'ya está abajo del todo');
  const ok = new Fit(); assert.equal(ok.probe([16, 17, 33], [5, 5, 5]), false); assert.equal(ok.probe([400, 420, 410], [380, 400, 390]), false, 'lo que falta es procesador'); assert.equal(ok.probe([300, 300], [5, 5]), false, 'con dos no basta'); assert.equal(ok.scale, 1);
});
test('en recta bastan la mitad de imágenes, salvo en Alta calidad', () => {
  assert.deepEqual((['alta', 'equilibrado', 'rendimiento', 'ahorro'] as const).map((p) => qualityFor(p, 2).cruiseFps), [60, 30, 24, 15]);
});

