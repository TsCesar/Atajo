// Empaqueta la app web en dist/. `--dev` la sirve además en http://localhost:8080
import { build, context } from 'esbuild';
import fs from 'node:fs';
import { propio, SABE, suyo } from './tools/idioma-propio.mjs';
const dev = process.argv.includes('--dev');
const target = ['chrome94'];
const VERSION = JSON.parse(fs.readFileSync('package.json', 'utf8')).version.replace(/-rc\./, '-RC');

/** Los idiomas que hay: un fichero de web/i18n por cada uno. */
const idiomas = fs.readdirSync('i18n').filter((f) => /^[a-z]{2,3}(-\w+)*\.json$/.test(f)).map((f) => f.slice(0, -5)).sort((a, b) => (a === 'es' ? -1 : b === 'es' ? 1 : a < b ? -1 : 1));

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
      const r = await build({ entryPoints: [a.path], bundle: true, write: false, minify: true, format: 'iife', target, legalComments: 'none', define: { __NODE__: 'false', 'import.meta.url': '""' } });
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
  define: { __DEV__: String(dev), __VERSION__: JSON.stringify(VERSION), __DATOS__: JSON.stringify(process.env.ATAJO_DATOS ?? ''), __IDIOMAS__: JSON.stringify(Object.fromEntries(idiomas.map((l) => [l, suyo(l)]))), __GL1__: 'false', __NODE__: 'false', 'import.meta.url': '""' },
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

/**
 * Un fichero por idioma, ya completo: lo que no esté traducido va en su respaldo (la variante general, el inglés salvo en las lenguas de España, y el español
 * de origen), y así
 * la aplicación solo lee uno. arranque.js se queda con la lista de los que hay.
 */
const RTL = /^(ar|he|fa|ur|ps|ckb|sd|ug|yi|dv)\b|-XB$/;
const textos = (l) => (/-X[AB]$/.test(l) ? Object.fromEntries(Object.entries(textos('es')).map(([k, v]) => [k, k.startsWith('cat.') ? v.split('|').map(pseudo).join('|') : pseudo(v)])) : JSON.parse(fs.readFileSync(`i18n/${l}.json`, 'utf8')));
// Idioma inventado para las pruebas (test/harness/idioma.mjs): los mensajes entre marcas y un tercio más largos. No va en la aplicación
const pseudo = (m) => `⟦${m}${'·'.repeat(Math.ceil(m.replace(/\{[^{}]*\}/g, '').length / 3))}⟧`;
// («ar-XB»: lo mismo, de derecha a izquierda)
if (process.env.ATAJO_PSEUDO) idiomas.push('en-XA', 'ar-XB');
fs.mkdirSync('dist/i18n', { recursive: true });
for (const l of idiomas) {
  const base = l.split('-')[0], cerca = /^(es|ca|gl|eu|ast|an)$/.test(base), m = Object.assign({}, textos('es'), ...[!cerca && idiomas.includes('en') ? 'en' : '', base !== l && idiomas.includes(base) ? base : '', l].filter(Boolean).map(textos));
  const pack = JSON.stringify({ lang: l, dir: RTL.test(l) ? 'rtl' : 'ltr', m, ...(SABE.test(l) ? {} : { x: propio(l) }) });
  // Como texto que se analiza: el navegador lo lee bastante antes que un objeto escrito en el código
  fs.writeFileSync(`dist/i18n/${l}.js`, `self.__textos=JSON.parse(${JSON.stringify(pack).replace(/\u2028|\u2029/g, ' ')});`);
}
fs.writeFileSync('dist/arranque.js', fs.readFileSync('public/arranque.js', 'utf8').replace("/*idiomas*/'es'", idiomas.map((l) => `'${l}'`).join(', ')));
if (dev) {
  const c = await context(opts);
  await c.watch();
  await (await context(finder)).watch();
  const s = await c.serve({ servedir: 'dist', port: 8080 });
  console.log(`http://localhost:${s.port}`);
} else {
  const [r] = await Promise.all([build(opts), build(old), build(finder)]);
  fs.rmSync('dist/app-gl1.css', { force: true });
  // Los idiomas que se leen de derecha a izquierda llevan la misma hoja de estilos dada la vuelta. No se tocan las marcas del mapa ni lo que se coloca
  // desde el código, que van por coordenadas de la pantalla
  if (idiomas.some((l) => RTL.test(l))) {
    const { default: rtlcss } = await import('rtlcss'), { default: postcss } = await import('postcss');
    const quieto = postcss([(root) => root.walkRules((x) => { if (/maplibregl|\.(shot|burst|scout|prep-|disc-|dl-ghost|lanes)/.test(x.selector)) x.before(postcss.comment({ text: 'rtl:ignore' })); })]).process(fs.readFileSync('dist/app.css', 'utf8'), { from: undefined }).css;
    fs.writeFileSync('dist/app.rtl.css', rtlcss.process(quieto));
  }
  const big = Object.entries(Object.values(r.metafile.outputs).sort((a, b) => b.bytes - a.bytes)[0].inputs).sort((a, b) => b[1].bytesInOutput - a[1].bytesInOutput).slice(0, 6);
  for (const [k, v] of big) console.log(`  ${(v.bytesInOutput / 1024).toFixed(0).padStart(5)} KB  ${k}`);
}
