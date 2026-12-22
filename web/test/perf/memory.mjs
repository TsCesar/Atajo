// Memoria JS de verdad tras los gestos: se mide antes y después de forzar la recolección de basura,
// junto con las teselas pedidas y la resolución efectiva del lienzo del mapa.
//   node test/perf/memory.mjs --dist dist --label 2.0 [--device tablet] [--runs 2] [--profile equilibrado]
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'dist')), label = arg('label', path.basename(dist)), runs = +arg('runs', 2), profile = arg('profile', '');
const DEV = { movil: { w: 393, h: 830, dpr: 2.75, at: [196, 330], tablet: false }, tablet: { w: 1280, h: 800, dpr: 1.5, at: [860, 380], tablet: true } }[arg('device', 'tablet')];
const s = await serve(dist), b = await browser(), out = [];
for (let r = 0; r < runs; r++) {
  const c = await b.newContext({ viewport: { width: DEV.w, height: DEV.h }, deviceScaleFactor: DEV.dpr, hasTouch: true, isMobile: !DEV.tablet, locale: 'es-ES' });
  await world(c);
  let tiles = 0;
  c.on('request', (q) => { if (/openfreemap/.test(q.url()) && /\.pbf/.test(q.url())) tiles++; });
  const p = await c.newPage(), cdp = await c.newCDPSession(p);
  await cdp.send('Performance.enable');
  const heap = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value / 2 ** 20;
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light', ...(profile ? { graphics: profile } : {}) }, camara: { center: [-3.7038, 40.4168], zoom: 15.2 } } });
  await p.goto(s.url); await p.waitForSelector('.find-box', { timeout: 60000 }); await p.waitForTimeout(4000);
  const [x, y] = DEV.at;
  await p.mouse.move(x, y);
  for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, -300); await p.waitForTimeout(260); }
  for (let k = 0; k < 3; k++) {
    await p.mouse.move(x, y); await p.mouse.down();
    for (let i = 1; i <= 14; i++) { await p.mouse.move(x - i * 14 * (k % 2 ? -1 : 1), y - i * 9); await p.waitForTimeout(16); }
    await p.mouse.up(); await p.waitForTimeout(350);
  }
  for (let i = 0; i < 5; i++) { await p.mouse.wheel(0, 300); await p.waitForTimeout(260); }
  await p.waitForTimeout(3000);
  const raw = await heap();
  await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(500); await cdp.send('HeapProfiler.collectGarbage');
  const live = await heap();
  const cv = await p.evaluate(() => { const c = document.querySelector('#map canvas'); return c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null; });
  out.push({ raw: +raw.toFixed(1), live: +live.toFixed(1), tiles, canvas: cv && `${cv.w}×${cv.h} (${(cv.w / cv.cw).toFixed(2)}x)` });
  await c.close();
}
await b.close(); s.close();
console.log(JSON.stringify({ label, device: arg('device', 'tablet'), profile: profile || 'por defecto', runs: out }));
