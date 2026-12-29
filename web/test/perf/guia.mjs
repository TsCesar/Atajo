// «Qué ver cerca» con los paquetes de lugares de verdad: cuánto tarda en salir la primera tarjeta, en estar entera y cuánto para la pantalla.
//   node test/perf/guia.mjs --dist dist --label RC5 [--cpu 4] [--at lng,lat] [--runs 3] [--ir 'Todo el municipio']
// Los paquetes (PACKS, un JSON {CC: fichero[+cambios]}) se sirven de disco con 60 ms de demora por petición; las fotos, con 120 ms.
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'dist')), label = arg('label', path.basename(dist)), cpu = +arg('cpu', 4), runs = +arg('runs', 3), at = arg('at', '-5.5671,42.5987').split(',').map(Number), ir = arg('ir', ''), foto = arg('foto', ''), tira = arg('tira', ''), espera = +arg('espera', 7000);
const packs = Object.entries(JSON.parse(fs.readFileSync(process.env.PACKS ?? '/tmp/packs-fin.json', 'utf8'))).map(([cc, f]) => [cc, f.split('+')[0]]).filter(([, f]) => fs.existsSync(f));
const fds = new Map(packs.map(([, f]) => [path.basename(f), fs.openSync(f, 'r')])), pause = (ms) => new Promise((r) => setTimeout(r, ms));
const pointer = { v: 1, actualizado: new Date().toISOString(), paises: Object.fromEntries(packs.map(([cc, f]) => [cc, { f: path.basename(f), v: path.basename(f).replace(/^lugares-\w+-|\.atl$/g, '').slice(0, 10), size: fs.statSync(f).size, sha256: '', n: 1 }])) };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const s = await serve(dist), b = await browser(), all = [];
for (let i = 0; i < runs; i++) {
  const c = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c);
  let req = 0, img = 0, bytes = 0;
  await c.route('https://github.com/TsCesar/Atajo/releases/download/lugares/**', async (r) => {
    const n = new URL(r.request().url()).pathname.split('/').pop(), m = /bytes=(\d+)-(\d+)/.exec(r.request().headers().range ?? '');
    await pause(60); if (n === 'lugares.json') return r.fulfill({ json: pointer });
    if (!fds.has(n) || !m) return r.fulfill({ status: 404, body: '' });
    req++; const b2 = Buffer.alloc(+m[2] - +m[1] + 1), k = fs.readSync(fds.get(n), b2, 0, b2.length, +m[1]); bytes += k; return r.fulfill({ status: 206, body: b2.subarray(0, k) });
  });
  await c.route(/wikimedia\.org/, async (r) => { img++; await pause(120); return r.fulfill({ body: PNG, contentType: 'image/png' }); });
  const p = await c.newPage();
  await p.addInitScript(() => {
    const m = (window.__g = { t0: 0, uno: 0, fin: 0, long: 0, peor: 0, n: 0 }); let last = performance.now();
    setInterval(() => { const n = performance.now(), d = n - last - 16; if (m.t0 && !m.fin && d > 50) { m.long += d; m.peor = Math.max(m.peor, d); } last = n; }, 16);
    new MutationObserver(() => { const k = document.querySelectorAll('.xcard').length; if (m.t0 && k && !m.uno) m.uno = performance.now(); if (m.t0 && k && !m.vista) { const see = () => { const d = document.querySelector('.disc'); if (!d || +getComputedStyle(d).opacity < 0.6) m.vista = performance.now(); else requestAnimationFrame(see); }; m.vista = 0; if (!m.mira) { m.mira = 1; see(); } } if (k !== m.n) { m.n = k; m.last = performance.now(); } }).observe(document, { childList: true, subtree: true });
  });
  await fakeAndroid(p, { at, store: { ajustes: { theme: 'light', ...JSON.parse(arg('ajustes', '{}')) } } }); await p.goto(s.url); await p.waitForSelector('.find-box'); await pause(espera);
  const cdp = await c.newCDPSession(p); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const mide = async (tocar) => { req = img = bytes = 0; await p.evaluate(() => Object.assign(window.__g, { t0: 0, uno: 0, vista: 0, mira: 0, fin: 0, long: 0, peor: 0, n: 0, last: 0 })); await p.evaluate(tocar[0], tocar[1]); await p.waitForFunction(() => window.__g.uno > 0, null, { timeout: 60000 }); await p.waitForFunction(() => performance.now() - window.__g.last > 2500 && !document.querySelector('.busy'), null, { timeout: 90000 }); return p.evaluate(() => { const m = window.__g; m.fin = 1; return { primera: Math.round(m.uno - m.t0), vista: Math.round((m.vista || m.uno) - m.t0), entera: Math.round(m.last - m.t0), parada: Math.round(m.long), peor: Math.round(m.peor), tarjetas: m.n }; }); };
  const prof = process.argv.includes('--perfil') && !i; if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }
  // --tira: los fotogramas de la apertura, con su momento, para mirarlos seguidos
  const marks = []; let film = Promise.resolve(), t0 = 0;
  if (tira && !i) {
    cdp.on('Page.screencastFrame', (e) => { const t = e.metadata.timestamp * 1000; t0 ||= t; marks.push(Math.round(t - t0)); fs.writeFileSync(`${tira}-${String(marks.length).padStart(3, '0')}.jpg`, Buffer.from(e.data, 'base64')); void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); });
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 330, maxHeight: 720 }); film = pause(2600).then(() => cdp.send('Page.stopScreencast'));
  }
  const r = await mide([() => { window.__g.t0 = performance.now(); document.querySelector('.hero-sights').click(); }]); all.push({ ...r, peticiones: req, fotos: img, KB: Math.round(bytes / 1024) });
  if (prof) {
    // Tiempo propio y total por función, sin contar dos veces la recursión
    const { profile } = await cdp.send('Profiler.stop'), by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(); for (const n of profile.nodes) for (const k of n.children ?? []) up.set(k, n.id);
    const self = new Map(), tot = new Map(), name = (n) => `${n.callFrame.functionName || '(anónima)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
    profile.samples.forEach((id, k) => { const dt = profile.timeDeltas[k] / 1000; self.set(name(by.get(id)), (self.get(name(by.get(id))) ?? 0) + dt); const seen = new Set(); for (let x = id; x; x = up.get(x)) { const q = name(by.get(x)); if (!seen.has(q)) { seen.add(q); tot.set(q, (tot.get(q) ?? 0) + dt); } } });
    const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([q, v]) => `   ${v.toFixed(0).padStart(6)} ms  ${q}`).join('\n'); console.log('propio\n' + top(self, 28) + '\ntotal\n' + top(tot, 45));
  }
  if (ir) { const x = await mide([(ir) => { window.__g.t0 = performance.now(); [...document.querySelectorAll('.scopes button')].find((b) => b.innerText.trim() === ir).click(); }, ir]); all[all.length - 1].ir = x; }
  // --otra: se cierra la aplicación, se abre otra vez y se vuelve a entrar
  if (process.argv.includes('--otra')) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await pause(7000); await p.reload(); await p.waitForSelector('.find-box'); await pause(espera); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    const x = await mide([() => { window.__g.t0 = performance.now(); document.querySelector('.hero-sights').click(); }]); all[all.length - 1].otra = { ...x, peticiones: req, KB: Math.round(bytes / 1024) };
  }
  if (foto && !i) await p.screenshot({ path: foto });
  if (tira && !i) { await film; fs.writeFileSync(tira + '.json', JSON.stringify(marks)); }
  await c.close();
}
const med = (k, l = all) => { const v = l.map((x) => x[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
const res = { label, cpu, ...Object.fromEntries(['primera', 'vista', 'entera', 'parada', 'peor', 'tarjetas', 'peticiones', 'fotos', 'KB'].map((k) => [k, med(k)])), ...(process.argv.includes('--otra') ? { otra: Object.fromEntries(['primera', 'vista', 'entera', 'parada', 'peor', 'tarjetas', 'peticiones', 'KB'].map((k) => [k, med(k, all.map((x) => x.otra))])) } : {}), ...(ir ? { [ir]: Object.fromEntries(['primera', 'vista', 'entera', 'parada', 'peor', 'tarjetas'].map((k) => [k, med(k, all.map((x) => x.ir))])) } : {}) };
console.log(JSON.stringify(res)); await b.close(); s.close(); process.exit(0);
