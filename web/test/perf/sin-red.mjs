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
const dist = path.resolve(arg('dist', 'dist')), label = arg('label', path.basename(dist)), cpu = +arg('cpu', 6), secs = +arg('segundos', 60), ids = arg('zona', 'es-leon').split(','), A = arg('de', '-5.5671,42.5987').split(',').map(Number), B = arg('a', '-5.4021,42.7580').split(',').map(Number), out = arg('out', ''), mem = +arg('mem', 4), foto = arg('foto', '');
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
r.texto = (await p.locator('.route-card').first().innerText()).replace(/\n/g, ' · ');
if (foto) await p.screenshot({ path: foto });
await p.locator('.start .main, .start button').first().click(); await p.waitForSelector('.sign', { timeout: 60000 });
// Lo que dice la pantalla cada décima de segundo
await p.evaluate(() => { const m = window.__m; m.est = []; setInterval(() => { const t = document.querySelector('.nav-status')?.innerText ?? ''; const k = /Sin señal GPS/.test(t) ? 'sin señal' : /Esperando/.test(t) ? 'esperando' : 'bien'; const l = m.est.at(-1); if (!l || l[0] !== k) m.est.push([k, performance.now()]); }, 100); });
const linea = await p.evaluate(() => { const m = window.__mapa?.map; const d = m?.getSource('route')?._data?.features ?? m?.getSource('route')?._data?.geojson?.features; return (d ?? []).flatMap((f) => f.geometry.coordinates); });
const D = (a, q) => Math.hypot((q[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), q[1] - a[1]) * 111195;
// Se conduce por la ruta a 80 km/h y, a la mitad, por otra calle: se obliga a recalcular sin red
let d = 0; const cum = [0]; for (let i = 1; i < linea.length; i++) cum.push(cum[i - 1] + D(linea[i - 1], linea[i]));
const en = (m) => { let i = 1; while (i < cum.length - 1 && cum[i] < m) i++; const k = Math.max(0, Math.min(1, (m - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]))), a = linea[i - 1], q = linea[i]; return { p: [a[0] + (q[0] - a[0]) * k, a[1] + (q[1] - a[1]) * k], b: ((Math.atan2((q[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), q[1] - a[1]) * 180) / Math.PI + 360) % 360 }; };
const desvio = process.argv.includes('--desvio'); v = 22;
for (let k = 0; k < secs; k++) { d += 22; const e = en(d); at = desvio && k > secs / 3 ? [e.p[0] + 0.0012, e.p[1] + 0.0009] : e.p; brg = e.b; await sleep(1000); }
feed = false; await Promise.all(cola); await sleep(300);
const est = await p.evaluate(() => { const m = window.__m, end = performance.now(); return m.est.map(([k, t], i) => [k, Math.round((m.est[i + 1]?.[1] ?? end) - t)]); });
r.navParo = await paro(); r.enviadas = sent; r.sinSenal = est.filter((x) => x[0] === 'sin señal').length; r.sinSenalMs = est.filter((x) => x[0] === 'sin señal').reduce((a, x) => a + x[1], 0); r.lineaPuntos = linea.length; r.peticiones = pet.length;
if (foto) await p.screenshot({ path: foto.replace('.png', '-nav.png') });
console.log(JSON.stringify(r)); if (out) fs.writeFileSync(out, JSON.stringify(r)); await b.close(); s.close();
