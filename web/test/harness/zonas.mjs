// Zonas de verdad (los .atz publicados) instaladas en el navegador de prueba, servidas como lo hace Regions.java: por trozos y con los .gz ya
// descomprimidos. Con esto se mide el mapa, las rutas y la búsqueda sin conexión con datos reales y sin salir a internet.
//   ZONAS=/tmp/rc5/zonas (los .atz) FICHAS=/tmp/rc5/zonas-es.json (la ficha del país)
import fs from 'node:fs';
import http from 'node:http';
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
/**
 * Sirve los ficheros de las zonas como la parte nativa: los .gz, descomprimidos sobre la marcha, y los demás, enteros o a trozos. Por un servidor de
 * verdad: metidos en la respuesta de Playwright, 40 MB pasaban por la página en base64 y la paraban ellos.
 * `espera`: milisegundos que se añaden a cada petición, lo que cuesta pasar por la parte nativa.
 */
export async function servir(ctx, z, o = {}) {
  const server = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x'), m = /\/regiones\/([^/]+)\/([^/?]+)/.exec(u.pathname), id = m && decodeURIComponent(m[1]), n = m?.[2], H = { 'access-control-allow-origin': '*', 'cache-control': 'no-store', 'content-type': 'application/octet-stream' };
    const f = z.files.get(`${id}/${n}`), gz = !f && z.files.get(`${id}/${n}.gz`);
    if (!f && !gz) { r.writeHead(404, H); return r.end(); }
    o.peticiones?.push(`${id}/${n}`);
    const go = () => {
      if (gz) { r.writeHead(200, H); return fs.createReadStream(gz.at, { start: gz.off, end: gz.off + gz.size - 1 }).pipe(zlib.createGunzip({ chunkSize: 65536 })).pipe(r); }
      const g = /^(\d+)-(\d+)$/.exec(u.searchParams.get('trozo') ?? '') ?? /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? ''), a = g ? +g[1] : 0, b = Math.min(f.size - 1, g?.[2] ? +g[2] : f.size - 1);
      r.writeHead(g && q.headers.range ? 206 : 200, { ...H, 'content-length': b - a + 1, ...(q.headers.range ? { 'content-range': `bytes ${a}-${b}/${f.size}` } : {}) }); fs.createReadStream(f.at, { start: f.off + a, end: f.off + b }).pipe(r);
    };
    if (o.espera) setTimeout(go, o.espera); else go();
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); server.unref();
  const base = `http://127.0.0.1:${server.address().port}`;
  await ctx.route('**/regiones/**', (r) => { const u = new URL(r.request().url()); return r.continue({ url: base + u.pathname + u.search }); });
}
