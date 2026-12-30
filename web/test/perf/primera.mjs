// La primera búsqueda después de abrir: lo que espera quien acaba de instalar la aplicación y busca enseguida.
//   node test/perf/primera.mjs --packs <carpeta con lugares-es-….atl> [--rounds 5] [--espera 1000,6000] [--tecla 120] RC4=<dir> RC5=dist
// Se escribe como una persona rápida, una letra cada `tecla` milisegundos: el buscador se prepara mientras tanto. Con 0, el peor caso posible.
// Cada medida, con un perfil nuevo (nada guardado). Las versiones, por turnos. Los paquetes salen de disco con 60 ms por petición; lo demás lo imita
// world.mjs. El buscador corre en su propio hilo, que Chrome no deja frenar: las cifras son de este ordenador.
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg('packs', '/tmp/packs7'), rounds = +arg('rounds', 5), waits = arg('espera', '1000,6000').split(',').map(Number), out = arg('out', ''), tecla = +arg('tecla', 120);
const builds = process.argv.slice(2).filter((a) => /^[\w.+-]+=/.test(a)).map((a) => { const i = a.indexOf('='); return [a.slice(0, i), path.resolve(a.slice(i + 1))]; });
const files = fs.readdirSync(dir).filter((f) => /^lugares-(es|zz)-.*\.atl$/.test(f)), fds = new Map(files.map((f) => [f, fs.openSync(`${dir}/${f}`, 'r')]));
const pointer = { v: 1, actualizado: new Date().toISOString(), paises: Object.fromEntries(files.map((f) => [f.split('-')[1].toUpperCase(), { f, v: f.replace(/^lugares-..-|-[0-9a-f]+\.atl$/g, ''), size: fs.statSync(`${dir}/${f}`).size, sha256: '0'.repeat(64), n: 1 }])) };
const pause = (ms) => new Promise((r) => setTimeout(r, ms)), med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
async function once(s, b, wait, q) {
  const c = await b.newContext({ viewport: { width: 393, height: 830 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' }); let asked = 0;
  await world(c);
  await c.route('https://github.com/TsCesar/Atajo/releases/download/lugares/**', async (r) => {
    const n = new URL(r.request().url()).pathname.split('/').pop(), m = /bytes=(\d+)-(\d+)/.exec(r.request().headers().range ?? ''); asked++;
    await pause(60);
    if (n === 'lugares.json') return r.fulfill({ json: pointer });
    if (!fds.has(n) || !m) return r.fulfill({ status: 404, body: '' });
    const buf = Buffer.alloc(+m[2] - +m[1] + 1), k = fs.readSync(fds.get(n), buf, 0, buf.length, +m[1]);
    return r.fulfill({ status: 206, body: buf.subarray(0, k) });
  });
  const p = await c.newPage(); await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: 'light' } } });
  await p.goto(s.url); await p.waitForSelector('.find-box'); await pause(wait);
  await p.click('.find-box'); await p.waitForSelector('input[type=search], .page input'); await p.locator('input[type=search], .page input').first().pressSequentially(q, { delay: tecla });
  const t0 = Date.now(); await p.keyboard.press('Enter');
  // Un resultado de verdad: ni el rótulo de la lista, que sale antes, ni lo de la portada, que aún se está yendo
  let ms = null; try { await p.waitForFunction((lista) => { const l = [...document.querySelectorAll('.row .row-title')].filter((x) => !x.closest('.leaving')); return lista ? l.some((x) => x.closest('.sheet')?.querySelector('.place h1')) : l.some((x) => x.closest('.search') && /rufo/i.test(x.textContent)); }, q === 'farmacias', { timeout: 25000, polling: 'raf' }); ms = Date.now() - t0; } catch { /* no ha salido nada */ }
  await c.close(); return { ms, asked };
}
const b = await browser(), res = [];
for (const [label, d] of builds) res.push({ label, s: await serve(d), v: {} });
for (let i = 0; i < rounds; i++) for (const r of i % 2 ? [...res].reverse() : res) for (const w of waits) for (const q of ['farmacias', 'casa rufo']) (r.v[`${q} · ${w} ms después`] ??= []).push(await once(r.s, b, w, q));
for (const r of res) { r.s.close(); delete r.s; for (const [k, l] of Object.entries(r.v)) { const ok = l.filter((x) => x.ms !== null); console.log(r.label.padEnd(5), k.padEnd(34), 'mediana', med(ok.map((x) => x.ms)), 'ms · de', Math.min(...ok.map((x) => x.ms)), 'a', Math.max(...ok.map((x) => x.ms)), '·', med(l.map((x) => x.asked)), 'peticiones', ok.length < l.length ? `· ${l.length - ok.length} sin nada` : ''); } }
if (out) fs.writeFileSync(out, JSON.stringify(res, null, 1));
await b.close(); process.exit(0);
