import fs from 'node:fs';
import zlib from 'node:zlib';
// Recorridos completos con comprobaciones, sobre la app ya compilada.
import assert from 'node:assert/strict';
import { browser, serve } from '../harness/serve.mjs';
import { calls, catalogEntry, fakeAndroid, g, region, world } from './world.mjs';
import { route } from '../data/router.mjs';
import { lugares, restricciones, RUTA } from '../data/lugares.mjs';
const only = process.argv[2] ? new RegExp(process.argv[2]) : /./;
const s = await serve(process.env.ATAJO_DIST ?? process.cwd() + '/dist'), b = await browser();
let fails = 0;
async function open(o = {}) {
  const c = await b.newContext({ viewport: { width: o.w ?? 393, height: o.h ?? 830 }, deviceScaleFactor: o.dpr ?? 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c, o.world); if (o.route) await c.route(...o.route); const p = await c.newPage(); p.errs = []; if (o.init) await p.addInitScript(o.init); if (o.clock) await p.clock.install({ time: o.clock });
  // MOTOR=gl1: todos los recorridos con la compilación para equipos sin WebGL 2
  if (process.env.MOTOR === 'gl1') await p.addInitScript(() => localStorage.setItem('motor', 'gl1'));
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light' } }, ...o });
  p.on('pageerror', (e) => { p.errs.push(e.message); console.log('   ERROR', e.stack.slice(0, 600)); });
  // Leer una pantalla es leer la que se ve: mientras entra una y se va otra, están las dos
  const leer = p.innerText.bind(p); p.innerText = async (q, x) => { if (/^\.page/.test(q)) { await p.waitForTimeout(60); await quieta(p); } return leer(q, x); };
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(600); return p;
}
/** Lo que no debe leer nadie: valores sin rellenar y códigos internos («ZZ» es el paquete de lo más conocido del mundo). */
const raro = async (p) => { try { return await p.evaluate(() => /(^|[\s(«:,·])(undefined|null|NaN|ZZ|\[object \w+\])(?=$|[\s)»:,.·])/m.exec(document.body.innerText)?.[2] ?? ''); } catch { return ''; } };
async function test(name, f) {
  if (!only.test(name)) return;
  const t = Date.now(); let p;
  try { p = await f(); assert.deepEqual(p?.errs ?? [], []); assert.equal(p?.url ? await raro(p) : '', '', 'texto que no debería leerse'); console.log('ok  ', name, ((Date.now() - t) / 1000).toFixed(1) + ' s'); }
  catch (e) { fails++; console.log('MAL ', name, '\n     ', e.message.split('\n').slice(0, 6).join('\n      ')); }
  for (const c of b.contexts()) await c.close();
}
/** Polilínea con seis decimales, como la de Valhalla. */
const dec6 = (t) => { const o = []; let i = 0, x = 0, y = 0; const n = () => { let b, s = 0, v = 0; do { b = t.charCodeAt(i++) - 63; v |= (b & 31) << s; s += 5; } while (b >= 32); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < t.length) { y += n(); x += n(); o.push([x / 1e6, y / 1e6]); } return o; };
const link = (p, u) => p.evaluate((u) => window.__atajo('link', u), u);
const plan = async (p, to) => { await link(p, `geo:${to[1]},${to[0]}`); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.waitForTimeout(700); };
const log = (p) => p.evaluate(() => window.__log);
/** Mientras una pantalla entra o se va hay dos en el documento: se espera a que quede la que se ve. */
const quieta = (p) => p.waitForFunction(() => document.querySelectorAll('.layer').length <= 1 && !document.querySelector('.layer.gone'), null, { timeout: 5000 });
const fila = (p, t) => p.locator('.page-body .row', { has: p.locator(`.row-title:text-is("${t}")`) }).last();
const atras = async (p, ms = 320) => { await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(ms); };
/** Ajustes → una de sus pantallas (y, si se dice, una fila de esa pantalla). */
const ajustes = async (p, ...rows) => { await p.click('[aria-label=Ajustes]'); for (const r of rows) { await p.locator('.page-body .row', { has: p.locator(`.row-title:text-is("${r}")`) }).first().click(); await p.waitForTimeout(40); await quieta(p); } };
/** Desliza el dedo de verdad (gesto táctil de Chrome) sobre un elemento. */
/** Arrastre táctil real (eventos de toque de Chrome), por ejemplo para subir una hoja. */
async function drag(p, x, y0, y1) {
  const cdp = await p.context().newCDPSession(p), steps = 12;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0 }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * i) / steps }] }); await p.waitForTimeout(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(450);
}
async function swipe(p, sel, dy = -300) {
  // Toques reales de Chrome (Input.synthesizeScrollGesture no desplaza nada en Chrome sin pantalla)
  const b = await p.locator(sel).first().boundingBox(), x = b.x + b.width / 2, y0 = b.y + Math.min(b.height - 10, b.height / 2 + 60);
  await drag(p, x, y0, Math.max(b.y + 5, y0 + dy));
}
/** Botones y campos cuya parte visible cae bajo las barras del sistema (márgenes del teléfono). */
const underBars = (p, ins) => p.evaluate((ins) => {
  const W = innerWidth, H = innerHeight, bad = [];
  for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role=button]')) {
    let r = el.getBoundingClientRect(), v = { l: r.left, t: r.top, r: r.right, b: r.bottom };
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (/(hidden|auto|scroll|clip)/.test(cs.overflow + cs.overflowY + cs.overflowX)) { const q = a.getBoundingClientRect(); v = { l: Math.max(v.l, q.left), t: Math.max(v.t, q.top), r: Math.min(v.r, q.right), b: Math.min(v.b, q.bottom) }; }
    }
    v = { l: Math.max(v.l, 0), t: Math.max(v.t, 0), r: Math.min(v.r, W), b: Math.min(v.b, H) };
    if (v.r - v.l < 6 || v.b - v.t < 6 || getComputedStyle(el).visibility === 'hidden') continue;
    const hit = document.elementFromPoint((v.l + v.r) / 2, (v.t + v.b) / 2);
    if (!hit || !(el === hit || el.contains(hit) || hit.contains(el))) continue;
    if (v.b > H - ins.bottom + 6 || v.t < ins.top - 6 || v.l < ins.left - 6 || v.r > W - ins.right + 6) bad.push((el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30) + ` [${Math.round(v.t)}-${Math.round(v.b)}]`);
  }
  return bad;
}, ins);

/** Conduce de verdad: posiciones GPS una a una a lo largo de una línea. */
async function drive(p, pts, { v = 12, every = 90, until, desde = 0 } = {}) {
  const RAD = Math.PI / 180, D = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) * 111195, B = (a, b) => (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / RAD + 360) % 360;
  let t = Math.max(desde, await p.evaluate(() => Date.now()));
  for (let i = 1; i < pts.length; i++) {
    const n = Math.max(1, Math.round(D(pts[i - 1], pts[i]) / v));
    for (let k = 1; k <= n; k++) {
      const q = [pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / n, pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / n];
      t += 1000;
      await p.evaluate(([lng, lat, brg, t, v]) => window.__atajo('loc', { lng, lat, acc: 6, speed: v, brg, t }), [q[0], q[1], B(pts[i - 1], pts[i]), t, v]);
      await p.waitForTimeout(every);
      if (until && (await until())) return true;
    }
  }
  return false;
}
const decode = (s) => { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, h = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << h; h += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push([b / 1e6, a / 1e6]); } return o; };
const path = (a, z, o = {}) => route(g, { locations: [{ lon: a[0], lat: a[1] }, { lon: z[0], lat: z[1] }], costing: 'auto', ...o }).routes[0].legs[0].steps.flatMap((x) => decode(x.geometry));
const A = [-3.7038, 40.4168], Z = [-3.6907, 40.4235];
const net = (p, on) => p.evaluate((on) => window.__atajo('net', on ? { online: true, validated: true, type: 'wifi' } : { online: false, type: 'none' }), on);

await test('navegar con GPS hasta llegar', async () => {
  const p = await open(); await plan(p, Z); await p.click('text=Iniciar'); await p.waitForSelector('.sign');
  await drive(p, path(A, Z), { v: 11, every: 25 });
  await p.waitForSelector('.arrived', { timeout: 8000 });
  const l = await log(p); assert.ok(l.said.some((x) => /^\[arrive\] Has llegado a tu destino/.test(x)), l.said.join(' / ')); assert.ok(l.nav.includes('start') && l.nav.includes('stop')); assert.ok(l.png?.length > 300);
  assert.ok(l.calls.includes('mode:nav') && l.calls.includes('screen:true') && l.calls.at(-1) !== 'screen:true');
  const sv = await p.evaluate(() => JSON.parse(localStorage.getItem('sitios'))); assert.ok(sv.parked); assert.equal(sv.recents.length, 1);
  await p.click('text=Hecho'); await p.waitForSelector('text=Tu coche', { state: 'attached' }); return p;
});
await test('salirse recalcula una sola vez y sigue guiando', async () => {
  const p = await open(); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign');
  const good = path(A, [-3.62, 40.4522]); await drive(p, good.slice(0, 14), { every: 25 });
  const before = calls.filter((x) => /valhalla1.*route/.test(x)).length;
  const wrong = path(good[13], [-3.73, 40.43], { }); await drive(p, wrong.slice(0, 40), { every: 60 });
  await p.waitForTimeout(800); const after = calls.filter((x) => /valhalla1.*route/.test(x)).length;
  assert.ok(after > before && after - before <= 3, `recálculos: ${after - before}`);
  assert.equal(await p.locator('.sign .busy').count(), 0, 'sigue en "recalculando"'); assert.ok(await p.locator('.sign-top b').count()); return p;
});
await test('parar por el camino y compartir la llegada', async () => {
  const p = await open(); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await drive(p, path(A, [-3.62, 40.4522]).slice(0, 8), { every: 20 });
  await p.click('.bar-eta'); await p.click('text=Compartir llegada'); assert.match((await log(p)).shared, /Voy hacia .* Llego sobre las \d\d:\d\d \(quedan .*openstreetmap/s);
  await p.click('.modal .cats button >> nth=0'); await p.waitForSelector('.modal .row .price'); const t = await p.innerText('.modal .row >> nth=0'); assert.match(t, /€/); assert.match(t, /en \d/);
  await p.click('.modal .row >> nth=0'); await p.waitForTimeout(1500); assert.equal(await p.locator('.modal').count(), 0); assert.equal(await p.locator('.stop-pin').count(), 2); return p;
});
await test('la ruta entera se ve en el hueco que deja el panel, de pie, tumbado y en tablet', async () => {
  let last;
  for (const [w, h] of [[360, 740], [740, 360], [1280, 800]]) {
    const p = await open({ w, h }); await plan(p, [-3.62, 40.4522]); await p.waitForTimeout(1200);
    const r = await p.evaluate(async () => {
      const v = window.__mapa, m = v.map, c = m.getCanvas().getBoundingClientRect(); for (let i = 0; i < 80 && m.isMoving(); i++) await new Promise((ok) => setTimeout(ok, 50));
      const pts = v.route.line.slice(0, v.route.line.length).map((q) => m.project(q)).map((q) => [q.x + c.left, q.y + c.top]), out = pts.filter(([x, y]) => x < 0 || y < 0 || x > innerWidth || y > innerHeight).length, under = pts.filter(([x, y]) => document.elementFromPoint(x, y)?.closest('.sheet')).length;
      const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); return { n: pts.length, out, under, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    });
    assert.ok(r.n > 5 && !r.out && !r.under, `${w}×${h}: ${JSON.stringify(r)}`); assert.ok(r.w > 0.25 * Math.min(w, h) || r.h > 0.2 * h, `${w}×${h}: se ve muy pequeña ${JSON.stringify(r)}`);
    last = p;
  }
  return last;
});
await test('corte de carretera: propone una ruta que lo esquiva', async () => {
  const good = path(A, [-3.62, 40.4522]), m = Math.floor(good.length * 0.55), cut = good[m], cut2 = good[m + 2];
  const p = await open({ world: { extra: () => [{ start: '2026-12-16T07:00:00+01:00', cause: 'roadMaintenance', det: ['roadMaintenanceType', 'roadworks'], manage: 'roadClosed', road: '', at: { lng: cut[0], lat: cut[1], km: 5 }, to: { lng: cut2[0], lat: cut2[1], km: 5.2 } }] } });
  await plan(p, [-3.62, 40.4522]); await p.waitForFunction(() => /Esquiva el corte|Corte en/.test(document.body.innerText), null, { timeout: 15000 });
  const t = await p.innerText('.route-card.on'); assert.doesNotMatch(t, /Corte en/, t); return p;
});
await test('conducir sin destino avisa de radares y muestra el límite', async () => {
  const p = await open(); await p.evaluate(() => document.querySelectorAll('.quick .pill')[2].click()); await p.waitForSelector('.bar-eta.free');
  let saw = ''; await drive(p, path([-3.86, 40.365], [-3.80, 40.40]), { v: 16, every: 30, until: async () => { saw ||= (await p.locator('.alert').count()) ? await p.innerText('.alert') : ''; return saw && (await p.locator('.speed-box .limit').count()); } });
  assert.match(saw, /Radar|Obras|Vehículo/); const l = await log(p); assert.ok(l.said.some((x) => /^\[alert\]/.test(x)), l.said.join('/')); await p.click('.bar-x'); await p.waitForSelector('.find-box'); return p;
});
await test('sin destino se puede buscar, volver y elegir ruta', async () => {
  const p = await open(); await p.evaluate(() => document.querySelectorAll('.quick .pill')[2].click()); await p.click('.bar-eta.free'); await p.fill('input[type=search]', 'museo'); await p.click('.search .row >> nth=0'); await p.waitForSelector('.place h1'); assert.equal(await p.locator('.bar-eta.free').count(), 0);
  await p.evaluate(() => window.__atajo('back')); await p.waitForSelector('.bar-eta.free'); await p.waitForTimeout(400); assert.equal(await p.locator('.recenter').count(), 0, 'debe volver a seguir el coche');
  await p.click('.bar-eta.free'); await p.fill('input[type=search]', 'calle de pelayo'); await p.click('.search .row >> nth=0'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); assert.equal((await log(p)).nav.filter((x) => x === 'start').length, 2); return p;
});
await test('un enlace en plena ruta pregunta si parar o ir', async () => {
  const p = await open(); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await link(p, 'geo:0,0?q=40.4235,-3.6907(Casa de Ana)'); await p.waitForSelector('text=Casa de Ana'); await p.click('text=Añadir parada'); await p.waitForTimeout(1200); assert.equal(await p.locator('.stop-pin').count(), 2); assert.ok(await p.locator('.sign').count());
  await link(p, 'geo:0,0?q=40.4235,-3.6907(Casa de Ana)'); await p.waitForSelector('text=Ir ahora'); await p.click('text=Ir ahora'); await p.waitForSelector('.route-card'); return p;
});
await test('avisar de un radar móvil y deshacer', async () => {
  const p = await open(); await p.evaluate(() => document.querySelectorAll('.quick .pill')[2].click()); await p.click('.fab.report'); await p.click('text=Radar móvil'); await p.waitForSelector('text=guardado en tu mapa');
  const n = () => p.evaluate(async () => { const r = await new Promise((ok) => { const q = indexedDB.open('atajo', 1); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('reports'); g.onsuccess = () => ok(g.result); }; }); return r?.v?.length ?? 0; });
  await p.waitForTimeout(300); assert.equal(await n(), 1); await p.click('text=Deshacer'); await p.waitForTimeout(300); assert.equal(await n(), 0); return p;
});
await test('dos móviles comparten un aviso por el servidor propio', async () => {
  const { createServer } = await import('../../../server/server.mjs'); const srv = createServer(); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${srv.address().port}`;
  const o = { store: { ajustes: { theme: 'light', server: 'https://avisos.prueba.es/' } }, route: ['https://avisos.prueba.es/**', async (r) => { const q = r.request(), u = new URL(q.url()); const a = await fetch(base + u.pathname + u.search, { method: q.method(), headers: { 'x-atajo-key': q.headers()['x-atajo-key'] ?? '' }, body: q.postData() ?? undefined }); await r.fulfill({ status: a.status, body: Buffer.from(await a.arrayBuffer()), headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' } }); }] };
  const list = async () => (await fetch(base + '/reports?bbox=-4,40,-3,41')).json(), idb = (p) => p.evaluate(() => document.querySelector('.modal')?.innerText ?? '');
  const a = await open(o); await a.evaluate(() => document.querySelectorAll('.quick .pill')[2].click()); await a.click('.fab.report'); await a.click('text=Accidente'); await a.waitForTimeout(500); assert.equal((await list()).length, 1);
  const p = await open({ ...o, at: [-3.7038, 40.4159] }); await p.waitForTimeout(4500); await p.mouse.click(196, 274); await p.waitForSelector('.modal', { timeout: 4000 }).catch(async (e) => { await p.screenshot({ path: '/tmp/dos.png' }); console.log(await list()); throw e; }); assert.match(await idb(p), /Accidente/);
  await a.click('.fab.report'); await a.click('text=Radar móvil'); await a.waitForTimeout(400); assert.equal((await list()).length, 2); await a.click('text=Deshacer'); await a.waitForTimeout(500); assert.equal((await list()).length, 1, 'deshacer lo retira para todos'); assert.deepEqual(a.errs, []); srv.close(); return p;
});
await test('si la versión semanal del mapa ya no existe, busca la nueva', async () => {
  const p = await open({ store: { ajustes: { theme: 'light' }, camara: { center: [-3.7038, 40.4168], zoom: 14 } } }); await p.waitForTimeout(800);
  const db = (f, a) => p.evaluate(([f, a]) => new Promise((ok) => { const q = indexedDB.open('atajo', 1); q.onsuccess = () => { const tr = q.result.transaction(['kv', 'tiles'], 'readwrite'); if (f === 'old') { tr.objectStore('tiles').clear(); tr.objectStore('kv').get('ofm:url').onsuccess = (e) => tr.objectStore('kv').put({ ...e.target.result, v: 'https://tiles.openfreemap.org/planet/vieja/{z}/{x}/{y}.pbf', t: Date.now() - 864e5 }, 'ofm:url'); } let n = 0; if (f === 'n') tr.objectStore('tiles').openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { n += c.value.b.byteLength > 100 ? 1 : 0; c.continue(); } }; tr.oncomplete = () => ok(n); }; }), [f, a]);
  assert.ok((await db('n')) > 1); await db('old'); assert.equal(await db('n'), 0); await p.reload(); await p.waitForSelector('.find-box'); await p.waitForTimeout(2200); assert.ok((await db('n')) > 1, 'no ha bajado teselas de la versión nueva'); return p;
});
await test('sin conexión: el mapa visto sigue y la búsqueda lo explica', async () => {
  let off = false; const p = await open({ world: { offline: () => off } }); await p.waitForTimeout(1500); off = true; await p.context().setOffline(true);
  await p.waitForSelector('.offline'); await p.click('.find-box'); await p.fill('input[type=search]', 'farmacia'); await p.waitForSelector('text=Sin conexión no aparece nada con ese nombre');
  const tiles = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('atajo', 1); q.onsuccess = () => { const g = q.result.transaction('tiles').objectStore('tiles').count(); g.onsuccess = () => ok(g.result); }; })); assert.ok(tiles >= 2, `teselas ${tiles}`); return p;
});
await test('botón atrás y enlaces de otras apps', async () => {
  const p = await open(); await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(250); assert.equal(await p.locator('.page-head').count(), 0);
  await link(p, 'geo:0,0?q=40.4235,-3.6907(Casa de Ana)'); await p.waitForSelector('h1:has-text("Casa de Ana")');
  await link(p, 'https://maps.google.com/maps?q=40.4235%2C-3.6907&z=17'); await p.waitForTimeout(700); assert.ok(await p.locator('.place h1').count());
  await link(p, 'google.navigation:q=Museo+del+Ferrocarril'); await p.waitForSelector('h1:has-text("Museo del Ferrocarril")');
  await p.evaluate(() => { window.__atajo('back'); }); await p.waitForTimeout(200); await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(200); assert.ok((await log(p)).calls.includes('background')); return p;
});
await test('guardar casa desde la búsqueda y ruta a pie', async () => {
  const p = await open(); await p.click('text=Añadir casa'); await p.fill('input[type=search]', 'calle de pelayo'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0'); await p.waitForSelector('text=Casa guardada'); await p.click('.pill:has-text("Casa")'); await p.waitForSelector('.route-card');
  await p.click('.modes button >> nth=3'); await p.waitForTimeout(600); await p.waitForSelector('.route-card'); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); assert.equal(await p.locator('.speed').count(), 0); return p;
});
await test('la ruta a medias se puede retomar, y terminarla la olvida', async () => {
  const p = await open(); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await p.waitForTimeout(300);
  await p.evaluate(() => window.__atajo('back')); await p.waitForSelector('.modal'); await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(300); assert.equal(await p.locator('.modal').count(), 0); assert.ok(await p.locator('.sign').count(), 'atrás no debe cortar la ruta');
  // Sigue por la misma ruta, guardada en el teléfono: sin volver a pedirla
  const asked = () => calls.filter((x) => /valhalla1.*route/.test(x)).length, n0 = asked();
  await p.reload(); await p.waitForSelector('text=Ibas hacia'); await p.click('text=Seguir'); await p.waitForSelector('.sign'); await p.waitForTimeout(600); assert.equal(asked(), n0, 'ha vuelto a pedir la ruta'); assert.ok((await log(p)).said.some((x) => /Sigo con la ruta hacia/.test(x)));
  assert.match((await log(p)).last.brief, /\d+ (m|km)/); await p.evaluate(() => window.__atajo('endtrip')); await p.waitForSelector('.find-box'); assert.equal(await p.evaluate(() => localStorage.getItem('viaje')), null);
  await p.click('text=Reanudar'); await p.waitForSelector('.sign'); await p.waitForTimeout(700); assert.ok(await p.evaluate(() => localStorage.getItem('viaje'))); await p.click('.bar-x'); await p.waitForSelector('.find-box'); return p;
});
await test('sin señal GPS y sin internet: se dicen por separado, y la posición calculada no parece medida', async () => {
  const p = await open(), pts = path(A, [-3.62, 40.4522]); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await drive(p, pts.slice(0, 10), { v: 14, every: 25 });
  assert.equal(await p.locator('.nav-status').count(), 0, 'con todo bien no se dice nada'); assert.equal(await p.locator('.puck.guess').count(), 0);
  // Se pierde internet, no el GPS
  await net(p, false); await p.waitForSelector('.nav-status >> text=Sin internet'); assert.equal(await p.locator('.nav-status >> text=Sin señal GPS').count(), 0);
  // Y ahora también los satélites: las posiciones dejan de llegar y pasa el tiempo (el pulso lo da el servicio de Android)
  await p.evaluate(() => { const now = Date.now; window.__mas = Math.max(0, window.__mapa.me.f.t - now()); Date.now = () => now() + window.__mas; });
  for (let i = 0; i < 14; i++) { await p.evaluate(() => { window.__mas += 1000; window.__atajo('tick'); }); await p.waitForTimeout(40); }
  await p.waitForSelector('.nav-status >> text=Sin señal GPS'); assert.match(await p.innerText('.nav-status'), /Posición calculada, ±\d+ m/); assert.equal(await p.locator('.nav-status > div').count(), 2); assert.equal(await p.locator('.puck.guess').count(), 1);
  assert.ok(await p.evaluate(() => window.__mapa.data.guess.features.length === 1), 'no se marca el trozo de ruta posible');
  assert.deepEqual(await underBars(p, { top: 30, right: 0, bottom: 18, left: 0 }), []);
  // Vuelven las dos cosas
  await net(p, true); await drive(p, pts.slice(10, 13), { v: 14, every: 25 }); await p.waitForTimeout(300);
  await p.waitForSelector('.nav-status', { state: 'detached' }); assert.equal(await p.locator('.puck.guess').count(), 0); return p;
});
await test('ubicación apagada a mitad de ruta: se dice y se enciende desde ahí', async () => {
  const p = await open(); await plan(p, Z); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await drive(p, path(A, Z).slice(0, 4), { every: 25 });
  await p.evaluate(() => window.__atajo('locstatus', { granted: true, fine: true, enabled: false })); await p.waitForSelector('.nav-status >> text=La ubicación del móvil está apagada'); await p.click('.nav-status >> text=Encender'); assert.ok((await log(p)).calls.includes('loc'), 'no pide encenderla');
  await drive(p, path(A, Z).slice(4, 6), { every: 25 }); await p.waitForSelector('.nav-status', { state: 'detached' }); return p;
});
await test('empezar una ruta sin señal: se espera, sin dar por buena ninguna posición', async () => {
  const p = await open({ at: null }); await p.evaluate(() => window.__atajo('loc', { lat: 40.4168, lng: -3.7038, acc: 20, speed: -1, brg: -1, t: Date.now() - 3600e3, src: 'network', old: true }));
  await plan(p, Z); await p.click('text=Iniciar'); await p.waitForSelector('.nav-status >> text=Buscando satélites'); assert.equal(await p.locator('.puck.guess').count(), 1);
  await drive(p, path(A, Z).slice(0, 4), { every: 25 }); await p.waitForSelector('.nav-status', { state: 'detached' }); assert.equal(await p.locator('.puck.guess').count(), 0); return p;
});
await test('sin internet y con la página ocupada cinco segundos: las posiciones que esperaban en la cola cuentan, no se da el GPS por perdido', async () => {
  const p = await open(), pts = path(A, [-3.62, 40.4522]); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await drive(p, pts.slice(0, 8), { v: 14, every: 25 }); await net(p, false); await p.waitForSelector('.nav-status >> text=Sin internet');
  // Todo lo que llega a leerse en el aviso, imagen a imagen
  await p.evaluate(() => { window.__leido = new Set(); new MutationObserver(() => { for (const b of document.querySelectorAll('.nav-status b')) window.__leido.add(b.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
  // El teléfono da una posición y un pulso por segundo, fechados cuando salen; la página está calculando y no los atiende hasta el final
  await p.evaluate(() => { const s = window.__mapa.nav.s, r = window.__mapa.nav.route, emit = window.__atajo, now = Date.now(); let k = 0; for (let i = 1; i <= 7; i++) { const q = r.line.at(s.d + i * 14), t = now + i * 1000; setTimeout(() => { emit('loc', { lat: q.p[1], lng: q.p[0], acc: 6, speed: 14, brg: q.brg, t, src: 'gps' }); emit('tick', t); k++; }, i * 1000); } setTimeout(() => { const end = performance.now() + 5200; while (performance.now() < end); }, 500); });
  await p.waitForTimeout(8200); const leido = await p.evaluate(() => [...window.__leido]); assert.deepEqual(leido.filter((x) => x !== 'Sin internet'), [], 'se ha dado por perdida la señal teniéndola'); assert.equal(await p.locator('.puck.guess').count(), 0);
  assert.ok(!(await log(p)).said.some((x) => /Sin señal GPS/.test(x))); return p;
});
await test('sin internet, un receptor que da una posición cada tres o cuatro segundos no es haber perdido el GPS', async () => {
  // Es lo normal en un equipo sencillo sin ayuda de la red, o dentro de una cabina. La RC4 avisaba a los dos segundos y pico, en cada hueco
  const p = await open(), pts = path(A, [-3.62, 40.4522]); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await drive(p, pts.slice(0, 8), { v: 14, every: 25 }); await net(p, false); await p.waitForSelector('.nav-status >> text=Sin internet');
  await p.evaluate(() => { window.__leido = new Set(); setInterval(() => { for (const b of document.querySelectorAll('.nav-status b')) window.__leido.add(b.textContent); }, 60); });
  await p.evaluate(async () => { const s = window.__mapa.nav.s, r = window.__mapa.nav.route, emit = window.__atajo; let k = 0; for (const gap of [3, 4, 3, 4]) for (let i = 1; i <= gap; i++) { await new Promise((ok) => setTimeout(ok, 1000)); k++; if (i === gap) { const q = r.line.at(s.d + k * 14); emit('loc', { lat: q.p[1], lng: q.p[0], acc: 9, speed: 14, brg: q.brg, t: Date.now(), src: 'gps' }); } emit('tick', Date.now()); } });
  assert.deepEqual((await p.evaluate(() => [...window.__leido])).filter((x) => x !== 'Sin internet'), []); assert.ok(!(await log(p)).said.some((x) => /GPS/.test(x)), (await log(p)).said.join(' | ')); return p;
});
await test('si la hora del teléfono cambia a media ruta, se sigue sabiendo dónde se está y la hora de llegada es la nueva', async () => {
  // El puente da la hora de las posiciones con un reloj que no salta (Locator.clock)
  const p = await open({ init: () => { const t0 = Date.now(); Object.defineProperty(window, '__reloj', { value: () => t0 + performance.now() }); addEventListener('DOMContentLoaded', () => {}); let n; Object.defineProperty(window, 'AtajoNative', { get: () => n, set: (v) => { v.clock = window.__reloj; n = v; }, configurable: true }); } });
  const pts = path(A, [-3.62, 40.4522]), sigue = async (de, a) => { await p.evaluate(async ([pts, v]) => { for (const q of pts) { window.__atajo('loc', { lat: q[1], lng: q[0], acc: 6, speed: v, brg: -1, t: window.__reloj(), src: 'gps' }); window.__atajo('tick', window.__reloj()); await new Promise((ok) => setTimeout(ok, 350)); } }, [pts.slice(de, a), 12]); };
  await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await sigue(0, 5); const d0 = await p.evaluate(() => window.__mapa.nav.s.d), eta0 = await p.evaluate(() => window.__mapa.nav.s.eta);
  // La red corrige la hora: el teléfono iba una hora adelantado
  await p.evaluate(() => { const now = Date.now; Date.now = () => now() - 3600e3; }); await sigue(5, 12);
  const s = await p.evaluate(() => ({ d: window.__mapa.nav.s.d, gps: window.__mapa.nav.s.gps, eta: window.__mapa.nav.s.eta })); assert.equal(s.gps, 'ok'); assert.ok(s.d > d0 + 40, `parado en ${Math.round(d0)} m`); assert.equal(await p.locator('.nav-status').count(), 0);
  assert.ok(Math.abs(s.eta - eta0 + 3600e3) < 10 * 60e3, `llegada mal en ${Math.round((s.eta - eta0) / 60e3)} min`); return p;
});
for (const [name, w, h] of [['tablet 8" horizontal', 960, 600], ['tablet 10" horizontal', 1280, 800]]) {
  await test(`${name}: el panel lateral se desplaza con el dedo`, async () => {
    const p = await open({ w, h }); await p.click('.sheet .grab'); await p.waitForTimeout(400); await p.click('.cats button >> nth=0'); await p.waitForSelector('.sheet.side .row .price', { timeout: 15000 }); await p.waitForTimeout(600);
    const body = '.sheet.side .sheet-body', before = await p.$eval(body, (e) => [e.scrollTop, e.scrollHeight - e.clientHeight]); assert.ok(before[1] > 50, `sin contenido que desplazar (${before[1]})`);
    await swipe(p, body); const after = await p.$eval(body, (e) => e.scrollTop); assert.ok(after > before[0] + 40, `no se ha desplazado: ${before[0]} → ${after}`); return p;
  });
}
await test('vertical: se sube la hoja con el dedo y luego se desplaza la lista', async () => {
  const p = await open(); await p.click('.sheet .grab'); await p.waitForTimeout(400); await p.click('.cats button >> nth=0'); await p.waitForSelector('.sheet .row .price', { timeout: 15000 }); await p.waitForTimeout(500);
  const top0 = await p.$eval('.sheet', (e) => e.getBoundingClientRect().top); await drag(p, 196, top0 + 10, 40); const top1 = await p.$eval('.sheet', (e) => e.getBoundingClientRect().top); assert.ok(top1 < top0 - 150, `la hoja no sube: ${top0} → ${top1}`);
  const body = '.sheet .sheet-body'; await swipe(p, body); const after = await p.$eval(body, (e) => e.scrollTop); assert.ok(after > 40, `no se ha desplazado: ${after}`); return p;
});
for (const [name, w, h, ins] of [['móvil, tres botones', 393, 830, { top: 30, right: 0, bottom: 48, left: 0 }], ['móvil horizontal, botones a la derecha', 830, 393, { top: 24, right: 48, bottom: 0, left: 0 }], ['tablet horizontal, barra abajo', 1280, 800, { top: 24, right: 0, bottom: 48, left: 0 }], ['coche 1024×600', 1024, 600, { top: 0, right: 0, bottom: 40, left: 0 }]]) {
  await test(`nada queda bajo las barras del sistema: ${name}`, async () => {
    const p = await open({ w, h, insets: ins }); const where = [];
    const check = async (n) => { const b = await underBars(p, ins); if (b.length) where.push(`${n}: ${b.join(', ')}`); };
    await check('inicio'); await link(p, 'geo:40.4235,-3.6907'); await p.waitForSelector('text=Cómo llegar'); await check('ficha');
    await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.waitForTimeout(700); await check('planificador');
    await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await p.waitForTimeout(600); await check('navegación');
    await p.click('.bar-x'); await p.waitForSelector('.find-box'); await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); await p.evaluate(() => { const b = document.querySelector('.page-body'); b.scrollTop = b.scrollHeight; }); await p.waitForTimeout(300); await check('ajustes al final');
    assert.deepEqual(where, []); return p;
  });
}
/** Cuenta las llamadas a requestAnimationFrame: un mapa quieto no debería pedir imágenes. */
const COUNT_RAF = () => { const r = window.requestAnimationFrame.bind(window); window.__raf = 0; window.requestAnimationFrame = (f) => { window.__raf++; return r(f); }; };
await test('el mapa quieto no gasta: sin bucle de animación con la posición puesta', async () => {
  const p = await open({ init: COUNT_RAF }); await p.waitForTimeout(3000);
  const a = await p.evaluate(() => window.__raf); await p.waitForTimeout(2000); const n = (await p.evaluate(() => window.__raf)) - a;
  assert.ok(n < 12, `${n} imágenes pedidas en 2 s con el mapa quieto`);
  // Y en cuanto llega una posición nueva, el punto se mueve suave y vuelve a dormirse
  await p.evaluate(() => window.__atajo('loc', { lat: 40.4172, lng: -3.7032, acc: 6, speed: 0, brg: -1, t: Date.now() }));
  await p.waitForTimeout(300); const moving = await p.evaluate(() => window.__raf);
  assert.ok(moving - a - n > 5, 'con una posición nueva vuelve a animar');
  await p.waitForTimeout(3000); const b0 = await p.evaluate(() => window.__raf); await p.waitForTimeout(1500);
  assert.ok((await p.evaluate(() => window.__raf)) - b0 < 10, 'y luego se duerme otra vez'); return p;
});
await test('perfiles gráficos: ahorro baja la resolución, quita el 3D y se explica en ajustes', async () => {
  // Un teléfono de gama media: 8 núcleos y 8 GB (la máquina de pruebas tiene 2 núcleos y el automático lo notaría)
  const p = await open({ dpr: 3, init: () => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); Object.defineProperty(navigator, 'deviceMemory', { get: () => 8 }); }, store: { ajustes: { theme: 'light' }, camara: { center: [-3.7038, 40.4168], zoom: 16.4 } } });
  const ratio = () => p.evaluate(() => { const c = document.querySelector('.maplibregl-canvas'); return c.width / c.clientWidth; });
  const normal = process.env.MOTOR === 'gl1' ? 1.5 : 2; // sin WebGL 2 se empieza por un perfil más ligero
  // Con el mapa en movimiento, si no llega a dibujar a tiempo baja la nitidez un escalón o dos: aquí, sin tarjeta gráfica, puede pasar
  const near = async (x) => { const v = await ratio(); return [1, 0.8, 0.64, 0.5].some((k) => Math.abs(v - x * k) < 0.05); };
  assert.ok(await near(normal), `de partida usa ${normal}: ${await ratio()}`);
  await ajustes(p, 'Almacenamiento y rendimiento'); await p.click('.radio >> text=Ahorro de batería'); await p.click('[aria-label=Volver]'); await p.click('[aria-label=Volver]');
  await p.waitForTimeout(800); assert.ok(await near(1.5), `ahorro usa 1,5: ${await ratio()}`);
  await p.click('[aria-label="Capas del mapa"]'); await p.waitForSelector('text=Pausado por el perfil Ahorro de batería');
  // En automático, con el ahorro de batería de Android, elige Ahorro y dice por qué
  await p.click('[aria-label=Cerrar]'); await p.evaluate(() => window.__atajo('power', { save: true, level: 60, charging: false, thermal: 0 }));
  await ajustes(p, 'Almacenamiento y rendimiento'); await p.click('[aria-label="Gráficos del mapa"] >> text=Automático'); await p.waitForSelector('text=Ahora: Ahorro de batería. El teléfono está en modo ahorro de batería');
  await p.evaluate(() => window.__atajo('power', { save: false, level: 60, charging: false, thermal: 0 })); await p.waitForSelector(`text=Ahora: ${normal === 2 ? 'Equilibrado' : 'Máxima fluidez'}`);
  return p;
});
await test('qué ver cerca: el mismo botón en el inicio y en el menú; carruseles, ficha con autor de la foto y guía por voz', async () => {
  const p = await open(); assert.ok((await p.locator('.hero-sights').boundingBox()).width > 330, 'botón ancho dentro de «¿Adónde vamos?»');
  await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 });
  const n = await p.locator('.xcard').count(); assert.ok(n >= 2, `${n} tarjetas`);
  await p.click('.xcard >> nth=0'); await p.waitForSelector('text=Cómo llegar'); await p.waitForSelector('text=/Foto: .*Ana Pérez/');
  await p.waitForSelector('text=Por qué visitarlo'); await p.waitForSelector('text=Para la visita');
  await p.click('.marks >> text=Quiero ir'); await p.waitForSelector('text=Guardado en pendientes');
  await p.click('.guide >> text=Escuchar'); await p.waitForSelector('text=Pausa'); await p.click('text=Parar'); await p.waitForSelector('.guide >> text=Escuchar');
  await p.click('[aria-label=Volver]'); await p.click('.xtools >> text=Mis sitios'); await p.waitForSelector('text=Pendientes (1)'); await p.click('[aria-label=Volver]'); await p.click('[aria-label=Volver]');
  // Desde el menú de categorías se abre la misma pantalla
  await p.click('.sheet .grab'); await p.waitForTimeout(300); await p.click('.cats >> text=/Más|Todas/'); await p.click('.hero-sights:not(.maps) >> nth=-1'); await p.waitForSelector('.xcard'); return p;
});
await test('Navigation API: navigate arranca, en ruta pregunta, y lo inválido se rechaza', async () => {
  const p = await open();
  await link(p, 'atajo://navigate?lat=999&lng=1'); await p.waitForSelector('text=Enlace de Atajo no válido');
  await link(p, 'atajo://navigate?lat=40.4235&lng=-3.6907&name=Destino%20de%20prueba'); await p.waitForSelector('.sign', { timeout: 30000 });
  await link(p, 'atajo://navigate?lat=40.4100&lng=-3.7000&name=Otro'); await p.waitForSelector('.prompt >> text=Ir ahora'); await p.waitForSelector('.prompt >> text=Añadir parada');
  await p.click('.prompt >> text=Añadir parada'); await p.waitForSelector('.prompt', { state: 'detached' });
  await link(p, 'atajo://add-stop?lat=40.4150&lng=-3.6950&name=Gasolinera%20de%20prueba'); await p.waitForSelector('text=¿Añadir parada en Gasolinera de prueba?');
  await p.click('.prompt >> text=Ahora no'); await p.waitForSelector('.sign'); return p;
});
await test('Navigation API: peticiones seguidas, gana la última; un plan no arranca solo; add-stop sin ruta enseña el sitio', async () => {
  // La primera petición tarda más en resolverse (geocodificación inversa lenta): no debe pisar a la segunda
  let slow = true;
  const p = await open({ route: ['https://nominatim.openstreetmap.org/reverse**', async (r) => { if (slow && r.request().url().includes('lat=40.41')) await new Promise((ok) => setTimeout(ok, 2500)); await r.fallback(); }] });
  await link(p, 'atajo://navigate?lat=40.4100&lng=-3.7000&name=Primero');
  await link(p, 'atajo://navigate?lat=40.4235&lng=-3.6907&name=Segundo');
  await p.waitForSelector('.sign', { timeout: 30000 }); await p.waitForTimeout(3500);
  assert.equal(await p.locator('text=Primero').count(), 0, 'la petición antigua no debe aparecer');
  await p.click('.bar-eta'); await p.waitForSelector('.modal h2:text-is("Segundo")'); await p.click('.modal [aria-label=Cerrar]');
  await p.click('.bar-eta'); await p.click('text=Terminar'); await p.waitForSelector('.find-box');
  // navigate seguido de plan: se queda el plan, sin arrancar
  slow = false;
  await link(p, 'atajo://navigate?lat=40.4235&lng=-3.6907&name=Navegar');
  await link(p, 'atajo://plan?to=40.4100,-3.7000&name=Solo%20planear');
  await p.waitForSelector('.route-card', { timeout: 30000 }); await p.waitForTimeout(2500);
  assert.equal(await p.locator('.sign').count(), 0, 'un plan no arranca la navegación');
  await p.click('[aria-label=Volver]');
  await link(p, 'atajo://add-stop?lat=40.4150&lng=-3.6950&name=Gasolinera%20suelta'); await p.waitForSelector('h1:text-is("Gasolinera suelta")');
  return p;
});
await test('rutas: abrir un GPX, reordenar y ordenar paradas y guardar como GPX', async () => {
  const p = await open();
  const gpx = '<?xml version="1.0"?><gpx version="1.1"><rte><name>Paseo de prueba</name>' +
    '<rtept lat="40.4235" lon="-3.6907"><name>Lejos</name></rtept><rtept lat="40.4150" lon="-3.6950"><name>Cerca</name></rtept>' +
    '<rtept lat="40.4190" lon="-3.6930"><name>Medio</name></rtept><rtept lat="40.4100" lon="-3.7000"><name>Fin</name></rtept></rte></gpx>';
  await p.evaluate((t) => window.__atajo('opened', t), gpx);
  await p.waitForSelector('.route-card', { timeout: 30000 }); await p.waitForSelector('text=/Paseo de prueba: 4 puntos/');
  const names = () => p.locator('.stops-list .stop span').allTextContents();
  assert.deepEqual(await names(), ['Mi ubicación', 'Lejos', 'Cerca', 'Medio', 'Fin']);
  await p.click('[aria-label="Subir Cerca"]'); await p.waitForSelector('.route-card', { timeout: 30000 });
  assert.deepEqual(await names(), ['Mi ubicación', 'Cerca', 'Lejos', 'Medio', 'Fin']);
  await p.click('[aria-label="Ordenar paradas"]'); await p.waitForSelector('text=/Paradas ordenadas|ya están en el mejor orden/');
  assert.equal((await names()).at(-1), 'Fin', 'el destino sigue siendo el último');
  await p.click('text=Guardar la ruta como GPX'); await p.waitForSelector('text=Archivo guardado');
  const f = (await log(p)).file; assert.equal(f.mime, 'application/gpx+xml'); assert.match(f.name, /^atajo-fin\.gpx$/);
  assert.match(f.text, /<rtept lat="40\.410000" lon="-3\.700000"><name>Fin<\/name><\/rtept>/); assert.match(f.text, /<trkpt /);
  return p;
});
await test('sin conexión: aviso al perderla y se quita al volver', async () => {
  const p = await open();
  await p.evaluate(() => window.__atajo('net', { online: false, type: 'none' })); await p.waitForSelector('text=Sin conexión: uso lo descargado');
  await p.evaluate(() => window.__atajo('net', { online: true, validated: true, type: 'wifi' })); await p.waitForSelector('text=Sin conexión: uso lo descargado', { state: 'detached' });
  return p;
});
await test('privacidad: copia con todo lo tuyo, se restaura en otro teléfono y se borra con confirmación', async () => {
  const fav = { id: 'f1', name: 'Casa de Ana', at: [-3.70, 40.41] }, sight = { id: 'osm:w1', name: 'Catedral', at: [-5.566, 42.599], kind: 'religioso', importance: 0.9, sources: ['datos'] };
  const truck = { id: 'c1', name: 'Tráiler', kind: 'articulado', height: 4, width: 2.55, length: 16.5, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, adr: { on: false, code: '', water: false }, euro: 'euro6', consumption: 31 };
  const p = await open({ store: { ajustes: { theme: 'light', trafficKey: 'secreta' }, sitios: { home: null, work: null, favs: [fav], recents: [], parked: null }, 'explore-marcas': [{ s: sight, k: 'visitado', t: 1 }], camiones: { list: [truck], active: 'c1' } } });
  await ajustes(p, 'General');
  // En el teléfono se guarda con el selector de archivos de Android (saveFile del puente)
  await p.click('text=Exportar mis datos'); await p.waitForSelector('text=Archivo guardado');
  const f = (await log(p)).file; assert.equal(f.mime, 'application/json'); assert.match(f.name, /^atajo-\d{4}-\d\d-\d\d\.json$/); assert.doesNotMatch(f.text, /secreta/, 'la clave no sale en la copia');
  const data = JSON.parse(f.text); assert.equal(data.app, 'atajo'); assert.equal(data.saved.favs[0].name, 'Casa de Ana'); assert.equal(data.explore.marks[0].s.name, 'Catedral'); assert.equal(data.trucks[0].name, 'Tráiler');
  await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(250); await p.locator('.page-body .row', { has: p.locator('.row-title:text-is("Privacidad y permisos")') }).first().click(); await p.waitForSelector('text=1 favorito');
  const row = p.locator('.row', { hasText: 'Favoritos, casa y trabajo' });
  await row.locator('text=Borrar').click(); await row.locator('text=Confirmar').click(); await p.waitForSelector('text=Favoritos borrados');
  assert.deepEqual(JSON.parse(await p.evaluate(() => localStorage.getItem('sitios'))).favs, []);
  // Otro teléfono: la copia, con un dato malo metido a mano, se restaura sin él
  const q = await open(); data.saved.favs.push({ id: 'x', name: 'Malo', at: ['a', 'b'] }); data.explore.marks.push({ s: { ...sight, id: 'z', website: 'javascript:alert(1)', name: 'Con enlace malo' }, k: 'pendiente' });
  await q.evaluate((t) => window.__atajo('opened', t), JSON.stringify(data)); await q.waitForSelector('text=Importado: 1 favorito, 2 sitios y 1 vehículo');
  const st = await q.evaluate(() => ({ s: JSON.parse(localStorage.getItem('sitios')), m: JSON.parse(localStorage.getItem('explore-marcas')), c: JSON.parse(localStorage.getItem('camiones')) }));
  assert.equal(st.s.favs.length, 1); assert.equal(st.m.length, 2); assert.ok(st.m.every((m) => !m.s.website), 'un enlace que no es web no entra'); assert.equal(st.c.list[0].height, 4); return q;
});
await test('todas las categorías por grupos, con las nuevas', async () => {
  const p = await open(); await p.click('.sheet .grab'); await p.waitForTimeout(300); await p.click('.cats >> text=Más');
  for (const g of ['Transporte', 'Salud y emergencias', 'Turismo y ocio']) await p.waitForSelector(`h3:has-text("${g}")`);
  await p.click('.cat-grid >> text=Museos'); await p.waitForSelector('.row', { timeout: 15000 }); return p;
});
await test('paradas inteligentes: tras horas al volante propone un sitio y lo añade como parada', async () => {
  // Reloj falso: se adelanta 1 h 40 min de conducción sin esperar. A las 11:00 no es hora de comer.
  const p = await open({ clock: new Date('2026-12-22T11:00:00+01:00'), store: { ajustes: { theme: 'light', stopsFreq: 30 } } });
  await link(p, 'geo:40.386611,-3.817744'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 30000 });
  await p.click('text=Simular'); await p.waitForSelector('.sign', { timeout: 30000 }); await p.waitForTimeout(4000);
  assert.equal(await p.locator('.prompt.stop').count(), 0, 'al empezar no hay motivo para parar');
  await p.click('.sim >> text=×4'); await p.clock.fastForward('01:40:00');
  // Se comprueba cada 20 s, y nunca cerca de una maniobra: se dan varias ocasiones
  const card = p.locator('.prompt.stop');
  for (let i = 0; i < 12 && !(await card.count()); i++) { await p.waitForTimeout(1500); await p.clock.fastForward(21000); }
  await card.waitFor({ timeout: 5000 });
  const text = await card.textContent(); assert.match(text, /min de desvío · A [\d,]+ (m|km)/, text); assert.match(text, /Cafetería|Restaurante|Aseos/, text); assert.match(text, /Llevas 1 h \d+ min al volante/, 'falta el motivo: ' + text);
  await card.locator('text=Añadir parada').click(); await p.waitForSelector('text=Parada añadida', { timeout: 20000 });
  await p.waitForSelector('.sign'); return p;
});
await test('paradas inteligentes: contestar sin tocar la pantalla, solo si se ha activado', async () => {
  const run = async (stopsReply) => {
    const p = await open({ clock: new Date('2026-12-22T11:00:00+01:00'), store: { ajustes: { theme: 'light', stopsFreq: 30, stopsReply } } });
    await link(p, 'geo:40.386611,-3.817744'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 30000 });
    await p.click('text=Simular'); await p.waitForSelector('.sign', { timeout: 30000 }); await p.waitForTimeout(4000); await p.click('.sim >> text=×4'); await p.clock.fastForward('01:40:00');
    const card = p.locator('.prompt.stop'); for (let i = 0; i < 12; i++) { await p.waitForTimeout(1500); if (await card.count()) break; await p.clock.fastForward(21000); }
    await card.waitFor({ timeout: 5000 }); await p.clock.fastForward(6000); await p.waitForTimeout(400); return [p, card];
  };
  const mic = async (p) => (await log(p)).calls.filter((c) => c.startsWith('dictate:')).length;
  const [q] = await run(false); assert.equal(await mic(q), 0, 'el micrófono no se abre si no se ha pedido');
  const [p, card] = await run(true); assert.equal(await mic(p), 1, 'no ha abierto el micrófono'); assert.match((await log(p)).said.join(' / '), /¿La añado\?/);
  await p.evaluate(() => window.__atajo('dictated', 'sí, añádela')); await p.waitForSelector('text=Parada añadida', { timeout: 20000 }); assert.equal(await card.count(), 0); return p;
});
await test('paradas inteligentes: frecuencia a medida en una lista que cabe en el móvil', async () => {
  const p = await open(); await ajustes(p, 'Paradas inteligentes'); await p.waitForSelector('[aria-label="Proponer paradas"]');
  const g = '[role=radiogroup][aria-label="Proponer paradas"]', box = await p.$eval(g, (e) => [e.getBoundingClientRect().right, e.scrollWidth - e.clientWidth]);
  assert.ok(box[0] <= 393 && box[1] <= 0, `la lista se sale de la pantalla: ${box}`);
  await p.click(`${g} >> text=Cada 15 minutos como mucho`); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('ajustes')).stopsFreq), 15);
  await p.click(`${g} >> text=A medida`); await p.selectOption(`${g} select`, '90'); await p.waitForSelector(`${g} >> text=Cada 90 minutos como mucho`);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('ajustes')).stopsFreq), 90);
  await p.click(`${g} >> text=Nunca`); await p.waitForTimeout(200); assert.equal(await p.locator('text=Qué puede proponer').count(), 0, 'con «Nunca» sobran los tipos de sitio'); return p;
});
/** Arranca la simulación hacia Alcorcón y adelanta el reloj hasta que haya motivo para parar (1 h 40 min al volante). */
async function longDrive(p, before) {
  await link(p, 'geo:40.386611,-3.817744'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 30000 });
  await p.click('text=Simular'); await p.waitForSelector('.sign', { timeout: 30000 }); await p.waitForTimeout(3000);
  if (before) await before();
  await p.click('.sim >> text=×4'); await p.clock.fastForward('01:40:00');
}
const valhalla = 'https://valhalla1.openstreetmap.de/route**';
const locs = (r) => JSON.parse(new URL(r.request().url()).searchParams.get('json')).locations.map((l) => [+(+l.lon).toFixed(4), +(+l.lat).toFixed(4)]);
await test('paradas inteligentes: pausarlas mientras se calcula el desvío no deja ninguna tarjeta', async () => {
  let release, held = 0, on = false; const gate = new Promise((r) => (release = r));
  const p = await open({ clock: new Date('2026-12-22T11:00:00+01:00'), store: { ajustes: { theme: 'light', stopsFreq: 30 } }, route: [valhalla, async (r) => {
    if (on && locs(r).length >= 3) { held++; await gate; }
    await r.fallback().catch(() => {});
  }] });
  await longDrive(p, async () => { on = true; });
  for (let i = 0; i < 14 && !held; i++) { await p.waitForTimeout(1500); await p.clock.fastForward(21000); }
  assert.ok(held, 'no llegó a calcular el desvío de ninguna propuesta');
  assert.equal(await p.locator('.prompt.stop').count(), 0, 'la tarjeta no sale hasta tener el desvío');
  await p.click('.bar-eta'); await p.click('text=Proponer paradas en este viaje'); await p.click('.modal [aria-label=Cerrar]');
  release(); await p.waitForTimeout(2500);
  for (let i = 0; i < 3; i++) { await p.clock.fastForward(21000); await p.waitForTimeout(1200); }
  assert.equal(await p.locator('.prompt.stop').count(), 0, 'salió una propuesta después de pausarlas');
  return p;
});
await test('paradas inteligentes: el desvío se calcula con el mismo orden de paradas que al aceptarla', async () => {
  const reqs = [];
  const p = await open({ clock: new Date('2026-12-22T11:00:00+01:00'), store: { ajustes: { theme: 'light', stopsFreq: 30 } }, route: [valhalla, async (r) => { const l = locs(r); if (l.length >= 3) reqs.push(l); await r.fallback().catch(() => {}); }] });
  // Una parada intermedia a unos 2,5 km por delante: las propuestas suelen quedar más allá
  const line = path([-3.7038, 40.4168], [-3.817744, 40.386611]), RAD = Math.PI / 180;
  let acc = 0, mid = line[line.length - 1];
  for (let i = 1; i < line.length; i++) { acc += Math.hypot((line[i][0] - line[i - 1][0]) * Math.cos(line[i][1] * RAD), line[i][1] - line[i - 1][1]) * 111195; if (acc > 2500) { mid = line[i]; break; } }
  await longDrive(p, async () => {
    await link(p, `geo:0,0?q=${mid[1]},${mid[0]}(Recoger a Ana)`); await p.waitForSelector('text=Recoger a Ana'); await p.click('text=Añadir parada');
    await p.waitForSelector('text=Parada añadida', { timeout: 20000 }); assert.equal(await p.locator('.stop-pin').count(), 2);
  });
  const card = p.locator('.prompt.stop');
  for (let i = 0; i < 14 && !(await card.count()); i++) { await p.waitForTimeout(1500); await p.clock.fastForward(21000); }
  await card.waitFor({ timeout: 5000 });
  const detour = reqs[reqs.length - 1], n = reqs.length;
  await card.locator('text=Añadir parada').click(); await p.waitForSelector('text=/Parada añadida: (?!Recoger)/', { timeout: 20000 });
  const added = reqs[n];
  assert.ok(added, 'no se calculó la ruta con la parada');
  // Desde la posición (que avanza) hasta el destino: las mismas paradas, en el mismo orden
  assert.deepEqual(detour.slice(1), added.slice(1));
  assert.equal(detour.length, 4, `aquí, la propuesta, Ana y el destino: ${JSON.stringify(detour)}`);
  console.log('      orden:', detour.slice(1).map((x) => (x[0] === +mid[0].toFixed(4) ? 'Ana' : x[0] === -3.8177 ? 'destino' : 'propuesta')).join(' → '));
  return p;
});
await test('paradas inteligentes: «Ver detalles» enseña lo que se sabe y permite añadirla', async () => {
  const p = await open({ clock: new Date('2026-12-22T11:00:00+01:00'), store: { ajustes: { theme: 'light', stopsFreq: 30 } } });
  await longDrive(p);
  const card = p.locator('.prompt.stop');
  for (let i = 0; i < 14 && !(await card.count()); i++) { await p.waitForTimeout(1500); await p.clock.fastForward(21000); }
  await card.locator('text=Ver detalles').click();
  const m = p.locator('.modal.stop-detail'); await m.waitFor();
  const t = await m.innerText(); assert.match(t, /min de desvío/); assert.match(t, /Llevas 1 h \d+ min al volante/); assert.match(t, /Horario|Abierto|Cerrado/); assert.doesNotMatch(t, /OpenStreetMap|Overpass|TomTom/, 'la ficha no enseña de qué servidor sale');
  await m.locator('text=Añadir parada').click(); await p.waitForSelector('text=Parada añadida', { timeout: 20000 });
  assert.equal(await p.locator('.prompt.stop').count(), 0); return p;
});
await test('diagnóstico de ubicación: proveedor, satélites y la red aparte del GPS', async () => {
  const p = await open(); await ajustes(p, 'Navegación', 'Diagnóstico de ubicación'); await p.waitForSelector('.diag');
  const t0 = await p.evaluate(() => Date.now());
  await p.evaluate((t) => { window.__atajo('loc', { lng: -3.7038, lat: 40.4168, acc: 180, speed: 0, brg: -1, t, src: 'network' }); window.__atajo('gnss', { used: 2, view: 9 }); window.__atajo('net', { online: false, type: 'none' }); }, t0);
  await p.waitForTimeout(400);
  const row = async (k) => p.locator(`.diag div:has(dt:text-is("${k}")) dd`).innerText();
  assert.equal(await row('Proveedor'), 'Wifi y antenas de telefonía');
  assert.equal(await row('Precisión'), '±180 m');
  assert.match(await row('Satélites'), /^2 usados de 9 a la vista/);
  assert.equal(await row('Conexión'), 'Sin conexión');
  const tips = await p.innerText('.tips'); assert.match(tips, /cielo abierto/); assert.match(tips, /pocos satélites/);
  assert.match(await p.innerText('.page'), /«Sin conexión» se refiere a internet/);
  return p;
});
await test('cómo ha ido la señal: cada rato sin internet, lo que se ha esperado y con qué satélites; se copia, sin sitios, y se borra', async () => {
  const p = await open(); await p.waitForTimeout(1800);
  const send = () => p.evaluate(() => window.__atajo('loc', { lng: -3.7038, lat: 40.4168, acc: 6, speed: 0, brg: -1, t: window.AtajoNative?.clock?.() ?? Date.now(), src: 'gps' }));
  await p.evaluate(() => { window.__atajo('net', { online: false, type: 'none' }); window.__atajo('gnss', { used: 0, view: 4, strong: 0 }); });
  for (let i = 0; i < 4; i++) { await send(); await p.waitForTimeout(400); }
  await p.waitForTimeout(9500); await send();
  await ajustes(p, 'Navegación', 'Diagnóstico de ubicación'); await p.waitForSelector('.sky li');
  const t = await p.innerText('.sky'); assert.match(t, /Sin internet: |Sin internet\. /); assert.match(t, /\d+ s sin posición/); assert.match(t, /0 satélites en uso de 4 a la vista/);
  await p.evaluate(() => { navigator.clipboard.writeText = async (x) => void (window.__copiado = x); });
  await p.click('text=Copiar el informe'); const c = await p.evaluate(() => window.__copiado);
  assert.match(c, /Proveedor: /); assert.match(c, /Cómo ha ido la señal[\s\S]*sin posición/); assert.doesNotMatch(c, /40[.,]41|3[.,]70/, 'el informe no dice dónde has estado');
  await p.locator('.page').getByRole('button', { name: 'Borrar' }).click(); await p.waitForFunction(() => !document.querySelector('.sky li'));
  assert.equal(await p.evaluate(() => localStorage.getItem('senal')), null);
  return p;
});
await test('la primera posición que no llega también queda apuntada, con las veces que se ha vuelto a pedir, y se ve si el reloj del receptor atrasa', async () => {
  const p = await open({ at: null, clock: new Date('2026-12-30T10:00:00+01:00') });
  await p.evaluate(() => { window.__atajo('locstatus', { granted: true, fine: true, enabled: true, gps: true }); window.__atajo('net', { online: false, type: 'none' }); });
  const cielo = () => p.evaluate(() => window.__atajo('gnss', { used: 0, view: 9, strong: 6 })), avanza = async (s) => { for (let i = 0; i < s; i += 5) { await cielo(); await p.clock.runFor(5000); } };
  await avanza(95); await p.evaluate(() => window.__atajo('nudge', 90)); await avanza(10);
  await ajustes(p, 'Navegación', 'Diagnóstico de ubicación'); await p.waitForSelector('.sky li'); let t = await p.innerText('.sky');
  assert.match(t, /Sin internet\. Sin posición/); assert.match(t, /\d+ s esperando la primera posición/); assert.match(t, /0 satélites en uso de 9 a la vista\. Se volvió a pedir una vez/); assert.equal(await p.locator('.diag dt:text-is("Reloj del receptor")').count(), 0);
  assert.ok(await p.evaluate(() => (JSON.parse(localStorage.getItem('senal')).holes[0].first)), 'aunque se cierre sin haber llegado ninguna, queda guardado');
  // Llega, de un receptor cuyo reloj se para mientras el equipo duerme
  await p.evaluate(() => window.__atajo('loc', { lng: -3.7038, lat: 40.4168, acc: 6, speed: 0, brg: -1, t: Date.now(), src: 'gps', late: 11520 })); await p.clock.runFor(6000);
  assert.match(await p.locator('.diag div:has(dt:text-is("Reloj del receptor")) dd').innerText(), /^Atrasa 3 h 12 min\. Atajo lo corrige$/); t = await p.innerText('.sky'); assert.match(t, /1 posición/); assert.match(t, /esperando la primera posición/);
  return p;
});
await test('filtros de búsqueda: precio máximo y abierto ahora; lo que no se sabe no pasa', async () => {
  const p = await open({ clock: new Date('2026-12-22T23:30:00+01:00') }); await p.click('.sheet .grab'); await p.waitForTimeout(300);
  await p.click('.cats >> text=Gasolineras'); await p.waitForSelector('.row .price', { timeout: 15000 });
  const all = +(await p.innerText('.place-kind')).match(/^(\d+)/)[1];
  await p.click('[aria-label=Filtros]'); const m = p.locator('.modal'); await m.waitFor();
  await m.locator('[aria-label="Precio, como mucho"] button >> nth=2').click();
  const cheap = +(await p.innerText('.place-kind')).match(/^(\d+) de (\d+)/)[1];
  assert.ok(cheap > 0 && cheap < all, `precio: ${cheap} de ${all}`);
  // Las del mock abren de 6 a 22 o 24 horas: a las 23:30 solo quedan las de 24 horas
  await m.locator('text=Abierto ahora').click();
  const open24 = +(await p.innerText('.place-kind')).match(/^(\d+) de/)[1];
  assert.ok(open24 > 0 && open24 < cheap, `abiertas: ${open24} de ${cheap}`);
  await m.locator('text=/^Ver \\d+$/').click(); await p.waitForSelector('.modal', { state: 'detached', timeout: 1500 });
  assert.ok(await p.locator('[aria-label="Filtros (2)"]').count(), 'no dice cuántos filtros hay puestos');
  const rows = await p.locator('.sheet .row').allInnerTexts(); assert.ok(rows.length >= open24 && rows.slice(0, open24).every((r) => /Abierto/.test(r)), rows.join(' | '));
  return p;
});
await test('llegada según tus viajes: gráficos por vía y hora, viaje a viaje y borrar uno', async () => {
  const cells = { 'car|urbana|mediodia': { f: 1.18, min: 0.7, obs: 3000 }, 'car|autovia|mediodia': { f: 0.95, min: 0.8, obs: 5000 }, 'car|carretera|tarde': { f: 1.05, min: 0.75, obs: 200 } };
  const t0 = new Date('2026-12-20T10:00:00+01:00').getTime(), trip = (i, base, learned, real, personal) => ({ t: t0 + i * 3600e3, mode: 'car', km: 12.5, base, learned, real, personal, longStops: i === 4 ? 1 : 0, longStopS: i === 4 ? 900 : 0 });
  const p = await open({ store: { ajustes: { theme: 'light', etaLearn: true }, 'eta-modelo': { v: 1, cells, trips: 5, err: { base: 0, learned: 0, n: 0 } }, 'eta-viajes': [trip(0, 1200, 1200, 1500, false), trip(1, 1200, 1200, 1400, false), trip(2, 1200, 1200, 1380, false), trip(3, 1200, 1390, 1420, true), trip(4, 1000, 1150, 1180, true)] } });
  await ajustes(p, 'Navegación', 'Cómo aciertan las llegadas'); await p.waitForSelector('.dv');
  const t = await p.innerText('.page');
  assert.match(t, /En 2 viajes con previsión personal, el error medio fue del 2 % con tu previsión y del 15 % con la del servidor\. Con tan pocos viajes la comparación no es fiable\./, t.slice(0, 400));
  const vals = await p.locator('.dv').first().locator('.dv-row').evaluateAll((l) => l.map((r) => { const a = r.querySelector('dt').getBoundingClientRect(), b = r.querySelector('dd').getBoundingClientRect(); return [r.querySelector('dt').innerText, r.querySelector('dd').innerText, Math.abs(a.top + a.height / 2 - (b.top + b.height / 2)) < 3, b.right]; }));
  assert.deepEqual(vals.map((x) => x.slice(0, 2)), [['Ciudad', '+18 %'], ['Carretera', 'Pocos datos'], ['Autovía y autopista', '−5 %']], 'carretera: menos de 10 minutos observados'); assert.ok(vals.every((x) => x[2]) && new Set(vals.map((x) => Math.round(x[3]))).size === 1, `cada dato en el renglón de su nombre, y todos en la misma columna: ${JSON.stringify(vals)}`);
  assert.equal(await p.locator('.viz circle').count(), 5); assert.equal(await p.locator('.viz path').count(), 2, 'tu previsión solo en los viajes que la tenían');
  assert.match(t, /1 parada larga \(15 min, no cuentan\)/);
  await p.locator('.page .row [aria-label="Borrar este viaje"]').first().click(); await p.waitForSelector('text=Viaje borrado');
  assert.equal((await p.evaluate(() => JSON.parse(localStorage.getItem('eta-viajes')))).length, 4); return p;
});
await test('qué ver: elegir sitios, itinerario por días con horas y presupuesto, y guía guardada para usarla sin conexión', async () => {
  let off = false;
  const p = await open({ world: { offline: () => off } }); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 });
  await p.click('text=/Ver los \\d+ sitios/'); await p.waitForSelector('.sight-row');
  for (let i = 0; i < 3; i++) await p.locator('.sight-row').nth(i).locator('.pick').click();
  assert.equal((await p.evaluate(() => JSON.parse(localStorage.getItem('explore-seleccion')))).length, 3);
  await p.click('[aria-label=Volver]'); await p.click('text=Descargar esta guía'); await p.waitForSelector('text=/Guía guardada: \\d+ sitios/', { timeout: 20000 });
  await p.click('.xtools >> text=Itinerario (3)'); await p.waitForSelector('text=Incluir los 3 sitios que has elegido');
  // A pie y a menos de 4 km: el grafo de prueba es un recorte del centro de Madrid
  await p.fill('input[placeholder="Sin límite"]', '40'); await p.selectOption('.field:has-text("Cada comida") select', '12');
  await p.click('.btn.main >> text=Preparar el viaje'); await p.waitForSelector('.tl-visit', { timeout: 40000 }); await quieta(p);
  const t = await p.innerText('.page-body'); assert.match(t, /\d{1,2}:\d\d a \d{1,2}:\d\d/, 'cada visita con su hora'); assert.match(t, /min a pie/); assert.match(t, /Comida/);
  assert.doesNotMatch(t, /Tiempos de viaje aproximados/, 'con conexión, los trayectos son por calles');
  // Una entrada escrita a mano se suma al total y a lo acumulado, y borrarla la vuelve a dejar sin confirmar
  const entradas = async () => +(/Entradas: ([\d,]+)/.exec(await p.innerText('.page-body'))?.[1] ?? '0').replace(',', '.'), antes = await entradas();
  await p.click('.tl-visit .tl-grip >> nth=0'); await p.fill('.tl-price input', '7.5'); await p.keyboard.press('Tab'); await p.waitForTimeout(300);
  assert.equal(Math.round((await entradas() - antes) * 100) / 100, 7.5, 'la entrada escrita a mano no se suma');
  await p.fill('.tl-price input', ''); await p.keyboard.press('Tab'); await p.waitForTimeout(300); assert.equal(await entradas(), antes);
  await p.click('text=Llevar sin conexión'); await p.waitForSelector('text=/Guardado: \\d+ sitios/', { timeout: 20000 });
  // Sin conexión: el viaje y la guía siguen ahí
  off = true; await net(p, false); await p.reload(); await p.waitForSelector('.find-box'); await net(p, false);
  await p.click('.hero-sights'); await p.waitForSelector('text=/Sin conexión: guía guardada el/', { timeout: 20000 }); assert.ok(await p.locator('.xcard').count() >= 2);
  await p.click('.xtools .btn >> nth=0'); await p.click('.row >> text=/Madrid|Mi ubicación|Alrededor/'); await p.waitForSelector('.tl-visit'); return p;
});
await test('tu plan: todo incluido y sin precios; un ajuste remoto apaga una función en el arranque siguiente', async () => {
  const p = await open({ store: { ajustes: { theme: 'light' }, funciones: { v: 1, features: { explore: { on: false } } } } });
  await p.click('.sheet .grab'); await p.waitForTimeout(300);
  assert.equal(await p.locator('.hero-sights').count(), 0, 'la función apagada no aparece');
  await ajustes(p, 'General', 'Cuenta y plan'); await p.waitForSelector('text=Durante el lanzamiento, Atajo es gratis y completo');
  const t = await p.innerText('.page'); assert.doesNotMatch(t, /€|\/mes|suscrib/i, 'ningún precio ni suscripción');
  assert.match(t, /Qué ver cerca\s+Desactivada temporalmente/, t.slice(0, 300)); assert.match(t, /No hay compras: esta versión no tiene ningún sistema de cobro/);
  return p;
});
await test('sin WebGL 2: arranca con el motor de mapa anterior, dibuja, busca y navega', async () => {
  // El equipo solo sabe WebGL 1, como muchas tablets y radios de coche baratas
  const init = () => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : g.call(this, t, ...a); }; };
  const p = await open({ init });
  assert.equal(await p.evaluate(() => localStorage.getItem('motor')), 'gl1'); assert.ok(await p.evaluate(() => [...document.scripts].some((x) => /app-gl1\.js$/.test(x.src))), 'no ha cargado el motor anterior');
  await p.waitForTimeout(2500);
  // El mapa se ha dibujado de verdad: hay muchos colores distintos, no un lienzo vacío
  const shot = await p.locator('#map canvas').first().screenshot(), colors = await p.evaluate(async (b) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${b}`)).blob()), c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, i.width, i.height).data, s = new Set(); for (let k = 0; k < d.length; k += 4 * 97) s.add(`${d[k] >> 3},${d[k + 1] >> 3},${d[k + 2] >> 3}`); return s.size; }, shot.toString('base64'));
  assert.ok(colors > 12, `mapa casi vacío: ${colors} colores`);
  await plan(p, [-3.6907, 40.4235]); await p.click('text=Simular'); await p.waitForSelector('.sign'); await p.waitForTimeout(1500); assert.ok((await log(p)).said.length > 0);
  await p.evaluate(() => window.__atajo('back')); return p;
});
await test('sin ningún WebGL: lo explica en vez de quedarse en blanco', async () => {
  const c = await b.newContext({ viewport: { width: 393, height: 830 }, locale: 'es-ES' }); await world(c); const p = await c.newPage(); p.errs = [];
  await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
  await fakeAndroid(p, { at: [-3.7038, 40.4168] }); await p.goto(s.url); await p.waitForSelector('.fatal', { timeout: 15000 }); assert.match(await p.textContent('.fatal'), /no puede dibujar el mapa/); return p;
});
// --- Atajo Hybrid: rutas, búsqueda y descargas sin conexión -------------------------------------------

await test('sin conexión: busca, calcula la ruta y navega con la región descargada', async () => {
  assert.ok(region, 'faltan los datos de prueba de la región (test/data/region.py)');
  let off = false;
  const p = await open({ world: { offline: () => off }, regions: { installed: [region] } });
  off = true; await net(p, false); await p.waitForSelector('text=Sin conexión: uso lo descargado');
  const before = calls.length;
  await p.click('.find-box'); await p.fill('input[type=search]', 'museo del ferrocarril'); await p.waitForSelector('.search .row:has-text("Museo")');
  assert.match(await p.textContent('.search .row >> nth=0'), /Museo del Ferrocarril/);
  await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(300);
  await plan(p, Z);
  assert.match(await p.textContent('.route-card >> nth=0'), /Sin conexión/);
  assert.match(await p.textContent('.plan-sheet, .sheet'), /calculada en el teléfono/);
  assert.equal(calls.slice(before).filter((x) => /valhalla|routing\.openstreetmap|photon|nominatim/.test(x)).length, 0, 'ha preguntado a un servidor sin conexión');
  await p.click('text=Simular'); await p.waitForSelector('.sign'); await p.waitForTimeout(1500);
  assert.ok((await log(p)).said.length > 0, 'sin voz');
  return p;
});
await test('se va y vuelve la conexión tres veces en plena ruta: sigue guiando, recalcula sin red y se pone al día', async () => {
  let off = false;
  const p = await open({ world: { offline: () => off }, regions: { installed: [region] } });
  await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign');
  const good = path(A, [-3.62, 40.4522]);
  await drive(p, good.slice(0, 10), { every: 25 });
  let at = good[9];
  for (let k = 0; k < 3; k++) {
    off = true; await net(p, false);
    await p.waitForSelector('.nav-status >> text=Si te desvías, el móvil calcula otra ruta');
    const n0 = calls.filter((x) => /valhalla1.*route/.test(x)).length;
    // Se sale de la ruta sin conexión: recalcula en el teléfono
    const wrong = path(at, k % 2 ? [-3.70, 40.44] : [-3.73, 40.43]);
    await drive(p, wrong.slice(0, 24), { every: 60 });
    await p.waitForTimeout(1200);
    assert.equal(calls.filter((x) => /valhalla1.*route/.test(x)).length, n0, 'ha llamado al servidor de rutas sin conexión');
    assert.equal(await p.locator('.sign .busy').count(), 0, 'se ha quedado recalculando');
    await p.waitForSelector('.nav-status >> text=Ruta calculada en el móvil', { timeout: 8000 }); // la ruta nueva es la calculada en el teléfono
    at = wrong[23];
    off = false; await net(p, true);
    await p.waitForSelector('text=Conexión recuperada: ruta puesta al día', { timeout: 15000 });
    await p.waitForSelector('.nav-status', { state: 'detached' }); await p.waitForSelector('.offline-route', { state: 'detached' });
  }
  const l = await log(p);
  assert.equal(l.nav.filter((x) => x === 'start').length, 1, 'la navegación se ha reiniciado');
  assert.ok(await p.locator('.sign-top b').count(), 'sin indicación');
  return p;
});
await test('mapas del mundo: un país entero es una sola descarga, con pausa, reanudación y borrado', async () => {
  const p = await open({ world: { mundo: true }, regions: { installed: [], step: 0.04 } });
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click();
  await p.waitForSelector('text=Todavía no has descargado nada.'); await p.waitForSelector('.cont .row:has-text("Europa")'); assert.ok(await p.locator('.cont .row:has-text("África")').count(), 'por continentes');
  assert.match(await p.innerText('.page-body'), /3 países y territorios con mapa propio/);
  await p.click('.page-body .row:has-text("España") >> nth=0'); await p.waitForSelector('.zone-detail >> text=/Descargar España \\(/');
  const d = await p.innerText('.zone-detail'); assert.match(d, /Datos del 22 de diciembre de 2026/); assert.match(d, /Castilla y León/); assert.doesNotMatch(d, /\bpartes?\b \d|es-leon/, 'sin detalles internos');
  await p.click('.zone-detail >> text=/Descargar España \\(/'); await p.waitForSelector('.dl-card');
  assert.equal(await p.locator('.dl-card').count(), 1, 'una sola barra para todo el país'); assert.match(await p.textContent('.dl-card .dl-head b'), /España/);
  await p.waitForFunction(() => /[1-9]\d? %/.test(document.querySelector('.dl-card .dl-head span')?.textContent ?? ''));
  await p.click('.dl-card >> text=Pausar'); await p.waitForSelector('.dl-card >> text=En pausa');
  const paused = await p.textContent('.dl-card .dl-head span'); await p.waitForTimeout(500);
  assert.equal(await p.textContent('.dl-card .dl-head span'), paused, 'sigue avanzando en pausa');
  await p.click('.dl-card >> text=Reanudar'); await p.waitForSelector('.dl-card >> text=Hecho', { timeout: 25000 }); await p.click('.dl-card >> text=Hecho');
  const got = await p.evaluate(() => window.__regions.map((r) => r.id).sort()); assert.deepEqual(got, ['es-leon', 'es-madrid', 'es-red', 'es-sevilla', 'es-zamora']);
  return p;
});
await test('mapas del mundo: una región con sus provincias, y varios países a la vez', async () => {
  const p = await open({ world: { mundo: true }, regions: { installed: [], step: 0.2 } });
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click();
  await p.click('.page-body .row:has-text("España") >> nth=0'); await p.waitForSelector('.zone-detail >> text=Castilla y León');
  await p.click('.zone-detail .row:has-text("Castilla y León")'); await p.click('.zone-detail >> text=/Descargar Castilla y León \\(/'); await p.waitForSelector('.dl-card >> text=Hecho', { timeout: 20000 }); await p.click('.dl-card >> text=Hecho');
  assert.deepEqual(await p.evaluate(() => window.__regions.map((r) => r.id).sort()), ['es-leon', 'es-red', 'es-zamora'], 'solo sus provincias y las carreteras que las unen con el resto');
  await p.click('text=Elegir varios países'); await p.click('.page-body .row:has-text("Portugal")'); await p.click('.page-body .row:has-text("España") >> nth=-1');
  await p.click('text=/Descargar 2 países/'); await p.waitForSelector('.dl-card'); assert.equal(await p.locator('.dl-card').count(), 1);
  await p.waitForSelector('.dl-card >> text=Hecho', { timeout: 20000 }); assert.deepEqual(await p.evaluate(() => window.__regions.map((r) => r.id).sort()), ['es-leon', 'es-madrid', 'es-red', 'es-sevilla', 'es-zamora', 'pt-portugal']);
  return p;
});
await test('mapas del mundo: una comunidad por su nombre es una sola descarga; se comprueba, se repara y se borra entera', async () => {
  const p = await open({ world: { mundo: true }, regions: { installed: [], step: 0.2 } });
  const maps = async () => { await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click(); await p.waitForSelector('.cont .row:has-text("Europa")'); }, find = (t) => p.fill('input[aria-label="Buscar qué descargar"]', t);
  await maps(); await find('castilla y l'); await p.click('.page-body .row:has-text("Castilla y León")'); await p.waitForSelector('.zone-detail >> text=/Descargar Castilla y León \\(/'); assert.match(await p.innerText('.zone-detail'), /Descargar Castilla y León \(150\sMB\)/);
  await p.click('.zone-detail >> text=/Descargar Castilla y León \\(/'); await p.waitForSelector('.dl-card'); assert.equal(await p.locator('.dl-card').count(), 1); assert.match(await p.textContent('.dl-card .dl-head b'), /^Castilla y León$/);
  await p.waitForSelector('.dl-card >> text=Hecho', { timeout: 20000 }); await p.click('.dl-card >> text=Hecho'); assert.deepEqual(await p.evaluate(() => window.__regions.map((r) => r.id).sort()), ['es-leon', 'es-red', 'es-zamora']);
  // Una provincia, también por su nombre
  await find('provincia de sevilla'); await p.click('.page-body .row:has-text("Provincia de Sevilla")'); await p.waitForSelector('.zone-detail >> text=/Descargar Sevilla \\(/'); await p.click('.zone-detail [aria-label=Cerrar]'); await find('');
  // Lo descargado, junto: una fila para España y dentro cada cosa
  assert.equal(await p.locator('.own-group').count(), 1); assert.match(await p.innerText('.own-group .row'), /España\s+2 zonas · 150\sMB · datos del 22 de diciembre de 2026/);
  await p.click('[aria-label="Ver qué hay de España"]'); assert.equal(await p.locator('.own-group .row.sub').count(), 3);
  await p.click('[aria-label="Comprobar León"]'); await p.waitForSelector('text=León: todo en orden');
  await p.evaluate(() => (window.__broken = ['es-leon'])); await p.click('[aria-label="Comprobar León"]'); await p.waitForSelector('.row:has-text("Dañado: hay que volver a descargarlo")');
  await p.click('.own-group >> text=Reparar'); await p.waitForSelector('.dl-card'); await p.waitForSelector('.row:has-text("Dañado")', { state: 'detached', timeout: 15000 });
  // Borrar pide confirmación, no sale de la pantalla y se lo lleva todo
  await p.click('[aria-label="Borrar todo España"]'); assert.equal(await p.evaluate(() => window.__regions.length), 3); await p.click('[aria-label="Confirmar: borrar todo España"]'); await p.waitForSelector('text=Todavía no has descargado nada.'); assert.equal(await p.evaluate(() => window.__regions.length), 0); return p;
});
await test('mapas sin conexión: el mismo gestor desde el menú completo; la descarga se ve de verdad y, si se corta, se dice y sigue donde iba', async () => {
  const p = await open({ world: { mundo: true }, regions: { installed: [], step: 0.03 } });
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.click('.cats >> text=/Más|Todas/'); await p.click('.hero-sights.maps'); await p.waitForSelector('.page h1:text-is("Mapas sin conexión")'); await quieta(p);
  await p.fill('[aria-label="Buscar qué descargar"]', 'castilla y l'); await p.click('.page-body .row:has-text("Castilla y León")'); await p.click('.zone-detail >> text=/Descargar Castilla y León \\(/');
  // Lo que dice la tarjeta es lo que va bajado: el número, los megas y la línea a la vez
  await p.waitForFunction(() => +(document.querySelector('.dl-card [role=progressbar]')?.getAttribute('aria-valuenow') ?? 0) >= 10);
  const lee = () => p.evaluate(() => { const c = document.querySelector('.dl-card'), t = c.querySelector('.dl-nums').innerText, n = /(\d+)\sMB\s+de\s+(\d+)\sMB/.exec(t); return { pct: parseInt(c.querySelector('.dl-pct').innerText), now: +c.querySelector('[role=progressbar]').getAttribute('aria-valuenow'), linea: 100 - parseFloat(c.querySelector('.dl-road .done').style.strokeDashoffset), mb: +n[1], de: +n[2], t }; });
  const a = await lee(); assert.equal(a.de, 150); assert.ok(Math.abs(a.pct - (a.mb / a.de) * 100) < 2 && Math.abs(a.pct - a.now) < 2 && Math.abs(a.pct - a.linea) < 2, JSON.stringify(a)); assert.match(a.t, /MB\/s/); assert.match(a.t, /Queda/);
  // Está por partes, y en la pantalla de inicio y en el menú se sabe cómo va
  await p.click('.dl-more'); assert.equal(await p.locator('.dl-parts li').count(), 3); await atras(p); assert.match(await p.innerText('.hero-sights.maps'), /Castilla y León: \d+/); await atras(p); await p.waitForSelector('.dl-strip >> text=Castilla y León'); assert.match(await p.innerText('.dl-strip'), /\d+\s%/);
  // Se corta: qué ha pasado, sin perder lo que había, y se reanuda
  await p.click('.dl-strip'); await p.waitForSelector('.dl-card'); await p.evaluate(() => (window.__corta = 'Se ha cortado la descarga. Pulsa Reanudar cuando haya buena conexión: sigue donde se quedó')); await p.waitForSelector('.dl-card >> text=Se ha cortado la descarga');
  // Lo demás sigue bajando; cuando acaba, queda parada por esa parte
  await p.waitForSelector('.dl-card.error', { timeout: 15000 }); const b = await lee(); assert.ok(b.pct >= a.pct && b.pct < 99, `${b.pct} después de ${a.pct}`); assert.doesNotMatch(b.t, /MB\/s/, 'dice una velocidad estando parada'); assert.match(await p.innerText('.dl-more'), /2 de 3 partes listas/);
  await p.click('.dl-acts >> text=Reanudar'); await p.waitForSelector('.dl-card.downloading'); assert.ok((await lee()).pct >= b.pct, 'ha vuelto a empezar'); assert.equal(await p.locator('.dl-card .dl-error').count(), 0);
  await p.click('.dl-acts >> text=Cancelar'); await p.waitForSelector('.dl-card', { state: 'detached' }); assert.deepEqual(await p.evaluate(() => window.__regions.map((r) => r.id).sort()), ['es-red', 'es-zamora'], 'lo que ya estaba entero se queda'); return p;
});
await test('mapas del mundo: territorios dentro de los de otro país o sin generar, y un pueblo que no está en la lista, preguntando', async () => {
  const p = await open({ world: { mundo: true }, regions: { installed: [] } }), campo = '[aria-label="Buscar qué descargar"]';
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click(); await p.waitForSelector('.cont');
  await p.fill(campo, 'bonaire'); await p.waitForSelector('.row.off:has-text("Caribe neerlandés"):has-text("Sin generar")'); await p.fill(campo, 'antarctica'); await p.waitForSelector('.row.off:has-text("Antártida")');
  // Las regiones y las ciudades, en otros idiomas
  await p.fill(campo, 'castile and leon'); await p.waitForSelector('.page-body .row:has-text("Castilla y León")'); await p.fill(campo, 'seville'); await p.waitForSelector('.page-body .row:has(.row-title:text-is("Sevilla")):not(.off)'); return p;
});
await test('mapas del mundo: un catálogo de otra versión se explica, y lo descargado para otra versión se puede borrar', async () => {
  const p = await open({ world: { mundo: { 'mapas.json': { v: 3, paises: [] } } }, regions: { installed: [{ ...region, format: 9, id: 'futura', name: 'Zona futura' }] } });
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click();
  await p.waitForSelector('text=/necesitan una versión más nueva de Atajo/'); await p.waitForSelector('.row:has-text("Zona futura") >> text=Hecho para otra versión de Atajo'); await p.click('[aria-label="Borrar Zona futura"]'); await p.waitForSelector('.row:has-text("Zona futura")', { state: 'detached' }); return p;
});
await test('mapas del mundo: lo que no está publicado se dice, y sin conexión se ve la última lista', async () => {
  let off = false; const p = await open({ world: { mundo: true, offline: () => off }, regions: { installed: [] } });
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click();
  await p.waitForSelector('.cont .row:has-text("Europa")'); // Con cualquiera de sus nombres; lo que no está generado se distingue de lo que se puede descargar, y se explica
  for (const n of ['japón', 'nippon', 'Japan', '日本']) { await p.fill('input[aria-label="Buscar qué descargar"]', n); if (n !== 'nippon') await p.waitForSelector('.row.off:has-text("Japón"):has-text("Sin generar")'); }
  await p.click('.row.off:has-text("Japón")'); await p.waitForSelector('.zone-detail >> text=/todavía no se ha preparado/'); await p.click('.zone-detail [aria-label=Cerrar]');
  await p.fill('input[aria-label="Buscar qué descargar"]', 'tokio'); await p.waitForSelector('.row.off:has-text("Tokio"):has-text("Sin generar")');
  await p.fill('input[aria-label="Buscar qué descargar"]', 'spain'); await p.waitForSelector('.page-body .row:not(.off):has-text("España")');
  // El país que empieza por lo escrito, antes que los municipios que se llaman parecido (Portugalete)
  await p.fill('input[aria-label="Buscar qué descargar"]', 'portu'); await p.waitForSelector('.page-body .row:has-text("Municipio")'); assert.equal((await p.locator('.page-body .row').first().innerText()).split('\n')[0], 'Portugal');
  // Un país en la lista cuya ficha no se puede leer: se dice, no se queda cargando
  await p.fill('input[aria-label="Buscar qué descargar"]', 'marrue'); await p.click('.page-body .row:has-text("Marruecos")'); await p.waitForSelector('text=No se ha podido leer la lista de zonas');
  off = true; await net(p, false); await p.reload(); await p.waitForSelector('.find-box'); await net(p, false);
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click();
  await p.waitForSelector('text=/lista guardada, sin conexión/'); return p;
});
await test('lo descargado se pone al día solo, con wifi: los lugares; los mapas se avisan, y con datos móviles o a mano no se baja nada', async () => {
  const es = JSON.parse(lugares['lugares.json']).paises.ES, files = { 'lugares.atl': { size: es.size, sha256: es.sha256 } }, box = [-9.5, 36, 3.4, 43.8];
  const places = { format: 1, id: 'lugares-es', name: 'Lugares de España', kind: 'lugares', version: '2026-10-01', bbox: box, modes: [], cc: 'ES', files, disk: es.size }, zone = { format: 1, id: 'es-leon', name: 'León', kind: 'zona', version: '2026-10-01', bbox: [-7.1, 42, -4.7, 43.3], modes: ['car'], cc: 'ES', files: { 'routing.bin.gz': { size: 9, sha256: 'b'.repeat(64) } }, disk: 9 };
  const go = async (ajustes, tipo = 'wifi') => {
    const p = await open({ world: { datos: lugares, mundo: true }, regions: { installed: [places, zone], step: 0.5 }, store: { ajustes } }); await p.evaluate((type) => window.__atajo('net', { online: true, validated: true, type, metered: type !== 'wifi' }), tipo);
    await p.evaluate(() => window.__al_dia()); await p.waitForTimeout(900); return { p, bajado: await p.evaluate(() => window.__log.calls.filter((c) => c.startsWith('download:'))), hay: await p.evaluate(() => window.__regions.map((r) => [r.id, r.version])) };
  };
  const datos = await go({}, 'cell'); assert.deepEqual(datos.bajado, []); await datos.p.context().close();
  const mano = await go({ keepFresh: 'no' }); assert.deepEqual(mano.bajado, []); await ajustes(mano.p, 'Mapas y descargas'); await mano.p.waitForSelector('text=Hay datos más nuevos de 2 descargas'); await mano.p.context().close();
  const todo = await go({ keepFresh: 'todo' }); assert.deepEqual(todo.bajado.sort(), ['download:es-leon', 'download:lugares-es']); await todo.p.context().close();
  const { p, bajado, hay } = await go({}); assert.deepEqual(bajado, ['download:lugares-es']); assert.deepEqual(hay.find(([id]) => id === 'lugares-es')[1], es.v); assert.deepEqual(hay.find(([id]) => id === 'es-leon')[1], '2026-10-01');
  // Ya se ha mirado: no se vuelve a preguntar hasta dentro de doce horas
  await p.evaluate(() => { window.__log.calls.length = 0; }); await p.evaluate(() => window.__al_dia()); await p.waitForTimeout(300); assert.deepEqual(await p.evaluate(() => window.__log.calls.filter((c) => c.startsWith('download:'))), []);
  await ajustes(p, 'Mapas y descargas'); await p.waitForSelector('text=Hay datos más nuevos de 1 descarga'); return p;
});
// La frontera de Zamora y Braganza, con las teselas publicadas de verdad: cada país solo trae lo suyo
const frontera = { at: [-6.615, 41.94], es: fs.readFileSync('test/fixtures/frontera-zamora.pmtiles'), pt: fs.readFileSync('test/fixtures/frontera-braganza.pmtiles'), red: zlib.gunzipSync(fs.readFileSync('test/fixtures/frontera-pt.mvt.gz')) };
const pueblos = (p) => p.evaluate(async () => { const m = window.__mapa.map; for (let i = 0; i < 100 && (m.isMoving() || !m.areTilesLoaded()); i++) await new Promise((ok) => setTimeout(ok, 50)); return [...new Set(m.querySourceFeatures('osm', { sourceLayer: 'place' }).map((f) => f.properties.name))]; });
await test('en la frontera, con un solo país descargado: se ve lo que hay y, con conexión, se completa el otro lado', async () => {
  const zona = { format: 1, id: 'es-zamora', name: 'Zamora', kind: 'zona', version: '2026-12-22', bbox: [-7.1, 41, -5.2, 42.3], modes: ['car'], cc: 'ES', files: { 'map.pmtiles': { size: frontera.es.length, sha256: 'b'.repeat(64) } }, disk: frontera.es.length };
  let pedidas = 0, soltar; const espera = new Promise((ok) => { soltar = ok; }), cors = { 'access-control-allow-origin': '*' };
  // La red tarda: mientras, está lo descargado
  const servir = [/regiones\/es-zamora\/map\.pmtiles|planet\/test\/12\/1972\/1521\.pbf/, async (r) => { const m = /trozo=(\d+)-(\d+)/.exec(r.request().url()); if (m) return r.fulfill({ body: frontera.es.subarray(+m[1], +m[2] + 1) }); pedidas++; await espera; return r.fulfill({ body: frontera.red, headers: cors }).catch(() => {}); }];
  const p = await open({ at: frontera.at, regions: { installed: [zona] }, route: servir }), lado = (n) => p.waitForFunction((n) => window.__mapa.map.querySourceFeatures('osm', { sourceLayer: 'place' }).some((f) => f.properties.name === n), n, { timeout: 10000 });
  await p.evaluate((at) => window.__mapa.map.jumpTo({ center: at, zoom: 12.3 }), frontera.at); await lado('Calabor');
  assert.ok(!(await pueblos(p)).includes('Montesinho'), 'la red aún no ha contestado'); assert.equal(pedidas, 1);
  soltar(); await lado('Montesinho'); await p.waitForTimeout(1200); assert.equal(pedidas, 1, `pedida ${pedidas} veces`); return p;
});
await test('al volver la conexión aparece el mapa que faltaba, sin tener que moverlo', async () => {
  let red = false; const cors = { 'access-control-allow-origin': '*' };
  const p = await open({ at: frontera.at, route: [/planet\/test\/12\/1972\/1521\.pbf/, (r) => (red ? r.fulfill({ body: frontera.red, headers: cors }) : r.abort('internetdisconnected'))] }), hay = () => p.evaluate(() => window.__mapa.map.querySourceFeatures('osm', { sourceLayer: 'place' }).length);
  await net(p, false); await p.evaluate((at) => window.__mapa.map.jumpTo({ center: at, zoom: 12.3 }), frontera.at); await p.waitForTimeout(1200); assert.equal(await hay(), 0);
  red = true; await net(p, true); await p.waitForFunction(() => window.__mapa.map.querySourceFeatures('osm', { sourceLayer: 'place' }).length > 5, undefined, { timeout: 6000 }); return p;
});
await test('el mapa guardado hace un mes se ve al momento, aunque la red no conteste, y se cambia por el nuevo', async () => {
  let soltar; const espera = new Promise((ok) => { soltar = ok; }), es = [...zlib.gunzipSync(fs.readFileSync('test/fixtures/frontera-es.mvt.gz'))];
  const p = await open({ at: frontera.at, route: [/planet\/test\/12\/1972\/1521\.pbf/, async (r) => { await espera; return r.fulfill({ body: frontera.red, headers: { 'access-control-allow-origin': '*' } }).catch(() => {}); }] });
  await p.evaluate((b) => new Promise((ok) => { const q = indexedDB.open('atajo', 1); q.onsuccess = () => { const tr = q.result.transaction('tiles', 'readwrite'); tr.objectStore('tiles').put({ k: '12/1972/1521', b: new Uint8Array(b).buffer, t: Date.now() - 30 * 864e5, p: 0 }); tr.oncomplete = ok; }; }), es);
  const hay = (n) => p.waitForFunction((n) => window.__mapa.map.querySourceFeatures('osm', { sourceLayer: 'place' }).some((f) => f.properties.name === n), n, { timeout: 5000 });
  await p.evaluate((at) => window.__mapa.map.jumpTo({ center: at, zoom: 12.3 }), frontera.at); await hay('Calabor'); soltar(); await hay('Montesinho'); return p;
});
/** La ruta de prueba de Madrid, llevada a otros dos puntos: solo cambian las coordenadas. */
const enc6 = (c) => { let o = '', x = 0, y = 0; const w = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; for (const [a, b] of c) { const A = Math.round(a * 1e6), B = Math.round(b * 1e6); w(B - y); w(A - x); x = A; y = B; } return o; };
const llevada = (q, a, b) => {
  const A = [-3.7038, 40.4168], B = [-3.62, 40.4522], put = ([x, y]) => [a[0] + ((x - A[0]) * (b[0] - a[0])) / (B[0] - A[0]), a[1] + ((y - A[1]) * (b[1] - a[1])) / (B[1] - A[1])];
  const walk = (v, k) => (k === 'geometry' && typeof v === 'string' ? enc6(dec6(v).map(put)) : k === 'location' && Array.isArray(v) ? put(v) : Array.isArray(v) ? v.map((x) => walk(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([n, x]) => [n, walk(x, n)])) : v);
  return walk(route(g, { ...q, locations: [{ lon: A[0], lat: A[1] }, { lon: B[0], lat: B[1] }] }));
};
await test('otro huso: la llegada se dice en los dos relojes y el horario se lee con el de allí', async () => {
  const badajoz = [-6.9706, 38.8794], elvas = [-7.163, 38.881], t = new Date('2026-12-29T18:30:00+01:00');
  const museo = { id: 'osm:w77', name: 'Museo de la Fotografía de Elvas', at: elvas, kind: 'cultura', importance: 0.6, sources: ['datos'], hours: 'Tu-Su 10:00-18:00' };
  const p = await open({ at: badajoz, clock: t, store: { ajustes: { theme: 'light' }, 'explore-marcas': [{ s: museo, k: 'pendiente', t: 1 }] }, route: ['https://valhalla1.openstreetmap.de/route**', (r) => r.fulfill({ json: llevada(JSON.parse(new URL(r.request().url()).searchParams.get('json')), badajoz, elvas), headers: { 'access-control-allow-origin': '*' } })] });
  await plan(p, elvas); const card = await p.locator('.route-card').first().innerText(), m = /Llegas a las (\d+):(\d\d), las (\d+):(\d\d) allí/.exec(card); assert.ok(m, card);
  assert.deepEqual([+m[1] - +m[3], m[2]], [1, m[4]], 'Portugal va una hora por detrás'); if (process.env.FOTOS) await p.screenshot({ path: process.env.FOTOS + '/huso-ruta.png' });
  await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await p.evaluate(() => window.__atajo('back')); return p;
});
await test('descargar lo que se ve en una frontera guarda los dos lados', async () => {
  const sha = 'a'.repeat(64), z = (id, n, b, f) => ({ id, n, b, v: '2026-12-22', f, files: { 'map.pmtiles': [0, frontera[id.slice(0, 2)].length, sha] }, c: {} }), base = 'https://github.com/TsCesar/Atajo/releases/download/mapas-europa/', pais = (cc, n, b, zonas) => ({ v: 2, cc, n, k: 'Europa', datos: '2026-12-22', t: 1, b, base, zonas });
  const es = [-9.5, 36, 3.4, 43.8], pt = [-9.6, 36.9, -6.1, 42.2], j = (o) => Buffer.from(JSON.stringify(o));
  const datos = { 'mapas.json': j({ v: 2, generado: '', redes: [], paises: [{ cc: 'ES', n: 'España', k: 'Europa', v: '2026-12-22', t: 1, z: 1, b: es, f: 'zonas-es.json' }, { cc: 'PT', n: 'Portugal', k: 'Europa', v: '2026-12-22', t: 1, z: 1, b: pt, f: 'zonas-pt.json' }] }), 'zonas-es.json': j(pais('ES', 'España', es, [z('es-zamora', 'Zamora', [-7.1, 41, -5.2, 42.3], 'es-zamora.atz')])), 'zonas-pt.json': j(pais('PT', 'Portugal', pt, [z('pt-braganza', 'Braganza', [-7.4, 40.9, -6.1, 42], 'pt-braganza.atz')])), 'es-zamora.atz': frontera.es, 'pt-braganza.atz': frontera.pt };
  const p = await open({ at: frontera.at, world: { datos }, regions: { installed: [] } });
  await p.evaluate((at) => window.__mapa.map.jumpTo({ center: at, zoom: 12.3 }), frontera.at); await p.waitForTimeout(300);
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click(); await p.click('text=Lo que se ve en el mapa');
  const rutas = p.locator('.zone-detail .toggle', { hasText: 'Con rutas y búsqueda' }); if (await rutas.count()) await rutas.click();
  await p.locator('.zone-detail .btn', { hasText: /^Descargar \(/ }).click(); await p.waitForSelector('.dl-card >> text=Lista para usar', { timeout: 30000 });
  // Sin conexión y con el mapa vuelto a leer, están los pueblos de los dos lados
  await net(p, false); await p.click('.page [aria-label=Volver]'); await p.waitForTimeout(400); await p.evaluate(() => window.__mapa.map.refreshTiles('osm')); await p.waitForTimeout(600);
  const l = await pueblos(p); assert.ok(l.includes('Calabor') && l.includes('Montesinho'), `faltan pueblos: ${l}`); return p;
});
await test('mapa por partes: respeta 4 peticiones a la vez y descarga la parte elegida', async () => {
  const p = await open({ regions: { installed: [] } });
  let live = 0, peak = 0, n = 0;
  await p.context().route('https://tiles.openfreemap.org/planet/test/**', async (r) => { live++; peak = Math.max(peak, live); n++; await new Promise((ok) => setTimeout(ok, 15)); live--; await r.fallback(); });
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click();
  await p.waitForSelector('text=Lo que se ve en el mapa'); await p.click('text=Lo que se ve en el mapa');
  await p.waitForSelector('text=Este sitio no está todavía en los mapas publicados'); await p.click('.zone-detail .btn:has-text("Descargar")');
  await p.waitForSelector('.dl-card >> text=Lista para usar', { timeout: 30000 });
  assert.ok(n > 10, `${n} teselas pedidas`);
  assert.ok(peak <= 4, `${peak} peticiones a la vez`);
  return p;
});
await test('descargar una zona del mapa y borrarla', async () => {
  const p = await open({ regions: { installed: [] } });
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click();
  await p.waitForSelector('text=Todavía no has descargado nada.');
  await p.click('text=Lo que se ve en el mapa'); await p.click('.zone-detail .btn:has-text("Descargar")');
  await p.waitForSelector('.dl-card >> text=Lista para usar', { timeout: 30000 });
  const del = p.locator('[aria-label^="Borrar "]').first(); await del.waitFor({ timeout: 10000 });
  const name = (await del.getAttribute('aria-label')).replace(/^Borrar /, '');
  await del.click(); await p.waitForSelector(`text=${name}`, { state: 'detached', timeout: 10000 }).catch(() => {});
  assert.equal(await p.locator(`[aria-label="Borrar ${name}"]`).count(), 0, 'sigue en la lista');
  const tiles = await p.evaluate(() => new Promise((ok) => { const q = indexedDB.open('atajo', 1); q.onsuccess = () => { const g = q.result.transaction('tiles').objectStore('tiles').count(); g.onsuccess = () => ok(g.result); }; }));
  assert.ok(tiles < 50, `quedan ${tiles} teselas de la zona borrada`); return p;
});
await test('pedir por voz en ruta: busca en la ruta y terminar la ruta pide un sí', async () => {
  const p = await open();
  await plan(p, [-3.6907, 40.4235]);
  await p.click('text=Simular'); await p.waitForSelector('.sign'); await p.waitForTimeout(1500);
  const said = async () => (await log(p)).said.join(' / ');
  // La barra de abajo se mueve con la simulación: se pulsa desde la página
  const ask = async (t) => { await p.evaluate(() => document.querySelector('.bar-eta').click()); await p.click('text=Pedir por voz'); await p.evaluate((t) => window.__atajo('dictated', t), t); await p.waitForTimeout(700); };
  await ask('busca una farmacia');
  assert.match(await said(), /Buscando farmacias en tu ruta/);
  await p.waitForSelector('text=Farmacias en tu ruta'); await p.click('.modal [aria-label=Cerrar]'); await p.waitForTimeout(400);
  // Un «no» (o cualquier otra respuesta) deja la ruta como estaba
  await ask('cancela la ruta');
  assert.match(await said(), /¿Terminar la ruta\? Di sí para confirmar/);
  await p.evaluate(() => window.__atajo('dictated', 'no, sigue')); await p.waitForTimeout(500);
  assert.ok(await p.locator('.sign').count(), 'ha terminado la ruta sin un sí');
  assert.match(await said(), /Sigo con la ruta/);
  // Con un sí, termina
  await ask('termina la navegación');
  await p.evaluate(() => window.__atajo('dictated', 'sí')); await p.waitForSelector('.find-box');
  assert.match(await said(), /Ruta terminada\./);
  return p;
});
// --- Lugares publicados, correcciones y camión ---------------------------------------------------------------------
/** El buscador de la portada, y no el que se está yendo: lo que se cierra sigue dos décimas en la página mientras se despide. */
const PORTADA = '.find-box:not(.leaving *)';
const buscar = async (p, q) => { await p.click(PORTADA); await p.fill('input[type=search]', q); };
const titulos = (p) => p.locator('.sheet .row .row-title').allInnerTexts();
await test('lugares publicados: todo el municipio, sin cerrados, lo dudoso aparte y «Buscar aquí»', async () => {
  const p = await open({ world: { datos: lugares } }); calls.length = 0;
  await buscar(p, 'farmacias'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Farmacia del Oso")', { timeout: 15000 });
  let l = await titulos(p);
  assert.ok(!l.some((x) => /cerró/.test(x)), 'enseña una farmacia que ha cerrado'); assert.ok(!l.some((x) => /sin confirmar$/.test(x) && x.startsWith('Farmacia')), 'mezcla lo que nadie confirma');
  // Todo el municipio: la de Chamartín, a 5 km, sí; la de Getafe, que es otro municipio, detrás y aparte
  await p.click('.scopes >> text=Todo el municipio'); await p.waitForFunction(() => /en Madrid/.test(document.querySelector('.place-kind')?.textContent ?? ''), null, { timeout: 15000 });
  await p.waitForSelector('.sheet h2:text-is("En municipios cercanos")');
  l = await titulos(p); assert.ok(l.indexOf('Farmacia de Chamartín') >= 0 && l.indexOf('Farmacia de Getafe') > l.indexOf('Farmacia de Chamartín'), l.join(' | '));
  await p.click('.who >> text=Madrid'); await p.waitForTimeout(200); l = await titulos(p); assert.ok(l.includes('Farmacia de Chamartín') && !l.includes('Farmacia de Getafe'), 'solo el municipio: ' + l.join(' | '));
  await p.click('.who >> text=Otros municipios'); await p.waitForTimeout(200); l = await titulos(p); assert.ok(l.includes('Farmacia de Getafe') && !l.includes('Farmacia de Chamartín'), 'solo los demás: ' + l.join(' | ')); await p.click('.who >> text=Todos');
  // Lo que solo dice una fuente, a la vista si se pide
  await p.click('text=Ver uno sin confirmar'); await p.waitForSelector('.sheet .row:has-text("Farmacia sin confirmar")');
  assert.match(await p.locator('.sheet .row', { hasText: 'Farmacia sin confirmar' }).innerText(), /Sin confirmar/);
  // Otra zona del mapa y «Buscar aquí», que solo sale cuando se ha movido
  await p.click('.sheet .row:has-text("Farmacia de Chamartín")'); await p.waitForSelector('.place h1:text-is("Farmacia de Chamartín")'); await p.waitForTimeout(1500);
  await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(400); assert.equal(await p.locator('.here-btn').count(), 0, 'ofrece buscar aquí sin haber movido el mapa');
  assert.equal(await p.locator('.row.sel .row-title').innerText(), 'Farmacia de Chamartín', 'al volver no se ve cuál se había elegido');
  await p.mouse.move(200, 260); await p.mouse.down(); await p.mouse.move(120, 200, { steps: 6 }); await p.waitForTimeout(350) /* sin impulso: con él, la farmacia podía quedar fuera */; await p.mouse.up(); await p.click('.here-btn', { timeout: 5000 });
  await p.waitForFunction(() => /zona visible/.test(document.querySelector('.place-kind')?.textContent ?? '') && !document.querySelector('.sheet .busy') && document.querySelector('.sheet .row .row-title'), null, { timeout: 15000 });
  l = await titulos(p); assert.ok(l.includes('Farmacia de Chamartín') && !l.includes('Farmacia de Getafe'), 'zona visible: ' + l.join(' | '));
  assert.ok(!calls.some((c) => /interpreter/.test(c)), 'ha preguntado a un servidor ajeno teniendo los datos publicados');
  return p;
});
/** Lo que el mapa tiene dibujado de los resultados: los sitios, y los grupos que se ven. */
const enMapa = (p) => p.evaluate(async () => { const m = window.__mapa.map, d = await m.getSource('places').getData?.(); return { puntos: (d?.features ?? m.getSource('places')._data?.features ?? []).map((f) => f.properties.id), elegido: ((await m.getSource('place-sel').getData?.()) ?? m.getSource('place-sel')._data)?.features?.[0]?.properties.id, grupos: m.queryRenderedFeatures({ layers: ['places-group'] }).length, zoom: m.getZoom() }; });
/** Dónde está un punto del mapa en la pantalla, con el mapa ya quieto: a mitad de un encuadre, el dedo iría a otro sitio. */
const pantalla = (p, at) => p.evaluate(async (c) => { const m = window.__mapa.map; for (let i = 0; i < 80 && m.isMoving(); i++) await new Promise((ok) => setTimeout(ok, 50)); const q = m.project(c), r = m.getCanvas().getBoundingClientRect(); return { x: q.x + r.left, y: q.y + r.top }; }, at);
await test('«veterinarios» e Intro, sin elegir nada: mapa y lista a la vez, de cerca a lejos y con los de al lado distinguidos', async () => {
  const p = await open({ world: { datos: lugares } }); calls.length = 0;
  await buscar(p, 'veterinarios'); await p.keyboard.press('Enter');
  await p.waitForSelector('.sheet .row:has-text("Clínica Veterinaria Sol")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 });
  const l = await titulos(p);
  assert.deepEqual(l.slice(0, 4), ['Clínica Veterinaria Sol', 'Centro Veterinario Lavapiés', 'Hospital Veterinario Retiro', 'Veterinaria Getafe Sur'], l.join(' | '));
  assert.ok(!l.includes('Bar El Veterinario'), 'un bar no es un veterinario');
  assert.match(await p.locator('.sheet .row', { hasText: 'Getafe Sur' }).locator('.town').innerText(), /Getafe/); assert.equal(await p.locator('.sheet .row', { hasText: 'Veterinaria Sol' }).locator('.town').count(), 0);
  assert.match(await p.innerText('.who'), /Todos 4[\s\S]*Madrid 3[\s\S]*Otros municipios 1/);
  // Los mismos, en el mapa
  let m = await enMapa(p); assert.equal(m.puntos.length, 4, JSON.stringify(m)); assert.ok(m.zoom > 11 && m.zoom < 16.6, `zoom ${m.zoom}`);
  // Los tres del municipio, a la vista por encima de la lista
  for (const q of [[-3.7051, 40.4159], [-3.7012, 40.4089], [-3.684, 40.411]]) { const s = await pantalla(p, q), top = (await p.locator('.sheet').boundingBox()).y; assert.ok(s.x > 0 && s.x < 393 && s.y > 30 && s.y < top, `fuera de la vista: ${JSON.stringify(s)}, la lista empieza en ${top}`); }
  // Un marcador: su ficha, con cómo llegar y añadirlo a un viaje; al volver, su fila marcada
  const at = await pantalla(p, [-3.7012, 40.4089]); await p.mouse.click(at.x, at.y - 14); await p.waitForSelector('.place h1:text-is("Centro Veterinario Lavapiés")');
  await p.waitForSelector('.acts >> text=Cómo llegar'); await p.waitForSelector('.acts [aria-label="Añadir como parada"]'); m = await enMapa(p); assert.equal(m.elegido, 'lp:g22');
  await p.evaluate(() => window.__atajo('back')); await p.waitForSelector('.row.sel:has-text("Lavapiés")');
  // De la lista al mapa
  await p.click('.sheet .row:has-text("Hospital Veterinario Retiro")'); await p.waitForSelector('.place h1:text-is("Hospital Veterinario Retiro")'); assert.equal((await enMapa(p)).elegido, 'lp:g21');
  assert.ok(!calls.some((c) => /interpreter|photon|nominatim/.test(c)), 'para un tipo de sitio no hace falta preguntar a nadie: ' + calls.join(' '));
  // Como parada: pide el destino y quedan los dos
  await p.click('.acts [aria-label="Añadir como parada"]'); await p.waitForSelector('input[placeholder="¿Y el destino final?"]'); await p.fill('input[type=search]', 'Farmacia de Getafe'); await p.click('.search .row:has-text("Farmacia de Getafe")');
  await p.waitForFunction(() => document.querySelectorAll('.stop').length >= 3); const st = await p.locator('.stop').allInnerTexts(); assert.ok(st.some((x) => /Hospital Veterinario Retiro/.test(x)) && /Farmacia de Getafe/.test(st.at(-1)), st.join(' | '));
  return p;
});
await test('categorías del buscador: el botón Buscar, el menú y la voz dan lo mismo', async () => {
  const lista = async (go) => { const p = await open({ world: { datos: lugares } }); await go(p); await p.waitForSelector('.sheet .row:has-text("Clínica Veterinaria Sol")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 }); const l = await titulos(p); await p.close(); return l; };
  const a = await lista(async (p) => { await buscar(p, 'Veterinarios cerca de mí'); await p.click('.search-bar [aria-label=Buscar]'); });
  const b = await lista(async (p) => { await p.click('.sheet .grab'); await p.waitForTimeout(300); await p.click('.cats >> text=Más'); await p.fill('[aria-label="Busca un tipo de sitio"]', 'veteri'); await p.click('.cat-grid >> text=Veterinarios'); });
  const c = await lista(async (p) => { await p.click('.find-box'); await p.waitForTimeout(200); await p.evaluate(() => window.__atajo('dictated', 'busca un veterinario')); });
  assert.deepEqual(b, a, 'menú'); assert.deepEqual(c, a, 'voz'); return null;
});
await test('categorías con matices: abiertas ahora, cocina y ciudad, baratas y otro país', async () => {
  const p = await open({ world: { datos: lugares } }), otra = async (q, fila) => { while (!(await p.locator(PORTADA).count())) { await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(150); } await buscar(p, q); await p.keyboard.press('Enter'); await p.waitForSelector(fila[0] === '.' ? fila : `.sheet .row:has-text("${fila}")`, { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 }); return titulos(p); };
  let l = await otra('Farmacias abiertas ahora', 'Farmacia del Oso');
  assert.ok(!l.includes('Farmacia de Vallecas'), 'da por abierta una de la que no se sabe'); assert.ok(await p.locator('text=/no se conoce el horario/').count(), 'no dice que hay otras sin horario');
  await p.click('text=/no se conoce el horario/'); await p.waitForTimeout(300); assert.ok((await titulos(p)).includes('Farmacia de Vallecas'));
  l = await otra('Restaurantes italianos en Córdoba', 'Casa Luigi'); assert.deepEqual([l.includes('Trattoria Romana'), l.includes('Taberna El Califa')], [true, false], l.join(' | '));
  // Desde Madrid, todas quedan a 300 km: lo que ayuda es a cuánto están del centro de Córdoba, que es como van ordenadas
  assert.match(await p.locator('.sheet .row', { hasText: 'Casa Luigi' }).innerText(), /\b\d+(,\d)? k?m\s+del centro/); assert.ok(await p.locator('text=/en línea recta desde el centro de Córdoba/').count());
  assert.match(await p.innerText('.sheet .place'), /Restaurantes italianos[\s\S]*en Córdoba/); assert.ok(await p.locator('text=Solo salen los que consta que lo son').count());
  l = await otra('Cargadores eléctricos en Francia', 'Borne Hendaye Gare'); assert.match(await p.innerText('.place-kind'), /2 sitios en Francia/);
  l = await otra('Gasolineras baratas', '.sheet .row .price'); const eur = (await p.locator('.sheet .row .price').allInnerTexts()).map((x) => parseFloat(x.replace(',', '.'))); assert.ok(eur.length > 1 && eur.every((x, i) => !i || x >= eur[i - 1]), 'no van de más barata a más cara: ' + eur.join(' '));
  l = await otra('restaurantes baratos en Córdoba', 'Casa Luigi'); assert.ok(await p.locator('text=No hay precios fiables').count(), 'no dice que no sabe los precios');
  return p;
});
await test('«chinos»: los dos sentidos, cada uno con lo que hay al lado; al pulsar Buscar, uno en el mapa y el otro a un toque', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'chinos');
  await p.waitForSelector('.s-kind:has-text("Restaurantes chinos") .row:has-text("La Gran Muralla de la Prueba")', { timeout: 15000 }); await p.waitForSelector('.s-kind:has-text("Bazares") .row:has-text("Bazar del Encargo")');
  await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("La Gran Muralla de la Prueba")', { timeout: 15000 }); assert.ok(!(await titulos(p)).includes('Bazar del Encargo'));
  await p.click('.senses >> text=Bazares'); await p.waitForSelector('.sheet .row:has-text("Bazar del Encargo")', { timeout: 15000 }); assert.ok(!(await titulos(p)).includes('La Gran Muralla de la Prueba')); assert.ok(await p.locator('.senses >> text=Restaurantes chinos').count(), 'no deja volver'); return p;
});
await test('erratas, cosas de la calle, una aldea y un nombre que no consta: se llega a lo que se quería', async () => {
  const p = await open({ world: { datos: lugares } }), otra = async (q, fila) => { while (!(await p.locator(PORTADA).count())) { await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(150); } await buscar(p, q); await p.keyboard.press('Enter'); await p.waitForSelector(`.sheet .row:has-text("${fila}")`, { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 }); return titulos(p); };
  let l = await otra('farmcia', 'Farmacia del Oso'); assert.match(await p.innerText('.sheet h1'), /Farmacias/);
  // «Shushi» es también una ciudad de Azerbaiyán: manda lo de aquí al lado, y se dice qué se ha entendido
  await p.evaluate(() => window.__atajo('back')); await buscar(p, 'shushi'); await p.waitForSelector('.s-kind .ask:has-text("Por si querías decir «sushi»")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.s-status'), null, { timeout: 15000 });
  assert.match(await p.innerText('.search .page-body'), /Por si querías decir «sushi»\s+Umi de la Prueba[\s\S]*Más lejos:\s+Azerbaiyán\s+Şuşa/); await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(200);
  l = await otra('shushi', 'Umi de la Prueba'); assert.match(await p.innerText('.sheet h1'), /sushi/i); assert.ok(await p.locator('.sheet >> text=Por si querías decir «sushi»').count(), 'no dice qué ha entendido');
  l = await otra('llevar al perro al veterinario', 'Clínica Veterinaria Sol'); assert.match(await p.innerText('.sheet h1'), /Veterinarios/);
  // La aldea sale de los paquetes: no está en el nomenclátor de la app
  l = await otra('bar de Molinillo de Arriba', 'La Cantina de la Plaza'); assert.equal(l[0], 'La Cantina de la Plaza', l.join(' | ')); assert.match(await p.innerText('.place-kind'), /Molinillo de Arriba/);
  // No hay ningún «Karting GP»: los de por allí, y se dice
  l = await otra('Karting GP Madrid', 'Circuito del Sur'); assert.ok(await p.locator('text=No consta ningún sitio que se llame «Karting GP Madrid»').count(), 'no dice que el nombre no consta');
  l = await otra('veterinario de urgencias', 'Clínica Veterinaria Sol'); assert.deepEqual(l.includes('Centro Veterinario Lavapiés'), false, 'da por urgencias uno que no lo dice'); assert.ok(await p.locator('text=/Llama antes de ir/').count());
  return p;
});
await test('el callejero oficial sabe de sitios que no están en ningún paquete: por su nombre, el primero; por tipo y pueblo, en la lista; y no se le pregunta de más', async () => {
  const asked = [], GP = { id: 'BTN_1', type: 'toponimo', tip_via: 'Circuito', address: 'Karting GP Madrid (Getafe)', muni: 'Getafe', poblacion: null, province: 'Madrid', postalCode: '28905', lat: 40.306, lng: -3.722 };
  const p = await open({ world: { datos: lugares, carto: (u) => { asked.push(u.searchParams.get('q')); return /kart/i.test(u.searchParams.get('q')) ? [GP] : []; } } });
  await buscar(p, 'Karting GP Madrid'); await p.waitForFunction(() => document.querySelector('.search .page-body .row .row-title')?.textContent === 'Karting GP Madrid', null, { timeout: 15000 });
  assert.match(await p.locator('.search .page-body .row').first().innerText(), /Karting GP Madrid[\s\S]*Getafe/); await p.waitForFunction(() => !document.querySelector('.s-status'), null, { timeout: 15000 }); assert.equal(await p.locator('.search .ask').count(), 0, 'si se llama justo así, sobra ofrecer otra cosa');
  await p.keyboard.press('Enter'); await p.waitForSelector('.place h1:text-is("Karting GP Madrid")', { timeout: 15000 }); await p.evaluate(() => window.__atajo('back'));
  // Al escribirlo ya sale con los demás, y en el mapa, el primero: es el que está más cerca del pueblo
  asked.length = 0; await buscar(p, 'karting de Getafe'); await p.waitForSelector('.s-kind .row:has-text("Karting GP Madrid")', { timeout: 15000 }); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Karting GP Madrid")', { timeout: 15000 });
  await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 }); const l = await titulos(p); assert.deepEqual(l, ['Karting GP Madrid', 'Circuito del Sur']); assert.equal(asked.filter((q) => /kart/.test(q)).length, 3, `la lista de al escribir y la del mapa preguntan una sola vez: ${asked.join(', ')}`);
  // Donde ya hay de sobra no se le molesta
  asked.length = 0; await p.evaluate(() => { window.__atajo('back'); window.__atajo('back'); }); await buscar(p, 'farmacias'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Farmacia del Oso")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 }); assert.deepEqual(asked.filter((q) => /farmacia/.test(q)), []);
  return p;
});
await test('una errata en el nombre de un sitio de aquí al lado: sale él, y no uno de otro país que se llama justo así', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'panaderia rezien avierta'); await p.keyboard.press('Enter'); await p.waitForSelector('.search .row:has-text("Panadería Recién Abierta"), .place h1:text-is("Panadería Recién Abierta")', { timeout: 15000 }); return p;
});
await test('gasolineras de una carretera: las que quedan a pie de ella, y no las demás', async () => {
  const p = await open({ world: { datos: lugares }, route: [/\/interpreter/, (r) => (/A\[- \]\?42/.test(decodeURIComponent(r.request().postData() ?? '')) ? r.fulfill({ json: { elements: [{ type: 'way', id: 1, geometry: [{ lat: 40.40, lon: -3.72 }, { lat: 40.30, lon: -3.74 }] }] }, headers: { 'access-control-allow-origin': '*' } }) : r.fallback())] });
  await buscar(p, 'gasolineras en la A-42'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet h1:text-is("Gasolineras")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 });
  assert.match(await p.innerText('.place-kind'), /en la A-42/); return p;
});
await test('un nombre, una dirección o un sitio concreto no se toman por una categoría', async () => {
  const p = await open({ world: { datos: lugares } });
  await buscar(p, 'Farmacia de Atocha'); await p.waitForSelector('.search .row:has-text("Farmacia de Atocha")'); await p.waitForFunction(() => !document.querySelector('.s-status')); await p.keyboard.press('Enter');
  await p.waitForSelector('.place h1:text-is("Farmacia de Atocha")'); assert.ok(await p.locator('.acts >> text=Cómo llegar').count());
  await p.evaluate(() => window.__atajo('back')); await buscar(p, 'Calle de Alcalá 20'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500); assert.equal(await p.locator('.sheet .scopes').count(), 0, 'una dirección ha abierto una lista de categoría');
  return p;
});
await test('muchos sitios juntos se agrupan en el mapa y se separan al tocar el grupo', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'taquillas'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Taquilla")', { timeout: 15000 });
  await p.evaluate(() => window.__mapa.map.jumpTo({ center: [-3.7046, 40.415], zoom: 12.5 })); await p.waitForTimeout(900);
  const m = await enMapa(p); assert.equal(m.puntos.length, 60); assert.ok(m.grupos >= 1, 'sin grupos');
  const g = await p.evaluate(() => { const m = window.__mapa.map, f = m.queryRenderedFeatures({ layers: ['places-group'] })[0], q = m.project(f.geometry.coordinates), r = m.getCanvas().getBoundingClientRect(); return { x: q.x + r.left, y: q.y + r.top }; });
  await p.mouse.click(g.x, g.y); await p.waitForTimeout(1200); assert.ok((await enMapa(p)).zoom > 13.4, 'no se acerca'); return p;
});
await test('categorías sin conexión: con lo que ya se ha consultado, y dicho', async () => {
  let off = false; const p = await open({ world: { datos: lugares, offline: () => off } });
  await buscar(p, 'veterinarios'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Clínica Veterinaria Sol")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 });
  await p.evaluate(() => window.__atajo('back')); off = true; await net(p, false); await p.waitForTimeout(400);
  await buscar(p, 'veterinarios'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Clínica Veterinaria Sol")', { timeout: 15000 }); await p.waitForSelector('text=Mostrando resultados disponibles sin conexión'); return p;
});
await test('resultados por países: los de aquí primero y los de fuera, en su país', async () => {
  const p = await open({ at: [-1.79, 43.34], world: { datos: lugares } }); await buscar(p, 'Lion Crep'); await p.waitForSelector('.search .row:has-text("Lion Crep")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.s-status'), null, { timeout: 15000 });
  assert.match(await p.innerText('.page-body'), /Francia[\s\S]*Lion Crep/); return p;
});
await test('lo más conocido del mundo sale en su país, no en el del paquete común', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'Torre Eiffel'); await p.waitForSelector('.search .row:has-text("Torre Eiffel")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.s-status'), null, { timeout: 15000 });
  assert.deepEqual((await p.locator('.s-land, .s-country h3').allInnerTexts()).slice(0, 1), ['Francia']); assert.doesNotMatch(await p.innerText('.page-body'), /ZZ/); return p;
});
await test('el buscador corre en su propio hilo; si no se puede leer o se para, se busca igual', async () => {
  const p = await open({ world: { datos: lugares } });
  await p.click('.find-box'); await p.waitForFunction(() => performance.getEntriesByName(new URL('buscador.js', location.href).href).length > 0); await p.waitForTimeout(500);
  await p.fill('input[type=search]', 'Heladería Arlequino'); await p.waitForSelector('.search .row:has-text("Heladería Arlequino")');
  const w = p.workers().filter((x) => x.url().startsWith('blob:')); assert.ok(w.length >= 1);
  await p.context().close();
  // Sin el fichero (o en un equipo que no admite otro hilo) sale lo mismo
  const q = await open({ world: { datos: lugares }, route: ['**/buscador.js', (r) => r.abort()] });
  await buscar(q, 'Heladería Arlequino'); await q.waitForSelector('.search .row:has-text("Heladería Arlequino")');
  return q;
});
await test('un sitio de otro país sale desde Madrid al pulsar Buscar, sin buscadores ajenos: se dice que está lejos y no se abre solo', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'Borne Hendaye Gare'); await p.keyboard.press('Enter');
  await p.waitForSelector('text=Cerca de ti no hay ninguno con ese nombre', { timeout: 15000 }); assert.equal(await p.locator('.place h1').count(), 0);
  await p.click('.search .row:has-text("Borne Hendaye Gare")'); await p.waitForSelector('.place h1:text-is("Borne Hendaye Gare")', { timeout: 15000 }); return p;
});
await test('dos sitios que se llaman igual: no se elige por ti, se dice', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'Heladería Arlequino'); await p.keyboard.press('Enter');
  await p.waitForSelector('text=Hay varios que se llaman así', { timeout: 15000 }); assert.equal(await p.locator('.search .row:has-text("Heladería Arlequino")').count(), 2); assert.equal(await p.locator('.place h1').count(), 0); return p;
});
await test('lo que no está en ningún paquete se recupera, se comprueba y la próxima vez sale sin conexión', async () => {
  const wiki = { query: { search: [], pages: [{ pageid: 7, index: 1, title: 'Palacio de Litomyšl', coordinates: [{ lat: 49.873, lon: 16.312, primary: true, globe: 'earth', type: 'landmark' }] }, { pageid: 8, index: 2, title: 'Litomyšl sin punto' }] } };
  const p = await open({ world: { datos: lugares, wiki } }); await buscar(p, 'Palacio de Litomyšl'); await p.keyboard.press('Enter');
  await p.waitForSelector('.place h1:text-is("Palacio de Litomyšl")', { timeout: 20000 }); await p.waitForSelector('text=Posición comprobada');
  await p.evaluate(() => window.__atajo('back')); await net(p, false); await p.waitForTimeout(400);
  while (!(await p.locator(PORTADA).count())) { await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(150); }
  await buscar(p, 'palacio litomysl'); await p.waitForSelector('.search .row:has-text("Palacio de Litomyšl")', { timeout: 15000 }); return p;
});
const CORDOBA = [-4.7795, 37.8790];
await test('«qué ver en Córdoba» desde Madrid abre la guía de Córdoba; por tipos, con dibujo si no hay foto', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'qué ver en Córdoba'); await p.waitForSelector('.search .row:has-text("Qué ver en Córdoba")', { timeout: 15000 });
  await p.keyboard.press('Enter'); await p.waitForSelector('.page h1:text-is("Qué ver en Córdoba")', { timeout: 20000 }); await p.waitForSelector('.xcard:has-text("Alcázar de la Prueba")');
  const t = await p.innerText('.page-body'); assert.doesNotMatch(t, /Museo de la Prueba|Palacio sin Datos/, 'mezcla sitios de Madrid');
  // Sin foto, un dibujo de lo que es; nunca un hueco
  assert.equal(await p.locator('.xcard:has-text("Alcázar de la Prueba") svg.scene').first().getAttribute('data-scene'), 'castillo');
  await p.click('.chips-row.scroll >> text=Castillos'); await p.waitForSelector('.page h1:text-is("Castillos y murallas")'); assert.equal(await p.locator('.sight-row').count(), 1);
  await p.evaluate(() => window.__atajo('back')); await p.waitForSelector('.xsec h2:text-is("Imprescindibles")'); return p;
});
await test('Explore en todo el mundo: Torre Eiffel desde Madrid es la de París, Francia; su ciudad tiene guía y al volver está la de aquí', async () => {
  const p = await open({ world: { datos: lugares } }); await p.click('.hero-sights'); await p.waitForSelector('.xcard:has-text("Museo de la Prueba")', { timeout: 20000 });
  const campo = '[aria-label="Buscar qué ver en cualquier lugar del mundo"]';
  await p.fill(campo, 'Torre Eiffel'); await p.waitForSelector('.finds .row:has-text("Torre Eiffel")', { timeout: 20000 });
  const fila = await p.innerText('.finds .row:has-text("Torre Eiffel") >> nth=0'); assert.match(fila, /París, Francia/, fila); await p.click('.finds .row:has-text("Torre Eiffel") >> nth=0'); await p.waitForSelector('.page h1:text-is("Torre Eiffel")', { timeout: 20000 }); await quieta(p);
  assert.match(await p.innerText('.page-body'), /París, Francia/, 'la ficha no dice dónde está'); assert.equal(await p.locator('.sight-kind:has-text("Madrid")').count(), 0);
  // De la ficha a la guía de su ciudad: es otra pantalla, y la de debajo sigue siendo la de aquí
  await p.click('.page-body .row:has-text("Qué ver en")'); await p.waitForSelector('.page h1:text-matches("Qué ver en Par[ií]s")', { timeout: 20000 }); await p.waitForSelector('.xcard:has-text("Musée de la Prueba")', { timeout: 20000 }); await quieta(p);
  assert.doesNotMatch(await p.innerText('.page-body'), /Museo de la Prueba/, 'la pantalla de debajo ha pisado la guía de París'); await atras(p);
  await atras(p); await p.waitForSelector(campo); assert.equal(await p.inputValue(campo), 'Torre Eiffel', 'al volver se ha perdido lo buscado');
  // Una ciudad de otro país, elegida a mano: su guía, sin nada de Madrid
  await p.fill(campo, 'París'); await p.click('.finds .row:has(.row-title:text-is("París")):has-text("Francia") >> nth=0'); await p.waitForSelector('.page h1:text-matches("Qué ver en Par[ií]s")', { timeout: 20000 }); await p.waitForSelector('.xcard:has-text("Musée de la Prueba")', { timeout: 20000 });
  const t = await p.innerText('.page-body'); assert.match(t, /Château de la Prueba/); assert.doesNotMatch(t, /Museo de la Prueba|Palacio sin Datos/, 'mezcla sitios de Madrid');
  // Volver a lo de cerca, desde la misma pantalla y desde el botón del inicio
  await p.click('.scopes >> text=Cerca de ti'); await p.waitForSelector('.xcard:has-text("Museo de la Prueba")', { timeout: 20000 });
  await p.fill(campo, 'París'); await p.click('.finds .row:has(.row-title:text-is("París")):has-text("Francia") >> nth=0'); await p.waitForSelector('.xcard:has-text("Musée de la Prueba")'); await atras(p); await p.waitForSelector('.find-box');
  await p.click('.hero-sights'); await p.waitForSelector('.page h1:text-is("Qué ver cerca")'); await p.waitForSelector('.xcard:has-text("Museo de la Prueba")'); assert.equal(await p.locator('.xcard:has-text("Musée de la Prueba")').count(), 0, '«Qué ver cerca» abre la guía de París'); return p;
});
await test('Explore: por tipo y lugar («museos de París»), en otra ciudad de España dice la provincia, y lo que no se visita no sale', async () => {
  const p = await open({ world: { datos: lugares } }); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 });
  const campo = '[aria-label="Buscar qué ver en cualquier lugar del mundo"]';
  await p.fill(campo, 'museos de París'); await p.click('.finds .row.ask', { timeout: 20000 }); await p.waitForSelector('.page h1:text-is("Museos")'); await quieta(p);
  await p.waitForSelector('.sight-row:has-text("Musée de la Prueba")', { timeout: 20000 }); assert.equal(await p.locator('.sight-row').count(), 1);
  await atras(p); await p.fill(campo, 'Mezquita-Catedral de Córdoba'); await p.waitForSelector('.finds .row:has-text("Mezquita-Catedral")', { timeout: 20000 });
  assert.match(await p.innerText('.finds .row:has-text("Mezquita-Catedral") >> nth=0'), /Córdoba/); assert.doesNotMatch(await p.innerText('.finds'), /En otros países/);
  await p.fill(campo, 'Farmacia'); await p.waitForSelector('.finds .empty, .finds .row', { timeout: 20000 }); assert.equal(await p.locator('.finds .row:has-text("Farmacia")').count(), 0, 'una farmacia no es algo que ver'); return p;
});
await test('Explore: al entrar se ve cómo descubre, sin tapar nada cuando ya hay sitios; la guía vista sale al momento al abrir otra vez, también sin red', async () => {
  let lento = true;
  const p = await open({ world: { datos: lugares }, route: ['https://github.com/TsCesar/Atajo/releases/download/lugares/**', async (r) => { if (lento) await new Promise((ok) => setTimeout(ok, 700)); await r.fallback(); }] });
  await p.click('.hero-sights'); await p.waitForSelector('.disc .scout'); assert.match(await p.innerText('.disc'), /Descubriendo qué ver/);
  await p.waitForSelector('.xcard', { timeout: 20000 }); await p.waitForSelector('.disc', { state: 'detached', timeout: 1500 }); lento = false;
  await p.waitForSelector('.xsec h2:text-is("Imprescindibles")'); await p.waitForTimeout(6500);
  await p.reload(); await p.waitForSelector('.find-box'); await net(p, false); await p.waitForTimeout(2500); calls.length = 0;
  const ms = await p.evaluate(() => new Promise((ok) => { const t = performance.now(); document.querySelector('.hero-sights').click(); const m = () => (document.querySelector('.xcard') ? ok(performance.now() - t) : requestAnimationFrame(m)); m(); }));
  assert.ok(ms < 700, `la guía ya vista tarda ${Math.round(ms)} ms`); assert.equal(await p.locator('.disc .scout').count(), 0, 'anima una espera que no hay'); assert.ok(await p.locator('.xcard').count() >= 2); return p;
});
await test('una ruta a pie: ficha con su distancia y su tiempo, recorrido en el mapa y seguirla andando', async () => {
  const p = await open({ at: RUTA[0], world: { datos: lugares, senderos: { 900: RUTA } } }); await p.click('.hero-sights'); await p.waitForSelector('.xsec h2:text-is("Rutas a pie")', { timeout: 20000 });
  await p.locator('.xsec:has(h2:text-is("Rutas a pie")) .xcard').first().click(); await p.waitForSelector('text=La ruta'); const t = await p.innerText('.page-body');
  assert.match(t, /3,1 km, circular/); assert.match(t, /Unas 1 h andando/); assert.match(t, /120 m de subida/); assert.doesNotMatch(t, /Precio sin confirmar/);
  await p.click('text=Ver el recorrido'); await p.waitForSelector('text=manda la señalización', { timeout: 15000 });
  const pintado = await p.evaluate(async () => { const s = window.__mapa.map.getSource('route'), d = (await s.getData?.()) ?? s._data; return (d.features ?? [d]).flatMap((f) => f.geometry.coordinates.flat(9)).length / 2; }); assert.ok(pintado > 15, `el recorrido tiene ${pintado} puntos`);
  await p.click('text=Seguirla andando'); await p.waitForSelector('.sign, .nav-bar, .bar-eta', { timeout: 15000 }); await p.waitForTimeout(800);
  assert.match((await log(p)).said.join(' / '), /Ruta de los Molinos.*andando\. Sigue la línea/);
  // Fuera del sendero no se inventa otra ruta
  calls.length = 0; await drive(p, [[RUTA[0][0] + 0.004, RUTA[0][1]], [RUTA[0][0] + 0.0042, RUTA[0][1] + 0.0001], [RUTA[0][0] + 0.0044, RUTA[0][1] + 0.0002], [RUTA[0][0] + 0.0046, RUTA[0][1] + 0.0003], [RUTA[0][0] + 0.0048, RUTA[0][1] + 0.0004]], { v: 1.3, every: 300 }); await p.waitForTimeout(600);
  assert.ok(!calls.some((c) => /valhalla.*route/.test(c)), 'ha pedido otra ruta'); assert.match((await log(p)).said.join(' / '), /Te has salido del sendero/); return p;
});
await test('la ficha de un monumento del buscador lleva a su ficha de la guía', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'Palacio sin Datos'); await p.keyboard.press('Enter'); await p.waitForSelector('.place h1:text-is("Palacio sin Datos")', { timeout: 15000 });
  await p.click('.place-guide:has-text("Ver en la guía")'); await p.waitForSelector('text=Por qué visitarlo'); assert.match(await p.innerText('.page-body'), /Bien de Interés Cultural/); return p;
});
await test('viaje accesible: fuera lo que no lo es, aviso de lo que no se sabe; añadir cualquier sitio, ordenar y cambiar de día', async () => {
  const p = await open({ world: { datos: lugares } }); await p.click('.hero-sights'); await p.waitForSelector('.xcard:has-text("Museo de la Prueba")', { timeout: 20000 }); await p.click('.xtools .btn >> nth=0');
  await p.click('.stage [aria-label="Más días"]'); await p.click('.toggle:has-text("Accesible en silla de ruedas")'); await p.click('.btn.main >> text=Preparar el viaje'); await p.waitForSelector('.tl-visit', { timeout: 40000 });
  let t = await p.innerText('.page-body'); assert.doesNotMatch(t, /Torre de los Escalones/, 'propone un sitio que consta como no accesible'); assert.match(t, /Museo de la Prueba/); assert.match(t, /no dicen? si se puede entrar en silla de ruedas/); assert.match(t, /no consta si es accesible/);
  // Un sitio que no estaba en la propuesta, por su nombre
  calls.length = 0; await p.locator('text=Añadir una visita').first().click(); await p.click('text=Buscar otro sitio'); await p.fill('input[type=search]', 'Panadería Recién Abierta'); await p.click('.search .row:has-text("Panadería Recién Abierta") >> nth=0', { timeout: 15000 });
  await p.waitForSelector('.tl-visit:has-text("Panadería Recién Abierta")', { timeout: 15000 });
  const tablas = calls.filter((c) => /table|sources_to_targets/.test(c)); assert.ok(tablas.length <= 2, `vuelve a pedir toda la matriz: ${tablas.length} peticiones`);
  // Se pasa al segundo día y se ordena el primero
  await p.click('[aria-label^="Mover Panadería Recién Abierta"]'); await p.selectOption('.field:has-text("otro día") select', '1'); await p.waitForTimeout(300);
  assert.match(await p.locator('.trip-day').nth(1).innerText(), /Panadería Recién Abierta/); assert.doesNotMatch(await p.locator('.trip-day').nth(0).innerText(), /Panadería Recién Abierta/);
  const ordenar = p.locator('text=Ordenar el día').first(); if (await ordenar.count()) { await ordenar.click(); await p.waitForSelector('text=/Ya está en el mejor orden|min menos de camino|Ordenado para llegar/'); }
  return p;
});
await test('sitio nuevo y sugerir un cambio: se aplica en este móvil al momento y se puede retirar', async () => {
  const p = await open({ world: { datos: lugares } });
  await buscar(p, 'panadería recién abierta'); await p.locator('.row:has-text("Panadería Recién Abierta")').first().click(); await p.waitForSelector('.place h1');
  assert.match(await p.innerText('.sheet'), /Sitio nuevo: aparece desde/);
  await p.click('.sheet .grab'); await p.waitForTimeout(400); await p.click('text=Sugerir un cambio'); await p.waitForSelector('text=¿Qué está mal?');
  assert.ok((await p.locator('.page-body section .row').count()) >= 7, 'faltan tipos de corrección');
  await p.click('.page-body .row:has-text("Ha cerrado")'); await p.click('.fix-form >> text=Guardar'); await p.waitForTimeout(500);
  assert.match(await p.innerText('.sheet'), /Has sugerido un cambio/);
  await p.locator('.sheet .row:has-text("Has sugerido un cambio")').evaluate((e) => e.click()); await p.waitForSelector('text=Tus correcciones'); assert.match(await p.innerText('.page-body'), /Solo en este teléfono/);
  await p.click('.page-body [aria-label=Borrar]'); await p.waitForSelector('text=Todavía no has sugerido');
  return p;
});
await test('«Mezquita de Córdoba»: la de Córdoba primero, y el bar de Madrid nunca como exacto', async () => {
  const p = await open({ world: { datos: lugares } });
  await buscar(p, 'Mezquita de Córdoba'); await p.waitForSelector('.row:has-text("Mezquita-Catedral")', { timeout: 15000 }); await p.waitForTimeout(1500);
  const rows = await p.locator('.page-body .row, .find-page .row, .results .row').allInnerTexts(), i = rows.findIndex((x) => /Mezquita-Catedral/.test(x)), j = rows.findIndex((x) => /^La Mezquita de Córdoba/.test(x));
  assert.ok(i >= 0 && (j < 0 || i < j), rows.join(' | '));
  if (j >= 0) assert.match(rows[j], /Madrid/, 'no dice que está en Madrid');
  return p;
});
const CAMION = { id: 'c1', name: 'Tráiler', kind: 'articulado', height: 4, width: 2.55, length: 16.5, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, adr: { on: false, code: '', water: false }, euro: 'euro6', consumption: 31 };
const DESDE = [-3.7038, 40.4168], HASTA = [-3.6828, 40.4378];
const puente = () => {
  // En mitad del tramo más largo de la ruta que saldría sin saber que existe
  const r = route(g, { costing: 'truck', locations: [{ lon: DESDE[0], lat: DESDE[1] }, { lon: HASTA[0], lat: HASTA[1] }] }).routes[0], long = r.legs[0].steps.reduce((x, y) => (y.distance > x.distance ? y : x)), c = dec6(long.geometry);
  return c[c.length >> 1];
};
const conCamion = (at, o = {}) => open({ at: DESDE, world: { datos: restricciones([{ at, tags: { maxheight: '3.5', name: 'Puente bajo de prueba' } }, { at: [-3.9, 40.2], tags: { maxheight: '3.0' } }]) }, store: { ajustes: { theme: 'light' }, camiones: { list: [CAMION], active: 'c1' } }, ...o });
const VALHALLA = 'https://valhalla1.openstreetmap.de/route**', cors = { 'access-control-allow-origin': '*' };
await test('camión: ruta propia; la que pasa por un puente bajo sale como no apta, detrás, y no se puede empezar', async () => {
  const p = await conCamion(puente()), asked = []; p.on('request', (q) => { const u = new URL(q.url()); if (/\/route$/.test(u.pathname)) asked.push(JSON.parse(u.searchParams.get('json'))); });
  await plan(p, HASTA); await p.click('.modes button >> nth=4'); await p.waitForSelector('.route-card:has-text("No apta para tu vehículo")', { timeout: 20000 });
  const t = asked.filter((x) => x.costing === 'truck')[0].costing_options.truck; assert.deepEqual([t.height, t.width, t.length, t.weight, t.axle_load, t.axle_count], [4, 2.55, 16.5, 38, 11.5, 5]);
  const cards = await p.locator('.route-card').allInnerTexts(); assert.ok(!/No apta/.test(cards[0]) && /No apta/.test(cards.at(-1)), cards.join(' | '));
  await p.locator('.route-card').last().click(); await p.waitForSelector('text=/3,5 m/', { timeout: 5000 });
  assert.ok(await p.locator('button:has-text("Iniciar")').first().isDisabled(), 'deja empezar una ruta por la que no cabe');
  return p;
});
await test('camión: si la única ruta pasa por el puente, se pide otra que lo evite', async () => {
  const at = puente(), asked = [];
  const p = await conCamion(at, { route: [VALHALLA, (r) => { const q = JSON.parse(new URL(r.request().url()).searchParams.get('json')); if (q.costing === 'truck') asked.push(q); const j = route(g, { ...q, alternates: 0 }); return r.fulfill({ status: j.code === 'Ok' ? 200 : 400, json: j, headers: cors }); }] });
  await plan(p, HASTA); await p.click('.modes button >> nth=4'); await p.waitForSelector('.route-card em', { timeout: 20000 });
  assert.ok(asked.length >= 2, 'no ha vuelto a pedir la ruta al encontrar el puente');
  assert.ok(asked.at(-1).exclude_locations?.some((x) => Math.abs(x.lon - at[0]) < 2e-3 && Math.abs(x.lat - at[1]) < 2e-3), 'no ha evitado el puente');
  assert.ok(!/No apta/.test(await p.locator('.route-card').first().innerText()));
  return p;
});
await test('camión: si no hay ruta válida lo dice y no ofrece la de coche', async () => {
  const p = await open({ at: DESDE, store: { ajustes: { theme: 'light' }, camiones: { list: [CAMION], active: 'c1' } }, route: [VALHALLA, (r) => { const q = JSON.parse(new URL(r.request().url()).searchParams.get('json')); return q.costing === 'truck' ? r.fulfill({ status: 400, json: { error_code: 442, error: 'No path could be found for input' }, headers: cors }) : r.fallback(); }] });
  await plan(p, HASTA); const autos = []; p.on('request', (q) => { if (/\/route/.test(q.url())) autos.push(q.url()); });
  await p.click('.modes button >> nth=4'); await p.waitForSelector('text=No hay una ruta apta para tu vehículo', { timeout: 20000 });
  assert.equal(await p.locator('.route-card').count(), 0, 'enseña una ruta que no es de camión');
  assert.ok(autos.length && autos.every((u) => !/%22costing%22%3A%22auto%22|"costing":"auto"/.test(u) && !/routing\.openstreetmap\.de/.test(u)), 'ha pedido una ruta de coche');
  assert.match(await p.innerText('.sheet, .page'), /No se usa una ruta de coche en su lugar/);
  return p;
});
const enc5 = (c) => { let o = '', x = 0, y = 0; const w = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; for (const [a, b] of c) { const A = Math.round(a * 1e5), B = Math.round(b * 1e5); w(B - y); w(A - x); x = A; y = B; } return o; };
/** Zona cuadrada de unos 600 m alrededor de la mitad de la ruta de prueba. */
const zonaEn = (at, o = {}) => ({ 'zonas-emisiones.json': Buffer.from(JSON.stringify({ v: 1, fecha: '2026-12-28', fuentes: {}, zonas: [{ id: 'r1', n: 'Zona de Bajas Emisiones de prueba', cc: 'ES', src: 'osm', web: 'https://ejemplo.test/zbe', r: [{ who: 'all', dgt: ['C', 'ECO', '0'] }], p: [enc5([[-0.0035, -0.0027], [0.0035, -0.0027], [0.0035, 0.0027], [-0.0035, 0.0027], [-0.0035, -0.0027]].map(([x, y]) => [at[0] + x, at[1] + y]))], ...o }] })) });
await test('zonas de bajas emisiones: avisa de la que no deja entrar, la rodea si se pide y en marcha lo dice', async () => {
  const at = puente(), asked = [], store = { ajustes: { theme: 'light', fuel: 'diesel', euro: 4 } };
  const p = await open({ at: DESDE, world: { datos: zonaEn(at) }, store }); p.on('request', (q) => { const u = new URL(q.url()); if (/\/route$/.test(u.pathname)) asked.push(JSON.parse(u.searchParams.get('json'))); });
  await plan(p, HASTA); await p.waitForSelector('.zones.bad', { timeout: 15000 });
  const t = await p.innerText('.zones'); assert.match(t, /no puedes circular/); assert.match(t, /Tu coche no puede entrar \(etiqueta B\)/); assert.match(t, /Zona de Bajas Emisiones de prueba/);
  assert.match(await p.locator('.route-card').first().innerText(), /Entra donde no puedes circular/);
  await p.click('text=Buscar una ruta que no entre'); await p.waitForSelector('.route-card:has-text("Evita la zona")', { timeout: 15000 });
  assert.ok(asked.at(-1).exclude_polygons?.length === 1, 'no ha pedido rodear la zona');
  assert.ok(!/Entra donde/.test(await p.locator('.route-card').first().innerText())); assert.equal(await p.locator('.zones').count(), 0, 'la ruta que la rodea sigue avisando');
  // La que entra: el aviso sale en marcha y se dice en voz alta
  await p.locator('.route-card').nth(1).click(); await p.locator('.sheet button:has-text("Simular")').first().click(); await p.click('.sim button:has-text("×4")');
  await p.waitForFunction(() => /bajas emisiones donde tu vehículo no puede entrar/i.test(JSON.stringify(window.__log.said ?? window.__log)), null, { timeout: 60000 });
  return p;
});
await test('zonas de bajas emisiones: si el vehículo puede, no molesta; si no se sabe, dice qué falta', async () => {
  const at = puente(), p = await open({ at: DESDE, world: { datos: zonaEn(at) }, store: { ajustes: { theme: 'light', fuel: 'g95', euro: 6 } } });
  await plan(p, HASTA); await p.waitForSelector('.zones.good', { timeout: 15000 }); assert.match(await p.innerText('.zones'), /Tu coche puede entrar: etiqueta C/);
  const q = await open({ at: DESDE, world: { datos: zonaEn(at) } });
  await plan(q, HASTA); await q.waitForSelector('.zones.doubt', { timeout: 15000 }); await q.click('.zones .row-hit'); await q.waitForSelector('.page-head:has-text("Vehículo")');
  await q.locator('label:has-text("Norma de emisiones") select').selectOption('6'); await q.waitForSelector('text=/etiqueta C en España/');
  return q;
});
await test('eléctrico: dice con cuánta batería se llega, busca dónde cargar y pone la carga en la ruta', async () => {
  // Un cargador en mitad del camino, otro sin el conector del coche; la batería es de juguete para que en tres kilómetros haga falta
  const at = puente(), pt = (id, d, o) => ({ type: 'node', id, lat: at[1] + d, lon: at[0], tags: { amenity: 'charging_station', name: `Cargador ${id}`, ...o } });
  const p = await open({ at: DESDE, store: { ajustes: { theme: 'light', motor: 'electrico', evConnector: 'ccs', ev: { kwh: 1, use: 17, kw: 100, now: 95, min: 10, end: 15 } } }, route: [/interpreter/, (r) => (/charging_station/.test(decodeURIComponent(r.request().postData() ?? r.request().url())) ? r.fulfill({ json: { elements: [pt(901, 0.0002, { 'socket:type2_combo': '2', 'socket:type2_combo:output': '50 kW' }), pt(902, 0.0001, { 'socket:chademo': '1', 'socket:chademo:output': '150 kW' })] }, headers: cors }) : r.fallback())] });
  await plan(p, HASTA); await p.waitForSelector('.ev', { timeout: 15000 }); assert.match(await p.innerText('.ev'), /Llegas con un \d+ % de batería/);
  assert.ok(!/combustible/.test(await p.locator('.route-card').first().innerText()), 'cuenta gasolina a un eléctrico');
  await p.locator('.ev input[type=range]').fill('60'); await p.waitForSelector('.ev:has-text("Hace falta cargar una vez")', { timeout: 20000 });
  const t = await p.innerText('.ev'); assert.match(t, /Cargador 901/); assert.doesNotMatch(t, /Cargador 902/); assert.match(t, /50 kW/); assert.match(t, /orientativo/);
  await p.click('text=Añadir la carga a la ruta'); await p.waitForSelector('.stops-list:has-text("Cargador 901")'); await p.waitForSelector('.ev:has-text("Una carga puesta en la ruta")', { timeout: 15000 });
  return p;
});
await test('camión: el calendario oficial y su velocidad llegan a la ruta que se ve y se sigue', async () => {
  const cal = { v: 1, anio: 2026, norma: { id: 'BOE-prueba', fecha: '2026-01-20', url: 'https://www.boe.es/' }, festivos: [], tramos: [{ r: '*', h: [[0, 1440]], w: 'mma7.5', d: 'siempre', m: 'prueba', n: 'de la prueba' }] }, y = new Date().getFullYear();
  const p = await conCamion([-3.9, 40.1], { world: { datos: { ...restricciones([{ at: [-3.9, 40.2], tags: { maxheight: '3.0' } }]), [`camion-calendario-es-${y}.json`]: Buffer.from(JSON.stringify({ ...cal, anio: y })) } } });
  await plan(p, HASTA); await p.click('.modes button >> nth=4'); await p.waitForSelector('.truck-card.bad:has-text("Hay restricciones de tráfico a la hora de paso")', { timeout: 20000 });
  assert.match(await p.innerText('.truck-card'), /Todas las carreteras de la prueba/);
  return p;
});
await test('ajustes: doce categorías, cada una abre lo suyo, y volver no se pierde', async () => {
  const p = await open(); await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head');
  const names = ['Navegación', 'Vehículo', 'Tráfico y alertas', 'Voz y sonidos', 'Paradas inteligentes', 'Atajo Explore', 'Mapas y descargas', 'General', 'Apariencia', 'Privacidad y permisos', 'Almacenamiento y rendimiento', 'Información de la aplicación'];
  assert.deepEqual(await p.locator('.page-body .sec').allInnerTexts(), ['Conducir', 'Viajar', 'Atajo']);
  assert.deepEqual(await p.locator('.page-body .row-title').allInnerTexts(), names, 'las doce y en ese orden');
  for (const n of names) {
    const r = p.locator('.page-body .row', { has: p.locator(`.row-title:text-is("${n}")`) }).first(); assert.ok(await r.count(), `falta el apartado ${n}`);
    await r.click(); await p.waitForTimeout(250); const t = await p.locator('.page').last().innerText(); assert.ok(t.length > 60, `${n} está vacío`); assert.equal(await p.locator('.page-head h1').last().innerText(), n); assert.doesNotMatch(t, /Overture|OpenStreetMap|Wikidata|Photon|Nominatim|Valhalla|OSRM|TomTom|GitHub/i, `${n} nombra a un proveedor`);
    await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(250); assert.equal(await p.locator('.page-head h1').last().innerText(), 'Ajustes', `al volver de ${n}`);
  }
  return p;
});
await test('ajustes: permisos y espacio tal como los da el teléfono; vaciar lo guardado de paso no toca lo tuyo', async () => {
  const p = await open({ world: { datos: lugares }, info: { notify: false, battery: false }, store: { sitios: { home: { id: 'h', name: 'Casa', at: [-3.7, 40.41] }, work: null, favs: [], recents: [], parked: null } } });
  await buscar(p, 'farmacias'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Farmacia del Oso")', { timeout: 15000 }); await p.evaluate(() => { window.__atajo('back'); window.__atajo('back'); }); await p.waitForSelector('.find-box');
  await ajustes(p, 'Privacidad y permisos'); await p.waitForSelector('text=Precisa, solo mientras usas la app o navegas'); await p.waitForSelector('text=/Desactivadas: con la pantalla apagada/');
  await p.click('.row:has-text("Notificaciones")'); assert.ok((await log(p)).settings?.includes('notifications'), 'no abre los ajustes de notificaciones');
  await p.evaluate(() => window.__atajo('back')); await p.waitForTimeout(250); await p.locator('.page-body .row', { has: p.locator('.row-title:text-is("Almacenamiento y rendimiento")') }).first().click();
  await p.waitForSelector('text=Mapas y lugares descargados'); const filas = () => p.evaluate(() => new Promise((ok) => { const r = indexedDB.open('atajo-lugares'); r.onsuccess = () => { const c = r.result.transaction('b').objectStore('b').count(); c.onsuccess = () => ok(c.result); }; }));
  assert.ok(await filas() > 0, 'la búsqueda no ha guardado nada'); await p.click('text=Vaciar lo guardado de paso'); await p.waitForSelector('text=/Liberados|No había casi nada/', { timeout: 15000 }); assert.equal(await filas(), 0);
  assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('sitios'))).home.name, 'Casa'); return p;
});
// --- ventanas y volver a la aplicación (RC4-030, 031 y 032) ---
/** La página se esconde, como al minimizar. */
const esconde = (p, si = true) => p.evaluate((si) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => si }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (si ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, si);
await test('Android cierra la aplicación por detrás mirando una ruta: al volver está la misma ruta, sin volver a pedirla', async () => {
  const p = await open({ info: { again: true } }); await plan(p, [-3.62, 40.4522]); const card = await p.locator('.route-card').allInnerTexts(), n = calls.filter((x) => /valhalla1.*route/.test(x)).length; assert.ok(card.length);
  if (card.length > 1) await p.click('.route-card >> nth=1'); await p.waitForTimeout(1500); await esconde(p); await p.waitForTimeout(500);
  await p.reload(); await p.waitForSelector('.route-card', { timeout: 15000 }); const now = async () => (await p.locator('.route-card').allInnerTexts()).join('|').replace(/a las \d+:\d+/g, ''), was = card.join('|').replace(/a las \d+:\d+/g, ''); for (let i = 0; i < 40 && (await now()) !== was; i++) await p.waitForTimeout(150); assert.equal(await now(), was); assert.equal(calls.filter((x) => /valhalla1.*route/.test(x)).length, n, 'ha vuelto a pedir la ruta');
  if (card.length > 1) assert.ok(await p.locator('.route-card >> nth=1').evaluate((e) => e.classList.contains('on')), 'no es la que estaba elegida');
  assert.ok(await p.evaluate(() => window.__mapa.data.route.features.length > 0), 'la ruta no está en el mapa'); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); return p;
});
await test('y mirando la ficha de un sitio de una lista: vuelven la lista, el sitio y los marcadores; si la abre la persona de nuevas, empieza limpia', async () => {
  const p = await open({ world: { datos: lugares }, info: { again: true } }); await buscar(p, 'veterinarios'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Clínica Veterinaria Sol")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 });
  await p.click('.sheet .row:has-text("Hospital Veterinario Retiro")'); await p.waitForSelector('.place h1:text-is("Hospital Veterinario Retiro")'); await esconde(p); await p.waitForTimeout(400); await p.reload();
  await p.waitForSelector('.place h1:text-is("Hospital Veterinario Retiro")', { timeout: 15000 }); await p.evaluate(() => window.__atajo('back')); await p.waitForSelector('.sheet .row:has-text("Clínica Veterinaria Sol")', { timeout: 15000 }); await p.waitForFunction(() => window.__mapa.data.places?.features.length >= 3, null, { timeout: 15000 });
  await esconde(p); await p.waitForTimeout(300); await p.context().addInitScript(() => { const i = window.AtajoNative.info; window.AtajoNative.info = () => JSON.stringify({ ...JSON.parse(i()), again: false }); });
  await p.reload(); await p.waitForSelector('.find-box'); await p.waitForTimeout(1500); assert.equal(await p.locator('.sheet .row:has-text("Clínica Veterinaria Sol")').count(), 0); assert.equal(await p.evaluate(() => localStorage.getItem('en-pantalla')), null); return p;
});
await test('la ventana cambia de tamaño: el mapa y la página se ajustan solos, sin que nadie toque, y con el mapa donde estaba', async () => {
  const p = await open(); await p.waitForTimeout(1500); const c0 = await p.evaluate(() => { const c = window.__mapa.map.getCenter(); return [c.lng, c.lat, window.__mapa.map.getZoom()]; });
  for (const [w, h] of [[830, 393], [600, 500], [260, 340], [1280, 800], [393, 830]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForFunction(([w, h]) => { const m = window.__mapa.map, c = m.getCanvas(), r = m.getPixelRatio(), b = c.getBoundingClientRect(); return Math.abs(c.width - w * r) < 2 && Math.abs(c.height - h * r) < 2 && Math.abs(b.width - w) < 1 && Math.abs(b.height - h) < 1; }, [w, h], { timeout: 1500 });
    const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, Math.round(document.querySelector('.app').getBoundingClientRect().width)]); assert.ok(o[0] <= 0 && o[1] === w, `${w}×${h}: ${o}`);
  }
  const c1 = await p.evaluate(() => { const c = window.__mapa.map.getCenter(); return [c.lng, c.lat, window.__mapa.map.getZoom()]; }); assert.ok(Math.abs(c1[0] - c0[0]) < 0.004 && Math.abs(c1[1] - c0[1]) < 0.004 && Math.abs(c1[2] - c0[2]) < 0.05, `${c0} → ${c1}`);
  // Arrastrando el borde: veinte medidas seguidas, y la última es la que queda
  for (let i = 0; i < 20; i++) { await p.setViewportSize({ width: 393 + i * 9, height: 830 - i * 11 }); await p.waitForTimeout(16); } await p.waitForFunction(() => { const m = window.__mapa.map, c = m.getCanvas(); return Math.abs(c.width - 564 * m.getPixelRatio()) < 2 && Math.abs(c.height - 621 * m.getPixelRatio()) < 2; }, null, { timeout: 1500 }); return p;
});
await test('minimizar en ruta con los ajustes abiertos: en la ventana flotante se ve la ruta, no una pantalla vacía', async () => {
  const p = await open(); await plan(p, [-3.62, 40.4522]); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await drive(p, path(A, [-3.62, 40.4522]).slice(0, 6), { v: 14, every: 25 });
  await p.evaluate(() => window.__atajo('link', 'atajo:gasolineras')).catch(() => {}); await p.waitForTimeout(700); await p.evaluate(() => { window.__atajo('pip', true); }); await p.setViewportSize({ width: 200, height: 266 }); await p.evaluate(() => window.__atajo('window', null)); await p.waitForTimeout(900);
  const v = await p.evaluate(() => { const m = document.querySelector('#map'), s = document.querySelector('.sign'), r = s?.getBoundingClientRect(); return { oculto: getComputedStyle(m).visibility, hojas: [...document.querySelectorAll('.sheet, .page, .modal')].filter((e) => e.offsetParent || getComputedStyle(e).display !== 'none').length, cartel: r && [r.left, r.right, r.bottom].map(Math.round), w: innerWidth }; });
  assert.equal(v.oculto, 'visible'); assert.equal(v.hojas, 0); assert.ok(v.cartel && v.cartel[0] >= 0 && v.cartel[1] <= 200 && v.cartel[2] < 133, JSON.stringify(v)); return p;
});
// --- el mapa y los dedos (RC4-002, 003, 010 y 016) ---
/**
 * Dedos de verdad, al ritmo de una mano y sin esperar a que la app conteste. Dice lo que ha hecho el mapa ANTES de levantarlos, que es lo que ve
 * la persona. Hasta la RC4 el mapa se movía en las pruebas con el ratón, y por eso nadie vio que bajo el dedo se quedaba quieto.
 */
async function dedos(p, path, ms = 500) {
  const cdp = await p.context().newCDPSession(p), at = path(0)[0], pts = (k) => path(k).map(([x, y], id) => ({ x, y, id }));
  const vista = () => p.evaluate(([x, y]) => { const m = window.__mapa.map; window.__geo ??= m.unproject([x, y]); const q = m.project(window.__geo); return { x: q.x, y: q.y, zoom: m.getZoom(), ancho: m.getCanvas().width }; }, at);
  await p.evaluate(() => { delete window.__geo; }); const a = await vista(), l = [cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(0) })], t0 = Date.now();
  for (let t = 16; t < ms; t += 16) { const w = t0 + t - Date.now(); if (w > 0) await new Promise((ok) => setTimeout(ok, w)); l.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(t / ms) })); }
  l.push(cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(1) })); await Promise.all(l);
  // Con el dedo aún puesto: lo que el mapa tarda en alcanzarlo en un equipo lento
  let z = await vista(); for (let i = 0; i < 12; i++) { await p.waitForTimeout(120); const n = await vista(); const same = Math.hypot(n.x - z.x, n.y - z.y) < 0.5 && Math.abs(n.zoom - z.zoom) < 0.002 && i > 2; z = n; if (same) break; }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return { dx: z.x - a.x, dy: z.y - a.y, zoom: z.zoom - a.zoom, nitidez: z.ancho / a.ancho };
}
/** Un equipo justo: el procesador, seis veces más lento. */
const lento = async (p, n = 6) => (await p.context().newCDPSession(p)).send('Emulation.setCPUThrottlingRate', { rate: n });
const arrastra = (x, y, dx, dy) => (k) => [[x + dx * k, y + dy * k]];
const pinza = (x, y, a, b) => (k) => { const h = (a + (b - a) * k) / 2; return [[x - h * 0.8, y + h * 0.6], [x + h * 0.8, y - h * 0.6]]; };
const sigue = (r, dx, dy, que) => { const L = dx * dx + dy * dy, k = (r.dx * dx + r.dy * dy) / L; assert.ok(k > 0.75 && k < 1.5, `${que}: el mapa ha recorrido el ${Math.round(k * 100)} % de lo que ha recorrido el dedo`); assert.equal(r.nitidez, 1, `${que}: el mapa pierde nitidez con el dedo puesto`); };
for (const perfil of ['auto', 'ahorro', 'alta']) await test(`el mapa sigue al dedo y se acerca con dos, también en un equipo lento (perfil ${perfil})`, async () => {
  const p = await open({ store: { ajustes: { theme: 'light', graphics: perfil }, camara: { center: [-3.7038, 40.4168], zoom: 15 } } }); await p.waitForTimeout(1500); await lento(p);
  // Varios seguidos: la RC4 se atascaba a partir del segundo y ya no salía de ahí
  for (let i = 0; i < 4; i++) { const s = i % 2 ? -1 : 1; sigue(await dedos(p, arrastra(196, 330, 110 * s, 60 * s)), 110 * s, 60 * s, `arrastre ${i + 1}`); await p.waitForTimeout(500); }
  const fuera = await dedos(p, pinza(196, 330, 70, 200)); assert.ok(fuera.zoom > 1.0 && fuera.zoom < 1.9, `al separar los dedos el mapa se ha acercado ${fuera.zoom.toFixed(2)} (se pedía 1,51)`); assert.equal(fuera.nitidez, 1); await p.waitForTimeout(500);
  const dentro = await dedos(p, pinza(196, 330, 200, 70)); assert.ok(dentro.zoom < -1.0 && dentro.zoom > -1.9, `al juntarlos se ha alejado ${dentro.zoom.toFixed(2)}`); assert.equal(dentro.nitidez, 1);
  return p;
});
await test('el mapa sigue al dedo con sitios en el mapa y la lista abierta, y el botón de buscar aquí contesta a la primera', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'veterinarios'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row:has-text("Clínica Veterinaria Sol")', { timeout: 15000 }); await p.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 15000 }); await p.waitForTimeout(900); await lento(p);
  const y = await p.evaluate(() => { const c = document.querySelector('.maplibregl-canvas'), top = document.querySelector('.sheet').getBoundingClientRect().top; for (let q = top - 40; q > 120; q -= 8) if (document.elementFromPoint(150, q) === c) return q; return 0; }); assert.ok(y > 150, 'no se ve el mapa');
  for (let i = 0; i < 3; i++) { const s = i % 2 ? -1 : 1; sigue(await dedos(p, arrastra(150, y - 30, 90 * s, -50 * s)), 90 * s, -50 * s, `arrastre ${i + 1}`); await p.waitForTimeout(400); }
  await p.click('.here-btn', { timeout: 5000 }); await p.waitForFunction(() => !document.querySelector('.here-btn'), null, { timeout: 10000 });
  return p;
});
await test('el mapa sigue al dedo aunque la posición esté llegando y la cámara vaya detrás de ella', async () => {
  const p = await open(); await p.waitForTimeout(1200); await lento(p, 4);
  // El coche se mueve hacia el este: la cámara lo sigue sin parar
  await p.evaluate(() => { let k = 0; window.__mueve = setInterval(() => { k++; window.__atajo('loc', { lat: 40.4168, lng: -3.7038 + k * 0.00012, acc: 6, speed: 11, brg: 90, t: Date.now() }); }, 500); });
  await p.waitForTimeout(2600); assert.equal(await p.evaluate(() => window.__mapa.follow), 'center', 'no iba detrás de la posición');
  sigue(await dedos(p, arrastra(196, 330, -120, 90)), -120, 90, 'arrastre'); assert.equal(await p.evaluate(() => window.__mapa.follow), 'none', 'al mover el mapa a mano se deja de seguir');
  await p.evaluate(() => clearInterval(window.__mueve)); return p;
});
await test('un cambio de estilo que llega con el dedo puesto espera a que se levante', async () => {
  const p = await open(); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__estilos = 0; const m = window.__mapa.map, f = m.setStyle; m.setStyle = function (...a) { window.__estilos++; window.__dedo = window.__mapa.fingers; return f.apply(this, a); }; setTimeout(() => window.__mapa.set({ dark: true }), 250); });
  sigue(await dedos(p, arrastra(196, 330, 120, 60), 700), 120, 60, 'arrastre'); await p.waitForFunction(() => window.__estilos === 1, null, { timeout: 5000 }); assert.equal(await p.evaluate(() => window.__dedo), 0, 'se ha rehecho el mapa con el dedo puesto');
  await p.waitForFunction(() => window.__mapa.map.isStyleLoaded(), null, { timeout: 10000 }); return p;
});

// Volver es volver: la pantalla de antes sigue ahí, por donde iba, y no otra igual desde el principio
const alto = (p) => p.evaluate(() => { const l = document.querySelectorAll('.page-body'); return l[l.length - 1].scrollTop; });
await test('ajustes: al volver de una opción se está donde se estaba, con la misma pantalla y no otra nueva', async () => {
  const p = await open({ h: 560 }); await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head');
  for (const t of ['Mapas y descargas', 'Almacenamiento y rendimiento', 'Información de la aplicación']) {
    await fila(p, t).scrollIntoViewIfNeeded(); await p.waitForTimeout(80); const y = await alto(p); assert.ok(y > 0, `«${t}» estaba a la vista sin mover la lista`);
    await p.evaluate(() => { document.querySelector('.page').__misma = true; }); await fila(p, t).click(); await p.waitForFunction((t) => document.querySelector('.page-head h1')?.innerText === t && document.querySelectorAll('.page').length === 1, t);
    assert.equal(await alto(p), 0, 'la pantalla nueva empieza por arriba'); await atras(p);
    assert.equal(await p.locator('.page').count(), 1); assert.equal(await alto(p), y, `al volver de «${t}»`); assert.ok(await p.evaluate(() => document.querySelector('.page').__misma), 'la pantalla se ha vuelto a hacer');
    const r = await fila(p, t).boundingBox(); assert.ok(r.y > 60 && r.y + r.height <= 561, `«${t}» no está a la vista`);
  }
  // Tres niveles, y cada uno por donde iba
  await fila(p, 'Navegación').scrollIntoViewIfNeeded(); await fila(p, 'Navegación').click(); await p.waitForTimeout(320); await fila(p, 'Cómo aciertan las llegadas').scrollIntoViewIfNeeded(); const y1 = await alto(p);
  await fila(p, 'Cómo aciertan las llegadas').click(); await p.waitForTimeout(320); await p.evaluate(() => { document.querySelector('.page-body').scrollTop = 300; }); await atras(p); assert.equal(await alto(p), y1); await atras(p);
  assert.equal(await p.locator('.page-head h1').innerText(), 'Ajustes'); await atras(p); assert.equal(await p.locator('.page').count(), 0);
  // Se cierra del todo y se vuelve a abrir: entonces sí, desde el principio
  await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); assert.equal(await alto(p), 0); return p;
});
await test('la lista de resultados y el buscador, al volver de una ficha, siguen por donde iban', async () => {
  const p = await open({ world: { datos: lugares } }); await buscar(p, 'farmacias'); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row[data-id]', { timeout: 15000 }); await p.waitForTimeout(500);
  const h = () => p.evaluate(() => { const b = document.querySelector('.sheet-body'); return { y: Math.round(b.scrollTop), top: Math.round(document.querySelector('.sheet').getBoundingClientRect().top) }; });
  await p.evaluate(() => { document.querySelector('.sheet-body').scrollTop = 170; }); await p.waitForTimeout(150); const antes = await h(); assert.ok(antes.y > 60, `la lista no se ha movido: ${antes.y}`);
  const id = await p.evaluate(() => { const b = document.querySelector('.sheet-body').getBoundingClientRect(); return [...document.querySelectorAll('.sheet .row[data-id]')].find((r) => r.getBoundingClientRect().top > b.top + 8 && r.getBoundingClientRect().bottom < b.bottom).dataset.id; });
  await p.locator(`.sheet .row[data-id="${id}"] .row-hit`).click(); await p.waitForSelector('text=Cómo llegar'); await atras(p); await p.waitForSelector(`.sheet .row[data-id="${id}"]`); await p.waitForTimeout(400);
  const luego = await h(); assert.ok(Math.abs(luego.y - antes.y) < 4 && Math.abs(luego.top - antes.top) < 4, `antes ${JSON.stringify(antes)}, después ${JSON.stringify(luego)}`); return p;
});
await test('cuánto se mueve la aplicación: lo que diga el teléfono, y se puede elegir', async () => {
  const p = await open(); const m = () => p.evaluate(() => document.documentElement.dataset.motion); assert.notEqual(await m(), 'none');
  await p.emulateMedia({ reducedMotion: 'reduce' }); await p.waitForFunction(() => document.documentElement.dataset.motion === 'none');
  await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); assert.equal(await p.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.target?.closest?.('.page')).length), 0, 'con el movimiento quitado algo se mueve');
  await fila(p, 'Apariencia').click(); await p.click('.choice button:has-text("Todas")'); await p.waitForFunction(() => document.documentElement.dataset.motion === 'full'); await p.click('.choice button:has-text("Las justas")'); await p.waitForFunction(() => document.documentElement.dataset.motion === 'short'); return p;
});
// --- Itinerarios: preparar, cambiar y hacer el día ---------------------------------------------------------------------------
/** Un viaje de un día por el centro de Madrid, ya preparado. */
const viaje = async (o = {}) => { const p = await open({ world: { datos: lugares }, ...o }); await p.click('.hero-sights'); await p.waitForSelector('.xtools', { timeout: 20000 }); await p.click('.xtools >> text=Crear itinerario'); await p.waitForSelector('.btn.sticky'); return p; };
const prepara = async (p) => { await p.click('.btn.sticky'); await p.waitForSelector('.tl-visit', { timeout: 40000 }); await p.waitForFunction(() => !document.querySelector('.prep')); await quieta(p); };
const dia = (p) => p.locator('.trip-day').first().locator('.tl-visit').evaluateAll((l) => l.map((x) => [x.querySelector('b').innerText, x.querySelector('.sight-t span').innerText.split(' · ')[0]]));
await test('preparar un viaje: se ve lo que se está haciendo de verdad, se puede cancelar, y en cuanto está listo sale', async () => {
  const p = await viaje(); let suelta; const espera = new Promise((ok) => (suelta = ok)); await p.route(/sources_to_targets|table\/v1/, async (r) => { await espera; await r.fallback(); });
  await p.click('.btn.sticky'); await p.waitForSelector('.prep.on', { timeout: 5000 }); await p.waitForFunction(() => /Calculando los trayectos/.test(document.querySelector('.prep')?.innerText ?? ''), null, { timeout: 15000 });
  const hecho = await p.locator('.prep-bar').getAttribute('aria-valuenow'); assert.ok(+hecho > 0 && +hecho < 100, `progreso ${hecho}`); await p.waitForTimeout(1200); assert.equal(await p.locator('.prep-bar').getAttribute('aria-valuenow'), hecho, 'el progreso avanza sin que se haga nada');
  assert.equal(await p.evaluate(() => window.__mapa.covered ?? true), true);
  await p.click('.prep >> text=Cancelar'); await p.waitForFunction(() => !document.querySelector('.prep')); assert.equal(await p.locator('.tl-visit').count(), 0); assert.ok(await p.locator('.btn.sticky').isVisible(), 'el botón no ha vuelto');
  // Con el gesto de volver, también
  await p.click('.btn.sticky'); await p.waitForSelector('.prep.on'); await p.evaluate(() => window.__atajo('back')); await p.waitForFunction(() => !document.querySelector('.prep')); assert.match(await p.locator('.page-head h1').innerText(), /Preparar un viaje/);
  suelta(); const t = Date.now(); await p.click('.btn.sticky'); await p.waitForSelector('.tl-visit', { timeout: 20000 }); const listo = Date.now() - t; await p.waitForFunction(() => !document.querySelector('.prep')); assert.ok(Date.now() - t - listo < 1500, 'la animación hace esperar con el viaje ya listo'); return p;
});
await test('cambiar un itinerario: la papelera pregunta y se puede deshacer; arrastrar por el asa cambia el orden y las horas; con teclado, igual', async () => {
  const p = await viaje({ h: 1100 }); await prepara(p); const antes = await dia(p); assert.ok(antes.length >= 3, JSON.stringify(antes));
  const bin = p.locator('.tl-visit').first().locator('.tl-bin'), asa = (n) => p.locator('.tl-visit').nth(n).locator('.tl-grip'), a = await bin.boundingBox(), g = await asa(0).boundingBox();
  assert.ok(g.x - (a.x + a.width) >= 12, `la papelera y el asa están pegadas: ${g.x - (a.x + a.width)}`); assert.ok(Math.min(a.width, a.height, g.width, g.height) >= 44); assert.match(await bin.evaluate((e) => getComputedStyle(e).color), /rgb\(179, 38, 30\)/);
  await bin.click(); await p.waitForSelector(`.tl-ask:has-text("${antes[0][0]}")`); assert.deepEqual(await dia(p), antes, 'se quita sin preguntar'); await p.click('.tl-ask >> text=No'); assert.equal(await p.locator('.tl-ask').count(), 0);
  await bin.click(); await p.click('.tl-ask .btn.danger'); await p.waitForFunction((n) => document.querySelector('.trip-day .tl-visit b').innerText !== n, antes[0][0]); assert.equal((await dia(p)).length, antes.length - 1);
  await p.click('.toast >> text=Deshacer'); await p.waitForFunction((n) => document.querySelector('.trip-day .tl-visit b').innerText === n, antes[0][0]); assert.deepEqual(await dia(p), antes);
  // Arrastrar: la primera, detrás de la tercera. Mientras se arrastra se ve dónde va a caer y no ha cambiado nada
  const cdp = await p.context().newCDPSession(p), h = await asa(0).boundingBox(), t3 = await p.locator('.tl-visit').nth(2).boundingBox(), x = h.x + h.width / 2, y0 = h.y + h.height / 2, y1 = t3.y + t3.height - 4;
  const dedo = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await dedo('touchStart', y0); await p.waitForTimeout(260); assert.equal(await p.locator('.tl-visit.lift').count(), 1, 'al mantener pulsado no se levanta');
  for (let i = 1; i <= 10; i++) { await dedo('touchMove', y0 + ((y1 - y0) * i) / 10); await p.waitForTimeout(20); }
  assert.equal(await p.locator('.drop-line.see').count(), 1); assert.deepEqual(await dia(p), antes); const raya = await p.locator('.drop-line').boundingBox(); assert.ok(Math.abs(raya.y - (t3.y + t3.height)) < 12, `la raya está en ${raya.y} y va a caer en ${t3.y + t3.height}`);
  await dedo('touchEnd'); await p.waitForTimeout(500); const luego = await dia(p);
  assert.deepEqual(luego.map((v) => v[0]).slice(0, 3), [antes[1][0], antes[2][0], antes[0][0]]); const min = (h) => { const [a, b] = h.split(' a ')[0].split(':').map(Number); return a * 60 + b; }; assert.ok(luego.every((v, i) => !i || min(v[1]) > min(luego[i - 1][1])), `horas sin orden: ${JSON.stringify(luego)}`); assert.notEqual(luego[2][1], antes[0][1], 'no se han vuelto a calcular las horas');
  assert.equal(await p.locator('.tl-more').count(), 0, 'soltar el asa ha contado como pulsarla'); assert.match(await p.locator('.sr[role=status]').innerText(), new RegExp(`${antes[0][0]}: puesto 3 de`));
  // Sin arrastrar: con las flechas del teclado y con botones
  await asa(2).focus(); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(200); assert.deepEqual((await dia(p)).map((v) => v[0]).slice(0, 3), [antes[1][0], antes[0][0], antes[2][0]]);
  await asa(1).click(); await p.click('.tl-more >> text=Antes'); await p.waitForTimeout(200); assert.deepEqual((await dia(p)).map((v) => v[0]).slice(0, 3), antes.map((v) => v[0]).slice(0, 3)); return p;
});
await test('el día de un viaje, visita a visita: al llegar se para todo y se enseña el sitio; se sigue cuando se pide', async () => {
  const p = await viaje(); await prepara(p);
  // El recorte de calles de las pruebas no une los otros tres
  for (const n of ['Mirador de la Colina', 'Palacio sin Datos', 'Torre de los Escalones']) { await p.click(`[aria-label="Quitar ${n}"]`); await p.click('.tl-ask .btn.danger'); await p.waitForTimeout(250); }
  const nombres = (await dia(p)).map((v) => v[0]); assert.deepEqual(nombres, ['Iglesia del Encargo', 'Museo de la Prueba']);
  await p.locator('.trip-day-h >> text=Empezar').first().click(); await p.waitForSelector('.route-card', { timeout: 20000 }); await p.waitForTimeout(400); await p.locator('.start .main, .start button').first().click(); await p.waitForSelector('.sign', { timeout: 20000 });
  const linea = () => p.evaluate(async () => { const s = window.__mapa.map.getSource('route'), d = (await s.getData?.()) ?? s._data; return (d.features ?? [d]).filter((f) => f.geometry.type === 'LineString').flatMap((f) => f.geometry.coordinates); });
  // El reloj de las posiciones va por delante del de verdad: se anda a paso de persona sin tardar lo que una persona
  let reloj = 0; const llega = async () => { const l = await linea(), D = (a, b) => Math.hypot((b[0] - a[0]) * 0.761, b[1] - a[1]) * 111195; reloj = Math.max(reloj, Date.now()); const m = l.reduce((n, q, i) => (i ? n + Math.max(1, Math.round(D(l[i - 1], q) / 1.4)) : 0), 0); await drive(p, l, { v: 1.4, every: 12, desde: reloj }); reloj += m * 1000; const f = l[l.length - 1]; for (let i = 0; i < 6 && !(await p.locator('.page.visit').count()); i++) { reloj += 1000; await p.evaluate(([x, y, t]) => window.__atajo('loc', { lat: y, lng: x, acc: 5, speed: 0, brg: null, t, src: 'gps' }), [...f, reloj]); await p.waitForTimeout(500); } };
  await llega(); await p.waitForSelector('.page.visit', { timeout: 15000 }); await quieta(p); let t = await p.innerText('.page.visit');
  assert.match(t, /¡Has llegado!/); assert.match(t, new RegExp(nombres[0])); assert.match(t, /de visita, más o menos/); assert.match(t, new RegExp(`Después: ${nombres[1]}`)); assert.equal(await p.locator('.visit-go .btn').count(), 2); assert.match(t, /Ver información del lugar[\s\S]*Continuar ruta/);
  assert.equal(await p.locator('.sign').count(), 0, 'la navegación sigue detrás'); assert.equal((await log(p)).ends > 0 || (await p.evaluate(() => document.querySelector('.nav') === null)), true);
  // Mientras se visita no se calcula nada ni se arranca solo
  calls.length = 0; for (let i = 0; i < 5; i++) { reloj += 1000; await p.evaluate(([x, y, i, t]) => window.__atajo('loc', { lat: y + i * 0.0003, lng: x, acc: 5, speed: 1, brg: 0, t, src: 'gps' }), [-3.7038, 40.4168, i, reloj]); await p.waitForTimeout(300); }
  assert.ok(!calls.some((c) => /valhalla.*route|osrm/.test(c)), 'ha calculado rutas durante la visita'); assert.equal(await p.locator('.page.visit').count(), 1, 'ha seguido sola');
  // La ficha, y de vuelta a la visita
  await p.click('text=Ver información del lugar'); await p.waitForSelector(`.page-head h1:text-is("${nombres[0]}")`); await atras(p, 400); assert.equal(await p.locator('.page.visit').count(), 1);
  // Se cierra la aplicación y se vuelve a abrir: el día sigue donde estaba
  assert.equal((await p.evaluate(() => JSON.parse(localStorage.getItem('recorrido')))).state, 'here'); await atras(p, 400); await p.waitForSelector(`.outing:has-text("Estás en ${nombres[0]}")`);
  await p.click('.outing >> text=Continuar ruta'); await p.waitForSelector('.sign', { timeout: 20000 }); assert.equal(await p.locator('.page').count(), 0, 'el mapa no ha vuelto'); assert.ok(calls.filter((c) => /valhalla.*route/.test(c)).length >= 1, 'no ha calculado el tramo desde donde se está'); assert.match(await p.innerText('.nav'), /\d{1,2}:\d\d/, 'sin hora de llegada');
  await llega(); await p.waitForSelector(`.page.visit h1:text-is("${nombres[1]}")`, { timeout: 15000 }); await quieta(p);
  // Es la última: se acaba el día, y no queda nada en marcha
  assert.doesNotMatch(await p.innerText('.page.visit'), /Después:|Continuar ruta/); await p.click('text=Terminar el día'); await p.waitForSelector('text=/día 1: hecho\\. 2 visitas/'); await p.waitForFunction(() => !document.querySelector('.page')); assert.equal(await p.evaluate(() => localStorage.getItem('recorrido')), null); assert.equal(await p.locator('.outing').count(), 0); return p;
});
await b.close(); s.close(); console.log(fails ? `${fails} fallos` : 'todo bien'); process.exit(fails ? 1 : 0);await p.waitForTimeout(350); 
