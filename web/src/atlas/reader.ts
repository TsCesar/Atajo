/**
 * Lector de paquetes de lugares: pide solo los trozos que hacen falta (por rangos) y los descomprime. La
 * fuente de bytes puede ser la red, el fichero descargado o un búfer (pruebas y herramientas).
 */
import { gunzipSync } from 'fflate';
import { edits, sound, STOP, tokens, tolerance } from '../search/text.ts';
import type { LngLat } from '../util/geo.ts';
import { Crew, SharedMap } from '../util/shared.ts';
import { decodePairs, pairsOf, pairWords } from './pairs.ts';
import { decodeCell, decodeShard, HEAD, headOf, LAYERS, type AtlasDir, type AtlasPlace, type CellJson, type Layer, type MuniRow, type NameRow, type ShardJson } from './format.ts';

export interface ByteSource {
  /** Cuánto leer de entrada para que el directorio venga entero, si se sabe. */
  first?: number;
  /** Bytes [off, off+len) del fichero. */
  read(off: number, len: number, signal?: AbortSignal): Promise<Uint8Array>;
  /** Varios trozos de una vez: la fuente decide cuáles tiene guardados y cuáles pide juntos. */
  many?(parts: { off: number; len: number }[], signal?: AbortSignal): Promise<Uint8Array>[];
}
const dec = new TextDecoder();
/**
 * Descomprime y lee un trozo. Lo hace el navegador, fuera del hilo de la pantalla y mucho más deprisa: en JavaScript, leer lo que hay para visitar
 * alrededor paraba la pantalla un tercio de segundo en un teléfono modesto. Los trozos muy pequeños no compensan el viaje.
 */
async function json(b: Uint8Array): Promise<any> {
  if (typeof DecompressionStream === 'undefined' || b.length < 1500) return JSON.parse(dec.decode(gunzipSync(b)));
  return new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
type Box = [number, number, number, number];
const K = 1e4;

/** Qué palabras hay en un trozo del índice: 0, las que empiezan por `k`; 1, justo esa («kart$»); 2, las de `k` seguidas de una letra entre `a` y `b` («東~京都»). */
export interface Prefix { k: string; kind: 0 | 1 | 2; a: number; b: number }
export const prefix = (p: string): Prefix => { const g = p.indexOf('~'); return g >= 0 ? { k: p.slice(0, g), kind: 2, a: p.charCodeAt(g + 1), b: p.charCodeAt(g + 2) } : p.endsWith('$') ? { k: p.slice(0, -1), kind: 1, a: 0, b: 0 } : { k: p, kind: 0, a: 0, b: 0 }; };

/** Trozos seguidos (o casi) se piden juntos: menos peticiones. */
export function merge(parts: { off: number; len: number }[], gap = 24_000, max = 1_500_000): { off: number; len: number; items: number[] }[] {
  const order = parts.map((_, i) => i).sort((a, b) => parts[a].off - parts[b].off);
  const out: { off: number; len: number; items: number[] }[] = [];
  for (const i of order) {
    const p = parts[i], last = out[out.length - 1];
    if (last && p.off - (last.off + last.len) <= gap && p.off + p.len - last.off <= max) { last.len = Math.max(last.len, p.off + p.len - last.off); last.items.push(i); }
    else out.push({ off: p.off, len: p.len, items: [i] });
  }
  return out;
}

/** Primera lectura de un fichero del que no se sabe lo que ocupa su directorio. */
export const FIRST = 131072;
export class AtlasFile {
  private src: ByteSource;
  private once = new SharedMap<string, any>(4);
  private cellsMem = new SharedMap<string, AtlasPlace[]>(160);
  private shardMem = new SharedMap<number, { rows: NameRow[]; total: number }>(60);
  private pre: Prefix[] | null = null;
  private starts = new Map<string, number[]>();
  constructor(src: ByteSource) {
    this.src = src;
  }

  private head(signal?: AbortSignal): Promise<{ dir: AtlasDir; base: number }> {
    return this.once.get('dir', async (sig) => {
      // Casi todos los directorios caben en la primera lectura
      let b = await this.src.read(0, this.src.first ?? FIRST, sig);
      const n = headOf(b);
      if (b.length < HEAD + n) { const more = await this.src.read(b.length, HEAD + n - b.length, sig), all = new Uint8Array(HEAD + n); all.set(b); all.set(more, b.length); b = all; }
      return { dir: (await json(b.subarray(HEAD, HEAD + n))) as AtlasDir, base: HEAD + n };
    }, signal);
  }
  async dir(signal?: AbortSignal): Promise<AtlasDir> {
    return (await this.head(signal)).dir;
  }

  private offsets(key: string, off: number, len: number[]): number[] {
    let s = this.starts.get(key);
    if (!s) { s = []; let at = off; for (const l of len) { s.push(at); at += l; } this.starts.set(key, s); }
    return s;
  }

  /** Celdas de una capa que tocan un recuadro. */
  async cellsIn(layer: Layer, box: Box, signal?: AbortSignal): Promise<{ i: number; d: number; n: number }[]> {
    const l = (await this.dir(signal)).layers[layer];
    if (!l) return [];
    const out: { i: number; d: number; n: number }[] = [], cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2;
    for (let i = 0; i < l.id.length; i++) {
      const x0 = l.box[i * 4] / K, y0 = l.box[i * 4 + 1] / K, x1 = l.box[i * 4 + 2] / K, y1 = l.box[i * 4 + 3] / K;
      if (x0 > box[2] || x1 < box[0] || y0 > box[3] || y1 < box[1]) continue;
      const dx = Math.max(x0 - cx, 0, cx - x1), dy = Math.max(y0 - cy, 0, cy - y1);
      out.push({ i, d: Math.hypot(dx * Math.cos((cy * Math.PI) / 180), dy) * 111320, n: l.n[i] });
    }
    return out.sort((a, b) => a.d - b.d);
  }

  /** Las `n` primeras de unas celdas que van de cerca a lejos. */
  nearest<T extends { i: number }>(l: T[], n: number, _layer: (c: T) => Layer): T[] {
    return l.slice(0, n);
  }

  /** Lee celdas (con las que ya hay en memoria). `onPart` avisa según llegan. */
  async cells(layer: Layer, ids: number[], signal?: AbortSignal, onPart?: (l: AtlasPlace[]) => void): Promise<AtlasPlace[]> {
    const { dir, base } = await this.head(signal), l = dir.layers[layer];
    if (!l) return [];
    const st = this.offsets(layer, l.off, l.len), got = new Map(ids.map((i) => [i, this.cellsMem.peek(`${layer}:${i}`)]));
    const need = [...got].filter(([, s]) => !s).map(([i]) => i);
    if (need.length) {
      const crew = new Crew(need.length), bufs = this.many(need.map((i) => ({ off: base + st[i], len: l.len[i] })), crew.signal);
      need.forEach((i, k) => got.set(i, this.cellsMem.put(`${layer}:${i}`, bufs[k].then(json).then((c) => decodeCell(c as CellJson, l.box[i * 4], l.box[i * 4 + 1], dir.cats)), crew.leave)));
    }
    const parts = await Promise.all(ids.map(async (i) => { const r = await got.get(i)!.get(signal); onPart?.(r); return r; }));
    return parts.flat();
  }

  /** Celdas sin interpretar (otros datos con el mismo contenedor, como las restricciones de camión). */
  async raw(layer: string, ids: number[], signal?: AbortSignal): Promise<any[]> {
    const { dir, base } = await this.head(signal), l = (dir.layers as Record<string, AtlasDir['layers'][Layer]>)[layer];
    if (!l) return [];
    const st = this.offsets(layer, l.off, l.len);
    return Promise.all(this.many(ids.map((i) => ({ off: base + st[i], len: l.len[i] })), signal).map((b) => b.then(json)));
  }
  private many(parts: { off: number; len: number }[], signal?: AbortSignal): Promise<Uint8Array>[] {
    if (this.src.many) return this.src.many(parts, signal);
    const out: Promise<Uint8Array>[] = [];
    for (const g of merge(parts)) {
      const buf = this.src.read(g.off, g.len, signal);
      for (const i of g.items) { out[i] = buf.then((b) => b.subarray(parts[i].off - g.off, parts[i].off - g.off + parts[i].len)); out[i].catch(() => {}); }
    }
    return out;
  }

  async place(layer: Layer, cell: number, i: number, signal?: AbortSignal): Promise<AtlasPlace | null> {
    return (await this.cells(layer, [cell], signal))[i] ?? null;
  }

  munis(signal?: AbortSignal): Promise<MuniRow[]> {
    return this.once.get('munis', async (sig): Promise<MuniRow[]> => {
      const { dir, base } = await this.head(sig);
      if (!dir.muni) return [];
      const j = await json(await this.many([{ off: base + dir.muni.off, len: dir.muni.len }], sig)[0]);
      return (j.id as number[]).map((id, k) => ({ id, name: j.n[k], region: j.r[k] ?? '', box: [j.b[k * 4] / K, j.b[k * 4 + 1] / K, j.b[k * 4 + 2] / K, j.b[k * 4 + 3] / K] as Box, n: j.c[k] ?? 0, ...(j.a?.[k] ? { alt: j.a[k] } : {}) }));
    }, signal);
  }
  /** Ya se ha leído lo más conocido del país: usarlo no cuesta nada. */
  get topReady(): boolean { return !!this.once.peek('top'); }
  /** Los sitios para visitar más conocidos del país. */
  top(signal?: AbortSignal): Promise<AtlasPlace[]> {
    return this.once.get('top', async (sig): Promise<AtlasPlace[]> => {
      const { dir, base } = await this.head(sig);
      return dir.top ? decodeCell((await json(await this.many([{ off: base + dir.top.off, len: dir.top.len }], sig)[0])) as CellJson, dir.top.x, dir.top.y, dir.cats) : [];
    }, signal);
  }
  /**
   * Trozos del índice de nombres donde puede estar una palabra (al oído). `e`: 0, el suyo; 1, los de palabras que
   * empiezan por ella (se está escribiendo); 2, los que se le parecen (errata), de más a menos probables (`r`). Los suyos van siempre primero: en una
   * palabra corriente («king») son miles de fichas, y las de «kingpool» no la sustituyen.
   */
  shardsFor(dir: AtlasDir, word: string, fuzzy: boolean): { i: number; n: number; e: number; r?: number }[] {
    const p = (this.pre ??= (dir.names?.p ?? []).map(prefix)), w = sound(word), out: { i: number; n: number; e: number; r?: number }[] = [], other = /[^a-z0-9ñ]/.test(w), tol = tolerance(word.length);
    const swaps = fuzzy && word.length >= 5 ? [1, 2, 3].map((j) => sound(word.slice(0, j) + word[j + 1] + word[j] + word.slice(j + 2))).filter((x) => x !== w) : [];
    for (let i = 0; i < p.length; i++) {
      const { k, kind, a, b } = p[i], n = dir.names!.n[i], c = kind === 2 && w.length > k.length && w.startsWith(k) ? w.charCodeAt(k.length) : -1;
      if (kind === 1 ? k === w : kind === 2 ? c >= a && c <= b : w.startsWith(k)) { out.push({ i, n, e: 0 }); continue; }
      if (k.startsWith(w) && (w.length >= 3 || other)) { out.push({ i, n, e: 1 }); continue; }
      // Errata (en japonés o en árabe, otra letra es otra palabra)
      if (!fuzzy || other || w.length < 5 || k.length < 3) continue;
      if (kind === 1) { if (k[0] === w[0] && edits(k, w, tol) <= tol) out.push({ i, n, e: 2, r: k.length + 2 }); continue; }
      // Dos letras cambiadas de orden al principio: «criuelos» está en el trozo de «ciruelos»
      if (swaps.some((x) => x.startsWith(k))) { out.push({ i, n, e: 2, r: k.length + 1 }); continue; }
      if (k[0] !== w[0]) continue;
      const e = Math.min(edits(k, w.slice(0, k.length), 1), edits(k, w.slice(0, k.length + 1), 1), edits(k, w.slice(0, k.length - 1), 1));
      // Si lo único que cambia es la última letra del prefijo, hay otros veinte trozos igual de probables: van detrás
      if (e <= 1) out.push({ i, n, e: 2, r: k.slice(0, -1) === w.slice(0, k.length - 1) ? 0 : k.length });
    }
    return out.sort((a, b) => a.e - b.e || (b.r ?? 0) - (a.r ?? 0) || b.n - a.n);
  }

  shard(i: number, signal?: AbortSignal): Promise<{ rows: NameRow[]; total: number }> {
    return this.shardMem.get(i, async (sig) => {
      const { dir, base } = await this.head(sig), nm = dir.names!, st = this.offsets('names', nm.off, nm.len);
      const j = await json(await this.many([{ off: base + st[i], len: nm.len[i] }], sig)[0]) as ShardJson;
      return { rows: decodeShard(j, dir.cats), total: j.tr ?? j.n.length };
    }, signal);
  }

  private pairMem = new SharedMap<number, Map<string, number[]>>(12);
  /**
   * Celdas con algún sitio que lleva esas palabras en el nombre, de los que no caben en el índice porque todas son muy corrientes.
   * Con tres o más, las celdas donde coinciden todas las parejas.
   */
  async pairCells(words: string[], signal?: AbortSignal): Promise<{ layer: Layer; i: number }[]> {
    const { dir, base } = await this.head(signal), d = dir.pairs, keys = pairsOf(pairWords(words.join(' '))).slice(0, 6);
    if (!d || !keys.length) return [];
    const st = this.offsets('pairs', d.off, d.len), lists = (await Promise.all(keys.map(async (k) => {
      if (k < d.p[0]) return [];
      let a = 0, b = d.p.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (d.p[m] <= k) a = m; else b = m - 1; }
      return (await this.pairMem.get(a, async (sig) => decodePairs(await json(await this.many([{ off: base + st[a], len: d.len[a] }], sig)[0])), signal)).get(k) ?? [];
    }))).filter((l) => l.length).sort((a, b) => a.length - b.length);
    if (!lists.length) return [];
    const all = lists[0].filter((c) => lists.every((l) => l.includes(c))), use = lists.length === keys.length && all.length ? all : lists[0];
    let from = 0;
    const out: { layer: Layer; i: number }[] = [];
    for (const layer of LAYERS) { const n = dir.layers[layer]?.id.length ?? 0; for (const c of use) if (c >= from && c < from + n) out.push({ layer, i: c - from }); from += n; }
    return out;
  }

  /**
   * Lugares de todo el país cuyo nombre puede encajar con las palabras buscadas. Se mira primero la
   * palabra más rara; `complete` dice si el índice los tenía todos (una palabra muy común va recortada a
   * los más conocidos, y para lo de cerca están las celdas).
   */
  async byName(words: string[], o: { fuzzy?: boolean; signal?: AbortSignal; open?: string; /** si no hay nada, mirar más trozos por si es una errata */ deep?: boolean; /** nadie lleva esa palabra: solo los trozos donde puede estar bien escrita */ slip?: boolean } = {}): Promise<{ rows: NameRow[]; complete: boolean; word?: string }> {
    const dir = await this.dir(o.signal);
    if (!dir.names) return { rows: [], complete: false };
    const cand = [...new Set(words)].filter((w) => w.length >= 2 && !STOP.has(w)).map((w) => {
      const all = this.shardsFor(dir, w, !!o.fuzzy), own = all.filter((x) => x.e === 0 && !o.slip), n = own.reduce((a, x) => a + x.n, 0);
      // Lo que se está escribiendo puede ser el principio de otra palabra; lo que nadie lleva, una errata
      const more = all.filter((x) => x.e === 1).slice(0, w === o.open || !n ? 4 : 0), like = n < 40 ? all.filter((x) => x.e === 2).slice(0, o.deep && n < 8 ? 14 : 6) : [];
      return { w, take: [...own, ...more, ...like], cost: n || 1e6 + [...more, ...like].reduce((a, x) => a + x.n, 0) };
    }).filter((x) => x.take.length);
    if (!cand.length) return { rows: [], complete: true };
    cand.sort((a, b) => a.cost - b.cost);
    const got = await Promise.all(cand[0].take.map((s) => this.shard(s.i, o.signal)));
    return { rows: got.flatMap((g) => g.rows), complete: got.every((g) => g.total === g.rows.length), word: cand[0].w };
  }
}

/** Fuente en memoria (pruebas, herramientas y paquetes pequeños). */
export const fromBuffer = (b: Uint8Array): ByteSource => ({ read: async (off, len) => b.subarray(off, Math.min(b.length, off + len)) });
/** Recuadro de un círculo. */
export const boxAround = (at: LngLat, r: number): Box => { const dy = r / 111320, dx = r / (111320 * Math.max(0.05, Math.cos((at[1] * Math.PI) / 180))); return [at[0] - dx, at[1] - dy, at[0] + dx, at[1] + dy]; };
export { tokens };
