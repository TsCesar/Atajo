/**
 * Abrirla muchas veces recién instalada: cuánto tarda y, si se queda en la portada, qué está esperando.
 *   node tools/emulador/arranques.mjs <carpeta de los apk>/x.apk <salida> <nombre>
 * En la sonda de la posición, la tablet con Android 14 se quedó cinco veces de 34 en la portada más de un minuto, con la RC4 y con la RC5. Aquí se guarda qué hace el
 * hilo principal, qué procesos hay y qué dice el registro, y si se arregla esperando, volviendo a ella o cerrándola.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ACT, adb, launch, pidOf, PKG, sdk, sh, shot, wait } from './comun.mjs';
const [apk, out, name] = process.argv.slice(2), dir = path.dirname(apk); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(`${out}/${name}-arranque.log`, '');
const rows = [], casos = [], save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ name, sdk, rows, casos }, null, 1));
console.log(adb('root').trim()); await wait(3000); adb('wait-for-device');
sh('settings put global hide_error_dialogs 1'); sh('settings put secure location_mode 3');
/** Está abierta cuando ha dibujado algo suyo: la portada es una ventana del sistema. */
const abierta = () => /mDrawState=HAS_DRAWN/.test(sh(`dumpsys window windows | grep -A40 'Window{[^}]*${PKG}/app.atajo.MainActivity}'`));
const espera = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (abierta()) return Date.now() - t; await wait(250); } return null; };
const huella = () => {
  const pid = pidOf(), t = (s, n) => s.split('\n').map((l) => l.trimEnd()).slice(-n);
  return { pid, procesos: t(sh('ps -A -o PID,PPID,S,ETIME,NAME').split('\n').filter((l) => /atajo|webview|zygote|chrome/i.test(l)).join('\n'), 20), actividad: t(sh('dumpsys activity activities').split('\n').filter((l) => /atajo|topResumed|mStarting|reportedDrawn/i.test(l)).join('\n'), 25), pila: pid ? sh(`debuggerd -b ${pid}`).split('\n').slice(0, 75) : [], java: pid ? (sh(`kill -3 ${pid}; sleep 2; cat $(ls -t /data/anr/* 2>/dev/null | head -1)`).split('\n').slice(0, 1200).join('\n').split('"main"')[1] ?? '').split('\n').slice(0, 60) : [],
    registro: t(adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /atajo|webview|chromium|cr_|ActivityTaskManager|ActivityManager|zygote|lowmemory|lmkd|art *\(/i.test(l) && !/AppsFilter|SELinux/.test(l)).join('\n'), 140) };
};
const vuelta = async (v, i) => {
  const r = { v, limpia: i % 3 !== 2 }; if (r.limpia) sh(`pm clear ${PKG}`); else sh(`am force-stop ${PKG}`); adb('logcat', '-c');
  launch(); r.ms = await espera(40000);
  if (r.ms === null) {
    const h = huella(); shot(`${out}/${name}-atasco-${casos.length}.png`);
    for (const [como, haz] of [['esperar otro minuto', async () => {}], ['salir al escritorio y volver', async () => { sh('input keyevent 3'); await wait(2500); sh(`am start -n ${ACT}`); }], ['cerrarla y abrirla', async () => { sh(`am force-stop ${PKG}`); await wait(800); launch(); }]]) { await haz(); const ms = await espera(60000); (r.probado ??= []).push([como, ms]); if (ms !== null) { r.desatasca = como; break; } }
    casos.push({ fila: rows.length, ...h });
  }
  rows.push(r); console.log(JSON.stringify(r)); save();
};
const t0 = Date.now(), tiempo = () => Date.now() - t0 < 50 * 60000;
for (let ronda = 0; ronda < 4 && tiempo(); ronda++) for (const v of ['rc5', 'rc4']) { adb('uninstall', PKG); console.log(v, adb('install', '-r', `${dir}/${v}.apk`).trim().split('\n').pop()); for (let i = 0; i < 15 && tiempo(); i++) await vuelta(v, i); }
save(); process.exit(0);
