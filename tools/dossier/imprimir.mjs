// Pasa el dossier de HTML a PDF y comprueba que ninguna página se desborda: imprimir.mjs <dossier.html> <salida.pdf>
import path from 'node:path';
import { chromium } from '../../web/node_modules/playwright-core/index.mjs';
import { CHROME } from '../../web/test/paths.mjs';
const [f, o] = process.argv.slice(2), b = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] }), p = await b.newPage();
await p.goto('file://' + path.resolve(f)); await p.evaluate(() => document.fonts.ready);
const bad = await p.evaluate(() => [...document.querySelectorAll('.pg')].flatMap((s, i) => { const r = s.getBoundingClientRect(), foot = s.querySelector('.foot')?.getBoundingClientRect().top ?? r.bottom, low = Math.max(...[...s.children].filter((x) => !x.matches('.foot,.route')).map((x) => x.getBoundingClientRect().bottom)); return low > foot - 4 ? [`página ${i + 1}: se pasa ${Math.round(low - foot + 4)} px`] : []; }));
console.log(bad.length ? bad.join('\n') : 'todas las páginas caben');
await p.pdf({ path: o, preferCSSPageSize: true, printBackground: true }); await b.close();
