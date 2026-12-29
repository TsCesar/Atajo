/**
 * Palabras de los nombres de un paquete de lugares, para el índice mundial (web/src/atlas/worldwords.ts):
 *   palabras.ts <lugares-xx-….atl> <palabras-xx.gz> [mas-xx-….atl]
 * Una línea por palabra (al oído, ordenadas) con cuántos sitios la llevan. La primera línea dice el país, la versión y los sitios.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { prefix } from '../../web/src/atlas/reader.ts';
import { SOLID } from '../../web/src/atlas/worldwords.ts';
import { sound, tokens } from '../../web/src/search/text.ts';
import { abre } from './abre.ts';

const [src, out, mas] = process.argv.slice(2), count = new Map<string, number>();
// Lo que ha cambiado desde el paquete entero se suma: las palabras de los que ya no están sobran, y no estorban
const files = [abre(src), ...(mas ? [abre(mas)] : [])], dir = await files[files.length - 1].dir();
/** Lo que nadie escribe para buscar un sitio: cifras largas, matrículas y códigos. */
const code = (w: string) => /^\d{4,}$/.test(w) || (w.length >= 6 && /\d.*[a-z]|[a-z].*\d/.test(w)) || w.length > 28;
let n = 0;
for (const f of files) for (let d = await f.dir(), i = 0; i < (d.names?.p.length ?? 0); i++) {
  const { rows, total } = await f.shard(i), { k, kind, a, b } = prefix(d.names!.p[i]), mine = new Map<string, number>();
  // Cada sitio está en el trozo de cada una de sus palabras: en este se cuentan solo las que van en él
  const own = (w: string) => (kind === 1 ? w === k : w.startsWith(k) && (kind === 0 || (w.length > k.length && w.charCodeAt(k.length) >= a && w.charCodeAt(k.length) <= b)));
  for (const r of rows) {
    n++;
    for (const w of new Set([r.name, ...(r.alt ?? '').split('|')].flatMap((x) => (x ? tokens(x).key : [])).map(sound))) if (own(w) && !SOLID.test(w) && (w.length >= 3 || /[^a-z0-9ñ]/.test(w)) && !code(w)) mine.set(w, (mine.get(w) ?? 0) + 1);
  }
  // Una palabra muy corriente va recortada a los más conocidos, pero se sabe cuántos son
  for (const [w, c] of mine) count.set(w, (count.get(w) ?? 0) + Math.round((c * total) / Math.max(1, rows.length)));
}
const rows = [...count].sort((a, b) => (a[0] < b[0] ? -1 : 1));
fs.writeFileSync(out, zlib.gzipSync([JSON.stringify({ cc: dir.cc, version: dir.version, n: dir.n }), ...rows.map(([w, k]) => `${w}\t${k}`)].join('\n'), { level: 9 }));
console.log(`${dir.cc}: ${rows.length} palabras de ${n} entradas, ${(fs.statSync(out).size / 1e6).toFixed(2)} MB`);
