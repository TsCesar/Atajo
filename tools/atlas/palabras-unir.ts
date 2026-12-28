/**
 * Junta las palabras de todos los países en un solo índice: palabras-unir.ts <carpeta con palabras-xx.gz> <salida.atw> <versión>
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { encodeHead, encodeWords, type WordsDir } from '../../web/src/atlas/worldwords.ts';

const [src, out, version] = process.argv.slice(2), PER = 1400;
const lists = fs.readdirSync(src).filter((f) => /^palabras-[a-z]{2}\.gz$/.test(f)).sort().map((f) => {
  // En bruto y con un puntero: 200 listas como cadenas no caben en memoria
  const b = zlib.gunzipSync(fs.readFileSync(path.join(src, f))), e = b.indexOf(10), h = JSON.parse(b.subarray(0, e < 0 ? undefined : e).toString());
  return { h, b, at: e < 0 ? b.length : e + 1, w: '', k: 0 };
});
const next = (l: (typeof lists)[number]) => { if (l.at >= l.b.length) return false; let e = l.b.indexOf(10, l.at); if (e < 0) e = l.b.length; const s = l.b.subarray(l.at, e).toString(), t = s.indexOf('\t'); l.w = s.slice(0, t); l.k = +s.slice(t + 1); l.at = e + 1; return true; };
// Montículo por palabra: se saca siempre la menor de todas las listas
const heap: number[] = [], less = (a: number, b: number) => lists[a].w < lists[b].w || (lists[a].w === lists[b].w && a < b);
const up = (i: number) => { while (i) { const p = (i - 1) >> 1; if (!less(heap[i], heap[p])) break; [heap[i], heap[p]] = [heap[p], heap[i]]; i = p; } };
const down = () => { for (let i = 0; ;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && less(heap[c], heap[m])) m = c; if (m === i) return; [heap[i], heap[m]] = [heap[m], heap[i]]; i = m; } };
lists.forEach((l, i) => { if (next(l)) { heap.push(i); up(heap.length - 1); } });

const body = `${out}.cuerpo`, fd = fs.openSync(body, 'w'), dir: WordsDir = { v: 1, version, cc: lists.map((l) => l.h.cc), n: lists.map((l) => l.h.n), p: [], len: [], words: 0 };
let part: { w: string; at: [number, number][] }[] = [];
const flush = () => { if (!part.length) return; const b = encodeWords(part); dir.p.push(part[0].w); dir.len.push(b.length); fs.writeSync(fd, b); part = []; };
while (heap.length) {
  const w = lists[heap[0]].w, at: [number, number][] = [];
  while (heap.length && lists[heap[0]].w === w) {
    const i = heap[0]; at.push([i, lists[i].k]);
    if (next(lists[i])) down(); else { const z = heap.pop()!; if (heap.length) { heap[0] = z; down(); } }
  }
  dir.words++; part.push({ w, at });
  if (part.length >= PER) flush();
}
flush(); fs.closeSync(fd);
fs.writeFileSync(out, encodeHead(dir)); fs.appendFileSync(out, fs.readFileSync(body)); fs.rmSync(body);
console.log(`${lists.length} países, ${dir.words} palabras, ${dir.p.length} trozos, ${(fs.statSync(out).size / 1e6).toFixed(1)} MB (el mayor, ${(Math.max(...dir.len) / 1024).toFixed(1)} KB)`);
