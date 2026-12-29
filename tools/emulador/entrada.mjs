/**
 * Abrir la aplicación en frío: cuánto tarda en verse la interfaz y qué se ve mientras tanto, fotograma a fotograma.
 *   node tools/emulador/entrada.mjs <apk> <salida> <nombre>
 * Se abre seis veces: la primera recién instalada, cuatro más, y otra con «Quitar animaciones» del sistema. De la segunda y la última se guarda una tira.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { ACT, adb, attach, PKG, sh, sdk, until, wait } from './comun.mjs';
const [apk, out, name] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const rows = [], save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ name, sdk, webview: /versionName=([\d.]+)/.exec(sh('dumpsys package com.google.android.webview') || sh('dumpsys package com.android.webview'))?.[1] ?? '', rows }, null, 1));
fs.writeFileSync(`${out}/${name}-arranque.log`, adb('install', '-r', '-g', apk)); sh('settings put secure location_mode 3');
const have = (c) => spawnSync('which', [c]).status === 0; if (!have('ffmpeg')) spawnSync('sudo', ['apt-get', 'install', '-y', '-qq', 'ffmpeg'], { timeout: 300000 });
for (let i = 0; i < 6; i++) {
  const still = i === 5, film = i === 1 || still, f = `${out}/${name}-${still ? 'quieta' : 'tira'}`;
  sh(`settings put global animator_duration_scale ${still ? 0 : 1}`); sh(`am force-stop ${PKG}`); sh('input keyevent 3'); await wait(2500);
  let rec = null; if (film) { rec = spawn('adb', ['shell', 'screenrecord', '--bit-rate', '6000000', '--time-limit', '9', '/sdcard/entrada.mp4']); await wait(1200); }
  const t = Date.now(), am = sh(`am start -W -n ${ACT} -a android.intent.action.MAIN -c android.intent.category.LAUNCHER`), total = +(/TotalTime: (\d+)/.exec(am)?.[1] ?? 0);
  const p = await attach().catch(() => null), page = p && (await p.evaluate(() => new Promise((ok) => { const m = () => (document.querySelector('.find-box') ? ok({ interfaz: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now()), origen: performance.timeOrigin }) : setTimeout(m, 30)); m(); })).catch(() => null));
  const now = +sh('date +%s%3N').trim(), skew = now - Date.now(); // la hora del emulador y la de aquí
  rows.push({ vez: i + 1, quieta: still, ventana: total, interfaz: page ? Math.round(page.origen + page.interfaz - (t + skew)) : null }); console.log(JSON.stringify(rows.at(-1))); save();
  if (rec) {
    await new Promise((ok) => rec.on('exit', ok)); adb('pull', '/sdcard/entrada.mp4', `${f}.mp4`);
    // Los fotogramas distintos entre sí, a 15 por segundo, con su momento
    spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${f}.mp4`, '-vf', "fps=15,scale=240:-2,tile=12x6:padding=6:color=white", '-frames:v', '1', `${f}.png`]); fs.rmSync(`${f}.mp4`, { force: true });
  }
  await wait(1500);
}
sh('settings put global animator_duration_scale 1');
fs.writeFileSync(`${out}/${name}-registro.txt`, adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /atajo|chromium|AndroidRuntime|SplashScreen/i.test(l)).slice(-200).join('\n')); save(); process.exit(0);
