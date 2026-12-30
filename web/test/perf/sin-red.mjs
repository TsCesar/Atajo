// Sin internet y con el receptor dando una posición por segundo: ¿cuánto tarda en salir la ruta, cuánto se queda parada la app y cuántas veces
// dice que no hay GPS habiéndolo?   node test/perf/sin-red.mjs --dist dist --label RC5 [--cpu 6] [--zona es-leon] [--de lng,lat] [--a lng,lat] [--segundos 60]
// Con mapas publicados de verdad (test/harness/zonas.mjs). Las posiciones llegan desde fuera de la página, como las del teléfono: si la página
// está ocupada, esperan en la cola.
import path from 'node:path';
import fs from 'node:fs';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
import { servir, zonas } from '../harness/zonas.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'dist')), label = arg('label', path.basename(dist)), cpu = +arg('cpu', 6), secs = +arg('segundos', 60), ids = arg('zona', 'es-leon').split(','), A = arg('de', '-5.5671,42.5987').split(',').map(Number), B = arg('a', '-6.0560,42.4585').split(',').map(Number), out = arg('out', ''), mem = +arg('mem', 4), foto = arg('foto', '');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const s = await serve(dist), b = await browser();
const c = await b.newContext({ viewport: { width: 800, height: 1280 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
// Fuera todo lo que no sea lo descargado: ningún servicio contesta
await world(c); await c.route((u) => !/^(127\.0\.0\.1|localhost)$/.test(u.hostname), (r) => r.abort('internetdisconnected'));
const z = zonas(ids), pet = []; await servir(c, z, { peticiones: pet });
const p = await c.newPage(), cdp = await c.newCDPSession(p);
p.on('pageerror', (e) => console.log('ERROR', e.message));
await p.addInitScript(([mem]) => {
  Object.defineProperty(navigator, 'deviceMemory', { get: () => mem });
  const m = (window.__m = { long: [], est: [], ultimo: 0 });
  // Ratos en que la página no atiende a nada: un latido cada 50 ms que llega tarde
  let last = performance.now(); setInterval(() => { const n = performance.now(); if (n - last > 250) m.long.push([Math.round(last), Math.round(n - last - 50)]); last = n; }, 50);
  // Cuándo se toca y cuándo aparece cada cosa, visto desde la página: Playwright mira con los fotogramas, y mientras el mapa se mueve llega tarde
  m.toca = {}; m.sale = {}; addEventListener('click', (e) => { const t = e.target.closest?.('button')?.innerText?.trim(); if (t) m.toca[t] = performance.now(); }, true);
  new MutationObserver(() => { for (const q of ['.route-card', '.fail', '.sign']) if (!m.sale[q] && document.querySelector(q)) m.sale[q] = performance.now(); }).observe(document, { childList: true, subtree: true });
}, [mem]);
// Con --mensajes, cuántos van y vienen entre la página y los demás hilos, y de qué
if (process.argv.includes('--mensajes')) await p.addInitScript(() => {
  const n = (window.__msj = {}), of = (d) => (d && typeof d === 'object' ? `${d.type ?? d.t ?? '?'} ${d.data?.source ?? d.data?.params?.source ?? ''}` : typeof d), W = window.Worker;
  let k = 0; const add = (dir, id, d) => { const x = `${dir} hilo ${id} ${of(d)}`; n[x] = (n[x] ?? 0) + 1; };
  window.Worker = class extends W { constructor(...a) { super(...a); const id = ++k, post = this.postMessage; this.postMessage = (d, ...r) => { add('→', id, d); return post.call(this, d, ...r); }; super.addEventListener('message', (e) => add('←', id, e.data)); } };
});
await fakeAndroid(p, { at: A, regions: { installed: z.list }, info: { net: { online: false, type: 'none' } }, store: { ajustes: { theme: 'light', mode: 'car' }, camara: { center: A, zoom: 14 } } });
await p.goto(s.url); await p.waitForSelector('.find-box', { timeout: 60000 });
await p.evaluate(() => window.__atajo('net', { online: false, type: 'none' })); await sleep(3500);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
const r = { label, cpu, zona: ids.join('+') };
const paro = () => p.evaluate(() => { const l = window.__m.long.splice(0); return { suma: l.reduce((a, x) => a + x[1], 0), peor: Math.max(0, ...l.map((x) => x[1])), veces: l.length }; });
await paro();
// El receptor: una posición por segundo, pase lo que pase en la página
let at = A, brg = 0, v = 0, feed = true, sent = 0; const cola = [];
(async () => { while (feed) { const t = Date.now(); cola.push(p.evaluate((f) => window.__atajo('loc', { ...f }), { lat: at[1], lng: at[0], acc: 6, speed: v, brg, t, src: 'gps' }).catch(() => {})); sent++; await sleep(1000 - ((Date.now() - t) % 1000)); } })();
const t0 = Date.now(); await p.evaluate((u) => window.__atajo('link', u), `geo:${B[1]},${B[0]}`); await p.waitForSelector('text=Cómo llegar', { timeout: 60000 }); r.ficha = Date.now() - t0; r.fichaParo = await paro();
const t1 = Date.now(); await p.click('text=Cómo llegar', { timeout: 60000 }); await p.waitForSelector('.route-card, .fail', { timeout: 180000 }).catch(async (e) => { await p.screenshot({ path: '/tmp/rc5/fallo.png' }); throw e; }); r.ruta = await p.evaluate(() => { const m = window.__m; return Math.round((m.sale['.route-card'] ?? m.sale['.fail']) - m.toca['Cómo llegar']); }); r.rutaParo = await paro();
if (await p.locator('.fail').count()) { console.log('NO HAY RUTA:', (await p.locator('.fail').first().innerText()).replace(/\n/g, ' · ')); await p.screenshot({ path: '/tmp/rc5/fallo.png' }); }
r.texto = (await p.locator('.route-card').first().innerText()).replace(/\n/g, ' · ');
if (foto) { await sleep(1500); await p.screenshot({ path: foto }); }
await p.locator('.start .main, .start button').first().click(); await p.waitForSelector('.sign', { timeout: 60000 });
// Lo que dice la pantalla cada décima de segundo
await p.evaluate(() => { const m = window.__m; m.est = []; setInterval(() => { const t = document.querySelector('.nav-status')?.innerText ?? ''; const k = /Sin señal GPS/.test(t) ? 'sin señal' : /Esperando/.test(t) ? 'esperando' : 'bien'; const l = m.est.at(-1); if (!l || l[0] !== k) m.est.push([k, performance.now()]); }, 100); });
const linea = await p.evaluate(() => { const m = window.__mapa?.map; const d = m?.getSource('route')?._data?.features ?? m?.getSource('route')?._data?.geojson?.features; return (d ?? []).flatMap((f) => f.geometry.coordinates); });
const D = (a, q) => Math.hypot((q[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), q[1] - a[1]) * 111195;
// Se conduce por la ruta a 80 km/h y, a la mitad, por otra calle: se obliga a recalcular sin red
let d = 0; const cum = [0]; for (let i = 1; i < linea.length; i++) cum.push(cum[i - 1] + D(linea[i - 1], linea[i]));
const en = (m) => { let i = 1; while (i < cum.length - 1 && cum[i] < m) i++; const k = Math.max(0, Math.min(1, (m - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]))), a = linea[i - 1], q = linea[i]; return { p: [a[0] + (q[0] - a[0]) * k, a[1] + (q[1] - a[1]) * k], b: ((Math.atan2((q[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), q[1] - a[1]) * 180) / Math.PI + 360) % 360 }; };
const desvio = process.argv.includes('--desvio'), perfil = process.argv.includes('--perfil'); v = 22;
// En qué se va el hilo principal mientras se conduce, por función y por fichero (con una compilación legible dice más)
// Con --traza, lo que hace el navegador por su cuenta: estilos, colocación, pintura, composición
const traza = process.argv.includes('--traza'), ev = [];
if (traza) { cdp.on('Tracing.dataCollected', (d) => ev.push(...d.value)); await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'cc'] } }).catch((e) => console.log('sin traza', e.message)); }
if (process.argv.includes('--mensajes')) await p.evaluate(() => { for (const k in window.__msj) delete window.__msj[k]; });
if (perfil) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
for (let k = 0; k < secs; k++) { d += 22; const e = en(d); at = desvio && k > secs / 3 ? [e.p[0] + 0.0012, e.p[1] + 0.0009] : e.p; brg = e.b; await sleep(1000); }
if (traza) {
  const done = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok)); await cdp.send('Tracing.end'); await done;
  const main = ev.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain')?.tid, m = new Map();
  for (const e of ev) if (e.ph === 'X' && (e.tid === main || !main)) { const k = m.get(e.name) ?? [0, 0]; k[0] += (e.dur ?? 0) / 1000; k[1]++; m.set(e.name, k); }
  console.log([...m].sort((a, b) => b[1][0] - a[1][0]).slice(0, 45).map(([k, [t, n]]) => `${t.toFixed(0).padStart(7)} ms ${String(n).padStart(6)}× ${k}`).join('\n'));
}
if (perfil) {
  const { profile } = await cdp.send('Profiler.stop'), by = new Map(profile.nodes.map((n) => [n.id, n])), up = new Map(), self = new Map(), own = new Map(), tot = new Map(); let all = 0;
  for (const n of profile.nodes) for (const k of n.children ?? []) up.set(k, n.id);
  profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + profile.timeDeltas[i]));
  const name = (n) => `${n.callFrame.functionName || '(anónima)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
  for (const [id, t] of self) { const n = by.get(id); if (/^\((idle|root)\)/.test(n.callFrame.functionName)) continue; all += t; own.set(name(n), (own.get(name(n)) ?? 0) + t); const seen = new Set(); for (let k = id; k !== undefined; k = up.get(k)) { const x = name(by.get(k)); if (!seen.has(x)) { seen.add(x); tot.set(x, (tot.get(x) ?? 0) + t); } } }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, t]) => `${(t / 1000).toFixed(0).padStart(7)} ms ${k}`).join('\n');
  console.log(`ocupado ${(all / 1000).toFixed(0)} ms en ${secs} s\nPROPIO\n${top(own, 24)}\nTOTAL\n${top(tot, 60)}`);
}
if (process.argv.includes('--mensajes')) console.log((await p.evaluate(() => Object.entries(window.__msj).sort((a, b) => b[1] - a[1]).slice(0, 24))).map(([k, v]) => `${String(v).padStart(6)} ${k}`).join('\n'));
feed = false; await Promise.all(cola); await sleep(300);
const est = await p.evaluate(() => { const m = window.__m, end = performance.now(); return m.est.map(([k, t], i) => [k, Math.round((m.est[i + 1]?.[1] ?? end) - t)]); });
r.navParo = await paro(); r.enviadas = sent; r.sinSenal = est.filter((x) => x[0] === 'sin señal').length; r.sinSenalMs = est.filter((x) => x[0] === 'sin señal').reduce((a, x) => a + x[1], 0); r.lineaPuntos = linea.length; r.peticiones = pet.length;
if (foto) await p.screenshot({ path: foto.replace('.png', '-nav.png') });
console.log(JSON.stringify(r)); if (out) fs.writeFileSync(out, JSON.stringify(r)); await b.close(); s.close();
