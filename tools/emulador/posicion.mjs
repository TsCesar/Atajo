/**
 * La primera posición después de dar el permiso, muchas veces seguidas y con las dos versiones: cuánto tarda y, si no llega, por qué y qué la desatasca.
 *   node tools/emulador/posicion.mjs <carpeta de los apk>/x.apk <salida> <nombre>
 * En la pasada 23 de los emuladores una tablet vio seis satélites y no enseñó la posición en ochenta segundos, y al abrirla otra vez sí. Es lo mismo que
 * César sospechaba de su tablet, así que se busca aquí. Cada vuelta empieza de cero (sin permiso ni datos) y el receptor da posiciones todo el rato.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ACT, adb, attach, geo, launch, PKG, sdk, sh, shot, until, wait } from './comun.mjs';
const [apk, out, name] = process.argv.slice(2), dir = path.dirname(apk); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/${name}-arranque.log`, '');
const rows = [], casos = [], save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ name, sdk, rows, casos }, null, 1));
sh('settings put secure location_mode 3'); sh('settings put global window_animation_scale 0');
let k = 0, last = 0;
/** Como un receptor: una posición cada medio segundo, que apenas se mueve. */
const pulso = () => { const t = Date.now(); if (t - last < 450) return; last = t; geo(-5.5671 + (k++ % 20) * 1e-6, 42.5987); };
/** Los avisos de otras aplicaciones se ponen delante y se quedan con los toques. */
const limpia = () => { if (!/Application (?:Not Responding|Error): (?!app\.atajo)/.test(sh('dumpsys window windows'))) return false; const x = /resource-id="android:id\/aerr_close"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(ui()); if (x) sh(`input tap ${(+x[1] + +x[3]) >> 1} ${(+x[2] + +x[4]) >> 1}`); return !!x; };
const ui = () => { sh('uiautomator dump /sdcard/ui.xml >/dev/null 2>&1'); return sh('cat /sdcard/ui.xml'); };
const dado = () => /ACCESS_FINE_LOCATION: granted=true/.test(sh(`dumpsys package ${PKG}`));
const permite = async (page) => {
  await page.locator('.card-loc .btn').first().click();
  await until(() => { if (limpia()) return false; const x = /resource-id="[^"]*permission_allow_foreground_only_button"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(ui()); if (!x) return false; sh(`input tap ${(+x[1] + +x[3]) >> 1} ${(+x[2] + +x[4]) >> 1}`); return true; }, 30000, 'el aviso de permiso');
  await until(dado, 6000, 'que el permiso quede dado');
};
const punto = (page) => page.locator('.puck:visible').count().catch(() => 0);
/** Espera la posición mandando pulsos. Milisegundos, o null si no llega. */
const espera = async (page, ms) => { const t = Date.now(); while (Date.now() - t < ms) { pulso(); if (await punto(page)) return Date.now() - t; await wait(120); } return null; };
/** Lo que apunta Android de quién ha pedido posiciones y a quién se las ha dado, y lo que ha recibido la página. */
const huella = async (page) => ({ pagina: await page.evaluate(() => ({ ...window.__cuenta, chip: document.querySelector('.chip-w.loc')?.textContent ?? null })).catch((e) => String(e.message).slice(0, 120)), android: sh('dumpsys location').split('\n').map((l) => l.trimEnd()).filter((l) => /atajo|provider:|provider \[|last (?:coarse )?location|event|deliver|received|enabled|Request\[|status|mStarted|mFixInterval|TTFF|time to first/i.test(l)).slice(-160), registro: adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /gnss|gps|Locat|fused|atajo.*(?:Exception|W\/)|SecurityException|AppOps/i.test(l) && !/AppsFilter|NetworkFactory/.test(l)).slice(-90) });
const vuelta = async (v, sinRed) => {
  const r = { v, sinRed }; sh(`pm clear ${PKG}`); if (sdk >= 33) sh(`cmd locale set-app-locales ${PKG} --locales es-ES`); adb('logcat', '-c'); if (sinRed) { sh('cmd connectivity airplane-mode enable'); await wait(1500); }
  try {
    launch(); const page = await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); await wait(800);
    await page.evaluate(() => { const f = window.__atajo, c = (window.__cuenta = { loc: 0, gnss: 0, ultima: null, cielo: null, estado: null }); window.__atajo = (e, d) => { if (e === 'loc') { c.loc++; c.ultima = d; } if (e === 'gnss') { c.gnss++; c.cielo = d; } if (e === 'locstatus') c.estado = d; return f(e, d); }; });
    await permite(page); r.ms = await espera(page, 40000);
    if (r.ms === null) {
      // Atascada: qué la desatasca, de lo más suave a lo más brusco
      const h = await huella(page); shot(`${out}/${name}-atasco-${casos.length}.png`); let page2 = page;
      for (const [como, haz] of [['esperar otros 30 s', async () => {}], ['tocar «Mi ubicación»', async () => { await page.locator('[aria-label="Mi ubicación"]').first().click({ timeout: 5000 }).catch(() => {}); }], ['salir al escritorio y volver', async () => { sh('input keyevent 3'); await wait(2500); sh(`am start -n ${ACT}`); await wait(1500); }], ['cerrarla y abrirla', async () => { sh(`am force-stop ${PKG}`); await wait(800); launch(); page2 = await attach(); await page2.waitForSelector('.find-box', { timeout: 60000 }); }]]) {
        await haz(); const ms = await espera(page2, 30000); (r.probado ??= []).push([como, ms]); if (ms !== null) { r.desatasca = como; break; }
      }
      casos.push({ fila: rows.length, ...h });
    }
  } catch (e) { r.error = String(e.message).split('\n')[0].slice(0, 200); shot(`${out}/${name}-error-${rows.length}.png`); }
  if (sinRed) { sh('cmd connectivity airplane-mode disable'); await wait(5000); }
  rows.push(r); console.log(JSON.stringify(r)); save();
};
const pone = (v) => { adb('uninstall', PKG); console.log(v, adb('install', '-r', `${dir}/${v}.apk`).trim().split('\n').pop()); };
const t0 = Date.now(), minutos = 55;
for (let ronda = 0; ronda < 3 && Date.now() - t0 < minutos * 60000; ronda++) for (const v of ['rc5', 'rc4']) { pone(v); for (let i = 0; i < 9 && Date.now() - t0 < minutos * 60000; i++) await vuelta(v, i % 3 === 2); }
save(); process.exit(0);
