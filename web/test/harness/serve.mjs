// Utilidades de prueba: compila una página suelta, la sirve y simula los servicios externos.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { chromium } from 'playwright-core'; import { build } from 'esbuild';
const ROOT = path.resolve(import.meta.dirname, '../..');
import { CHROME, DATA } from '../paths.mjs';
export { DATA };
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.pbf': 'application/x-protobuf', '.svg': 'image/svg+xml', '.json': 'application/json' };
export function serve(dir, port = 0) {
  return new Promise((res) => {
    const s = http.createServer((q, r) => {
      const f = path.join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html');
      if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
      r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(r);
    }).listen(port, '127.0.0.1', () => res({ url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }));
  });
}
export const inlinePlugin = { name: 'inline', setup(b) {
  b.onResolve({ filter: /^inline:/ }, async (a) => ({ path: (await b.resolve(a.path.slice(7), { resolveDir: a.resolveDir, kind: 'import-statement' })).path, namespace: 'inline' }));
  b.onLoad({ filter: /.*/, namespace: 'inline' }, async (a) => ({ contents: (await build({ entryPoints: [a.path], bundle: true, write: false, minify: true, format: 'iife', target: ['chrome94'], legalComments: 'none' })).outputFiles[0].text, loader: 'text' }));
} };
export async function harness(entry, out) {
  fs.mkdirSync(out, { recursive: true }); fs.cpSync(ROOT + '/public', out, { recursive: true });
  await build({ entryPoints: [entry], bundle: true, outfile: out + '/app.js', format: 'iife', target: ['chrome94'], plugins: [inlinePlugin], jsx: 'automatic', jsxImportSource: 'preact', external: ['/fonts/*'], define: { __DEV__: 'true' } });
  fs.writeFileSync(out + '/index.html', `<!doctype html><meta charset=utf8><link rel=stylesheet href=/app.css><style>html,body,#map{margin:0;height:100%}</style><div id=map></div><script src=/app.js></script>`);
}
export async function browser() {
  return chromium.launch({ executablePath: CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--force-color-profile=srgb'] });
}
/** Teselas de prueba en lugar de OpenFreeMap. */
export async function mockTiles(ctx) {
  await ctx.route('https://tiles.openfreemap.org/**', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/planet') return r.fulfill({ json: { tiles: ['https://tiles.openfreemap.org/planet/test/{z}/{x}/{y}.pbf'] }, headers: { 'access-control-allow-origin': '*' } });
    const m = /planet\/test\/(.+)\.pbf$/.exec(u.pathname), f = m && `${DATA}/tiles/${m[1]}.pbf`;
    return f && fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
  });
}
