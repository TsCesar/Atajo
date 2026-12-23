// Prueba la app compilada con los datos REALES publicados (paquetes de lugares, mapas y restricciones de camión),
// bajados antes a una carpeta: REAL=/tmp/real node test/harness/real.mjs <CC> <lon,lat> <salida> [pantallas]
// Las rutas las calcula el motor sin conexión de la app con el grafo real; lo que no está en la carpeta da 404.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { PMTiles } from 'pmtiles';
import { browser, serve } from './serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
const DIR = process.env.REAL ?? '/tmp/real';
const cors = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' };

/** Trozo de un fichero, como el servidor de GitHub. */
export function ranged(r, f) {
  if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'Not Found', headers: cors });
  const m = /bytes=(\d+)-(\d+)?/.exec(r.request().headers().range ?? ''), size = fs.statSync(f).size;
  if (!m) return r.fulfill({ status: 200, body: fs.readFileSync(f), headers: cors });
  const a = +m[1], b = Math.min(size - 1, m[2] ? +m[2] : size - 1), buf = Buffer.alloc(b - a + 1), fd = fs.openSync(f, 'r');
  fs.readSync(fd, buf, 0, buf.length, a); fs.closeSync(fd);
  return r.fulfill({ status: 206, body: buf, headers: { ...cors, 'content-range': `bytes ${a}-${b}/${size}` } });
}
class Part { constructor(f, off, len) { this.fd = fs.openSync(f, 'r'); this.off = off; this.len = len; this.k = f + off; } getKey() { return this.k; } async getBytes(o, l) { const b = Buffer.alloc(l); fs.readSync(this.fd, b, 0, l, this.off + o); return { data: b.buffer.slice(b.byteOffset, b.byteOffset + l) }; } }
/** Zonas de mapas bajadas a la carpeta. */
export function zones() {
  return fs.readdirSync(DIR).filter((f) => /^zonas-.*\.json$/.test(f)).flatMap((f) => JSON.parse(fs.readFileSync(`${DIR}/${f}`)).zonas).filter((z) => fs.existsSync(`${DIR}/${z.f}`))
    .map((z) => ({ ...z, map: z.files['map.pmtiles'] && new PMTiles(new Part(`${DIR}/${z.f}`, z.files['map.pmtiles'][0])), part: (k) => { const [o, l] = z.files[k], b = Buffer.alloc(l), fd = fs.openSync(`${DIR}/${z.f}`, 'r'); fs.readSync(fd, b, 0, l, o); fs.closeSync(fd); return zlib.gunzipSync(b); } }));
}
export async function realWorld(ctx) {
  await world(ctx);
  const zs = zones(), graphs = new Map();
  await ctx.route('https://github.com/TsCesar/Atajo/releases/download/**', (r) => ranged(r, `${DIR}/${new URL(r.request().url()).pathname.split('/').pop()}`));
  await ctx.route('https://tiles.openfreemap.org/planet/test/**', async (r) => {
    const m = /test\/(\d+)\/(\d+)\/(\d+)\.pbf/.exec(r.request().url());
    for (const z of zs) { const t = z.map && (await z.map.getZxy(+m[1], +m[2], +m[3]).catch(() => null)); if (t?.data) return r.fulfill({ body: Buffer.from(t.data), headers: cors }); }
    return r.fulfill({ status: 404, headers: cors });
  });
  const { parseGraph } = await import('../../src/offline/graph.ts'), { routeOffline, costsTo } = await import('../../src/offline/router.ts');
  const graph = (p) => { const z = zs.filter((z) => p[0] >= z.b[0] && p[0] <= z.b[2] && p[1] >= z.b[1] && p[1] <= z.b[3])[0]; if (!z) return null; if (!graphs.has(z.id)) { const b = z.part('routing.bin.gz'); graphs.set(z.id, parseGraph(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))); } return graphs.get(z.id); };
  const MODE = { auto: 'car', motorcycle: 'moto', bicycle: 'bike', pedestrian: 'foot', truck: 'truck' }, avoid = { tolls: false, motorways: false, ferries: false, unpaved: false };
  await ctx.route('https://valhalla1.openstreetmap.de/route**', (r) => {
    const q = JSON.parse(new URL(r.request().url()).searchParams.get('json')), l = q.locations.map((x) => [x.lon, x.lat]), g = graph(l[0]), o = q.costing_options?.truck;
    try {
      const truck = q.costing === 'truck' ? { truck: { t: { id: 't', name: 't', kind: 'articulado', height: o.height, width: o.width, length: o.length, weight: 1, mma: 3, axle: 1, axles: 2, trailer: false, adr: { on: false, code: '', water: false }, euro: 'euro6', consumption: 30 }, when: new Date() } } : {};
      return r.fulfill({ json: routeOffline(g, { stops: l, mode: MODE[q.costing], avoid, alternatives: !!q.alternates, exclude: (q.exclude_locations ?? []).map((x) => [x.lon, x.lat]), ...truck }), headers: cors });
    } catch (e) { return r.fulfill({ status: 400, json: { error: 'No path could be found', error_code: 442, m: e.message }, headers: cors }); }
  });
  await ctx.route('https://valhalla1.openstreetmap.de/sources_to_targets**', (r) => {
    const q = JSON.parse(new URL(r.request().url()).searchParams.get('json')), p = q.sources.map((x) => [x.lon, x.lat]), g = graph(p[0]), v = { foot: 4.8, bike: 15, car: 35, moto: 35 }[MODE[q.costing]] ?? 35;
    return r.fulfill({ json: { sources_to_targets: p.map((a, i) => costsTo(g, a, p, { mode: MODE[q.costing], avoid }).map((s, j) => (i === j ? { time: 0, distance: 0 } : Number.isFinite(s) ? { time: Math.round(s), distance: +((s / 3600) * v).toFixed(3) } : { time: null, distance: null }))) }, headers: cors });
  });
}
export async function openReal(b, url, at, o = {}) {
  const c = await b.newContext({ viewport: { width: o.w ?? 393, height: o.h ?? 830 }, deviceScaleFactor: o.dpr ?? 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: o.tz ?? 'Europe/Madrid', colorScheme: o.dark ? 'dark' : 'light' });
  await realWorld(c); if (o.extra) await o.extra(c);
  const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => { p.errs.push(e.message); console.log('   ERROR', e.stack.slice(0, 700)); });
  if (o.time) await p.clock.install({ time: o.time });
  await fakeAndroid(p, { at, store: { ajustes: { theme: o.dark ? 'dark' : 'light', ...o.settings }, ...o.store }, insets: { top: 30, right: 0, bottom: 18, left: 0 } });
  await p.goto(url); await p.waitForSelector('.find-box'); await p.waitForTimeout(1500);
  return p;
}
if (process.argv[1]?.endsWith('real.mjs')) {
  const [cc, ll, out = '/tmp/real-shots', only] = process.argv.slice(2), at = ll.split(',').map(Number), s = await serve(process.env.ATAJO_DIST ?? process.cwd() + '/dist'), b = await browser();
  fs.mkdirSync(out, { recursive: true });
  const p = await openReal(b, s.url, at), shot = async (n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${cc}-${n}.png` }); };
  const want = (n) => !only || new RegExp(only).test(n);
  if (want('casa')) await shot('casa');
  if (want('ver')) { await p.click('.hero-sights'); await p.waitForSelector('.xcard, .empty, .fail', { timeout: 20000 }); await p.waitForTimeout(1500); await shot('ver'); await p.evaluate(() => (document.querySelector('.page-body').scrollTop = 620)); await shot('ver2');
    const t = await p.innerText('.page-body'); console.log(t.slice(0, 1200)); }
  if (want('ficha')) { await p.evaluate(() => (document.querySelector('.page-body').scrollTop = 0)); await p.click('.xcard >> nth=0'); await p.waitForTimeout(2500); await shot('ficha'); console.log((await p.innerText('.page-body')).slice(0, 900)); }
  console.log('errores', p.errs); await b.close(); s.close();
}
