// Consumo con el mapa quieto, sin frenar la CPU: el freno de CPU de Chrome gasta por sí solo casi un núcleo
// y taparía la diferencia. Mide además una página en blanco como referencia del propio navegador.
//   node test/perf/idle.mjs --dist dist --label 2.0 [--profile equilibrado] [--runs 3] [--throttle 1]
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'dist')), runs = +arg('runs', 3), profile = arg('profile', ''), rate = +arg('throttle', 1), SECS = 10;
function chromeCpu() {
  let t = 0;
  for (const d of fs.readdirSync('/proc')) {
    if (!/^\d+$/.test(d)) continue;
    try {
      if (!/chrom/i.test(fs.readlinkSync(`/proc/${d}/exe`))) continue;
      const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'), f = st.slice(st.lastIndexOf(')') + 2).split(' ');
      t += (+f[11] + +f[12]) / 100;
    } catch { /* terminado */ }
  }
  return t;
}
const s = await serve(dist), b = await browser(), out = [];
async function measure(blank) {
  const c = await b.newContext({ viewport: { width: 393, height: 830 }, deviceScaleFactor: 2.75, hasTouch: true, isMobile: true, locale: 'es-ES' });
  await world(c);
  const p = await c.newPage(), cdp = await c.newCDPSession(p);
  if (rate > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  if (blank) await p.goto('about:blank');
  else {
    await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light', ...(profile ? { graphics: profile } : {}) }, camara: { center: [-3.7038, 40.4168], zoom: 15.2 } } });
    await p.goto(s.url);
    await p.waitForSelector('.find-box', { timeout: 60000 });
  }
  await p.waitForTimeout(12000); // que termine de cargar y se asiente
  const a = chromeCpu();
  await p.waitForTimeout(SECS * 1000);
  const pct = ((chromeCpu() - a) / SECS) * 100;
  await c.close();
  return Math.round(pct * 10) / 10;
}
const blank = [], app = [];
for (let i = 0; i < runs; i++) { blank.push(await measure(true)); app.push(await measure(false)); }
await b.close(); s.close();
const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
console.log(JSON.stringify({ label: arg('label', ''), profile: profile || 'por defecto', throttle: rate, blank, app, blank_med: med(blank), app_med: med(app) }));
