// En qué módulo se va el arranque, con la CPU frenada seis veces.   node tools/legible.mjs /tmp/leg && node test/perf/modulos.mjs /tmp/leg
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
import fs from 'node:fs';
const dir = process.argv[2], b = await browser(), s = await serve(dir), c = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
await world(c); const src = fs.readFileSync(dir + '/app.js', 'utf8').split('\n');
const sum = new Map(), N = 4; let total = 0;
for (let r = 0; r < N; r++) {
  const p = await c.newPage(), cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light' }, camara: { center: [-3.7038, 40.4168], zoom: 15.2 } } });
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start');
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(800);
  const { profile } = await cdp.send('Profiler.stop'), by = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map();
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + profile.timeDeltas[i]));
  const tot = (n) => (self.get(n.id) ?? 0) + (n.children ?? []).reduce((a, k) => a + tot(by.get(k)), 0);
  const top = profile.nodes.filter((n) => /app\.js$/.test(n.callFrame.url) && n.callFrame.lineNumber <= 1 && n.callFrame.functionName === '').sort((a, b) => tot(b) - tot(a))[0];
  let main = top; while (main.children?.length === 1 && by.get(main.children[0]).callFrame.lineNumber < 3) main = by.get(main.children[0]);
  if (r === 0) { await p.close(); continue; }
  total += tot(main);
  const add = (k, v) => sum.set(k, (sum.get(k) ?? 0) + v);
  add('(propio)', self.get(main.id) ?? 0);
  for (const k of main.children ?? []) { const n = by.get(k); add(`${n.callFrame.functionName || '(anónima)'} :${n.callFrame.lineNumber + 1}`, tot(n)); }
  // cuánto tarda cada módulo él solo, con lo que llama que no sea otro módulo
  const mod = (n) => /^(src|node_modules)\//.test(n.callFrame.functionName);
  const walk = (n, cur) => { const me = mod(n) ? n.callFrame.functionName : cur; if (me) add('· ' + me, self.get(n.id) ?? 0); for (const k of n.children ?? []) walk(by.get(k), me); };
  walk(main, '');
  await p.close();
}
console.log('total', (total / (N - 1) / 1000).toFixed(0), 'ms'); for (const [k, v] of [...sum].sort((a, b) => b[1] - a[1]).slice(0, 40)) console.log(`${(v / (N - 1) / 1000).toFixed(1).padStart(7)} ms ${k}`);
await b.close(); s.close(); process.exit(0);
