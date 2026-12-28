/**
 * En qué países hay sitios con una palabra en el nombre. Con esto, «Lion Crep» o «Hierápolis» se buscan en los paquetes de los
 * países donde puede estar, sin bajar los de todo el mundo ni depender de un buscador ajeno. Un solo fichero (.atw) que se lee
 * por trozos: directorio con la primera palabra de cada trozo, y trozos con las palabras (al oído, como en los paquetes).
 *
 *   0  «ATLW»   4  versión (1)   8  longitud del directorio (uint32 LE)   12  directorio (JSON gzip)   …  trozos gzip
 *
 * No depende del teléfono: lo escribe tools/atlas/palabras-unir.ts y lo lee igual la app.
 */
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import { sound, STOP } from '../search/text.ts';
import { SharedMap } from '../util/shared.ts';
import type { ByteSource } from './reader.ts';

/** `cc`: países; `p`: primera palabra de cada trozo; `len`: bytes de cada uno; `n`: sitios con nombre de cada país. */
export interface WordsDir { v: 1; version: string; cc: string[]; n: number[]; p: string[]; len: number[]; words: number }
/** `w`: palabras, cada una sin lo que comparte con la anterior (primer carácter: cuánto comparte, en base 36); `s`: conjuntos de países; `c`: conjunto de cada palabra. */
interface Shard { w: string[]; s: string[]; c: number[] }

/** Escrituras sin espacios. No van en el índice, que se haría el doble de grande: la letra ya dice de dónde es el sitio. */
export const SOLID = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;
const byLetter = (w: string) => (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(w) ? ['JP'] : /\p{Script=Hangul}/u.test(w) ? ['KR', 'KP'] : /\p{Script=Thai}/u.test(w) ? ['TH'] : ['JP', 'CN', 'TW', 'HK', 'MO']);
const B = 36, code = (n: number) => n.toString(B).padStart(2, '0');
/** Cuántos sitios la llevan, por potencias de dos: 0 = uno, 1 = dos o tres, 2 = de cuatro a siete… */
export const level = (n: number) => Math.min(35, Math.floor(Math.log2(Math.max(1, n))));

/** Escribe un trozo: palabras ordenadas con sus países (índice en `cc`) y cuántos sitios en cada uno. */
export function encodeWords(l: { w: string; at: [number, number][] }[]): Uint8Array {
  const sets = new Map<string, number>(), c: number[] = [], w: string[] = [];
  let prev = '';
  for (const x of l) {
    const k = x.at.map(([i, n]) => code(i) + level(n).toString(B)).join('');
    if (!sets.has(k)) sets.set(k, sets.size);
    c.push(sets.get(k)!);
    let s = 0; while (s < 35 && s < prev.length && s < x.w.length && prev[s] === x.w[s]) s++;
    w.push(s.toString(B) + x.w.slice(s)); prev = x.w;
  }
  return gzipSync(strToU8(JSON.stringify({ w, s: [...sets.keys()], c } satisfies Shard)), { level: 9, mtime: 0 });
}
export function decodeWords(b: Uint8Array): Map<string, [number, number][]> {
  const j = JSON.parse(strFromU8(gunzipSync(b))) as Shard, out = new Map<string, [number, number][]>();
  if (!Array.isArray(j.w) || !Array.isArray(j.c) || j.w.length !== j.c.length || !Array.isArray(j.s)) throw new Error('Índice de palabras dañado');
  let prev = '';
  j.w.forEach((x, i) => {
    const s = parseInt(x[0], B), w = prev.slice(0, s) + x.slice(1), k = j.s[j.c[i]] ?? '', at: [number, number][] = [];
    for (let q = 0; q + 2 < k.length; q += 3) at.push([parseInt(k.slice(q, q + 2), B), 2 ** parseInt(k[q + 2], B)]);
    out.set(w, at); prev = w;
  });
  return out;
}
export function encodeHead(dir: WordsDir): Uint8Array {
  const d = gzipSync(strToU8(JSON.stringify(dir)), { level: 9, mtime: 0 }), h = new Uint8Array(12 + d.length);
  h.set(strToU8('ATLW')); h[4] = 1; new DataView(h.buffer).setUint32(8, d.length, true); h.set(d, 12);
  return h;
}

export interface Country { cc: string; /** cuántas de las palabras que distinguen lleva algún sitio de allí */ hits: number; score: number }
export class WorldWords {
  private src: ByteSource;
  private once = new SharedMap<string, { dir: WordsDir; at: number[] }>(1);
  private mem = new SharedMap<number, Map<string, [number, number][]>>(24);
  constructor(src: ByteSource) { this.src = src; }
  private open(signal?: AbortSignal) {
    return this.once.get('dir', async (sig) => {
      // El directorio de todo el mundo cabe en la primera lectura
      let b = await this.src.read(0, 131072, sig);
      if (b.length < 12 || strFromU8(b.subarray(0, 4)) !== 'ATLW' || b[4] !== 1) throw new Error('No es un índice de palabras');
      const n = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(8, true);
      if (b.length < 12 + n) { const more = await this.src.read(b.length, 12 + n - b.length, sig), all = new Uint8Array(12 + n); all.set(b); all.set(more, b.length); b = all; }
      const dir = JSON.parse(strFromU8(gunzipSync(b.subarray(12, 12 + n)))) as WordsDir, at: number[] = [];
      let o = 12 + n; for (const l of dir.len) { at.push(o); o += l; }
      return { dir, at };
    }, signal);
  }
  private shard(i: number, signal?: AbortSignal) {
    return this.mem.get(i, async (sig) => { const { dir, at } = await this.open(sig); return decodeWords(await this.src.read(at[i], dir.len[i], sig)); }, signal);
  }
  /** Países con cada palabra, y cuántos sitios. Una que no está no aparece. */
  async of(words: string[], signal?: AbortSignal): Promise<Map<string, [string, number][]>> {
    const { dir } = await this.open(signal), out = new Map<string, [string, number][]>();
    await Promise.all([...new Set(words)].map(async (w) => {
      if (SOLID.test(w)) return void out.set(w, byLetter(w).filter((c) => dir.cc.includes(c)).map((c) => [c, 64]));
      const k = sound(w);
      let a = 0, b = dir.p.length - 1;
      if (!dir.p.length || k < dir.p[0]) return;
      while (a < b) { const m = (a + b + 1) >> 1; if (dir.p[m] <= k) a = m; else b = m - 1; }
      const at = (await this.shard(a, signal)).get(k);
      if (at) out.set(w, at.map(([i, n]) => [dir.cc[i], n]));
    }));
    return out;
  }
  /**
   * Los países donde puede haber algo con esas palabras, del más probable al menos: donde más sitios las llevan, y pesa más una
   * palabra rara («crep») que una corriente («lion»). Un país sin la más rara de todas no cuenta.
   */
  /** Lo que dice cada palabra: más cuantos menos sitios la llevan en todo el mundo. Una que nadie lleva será una errata, y cuenta como la que más. */
  async weights(key: string[], signal?: AbortSignal): Promise<Map<string, number>> {
    const words = [...new Set(key)].filter((w) => !STOP.has(w) && w.length >= 2), out = new Map<string, number>();
    if (!words.length) return out;
    const { dir } = await this.open(signal), found = await this.of(words, signal), total = dir.n.reduce((a, b) => a + b, 0);
    for (const [w, l] of found) out.set(w, Math.log(total / (1 + l.reduce((a, [, n]) => a + n, 0))));
    const most = Math.max(1, ...out.values());
    for (const w of words) if (!out.has(w)) out.set(w, most);
    return out;
  }
  async countries(key: string[], skip: Set<string>, signal?: AbortSignal): Promise<Country[]> {
    const words = [...new Set(key)].filter((w) => !STOP.has(w) && !/^\d+$/.test(w) && (w.length >= 2 || SOLID.test(w)));
    if (!words.length) return [];
    const { dir } = await this.open(signal), found = await this.of(words, signal), total = dir.n.reduce((a, b) => a + b, 0);
    // Lo rara que es cada una en todo el mundo. Una que nadie lleva es una errata: no descarta a nadie
    const rare = [...found].map(([w, l]) => ({ w, l, idf: Math.log(total / (1 + l.reduce((a, [, n]) => a + n, 0))) })).sort((a, b) => b.idf - a.idf);
    if (!rare.length) return [];
    const m = new Map<string, Country>();
    for (const { l, idf } of rare) for (const [cc, n] of l) {
      if (skip.has(cc)) continue;
      const c = m.get(cc) ?? m.set(cc, { cc, hits: 0, score: 0 }).get(cc)!;
      c.hits++; c.score += idf * Math.log2(1 + n);
    }
    const must = new Set(rare[0].l.map(([cc]) => cc));
    return [...m.values()].filter((c) => must.has(c.cc)).sort((a, b) => b.hits - a.hits || b.score - a.score);
  }
}
