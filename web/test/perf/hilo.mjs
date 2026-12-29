// Cuánto trabaja el hilo principal en cada imagen del mapa, sin contar lo que tarda en dibujar la gráfica (las llamadas de dibujo no hacen nada).
//   node test/perf/hilo.mjs --src <carpeta web> --label RC5 [--profile auto] [--set "código"] [--top 25]
// En una tablet sencilla la gráfica puede con el mapa y lo que falta es procesador: esto mide justo esa parte. Los milisegundos son de este
// ordenador; un procesador modesto (Cortex-A53) tarda entre 6 y 10 veces más.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
import { servir, zonas } from '../harness/zonas.mjs';
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const W = path.resolve(arg('src', '.')), label = arg('label', path.basename(path.dirname(W))), top = +arg('top', 0), set = arg('set', ''), W0 = +arg('w', 800), H0 = +arg('h', 1280), DPR = +arg('dpr', 1.5), places = +arg('places', 0), gl1 = process.argv.includes('--gl1');
const out = `/tmp/hilo/${label.replace(/\W+/g, '-')}`;
if (!process.argv.includes('--ya')) {
  fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(W + '/public', out, { recursive: true }); fs.copyFileSync(W + '/index.html', out + '/index.html');
  const inline = { name: 'inline', setup(b) {
    b.onResolve({ filter: /^inline:/ }, async (a) => gl1 && a.path.includes('maplibre-gl-worker') ? { path: 'vacio', namespace: 'vacio' } : ({ path: (await b.resolve(a.path.slice(7), { resolveDir: a.resolveDir, kind: 'import-statement' })).path, namespace: 'inline' }));
    b.onLoad({ filter: /.*/, namespace: 'inline' }, async (a) => ({ contents: (await build({ entryPoints: [a.path], bundle: true, write: false, minify: true, format: 'iife', target: ['chrome94'], legalComments: 'none' })).outputFiles[0].text, loader: 'text' }));
    b.onLoad({ filter: /.*/, namespace: 'vacio' }, () => ({ contents: '', loader: 'text' }));
  } };
  const o = { bundle: true, outdir: out, format: 'iife', target: ['chrome94'], minify: false, keepNames: false, jsx: 'automatic', jsxImportSource: 'preact', legalComments: 'none', loader: { '.woff2': 'copy' }, external: ['/fonts/*'], define: { __DEV__: 'false', __VERSION__: '"medida"', __DATOS__: '""', __GL1__: String(gl1) }, plugins: [inline], logLevel: 'error', absWorkingDir: W };
  await build({ ...o, entryPoints: { app: W + '/src/main.tsx' }, alias: { ...(gl1 ? { 'maplibre-gl': 'maplibre-gl5' } : {}) } });
  if (fs.existsSync(W + '/src/search/search.worker.ts')) await build({ ...o, plugins: [], entryPoints: { buscador: W + '/src/search/search.worker.ts' } });
}
const s = await serve(out), b = await browser();
const c = await b.newContext({ viewport: { width: W0, height: H0 }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
await world(c);
// Con --zonas, el mapa sale de paquetes publicados de verdad, con todos sus rótulos y calles
const zs = arg('zonas', '') ? zonas(arg('zonas', '').split(',')) : null, at = arg('en', '-3.7038,40.4168').split(',').map(Number), zoom = +arg('zoom', 15.2);
if (zs) await servir(c, zs);
const p = await c.newPage(), cdp = await c.newCDPSession(p);
p.on('pageerror', (e) => console.log('error', e.message));
await p.addInitScript(() => { window.__draws = 0; for (const C of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const f = C?.prototype[k]; if (f) C.prototype[k] = function (...a) { window.__draws++; if (!window.__nada) return f.apply(this, a); }; } });
const profile = arg('profile', 'auto');
await fakeAndroid(p, { at, ...(zs ? { regions: { installed: zs.list } } : {}), store: { ajustes: { theme: 'light', ...(profile !== 'auto' ? { graphics: profile } : {}) }, camara: { center: at, zoom } } });
await p.goto(s.url); await p.waitForSelector('.find-box', { timeout: 60000 });
await p.waitForFunction(() => window.__mapa?.map.areTilesLoaded(), null, { timeout: 60000 }); await p.waitForTimeout(3000);
if (places) await p.evaluate((n) => { const v = window.__mapa, l = []; for (let i = 0; i < n; i++) l.push({ p: { id: 'x' + i, name: 'Bar ' + i, icon: 'cafe', at: [-3.7038 + Math.sin(i * 7.1) * 0.02, 40.4168 + Math.cos(i * 3.3) * 0.015] } }); v.showPlaces(l); }, places);
if (set) { await p.evaluate(set); } await p.waitForTimeout(1500);
await p.evaluate(() => { window.__nada = true; });
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
/** Mueve la cámara un poco en cada imagen, lo que hace un dedo; devuelve imágenes y tiempo por imagen. */
async function run(kind) {
  await p.waitForTimeout(600);
  await cdp.send('Profiler.start');
  const r = await p.evaluate((kind) => new Promise((ok) => {
    const m = window.__mapa.map, N = 160, c = m.getCenter(), z = m.getZoom(), d0 = window.__draws, t = []; let i = 0, last = performance.now();
    const step = () => {
      const n = performance.now(); t.push(n - last); last = n;
      if (i++ >= N) return ok({ n: N, draws: (window.__draws - d0) / N, t });
      const k = Math.sin((i / N) * Math.PI * 2);
      if (kind === 'arrastre') m.jumpTo({ center: [c.lng + k * 0.012, c.lat + k * 0.006] });
      else m.jumpTo({ zoom: z + k * 1.3 });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), kind);
  const { profile } = await cdp.send('Profiler.stop');
  const byId = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map(); let busy = 0;
  profile.samples.forEach((id, i) => { const f = byId.get(id).callFrame, dt = profile.timeDeltas[i]; if (f.functionName === '(idle)' || f.functionName === '(program)') return; busy += dt; const k = `${f.functionName || '(anónima)'} ${f.url.split('/').pop()}:${f.lineNumber}`; self.set(k, (self.get(k) ?? 0) + dt); });
  const ms = busy / 1000 / r.n, s = [...r.t].sort((a, b) => a - b);
  console.log(`${label.padEnd(26)} ${kind.padEnd(9)} ${ms.toFixed(2).padStart(6)} ms de hilo por imagen · ${r.draws.toFixed(0).padStart(4)} dibujos · imagen media ${s[s.length >> 1].toFixed(1)} ms, p95 ${s[Math.floor(s.length * 0.95)].toFixed(1)} ms`);
  if (process.argv.includes('--arbol')) {
    // Tiempo con todo lo que cuelga de cada función, hasta donde pesa más de un 2 %
    const inc = new Map(); profile.samples.forEach((id, i) => { const f = byId.get(id).callFrame; if (f.functionName !== '(idle)' && f.functionName !== '(program)') inc.set(id, (inc.get(id) ?? 0) + profile.timeDeltas[i]); });
    const sum = (id) => { const x = byId.get(id); let t = inc.get(id) ?? 0; for (const c of x.children ?? []) t += sum(c); x.inc = t; return t; }; const root = profile.nodes[0]; sum(root.id);
    const show = (id, d) => { const x = byId.get(id); if (x.inc / busy < 0.02 || d > 14) return; const f = x.callFrame; console.log(`      ${(x.inc / 1000 / r.n).toFixed(2).padStart(6)} ms ${'  '.repeat(d)}${f.functionName || '(anónima)'} ${f.url.split('/').pop()}:${f.lineNumber}`); for (const c of [...(x.children ?? [])].sort((a, b) => byId.get(b).inc - byId.get(a).inc)) show(c, d + 1); };
    show(root.id, 0);
  }
  if (top) for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, top)) console.log(`      ${(v / 1000 / r.n).toFixed(3).padStart(7)} ms ${(v / busy * 100).toFixed(1).padStart(5)}%  ${k}`);
  return ms;
}
await run('arrastre'); await run('zoom');
await b.close(); s.close();
