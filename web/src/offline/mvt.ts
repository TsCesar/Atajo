/**
 * Juntar las teselas de dos países vecinos (Mapbox Vector Tile 2). El mapa de cada país solo trae lo suyo: en la frontera, y en cualquier tesela
 * de poco zoom, la de uno deja en blanco lo del otro. Se unen capa a capa, y lo que traen las dos igual (el mar, las líneas de costa) va una vez.
 */

class Reader {
  p = 0;
  b: Uint8Array;
  constructor(b: Uint8Array) { this.b = b; }
  get more() { return this.p < this.b.length; }
  /** Vale hasta 2^53: aquí solo se leen etiquetas, largos e índices. */
  int(): number { let r = 0, k = 1, c: number; do { c = this.b[this.p++]; r += (c & 127) * k; k *= 128; } while (c > 127); return r; }
  bytes(): Uint8Array { const n = this.int(), at = this.p; this.p += n; return this.b.subarray(at, this.p); }
  skip(wire: number) { if (wire === 0) while (this.b[this.p++] > 127); else if (wire === 2) this.bytes(); else this.p += wire === 1 ? 8 : 4; }
}
class Writer {
  b = new Uint8Array(4096);
  n = 0;
  private room(k: number) { if (this.n + k <= this.b.length) return; const b = new Uint8Array(Math.max(this.b.length * 2, this.n + k)); b.set(this.b.subarray(0, this.n)); this.b = b; }
  int(v: number) { this.room(10); while (v > 127) { this.b[this.n++] = (v % 128) | 128; v = Math.floor(v / 128); } this.b[this.n++] = v; }
  raw(x: Uint8Array) { this.room(x.length); this.b.set(x, this.n); this.n += x.length; }
  bytes(tag: number, x: Uint8Array) { this.int(tag * 8 + 2); this.int(x.length); this.raw(x); }
  get out() { return this.b.slice(0, this.n); }
}

interface Layer { name: string; version: number; extent: number; feats: Uint8Array[]; keys: Uint8Array[]; vals: Uint8Array[] }
const text = (b: Uint8Array) => { let s = ''; for (const c of b) s += String.fromCharCode(c); return s; };

function layers(tile: ArrayBuffer): { layer: Layer; raw: Uint8Array }[] {
  const r = new Reader(new Uint8Array(tile)), out: { layer: Layer; raw: Uint8Array }[] = [];
  while (r.more) {
    const t = r.int();
    if (t !== 26) { r.skip(t & 7); continue; }
    const raw = r.bytes(), q = new Reader(raw), l: Layer = { name: '', version: 1, extent: 4096, feats: [], keys: [], vals: [] };
    while (q.more) {
      const k = q.int();
      if (k === 10) l.name = text(q.bytes());
      else if (k === 18) l.feats.push(q.bytes());
      else if (k === 26) l.keys.push(q.bytes());
      else if (k === 34) l.vals.push(q.bytes());
      else if (k === 40) l.extent = q.int();
      else if (k === 120) l.version = q.int();
      else q.skip(k & 7);
    }
    out.push({ layer: l, raw });
  }
  return out;
}

/** Un elemento: sus etiquetas por separado, y su tipo y su dibujo tal cual, que es por lo que se sabe si está repetido. */
interface Feature { id: Uint8Array | null; tags: number[]; type: number; geom: Uint8Array }
function feature(f: Uint8Array): Feature {
  const r = new Reader(f), o: Feature = { id: null, tags: [], type: 0, geom: new Uint8Array(0) };
  while (r.more) {
    const k = r.int();
    if (k === 8) { const at = r.p; r.skip(0); o.id = f.subarray(at, r.p); }
    else if (k === 18) { const t = new Reader(r.bytes()); while (t.more) o.tags.push(t.int()); }
    else if (k === 24) o.type = r.int();
    else if (k === 34) o.geom = r.bytes();
    else r.skip(k & 7);
  }
  return o;
}
/** Huella de 53 bits de un dibujo (cyrb53). */
function print(b: Uint8Array, seed: number): number {
  let a = 0xdeadbeef ^ seed, c = 0x41c6ce57 ^ seed;
  for (const x of b) { a = Math.imul(a ^ x, 2654435761); c = Math.imul(c ^ x, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(c ^ (c >>> 13), 3266489909); c = Math.imul(c ^ (c >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return 4294967296 * (2097151 & c) + (a >>> 0);
}
const same = (f: Feature) => print(f.geom, f.type) + f.geom.length / 1e6;

/** Lo de `b`, al final de `a`: sus claves y valores se suman a los de `a`, y las etiquetas de cada elemento se renumeran. */
function add(a: Layer, b: Layer) {
  const seen = new Set(a.feats.map((f) => same(feature(f))));
  const table = (own: Uint8Array[], other: Uint8Array[]) => { const ix = new Map(own.map((x, i) => [text(x), i])); return other.map((x) => { const t = text(x); let i = ix.get(t); if (i === undefined) { i = own.length; ix.set(t, i); own.push(x); } return i; }); };
  const news = b.feats.map(feature).filter((f) => !seen.has(same(f)));
  if (!news.length) return;
  const k = table(a.keys, b.keys), v = table(a.vals, b.vals);
  for (const f of news) {
    const w = new Writer(), t = new Writer();
    f.tags.forEach((x, i) => t.int((i % 2 ? v : k)[x]));
    if (f.id) { w.int(8); w.raw(f.id); }
    if (f.tags.length) w.bytes(2, t.out);
    w.int(24); w.int(f.type); w.bytes(4, f.geom);
    a.feats.push(w.out);
  }
}

/** Una sola tesela con lo de todas. La primera manda en lo que está repetido. */
export function joinTiles(tiles: ArrayBuffer[]): ArrayBuffer {
  if (tiles.length < 2) return tiles[0];
  const all = new Map<string, { layer: Layer; raw: Uint8Array | null }>();
  for (const t of tiles) for (const { layer, raw } of layers(t)) {
    const o = all.get(layer.name);
    if (!o) all.set(layer.name, { layer, raw });
    else if (o.layer.extent === layer.extent) { add(o.layer, layer); o.raw = null; }
  }
  const out = new Writer();
  for (const { layer: l, raw } of all.values()) {
    if (raw) { out.bytes(3, raw); continue; }
    const w = new Writer(), name = Uint8Array.from(l.name, (c) => c.charCodeAt(0));
    w.int(120); w.int(l.version); w.bytes(1, name);
    for (const f of l.feats) w.bytes(2, f);
    for (const x of l.keys) w.bytes(3, x);
    for (const x of l.vals) w.bytes(4, x);
    w.int(40); w.int(l.extent);
    out.bytes(3, w.out);
  }
  return out.out.buffer as ArrayBuffer;
}
