/**
 * Los pocos textos de la parte nativa (avisos, atajos del icono, lo que se lee si falta el WebView) salen de los mismos ficheros que los de la página:
 * web/i18n/<idioma>.json, claves «movil.*». Aquí se escriben como recursos de Android, uno por idioma, con la lista que lee el sistema para ofrecer el
 * idioma de Atajo en sus ajustes (Android 13).
 *   node tools/textos.mjs <carpeta de salida>
 */
import fs from 'node:fs';
import path from 'node:path';
const out = process.argv[2], I18N = path.join(import.meta.dirname, '../../web/i18n');
const read = (l) => JSON.parse(fs.readFileSync(path.join(I18N, `${l}.json`), 'utf8'));
const langs = fs.readdirSync(I18N).filter((f) => /^[a-z]{2,3}(-\w+)*\.json$/.test(f)).map((f) => f.slice(0, -5)).sort();
const OLD = { he: 'iw', id: 'in', yi: 'ji' }; // Android guarda estos tres con su código antiguo
const folder = (l) => (OLD[l] ? `values-${OLD[l]}` : l.includes('-') ? `values-b+${l.split('-').join('+')}` : `values-${l}`);
const text = (s) => s.replace(/\{(\w+)\}/g, '%1$s').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"').replace(/^([@?])/, '\\$1');
const xml = (m) => `<?xml version="1.0" encoding="utf-8"?>\n<!-- Hecho por android/tools/textos.mjs con web/i18n: no se edita -->\n<resources>\n${Object.entries(m).filter(([k]) => k.startsWith('movil.')).map(([k, v]) => `    <string name="${k.slice(6)}">${text(v)}</string>`).join('\n')}\n</resources>\n`;
const write = (f, s) => { fs.mkdirSync(path.dirname(path.join(out, f)), { recursive: true }); fs.writeFileSync(path.join(out, f), s); };
const es = read('es');
// Una variante («en-US», «pt-BR») solo trae lo que cambia: lo demás, de la lengua general
for (const l of langs) {
  const base = l.split('-')[0];
  write(`${folder(l)}/strings.xml`, xml({ ...es, ...(/^(es|ca|gl|eu)$/.test(base) || !langs.includes('en') ? {} : read('en')), ...(base !== l && langs.includes(base) ? read(base) : {}), ...read(l) }));
}
// Para los demás, lo mismo que hace la página: inglés
write('values/textos.xml', xml({ ...es, ...(langs.includes('en') ? read('en') : {}) }));
write('xml/locales_config.xml', `<?xml version="1.0" encoding="utf-8"?>\n<locale-config xmlns:android="http://schemas.android.com/apk/res/android">\n${langs.map((l) => `    <locale android:name="${l}" />`).join('\n')}\n</locale-config>\n`);
console.log(`textos nativos: ${langs.length} idiomas`);
