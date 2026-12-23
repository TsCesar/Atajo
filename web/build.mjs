// Empaqueta la app web en dist/. `--dev` la sirve además en http://localhost:8080
import { build, context } from 'esbuild';
import fs from 'node:fs';
const dev = process.argv.includes('--dev');
const target = ['chrome94'];
const VERSION = JSON.parse(fs.readFileSync('package.json', 'utf8')).version.replace(/-rc\./, '-RC');

/** `import code from 'inline:./x.ts'` -> el módulo empaquetado como texto, para crear workers desde un Blob. */
const inline = {
  name: 'inline',
  setup(b) {
    b.onResolve({ filter: /^inline:/ }, async (a) => {
      const r = await b.resolve(a.path.slice(7), { resolveDir: a.resolveDir, kind: 'import-statement' });
      return { path: r.path, namespace: 'inline' };
    });
    b.onLoad({ filter: /.*/, namespace: 'inline' }, async (a) => {
      const r = await build({ entryPoints: [a.path], bundle: true, write: false, minify: true, format: 'iife', target, legalComments: 'none' });
      return { contents: r.outputFiles[0].text, loader: 'text', watchFiles: [a.path] };
    });
  },
};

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
  define: { __DEV__: String(dev), __VERSION__: JSON.stringify(VERSION) },
  plugins: [inline],
  metafile: true,
  logLevel: 'info',
};

fs.rmSync('dist', { recursive: true, force: true });
fs.cpSync('public', 'dist', { recursive: true });
fs.copyFileSync('index.html', 'dist/index.html');
if (dev) {
  const c = await context(opts);
  await c.watch();
  const s = await c.serve({ servedir: 'dist', port: 8080 });
  console.log(`http://localhost:${s.port}`);
} else {
  const r = await build(opts);
  const big = Object.entries(Object.values(r.metafile.outputs).sort((a, b) => b.bytes - a.bytes)[0].inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput).slice(0, 6);
  for (const [k, v] of big) console.log(`  ${(v.bytesInOutput / 1024).toFixed(0).padStart(5)} KB  ${k}`);
}
