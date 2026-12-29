/**
 * Lo descargado, en un emulador de verdad y en modo avión: ¿se dibuja el mapa?, ¿se encuentran los sitios?, ¿cuánto tarda en abrir?
 *   node tools/emulador/mapa-descargado.mjs <apk> <carpeta de resultados> <nombre>
 * El simulador de Android que se usa en las pruebas no aplicaba la cabecera Range como la WebView. Esta sonda lee un trozo de un fichero
 * descargado de las dos maneras y dice qué llega.
 */
import fs from 'node:fs';
import { PKG, adb, attach, detail, frame, geo, launch, sdk, sh, shot, wait } from './comun.mjs';
const [apk, out, name] = process.argv.slice(2), res = { name, sdk }; fs.mkdirSync(out, { recursive: true });
const save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify(res, null, 1)); let page = null;
const net = (on) => { if (sdk >= 30) sh(`cmd connectivity airplane-mode ${on ? 'disable' : 'enable'}`); else { sh(`svc wifi ${on ? 'enable' : 'disable'}`); sh(`svc data ${on ? 'enable' : 'disable'}`); } if (on) sh('svc wifi enable'); };
try {
  sh('settings put system accelerometer_rotation 0'); const r = adb('install', '-r', '-g', apk); if (!/Success/.test(r)) throw new Error(r);
  for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) sh(`pm grant ${PKG} android.permission.${p}`);
  let sigue = true; (async () => { while (sigue) { geo(1.5218, 42.5063); await wait(1000); } })();
  launch(); page = await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); await wait(4000);
  await page.click('[aria-label=Ajustes]'); await page.locator('.page-body .row:has-text("Mapas y descargas"), .page-body .row:has-text("Mapas sin conexión")').first().click(); await wait(600); if (!(await page.locator('input[aria-label="Buscar qué descargar"]').count())) await page.locator('.page-body .row:has-text("Mapas sin conexión")').first().click();
  await page.fill('input[aria-label="Buscar qué descargar"]', 'Andorra'); await page.waitForSelector('text=Andorra', { timeout: 60000 }); await wait(1500);
  await page.locator('.page-body .row:has-text("Andorra"), .page-body button:has-text("Descargar")').first().click(); await wait(1500); const dl = page.locator('button:has-text("Descargar")').first(); if (await dl.count()) await dl.click().catch(() => {});
  await wait(4000); const pay = page.locator('text=Usar datos móviles'); if (await pay.count()) await pay.first().click(); await page.waitForSelector('.dl-card >> text=/Hecho|instalad|Descargad/i', { timeout: 420000 }); await wait(8000);
  res.zonas = await page.evaluate(() => JSON.parse(window.AtajoNative.regions()).map((x) => ({ id: x.id, ficheros: Object.fromEntries(Object.entries(x.files).map(([k, v]) => [k, v.size])) })));
  // Un trozo que no está al principio, pedido con la cabecera y con la dirección
  const id = res.zonas.find((z) => z.ficheros['map.pmtiles'])?.id;
  res.trozo = await page.evaluate(async (id) => {
    const u = `regiones/${id}/map.pmtiles`, get = async (a, b, how) => { try { const r = await fetch(how ? `${u}?trozo=${a}-${b}` : u, how ? {} : { headers: { Range: `bytes=${a}-${b}` } }), x = new Uint8Array(await r.arrayBuffer()); return { estado: r.status, bytes: x.length, primeros: [...x.slice(0, 6)] }; } catch (e) { return { error: String(e).slice(0, 80) }; } };
    return { principio: { cabecera: await get(0, 999), direccion: await get(0, 999, true) }, medio: { cabecera: await get(500000, 500999), direccion: await get(500000, 500999, true) }, dentro: { cabecera: await get(400, 1399), direccion: await get(400, 1399, true) } };
  }, id);
  // Se borra lo que se haya visto con conexión: lo que se dibuje tiene que salir de lo descargado
  await page.evaluate(() => new Promise((ok) => { const q = indexedDB.open('atajo'); q.onerror = () => ok(0); q.onsuccess = () => { const t = q.result.transaction('tiles', 'readwrite'); t.objectStore('tiles').clear(); t.oncomplete = () => ok(1); t.onerror = () => ok(0); }; })).catch(() => {});
  net(false); await wait(3000); sh(`am force-stop ${PKG}`); await wait(2000);
  const t0 = Date.now(); launch(); page = await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); res.abre = Date.now() - t0; page.on('console', (m) => (res.consola ??= []).push(m.text().slice(0, 200)));
  await wait(15000); shot(`${out}/${name}-01-mapa.png`); const f = frame(); res.dibujo = f ? detail(`${out}/${name}-01-mapa.png`, { ...f, y: f.y + Math.round(f.h * 0.15), h: Math.round(f.h * 0.4) }) : null;
  await page.click('.find-box'); await page.fill('input[type=search]', 'farmacias'); await wait(300); const t1 = Date.now(); await page.keyboard.press('Enter'); await page.waitForSelector('.sheet .row .row-title', { timeout: 30000 }).catch(() => {}); res.farmacias = { ms: Date.now() - t1, n: await page.locator('.sheet .row .row-title').count(), primera: await page.locator('.sheet .row .row-title').first().innerText().catch(() => '') }; await wait(4000); shot(`${out}/${name}-02-farmacias.png`);
  sigue = false; net(true); console.log(JSON.stringify(res));
} catch (e) { res.error = String(e.message).split('\n')[0].slice(0, 300); shot(`${out}/${name}-fallo.png`); console.log('MAL', res.error, JSON.stringify(res)); }
save(); fs.writeFileSync(`${out}/${name}-registro.txt`, adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /atajo|chromium|AndroidRuntime/i.test(l)).slice(-250).join('\n')); process.exit(0);
