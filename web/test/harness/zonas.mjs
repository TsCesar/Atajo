// Zonas de verdad (los .atz publicados) instaladas en el navegador de prueba, servidas como lo hace Regions.java: por trozos y con los .gz ya
// descomprimidos. Con esto se mide el mapa, las rutas y la búsqueda sin conexión con datos reales y sin salir a internet.
//   ZONAS=/tmp/rc5/zonas (los .atz) FICHAS=/tmp/rc5/zonas-es.json (la ficha del país)
import fs from 'node:fs';
import zlib from 'node:zlib';
export const DIR = process.env.ZONAS ?? '/tmp/rc5/zonas', FICHA = process.env.FICHAS ?? '/tmp/rc5/zonas-es.json';
export function zonas(ids) {
  const d = JSON.parse(fs.readFileSync(FICHA, 'utf8')), all = [...d.zonas, d.red], files = new Map();
  const list = ids.map((id) => {
    const z = all.find((x) => x.id === id), red = z === d.red, at = `${DIR}/${z.f}`;
    for (const [n, [off, size]] of Object.entries(z.files)) files.set(`${id}/${n}`, { at, off, size });
    return { format: 1, id, name: z.n, kind: red ? 'red' : 'zona', version: z.v, bbox: z.b, modes: ['car', 'moto', 'bike', 'foot', 'truck'], counts: z.c, files: Object.fromEntries(Object.entries(z.files).map(([n, [, size, sha256]]) => [n, { size, sha256 }])), attribution: '© colaboradores de OpenStreetMap (ODbL)', cc: d.cc, ...(z.r ? { region: z.r } : {}), ...(z.p ? { outline: z.p } : {}), disk: Object.values(z.files).reduce((s, f) => s + f[1], 0) };
  });
  return { list, files };
}
const cache = new Map();
/** `espera`: milisegundos que se añaden a cada petición, lo que cuesta pasar por la parte nativa. */
export async function servir(ctx, z, o = {}) {
  await ctx.route('**/regiones/**', async (r) => {
    const m = /\/regiones\/([^/]+)\/([^/?]+)/.exec(r.request().url()), id = m && decodeURIComponent(m[1]), n = m?.[2];
    let f = z.files.get(`${id}/${n}`), gz = false;
    if (!f) { f = z.files.get(`${id}/${n}.gz`); gz = true; }
    if (!f) return r.fulfill({ status: 404 });
    o.peticiones?.push(`${id}/${n}`);
    if (o.espera) await new Promise((ok) => setTimeout(ok, o.espera));
    const read = (from, len) => { const b = Buffer.alloc(len), h = fs.openSync(f.at, 'r'); fs.readSync(h, b, 0, len, f.off + from); fs.closeSync(h); return b; };
    const H = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
    if (gz) { const k = `${id}/${n}`; if (!cache.has(k)) cache.set(k, zlib.gunzipSync(read(0, f.size))); return r.fulfill({ body: cache.get(k), headers: H, contentType: 'application/octet-stream' }); }
    const g = /trozo=(\d+)-(\d+)/.exec(r.request().url()) ?? /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? '');
    if (!g) return r.fulfill({ body: read(0, f.size), headers: H });
    const a = +g[1], b = Math.min(f.size - 1, g[2] ? +g[2] : f.size - 1);
    return r.fulfill({ status: 206, body: read(a, b - a + 1), headers: { ...H, 'content-range': `bytes ${a}-${b}/${f.size}` } });
  });
}
