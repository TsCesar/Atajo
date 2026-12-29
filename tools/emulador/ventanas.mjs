/**
 * Minimizar, ventana flotante, girar, cambiar de tamaño y volver, en un emulador de verdad y SIN tocar la pantalla: lo que tarda la aplicación
 * en ajustarse sola y en estar lista al volver (RC4-030, 031 y 032).
 *   node tools/emulador/ventanas.mjs <apk> <carpeta de resultados> <nombre>
 */
import fs from 'node:fs';
import { ACT, PKG, adb, attach, detail, frame, geo, launch, link, pidOf, sdk, sh, shot, until, wait } from './comun.mjs';
const [apk, out, name] = process.argv.slice(2), rows = [], t00 = Date.now(); fs.mkdirSync(out, { recursive: true });
let page = null, n = 0;
const foto = (k) => { const f = `${out}/${name}-${String(++n).padStart(2, '0')}-${k}.png`; shot(f); return f; };
/** Lo que mide la página por dentro. */
const look = () => page.evaluate(() => { const c = document.querySelector('.maplibregl-canvas'), r = c?.getBoundingClientRect(), a = document.querySelector('.app')?.getBoundingClientRect(), s = getComputedStyle(document.documentElement); return { w: innerWidth, h: innerHeight, dpr: devicePixelRatio, app: a && [a.width, a.height].map(Math.round), css: r && [r.width, r.height].map(Math.round), buf: c && [c.width, c.height], vis: document.visibilityState, pip: document.documentElement.classList.contains('pip'), sat: s.getPropertyValue('--sat'), sab: s.getPropertyValue('--sab'), t: Math.round(performance.now()), lost: window.__lost ?? 0, back: window.__back ?? 0, sign: !!document.querySelector('.sign'), eta: document.querySelector('.bar-eta')?.innerText?.replace(/\s+/g, ' ') ?? '' }; });
/** ¿Está todo a la medida de la ventana? Dice qué no. */
function fits(m, f) {
  const bad = []; if (!m?.css) return ['sin mapa'];
  if (f && Math.abs(f.w / m.dpr - m.w) > 3) bad.push(`la página cree medir ${m.w} de ancho y la ventana mide ${Math.round(f.w / m.dpr)}`);
  if (f && Math.abs(f.h / m.dpr - m.h) > 3) bad.push(`la página cree medir ${m.h} de alto y la ventana mide ${Math.round(f.h / m.dpr)}`);
  if (Math.abs(m.css[0] - m.w) > 2 || Math.abs(m.css[1] - m.h) > 2) bad.push(`el mapa ocupa ${m.css.join('×')} de ${m.w}×${m.h}`);
  const kx = m.buf[0] / m.css[0], ky = m.buf[1] / m.css[1]; if (Math.abs(kx - ky) > 0.03) bad.push(`el mapa sale deformado (${kx.toFixed(2)} y ${ky.toFixed(2)})`);
  return bad;
}
/** Mira cada poco, sin tocar nada, hasta que encaja o pasan `ms`. Devuelve cuánto ha tardado. */
async function settle(k, ms = 6000) {
  const t = Date.now(); let bad = ['sin mirar'], m = null, f = null; const seen = [];
  while (Date.now() - t < ms) { m = await Promise.race([look().catch(() => null), wait(4000).then(() => null)]); f = frame(); bad = m ? fits(m, f) : ['la página no contesta']; if (!bad.length) break; if (!seen.length || seen.at(-1)[1] !== bad[0]) seen.push([Date.now() - t, bad[0]]); await wait(150); }
  const s = { ms: Date.now() - t, bien: !bad.length, bad, m, f, seen: seen.slice(0, 6) }; await wait(500); s.foto = foto(k); s.detalle = f ? detail(s.foto, f) : 0; return s;
}
async function paso(title, fn) {
  const t = Date.now(); try { const r = await fn(); rows.push({ title, s: (Date.now() - t) / 1000, ...r }); console.log(r?.bien === false ? 'MAL ' : 'ok  ', title, JSON.stringify({ ms: r?.ms, bad: r?.bad, info: r?.info, detalle: r?.detalle }).slice(0, 420)); }
  catch (e) { rows.push({ title, s: (Date.now() - t) / 1000, bien: false, bad: [String(e.message).split('\n')[0].slice(0, 260)] }); console.log('MAL ', title, e.message.split('\n')[0].slice(0, 260)); foto('fallo'); }
  save();
}
const save = () => fs.writeFileSync(`${out}/${name}.json`, JSON.stringify({ name, sdk, min: Math.round((Date.now() - t00) / 6000) / 10, webview: /versionName=(\S+)/.exec(sh('dumpsys package com.google.android.webview'))?.[1], rows }, null, 1));
/** Los avisos de que la gráfica se pierde y se recupera, contados desde que se mira. */
const spy = () => page.evaluate(() => { if (window.__spy) return; window.__spy = 1; window.__lost = window.__back = 0; const c = document.querySelector('.maplibregl-canvas'); c?.addEventListener('webglcontextlost', () => window.__lost++); c?.addEventListener('webglcontextrestored', () => window.__back++); });

sh('settings put system accelerometer_rotation 0'); sh('settings put system user_rotation 0'); sh('settings put global window_animation_scale 0'); sh('settings put global transition_animation_scale 0'); sh('settings put global animator_duration_scale 0');
let r = adb('install', '-r', '-g', apk); if (!/Success/.test(r)) { console.log(r); process.exit(1); }
for (const p of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) sh(`pm grant ${PKG} android.permission.${p}`);
// El receptor no para de dar posiciones
let at = [-5.5671, 42.5987], sigue = true; (async () => { while (sigue) { geo(at[0], at[1], 14); await wait(1000); } })();
launch(); page = await attach(); await page.waitForSelector('.find-box', { timeout: 60000 }); await wait(6000); await spy();

await paso('recién abierta', () => settle('abierta'));
await paso('cambia el tamaño de la pantalla (de plegada a desplegada, o al arrastrar el borde de una ventana)', async () => { const o = /(\d+)x(\d+)\s*$/.exec(sh('wm size').trim()), w = +o[1], h = +o[2]; sh(`wm size ${Math.round(w * 0.78)}x${Math.round(h * 0.7)}`); const a = await settle('mas-pequena'); sh('wm size reset'); const b = await settle('como-antes'); return { ...b, bien: a.bien && b.bien, bad: [...a.bad, ...b.bad], info: `más pequeña: ${a.ms} ms; como antes: ${b.ms} ms`, a }; });
await paso('se gira, y se vuelve a girar', async () => { sh('settings put system user_rotation 1'); const a = await settle('tumbada'); sh('settings put system user_rotation 0'); const b = await settle('de-pie'); return { ...b, bien: a.bien && b.bien, bad: [...a.bad, ...b.bad], info: `tumbada: ${a.ms} ms; de pie: ${b.ms} ms`, a }; });
/** Se vuelve desde el escritorio: cuánto tarda en contestar y si es la misma página de antes. */
const vuelve = async (k, before) => { const t = Date.now(); launch(); const alive = await until(() => Promise.race([look().catch(() => null), wait(1500).then(() => null)]), 20000, 'que conteste la página').catch(() => null); let again = false; if (!alive) { page = await attach(); await page.waitForSelector('.find-box, .sign', { timeout: 60000 }); again = true; } const s = await settle(k, 12000); return { ...s, ms: Date.now() - t - 500, recargada: again || s.m?.t < before.t, info: `${again || s.m?.t < before.t ? 'página RECARGADA' : 'la misma página'}; gráfica perdida ${s.m?.lost ?? '?'} veces` }; };
await paso('minimizar sin ruta diez segundos, y volver', async () => { const b = await look(); sh('input keyevent 3'); await wait(10000); return vuelve('vuelve', b); });
await paso('minimizar sin ruta, con Android pidiendo memoria, y volver', async () => { const b = await look(); sh('input keyevent 3'); await wait(3000); sh(`am send-trim-memory ${PKG} COMPLETE`); await wait(9000); return vuelve('vuelve-memoria', b); });
await paso('se empieza una ruta', async () => { link('geo:42.6300,-5.5700?q=42.6300,-5.5700(Destino de prueba)'); await page.waitForSelector('text=Cómo llegar', { timeout: 30000 }); await page.click('text=Cómo llegar'); await page.waitForSelector('.route-card', { timeout: 60000 }); await page.click('text=Iniciar'); await page.waitForSelector('.sign', { timeout: 30000 }); await wait(5000); return settle('en-ruta'); });
await paso('minimizar en ruta: la ventana flotante se ajusta sola', async () => {
  const b = await look(), f0 = frame(); sh('input keyevent 3'); await until(() => { const f = frame(); return f && f.w < f0.w * 0.8; }, 8000, 'que salga la ventana flotante').catch(() => {}); const s = await settle('flotante', 9000); s.info = `${s.m?.pip ? 'ventana flotante' : 'SIN ventana flotante'} de ${s.f?.w}×${s.f?.h} píxeles; sigue en ruta: ${s.m?.sign || !!s.m?.eta || b.sign}`;
  if (!s.m?.pip) { s.bien = false; s.bad.push('no hay ventana flotante'); } return s;
});
await paso('y tocándola', async () => { const f = frame(); if (!f) throw new Error('sin ventana'); sh(`input tap ${Math.round(f.x + f.w / 2)} ${Math.round(f.y + f.h / 2)}`); await wait(1200); const s = await settle('flotante-tocada'); s.info = `${s.f?.w}×${s.f?.h} píxeles`; return s; });
await paso('volver a la aplicación desde la ventana flotante', async () => { const b = await look(); const s = await vuelve('vuelve-de-flotante', b); if (!s.m?.sign) { s.bien = false; s.bad.push('ha perdido la ruta'); } return s; });
await paso('en ruta, pantalla apagada quince segundos y encendida', async () => { const b = await look(); sh('input keyevent 223'); await wait(15000); sh('input keyevent 224'); sh('wm dismiss-keyguard'); const s = await vuelve('encendida', b); if (!s.m?.sign) { s.bien = false; s.bad.push('ha perdido la ruta'); } return s; });
await paso('pantalla partida o ventana libre', async () => {
  if (sdk < 33) return { info: 'no se prueba en esta versión' };
  sh('settings put global enable_freeform_support 1'); sh('settings put global force_resizable_activities 1'); await page.locator('.bar-x').click().catch(() => {}); await wait(1500);
  const id = /taskId=(\d+)/.exec(sh(`dumpsys activity activities | grep -m1 -A3 ${ACT}`))?.[1] ?? /#(\d+)/.exec(sh(`dumpsys activity recents | grep -m1 ${PKG}`))?.[1]; sh('input keyevent 3'); await wait(800); sh(`am start -W --windowingMode 5 -n ${ACT}`); await wait(1500); const f0 = frame(); const r = sh(`am task resize ${id} 60 200 760 1300`); await wait(300); const s = await settle('ventana-libre'); sh(`am task resize ${id} 60 200 1100 900`); const s2 = await settle('ventana-libre-2'); s.info = `antes ${f0?.w}×${f0?.h}, ahora ${s.f?.w}×${s.f?.h} en ${s.ms} ms y ${s2.f?.w}×${s2.f?.h} en ${s2.ms} ms ${r.trim().slice(0, 80)}`; s.bien = s.bien && s2.bien; s.bad.push(...s2.bad); sh(`am start -W --windowingMode 1 -n ${ACT}`); return s;
});
sigue = false; save(); fs.writeFileSync(`${out}/${name}-registro.txt`, adb('logcat', '-d', '-v', 'time').split('\n').filter((l) => /atajo|chromium|AndroidRuntime|cr_/i.test(l)).slice(-300).join('\n')); console.log(`${name}: ${rows.filter((x) => x.bien !== false).length} de ${rows.length}`); process.exit(0);
