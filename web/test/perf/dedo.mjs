// ¿El mapa sigue al dedo? Gestos táctiles de verdad (uno y dos dedos) enviados al ritmo de una mano, sin esperar a que la app conteste.
//   node test/perf/dedo.mjs --dist dist --label RC5 [--device basico,medio,tablet] [--profile auto,ahorro] [--runs 1] [--out dedo.json]
// La medida de RC4 movía el mapa con el ratón y la rueda: por eso no vio que el mapa se quedaba quieto bajo el dedo.
// Chrome dibuja por software y con la CPU frenada: sirve para comparar versiones en igualdad y para ver si un gesto se pierde, no es un móvil.
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'dist')), label = arg('label', path.basename(dist)), runs = +arg('runs', 1), out = arg('out', ''), verbose = process.argv.includes('--v');
/** Una gama de aparatos, no uno: pantalla, densidad, lo que dicen tener y cuánto se frena la CPU. */
export const DEVICES = {
  potente: { w: 412, h: 915, dpr: 1, cpu: 1, mem: 8, cores: 8 },
  medio: { w: 393, h: 830, dpr: 2.75, cpu: 4, mem: 4, cores: 8 },
  basico: { w: 360, h: 740, dpr: 2, cpu: 6, mem: 2, cores: 4 },
  tablet8: { w: 800, h: 1280, dpr: 1.5, cpu: 4, mem: 4, cores: 8 },
  tablet10: { w: 1280, h: 800, dpr: 1.5, cpu: 4, mem: 4, cores: 8 },
  tablet12: { w: 1920, h: 1200, dpr: 1.5, cpu: 4, mem: 4, cores: 8 },
};
// Para probar una hipótesis: código que se ejecuta en la página antes de los gestos (por ejemplo, anular una función)
const patch = arg('patch', '');
const devices = arg('device', 'potente,medio,basico,tablet8,tablet10').split(','), profiles = arg('profile', 'auto').split(',');

const SPY = () => {
  const s = (window.__dedo = { on: false, f: [], t: [], ev: [] });
  const touch = (e) => { if (s.on) s.t.push([performance.now(), ...[...e.touches].map((t) => [t.clientX, t.clientY])]); };
  addEventListener('touchmove', touch, { capture: true, passive: true });
  s.start = (at) => {
    const m = window.__mapa.map, c = m.getCanvas();
    Object.assign(s, { on: true, f: [], t: [], ev: [], z0: m.getZoom(), geo: m.unproject(at), w0: c.width });
    if (!s.bound) { s.bound = true; for (const k of ['movestart', 'moveend', 'resize', 'dragstart', 'dragend', 'zoomstart', 'zoomend']) m.on(k, () => s.on && s.ev.push([Math.round(performance.now()), k])); }
    const tick = () => { if (!s.on) return; const p = m.project(s.geo); s.f.push([performance.now(), p.x, p.y, m.getZoom(), c.width]); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  };
  // Dibujar es lo que se ve: las imágenes del mapa, no las de la página
  s.draws = 0;
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) { const f = C?.prototype.clear; if (f) C.prototype.clear = function (...a) { s.draws++; return f.apply(this, a); }; }
};
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/** Mueve los dedos por `path(k)` (k de 0 a 1) durante `ms`, a 60 puntos por segundo de reloj. */
async function gesture(p, cdp, at, path, ms) {
  await p.evaluate((a) => __dedo.start(a), at);
  const pts = (k) => path(k).map(([x, y], id) => ({ x, y, id, radiusX: 8, radiusY: 8, force: 1 }));
  const pend = [cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(0) })];
  const t0 = performance.now();
  for (let t = 16; t < ms; t += 16) { const w = t0 + t - performance.now(); if (w > 0) await sleep(w); pend.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(t / ms) })); }
  pend.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(1) }));
  await Promise.all(pend); await sleep(150);
  // Con el dedo todavía puesto: lo que el usuario ve antes de levantarlo
  const r = await p.evaluate(() => { __dedo.on = false; const { f, t, ev, z0, w0 } = __dedo; return { f, t, ev, z0, w0 }; });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return r;
}

/** Cuánto de lo que ha recorrido el dedo ha recorrido el mapa, cuánto rato ha ido a su aire y con qué retraso. */
function readPan(r) {
  const a = r.t[0]?.[1], b = r.t.at(-1)?.[1]; if (!a) return null;
  const f0 = r.f[0], f1 = r.f.at(-1), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  const got = ((f1[1] - f0[1]) * dx + (f1[2] - f0[2]) * dy) / (L * L);
  // Imágenes en que el mapa ha cambiado de sitio y ratos parado con el dedo moviéndose
  let still = 0, last = r.t[0][0]; const gaps = [];
  for (let i = 1; i < r.f.length; i++) if (Math.hypot(r.f[i][1] - r.f[i - 1][1], r.f[i][2] - r.f[i - 1][2]) > 0.3) { gaps.push(r.f[i][0] - last); last = r.f[i][0]; }
  const end = r.t.at(-1)[0]; if (end - last > 60) still = end - last;
  return { sigue: got, imagenes: gaps.length, hueco: Math.round(Math.max(0, ...gaps, still)), medio: Math.round(pct(gaps, 0.5)), parado: Math.round(still), nitidez: Math.min(...r.f.map((x) => x[4])) / r.w0, eventos: r.ev.map((e) => e[1]) };
}
function readPinch(r, want) {
  const z = r.f.at(-1)[3] - r.z0; let last = r.t[0]?.[0] ?? 0; const gaps = [];
  for (let i = 1; i < r.f.length; i++) if (Math.abs(r.f[i][3] - r.f[i - 1][3]) > 0.002) { gaps.push(r.f[i][0] - last); last = r.f[i][0]; }
  return { zoom: +z.toFixed(2), pedido: +want.toFixed(2), sigue: z / want, imagenes: gaps.length, hueco: Math.round(Math.max(0, ...gaps, (r.t.at(-1)?.[0] ?? 0) - last)), nitidez: Math.min(...r.f.map((x) => x[4])) / r.w0, eventos: r.ev.map((e) => e[1]) };
}

async function once(s, b, name, profile, places) {
  const d = DEVICES[name], c = await b.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.dpr, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c, places ? { datos: places } : undefined);
  const p = await c.newPage(), cdp = await c.newCDPSession(p);
  await p.addInitScript(SPY);
  await p.addInitScript(([m, k]) => { Object.defineProperty(navigator, 'deviceMemory', { get: () => m }); Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => k }); }, [d.mem, d.cores]);
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light', ...(profile !== 'auto' ? { graphics: profile } : {}) }, camara: { center: [-3.7038, 40.4168], zoom: 15.2 } } });
  await p.goto(s.url); await p.waitForSelector('.find-box', { timeout: 60000 });
  await p.waitForFunction(() => window.__mapa?.map.areTilesLoaded(), null, { timeout: 60000 }); await sleep(2500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: d.cpu }); await sleep(500);
  // Un sitio del mapa sin nada encima
  const at = await p.evaluate(() => { const W = innerWidth, H = innerHeight; for (let y = H * 0.32; y < H * 0.8; y += 10) for (const x of [0.5, 0.6, 0.7, 0.4]) if (document.elementFromPoint(W * x, y)?.classList.contains('maplibregl-canvas')) return [W * x, y]; return [W / 2, H / 2]; });
  if (patch) await p.evaluate(patch);
  // Quién corta el gesto: MapLibre lo cancela en stop(); se apunta desde dónde se le llama con los dedos puestos
  await p.evaluate(() => { const m = __mapa.map, h = m._handlerManager ?? m.handlers, f = h.stop; __dedo.stops = []; h.stop = function (...a) { if (__dedo.on && !this._updatingCamera) __dedo.stops.push((new Error().stack ?? '').split('\n').slice(2, 7).map((l) => l.trim().replace(/\(.*\/|\)$/g, '').replace(/^at /, '')).join(' < ')); return f.apply(this, a); }; });
  const [x, y] = at, R = Math.min(d.w, d.h), res = { pan: [], pinch: [] };
  const lap = Math.min(130, R * 0.3);
  for (let k = 0; k < 6; k++) {
    const sx = k % 2 ? 1 : -1, sy = k % 3 ? 0.6 : -0.6;
    const r = await gesture(p, cdp, at, (t) => [[x + sx * lap * (t * 1.6 - 0.8), y + sy * lap * (t * 1.2 - 0.6)]], 700);
    res.pan.push(readPan(r)); await sleep(900);
  }
  for (let k = 0; k < 4; k++) {
    const out = k % 2 === 0, d0 = out ? R * 0.16 : R * 0.42, d1 = out ? R * 0.42 : R * 0.16;
    const r = await gesture(p, cdp, at, (t) => { const h = (d0 + (d1 - d0) * t) / 2; return [[x - h * 0.8, y + h * 0.6], [x + h * 0.8, y - h * 0.6]]; }, 700);
    res.pinch.push(readPinch(r, Math.log2(d1 / d0))); await sleep(1000);
  }
  // La nitidez tiene que volver con el dedo ya levantado
  await sleep(1200);
  res.vuelve = await p.evaluate(() => __mapa.map.getCanvas().width) / (await p.evaluate(() => __dedo.w0));
  res.cortes = await p.evaluate(() => __dedo.stops);
  res.perfil = await p.evaluate(() => { try { return JSON.parse(JSON.stringify(__mapa.quality)); } catch { return null; } });
  await c.close();
  return res;
}

const s = await serve(dist), b = await browser(), all = [];
const avg = (a, k) => a.reduce((n, x) => n + (x?.[k] ?? 0), 0) / a.length;
console.log(`${label}\n${'aparato'.padEnd(10)} ${'perfil'.padEnd(12)} arrastre: sigue  peor   imág  hueco(peor)  nitidez | pinza: sigue  peor   imág  hueco  nitidez`);
for (const name of devices) for (const prof of profiles) for (let i = 0; i < runs; i++) {
  const r = await once(s, b, name, prof);
  all.push({ label, name, prof, ...r });
  const f = (n) => (n * 100).toFixed(0).padStart(4) + '%';
  console.log(`${name.padEnd(10)} ${prof.padEnd(12)}           ${f(avg(r.pan, 'sigue'))} ${f(Math.min(...r.pan.map((x) => x.sigue)))} ${avg(r.pan, 'imagenes').toFixed(0).padStart(5)} ${String(Math.max(...r.pan.map((x) => x.hueco))).padStart(8)} ms ${f(Math.min(...r.pan.map((x) => x.nitidez)))}   |       ${f(avg(r.pinch, 'sigue'))} ${f(Math.min(...r.pinch.map((x) => x.sigue)))} ${avg(r.pinch, 'imagenes').toFixed(0).padStart(5)} ${String(Math.max(...r.pinch.map((x) => x.hueco))).padStart(6)} ms ${f(Math.min(...r.pinch.map((x) => x.nitidez)))}  ratio ${r.perfil?.pixelRatio?.toFixed?.(2)}`);
  if (r.cortes.length) console.log(`           gestos cortados por la propia app: ${r.cortes.length} · ${[...new Set(r.cortes)].slice(0, 3).join(' || ')}`);
  if (verbose) console.log(JSON.stringify({ pan: r.pan, pinch: r.pinch }, null, 0));
}
if (out) fs.writeFileSync(out, JSON.stringify(all, null, 1));
await b.close(); s.close();
