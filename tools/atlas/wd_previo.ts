/**
 * Lo que ya se sabía de Wikidata, sacado del último paquete publicado de un país (son nuestros propios datos, CC0). Se usa
 * cuando todavía no hay una consulta nueva guardada en la Release «fuentes»: así ningún trabajo pregunta por su cuenta a un
 * servicio público que limita las consultas.
 *
 *   wd_previo.ts <paquete.atl> <salida wd-CC.ndjson>
 */
import fs from 'node:fs';
import { AtlasFile, type ByteSource } from '../../web/src/atlas/reader.ts';
import { LAYERS } from '../../web/src/atlas/format.ts';

const [file, out] = process.argv.slice(2), fd = fs.openSync(file, 'r');
const src: ByteSource = { read: async (off, len) => { const b = Buffer.alloc(len), n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); } };
const f = new AtlasFile(src), dir = await f.dir(), seen = new Set<string>(), w = fs.createWriteStream(out);
let n = 0;
// Nombres que se colaron de un negocio de al lado («Tienda Librería de la Alhambra»)
const TRADE = /\b(tienda|librer[ií]a|restaurante|bar|caf[eé]|cafeter[ií]a|hotel|hostal|parking|aparcamiento|taxi|shop|store|souvenirs?|gift|inmobiliaria)\b/i;
for (const l of LAYERS) {
  const d = dir.layers[l];
  if (!d) continue;
  for (let i = 0; i < d.id.length; i++) for (const p of await f.cells(l, [i])) {
    if (!p.wd || seen.has(p.wd)) continue;
    seen.add(p.wd);
    const t = p.tags ?? {}, own = p.id === `q${p.wd.slice(1)}`, alt = (p.alt ?? '').split('|').filter((x) => x && (TRADE.test(p.name) || !TRADE.test(x))).slice(0, 4);
    // La categoría solo hace falta si el sitio únicamente está en Wikidata
    const row = { q: p.wd, l: Math.max(0, Math.round(10 ** ((p.imp ?? 0) * 2.1) - 1)), x: p.at[0], y: p.at[1], n: p.name, k: t.visita ?? 'otro', c: own ? p.cat : 'historic:heritage', ...(alt.length ? { alt } : {}), ...(t.description && t.description.length <= 140 ? { d: t.description } : {}), ...(t.wikipedia ? { a: t.wikipedia } : {}), ...(t.image && !/^https?:/.test(t.image) ? { img: t.image } : {}), ...(t.heritage === 'bic' ? { h: ['Q23712'] } : t.heritage === 'unesco' ? { h: ['Q9259'] } : t.heritage === 'si' ? { h: ['otro'] } : {}) };
    w.write(JSON.stringify(row) + '\n'); n++;
  }
}
w.end(() => console.log(`${n} fichas de Wikidata del paquete anterior`));
