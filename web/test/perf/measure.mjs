// Mide arranque, fluidez del mapa, memoria y peticiones de una compilación web, igual para cualquier versión.
//   node test/perf/measure.mjs --dist dist --label 2.0 --runs 3 --out perf.json [--device movil,tablet] [--profile auto]
// El mapa se mueve con gestos reales (rueda y arrastre) sobre datos de prueba locales, sin red.
// Chrome dibuja por software (SwiftShader) y la CPU se ralentiza 4 veces: es un banco de pruebas
// desfavorable y reproducible, no un móvil. Sirve para comparar versiones y perfiles entre sí.
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'dist')), label = arg('label', path.basename(dist)), runs = +arg('runs', 3), out = arg('out', '');
const DEVICES = {
  movil: { w: 393, h: 830, dpr: 2.75, cpu: 4, at: [196, 330], tablet: false },
  tablet: { w: 1280, h: 800, dpr: 1.5, cpu: 4, at: [860, 380], tablet: true },
  // Lo que dice tener el aparato cambia el perfil que elige «Automático»: tablet grande de 4 GB y móvil básico de 2 GB
  tablet12: { w: 1920, h: 1200, dpr: 1.5, cpu: 4, at: [1200, 560], tablet: true, mem: 4, cores: 8 },
  basico: { w: 360, h: 740, dpr: 2, cpu: 6, at: [180, 300], tablet: false, mem: 2, cores: 4 },
};
const devices = arg('device', 'movil,tablet').split(',');
const profile = arg('profile', '');

const INSTRUMENT = () => {
  const m = (window.__perf = { draws: 0, lastDraw: 0, frames: [], dpf: [], long: [], rec: false, ui: 0 });
  for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
    if (!C) continue;
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const f = C.prototype[k];
      if (f) C.prototype[k] = function (...a) { m.draws++; m.lastDraw = performance.now(); return f.apply(this, a); };
    }
  }
  // El contador de imágenes solo corre mientras se graba: un bucle de animación propio haría
  // trabajar al navegador sin parar y ocultaría lo que gasta la app en reposo
  let last = 0, at = 0, loop = false;
  const tick = (t) => { if (!m.rec) { loop = false; last = 0; return; } if (last) { m.frames.push(t - last); m.dpf.push(m.draws - at); } last = t; at = m.draws; requestAnimationFrame(tick); };
  m.start = () => { m.rec = true; if (!loop) { loop = true; requestAnimationFrame(tick); } };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (m.rec) m.long.push(e.duration); }).observe({ type: 'longtask', buffered: false }); } catch {}
  new MutationObserver((_, o) => { if (document.querySelector('.find-box')) { m.ui = performance.now(); o.disconnect(); } }).observe(document, { childList: true, subtree: true });
};

/**
 * CPU de todos los procesos de Chrome (navegador, GPU por software y página), en segundos. El hilo
 * principal de la página no basta: con SwiftShader el dibujo del mapa ocurre en el proceso de GPU.
 */
function chromeCpu() {
  let t = 0;
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      if (!/chrom/i.test(fs.readlinkSync(`/proc/${d}/exe`))) continue;
      const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'), f = st.slice(st.lastIndexOf(')') + 2).split(' ');
      t += (+f[11] + +f[12]) / 100;
    } catch { /* el proceso ya terminó */ }
  }
  return t;
}

const q = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const r1 = (x) => Math.round(x * 10) / 10;

async function settle(p, quiet = 1500, max = 60000) {
  const t0 = Date.now();
  for (;;) {
    const s = await p.evaluate(() => ({ now: performance.now(), last: __perf.lastDraw, pend: window.__pending ?? 0 }));
    if (s.now - s.last > quiet) return s.last;
    if (Date.now() - t0 > max) return s.last;
    await p.waitForTimeout(250);
  }
}

async function once(s, b, name) {
  const d = DEVICES[name];
  const c = await b.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.dpr, hasTouch: true, isMobile: !d.tablet, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c);
  const reqs = { tiles: 0, api: 0, bytes: 0 };
  c.on('requestfinished', async (r) => {
    const u = r.url();
    if (u.startsWith('http://127.0.0.1')) return;
    if (/openfreemap|amazonaws|eox|ign\.es/.test(u)) reqs.tiles++; else reqs.api++;
    try { reqs.bytes += (await r.sizes()).responseBodySize; } catch {}
  });
  const p = await c.newPage();
  const cdp = await c.newCDPSession(p);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: d.cpu });
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  await p.addInitScript(INSTRUMENT);
  if (d.mem) await p.addInitScript(([m, c]) => { Object.defineProperty(navigator, 'deviceMemory', { get: () => m }); Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => c }); }, [d.mem, d.cores]);
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light', ...(profile ? { graphics: profile } : {}) }, camara: { center: [-3.7038, 40.4168], zoom: 15.2 } } });
  const c0 = chromeCpu();
  await p.goto(s.url);
  await p.waitForSelector('.find-box', { timeout: 60000 });
  const settled = await settle(p);
  const c1 = chromeCpu();
  const m0 = await metrics(), boot = await p.evaluate(() => ({ ui: __perf.ui, draws: __perf.draws }));
  const startReqs = { ...reqs };

  // Gestos: acercar, desplazar y alejar, como haría un usuario
  const [x, y] = d.at;
  await p.mouse.move(x, y);
  await p.evaluate(() => { __perf.frames = []; __perf.dpf = []; __perf.long = []; __perf.start(); });
  const t0 = Date.now();
  for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -300); await p.waitForTimeout(260); }
  for (let k = 0; k < 3; k++) {
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 14; i++) { await p.mouse.move(x - i * 14 * (k % 2 ? -1 : 1), y - i * 9); await p.waitForTimeout(16); }
    await p.mouse.up(); await p.waitForTimeout(350);
  }
  for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(260); }
  await settle(p, 1200);
  const wall = Date.now() - t0;
  const it = await p.evaluate(() => { __perf.rec = false; return { frames: __perf.frames, dpf: __perf.dpf, long: __perf.long }; });
  const m1 = await metrics(), c2 = chromeCpu();
  // Memoria viva: tras forzar la recolección de basura (la medida sin forzarla depende de cuándo pase)
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(300); await cdp.send('HeapProfiler.collectGarbage');
  const live = (await metrics()).JSHeapUsedSize;

  // En reposo: el mapa quieto con la posición puesta no debería gastar casi nada
  await p.waitForTimeout(1000);
  const IDLE = 8, i0 = chromeCpu(), d0 = await p.evaluate(() => __perf.draws);
  await p.waitForTimeout(IDLE * 1000);
  const idleCpu = chromeCpu() - i0, idleDraws = (await p.evaluate(() => __perf.draws)) - d0;

  // Navegación simulada: la cámara sigue al coche sin parar, lo más parecido a conducir
  await p.evaluate((u) => window.__atajo('link', u), 'geo:40.4235,-3.6907');
  await p.click('text=Cómo llegar', { timeout: 30000 }); await p.waitForSelector('.route-card', { timeout: 30000 });
  await p.click('text=Simular'); await p.waitForSelector('.sign', { timeout: 30000 }); await p.waitForTimeout(3000);
  const NAV = 10;
  await p.evaluate(() => { __perf.frames = []; __perf.dpf = []; __perf.start(); });
  const n0 = chromeCpu();
  await p.waitForTimeout(NAV * 1000);
  const navCpu = chromeCpu() - n0, nv = await p.evaluate(() => { __perf.rec = false; return { frames: __perf.frames, dpf: __perf.dpf }; });
  await c.close();
  const navMap = nv.frames.filter((_, i) => nv.dpf[i] > 0);
  const busy = it.frames.filter((_, i) => it.dpf[i] > 0);
  return {
    ui_ms: Math.round(boot.ui), settled_ms: Math.round(settled), boot_draws: boot.draws,
    boot_requests: startReqs.tiles + startReqs.api, boot_kb: Math.round(startReqs.bytes / 1024),
    heap_mb: r1(m0.JSHeapUsedSize / 2 ** 20), heap_after_mb: r1(m1.JSHeapUsedSize / 2 ** 20), heap_live_mb: r1(live / 2 ** 20),
    gesture_s: r1(wall / 1000), frames: it.frames.length, map_frames: busy.length,
    fps: r1((it.frames.length / it.frames.reduce((a, b) => a + b, 0)) * 1000 || 0),
    frame_p50_ms: r1(q(busy, 0.5)), frame_p95_ms: r1(q(busy, 0.95)), frame_max_ms: r1(Math.max(0, ...busy)),
    slow_frames_pct: r1((busy.filter((f) => f > 50).length / Math.max(1, busy.length)) * 100),
    long_tasks: it.long.length, long_ms: Math.round(it.long.reduce((a, b) => a + b, 0)),
    cpu_busy_s: r1(m1.TaskDuration - m0.TaskDuration), draws_per_frame: Math.round(q(it.dpf.filter((x) => x > 0), 0.5)),
    boot_cpu_s: r1(c1 - c0), gesture_cpu_s: r1(c2 - c1),
    idle_cpu_pct: r1((idleCpu / IDLE) * 100), idle_map_draws: idleDraws,
    nav_map_fps: r1(navMap.length / NAV), nav_cpu_pct: r1((navCpu / NAV) * 100), nav_frame_p95_ms: r1(q(navMap, 0.95)),
  };
}

const median = (rs) => Object.fromEntries(Object.keys(rs[0]).map((k) => [k, q(rs.map((r) => r[k]), 0.5)]));
const s = await serve(dist), b = await browser();
const result = { label, profile: profile || 'por defecto', date: new Date().toISOString(), devices: {} };
for (const name of devices) {
  const rs = [];
  for (let i = 0; i < runs; i++) { const r = await once(s, b, name); rs.push(r); console.log(label, name, i + 1, JSON.stringify(r)); }
  result.devices[name] = { median: median(rs), runs: rs };
}
await b.close(); s.close();
if (out) { fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true }); fs.writeFileSync(out, JSON.stringify(result, null, 1)); }
console.log(JSON.stringify(Object.fromEntries(Object.entries(result.devices).map(([k, v]) => [k, v.median])), null, 1));
