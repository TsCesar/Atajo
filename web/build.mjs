// Empaqueta la app web en dist/. `--dev` la sirve además en http://localhost:8080
import { build, context } from 'esbuild';
import fs from 'node:fs';
const dev = process.argv.includes('--dev');
const target = ['chrome94'];
const VERSION = JSON.parse(fs.readFileSync('package.json', 'utf8')).version.replace(/-rc\./, '-RC');

/** `import code from 'inline:./x.ts'` -> el módulo empaquetado como texto, para crear workers desde un Blob. */
const inline = (gl1 = false) => ({
  name: 'inline',
  setup(b) {
    b.onResolve({ filter: /^inline:/ }, async (a) => {
      // El motor de mapa para equipos sin WebGL 2 lleva su worker dentro
      if (gl1 && a.path.includes('maplibre-gl-worker')) return { path: 'vacio', namespace: 'vacio' };
      const r = await b.resolve(a.path.slice(7), { resolveDir: a.resolveDir, kind: 'import-statement' });
      return { path: r.path, namespace: 'inline' };
    });
    b.onLoad({ filter: /.*/, namespace: 'inline' }, async (a) => {
      const r = await build({ entryPoints: [a.path], bundle: true, write: false, minify: true, format: 'iife', target, legalComments: 'none' });
      return { contents: r.outputFiles[0].text, loader: 'text', watchFiles: [a.path] };
    });
    b.onLoad({ filter: /.*/, namespace: 'vacio' }, () => ({ contents: '', loader: 'text' }));
  },
});

const opts = {
  entryPoints: { app: 'src/main.tsx' },
  bundle: true,
  outdir: 'dist',
  format: 'iife',
  target,
  minify: !dev,
  sourcemap: dev ? 'inline' : false,
  legalComments: 'none',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  loader: { '.woff2': 'copy' },
  external: ['/fonts/*'],
  define: { __DEV__: String(dev), __VERSION__: JSON.stringify(VERSION), __DATOS__: JSON.stringify(process.env.ATAJO_DATOS ?? ''), __GL1__: 'false' },
  plugins: [inline()],
  metafile: true,
  logLevel: 'info',
};

/**
 * La misma app con MapLibre 5, el último que dibuja con WebGL 1: para tablets y radios de coche con gráficos antiguos. La
 * elige arranque.js cuando app.js ha comprobado que el equipo no puede con el otro.
 */
const old = { ...opts, entryPoints: { 'app-gl1': 'src/main.tsx' }, alias: { 'maplibre-gl': 'maplibre-gl5' }, define: { ...opts.define, __GL1__: 'true' }, plugins: [inline(true)], metafile: false, logLevel: 'warning' };

/** Lo que corre en su propio hilo, en ficheros aparte que se leen la primera vez que hacen falta: el buscador (api/search.ts) y las cuentas sin conexión (offline/aparte.ts). */
const finder = { entryPoints: { buscador: 'src/search/search.worker.ts', 'sin-red': 'src/offline/offline.worker.ts' }, bundle: true, outdir: 'dist', format: 'iife', target, minify: !dev, legalComments: 'none', define: opts.define, logLevel: 'info' };

fs.rmSync('dist', { recursive: true, force: true });
fs.cpSync('public', 'dist', { recursive: true });
fs.copyFileSync('index.html', 'dist/index.html');
if (dev) {
  const c = await context(opts);
  await c.watch();
  await (await context(finder)).watch();
  const s = await c.serve({ servedir: 'dist', port: 8080 });
  console.log(`http://localhost:${s.port}`);
} else {
  const [r] = await Promise.all([build(opts), build(old), build(finder)]);
  fs.rmSync('dist/app-gl1.css', { force: true });
  const big = Object.entries(Object.values(r.metafile.outputs).sort((a, b) => b.bytes - a.bytes)[0].inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput).slice(0, 6);
  for (const [k, v] of big) console.log(`  ${(v.bytesInOutput / 1024).toFixed(0).padStart(5)} KB  ${k}`);
}
