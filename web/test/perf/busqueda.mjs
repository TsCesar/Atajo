// Lo que se para la pantalla mientras se busca: se escribe letra a letra, como con el teclado, con los paquetes de lugares de verdad.
//   node test/perf/busqueda.mjs --dist dist --label RC4 --packs /carpeta/con/lugares-es-….atl [--cpu 4] [--runs 3] [--out f.json]
// Se mide el hilo de la interfaz: cuánto tiempo no puede contestar a un toque ni dibujar. Los paquetes se sirven de disco con 60 ms de
// demora por petición; los demás servicios los imita world.mjs. El freno de CPU de Chrome solo frena ese hilo: el tiempo hasta el
// resultado se mide sin freno, para no favorecer a la versión que busca en otro.
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'dist')), label = arg('label', 'dist'), dir = arg('packs', '/tmp/packs6'), cpu = +arg('cpu', 4), runs = +arg('runs', 3), out = arg('out', '');
const QUERIES = ['farmacia san juan', 'museo del jamon', 'casa rufo', 'restaurante el puente', 'karting de leon', 'hotel reina victoria'];
const files = fs.readdirSync(dir).filter((f) => /^lugares-(es|zz)-.*\.atl$/.test(f)), pointer = { v: 1, actualizado: new Date().toISOString(), paises: Object.fromEntries(files.map((f) => [f.split('-')[1].toUpperCase(), { f, v: f.replace(/^lugares-..-|-[0-9a-f]{6}\.atl$/g, ''), size: fs.statSync(`${dir}/${f}`).size, sha256: '', n: 1 }])) };
const fds = new Map(files.map((f) => [f, fs.openSync(`${dir}/${f}`, 'r')]));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function once(s, b, rate) {
  const c = await b.newContext({ viewport: { width: 393, height: 830 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c);
  await c.route('https://github.com/TsCesar/Atajo/releases/download/lugares/**', async (r) => {
    const n = new URL(r.request().url()).pathname.split('/').pop(), m = /bytes=(\d+)-(\d+)/.exec(r.request().headers().range ?? '');
    await pause(60);
    if (n === 'lugares.json') return r.fulfill({ json: pointer });
    if (!fds.has(n) || !m) return r.fulfill({ status: 404, body: '' });
    const b2 = Buffer.alloc(+m[2] - +m[1] + 1), k = fs.readSync(fds.get(n), b2, 0, b2.length, +m[1]);
    return r.fulfill({ status: 206, body: b2.subarray(0, k) });
  });
  const p = await c.newPage();
  await p.addInitScript(() => { const m = (window.__t = { rec: false, long: [], gaps: [] }); new PerformanceObserver((l) => { for (const e of l.getEntries()) if (m.rec) m.long.push(e.duration); }).observe({ type: 'longtask' }); });
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light' } } });
  await p.goto(s.url); await p.waitForSelector('.find-box'); await pause(2500);
  const cdp = await c.newCDPSession(p), res = [];
  await p.click('.find-box'); await p.waitForSelector('.page input, input[type=search]'); await pause(1200);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  const input = p.locator('.page input, input[type=search]').first();
  for (const q of QUERIES) {
    await input.fill(''); await pause(500);
    await p.evaluate(() => { const m = window.__t; m.long = []; m.gaps = []; m.rec = true; let last = performance.now(); const f = (t) => { if (!m.rec) return; m.gaps.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    for (const ch of q) { await p.keyboard.type(ch); await pause(110); }
    const t0 = Date.now(); let first = null;
    // Hasta que deja de cambiar la lista (o cuatro segundos)
    for (let still = 0, was = ''; Date.now() - t0 < 6000 && still < 6; ) { await pause(150); const now = await p.evaluate(() => [...document.querySelectorAll('.s-list .row-title, .page-body .row-title')].slice(0, 8).map((x) => x.textContent).join('|')); if (now && first === null) first = Date.now() - t0; still = now === was ? still + 1 : 0; was = now; }
    const m = await p.evaluate(() => { const m = window.__t; m.rec = false; return { long: m.long, gaps: m.gaps }; });
    res.push({ q, block: m.long.reduce((a, d) => a + Math.max(0, d - 50), 0), worst: Math.max(0, ...m.long), n: m.long.length, gap: Math.max(0, ...m.gaps), first });
  }
  await c.close();
  return res;
}
const med = (a) => { const s = a.filter((x) => x !== null).sort((x, y) => x - y); return s.length ? Math.round(s[Math.floor(s.length / 2)]) : null; };
const s = await serve(dist), b = await browser(), all = [], free = [];
for (let i = 0; i < runs; i++) { all.push(...(await once(s, b, cpu))); free.push(...(await once(s, b, 1))); }
const sum = { label, cpu, runs, bloqueo: med(all.map((x) => x.block)), peor: med(all.map((x) => x.worst)), maximo: Math.round(Math.max(...all.map((x) => x.worst))), hueco: med(all.map((x) => x.gap)), primero: med(free.map((x) => x.first)), consultas: QUERIES.map((q) => ({ q, bloqueo: med(all.filter((x) => x.q === q).map((x) => x.block)), peor: med(all.filter((x) => x.q === q).map((x) => x.worst)), primero: med(free.filter((x) => x.q === q).map((x) => x.first)) })) };
console.log(JSON.stringify(sum, null, 1));
if (out) fs.writeFileSync(out, JSON.stringify(sum, null, 1));
await b.close(); s.close();
