/**
 * Abrir la aplicación en frío: cuánto tarda en verse la interfaz, con la RC4 y con lo de ahora, en el mismo emulador y por turnos; y qué se ve mientras.
 *   node tools/emulador/entrada.mjs <carpeta de los apk>/x.apk <salida> <nombre>
 * Lo de ahora se abre con la animación de entrada y con «Quitar animaciones» del sistema: la diferencia es lo que cuesta la animación.
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ACT, adb, attach, PKG, sh, sdk, shot, wait } from './comun.mjs';
const [apk, out, name] = process.argv.slice(2), dir = path.dirname(apk); fs.mkdirSync(out, { recursive: true });
const rows = [], errors = [], save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ name, sdk, webview: /versionName=([\d.]+)/.exec(sh('dumpsys package com.google.android.webview') || sh('dumpsys package com.android.webview'))?.[1] ?? '', rows, errors }, null, 1));
const race = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`sin respuesta en ${ms / 1000} s: ${what}`)), ms))]);
sh('settings put secure location_mode 3'); fs.writeFileSync(`${out}/${name}-arranque.log`, '');
let puesta = '';
const pone = (v) => { if (puesta === v) return; adb('uninstall', PKG); const r = adb('install', '-r', '-g', `${dir}/${v}.apk`); fs.appendFileSync(`${out}/${name}-arranque.log`, `${v}: ${r}`); puesta = v; };
const abre = async (v, quieta, vez, film = '') => {
  sh(`settings put global animator_duration_scale ${quieta ? 0 : 1}`); sh(`am force-stop ${PKG}`); sh('input keyevent 3'); await wait(2500);
  adb('logcat', '-c'); let rec = null; if (film) { rec = spawn('adb', ['shell', 'screenrecord', '--bit-rate', '6000000', '--time-limit', '12', '/sdcard/entrada.mp4']); await wait(1200); }
  const t = Date.now(), am = sh(`am start -W -n ${ACT} -a android.intent.action.MAIN -c android.intent.category.LAUNCHER`), row = { v, quieta, vez, film: !!film, ventana: +(/TotalTime: (\d+)/.exec(am)?.[1] ?? 0) };
  try {
    const p = await race(attach(), 60000, 'engancharse a la página');
    // Se mira cada 25 ms desde que hay página: `visto` es el primer momento con el buscador en pantalla; si ya estaba al llegar, es un «como mucho»
    const x = await race(p.evaluate(() => new Promise((ok) => { let k = 0; const m = () => { const b = document.querySelector('.find-box'); if (!b) { k++; return void setTimeout(m, 25); } const e = (n) => { const z = performance.getEntriesByName(n)[0]; return z ? Math.round(z.startTime) : null; }; const visto = performance.now(); setTimeout(() => ok({ origen: performance.timeOrigin, visto: Math.round(visto), primero: k === 0, fcp: e('first-contentful-paint'), interfaz: e('interfaz'), mapa: e('mapa') }), 4000); }; m(); })), 60000, 'la interfaz');
    const now = +sh('date +%s%3N').trim(), base = Math.round(x.origen - (t + now - Date.now())); // la hora del emulador y la de aquí
    Object.assign(row, { pagina: base, visto: base + x.visto, alLlegar: x.primero, fcp: x.fcp === null ? null : base + x.fcp, interfaz: x.interfaz === null ? null : base + x.interfaz, mapa: x.mapa === null ? null : base + x.mapa });
  } catch (e) {
    row.error = String(e.message).slice(0, 200); shot(`${out}/${name}-fallo-${rows.length}.png`);
    errors.push({ fila: rows.length, registro: adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /atajo|chromium|AndroidRuntime|ANR|lowmemory|am_kill|WebView/i.test(l)).slice(-60) });
  }
  rows.push(row); console.log(JSON.stringify(row)); save();
  if (rec) {
    await race(new Promise((ok) => rec.on('exit', ok)), 20000, 'el vídeo').catch(() => rec.kill()); await wait(500); adb('pull', '/sdcard/entrada.mp4', `${film}.mp4`);
    spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${film}.mp4`, '-vf', 'fps=15,scale=200:-2,tile=15x10:padding=6:color=white', '-frames:v', '1', `${film}.png`], { timeout: 120000 }); fs.rmSync(`${film}.mp4`, { force: true });
  }
};
// Por turnos y dos vueltas, para que una racha mala de la máquina no caiga siempre en la misma. La primera apertura de cada instalación va aparte (vez 0)
for (let vuelta = 0; vuelta < 2; vuelta++) {
  pone('rc4'); for (let i = 0; i < 4; i++) await abre('rc4', false, i && vuelta * 3 + i);
  pone('rc5'); for (let i = 0; i < 7; i++) await abre('rc5', i > 0 && i % 2 === 0, i && vuelta * 6 + i);
}
if (spawnSync('which', ['ffmpeg']).status) spawnSync('sudo', ['apt-get', 'install', '-y', '-qq', 'ffmpeg'], { timeout: 300000 });
await abre('rc5', false, 90, `${out}/${name}-tira`); await abre('rc5', true, 91, `${out}/${name}-quieta`);
sh('settings put global animator_duration_scale 1'); save(); process.exit(0);
