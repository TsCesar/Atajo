/**
 * Añade el índice de parejas de palabras (web/src/atlas/pairs.ts) a un paquete ya publicado, sin volver a pedir nada a las fuentes:
 *   parejas.ts <entrada.atl> <salida.atl> <versión nueva>
 * Los trozos que ya había se copian tal cual; cambian el directorio y lo añadido al final.
 */
import fs from 'node:fs';
import { gzipSync } from 'node:zlib';
import { HEAD, headOf, LAYERS } from '../../web/src/atlas/format.ts';
import { AtlasFile } from '../../web/src/atlas/reader.ts';
import { pairIndex } from './paquete.ts';

const [src, out, version] = process.argv.slice(2), fd = fs.openSync(src, 'r'), size = fs.statSync(src).size;
const read = (off: number, len: number) => { const b = Buffer.alloc(len), n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); };
const f = new AtlasFile({ read: async (off, len) => read(off, len) }), dir = await f.dir(), base = HEAD + headOf(read(0, HEAD));
if (dir.pairs) { console.log(`${dir.cc}: ya las tiene`); process.exit(3); }
const listed = new Set<number>(), first: Record<string, number> = {}, KEY = 8192;
let at = 0; for (const l of LAYERS) { first[l] = at; at += dir.layers[l]?.id.length ?? 0; }
for (let i = 0; i < (dir.names?.p.length ?? 0); i++) for (const r of (await f.shard(i)).rows) listed.add((first[r.layer] + r.cell) * KEY + r.i);
const hidden: { names: string[]; cell: number }[] = [], seen = new Set<string>();
let n = 0;
for (const l of LAYERS) for (let c = 0; c < (dir.layers[l]?.id.length ?? 0); c++) (await f.cells(l, [c])).forEach((p, i) => {
  if (!p.name || p.state === 'cerrado') return;
  n++;
  // El que está en dos capas consta en el índice por la primera
  if (listed.has((first[l] + c) * KEY + i)) { seen.add(p.id); return; }
  if (!seen.has(p.id)) hidden.push({ names: [p.name, ...(p.alt?.split('|') ?? [])], cell: first[l] + c });
});
const extra: Buffer[] = [], body = size - base, d = pairIndex(hidden, (o) => { const b = gzipSync(Buffer.from(JSON.stringify(o)), { level: 9 }); extra.push(b); return b.length; }, body);
const head = gzipSync(Buffer.from(JSON.stringify({ ...dir, version, pairs: d ?? { p: [], len: [], off: body } })), { level: 9 }), h = Buffer.alloc(HEAD), w = fs.openSync(out, 'w');
h.write('ATLS', 0, 'latin1'); h[4] = 1; h.writeUInt32LE(head.length, 8);
fs.writeSync(w, h); fs.writeSync(w, head);
for (let off = base; off < size; off += 1 << 24) fs.writeSync(w, read(off, Math.min(1 << 24, size - off)));
for (const b of extra) fs.writeSync(w, b);
fs.closeSync(w);
console.log(`${dir.cc}: ${hidden.length} de ${n} fuera del índice (${((100 * hidden.length) / Math.max(1, n)).toFixed(1)} %), ${(extra.reduce((a, b) => a + b.length, 0) / 1e6).toFixed(2)} MB de parejas en ${extra.length} trozos`);
