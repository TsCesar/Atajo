/** Las frases que quedan dentro del código: lo que se enseña tiene que salir de web/i18n. La usan la prueba y quien quiera ver la lista. */
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';
const ROOT = new URL('../../src/', import.meta.url).pathname;
/** Ficheros con datos y no con rótulos: vocabulario del buscador, nombres de sitios, reglas para leer textos ajenos. */
const DATA = /^(search\/(catalog|words|regions|abroad|discover|parse|text|sense|intent|names|gazetteer|categories|critical|frames|tongues)|offline\/(espana|geocoder)|api\/(kinds|territories|world)|atlas\/(kinds|worldwords|names)|i18n\/)/;
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) && !/\.gen\.ts$|\.d\.ts$/.test(e.name) ? [path.join(d, e.name)] : []));
/** Las cadenas de un código ya pasado a JavaScript (sin comentarios ni JSX): de las plantillas, cada trozo fijo. */
export function strings(js) {
  const out = []; let i = 0, last = '';
  const str = (q) => { let s = ''; for (i++; i < js.length && js[i] !== q; i++) { if (js[i] === '\\') { const c = js[++i]; if (c === 'u') { const m = /^\{([0-9a-f]+)\}|^([0-9a-f]{4})/i.exec(js.slice(i + 1)); s += String.fromCodePoint(parseInt(m[1] ?? m[2], 16)); i += m[0].length; } else if (c === 'x') { s += String.fromCharCode(parseInt(js.slice(i + 1, i + 3), 16)); i += 2; } else s += c === 'n' ? '\n' : c === 't' ? '\t' : c; } else s += js[i]; } i++; return s; };
  const code = (end) => {
    while (i < js.length) {
      const c = js[i];
      if (c === end) return;
      if (c === '"' || c === "'") { const before = js.slice(Math.max(0, i - 60), i), at = i, s = str(c); out.push({ s, before, after: js.slice(i, i + 4), at }); last = '"'; continue; }
      if (c === '`') { i++; let s = '', from = i; while (i < js.length && js[i] !== '`') { if (js[i] === '\\') { s += js[i + 1]; i += 2; continue; } if (js[i] === '$' && js[i + 1] === '{') { out.push({ s, before: '`', after: '${', at: from, t: true }); s = ''; i += 2; code('}'); i++; from = i; continue; } s += js[i++]; } out.push({ s, before: '`', after: '`', at: from, t: true }); i++; last = '`'; continue; }
      if (c === '{') { i++; code('}'); i++; last = '}'; continue; }
      if (c === '/' && js[i + 1] === '/') { while (i < js.length && js[i] !== '\n') i++; continue; }
      if (c === '/' && js[i + 1] === '*') { i = js.indexOf('*/', i) + 2; continue; }
      if (c === '/' && (/[(,=:[!&|?{};+\-*%~^<>]/.test(last) || /(?:return|typeof|case|in|of)\s*$/.test(js.slice(Math.max(0, i - 8), i)) || !last)) { let k = false; for (i++; i < js.length && (js[i] !== '/' || k); i++) { if (js[i] === '\\') i++; else if (js[i] === '[') k = true; else if (js[i] === ']') k = false; } i++; while (/[a-z]/.test(js[i] ?? '')) i++; last = '/'; continue; }
      if (!/\s/.test(c)) last = c;
      i++;
    }
  };
  code(''); return out;
}
const WORDS = /(^|[\s«(])(de|la|el|los|las|un|una|que|no|sin|con|en|por|para|al|del|se|y|es|más|desde|hasta)([\s».,:)]|$)/;
/** Lo que parece una frase o un rótulo en español. */
export const looks = ({ s, t }) => /[áéíóúñ¿¡«»]/i.test(s) || (/\p{L}{3}/u.test(s) && WORDS.test(s)) || (/^[A-Z][a-z]{2,}( [a-z]+)*[.:]?$/.test(s) && !/^(GET|POST)$/.test(s)) || (t && /(^[ ,·(]+|^)\p{Ll}{3,}[ ,.·):]*$/u.test(s) && /^\s|\s$/.test(s));
export function leftovers() {
  const out = [];
  for (const f of walk(ROOT)) {
    const rel = path.relative(ROOT, f); if (DATA.test(rel)) continue;
    const js = transformSync(fs.readFileSync(f, 'utf8'), { loader: f.endsWith('x') ? 'tsx' : 'ts', jsx: 'automatic', target: 'es2022', legalComments: 'none', charset: 'utf8' }).code;
    for (const x of strings(js)) {
      if (!looks(x) || /(?:\bmsg|\bseveral|\brich|\bmaybe)\(\s*$/.test(x.before) || /^import|from $|import\($|require\($/.test(x.before.split('\n').pop())) continue;
      out.push({ f: rel, s: x.s.replace(/\s+/g, ' ') });
    }
  }
  return out;
}
if (process.argv[1]?.endsWith('textos.mjs')) { const l = leftovers(); for (const x of l) console.log(`${x.f}: ${JSON.stringify(x.s).slice(0, 140)}`); console.log(l.length); }
