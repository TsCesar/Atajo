/**
 * Un rato largo sin internet, en un emulador de verdad: modo avión, una zona descargada, una ruta y el receptor dando una posición por segundo.
 * Apunta cada pocos segundos lo que dice la pantalla y dónde cree la aplicación que está.
 *   node tools/emulador/sin-internet.mjs <apk> <carpeta de resultados> <nombre> <minutos>
 * El receptor del emulador da la posición que se le manda: dice si la APLICACIÓN aguanta, no cómo recibe los satélites un aparato concreto.
 */
import fs from 'node:fs';
import { PKG, adb, attach, geo, launch, link, sdk, sh, shot, until, wait } from './comun.mjs';
const [apk, out, name, mins] = process.argv.slice(2), MIN = +mins, t00 = Date.now(), log = [], res = { name, sdk, minutos: MIN, muestras: [] }; fs.mkdirSync(out, { recursive: true });
const save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify(res, null, 1)); let page = null;
const D = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111195;
const net = (on) => { if (sdk >= 30) sh(`cmd connectivity airplane-mode ${on ? 'disable' : 'enable'}`); else { sh(`svc wifi ${on ? 'enable' : 'disable'}`); sh(`svc data ${on ? 'enable' : 'disable'}`); } if (on) sh('svc wifi enable'); };
try {
  sh('settings put system accelerometer_rotation 0'); sh('settings put global window_animation_scale 0'); const r = adb('install', '-r', '-g', apk); if (!/Success/.test(r)) throw new Error(r);
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) sh(`pm grant ${PKG} android.permission.${p}`);
  // Andorra: la zona publicada más pequeña con sus carreteras enteras
  let at = [1.5218, 42.5063], v = 0, sigue = true, sent = 0; (async () => { while (sigue) { const t = Date.now(); geo(at[0], at[1], v); sent++; await wait(Math.max(50, 1000 - (Date.now() - t))); } })();
  launch(); page = await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); await wait(5000);
  await page.click('[aria-label=Ajustes]'); await page.locator('.page-body .row:has-text("Mapas y descargas"), .page-body .row:has-text("Mapas sin conexión")').first().click(); await wait(600); if (!(await page.locator('input[aria-label="Buscar qué descargar"]').count())) await page.locator('.page-body .row:has-text("Mapas sin conexión")').first().click();
  await page.fill('input[aria-label="Buscar qué descargar"]', 'Andorra'); await page.waitForSelector('text=Andorra', { timeout: 60000 }); await wait(1500);
  await page.locator('.page-body .row:has-text("Andorra"), .page-body button:has-text("Descargar")').first().click(); await wait(1500); const dl = page.locator('button:has-text("Descargar")').first(); if (await dl.count()) await dl.click().catch(() => {});
  await wait(4000); const pay = page.locator('text=Usar datos móviles'); if (await pay.count()) await pay.first().click(); await page.waitForSelector('.dl-card >> text=/Hecho|instalad|Descargad/i', { timeout: 420000 }); shot(`${out}/${name}-01-descargada.png`);
  for (let i = 0; i < 8 && !(await page.locator('.find-box').isVisible()); i++) { await page.evaluate(() => window.__atajo('back')); await wait(400); }
  net(false); await wait(4000); res.sinRed = Date.now();
  const track = async (to) => {
    link(`geo:${to[1]},${to[0]}?q=${to[1]},${to[0]}(Destino)`); await page.waitForSelector('text=Cómo llegar', { timeout: 40000 }); const t = Date.now(); await page.click('text=Cómo llegar'); await page.waitForSelector('.route-card', { timeout: 120000 }); (res.rutas ??= []).push(Date.now() - t); await page.click('text=Iniciar'); await page.waitForSelector('.sign', { timeout: 40000 }); await wait(1500);
    const l = await page.evaluate(() => new Promise((ok) => { const q = indexedDB.open('atajo'); q.onerror = () => ok([]); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get('ruta-en-curso'); g.onsuccess = () => ok(g.result?.v?.coords ?? []); g.onerror = () => ok([]); }; })), o = [];
    for (let i = 1; i < l.length; i++) { const k = Math.max(1, Math.round(D(l[i - 1], l[i]) / 13)); for (let j = 0; j < k; j++) o.push([l[i - 1][0] + ((l[i][0] - l[i - 1][0]) * j) / k, l[i - 1][1] + ((l[i][1] - l[i - 1][1]) * j) / k]); } return o;
  };
  const DEST = [[1.5976, 42.5667], [1.4913, 42.4637], [1.6594, 42.5842], [1.5218, 42.5063]]; let leg = 0, pts = await track(DEST[0]), k = 0;
  const look = () => page.evaluate(() => ({ aviso: [...document.querySelectorAll('.nav-status b, .chip-w.loc, .offline')].map((e) => e.textContent.trim()), eta: document.querySelector('.bar-eta')?.innerText.replace(/\s+/g, ' ') ?? '', signo: document.querySelector('.sign')?.innerText.replace(/\s+/g, ' ').slice(0, 60) ?? '', v: document.querySelector('.speed b')?.textContent ?? '', calc: !!document.querySelector('.puck.guess'), t: Math.round(performance.now()) }));
  v = 25; const end = Date.now() + MIN * 60e3; let next = 0, mem = 0;
  while (Date.now() < end) {
    if (k < pts.length) { at = pts[k++]; await wait(1000); }
    else { v = 0; await page.waitForSelector('.arrived', { timeout: 20000 }).catch(() => {}); await page.locator('button:has-text("Hecho"), button:has-text("Continuar")').first().click({ timeout: 5000 }).catch(() => {}); await wait(800); for (let i = 0; i < 6 && !(await page.locator('.find-box').isVisible()); i++) { await page.evaluate(() => window.__atajo('back')); await wait(500); } leg = (leg + 1) % DEST.length; pts = await track(DEST[leg]); k = 0; v = 25; res.viajes = (res.viajes ?? 1) + 1; }
    if (Date.now() > next) { next = Date.now() + 5000; const m = await look().catch((e) => ({ error: e.message.slice(0, 80) })); m.s = Math.round((Date.now() - res.sinRed) / 1000); if (Date.now() > mem) { mem = Date.now() + 120e3; m.mb = Math.round(+(/TOTAL PSS:\s+(\d+)/.exec(sh(`dumpsys meminfo ${PKG}`))?.[1] ?? 0) / 1024); } res.muestras.push(m); save(); }
  }
  sigue = false; shot(`${out}/${name}-02-final.png`);
  const w = res.muestras, gps = w.filter((m) => m.aviso?.some((a) => /GPS|satélites|posición|Última/i.test(a) && !/Sin internet/i.test(a)));
  res.resumen = { muestras: w.length, conAvisoGPS: gps.length, avisos: [...new Set(gps.flatMap((m) => m.aviso))], calculada: w.filter((m) => m.calc).length, enRuta: w.filter((m) => m.signo).length, enviadas: sent, memoria: w.filter((m) => m.mb).map((m) => m.mb), errores: w.filter((m) => m.error).length };
  net(true); console.log(JSON.stringify(res.resumen));
} catch (e) { res.error = String(e.message).split('\n')[0].slice(0, 300); shot(`${out}/${name}-fallo.png`); console.log('MAL', res.error); }
save(); fs.writeFileSync(`${out}/${name}-registro.txt`, adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /atajo|AndroidRuntime|GnssLocation/i.test(l)).slice(-200).join('\n')); process.exit(0);
