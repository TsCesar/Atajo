// Tiempo hasta ver la interfaz, con la CPU frenada, intercalando versiones; con --perfil, en qué se va.
//   node test/perf/boot.mjs --rounds 9 --cpu 6 RC2=<dir> RC3=dist [--perfil]
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const rounds = +arg('rounds', 9), cpu = +arg('cpu', 6), builds = process.argv.slice(2).filter((a) => /^[\w.-]+=/.test(a)).map((a) => [a.slice(0, a.indexOf('=')), path.resolve(a.slice(a.indexOf('=') + 1))]);
const b = await browser(), got = Object.fromEntries(builds.map(([l]) => [l, []])), mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (let r = 0; r < rounds; r++) for (const [l, dir] of r % 2 ? [...builds].reverse() : builds) {
  const s = await serve(dir), c = await b.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c); const p = await c.newPage(), cdp = await c.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await p.addInitScript(() => { window.__ui = 0; new MutationObserver((_, o) => { if (document.querySelector('.find-box')) { window.__ui = performance.now(); o.disconnect(); } }).observe(document, { childList: true, subtree: true }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 2 }); Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }); });
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light' }, camara: { center: [-3.7038, 40.4168], zoom: 15.2 } } });
  const prof = process.argv.includes('--perfil') && r === rounds - 1;
  if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  await p.goto(s.url); await p.waitForSelector('.find-box', { timeout: 60000 });
  got[l].push(Math.round(await p.evaluate(() => window.__ui)));
  if (prof) {
    const { profile } = await cdp.send('Profiler.stop'), self = new Map(), dt = profile.timeDeltas, by = new Map(profile.nodes.map((n) => [n.id, n])), t = new Map(), up = new Map();
    for (const n of profile.nodes) for (const k of n.children ?? []) up.set(k, n.id);
    profile.samples.forEach((id, i) => { const n = by.get(id), f = n.callFrame, k = `${f.functionName || '(anónima)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}:${f.columnNumber}`; self.set(k, (self.get(k) ?? 0) + dt[i]); const seen = new Set(); for (let x = id; x !== undefined; x = up.get(x)) { const g = by.get(x).callFrame, q = `${g.functionName || '(anónima)'} ${g.url.split('/').pop()}:${g.lineNumber + 1}:${g.columnNumber}`; if (!seen.has(q)) { seen.add(q); t.set(q, (t.get(q) ?? 0) + dt[i]); } } });
    const top = (m, n) => [...m].sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `   ${(v / 1000).toFixed(0).padStart(6)} ms  ${k}`).join('\n');
    console.log(`${l}, propio:\n${top(self, 16)}\n${l}, con lo que llama:\n${top(t, 30)}`);
  }
  await c.close(); await s.close?.();
}
for (const [l] of builds) console.log(`${l}: ${mid(got[l])} ms (${Math.min(...got[l])}–${Math.max(...got[l])}) ${got[l].join(' ')}`);
await b.close(); process.exit(0);
