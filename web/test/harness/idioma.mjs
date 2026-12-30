/**
 * Las pruebas buscan los botones por su texto, en español. Con otro idioma puesto, `T('Cómo llegar')` da el texto que toca.
 *   IDIOMA=de node test/e2e/pantallas.mjs
 * «ar-XB» es lo mismo de derecha a izquierda. «en-XA» es un idioma inventado para probar (ATAJO_PSEUDO=1 npm run build): cada mensaje va entre ⟦ ⟧ y es un tercio más largo, así que todo lo que se
 * lea fuera de esas marcas es un texto escrito en el código, y lo que no quepa tampoco cabrá en alemán.
 */
import fs from 'node:fs';
const DIR = new URL('../../i18n/', import.meta.url), read = (l) => JSON.parse(fs.readFileSync(new URL(`${l}.json`, DIR), 'utf8'));
export const IDIOMA = process.env.IDIOMA || 'es', PSEUDO = /-X[AB]$/.test(IDIOMA);
const ES = read('es'), base = IDIOMA.split('-')[0];
/** Igual que en build.mjs. */
export const pseudo = (m) => `⟦${m}${'·'.repeat(Math.ceil(m.replace(/\{[^{}]*\}/g, '').length / 3))}⟧`;
const M = IDIOMA === 'es' ? ES : PSEUDO ? Object.fromEntries(Object.entries(ES).map(([k, v]) => [k, k.startsWith('cat.') ? v.split('|').map(pseudo).join('|') : pseudo(v)])) : { ...ES, ...(/^(ca|gl|eu)$/.test(base) ? {} : read('en')), ...(base !== IDIOMA && fs.existsSync(new URL(`${base}.json`, DIR)) ? read(base) : {}), ...read(IDIOMA) };
const by = new Map(); for (const [k, v] of Object.entries(ES)) if (!by.has(v)) by.set(v, k);
/** El texto que se verá donde en español pone `t`. */
export function T(t) {
  if (IDIOMA === 'es') return t;
  const k = by.get(t); if (!k) throw new Error(`Ningún mensaje dice «${t}»`);
  return M[k];
}
/** Por su clave, cuando el mismo texto en español se dice de varias formas en otros idiomas. */
export const K = (k) => M[k];
export const setLanguage = (page) => (IDIOMA === 'es' ? null : page.addInitScript((l) => localStorage.setItem('idioma', l), IDIOMA));
/** Lo que se lee (texto, etiquetas para el lector de pantalla y pistas de los campos) y no sale de un mensaje. Solo con el idioma de prueba. */
export const loose = (page) => page.evaluate(() => {
  const out = new Set(), outside = (s) => { let d = 0, o = ''; for (const c of s) { if (c === '⟦') { d++; o += ' '; } else if (c === '⟧') d--; else if (!d) o += c; } return o.replace(/\s+/g, ' ').trim(); };
  // Cantidades (las escribe Intl) y nombres propios de los datos de prueba, que no se traducen
  const DATA = /\d[\d.,]*\s*(min|hr|sec|km|m|mi|ft|h|liters?|kilometers per hour|kilowatts?|MB|GB|kB)(?![\p{L}])|\b(AM|PM)\b|Atajo( \d[\w.-]*)?|Calle de [\p{L} ]+|Torre de los Escalones|Museo de la Prueba|Palacio sin Datos|Iglesia del Encargo|Mirador de la Colina|Farmacia (del Oso|sin confirmar|de \p{L}+)|Taller de Ana y Compañía, S\. L\.|Tráiler de la empresa|Café de la Prueba|(Comunidad de )?Madrid|Getafe|\bCasa\b/gu;
  const add = (s, el) => { const x = outside(s ?? '').replace(DATA, ' ').replace(/\s+/g, ' ').trim(); if (/\p{L}{3}/u.test(x) && el.tagName !== 'OPTION' || /\p{L}{3}/u.test(x) && !/^(Català|Deutsch|English|Español|Euskera|Français|Gallego|Italiano|Português)$/.test(x)) out.add(`${x.slice(0, 90)} ‹${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className ?? '').split(' ')[0]}›`); };
  const w = document.createTreeWalker(document.querySelector('.app') ?? document.body, NodeFilter.SHOW_TEXT);
  // Un mensaje con negritas va en varios trozos: se mira el texto entero del elemento que los junta
  const seen = new Set(); while (w.nextNode()) { let e = w.currentNode.parentElement; if (!e || e.closest('svg, script, style, .maplibregl-map')) continue; while (e.parentElement && /^(B|SMALL|I|EM|STRONG|A|SPAN)$/.test(e.tagName) && !e.closest('button') && [...e.parentElement.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) e = e.parentElement; if (seen.has(e)) continue; seen.add(e); add(e.textContent, e); }
  for (const e of document.querySelectorAll('.app [aria-label], .app [placeholder], .app [title]')) for (const a of ['aria-label', 'placeholder', 'title']) if (e.hasAttribute(a)) add(e.getAttribute(a), e);
  return [...out];
});
