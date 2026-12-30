// La parte nativa de verdad (las clases Java del APK) sobre un Android simulado, unida a la web en Chrome.
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path0 from 'node:path';
import { browser } from '../harness/serve.mjs';
import { g, world } from './world.mjs';
import { route } from '../data/router.mjs';
import { porCambios } from '../data/lugares.mjs';
import { ANDROID, SIM } from '../paths.mjs';
const K = SIM, APP = ANDROID;
const only = process.argv[3] ? new RegExp(process.argv[3]) : /./, SDKS = (process.argv[2] ?? '24,26,29,30,31,33,35,36').split(',').map(Number);
import fs from 'node:fs';
import { REGION_DIR, region } from './world.mjs';
const b = await browser(); let fails = 0, port = 18100;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Zona de los mapas del mundo: varios ficheros seguidos en uno solo, como los publica tools/mundo. */
let zoneMemo = null;
function zoneFile() {
  if (zoneMemo) return zoneMemo;
  const names = ['routing.bin.gz', 'search.json.gz'], bufs = names.map((n) => fs.readFileSync(`${REGION_DIR}/${n}`)), files = {};
  let off = 0; const head = Buffer.alloc(5000, 7), all = Buffer.concat([head, ...bufs]); off = head.length;
  names.forEach((n, i) => { files[n] = { off, size: bufs[i].length, sha256: region.files[n].sha256 }; off += bufs[i].length; });
  return (zoneMemo = { all, files });
}
async function phone(sdk, o = {}) {
  const pc = await b.newContext(); await world(pc); const pp = await pc.newPage();
  const seen = [];
  const proxy = http.createServer(async (q, r) => {
    if (q.url === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end('<link rel=icon href=data:,>');
    const [, host, ...rest] = q.url.split('/'), url = `https://${host}/${rest.join('/')}`; let body = ''; for await (const c of q) body += c; seen.push({ url, ua: q.headers['user-agent'], lang: q.headers['accept-language'], method: q.method, body, range: q.headers.range });
    // Paquetes de región: se sirven por rangos y despacio, para poder pausar a mitad
    if (host === 'github.com') {
      const name = rest[rest.length - 1], f = `${REGION_DIR}/${name}`, own = o.files?.[name];
      if (name !== 'zona.atz' && !own && !fs.existsSync(f)) return r.writeHead(404).end();
      const all = own ?? (name === 'zona.atz' ? zoneFile().all : fs.readFileSync(f)), m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? ''), from = m ? +m[1] : 0, to = m?.[2] ? +m[2] + 1 : all.length;
      r.writeHead(m ? 206 : 200, { 'content-type': 'application/octet-stream', 'content-length': to - from, ...(m ? { 'content-range': `bytes ${from}-${to - 1}/${all.length}` } : {}) });
      for (let i = from; i < to && !r.destroyed; i += 32768) { r.write(all.subarray(i, Math.min(to, i + 32768))); await wait(o.slow ?? 25); }
      return r.end();
    }
    const x = await pp.evaluate(async ([url, method, body]) => { try { const r = await fetch(url, { method, body: body || undefined, headers: body ? { 'content-type': 'application/x-www-form-urlencoded' } : {} }), a = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return { s: r.status, b: btoa(s), t: r.headers.get('content-type') }; } catch { return null; } }, [url, q.method, body]).catch(() => null); // la prueba pudo acabar con la petición en vuelo
    if (!x) return r.destroy(); r.writeHead(x.s, { 'content-type': x.t ?? 'application/octet-stream' }); r.end(Buffer.from(x.b, 'base64'));
  });
  await new Promise((ok) => proxy.listen(0, '127.0.0.1', ok)); await pp.goto(`http://127.0.0.1:${proxy.address().port}/`);
  const P = ++port, jar = sdk <= 24 ? 24 : sdk >= 36 ? 36 : 35;
  const env = { ...process.env }; delete env.JAVA_TOOL_OPTIONS; delete env._JAVA_OPTIONS;
  const err = [], files = path0.join(os.tmpdir(), `atajo-tel-${process.pid}-${P}`); let j;
  const boot = async (props = []) => {
    j = spawn('java', [`-Dsdk=${sdk}`, `-Dfiles=${files}`, `-Dassets=${APP}/app/src/main/assets`, `-Dstrings=${APP}/build/res-textos/values-es/strings.xml:${APP}/app/src/main/res/values/strings.xml`, ...(o.props ?? []), ...props, '-cp', `${K}/fakesout:${K}/harnessout:${APP}/build/classes:${K}/mock${jar}.jar`, 'Harness', P, proxy.address().port], { env });
    j.stderr.on('data', (d) => err.push(String(d))); await new Promise((ok, no) => { j.stdout.on('data', (d) => /listo/.test(d) && ok()); j.on('exit', () => no(new Error('java: ' + err.join('')))); });
  };
  await boot();
  const sys = async (cmd, p = {}) => { const r = await fetch(`http://127.0.0.1:${P}/__sys/${cmd}?${new URLSearchParams(p)}`); const t = await r.text(); if (!r.ok) throw new Error(`${cmd}: ${t}`); return JSON.parse(t); };
  const c = await b.newContext({ viewport: { width: 393, height: 830 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' }); await world(c, { localRegions: false });
  await c.addInitScript(() => {
    window.AtajoNative = new Proxy({}, { get: (_, n) => (typeof n !== 'string' ? undefined : (...a) => { const x = new XMLHttpRequest(); x.open('POST', '/__call/' + n, false); x.send(JSON.stringify(a.map((v) => (v === undefined ? '__undefined__' : v)))); if (x.status !== 200) throw new Error(`${n}: ${x.responseText}`); return JSON.parse(x.responseText) ?? undefined; }) });
    (async () => { for (;;) { try { const l = await (await fetch('/__js')).json(); for (const s of l) { const m = /^window\.__atajo&&__atajo\('(\w+)',([\s\S]*)\)$/.exec(s); if (!m) throw new Error('JS inesperado: ' + s); const d = JSON.parse(m[2]); (window.__ev ??= []).push([m[1], d]); window.__atajo?.(m[1], d); } } catch { await new Promise((r) => setTimeout(r, 200)); } } })();
  });
  const errs = [], page = async () => { const q = await c.newPage(); q.on('pageerror', (e) => errs.push(e.stack.slice(0, 500))); return q; }; let p = await page();
  return { sdk, sys, get p() { return p; }, seen, errs, err, files, open: async (q) => { await sys('launch', q); await p.goto(`http://127.0.0.1:${P}/index.html`); },
    /** Android cierra el proceso entero, sin avisar a nadie. Los ficheros, los ajustes y lo que guarda la página siguen en el teléfono. `why`: el motivo que dará después. */
    async die(why = 12) { j.removeAllListeners('exit'); const gone = new Promise((ok) => j.on('exit', ok)), old = p; old.removeAllListeners('pageerror'); j.kill('SIGKILL'); await gone; p = await page(); void old.close().catch(() => {}); await boot([`-Dcierre=${why}`]); await sys('grant', { p: FINE }); },
    /** El sistema ha matado solo el proceso de la página: la que había deja de existir y la aplicación abre otra. */
    async again() { const old = p; old.removeAllListeners('pageerror'); p = await page(); void old.close().catch(() => {}); await p.goto(`http://127.0.0.1:${P}/index.html`); },
    async close() { j.removeAllListeners('exit'); j.kill(); proxy.close(); await c.close(); await pc.close(); fs.rmSync(files, { recursive: true, force: true }); fs.rmSync(`${files}-prefs`, { force: true }); fs.rmSync(`${files}-cache`, { recursive: true, force: true }); } };
}
async function test(name, sdks, f, o) {
  if (!only.test(name)) return;
  for (const sdk of SDKS.filter((s) => sdks(s))) {
    const x = await phone(sdk, o), t = Date.now();
    try { await f(x); const s = await x.sys('state'); assert.deepEqual(s.crashes, []); assert.deepEqual(x.errs, []); console.log(`ok   API ${sdk}  ${name}  ${((Date.now() - t) / 1000).toFixed(1)} s`); }
    catch (e) { fails++; const s = await x.sys('state').catch(() => null); console.log(`MAL  API ${sdk}  ${name}\n   ${e.message.split('\n').slice(0, 8).join('\n   ')}\n   en ${(e.stack ?? '').split('\n').find((l) => l.includes('native.mjs'))?.trim() ?? '?'}\n   ${(s?.crashes ?? []).join('\n').slice(0, 1500)}\n   ${x.errs.join('\n')}\n   log: ${(s?.log ?? []).slice(-12).join(' ¦ ')}`); }
    await x.close();
  }
}
const decode = (s) => { const o = []; let i = 0, a = 0, b = 0; const n = () => { let r = 0, h = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << h; h += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }; while (i < s.length) { a += n(); b += n(); o.push([b / 1e6, a / 1e6]); } return o; };
const path = (a, z) => route(g, { locations: [{ lon: a[0], lat: a[1] }, { lon: z[0], lat: z[1] }], costing: 'auto' }).routes[0].legs[0].steps.flatMap((x) => decode(x.geometry));
const A = [-3.7038, 40.4168], Z = [-3.6907, 40.4235], FINE = 'android.permission.ACCESS_FINE_LOCATION,android.permission.ACCESS_COARSE_LOCATION';
const RAD = Math.PI / 180, D = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) * 111195, B = (a, b) => (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / RAD + 360) % 360;
async function drive(x, pts, n, v = 11) { let left = n, carry = 0; for (let i = 1; i < pts.length && left > 0; i++) { const d = D(pts[i - 1], pts[i]); for (let s = v - carry; s <= d && left > 0; s += v) { const k = s / d; await x.sys('loc', { lat: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k, lng: pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, v, b: B(pts[i - 1], pts[i]) }); await wait(1000); left--; carry = -(d - s); } carry = carry < 0 ? -carry : (carry + d) % v; } }
const all = () => true;
const until = async (x, f, what) => { for (let i = 0; i < 40; i++) { const s = await x.sys('state'); if (f(s)) return s; await wait(100); } assert.fail('no llega: ' + what); };

await test('primer arranque, permiso y posición', all, async (x) => {
  await x.open(); const p = x.p; await p.waitForSelector('text=Activa la ubicación para guiarte');
  assert.equal(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--sat').trim()), '30px');
  await p.click('text=Permitir ubicación'); await wait(200); let s = await x.sys('state'); assert.match(s.requested, /^1:.*FINE_LOCATION,.*COARSE/);
  await x.sys('answer', { ok: 1 }); s = await x.sys('loc', { lat: A[1], lng: A[0] }); assert.match(s.subs, x.sdk >= 31 ? /fused=2000/ : /gps=2000/); await p.waitForSelector('.card-loc', { state: 'detached', timeout: 4000 }); await p.waitForSelector('.puck', { state: 'visible' });
  await x.sys('sensor'); s = await x.sys('gps', { on: 0 }); await p.waitForSelector('text=La ubicación del móvil está apagada'); await p.click('text=Encender'); await wait(200); s = await x.sys('state'); assert.ok(s.log.some((l) => /abre android.settings.LOCATION_SOURCE_SETTINGS/.test(l)), s.log.join('|')); await x.sys('gps', { on: 1 }); await x.sys('loc', { lat: A[1], lng: A[0] }); await p.waitForSelector('.card-loc', { state: 'detached', timeout: 4000 });
  await x.sys('back'); await until(x, (s) => s.log.includes('a segundo plano'), 'salir con atrás');
  for (const q of x.seen) if (!/tiles/.test(q.url)) assert.match(q.ua, /^Atajo\/1\.0/);
});
await test('permiso: denegarlo dos veces lleva a los ajustes de la app; cerrar el aviso sin contestar, no; y si Android ya no lo enseña, se va directamente', (s) => [24, 30, 35].includes(s), async (x) => {
  await x.open(); const pide = async () => { await x.p.click('text=Permitir ubicación'); await wait(250); return x.sys('state'); }, contesta = async (q) => { await x.sys('tiempo', { s: 3 }); await x.sys('answer', q); await x.p.waitForSelector('.card-loc'); return x.sys('state'); }, ajustes = (s) => s.log.filter((l) => /APPLICATION_DETAILS_SETTINGS package:app.atajo/.test(l)).length;
  // Lo quita el sistema, o se cierra tocando fuera: no es un «no», y la próxima vez se vuelve a enseñar
  assert.match((await pide()).requested, /FINE_LOCATION/); await contesta({ cancel: 1 }); assert.match((await pide()).requested, /FINE_LOCATION/, 'cancelado'); assert.equal(ajustes(await contesta({ fuera: 1 })), 0); assert.match((await pide()).requested, /FINE_LOCATION/, 'cerrado sin contestar');
  // Un «no» se puede cambiar; con dos, Android ya no enseña el aviso y solo queda ir a los ajustes
  assert.equal(ajustes(await contesta({ ok: 0 })), 0); assert.match((await pide()).requested, /FINE_LOCATION/, 'tras el primer no'); assert.equal(ajustes(await contesta({ ok: 0 })), 0, 'acaba de decir que no: no se le lleva a ninguna parte');
  const s = await pide(); assert.equal(s.requested, ''); assert.equal(ajustes(s), 1, s.log.join('|'));
  // Denegado de antes (se ha borrado lo guardado): Android contesta en el acto y sin enseñar nada, así que se va a los ajustes a la primera
  await x.sys('olvida', { k: 'asked' }); assert.match((await pide()).requested, /FINE_LOCATION/); await x.sys('answer', { ok: 0 }); await wait(200); assert.equal(ajustes(await x.sys('state')), 2);
});
await test('navegar: voz, notificación, pantalla apagada y terminar', all, async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); await x.sys('loc', { lat: A[1], lng: A[0], v: 0 }); await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await wait(1200); await x.sys('state', { clear: 1 }); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await wait(500);
  let s = await x.sys('state'); assert.equal(s.wake, true); assert.equal(s.services, 1); assert.match(s.subs, x.sdk >= 31 ? /fused=1000/ : /gps=1000/); if (x.sdk >= 27) assert.equal(s.onLock, true); if (x.sdk >= 33) { assert.match(s.requested, /POST_NOTIFICATIONS/); await x.sys('answer', { ok: 1 }); }
  assert.ok(s.log.includes(`servicio en primer plano tipo ${x.sdk >= 29 ? 8 : 0}`), s.log.join('|')); if (x.sdk >= 31) assert.ok(s.log.includes('pip true'));
  await drive(x, path(A, Z), 7); s = await x.sys('state'); assert.ok(s.log.some((l) => /^DICE \S/.test(l)), 'no ha hablado: ' + s.log.join('|')); assert.ok(!s.log.some((l) => /sin foco/.test(l))); assert.match(s.notification, /\d+ (m|km) {2}.* \| .*Llegada \d\d:\d\d, quedan .* \| \[Terminar\] \| 144px \| /); if (x.sdk >= 36) assert.match(s.notification, /\| \d+ (m|km)$/);
  // pantalla apagada: la página se frena, pero el pulso y el GPS siguen
  await x.sys('stop'); s = await x.sys('state', { clear: 1 }); if (x.sdk >= 26 && x.sdk < 31) assert.ok(s.log.includes('entra en pip')); assert.equal(s.paused, false); assert.match(s.subs, /1000/); const ticks = await p.evaluate(() => new Promise((ok) => { let n = 0; const f = window.__atajo; window.__atajo = (e, d) => { if (e === 'tick') n++; f(e, d); }; setTimeout(() => { window.__atajo = f; ok(n); }, 3200); })); assert.ok(ticks >= 2 && ticks <= 4, `pulsos ${ticks}`);
  await x.sys('start'); await x.sys('back'); await p.waitForSelector('.modal'); await x.sys('back'); await p.waitForSelector('.modal', { state: 'detached', timeout: 4000 }); assert.ok(!(await x.sys('state')).log.includes('a segundo plano'));
  if (x.sdk >= 26) { await x.sys('pip', { on: 1 }); await p.waitForFunction(() => document.documentElement.classList.contains('pip'), null, { timeout: 4000 }); await x.sys('pip', { on: 0 }); }
  await x.sys('end'); await p.waitForSelector('.find-box'); await until(x, (s) => s.services === 0, 'el servicio sigue en marcha'); s = await x.sys('state'); assert.equal(s.services, 0); assert.equal(s.wake, false); assert.equal(s.notification, ''); assert.equal(s.ducked, false); assert.equal(s.onLock, false); assert.match(s.subs, /2000/); assert.ok(s.log.includes('pantalla normal'));
  await x.sys('stop'); s = await x.sys('state'); assert.equal(s.subs, '{}'); assert.equal(s.paused, true); assert.equal(s.compass, false); await x.sys('destroy');
});
await test('terminar la ruta, o que falle una descarga, antes de que arranque su servicio: ni se cierra la app ni queda el aviso', (s) => [24, 33, 36].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  await x.sys('busy', { ms: 500 }); await p.evaluate(() => { AtajoNative.navStart('{"title":"En 100 m","text":"Gira a la derecha"}'); AtajoNative.navStop(); }); await wait(1200);
  let s = await x.sys('state'); assert.deepEqual(s.crashes, []); assert.equal(s.services, 0, 'el servicio de la ruta sigue'); assert.equal(s.notification, ''); assert.equal(s.wake, false);
  await x.sys('busy', { ms: 2500 }); await p.evaluate(() => AtajoNative.download(JSON.stringify({ id: 'nada', name: 'Nada', manifest: { id: 'nada' }, files: [{ url: 'https://github.com/TsCesar/Atajo/releases/download/pruebas/no-existe', name: 'x.bin', size: 10, sha256: '0'.repeat(64) }] })));
  for (let i = 0; i < 80 && !(await p.evaluate(() => (window.__ev ?? []).some((e) => e[0] === 'download' && e[1].id === 'nada' && e[1].state === 'error'))); i++) await wait(200);
  await wait(800); s = await x.sys('state'); assert.deepEqual(s.crashes, []); assert.equal(s.services, 0, 'el servicio de descargas sigue'); assert.equal(s.notification, '');
  await x.sys('stop'); await x.sys('destroy');
});
await test('de conducir sin destino a una ruta, sin cortes', (s) => [24, 31, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); await x.sys('loc', { lat: A[1], lng: A[0], v: 0 }); await p.evaluate(() => document.querySelectorAll('.quick .pill')[2].click()); await p.waitForSelector('.bar-eta.free'); await until(x, (s) => s.services === 1 && s.wake && /Modo conducción/.test(s.notification), 'servicio en modo libre');
  await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await wait(600); if (await p.locator('.bar-eta.free').count()) await x.sys('end'); await p.waitForSelector('text=Cómo llegar', { timeout: 6000 }).catch(() => {}); if (!(await p.locator('text=Cómo llegar').count())) { await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.waitForSelector('text=Cómo llegar'); }
  await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); const s = await until(x, (s) => s.services === 1 && s.wake && /\d+ (m|km)/.test(s.notification), 'servicio en ruta'); assert.match(s.subs, /1000/);
});
await test('solo ubicación aproximada: avisa y pide la precisa', (s) => [31, 35].includes(s), async (x) => {
  await x.sys('grant', { p: 'android.permission.ACCESS_COARSE_LOCATION' }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); await x.sys('loc', { lat: A[1], lng: A[0], acc: 1800 }); await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Iniciar'); await p.click('text=Usar la precisa'); const s = await until(x, (s) => /FINE_LOCATION/.test(s.requested), 'diálogo de ubicación precisa'); assert.equal(s.services, 1);
});
await test('WebView anticuado o ausente: lo explica en pantalla', (s) => [24, 35].includes(s), async (x) => { await x.sys('launch'); await until(x, (s) => s.log.includes('texto en pantalla'), 'explicación'); await x.sys('stop'); await x.sys('start'); await x.sys('back'); await x.sys('destroy'); }, { props: ['-Dchrome=83'] });
await test('sin WebView: lo explica en pantalla', (s) => s === 35, async (x) => { await x.sys('launch'); await until(x, (s) => s.log.includes('texto en pantalla'), 'explicación'); await x.sys('stop'); await x.sys('start'); await x.sys('back'); await x.sys('destroy'); }, { props: ['-Dnowebview=1'] });

const events = (x, name) => x.p.evaluate((n) => (window.__ev ?? []).filter((e) => e[0] === n).map((e) => e[1]), name);
/** Espera a que lleguen n eventos (la página los recibe con cierto retraso cuando la máquina va cargada). */
const eventsN = async (x, name, n) => { for (let i = 0; i < 40; i++) { const e = await events(x, name); if (e.length >= n) return e; await wait(150); } return events(x, name); };
await test('satélites y movimiento: sin señal se sabe, y parado en un túnel también', (s) => [24, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); await x.sys('loc', { lat: A[1], lng: A[0], v: 0 });
  let s = await until(x, (s) => s.gnssCb, 'escucha de satélites'); assert.equal(s.accel, false, 'el acelerómetro solo navegando');
  await x.sys('gnss', { n: 14, used: 0 }); await x.sys('gnss', { n: 14, used: 9 }); for (let i = 0; i < 20 && (await events(x, 'gnss')).length < 2; i++) await wait(150); assert.deepEqual((await events(x, 'gnss')).map((g) => g.used), [0, 9], JSON.stringify((await x.sys('state')).log.slice(-8)));
  await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Iniciar'); await p.waitForSelector('.sign');
  await until(x, (s) => s.accel, 'acelerómetro en ruta'); await x.sys('accel', { sd: 0.02 }); await x.sys('accel', { sd: 0.02 }); await x.sys('accel', { sd: 0.6 });
  assert.deepEqual((await eventsN(x, 'motion', 2)).map((m) => m.state), ['still', 'moving']);
  await p.click('.bar-x'); s = await until(x, (s) => !s.accel, 'acelerómetro apagado al terminar');
});
await test('posición guardada antigua: se avisa como antigua; Android 11+ pide una nueva al momento', (s) => [24, 30, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.sys('lastknown', { lat: A[1], lng: A[0], age: 600 }); await x.open(); const p = x.p;
  await p.waitForSelector('text=Última posición conocida', { timeout: 6000 }); const l = (await events(x, 'loc'))[0]; assert.equal(l.old, true); assert.equal(l.src, 'network');
  const s = await x.sys('state'); assert.equal(s.log.some((m) => /posición rápida/.test(m)), x.sdk >= 30);
  await x.sys('loc', { lat: A[1], lng: A[0] }); await p.waitForSelector('text=Última posición conocida', { state: 'detached', timeout: 4000 });
});
await test('red, ficheros, batería y enlaces atajo://', (s) => [24, 26, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const info = await p.evaluate(() => JSON.parse(AtajoNative.info())); assert.equal(info.battery, false); assert.deepEqual(info.net, { online: true, metered: false, validated: true, type: 'wifi' });
  await x.sys('net', { on: 0 }); await x.sys('net', { on: 1, wifi: 0, metered: 1 }); assert.deepEqual((await eventsN(x, 'net', 2)).map((n) => [n.online, n.type, n.metered]), [[false, 'none', false], [true, 'cell', true]]);
  // Al perder la red, Android puede seguir dándola como activa cuando llega el aviso, y no avisa otra vez: hay que creer al aviso
  await x.sys('net', { on: 0, late: 1 }); assert.deepEqual((await eventsN(x, 'net', 3)).slice(2).map((n) => [n.online, n.type]), [[false, 'none']], 'sigue creyendo que hay conexión'); assert.equal(await p.evaluate(() => JSON.parse(AtajoNative.info()).net.online), false);
  await x.sys('net', { on: 1, wifi: 1 }); assert.deepEqual((await eventsN(x, 'net', 4)).slice(3).map((n) => [n.online, n.type, n.metered]), [[true, 'wifi', false]]);
  await p.evaluate(() => AtajoNative.settings('battery')); await until(x, (s) => s.log.some((m) => /IGNORE_BATTERY_OPTIMIZATION_SETTINGS/.test(m)), 'ajustes de batería');
  await p.evaluate(() => AtajoNative.saveFile('favoritos.json', 'application/json', '{"sitios":["Casa de Ana ñ €"]}')); await until(x, (s) => s.log.some((m) => /CREATE_DOCUMENT/.test(m)), 'diálogo de guardar');
  await x.sys('doc', { name: 'favoritos.json' }); assert.deepEqual(await eventsN(x, 'saved', 1), [true]);
  await p.evaluate(() => AtajoNative.openFile()); await until(x, (s) => s.log.some((m) => /OPEN_DOCUMENT/.test(m)), 'diálogo de abrir'); await x.sys('doc', { name: 'favoritos.json' });
  assert.deepEqual(await eventsN(x, 'opened', 1), ['{"sitios":["Casa de Ana ñ €"]}']);
  await p.evaluate(() => AtajoNative.openFile()); await wait(200); await x.sys('doc', {}); assert.deepEqual((await eventsN(x, 'opened', 2)).at(-1), null, 'cancelar abre nada');
  await x.sys('intent', { data: 'atajo://navigate?lat=40.4235&lng=-3.6907&mode=car' }); await wait(300); assert.ok((await events(x, 'link')).includes('atajo://navigate?lat=40.4235&lng=-3.6907&mode=car'));
});
await test('batería y temperatura para los gráficos automáticos', (s) => [24, 28, 29, 35].includes(s), async (x) => {
  await x.sys('power', { save: 0, level: 80, charging: 1, thermal: 0 }); await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const info = await p.evaluate(() => JSON.parse(AtajoNative.info()));
  // isCharging existe desde Android 6 y el estado térmico desde Android 10: antes se informa como desconocido
  assert.deepEqual(info.power, { save: false, level: 80, charging: true, thermal: x.sdk >= 29 ? 0 : -1 });
  await x.sys('power', { save: 1, level: 14, charging: 0, thermal: 2 }); await x.sys('stop'); await x.sys('start');
  let ev = [];
  for (let i = 0; i < 40 && !ev.some((e) => e.save); i++) { await wait(150); ev = await events(x, 'power'); }
  assert.deepEqual(ev.at(-1), { save: true, level: 14, charging: false, thermal: x.sdk >= 29 ? 2 : -1 });
});
await test('simular sin permiso de ubicación no rompe nada', (s) => s >= 34 || s === 24, async (x) => {
  await x.open(); const p = x.p; await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('text=Todavía no sé dónde estás'); await wait(3500); assert.equal((await x.sys('state')).services, 0);
});
await test('arranque desde un acceso directo y desde un enlace compartido', (s) => [24, 30, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open({ data: 'atajo:gasolineras', action: 'android.intent.action.VIEW' }); await x.p.waitForSelector('.row .price', { timeout: 15000 });
  await x.sys('intent', { action: 'android.intent.action.SEND', text: 'Quedamos aquí: https://maps.google.com/maps?q=40.4235%2C-3.6907 "ojo" \\ y\nlínea' }); await x.p.waitForSelector('.place h1');
});
await test('botón de voz del manos libres: abre el dictado, con la app cerrada y con ella delante', (s) => [24, 30, 35].includes(s), async (x) => {
  const heard = async () => (await x.sys('state', { clear: 1 })).log.filter((l) => /RECOGNIZE_SPEECH/.test(l)).length;
  await x.sys('grant', { p: FINE }); await x.open({ action: 'android.intent.action.VOICE_COMMAND' }); await x.p.waitForSelector('.find-box'); await wait(500); assert.equal(await heard(), 1, 'al arrancar');
  await x.sys('intent', { action: 'android.intent.action.VOICE_COMMAND' }); await wait(300); assert.equal(await heard(), 1, 'con la app abierta');
});
await test('el sistema cierra la página en plena ruta: sigue sola, con el servicio y el GPS en marcha', (s) => s >= 26 && s !== 29, async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); await x.sys('loc', { lat: A[1], lng: A[0], v: 0 }); await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); await wait(500);
  await x.sys('kill'); let s = await x.sys('state'); assert.equal(s.services, 1, 'el servicio no se para mientras se recarga'); assert.match(s.subs, /1000/); await x.again(); await x.p.waitForSelector('.sign'); assert.equal(await x.p.locator('text=Ibas hacia').count(), 0);
  s = await until(x, (s) => s.log.some((l) => /DICE Sigo con la ruta/.test(l)), 'sigue sola'); assert.equal(s.services, 1); assert.equal(s.wake, true); assert.equal(s.log.filter((l) => /^carga/.test(l)).length, 2);
  // Dos cierres seguidos no son falta de memoria: se explica, y no se queda el GPS encendido para nadie
  await x.sys('kill'); s = await until(x, (s) => s.services === 0 && s.log.includes('texto en pantalla'), 'servicio parado'); assert.equal(s.wake, false); assert.match(s.subs, /2000/);
});
await test('el sistema cierra la página y no queda viaje que seguir: se para el servicio', (s) => [28, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); await p.evaluate(() => { AtajoNative.navStart('{"title":"En ruta","text":""}'); AtajoNative.location('nav'); }); await until(x, (s) => s.services === 1, 'servicio');
  await x.sys('kill'); await x.again(); await x.p.waitForSelector('.find-box'); const s = await until(x, (s) => s.services === 0, 'servicio parado'); assert.equal(s.wake, false);
});
const enRuta = async (x, data) => { await x.sys('grant', { p: FINE }); await x.open(data); await x.p.waitForSelector('.find-box'); await x.sys('loc', { lat: A[1], lng: A[0], v: 0 }); await x.sys('intent', { data: `geo:0,0?q=${Z[1]},${Z[0]}(Casa de Ana)` }); await x.p.click('text=Cómo llegar'); await x.p.waitForSelector('.route-card'); await x.p.click('text=Iniciar'); await x.p.waitForSelector('.sign'); await wait(700); };
await test('Android cierra la aplicación entera en plena ruta: la vuelve a abrir y sigue sola, sin repetir el enlace', (s) => [24, 30, 36].includes(s), async (x) => {
  // Abierta desde un enlace de otra aplicación: al volver no se puede atender otra vez
  await enRuta(x, { data: 'geo:40.4300,-3.7000?q=40.4300,-3.7000(Otro sitio)', task: 7 }); assert.ok(fs.existsSync(`${x.files}/ruta-en-marcha`));
  await x.die(); await x.open({ data: 'geo:40.4300,-3.7000?q=40.4300,-3.7000(Otro sitio)', task: 7 }); await x.p.waitForSelector('.sign'); let s = await until(x, (s) => s.log.some((l) => /DICE Sigo con la ruta hacia Casa de Ana/.test(l)), 'sigue sola');
  assert.equal(await x.p.locator('text=Ibas hacia').count(), 0); assert.equal(await x.p.locator('text=Otro sitio').count(), 0, 'ha repetido el enlace'); s = await until(x, (s) => s.services === 1, 'servicio'); assert.equal(s.wake, true);
  // Si se vuelve a cerrar enseguida, algo va mal: se pregunta en vez de insistir
  await x.die(); await x.open({ task: 7 }); await x.p.waitForSelector('text=Ibas hacia Casa de Ana'); await wait(600); s = await x.sys('state'); assert.equal(s.services, 0); assert.equal(await x.p.locator('.sign').count(), 0);
  // Con la pantalla apagada esa pregunta no la ve nadie: el servicio, que Android también levanta, lo avisa con sonido. Al tocarlo sigue, aunque la pregunta ya no esté
  await x.sys('servicio'); await until(x, (s) => /Toca para seguir hacia Casa de Ana/.test(s.cut), 'aviso'); await x.p.waitForSelector('text=Ibas hacia', { state: 'detached', timeout: 20000 });
  await x.sys('intent', { again: 1 }); await x.p.waitForSelector('.sign'); s = await until(x, (s) => s.services === 1 && !s.cut, 'sigue, y el aviso se quita');
});
await test('Android cierra la aplicación en segundo plano y en ruta: lo avisa, y al tocar el aviso sigue', (s) => [24, 30, 36].includes(s), async (x) => {
  await enRuta(x, { task: 3 }); await x.sys('stop'); await x.die(); await x.sys('servicio'); let s = await until(x, (s) => s.cut, 'aviso'); assert.equal(s.cut, 'Atajo ha dejado de guiarte | Android ha cerrado la aplicación. Toca para seguir hacia Casa de Ana.');
  s = await until(x, (s) => s.services === 0, 'el servicio no se queda'); assert.equal(s.wake, false);
  // Aunque hayan pasado diez minutos: lo ha pedido la persona
  const old = Date.now() / 1000 - 600; fs.utimesSync(`${x.files}/ruta-en-marcha`, old, old);
  await x.open({ task: 3, again: 1 }); await x.p.waitForSelector('.sign'); s = await until(x, (s) => s.services === 1, 'servicio'); assert.equal(s.cut, '', 'el aviso sobra'); assert.equal(await x.p.locator('text=Ibas hacia').count(), 0);
  // Terminada de verdad, no queda nada que seguir
  await x.sys('end'); await x.p.waitForSelector('.find-box'); for (let i = 0; i < 20 && fs.existsSync(`${x.files}/ruta-en-marcha`); i++) await wait(100); assert.ok(!fs.existsSync(`${x.files}/ruta-en-marcha`));
  await x.die(); await x.sys('servicio'); await wait(500); assert.equal((await x.sys('state')).cut, '', 'avisa de una ruta ya terminada');
});
await test('si la cerró la persona, o hace rato, no sigue sola: pregunta', (s) => [30, 36].includes(s), async (x) => {
  await enRuta(x, { task: 4 }); await x.die(10); await x.open({ task: 5 }); await x.p.waitForSelector('text=Ibas hacia Casa de Ana'); assert.equal((await x.sys('state')).services, 0);
  await x.p.click('text=Seguir'); await x.p.waitForSelector('.sign'); await wait(500); const old = Date.now() / 1000 - 600; fs.utimesSync(`${x.files}/ruta-en-marcha`, old, old);
  await x.die(); await x.open({ task: 5 }); await x.p.waitForSelector('text=Ibas hacia Casa de Ana'); assert.equal((await x.sys('state')).services, 0);
});
await test('la posición buena manda aunque el proveedor combinado dé una mala, y se pide ayuda si tarda', (s) => [24, 31, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); const src = async () => (await events(x, 'loc')).map((l) => `${l.src} ${l.acc}`);
  if (x.sdk >= 31) {
    await x.sys('loc', { p: 'fused', lat: A[1], lng: A[0], acc: 900 }); await x.sys('loc', { p: 'gps', lat: A[1], lng: A[0], acc: 8 }); await x.sys('loc', { p: 'fused', lat: A[1] + 0.004, lng: A[0], acc: 900 }); await x.sys('loc', { p: 'network', lat: A[1] + 0.01, lng: A[0], acc: 600 }); await x.sys('loc', { p: 'fused', lat: A[1], lng: A[0], acc: 9 });
    await eventsN(x, 'loc', 3); assert.deepEqual(await src(), ['fused 900', 'gps 8', 'fused 9']);
  } else {
    await x.sys('loc', { p: 'network', lat: A[1], lng: A[0], acc: 600 }); await x.sys('loc', { p: 'gps', lat: A[1], lng: A[0], acc: 8 }); await x.sys('loc', { p: 'network', lat: A[1] + 0.01, lng: A[0], acc: 600 });
    await eventsN(x, 'loc', 2); assert.deepEqual(await src(), ['network 600', 'gps 8']);
  }
  // Un cuarto de minuto sin nada reciente: se piden la hora y las órbitas de los satélites
  await wait(15500); const s = await x.sys('state'); assert.deepEqual(s.log.filter((l) => /^ayuda GPS/.test(l)), ['ayuda GPS force_time_injection', x.sdk >= 31 ? 'ayuda GPS force_psds_injection' : 'ayuda GPS force_xtra_injection']);
});
await test('empezar una ruta no apaga el receptor, las posiciones van con un reloj que no salta y con internet se guardan las órbitas para otro día', (s) => [24, 28, 33, 36].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); await x.sys('loc', { p: 'gps', lat: A[1], lng: A[0], acc: 6 }); let s = await until(x, (s) => s.log.some((l) => /^ayuda GPS/.test(l)), 'con internet se piden las órbitas');
  assert.equal(s.log.filter((l) => /^ayuda GPS force_(psds|xtra)/.test(l)).length, 1);
  await p.evaluate(() => { AtajoNative.location('nav'); }); await until(x, (s) => /=1000/.test(s.subs), 'una posición por segundo'); await p.evaluate(() => AtajoNative.location('browse')); s = await until(x, (s) => /=2000/.test(s.subs), 'cada dos');
  assert.deepEqual(s.log.filter((l) => l === 'GPS dado de baja'), [], 'cambiar el ritmo apagaba el receptor');
  // Lo que llega a la página va fechado con el mismo reloj que ella consulta, y ese no depende de la hora del teléfono
  const l = (await events(x, 'loc'))[0], r = await p.evaluate(() => { const now = Date.now, a = AtajoNative.clock(); Date.now = () => now() - 7200e3; const b = AtajoNative.clock(); Date.now = now; return { a, b, now: now() }; });
  assert.ok(Math.abs(r.a - r.now) < 5000 && r.b >= r.a && r.b - r.a < 2000, JSON.stringify(r)); assert.ok(l.t <= r.a && r.a - l.t < 20000, `${r.a - l.t} ms`);
  // Hoy ya se han pedido: al volver a abrir no se repite
  const n = s.log.length; await x.die(); await x.open(); await x.p.waitForSelector('.find-box'); await wait(1200); s = await x.sys('state'); assert.equal(s.log.slice(0).filter((l) => /^ayuda GPS force_(psds|xtra)/.test(l)).length <= 1, true, `${n}`);
});
await test('si el receptor se cuelga con satélites a la vista se le vuelve a pedir, mirando el mapa y en ruta; donde no los hay, no se le toca', (s) => [24, 33].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const pos = () => x.sys('loc', { p: 'gps', lat: A[1], lng: A[0], acc: 6 }), bajas = async () => (await x.sys('state')).log.filter((l) => l === 'GPS dado de baja').length;
  /** Tantos segundos con ese cielo, sin una sola posición. El reloj se adelanta a trozos y se deja pasar una vuelta del vigilante (10 s) */
  const cielo = async (sec, sky, cuantas) => { for (let s = 0; s < sec; s += 10) { await x.sys('tiempo', { s: 10 }); await x.sys('gnss', sky); } for (let i = 0; i < 22 && (await bajas()) < cuantas; i++) { await x.sys('gnss', sky); await wait(500); } return bajas(); };
  const fuertes = { n: 14, used: 0, loud: 9 }, techo = { n: 6, used: 0, loud: 0 };
  // Aún no ha dado ninguna: sin internet está bajando las órbitas, y cortarle sería empezar otra vez. Al minuto y medio sí
  assert.equal(await cielo(60, fuertes, 1), 0, 'a la primera posición se le da más tiempo'); assert.equal(await cielo(20, fuertes, 1), 1, 'mirando el mapa se quedaba buscando satélites para siempre'); assert.match((await x.sys('state')).subs, /gps=2000/);
  assert.ok((await eventsN(x, 'nudge', 1))[0] >= 90, 'la página lo apunta para el diagnóstico');
  // Ya las daba y se calla
  await pos(); assert.equal(await cielo(20, fuertes, 2), 2, 'mirando el mapa');
  await pos(); await p.evaluate(() => AtajoNative.location('nav')); await until(x, (s) => /=1000/.test(s.subs), 'en ruta');
  // Un garaje: dos minutos sin un solo satélite
  assert.equal(await cielo(120, techo, 3), 2, 'sin señal, apagarlo y encenderlo solo retrasa la primera posición');
  assert.equal(await cielo(0, fuertes, 3), 3); const s = await x.sys('state'); assert.match(s.subs, /gps=1000/);
  const g = (await events(x, 'gnss')).at(-1); assert.deepEqual([g.used, g.view, g.strong], [0, 14, 9]);
});
await test('un receptor con el reloj tres horas atrasado, o que no dice cuánto se equivoca, también sirve; una posición guardada no se da por actual', (s) => [24, 33].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const H = 3 * 3600e3, manda = (q) => x.sys('loc', { p: 'gps', lat: A[1], lng: A[0], acc: 6, ...q }), ultima = async () => { await wait(250); const l = (await events(x, 'loc')).at(-1); return { ...l, hace: (await p.evaluate(() => AtajoNative.clock())) - l.t }; };
  // Tres guardadas que llegan de golpe: son de cuando eran
  for (let i = 3; i > 0; i--) await manda({ atraso: H + i * 1000 }); let l = await ultima(); assert.ok(l.hace > H - 5000, `${l.hace} ms`);
  // Dos veces la misma, separadas: tampoco es de ahora
  await manda({ atraso: H }); await wait(1500); await manda({ atraso: H + 1500 }); l = await ultima(); assert.ok(l.hace > H - 5000, `${l.hace} ms`);
  // Llega una de antenas, que es de ahora. En directo, una por segundo, con un reloj que se para mientras el equipo duerme: se descartaban todas por viejas
  await x.sys('loc', { p: 'network', lat: A[1] + 0.001, lng: A[0], acc: 30 }); l = await ultima(); assert.equal(l.src, 'network');
  for (let i = 0; i < 4; i++) { await wait(1000); await manda({ atraso: H }); } l = await ultima(); assert.ok(l.hace < 2500 && l.src === 'gps' && Math.abs(l.late - 10800) < 3, JSON.stringify(l)); await p.waitForSelector('.puck', { timeout: 5000 });
  // Cero metros de error es que no lo sabe
  await wait(1000); await manda({ acc: 0 }); l = await ultima(); assert.equal(l.acc, 50); assert.ok(l.hace < 2500 && l.late === 0);
});
await test('giro del coche en ruta, permiso que llega con la ruta empezada y ahorro de batería que apaga el GPS', (s) => [24, 28, 35].includes(s), async (x) => {
  await x.sys('power', { save: 1, level: 40, location: 1 }); await x.open(); const p = x.p; await p.waitForSelector('.card-loc');
  assert.equal(await p.evaluate(() => JSON.parse(AtajoNative.info()).darkOff), x.sdk >= 28);
  await p.evaluate(() => AtajoNative.navStart('{"title":"En ruta","text":"Casa"}')); await wait(200); assert.equal((await x.sys('state')).services, 0, 'sin permiso no puede haber servicio de ubicación');
  await p.evaluate(() => { AtajoNative.location('nav'); AtajoNative.requestLocation(); }); await wait(200); if (/POST_NOTIFICATIONS/.test((await x.sys('state')).requested)) { await x.sys('answer', { ok: 1 }); await p.evaluate(() => AtajoNative.requestLocation()); await wait(200); } await x.sys('answer', { ok: 1 });
  let s = await until(x, (s) => s.services === 1 && /En ruta/.test(s.notification), 'el servicio arranca al dar el permiso'); assert.equal(s.gyro, true);
  await x.sys('giro', { deg: 90 }); await wait(600); await x.sys('giro', { deg: -30 }); await wait(600); await x.sys('giro', { deg: 0 }); const t = await eventsN(x, 'turn', 3); assert.ok(Math.abs(Math.max(...t) - 90) < 6 && Math.abs(t.at(-1) - 60) < 6, JSON.stringify(t));
  await p.evaluate(() => { AtajoNative.navStop(); AtajoNative.location('browse'); }); s = await until(x, (s) => !s.gyro && s.services === 0, 'giroscopio apagado al terminar');
});
await test('voces, dictado, teclado y llamadas', (s) => [24, 29, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await x.sys('loc', { lat: A[1], lng: A[0] }); await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); await p.click('.row >> text=Voz y sonidos'); await wait(400); const v = await p.evaluate(() => JSON.parse(AtajoNative.voices())); assert.deepEqual(v.map((z) => [z.id, z.region, z.net]), [['es-es-a', 'ES', false], ['es-es-net', 'ES', true], ['spa-b', 'ES', false], ['es-us-x', 'US', false]]);
  await p.selectOption('select >> nth=0', 'spa-b').catch(async () => { for (const s of await p.locator('select').all()) if ((await s.innerText()).includes('Voz 1')) await s.selectOption('spa-b'); }); await wait(600); let s = await x.sys('state', { clear: 1 }); assert.ok(s.log.includes('voz spa-b'), s.log.join('|')); assert.ok(s.log.some((l) => /^DICE En 300 metros/.test(l)));
  await x.sys('mode', { m: 2 }); await p.evaluate(() => AtajoNative.speak('Durante una llamada', false, 'alert')); await wait(300); s = await x.sys('state', { clear: 1 }); assert.ok(!s.log.some((l) => /DICE|suena/.test(l)), s.log.join('|')); await x.sys('mode', { m: 0 });
  await p.evaluate(() => { AtajoNative.speak('uno', false, ''); AtajoNative.speak('', false, 'speed'); AtajoNative.speak('dos', false, 'alert'); }); await wait(2600); s = await x.sys('state', { clear: 1 }); assert.deepEqual(s.log.filter((l) => /DICE|suena/.test(l)), ['DICE uno', 'suena 2', 'suena 1', 'DICE dos']); assert.equal(s.ducked, false);
  await p.evaluate(() => { AtajoNative.speak('larga '.repeat(20), false, ''); AtajoNative.speak('urgente', true, ''); }); await wait(500); s = await x.sys('state', { clear: 1 }); assert.equal(s.log.filter((l) => /DICE/.test(l)).at(-1), 'DICE urgente');
  await x.sys('back'); await wait(200); await x.sys('back'); await p.click('.find-box'); await p.click('[aria-label="Buscar por voz"]'); await wait(150); assert.ok((await x.sys('state')).log.some((l) => /RECOGNIZE_SPEECH/.test(l))); await x.sys('speech', { text: 'calle de "pelayo"' }); await wait(500); assert.equal(await p.inputValue('input[type=search]'), 'calle de "pelayo"');
  s = await x.sys('insets', { t: 83, b: 50, ime: 800 }); assert.ok(s.log.includes('relleno 800'), s.log.join('|'));
});
await test('regiones: descarga reanudable, solo con wifi, comprobación SHA-256, servir a la página y borrar', (s) => [24, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const files = ['routing.bin.gz', 'search.json.gz'].map((name) => ({ url: `https://github.com/TsCesar/Atajo/releases/download/pruebas/${name}`, name, size: region.files[name].size, sha256: region.files[name].sha256 }));
  const job = (extra = {}) => JSON.stringify({ id: region.id, name: region.name, manifest: region, files, wifiOnly: true, ...extra });
  const last = () => p.evaluate(() => (window.__ev ?? []).filter((e) => e[0] === 'download').map((e) => e[1]).at(-1));
  const waitState = async (st, ms = 20000) => { for (let t = Date.now(); Date.now() - t < ms; await wait(100)) { const l = await last(); if (l && (typeof st === 'function' ? st(l) : l.state === st)) return l; } assert.fail(`no llega a ${st}: ${JSON.stringify(await last())}`); };
  await p.evaluate((j) => AtajoNative.download(j), job());
  await waitState((l) => l.state === 'downloading' && l.done > 100000);
  await p.evaluate((id) => AtajoNative.downloadPause(id), region.id);
  const paused = await waitState('paused'); await wait(400);
  assert.equal(JSON.parse(await p.evaluate(() => AtajoNative.downloads()))[0].done, paused.done, 'sigue descargando en pausa');
  // Con datos móviles y «solo wifi», espera; al volver la wifi sigue donde estaba (con Range)
  await x.sys('net', { on: 1, wifi: 0, metered: 1 });
  await p.evaluate((j) => AtajoNative.download(j), job());
  await waitState('waiting');
  await x.sys('net', { on: 1, wifi: 1, metered: 0 });
  await waitState('done', 40000);
  assert.ok(x.seen.some((q) => q.url.includes('/releases/download/pruebas/') && /^bytes=[1-9]/.test(q.range ?? '')), 'no ha reanudado con Range');
  assert.ok(x.seen.filter((q) => q.url.includes('/releases/download/pruebas/')).every((q) => /^Atajo\//.test(q.ua ?? '')), 'falta el agente de usuario de Atajo');
  // Solo se baja de donde publica Atajo: otro servidor, un usuario en la dirección o un nombre parecido se rechazan
  for (const url of ['https://otro.example/x', 'http://github.com/TsCesar/x', 'https://github.com@otro.example/x', 'https://github.com.otro.example/x', 'https://objetos-githubusercontent.com/x', 'https://github.com:8443/x']) {
    const n = await p.evaluate(([j, url]) => { const o = JSON.parse(j); o.id = 'otra-zona'; o.files[0].url = url; const r = AtajoNative.download(JSON.stringify(o)); return JSON.parse(AtajoNative.downloads()).filter((d) => d.id === 'otra-zona').length + (r ? 0 : 0); }, [job(), url]);
    assert.equal(n, 0, `ha aceptado ${url}`);
  }
  const list = JSON.parse(await p.evaluate(() => AtajoNative.regions()));
  assert.equal(list.length, 1); assert.equal(list[0].id, region.id); assert.ok(list[0].disk > 1e6);
  // La página lee el grafo ya descomprimido y los demás a trozos, por la dirección: con la cabecera Range, la WebView le quita otra vez el principio
  const got = await p.evaluate(async (id) => { const a = await fetch(`regiones/${id}/routing.bin`); const all = await (await fetch(`regiones/${id}/region.json`)).text(), b = await fetch(`regiones/${id}/region.json?trozo=40-59`); return [a.status, (await a.arrayBuffer()).byteLength, b.status, (await b.text()) === all.slice(40, 60)]; }, region.id);
  assert.deepEqual(got, [200, region.files['routing.bin.gz'].raw, 200, true]);
  assert.equal((await p.evaluate(() => fetch('regiones/..%2F..%2Fx/routing.bin').then((r) => r.status))), 404);
  // Un fichero que no coincide con su SHA-256 no se instala
  await p.evaluate((j) => AtajoNative.download(j), JSON.stringify({ id: 'mala', name: 'Mala', manifest: { ...region, id: 'mala' }, files: [{ ...files[1], sha256: '0'.repeat(64) }] }));
  const bad = await waitState((l) => l.id === 'mala' && l.state === 'error', 30000);
  assert.equal(bad.error, 'danada');
  assert.equal(JSON.parse(await p.evaluate(() => AtajoNative.regions())).length, 1, 'ha instalado una región dañada');
  await p.evaluate(() => AtajoNative.downloadCancel('mala'));
  assert.equal(await p.evaluate((id) => AtajoNative.regionDelete(id), region.id), true);
  assert.equal(JSON.parse(await p.evaluate(() => AtajoNative.regions())).length, 0);
  assert.ok(JSON.parse(await p.evaluate(() => AtajoNative.storage())).free > 0);
  await x.sys('stop'); await x.sys('destroy');
}, { slow: 30 });
await test('mapas del mundo: una zona por tramos de un solo fichero, con pausa y sin volver a bajar lo que no cambia', (s) => [24, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const z = zoneFile(), files = Object.entries(z.files).map(([name, f]) => ({ url: 'https://github.com/TsCesar/Atajo/releases/download/pruebas/zona.atz', name, ...f })), man = { ...region, id: 'lu-zona', name: 'Zona', kind: 'zona', files: z.files };
  const job = (v) => JSON.stringify({ id: 'lu-zona', name: 'Zona', manifest: { ...man, version: v }, files, wifiOnly: false });
  const last = () => p.evaluate(() => (window.__ev ?? []).filter((e) => e[0] === 'download').map((e) => e[1]).at(-1));
  const until = async (ok, ms = 30000) => { for (let t = Date.now(); Date.now() - t < ms; await wait(100)) { const l = await last(); if (l && ok(l)) return l; } assert.fail(JSON.stringify(await last())); };
  await p.evaluate((j) => AtajoNative.download(j), job('2026-12-01')); await until((l) => l.state === 'downloading' && l.done > 150000);
  await p.evaluate(() => AtajoNative.downloadPause('lu-zona')); await until((l) => l.state === 'paused'); await wait(300); await p.evaluate((j) => AtajoNative.download(j), job('2026-12-01')); await until((l) => l.state === 'done', 45000);
  const asked = x.seen.filter((q) => q.url.endsWith('zona.atz')).map((q) => /bytes=(\d+)-(\d+)/.exec(q.range ?? '')?.slice(1).map(Number)); const f0 = files[0];
  assert.ok(asked.every(Boolean), 'todo por tramos'); assert.ok(asked.some(([a]) => a > f0.off && a < f0.off + f0.size), 'sigue a mitad de un tramo tras la pausa'); assert.ok(asked.every(([, b]) => files.some((f) => b === f.off + f.size - 1)), 'nunca pide más de su tramo');
  assert.deepEqual(await p.evaluate(async () => { const a = await fetch('regiones/lu-zona/routing.bin'); return [a.status, (await a.arrayBuffer()).byteLength]; }), [200, region.files['routing.bin.gz'].raw]);
  // Versión nueva con los mismos ficheros: se copian, no se descargan otra vez
  const n = x.seen.filter((q) => q.url.endsWith('zona.atz')).length; await p.evaluate(() => (window.__ev = [])); await p.evaluate((j) => AtajoNative.download(j), job('2026-12-22')); await until((l) => l.state === 'done');
  assert.equal(x.seen.filter((q) => q.url.endsWith('zona.atz')).length, n, 'ha vuelto a bajar lo que no ha cambiado'); assert.equal(JSON.parse(await p.evaluate(() => AtajoNative.regions()))[0].version, '2026-12-22');
  await x.sys('stop'); await x.sys('destroy');
}, { slow: 12 });
await test('una descarga a medias de un mapa que se ha vuelto a publicar sigue sola con el nuevo y conserva lo que no ha cambiado', (s) => [24, 36].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); const z = zoneFile(), base = 'https://github.com/TsCesar/Atajo/releases/download/';
  const files = Object.entries(z.files).map(([name, f], i) => ({ url: `${base}mapas-europa/${i ? 'vieja' : 'zona'}.atz`, name, ...f })); files[1].sha256 = 'a'.repeat(64);
  await p.evaluate((j) => AtajoNative.download(j), JSON.stringify({ id: 'lu-zona', name: 'Mi zona', manifest: { ...region, id: 'lu-zona', version: '2026-11-22', files: z.files }, files, wifiOnly: false }));
  const evs = () => p.evaluate(() => (window.__ev ?? []).filter((e) => e[0] === 'download').map((e) => e[1])); let l = [];
  for (let i = 0; i < 150 && l.at(-1)?.state !== 'done'; i++) { await wait(100); l = await evs(); }
  assert.equal(l.at(-1)?.state, 'done', JSON.stringify(l.at(-1))); const cut = l.find((e) => e.state === 'error'); assert.equal(cut.gone, true); assert.equal(cut.error, 'nueva'); assert.equal(l.at(-1).name, 'Mi zona');
  const have = JSON.parse(await p.evaluate(() => AtajoNative.regions())); assert.equal(have[0].version, '2026-12-22');
  const first = x.seen.filter((q) => q.url.endsWith('/zona.atz') && +(/bytes=(\d+)-/.exec(q.range ?? '')?.[1] ?? 0) < files[0].off + files[0].size); assert.equal(first.length, 1, 'ha vuelto a bajar lo que ya tenía');
  await x.sys('stop'); await x.sys('destroy');
}, { slow: 2, files: (() => { const b = [5.7, 49.4, 6.6, 50.2], z = zoneFile(); return { 'mapas.json': Buffer.from(JSON.stringify({ v: 2, generado: '2026-12-22', paises: [{ cc: 'LU', n: 'Luxemburgo', k: 'Europa', v: '2026-12-22', t: 1, z: 1, b, f: 'zonas-lu-261222.json' }], redes: [] })), 'zonas-lu-261222.json': Buffer.from(JSON.stringify({ v: 2, cc: 'LU', n: 'Luxemburgo', k: 'Europa', datos: '2026-12-21', t: 1, b, base: 'https://github.com/TsCesar/Atajo/releases/download/mapas-europa/', zonas: [{ id: 'lu-zona', n: 'Luxemburgo', b, v: '2026-12-22', f: 'zona.atz', files: Object.fromEntries(Object.entries(z.files).map(([n, f]) => [n, [f.off, f.size, f.sha256]])), c: {} }] })) }; })() });
await test('compilada con otro servidor de datos (ATAJO_DATOS): baja de él y de GitHub, y de nadie más', (s) => s === 35, async (x) => {
  await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const ok = (url, id) => p.evaluate(([url, id]) => { AtajoNative.download(JSON.stringify({ id, name: 'X', manifest: { id }, files: [{ url, name: 'x.bin', size: 10, sha256: '0'.repeat(64) }] })); return JSON.parse(AtajoNative.downloads()).some((d) => d.id === id); }, [url, id]);
  const got = []; for (const [i, u] of ['https://datos.example/mapas/a.atz', 'https://github.com/TsCesar/Atajo/releases/download/mapas/a.atz', 'https://otro.example/a.atz', 'https://datos.example.otro.example/a.atz', 'http://datos.example/a.atz'].entries()) got.push(await ok(u, `zona-${i}`));
  assert.deepEqual(got, [true, true, false, false, false]); await x.sys('stop'); await x.sys('destroy');
}, { props: [`-Dstrings=${(() => { const f = path0.join(fs.mkdtempSync(path0.join(os.tmpdir(), 'textos-')), 'strings.xml'); fs.writeFileSync(f, fs.readFileSync(`${APP}/app/src/main/res/values/strings.xml`, 'utf8').replace('name="data_hosts"></', 'name="data_hosts">datos.example</')); return f; })()}:${APP}/build/res-textos/values-es/strings.xml`] });
/** Dos versiones de un mapa y el índice de trozos de la segunda, hecho con la herramienta que publica los de verdad. */
function versions() {
  const d = fs.mkdtempSync(path0.join(os.tmpdir(), 'trozos-')); execFileSync('g++', ['-std=c++17', '-O2', '-o', `${d}/trozos`, new URL('../../../tools/mundo/trozos.cpp', import.meta.url).pathname]);
  const a = Buffer.alloc(9_000_000); let s = 1; for (let i = 0; i < a.length; i += 4) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; a.writeUInt32LE(s, i); }
  // Unas teselas distintas, otra de más al principio (todo lo demás se mueve de sitio) y una menos cerca del final
  const b = Buffer.concat([a.subarray(0, 5000), Buffer.from('tesela nueva '.repeat(300)), a.subarray(5000, 3_000_000), Buffer.alloc(20_000, 7), a.subarray(3_010_000, 6_500_000), Buffer.alloc(900, 9), a.subarray(6_500_900, 8_000_000), a.subarray(8_030_000)]);
  fs.writeFileSync(`${d}/b`, b); execFileSync(`${d}/trozos`, [`${d}/b`, `${d}/i`]); const idx = fs.readFileSync(`${d}/i`), sha = (x) => createHash('sha256').update(x).digest('hex');
  return { a, b, idx, shaA: sha(a), shaB: sha(b), atz: Buffer.concat([b, idx]) };
}
const V = only.test('actualizar un mapa') ? versions() : null;
await test('actualizar un mapa: baja solo los trozos que han cambiado, aguanta una pausa y, si el índice está mal, lo baja entero', (s) => [24, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const last = () => p.evaluate(() => (window.__ev ?? []).filter((e) => e[0] === 'download').map((e) => e[1]).at(-1)), until = async (ok, ms = 30000) => { for (let t = Date.now(); Date.now() - t < ms; await wait(60)) { const l = await last(); if (l && ok(l)) return l; } assert.fail(JSON.stringify(await last())); };
  const go = async (v, f) => { await p.evaluate(() => (window.__ev = [])); await p.evaluate((j) => AtajoNative.download(j), JSON.stringify({ id: 'zona-x', name: 'Zona X', manifest: { ...region, id: 'zona-x', version: v, files: { 'map.pmtiles': { size: f.size, sha256: f.sha256 } } }, files: [{ name: 'map.pmtiles', ...f }], wifiOnly: false })); };
  const sum = (from = 0) => x.seen.slice(from).filter((q) => /delta/.test(q.url)).reduce((n, q) => { const m = /bytes=(\d+)-(\d+)/.exec(q.range ?? ''); return n + (m ? +m[2] - +m[1] + 1 : V.a.length); }, 0), hash = () => p.evaluate(async () => { const b = await (await fetch('regiones/zona-x/map.pmtiles')).arrayBuffer(); return [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((n) => n.toString(16).padStart(2, '0')).join(''); });
  const base = 'https://github.com/TsCesar/Atajo/releases/download/pruebas/', next = { url: base + 'delta2.atz', off: 0, size: V.b.length, sha256: V.shaB, idx: { url: base + 'delta2.atz', off: V.b.length, size: V.idx.length } };
  await go('2026-11-01', { url: base + 'delta1.atz', off: 0, size: V.a.length, sha256: V.shaA }); await until((l) => l.state === 'done'); assert.equal(await hash(), V.shaA);
  let n = x.seen.length; await go('2026-12-01', next); let l; for (let i = 0; i < 500 && !l; i++) { await wait(20); l = await p.evaluate((max) => (window.__ev ?? []).filter((e) => e[0] === 'download').map((e) => e[1]).find((e) => e.state === 'downloading' && e.total < max), V.b.length / 3); } assert.ok(l, 'no enseña que solo baja lo que cambia'); await p.evaluate(() => AtajoNative.downloadPause('zona-x')); await until((l) => l.state === 'paused' || l.state === 'done');
  if ((await last()).state === 'paused') await p.evaluate(() => AtajoNative.download(JSON.stringify({ id: 'zona-x' })));
  await until((l) => l.state === 'done'); assert.equal(await hash(), V.shaB, 'el fichero que ha salido no es el nuevo'); assert.ok(sum(n) < V.b.length * 0.25, `ha bajado ${sum(n)} de ${V.b.length}`); assert.ok(l.total < V.b.length * 0.15, 'el tamaño que se enseña es lo que hay que bajar');
  // Un fichero que se estropea sin cambiar de tamaño: la comprobación lo encuentra, y volver a descargar la misma versión lo arregla
  const check = async () => { const k = (await events(x, 'regioncheck')).length; await p.evaluate(() => AtajoNative.regionCheck('zona-x')); return (await eventsN(x, 'regioncheck', k + 1)).at(-1); };
  assert.deepEqual(await check(), { id: 'zona-x', bad: [] }); await x.sys('estropea', { f: 'regiones/zona-x/map.pmtiles' }); assert.deepEqual(await check(), { id: 'zona-x', bad: ['map.pmtiles'] });
  n = x.seen.length; await go('2026-12-01', next); await until((l) => l.state === 'done'); assert.equal(await hash(), V.shaB, 'no se ha reparado'); assert.deepEqual(await check(), { id: 'zona-x', bad: [] });
  // Con un índice que miente, la comprobación final lo descubre y se baja entero sin que nadie tenga que hacer nada
  await go('2026-11-02', { url: base + 'delta1.atz', off: 0, size: V.a.length, sha256: V.shaA, idx: { url: base + 'mentira.idx', off: 0, size: V.idx.length } }); n = x.seen.length; await until((l) => l.state === 'done'); assert.equal(await hash(), V.shaA);
  assert.equal(JSON.parse(await p.evaluate(() => AtajoNative.regions()))[0].version, '2026-11-02');
}, V ? { slow: 4, files: { 'delta1.atz': V.a, 'delta2.atz': V.atz, 'mentira.idx': V.idx } } : {});
const M = only.test('actualizar los lugares de un país') || only.test('lo que se pone al día solo') ? porCambios() : null;
await test('actualizar los lugares de un país: baja solo lo que ha cambiado, y sin conexión se leen juntos', (s) => [24, 36].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const last = () => p.evaluate(() => (window.__ev ?? []).filter((e) => e[0] === 'download').map((e) => e[1]).at(-1)), until = async (ok, ms = 30000) => { for (let t = Date.now(); Date.now() - t < ms; await wait(60)) { const l = await last(); if (l && ok(l)) return l; } assert.fail(JSON.stringify(await last())); };
  const es = JSON.parse(M.datos['lugares.json']).paises.ES, base = 'https://github.com/TsCesar/Atajo/releases/download/lugares/', one = { size: es.size, sha256: es.sha256, url: base + es.f }, bbox = [-9.5, 36, 3.4, 43.8];
  await p.evaluate((j) => AtajoNative.download(j), JSON.stringify({ id: 'lugares-es', name: 'Lugares de España', manifest: { format: 1, id: 'lugares-es', name: 'Lugares de España', kind: 'lugares', version: '2026-11-20', bbox, modes: [], cc: 'ES', files: { 'lugares.atl': one } }, files: [{ name: 'lugares.atl', ...one }], wifiOnly: false }));
  await until((l) => l.state === 'done');
  await p.click('[aria-label=Ajustes]'); await p.locator('.page-body .row:has-text("Mapas y descargas")').first().click(); await p.locator('.page-body .row:has-text("Mapas sin conexión")').first().click();
  await p.waitForSelector('.row:has-text("Lugares de España"):has-text("hay una versión nueva")'); const n = x.seen.length; await p.evaluate(() => (window.__ev = [])); await p.click('[aria-label="Actualizar Lugares de España"]'); const l = await until((l) => l.state === 'done');
  const got = x.seen.slice(n).map((q) => q.url.split('/').pop()); assert.ok(got.includes(es.mas.f), 'no ha bajado los cambios'); assert.ok(!got.includes(es.f), 'ha vuelto a bajar el país entero');
  const r = JSON.parse(await p.evaluate(() => AtajoNative.regions()))[0]; assert.deepEqual([r.version, Object.keys(r.files).sort()], [es.v, ['cambios.atl', 'lugares.atl']]); assert.ok(l.total >= es.mas.size);
  // Sin conexión: lo nuevo y lo cambiado, y nada de lo que ya no está
  await x.sys('net', { on: 0 }); for (let i = 0; i < 6 && !(await p.locator('.find-box').isVisible()); i++) { await p.evaluate(() => window.__atajo('back')); await wait(250); }
  await x.sys('loc', { lat: 40.4168, lng: -3.7038 }); await p.click('.find-box'); await p.fill('input[type=search]', 'farmacias'); await p.keyboard.press('Enter'); await p.waitForSelector('.row[data-id]:has-text("Farmacia del Oso")', { timeout: 15000 }); await wait(500);
  const names = (await p.locator('.row[data-id]').allInnerTexts()).join('\n'); assert.doesNotMatch(names, /Farmacia Vieja|Desaparecida|que cerró/); assert.match(names, /Farmacia de Atocha/);
  await x.sys('stop'); await x.sys('destroy');
}, M ? { slow: 1, files: M.datos } : {});
await test('una descarga que espera a la wifi lo dice, y se puede seguir con datos móviles sin tocar el ajuste', (s) => [24, 36].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const es = JSON.parse(M.datos['lugares.json']).paises.ES, one = { size: es.size, sha256: es.sha256, url: 'https://github.com/TsCesar/Atajo/releases/download/lugares/' + es.f }, jobs = async () => JSON.parse(await p.evaluate(() => AtajoNative.downloads()));
  await x.sys('net', { on: 0 }); await p.evaluate((j) => AtajoNative.download(j), JSON.stringify({ id: 'lugares-es', name: 'Lugares de España', wifiOnly: true, manifest: { format: 1, id: 'lugares-es', name: 'Lugares de España', kind: 'lugares', version: '2026-11-20', bbox: [-9.5, 36, 3.4, 43.8], modes: [], cc: 'ES', files: { 'lugares.atl': one } }, files: [{ name: 'lugares.atl', ...one }] }));
  await p.click('[aria-label=Ajustes]'); await p.click('.row >> text=Mapas y descargas'); await p.click('.page-body .row >> text=Mapas sin conexión'); await p.waitForSelector('.dl-card >> text=Esperando a tener conexión'); assert.equal(await p.locator('.dl-card >> text=Usar datos móviles').count(), 0, 'sin red no hay datos que usar');
  await x.sys('net', { on: 1, wifi: 0, metered: 1 }); await p.waitForSelector('.dl-card >> text=Esperando a una red wifi'); await wait(1800); assert.equal((await jobs())[0].state, 'waiting', 'ha gastado datos sin permiso');
  await p.click('.dl-card >> text=Usar datos móviles'); for (let i = 0; i < 200 && (await jobs()).length; i++) await wait(60); assert.deepEqual(await jobs(), []); assert.equal(JSON.parse(await p.evaluate(() => AtajoNative.regions()))[0].id, 'lugares-es');
  await x.sys('stop'); await x.sys('destroy');
}, M ? { slow: 1, files: M.datos } : {});
await test('lo que se pone al día solo va sin servicio ni aviso; si la persona lo para, no sigue por su cuenta', (s) => [24, 36].includes(s), async (x) => {
  // Sin tocar la red: la página tiene que saber desde el principio que hay wifi, aunque Android lo dijera antes de que existiera
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box');
  const es = JSON.parse(M.datos['lugares.json']).paises.ES, base = 'https://github.com/TsCesar/Atajo/releases/download/lugares/', one = { size: es.size, sha256: es.sha256, url: base + es.f }, jobs = async () => JSON.parse(await p.evaluate(() => AtajoNative.downloads())), done = async () => { for (let i = 0; i < 200 && (await jobs()).length; i++) await wait(60); assert.deepEqual(await jobs(), []); };
  await p.evaluate((j) => AtajoNative.download(j), JSON.stringify({ id: 'lugares-es', name: 'Lugares de España', manifest: { format: 1, id: 'lugares-es', name: 'Lugares de España', kind: 'lugares', version: '2026-11-20', bbox: [-9.5, 36, 3.4, 43.8], modes: [], cc: 'ES', files: { 'lugares.atl': one } }, files: [{ name: 'lugares.atl', ...one }] }));
  await wait(300); await done(); await wait(400); const fg = async () => (await x.sys('state')).log.filter((l) => /primer plano tipo/.test(l)).length, before = await fg(); assert.equal(before, 1, 'la que pide la persona lleva su aviso');
  await p.waitForFunction(() => window.__al_dia); await p.evaluate(() => window.__al_dia(Date.now() + 864e5)); await wait(400); await done(); await wait(300);
  const r = JSON.parse(await p.evaluate(() => AtajoNative.regions()))[0]; assert.equal(r.version, es.v, 'no se ha puesto al día'); assert.equal(await fg(), before, 'ha arrancado un servicio que nadie ha pedido'); assert.equal((await x.sys('state')).notification, '');
  // Una automática que se para a mano deja de serlo
  await x.sys('net', { on: 1, wifi: 0, metered: 1 }); await p.evaluate((j) => AtajoNative.download(j), JSON.stringify({ id: 'lugares-pt', name: 'Otra', auto: true, wifiOnly: true, manifest: { format: 1, id: 'lugares-pt', name: 'Otra', kind: 'lugares', version: '2', bbox: [-9.5, 36, 3.4, 43.8], modes: [], cc: 'PT', files: { 'lugares.atl': one } }, files: [{ name: 'lugares.atl', ...one }] }));
  await wait(500); assert.deepEqual((await jobs()).map((j) => [j.state, j.auto]), [['waiting', true]]); await p.evaluate(() => AtajoNative.downloadPause('lugares-pt')); await wait(400); assert.deepEqual((await jobs()).map((j) => [j.state, j.auto]), [['paused', undefined]]);
  await x.sys('net', { on: 1, wifi: 1 }); await p.evaluate(() => window.__al_dia(Date.now() + 2 * 864e5)); await wait(400); assert.equal((await jobs())[0].state, 'paused'); await p.evaluate(() => AtajoNative.downloadCancel('lugares-pt')); await wait(300);
  assert.equal(await fg(), before); await x.sys('stop'); await x.sys('destroy');
}, M ? { slow: 1, files: M.datos } : {});
// ---- Idiomas ----
const DE = JSON.parse(fs.readFileSync(new URL('../../i18n/de.json', import.meta.url), 'utf8')), FR = JSON.parse(fs.readFileSync(new URL('../../i18n/fr.json', import.meta.url), 'utf8')), EU = JSON.parse(fs.readFileSync(new URL('../../i18n/eu.json', import.meta.url), 'utf8'));
await test('con el teléfono en francés: la página, la voz, el dictado y los avisos', (s) => [24, 33, 36].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box'); assert.equal(await p.evaluate(() => document.documentElement.lang), 'fr'); await p.waitForSelector(`.find-box:has-text("${FR['inicio.adonde_vamos']}")`);
  await until(x, (s) => s.log.includes('idioma fr_FR'), 'la voz en francés'); await x.sys('loc', { lat: A[1], lng: A[0], v: 0 }); await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.click(`text=${FR['comun.como_llegar']}`); await p.waitForSelector('.route-card'); await p.click(`text=${FR['plan.iniciar']}`); await p.waitForSelector('.sign');
  await drive(x, path(A, Z), 7); const s = await x.sys('state'); assert.ok(s.log.some((l) => /^DICE Dans \d+ mètres|^DICE .*(tournez|continuez|prenez)/i.test(l)), s.log.filter((l) => /DICE/.test(l)).join('|')); assert.match(s.notification, /\[Terminer\]/); assert.match(s.notification, /Arrivée/);
  assert.ok(x.seen.some((q) => /^fr-FR,fr;q=0\.9/.test(q.lang ?? '')), 'los servidores no saben el idioma'); await x.sys('stop'); await x.sys('destroy');
}, { props: ['-Didiomas=fr-FR,es-ES'] });
await test('elegir otro idioma en Ajustes: cambia en el momento, sin salir de la pantalla, y se recuerda', (s) => [24, 28, 33, 36].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); let p = x.p; await x.sys('loc', { lat: A[1], lng: A[0] }); await p.click('[aria-label=Ajustes]'); await p.click('.row >> text=General'); const sel = p.locator('select').first(); await sel.waitFor();
  assert.deepEqual(await sel.evaluate((e) => [...e.options].map((o) => o.value).sort()), ['', 'ca', 'de', 'en', 'en-US', 'es', 'eu', 'fr', 'gl', 'it', 'pt'].sort().filter((l) => !l || fs.existsSync(new URL(`../../i18n/${l}.json`, import.meta.url))));
  await sel.selectOption('de'); await p.waitForFunction(() => document.documentElement.lang === 'de'); await p.waitForSelector(`.page-head:has-text("${DE['ajustes.general']}")`);
  await until(x, (s) => s.log.some((l) => /^idioma de(_|$)/.test(l)), 'la voz en alemán'); if (x.sdk >= 33) assert.ok((await x.sys('state')).log.includes('idioma de la aplicación: de'));
  // El sistema cierra la aplicación entera: al abrirla otra vez sigue en alemán, y sus avisos también
  await wait(200); await x.die(); p = x.p; await x.open(); await p.waitForSelector(`.find-box:has-text("${DE['inicio.adonde_vamos']}")`); await x.sys('loc', { lat: A[1], lng: A[0], v: 0 }); await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.click(`text=${DE['comun.como_llegar']}`); await p.waitForSelector('.route-card'); await p.click(`text=${DE['plan.iniciar']}`); await p.waitForSelector('.sign');
  await drive(x, path(A, Z), 4); await until(x, (s) => /\[Beenden\]/.test(s.notification), 'el botón de la notificación en alemán'); await x.sys('stop'); await x.sys('destroy');
});
await test('cambiar el idioma del teléfono con la aplicación abierta; en ruta, al terminar', (s) => [28, 35].includes(s), async (x) => {
  await x.sys('grant', { p: FINE }); await x.open(); const p = x.p; await p.waitForSelector('.find-box:has-text("¿Adónde vamos?")'); await x.sys('idiomas', { l: 'fr-FR' }); await p.waitForFunction(() => document.documentElement.lang === 'fr'); await p.waitForSelector('.find-box');
  await x.sys('loc', { lat: A[1], lng: A[0], v: 0 }); await x.sys('intent', { data: `geo:${Z[1]},${Z[0]}` }); await p.click(`text=${FR['comun.como_llegar']}`); await p.waitForSelector('.route-card'); await p.click(`text=${FR['plan.iniciar']}`); await p.waitForSelector('.sign');
  await x.sys('idiomas', { l: 'de-DE' }); await wait(1500); assert.equal(await p.evaluate(() => document.documentElement.lang), 'fr', 'se ha recargado en plena ruta'); await p.waitForSelector('.sign');
  await x.sys('back'); await p.waitForSelector('.modal'); await p.click(`.modal >> text=${FR['ruta.terminar']}`); await p.waitForFunction(() => document.documentElement.lang === 'de', null, { timeout: 15000 }); await x.sys('stop'); await x.sys('destroy');
});
await test('sin voz en ese idioma: habla con la más parecida y lo dice en Ajustes', (s) => s === 35, async (x) => {
  await x.open(); const p = x.p; await p.waitForSelector(`.find-box:has-text("${EU['inicio.adonde_vamos']}")`); const s = await until(x, (s) => s.log.includes('idioma es_ES'), 'la voz de al lado'); assert.ok(s.log.some((l) => /^idioma eu.*sin voz/.test(l))); await p.click(`[aria-label="${EU['comun.ajustes']}"]`); await p.click(`.row >> text=${EU['ajustes.voz_y_sonidos']}`); await p.waitForSelector(`.row >> text=${EU['voz.sin_voz'].replace('{idioma}', 'euskara')}`); await x.sys('stop'); await x.sys('destroy');
}, { props: ['-Didiomas=eu-ES', '-Dvoces=es,en'] });
await test('sin motor de voz sigue funcionando', (s) => s === 35, async (x) => { await x.open(); await x.p.waitForSelector('.find-box'); await wait(300); await x.p.evaluate(() => AtajoNative.speak('hola', false, 'alert')); await wait(1300); const s = await x.sys('state'); assert.ok(s.log.includes('suena 1')); assert.equal(s.ducked, false); }, { props: ['-Dnotts=1'] });
await b.close(); console.log(fails ? `${fails} fallos` : 'todo bien'); process.exit(fails ? 1 : 0);
