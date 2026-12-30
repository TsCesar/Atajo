/** Lo que comparten las sondas de emulador: adb, engancharse a la página y mirar la pantalla. */
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../web/package.json', import.meta.url)), { _android } = require('playwright-core');
export const PKG = 'app.atajo.eval', ACT = `${PKG}/app.atajo.MainActivity`;
export const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const run = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 64e6, timeout: a[0] === 'install' ? 300000 : 60000 }); return (r.stdout ?? '') + (r.status ? r.stderr ?? '' : ''); };
/** Recién instalada, en español: el emulador está en inglés y desde la RC5 la aplicación le hace caso, y las sondas buscan los rótulos en español. */
export const adb = (...a) => { const t = run(...a); if (a[0] === 'install' && /Success/.test(t) && +run('shell', 'getprop ro.build.version.sdk').trim() >= 33) run('shell', `cmd locale set-app-locales ${PKG} --locales es-ES`); return t; };
export const sh = (c) => adb('shell', c);
export const sdk = +sh('getprop ro.build.version.sdk').trim();
export const until = async (f, ms, what) => { const t = Date.now(); for (;;) { try { const x = await f(); if (x) return x; } catch { /* todavía no */ } if (Date.now() - t > ms) throw new Error(`tarda más de ${ms / 1000} s: ${what}`); await wait(250); } };
export const pidOf = () => sh(`pidof ${PKG}`).trim().split(/\s+/)[0] ?? '';
export const launch = (extra = '') => sh(`am start -W -n ${ACT} -a android.intent.action.MAIN -c android.intent.category.LAUNCHER ${extra}`);
export const link = (u) => sh(`am start -W -a android.intent.action.VIEW -d '${u}' -n ${ACT}`);
export const geo = (lng, lat, knots = 0) => adb('emu', 'geo', 'fix', String(lng), String(lat), '900', '10', String(knots));
let dev = null;
export async function attach() {
  const devices = async () => (await _android.devices())[0];
  dev ??= await until(devices, 30000, 'el emulador');
  for (let k = 0; ; k++) {
    try {
      const w = await until(() => { const pid = +pidOf(); return pid && dev.webViews().find((x) => x.pkg() === PKG && x.pid() === pid); }, 60000, 'la página de la aplicación');
      const page = await w.page(); page.setDefaultTimeout(20000); await page.evaluate(() => 1); return page;
    } catch (e) { if (k > 4) throw e; await dev?.close().catch(() => {}); dev = null; await wait(2000); dev = await until(devices, 30000, 'el emulador'); }
  }
}
export const shot = (f) => { try { fs.writeFileSync(f, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 64e6, timeout: 60000 })); } catch (e) { console.log('captura:', e.message.slice(0, 120)); } };
/** Dónde está la ventana de la aplicación en la pantalla, en píxeles. */
export const frame = () => { const d = sh('dumpsys window windows'), i = d.search(new RegExp(`Window\\{[^}]*${PKG.replace(/\./g, '\\.')}/app\\.atajo\\.MainActivity\\}:`)); if (i < 0) return null; const m = /\bframe=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(d.slice(i, i + 6000)) ?? /mFrame=\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]/.exec(d.slice(i, i + 6000)); return m ? { x: +m[1], y: +m[2], w: m[3] - m[1], h: m[4] - m[2] } : null; };
/** Cuánto hay dibujado en la ventana: 0 es un color liso. */
export const detail = (png, f) => { const r = spawnSync('convert', [png, '-crop', `${f.w}x${f.h}+${Math.max(0, f.x)}+${Math.max(0, f.y)}`, '+repage', '-colorspace', 'Gray', '-format', '%[fx:standard_deviation]', 'info:'], { encoding: 'utf8' }); return +(+r.stdout).toFixed(4) || 0; };
