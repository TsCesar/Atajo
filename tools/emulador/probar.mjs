/**
 * Prueba la aplicación instalada en un emulador de Android de verdad (el del SDK), con su WebView, su GPS, sus permisos y sus botones:
 *   node tools/emulador/probar.mjs <carpeta con los APK> <carpeta de resultados> <nombre del aparato>
 *
 * Se maneja como lo haría una persona: adb para lo del sistema (instalar, permisos, posición, girar, atrás, quitar la red) y la depuración de
 * WebView para lo de dentro (por eso el APK de estas pruebas se compila depurable, con una clave de usar y tirar que no sale de la máquina).
 * Los servicios son los reales: por eso hay pocas consultas. No es un teléfono: no dice nada de la señal en un túnel ni de la batería.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../web/package.json', import.meta.url)), { _android } = require('playwright-core');

const [apks, out, name] = process.argv.slice(2), PKG = 'app.atajo.eval', rows = [], t00 = Date.now();
fs.mkdirSync(out, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: a[0] === 'install' ? 300000 : 90000 }); return (r.stdout ?? '') + (r.status ? r.stderr ?? '' : ''); }, sh = (c) => adb('shell', c), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const sdk = +sh('getprop ro.build.version.sdk').trim();
const until = async (f, ms, what) => { const t = Date.now(); for (;;) { try { const x = await f(); if (x) return x; } catch { /* todavía no */ } if (Date.now() - t > ms) throw new Error(`tarda más de ${ms / 1000} s: ${what}`); await wait(500); } };
let page = null, n = 0, cut = false;
/** Tras un fallo, el aparato como estaba: de pie, con red y con la aplicación delante. */
const tidy = async () => { shot('fallo'); sh('input keyevent 224'); sh('wm dismiss-keyguard'); sh('settings put system user_rotation 0'); if (cut) await net(true); };
const shot = (k) => { try { const f = `${out}/${name}-${String(++n).padStart(2, '0')}-${k}.png`; fs.writeFileSync(f, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6, timeout: 60000 })); spawnSync('convert', [f, '-resize', '720x720>', '-quality', '72', f.replace(/png$/, 'jpg')]); fs.rmSync(f); } catch { /* sin captura */ } };
/**
 * Las imágenes de Android ponen al día por su cuenta los servicios de Google, y al hacerlo el sistema cierra las aplicaciones que tienen
 * abierto un proveedor suyo (WebView usa el de las letras). No es un fallo de la aplicación: se vuelve a abrir y se apunta.
 */
let closed = 0;
const alive = async () => { if (!page || (await Promise.race([page.evaluate(() => 1).catch(() => 0), wait(8000).then(() => 0)]))) return; closed++; launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); await wait(2500); };
/** Por qué dice Android que se cerró la aplicación la última vez (desde Android 11). */
const exits = () => (sdk < 30 ? '' : [...sh(`dumpsys activity exit-info ${PKG}`).matchAll(/timestamp=(\S+ \S+)[\s\S]*?reason=(\d+ \([^)]*\))[\s\S]*?description=([^\n]*)/g)].slice(0, 2).map((m) => `${m[1]} ${m[2]} ${m[3].trim()}`).join(' | ').slice(0, 400));
/** El proceso de la aplicación que está en marcha. */
const pidOf = () => sh(`pidof ${PKG}`).trim().split(/\s+/)[0] ?? '';
/**
 * Los avisos de Android sobre otras aplicaciones («Pixel Launcher isn't responding», «Messenger has stopped») salen en estos emuladores recién encendidos, se
 * ponen delante de todo y se quedan con los toques. Se cierran, como haría una persona, y se apunta de quién eran. Los de Atajo no se tocan: son un fallo.
 */
const avisos = [];
const limpia = () => {
  const quien = [...sh('dumpsys window windows').matchAll(/Application (?:Not Responding|Error): ([\w.]+)/g)].map((m) => m[1]).find((x) => !x.startsWith('app.atajo')); if (!quien) return false;
  sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1'); const x = /resource-id="android:id\/aerr_close"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(sh('cat /sdcard/ui.xml')); if (!x) return false;
  sh(`input tap ${(+x[1] + +x[3]) >> 1} ${(+x[2] + +x[4]) >> 1}`); avisos.push(quien); return true;
};
/** Una prueba: si falla, se apunta y se sigue con la siguiente. */
async function test(title, f, o = {}) {
  if (o.min && sdk < o.min) return;
  // Un emulador que se queda colgado no se lleva por delante las demás pruebas
  const max = o.max ?? 240, once = () => Promise.race([f(), wait(max * 1000).then(() => { throw new Error(`El emulador lleva ${max / 60} minutos sin contestar`); })]);
  // Al reiniciarse los servicios de Google, Android cierra las aplicaciones que los estaban usando (aquí, el WebView para sus letras). No es un fallo
  // de Atajo: se repite una vez y se dice en el resultado. Tampoco lo es que este programa pierda la conexión con la página: si el proceso de la aplicación
  // es el mismo que al empezar, no se ha cerrado
  let pid = '';
  const run = async () => {
    try { return await once(); } catch (e) {
      const lost = /has been closed/.test(e.message), why = lost || /sin contestar/.test(e.message) ? exits() : '', google = /DEPENDENCY DIED[^|]*com\.google\.android\.gms/.test(why), same = lost && !!pid && pidOf() === pid;
      if (!google && !same) throw e;
      await tidy(); await (same ? attach() : alive());
      return `${(await once()) ?? ''} (a la segunda: ${same ? 'el programa de pruebas había perdido la conexión con la página, con la aplicación abierta' : 'Android había cerrado la aplicación al reiniciarse los servicios de Google'})`;
    }
  };
  for (let i = 0; i < 3 && limpia(); i++) await wait(1200);
  if (o.open !== false) { await alive().catch(() => {}); pid = pidOf(); }
  const t = Date.now();
  try { const info = await run(); rows.push({ title, ok: true, s: (Date.now() - t) / 1000, info: info ?? '' }); console.log('ok  ', title, info ?? ''); }
  catch (e) { const gone = /has been closed|sin contestar/.test(e.message) ? exits() : ''; await tidy(); rows.push({ title, ok: false, s: (Date.now() - t) / 1000, info: String(e.message).split('\n')[0].slice(0, 300) + (gone ? ` · Android dice: ${gone}` : '') }); console.log('MAL ', title, '·', String(e.message).split('\n').slice(0, 4).join(' ')); }
  shot(title.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').slice(0, 34).toLowerCase());
  save();
}
const save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ name, sdk, android: sh('getprop ro.build.version.release').trim(), wm: sh('wm size').trim().split('\n').pop(), density: sh('wm density').trim().split('\n').pop(), webview: (/versionName=(\S+)/.exec(sh('dumpsys package com.google.android.webview')) ?? /versionName=(\S+)/.exec(sh('dumpsys package com.android.webview')) ?? /versionName=(\S+)/.exec(sh('dumpsys package com.android.chrome')))?.[1], ram: sh('cat /proc/meminfo').split('\n')[0], s: Math.round((Date.now() - t00) / 1000), rows, avisos, red: extra }, null, 1));
const devices = async () => (await _android.devices())[0];
let dev = null;
/** Se engancha a la página del proceso que está en marcha ahora (al reinstalar o cerrar la aplicación, la de antes sigue un rato en la lista). */
async function attach() {
  dev ??= await until(devices, 30000, 'el emulador');
  for (let k = 0; ; k++) {
    try {
      const w = await until(() => { const pid = +sh(`pidof ${PKG}`).trim().split(/\s+/)[0]; return pid && dev.webViews().find((x) => x.pkg() === PKG && x.pid() === pid); }, 60000, 'la página de la aplicación');
      page = await w.page(); page.setDefaultTimeout(20000); await page.evaluate(() => 1); return page;
    } catch (e) { if (k > 4) throw e; await dev?.close().catch(() => {}); dev = null; await wait(2000); dev = await until(devices, 30000, 'el emulador'); }
  }
}
const launch = (extra = '') => sh(`am start -W -n ${PKG}/app.atajo.MainActivity ${extra}`);
const link = (u) => sh(`am start -W -a android.intent.action.VIEW -d '${u}' -n ${PKG}/app.atajo.MainActivity`);
const geo = (lng, lat, kn = 0) => adb('emu', 'geo', 'fix', String(lng), String(lat), '900', '10', String(kn));
/** Toca un botón del sistema por su identificador. */
async function sysTap(id, ms = 15000) { return until(() => { if (limpia()) return false; sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1'); const x = new RegExp(`resource-id="[^"]*${id}"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(sh('cat /sdcard/ui.xml')); if (!x) return false; sh(`input tap ${(+x[1] + +x[3]) >> 1} ${(+x[2] + +x[4]) >> 1}`); return true; }, ms, `el botón ${id}`); }
const front = () => /(?:mResumedActivity|topResumedActivity|ResumedActivity).*?u0 (\S+)/.exec(sh('dumpsys activity activities'))?.[1] ?? '';
const net = async (on) => { cut = !on; if (sdk >= 30) sh(`cmd connectivity airplane-mode ${on ? 'disable' : 'enable'}`); else { sh(`svc wifi ${on ? 'enable' : 'disable'}`); sh(`svc data ${on ? 'enable' : 'disable'}`); } if (on) sh('svc wifi enable'); await wait(on ? 9000 : 3000); };
const home = async () => { for (let i = 0; i < 8; i++) { if (await page.locator('.find-box').isVisible().catch(() => false) && !(await page.locator('.page, .modal').count())) return; await page.evaluate(() => window.__atajo('back')); await wait(400); } };
/** Una marca en el registro del sistema, entre las peticiones que la parte nativa apunta ahí en las compilaciones depurables (Http.java). */
const mark = (t) => sh(`log -t AtajoRed '== ${t}'`);
/** Las peticiones desde una marca hasta otra, con lo que ha tardado cada una. */
const trace = (from, to) => { const l = adb('logcat', '-d', '-v', 'time', '-s', 'AtajoRed:I').split('\n').filter((x) => x.includes('AtajoRed')).map((x) => x.replace(/^\S+ (\S+) I\/AtajoRed\s*\(\s*\d+\):/, '$1')), i = l.findLastIndex((x) => x.includes(`== ${from}`)), j = to ? l.findLastIndex((x) => x.includes(`== ${to}`)) : l.length; return l.slice(Math.max(0, i), j < 0 ? undefined : j + 1); };
const extra = {};
/** Se sale por los lados, queda bajo las barras o se desplaza de lado. */
const layout = () => page.evaluate(() => {
  const W = innerWidth, H = innerHeight, i = window.__margen ?? { top: 0, right: 0, bottom: 0, left: 0 }, bad = [];
  if (document.documentElement.scrollWidth > W + 1) bad.push('la página se desplaza de lado');
  for (const el of document.querySelectorAll('.page-body, .sheet-body')) if (el.scrollWidth > el.clientWidth + 2) bad.push(`${el.className} se desplaza de lado`);
  for (const el of document.querySelectorAll('button')) { const r = el.getBoundingClientRect(); if (r.width < 2 || r.bottom < 0 || r.top > H) continue; let side = false, roll = false; for (let a = el.parentElement; a; a = a.parentElement) { const c = getComputedStyle(a); if (/(auto|scroll)/.test(c.overflowX) && a.scrollWidth > a.clientWidth + 2) side = true; if (/(auto|scroll|hidden)/.test(c.overflowY) && a.scrollHeight > a.clientHeight + 3) roll = true; } if (!side && (r.left < -1 || r.right > W + 1)) bad.push(`se sale: ${(el.ariaLabel || el.textContent).trim().slice(0, 30)}`); if (!roll && (r.bottom > H - i.bottom + 6 || r.top < i.top - 6)) bad.push(`bajo las barras: ${(el.ariaLabel || el.textContent).trim().slice(0, 30)}`); }
  return [...new Set(bad)].slice(0, 8);
});

// Recién encendido, el escritorio de estas imágenes puede dejar de responder, y su aviso se pone delante de todo y se queda con los toques. Los cierres de Atajo no
// se pierden: se buscan al final en el registro
sh('settings put global hide_error_dialogs 1');
sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 0'); sh('settings put global window_animation_scale 0'); sh('logcat -c'); geo(-5.5671, 42.5987);
const nueva = `${apks}/nueva.apk`, antes = `${apks}/rc4.apk`;
/** El emulador está en inglés, y la aplicación se abriría en inglés: se le pone el español como lo haría su dueño, en los ajustes de idioma de la aplicación. */
const idioma = (l) => (sdk >= 33 ? sh(`cmd locale set-app-locales ${PKG} --locales ${l}`) : '');

if (sdk < 33) {
  // El WebView de estas imágenes es el de fábrica, anterior al que la app necesita; en un teléfono lo pone al día la tienda
  await test('se instala y, con un WebView viejo, lo explica en pantalla en vez de quedarse en blanco', async () => {
    const r = adb('install', '-r', nueva); if (!/Success/.test(r)) throw new Error(r); const ve = async () => { launch(); await wait(9000); sh('uiautomator dump /sdcard/ui.xml'); return sh('cat /sdcard/ui.xml'); }, dice = (x) => [...x.matchAll(/text="([^"]+)"/g)].map((m) => m[1]).join(' · ');
    // Recién encendido, un Android viejo puede poner delante un aviso suyo («… no responde»). Si no habla de Atajo, se cierra, se vuelve a mirar y se dice
    let x = await ve(), otra = ''; if (/<node[^>]*package="android"/.test(x) && !/atajo/i.test(dice(x))) { otra = ` (a la segunda: delante había un aviso del sistema, «${dice(x).slice(0, 90)}»)`; sh('input keyevent 4'); await wait(3000); x = await ve(); }
    if (!/WebView|navegador|actualiza/i.test(x)) throw new Error(`no lo explica: ${dice(x).slice(0, 200) || x.slice(0, 200)}`); if (!front().startsWith(PKG)) throw new Error('se ha cerrado'); return `${/text="([^"]*(?:WebView|actualiza)[^"]*)"/i.exec(x)?.[1]?.slice(0, 140)}${otra}`;
  });
} else {
  if (fs.existsSync(antes)) await test('se pone encima de la RC4 y conserva lo guardado', async () => {
    let r = adb('install', '-r', antes); if (!/Success/.test(r)) throw new Error(`RC4: ${r}`); launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 });
    await page.evaluate(() => { localStorage.setItem('sitios', JSON.stringify({ home: { id: 'casa', name: 'Mi casa', at: [-5.57, 42.6] }, work: null, favs: [{ id: 'f1', name: 'Taller de prueba', at: [-5.58, 42.61] }], recents: [], parked: null })); localStorage.setItem('ajustes', JSON.stringify({ theme: 'dark', consumption: 5.5 })); }); await wait(1500);
    sh(`am force-stop ${PKG}`); r = adb('install', '-r', nueva); if (!/Success/.test(r)) throw new Error(`RC5: ${r}`); launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 });
    const s = await page.evaluate(() => ({ s: JSON.parse(localStorage.getItem('sitios')), a: JSON.parse(localStorage.getItem('ajustes')), t: document.documentElement.dataset.theme })); if (s.s.home?.name !== 'Mi casa' || s.s.favs[0]?.name !== 'Taller de prueba' || s.a.consumption !== 5.5 || s.t !== 'dark') throw new Error(JSON.stringify(s)); return 'casa, favoritos, tema y consumo';
  });
  sh(`pm clear ${PKG}`);
  await test('primer arranque', async () => {
    if (!/package:/.test(sh(`pm path ${PKG}`))) { const r = adb('install', '-r', nueva); if (!/Success/.test(r)) throw new Error(r); }
    idioma('es-ES');
    const w = launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 });
    const gl = await page.evaluate(() => { const c = document.querySelector('.maplibregl-canvas'); return { gl2: !!c?.getContext('webgl2'), w: c?.width, h: c?.height, dpr: devicePixelRatio, vw: innerWidth, vh: innerHeight }; });
    if (!gl.w) throw new Error('no hay mapa'); return `${/TotalTime: (\d+)/.exec(w)?.[1]} ms hasta la actividad; ventana ${gl.vw}×${gl.vh}, densidad ${gl.dpr}, WebGL ${gl.gl2 ? 2 : 1}`;
  }, { open: false });
  await test('permiso de ubicación y posición en el mapa', async () => {
    await page.locator('.card-loc .btn, [aria-label="Mi ubicación"]').first().click(); await sysTap('permission_allow_foreground_only_button', 12000).catch(async () => { await page.locator('.card-loc .btn').first().click(); await sysTap('permission_allow_foreground_only_button', 20000); });
    // Entre ver el aviso de Android y tocarlo, el aviso puede cerrarse: recién encendido, el sistema reinicia piezas suyas. El toque cae entonces en la
    // aplicación. Se mira si el permiso está dado de verdad; si no, se pide otra vez como lo haría una persona, se dice y se guarda lo que apuntó Android
    const dado = async () => { for (let i = 0; i < 8; i++) { if (/ACCESS_FINE_LOCATION: granted=true/.test(sh(`dumpsys package ${PKG}`))) return true; await wait(400); } return false; }; let otra = '';
    if (!(await dado())) {
      extra.permiso = adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /permissioncontroller|GrantPermissions|am_kill|Killing|Start proc|ANR in/i.test(l)).slice(-60); otra = `; a la segunda, porque el aviso de Android se había cerrado al tocarlo ${exits()}`;
      await attach(); await home(); await page.locator('.card-loc .btn').first().click(); await sysTap('permission_allow_foreground_only_button', 20000); if (!(await dado())) throw new Error('el permiso no queda dado');
    }
    // Un receptor de verdad no deja de dar posiciones: se siguen mandando hasta que salga, porque recién encendido el emulador va lento
    for (let i = 0; i < 90; i++) { geo(-5.5671 + (i % 20) * 1e-6, 42.5987); await wait(500); if (await page.locator('.puck:visible').count()) break; }
    await page.waitForSelector('.puck', { state: 'visible', timeout: 25000 }); await wait(6000); return (await layout()).join('; ') || `nada fuera de sitio${otra}`;
  });
  await test('mover el mapa con el dedo, acercarlo con dos y que siga atendiendo', async () => {
    const cam = () => page.evaluate(() => JSON.parse(localStorage.getItem('camara') ?? 'null')), box = await page.evaluate(() => { const s = document.querySelector('.sheet')?.getBoundingClientRect(), W = innerWidth, H = innerHeight, top = s && s.width > W * 0.8 ? s.top : H; return { x: W * 0.62, y: top * 0.45, d: devicePixelRatio, W, top }; });
    const px = (v) => Math.round(v * box.d), wide = Math.min(140, box.W * 0.3); await wait(1500); const a = await cam();
    sh(`input swipe ${px(box.x)} ${px(box.y)} ${px(box.x - wide)} ${px(box.y)} 700`); await wait(3500); const b = await cam();
    const moved = a && b ? ((b.center[0] - a.center[0]) * 512 * 2 ** b.zoom) / 360 : 0; if (moved < wide * 0.6) throw new Error(`se arrastra ${Math.round(wide)} y el mapa se mueve ${Math.round(moved)}`);
    let zoom = ''; const cdp = await page.context().newCDPSession(page).catch(() => null);
    if (cdp) {
      const at = (d) => [{ x: box.x - d, y: box.y, id: 0 }, { x: box.x + d, y: box.y, id: 1 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(30) });
      for (let d = 36; d <= 100; d += 6) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) }); await wait(30); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await wait(3500);
      const c = await cam(); if (!(c.zoom > b.zoom + 0.8)) throw new Error(`con dos dedos pasa de ${b.zoom} a ${c.zoom}`); zoom = `; con dos dedos, del zoom ${b.zoom.toFixed(1)} al ${c.zoom.toFixed(1)}`;
    }
    sh(`input swipe ${px(box.x - wide)} ${px(box.y)} ${px(box.x)} ${px(box.y)} 700`); await wait(3000); const e = await cam(), last = await cam(); if (!e || e.center[0] === (zoom ? b : a).center[0]) throw new Error('después ya no se mueve');
    return `arrastrando ${Math.round(wide)} puntos, el mapa va ${Math.round(moved)}${zoom}${last ? '' : ''}`;
  });
  await test('buscar «farmacias» y pulsar Intro: lista y mapa', async () => {
    // Arranque en frío, con las peticiones apuntadas desde el principio
    sh(`am force-stop ${PKG}`); await wait(800); mark('arranque'); launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); await wait(5500);
    await page.click('.find-box'); await page.fill('input[type=search]', 'farmacias'); mark('farmacias'); const t = Date.now(); await page.keyboard.press('Enter'); await page.waitForSelector('.row[data-id]', { timeout: 45000 }); const ms = Date.now() - t; mark('primera fila'); await wait(5000); extra.farmacias = trace('arranque');
    const k = await page.locator('.row[data-id]').count(); if (k < 5) throw new Error(`solo ${k}`); return `${k} farmacias en la lista, la primera a los ${ms} ms; ${await page.locator('.place-kind').first().innerText()}`;
  });
  await test('otra vez con la aplicación recién abierta, escribiendo como una persona', async () => {
    sh(`am force-stop ${PKG}`); await wait(800); launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); await wait(4000);
    await page.click('.find-box'); await wait(400); for (const l of 'veterinarios') { await page.keyboard.type(l); await wait(160); } mark('veterinarios'); const t = Date.now(); await page.keyboard.press('Enter'); await page.waitForSelector('.row[data-id]', { timeout: 45000 }); const ms = Date.now() - t; mark('primera fila'); await wait(2500); extra.veterinarios = trace('veterinarios');
    return `la primera a los ${ms} ms; ${await page.locator('.row[data-id]').count()} en la lista`;
  });
  await test('buscar un sitio por su nombre', async () => { await home(); await page.click('.find-box'); mark('karting'); await page.fill('input[type=search]', 'Karting GP León'); const t = Date.now(); await page.waitForSelector('.search .row:has-text("Karting")', { timeout: 45000 }); const ms = Date.now() - t; mark('karting a la vista'); await wait(6000); extra.karting = trace('karting');
    // Consta en el callejero oficial (IGN) y en ningún otro sitio. Si hoy no contesta, se dice; si contesta, tiene que ser el primero y el que se abre
    const l = (await page.locator('.search .row').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()), k = l.findIndex((x) => /^Karting GP León/i.test(x)); if (k > 0) throw new Error(`«Karting GP León» sale el ${k + 1}.º: ${l.slice(0, 3).join(' | ')}`);
    // En los de Android 13 no contestaba nunca: no conocían su certificado raíz, y se tardó en ver que no era casualidad
    const cc = extra.karting.filter((x) => /cartociudad/.test(x)); if (k < 0 && cc.length && cc.every((x) => /estado 0 offline/.test(x))) throw new Error('no se puede conectar con el callejero oficial');
    if (k < 0) return `${ms} ms; el callejero oficial no ha contestado; ${l[0].slice(0, 90)}`;
    await page.keyboard.press('Enter'); await page.waitForSelector('.place h1:has-text("Karting GP León")', { timeout: 20000 }); return `${ms} ms; ${l[0].slice(0, 110)}`; });
  await test('por lo que es y el pueblo: «karting de Valdesogo»', async () => { await home(); await page.click('.find-box'); await page.fill('input[type=search]', 'karting de Valdesogo'); await page.keyboard.press('Enter'); await page.waitForSelector('.sheet .row[data-id]', { timeout: 45000 }); await page.waitForFunction(() => !document.querySelector('.sheet .busy'), null, { timeout: 45000 }).catch(() => {});
    const l = (await page.locator('.sheet .row[data-id]').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()); if (!/kart/i.test(l[0])) throw new Error(l.slice(0, 3).join(' | ')); return l.slice(0, 2).map((x) => x.slice(0, 90)).join(' | '); });
  await test('qué ver cerca', async () => { await home(); await page.locator('.hero-sights').first().click(); await page.waitForSelector('.xcard', { timeout: 60000 }); await wait(3000); const k = await page.locator('.xcard').count(); if (k < 5) throw new Error(`solo ${k}`); return `${k} fichas: ${(await page.locator('.xcard').first().innerText()).replace(/\s+/g, ' ').slice(0, 60)}…`; });
  let track = [];
  await test('enlace de otra aplicación, ruta y empezar a navegar', async () => {
    await home(); link('geo:42.6056,-5.5700?q=42.6056,-5.5700(Destino de prueba)'); await page.waitForSelector('text=Cómo llegar', { timeout: 30000 });
    await page.click('text=Cómo llegar'); await page.waitForSelector('.route-card', { timeout: 45000 }); const card = (await page.locator('.route-card').first().innerText()).replace(/\s+/g, ' ');
    await page.click('text=Iniciar'); await page.waitForSelector('.sign', { timeout: 20000 }); await wait(2500);
    // Android 13 pregunta aquí si puede avisar. Se contesta en todos menos en uno, que hace la ruta entera con la pregunta delante
    if (sdk >= 33 && name !== 'movil-android15') await sysTap('permission_allow_button', 9000).catch(() => {});
    // El recorrido, para llevar el emulador por él: el mismo que ha recibido la aplicación
    track = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('atajo', 1); r.onerror = () => res([]); r.onsuccess = () => { const q = r.result.transaction('kv').objectStore('kv').get('ruta-en-curso'); q.onsuccess = () => res(q.result?.v?.coords ?? []); q.onerror = () => res([]); }; }));
    // Un punto cada doce metros
    const D = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111195, l = []; for (let i = 1; i < track.length; i++) { const k = Math.max(1, Math.round(D(track[i - 1], track[i]) / 12)); for (let j = 0; j < k; j++) l.push([track[i - 1][0] + ((track[i][0] - track[i - 1][0]) * j) / k, track[i - 1][1] + ((track[i][1] - track[i - 1][1]) * j) / k]); } track = l; return `${card.slice(0, 110)} (${l.length} puntos)`;
  });
  await test('navegar con el GPS del emulador', async () => {
    const read = () => page.locator('.bar-eta').innerText(), first = await read();
    // Sin el recorrido exacto, hacia el destino en línea recta: la aplicación tiene que recalcular y seguir
    const pts = track.length > 2 ? track.slice(0, 55) : Array.from({ length: 40 }, (_, i) => [-5.5671 - (0.0029 * i) / 60, 42.5987 + (0.0069 * i) / 60]);
    for (const [x, y] of pts) { geo(x, y, 18); await wait(700); }
    await wait(1500); const last = await read(), speed = await page.locator('.speed').first().innerText(); if (first === last) throw new Error(`no avanza: ${first}`);
    const note = sh('dumpsys notification --noredact'); if (!note.includes(PKG)) throw new Error('sin notificación de navegación'); return `${first.replace(/\s+/g, ' ')} → ${last.replace(/\s+/g, ' ')}; velocidad ${speed.replace(/\s+/g, ' ')}; con notificación`;
  });
  await test('girar el aparato en plena ruta, y volver', async () => {
    await page.evaluate(() => { const c = getComputedStyle(document.documentElement), g = (k) => parseFloat(c.getPropertyValue(k)) || 0; window.__margen = { top: g('--sat'), right: g('--sar'), bottom: g('--sab'), left: g('--sal') }; });
    const a = await layout(); sh('settings put system user_rotation 1'); await wait(3500); await page.evaluate(() => { const c = getComputedStyle(document.documentElement), g = (k) => parseFloat(c.getPropertyValue(k)) || 0; window.__margen = { top: g('--sat'), right: g('--sar'), bottom: g('--sab'), left: g('--sal') }; });
    const w = await page.evaluate(() => [innerWidth, innerHeight]), b = await layout(); shot('girado-navegando'); if (!(await page.locator('.sign').count())) throw new Error('ha perdido la ruta al girar'); sh('settings put system user_rotation 0'); await wait(3000);
    const bad = [...a, ...b]; if (bad.length) throw new Error(bad.join('; ')); return `girado: ${w.join('×')}; nada fuera de sitio`;
  });
  await test('pantalla apagada: la ruta sigue', async () => { sh('input keyevent 223'); for (const [x, y] of (track.length > 70 ? track.slice(55, 63) : Array.from({ length: 8 }, (_, i) => [-5.569, 42.603 + i * 2e-4]))) { geo(x, y, 18); await wait(1000); } const s = sh(`dumpsys activity services ${PKG}`); sh('input keyevent 224'); sh('wm dismiss-keyguard'); await wait(2500); if (!/NavService/.test(s)) throw new Error('el servicio no estaba en marcha'); await attach(); await page.waitForSelector('.sign'); return 'servicio de ubicación en marcha con la pantalla apagada'; });
  await test('sin conexión y de vuelta, sin perder la ruta', async () => { await net(false); await page.waitForSelector('.nav-status, .offline', { timeout: 20000 }); const t = (await page.locator('.nav-status, .offline').first().innerText()).replace(/\s+/g, ' '); shot('sin-conexion'); if (!(await page.locator('.sign').count())) throw new Error('sin ruta'); await net(true); await until(async () => !(await page.locator('.offline').count()), 40000, 'recuperar la conexión'); return `«${t.slice(0, 100)}»`; });
  // Android cierra la aplicación entera cuando se actualizan el WebView o los servicios de Google. Aquí se hace matando el proceso, que a la aplicación le llega igual
  const cut8 = () => sh('cmd notification list').includes(`|${PKG}|8|`), pid = () => sh(`pidof ${PKG}`).trim().split(/\s+/)[0], morir = () => { const p = pid(); sh(`su 0 kill -9 ${p} || run-as ${PKG} kill -9 ${p}`); return p; };
  await test('Android cierra la aplicación entera en plena ruta: vuelve a abrirse y sigue sola', async () => {
    const t = Date.now(), old = morir(); await until(() => { const n = pid(); return n && n !== old; }, 40000, 'que se vuelva a abrir'); await attach(); await page.waitForSelector('.sign', { timeout: 60000 }); const s = ((Date.now() - t) / 1000).toFixed(0);
    if (await page.locator('text=Ibas hacia').count()) throw new Error('pregunta en vez de seguir'); if (!front().startsWith(PKG) && !/permissioncontroller/.test(front())) throw new Error(`delante está ${front()}`); await until(() => /NavService/.test(sh(`dumpsys activity services ${PKG}`)), 15000, 'el servicio de navegación'); return `otra vez guiando a los ${s} s`;
  });
  await test('la cierra otra vez enseguida, con la pantalla apagada: lo avisa, y al tocar el aviso sigue', async () => {
    // Dos cierres en menos de tres minutos: no insiste. En el aparato que no contestó al permiso de avisos solo queda la pregunta en pantalla
    const asks = /POST_NOTIFICATIONS: granted=true/.test(sh(`dumpsys package ${PKG}`)); sh('input keyevent 223'); await wait(2500); const old = morir();
    if (asks) { await until(cut8, 60000, 'el aviso de ruta cortada'); await wait(1500); } else await wait(6000);
    sh('input keyevent 224'); sh('wm dismiss-keyguard'); await wait(1500); await until(() => { const n = pid(); return n && n !== old; }, 40000, 'la aplicación');
    const still = cut8(); if (still) { sh('cmd statusbar expand-notifications'); await until(() => { sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1'); const x = /text="[^"]*Toca para seguir[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(sh('cat /sdcard/ui.xml')); if (!x) return false; sh(`input tap ${(+x[1] + +x[3]) >> 1} ${(+x[2] + +x[4]) >> 1}`); return true; }, 25000, 'el aviso en la cortina'); }
    await attach(); if (!still) { await page.waitForSelector('text=Ibas hacia', { timeout: 60000 }); await page.click('text=Seguir'); } await page.waitForSelector('.sign', { timeout: 40000 }); await until(() => !cut8(), 10000, 'que se quite el aviso');
    return still ? 'avisa, y sigue al tocar el aviso' : asks ? 'avisa, y al encender la pantalla ofrece seguir' : 'sin permiso para avisar: al encender la pantalla ofrece seguir';
  });
  await test('cerrar la aplicación en plena ruta y retomarla', async () => { sh(`am force-stop ${PKG}`); await wait(1500); launch(); await attach(); await page.waitForSelector('text=Ibas hacia', { timeout: 45000 }); await page.click('text=Seguir'); await page.waitForSelector('.sign', { timeout: 20000 }); await page.click('.bar-x'); await page.waitForSelector('.find-box'); return 'pregunta, y sigue por la misma ruta'; });
  await test('atrás: cierra lo que hay abierto y, sin nada, sale al escritorio', async () => {
    await page.click('[aria-label=Ajustes]'); await page.waitForSelector('.page-head'); sh('input keyevent 4'); await until(async () => !(await page.locator('.page-head').count()), 6000, 'cerrar ajustes con atrás'); if (!front().startsWith(PKG)) throw new Error('ha salido en vez de cerrar');
    sh('input keyevent 4'); await wait(2500); const f = front(); if (f.startsWith(PKG)) throw new Error('no sale al escritorio'); launch(); await attach(); return `al salir queda ${f.split('/')[0]}`;
  });
  await test('ajustes, de pie y tumbado', async () => {
    await page.click('[aria-label=Ajustes]'); await page.waitForSelector('.page-head'); await wait(800); const a = await layout(); sh('settings put system user_rotation 1'); await wait(3000); await page.evaluate(() => { const c = getComputedStyle(document.documentElement), g = (k) => parseFloat(c.getPropertyValue(k)) || 0; window.__margen = { top: g('--sat'), right: g('--sar'), bottom: g('--sab'), left: g('--sal') }; }); const b = await layout(); shot('ajustes-girado'); sh('settings put system user_rotation 0'); await wait(2500); await home(); const l = [...a, ...b]; if (l.length) throw new Error(l.join('; ')); return 'nada fuera de sitio';
  });
  await test('descargar un país y usarlo sin conexión', async () => {
    geo(1.5218, 42.5063); await page.click('[aria-label=Ajustes]'); await page.locator('.page-body .row:has-text("Mapas y descargas")').first().click(); await page.locator('.page-body .row:has-text("Mapas sin conexión")').first().click(); await page.fill('input[aria-label="Buscar qué descargar"]', 'Andorra'); await page.waitForSelector('.page-body h4.sec, .page-body .row:has-text("Andorra")'); await wait(2500); { const l = page.locator('.page-body .row:has-text("Andorra")'), first = (await l.first().innerText()).split('\n')[0]; if (first !== 'Andorra') throw new Error(`lo primero no es el país, sino «${first}»`); await l.first().click(); } await page.locator('button:has-text("Descargar Andorra")').click();
    // Tras el modo avión, el emulador puede volver solo con datos móviles: entonces la descarga espera, lo dice y deja seguir con ellos
    await wait(3000); const wait4 = page.locator('.dl-card >> text=Usar datos móviles'); let paid = ''; if (await wait4.count()) { shot('espera-wifi'); await wait4.click(); paid = ' (sin wifi: con datos móviles, tras pedirlo)'; }
    const t = Date.now(); await page.waitForSelector('.dl-card >> text=/Hecho|instalad|Descargad/i', { timeout: 420000 }); const s = Math.round((Date.now() - t) / 1000); shot('andorra-descargada'); await home(); for (let i = 0; i < 6; i++) { geo(1.5218, 42.5063); await wait(500); }
    await net(false); await page.click('.find-box'); await page.fill('input[type=search]', 'farmàcia'); await page.keyboard.press('Enter'); await page.waitForSelector('.row[data-id], .search .row', { timeout: 30000 }); const k = await page.locator('.row[data-id]').count(); await home();
    link('geo:42.5667,1.5976?q=42.5667,1.5976(Canillo)'); await page.click('text=Cómo llegar'); await page.waitForSelector('.route-card', { timeout: 60000 }); const card = (await page.locator('.route-card').first().innerText()).replace(/\s+/g, ' '); shot('ruta-sin-conexion'); await net(true); if (!/Sin conexión/.test(card)) throw new Error(card); return `${s} s de descarga${paid}; sin red, ${k} farmacias y ruta: ${card.slice(0, 90)}`;
  }, { max: 720 });
  if (/sitio-justo|7-pulgadas/.test(name)) await test('sin sitio en el teléfono: lo dice antes de bajar nada', async () => {
    await home(); const free = +sh('df /data').split('\n')[1].split(/\s+/)[3]; sh(`fallocate -l ${Math.max(0, free - 120000)}K /data/local/tmp/lleno || dd if=/dev/zero of=/data/local/tmp/lleno bs=1M count=${Math.floor((free - 120000) / 1024)}`); await page.click('[aria-label=Ajustes]'); await page.locator('.page-body .row:has-text("Mapas y descargas")').first().click(); await page.locator('.page-body .row:has-text("Mapas sin conexión")').first().click(); await page.fill('input[aria-label="Buscar qué descargar"]', 'Portugal'); await page.locator('.page-body .row:has-text("Portugal")').first().click();
    try { await page.locator('button:has-text("Descargar Portugal")').click(); await page.waitForSelector('text=/Hace falta .+ libres/', { timeout: 15000 }); return (await page.locator('text=/Hace falta .+ libres/').first().innerText()).slice(0, 160); } finally { sh('rm -f /data/local/tmp/lleno'); }
  });
  await test('con la aplicación puesta en alemán en los ajustes de Android', async () => {
    await home(); idioma('de-DE'); await wait(2500); sh(`am force-stop ${PKG}`); await wait(800); launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); const t = (await page.locator('.sheet').first().innerText()).replace(/\s+/g, ' ').slice(0, 90), l = await page.evaluate(() => document.documentElement.lang); shot('aleman');
    idioma('es-ES'); await wait(2500); sh(`am force-stop ${PKG}`); await wait(800); launch(); await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); const back = await page.evaluate(() => document.documentElement.lang); if (!l.startsWith('de') || !back.startsWith('es')) throw new Error(`${l}, y al volver ${back}: ${t}`); return t;
  });
  await test('memoria y fallos', async () => { const m = +(/TOTAL PSS:\s+(\d+)/.exec(sh(`dumpsys meminfo ${PKG}`)) ?? /TOTAL\s+(\d+)/.exec(sh(`dumpsys meminfo ${PKG}`)))?.[1] / 1024, crash = adb('logcat', '-d', '-b', 'crash').split('\n').filter((l) => l.includes(PKG) || /FATAL EXCEPTION/.test(l)); if (crash.length) throw new Error(crash.slice(0, 3).join(' ')); return `${Math.round(m)} MB de memoria propia; sin fallos en el registro${closed ? `; entre pruebas estaba cerrada ${closed} ${closed === 1 ? 'vez' : 'veces'} y se ha vuelto a abrir` : ''}`; });
}
save(); adb('logcat', '-d', '-v', 'time', '*:W'); fs.writeFileSync(`${out}/${name}-registro.txt`, adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /atajo|chromium|AndroidRuntime/i.test(l)).slice(-400).join('\n'));
const bad = rows.filter((r) => !r.ok).length; console.log(`${name}: ${rows.length - bad} de ${rows.length} bien`); process.exit(0);
