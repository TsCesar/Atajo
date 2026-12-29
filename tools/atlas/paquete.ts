/** Escribe el paquete de lugares (.atl): celdas por capa, municipios e índice de nombres. Formato en web/src/atlas/format.ts. */
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import { encodeCell, encodeShard, HEAD, LAYERS, type AtlasDir, type AtlasPlace, type Layer, type MuniRow, type NameRow } from '../../web/src/atlas/format.ts';
import { layersOf } from '../../web/src/atlas/kinds.ts';
import { legible, unreadable } from '../../web/src/atlas/names.ts';
import { encodePairs, PAIRS_PER, pairsOf, pairWords, type PairDir } from '../../web/src/atlas/pairs.ts';
import { sound, STOP, tokens } from '../../web/src/search/text.ts';
import type { Over } from '../../web/src/atlas/layered.ts';

const MAX: Record<Layer, number> = { servicios: 1500, comida: 1500, alojamiento: 1500, tiendas: 1800, turismo: 1500, empresas: 2500, poblaciones: 2500, camion: 1500, senderos: 250 };
const gz = (o: unknown) => gzipSync(Buffer.from(JSON.stringify(o)), { level: 9 });
/** Entradas por trozo del índice de nombres y largo máximo del prefijo. */
export const SHARD = 1400, PREFIX = 7;
/** En una escritura con miles de letras, las que tienen menos entradas que esto van juntas en un trozo («東~京都»: de 東京 a 東都). */
const FEW = 500;

const bare = (p: AtlasPlace): AtlasPlace => { if (!p.tags?.linea) return p; const { linea: _l, ...tags } = p.tags; return { ...p, tags }; };

export interface PackInput { cc: string; name: string; version: string; data: Record<string, string>; places: AtlasPlace[]; munis: MuniRow[]; license: string; bbox?: [number, number, number, number]; /** categorías de la versión anterior, en su orden */ cats?: string[]; /** celdas pequeñas: pocos sitios repartidos por todo el país (mas.ts) */ fine?: boolean; /** sitios del país, si no son los del paquete */ n?: number; /** lo que deja de valer en el paquete que tiene debajo */ over?: Over }

/** Celdas de cada pareja de palabras, para los que no han salido en ningún trozo del índice de nombres. `cell`: número de celda, seguido capa por capa. */
export function pairIndex(hidden: Iterable<{ names: string[]; cell: number }>, put: (o: unknown) => number, off: number): PairDir | undefined {
  const m = new Map<string, Set<number>>();
  for (const { names, cell } of hidden) for (const k of new Set(names.flatMap((n) => pairsOf(pairWords(n))))) { const s = m.get(k); if (s) s.add(cell); else m.set(k, new Set([cell])); }
  if (!m.size) return undefined;
  const keys = [...m.keys()].sort(), d: PairDir = { p: [], len: [], off };
  for (let i = 0; i < keys.length; i += PAIRS_PER) { const part = keys.slice(i, i + PAIRS_PER); d.p.push(part[0]); d.len.push(put(encodePairs(part.map((k) => ({ k, c: [...m.get(k)!].sort((a, b) => a - b) }))))); }
  return d;
}

export function writePack(file: string, o: PackInput): { dir: AtlasDir; bytes: number; bySection: Record<string, number> } {
  const blobs: Buffer[] = [], bySection: Record<string, number> = {};
  let off = 0;
  const put = (b: Buffer, sec: string) => { blobs.push(b); off += b.length; bySection[sec] = (bySection[sec] ?? 0) + b.length; return b.length; };
  // En otro alfabeto, el primero de los otros nombres es el que se enseña: en español si lo hay (atlas/names.ts)
  for (const p of o.places) if (p.alt && unreadable(p.name)) { const n = legible(p.name, p.alt, p.tags?.wikipedia); if (n.local) p.alt = [n.name, ...p.alt.split('|').filter((x) => x.toLowerCase() !== n.name.toLowerCase())].join('|'); }
  // Las palabras de cada nombre que ha guardado la fusión ya no hacen falta
  for (const p of o.places as (AtlasPlace & { tk?: unknown })[]) if (p.tk) p.tk = undefined;
  const count = new Map<string, number>();
  for (const p of o.places) count.set(p.cat, (count.get(p.cat) ?? 0) + 1);
  // Cada celda apunta a la categoría por su número: se conservan los de la versión anterior y las nuevas van detrás. Si cambiara el orden,
  // cambiarían todas las celdas, y al actualizar habría que volver a bajar el paquete entero
  const old = new Set(o.cats), cats = [...(o.cats ?? []), ...[...count].filter((x) => !old.has(x[0])).sort((a, b) => b[1] - a[1]).map((x) => x[0])], catIx = new Map(cats.map((c, i) => [c, i]));
  let bb = o.bbox;
  if (!bb) { bb = [180, 90, -180, -90]; for (const p of o.places) { bb[0] = Math.min(bb[0], p.at[0]); bb[1] = Math.min(bb[1], p.at[1]); bb[2] = Math.max(bb[2], p.at[0]); bb[3] = Math.max(bb[3], p.at[1]); } }
  // Capas
  // (los lugares van por su número de orden: con un objeto por cada uno, los países de más de cinco millones no caben en la memoria)
  const P = o.places, per = new Map<Layer, number[]>(LAYERS.map((l) => [l, []])), inLayer = new Uint8Array(P.length).fill(255), inCell = new Uint32Array(P.length), inPos = new Uint32Array(P.length);
  P.forEach((p, k) => { for (const l of layersOf(p.cat, p.name, p.tags ?? {})) per.get(l)!.push(k); });
  const layers: AtlasDir['layers'] = {};
  // La cuadrícula es la misma para todo el mundo y siempre: con la de cada país, un solo sitio nuevo en una punta movía todas las celdas
  const X0 = -180, Y0 = -90, S = 360;
  for (const l of LAYERS) {
    const list = per.get(l)!;
    if (!list.length) continue;
    const d = { id: [] as string[], box: [] as number[], n: [] as number[], len: [] as number[], off };
    const split = (items: number[], x: number, y: number, s: number, id: string) => {
      if (!items.length) return;
      if (items.length > (o.fine ? MAX[l] / 6 : MAX[l]) && id.length < 22) {
        const h = s / 2, q: number[][] = [[], [], [], []];
        for (const k of items) q[(P[k].at[0] >= x + h ? 1 : 0) + (P[k].at[1] >= y + h ? 2 : 0)].push(k);
        for (let k = 0; k < 4; k++) split(q[k], x + (k & 1 ? h : 0), y + (k & 2 ? h : 0), h, id + k);
        return;
      }
      items.sort((a, b) => P[a].at[1] - P[b].at[1] || P[a].at[0] - P[b].at[0]);
      // Recuadro ajustado a lo que hay dentro: menos celdas que leer
      let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
      for (const k of items) { const at = P[k].at; x0 = Math.min(x0, at[0]); y0 = Math.min(y0, at[1]); x1 = Math.max(x1, at[0]); y1 = Math.max(y1, at[1]); }
      const b4 = [Math.floor(x0 * 1e4), Math.floor(y0 * 1e4), Math.ceil(x1 * 1e4), Math.ceil(y1 * 1e4)];
      const cell = d.id.length;
      items.forEach((k, i) => { if (inLayer[k] === 255) { inLayer[k] = LAYERS.indexOf(l); inCell[k] = cell; inPos[k] = i; } });
      d.id.push(id); d.box.push(...b4); d.n.push(items.length);
      // El trazado de una ruta a pie pesa: solo va en su capa, que se lee al abrir una
      d.len.push(put(gz(encodeCell(items.map((k) => (l === 'senderos' ? P[k] : bare(P[k]))), b4[0], b4[1], catIx)), l));
    };
    split(list, X0, Y0, S, '');
    layers[l] = d;
  }
  // Municipios
  const mOff = off, mLen = o.munis.length ? put(gz({ id: o.munis.map((m) => m.id), n: o.munis.map((m) => m.name), r: o.munis.map((m) => m.region), b: o.munis.flatMap((m) => m.box.map((v) => Math.round(v * 1e4))), c: o.munis.map((m) => m.n), a: Object.fromEntries(o.munis.flatMap((m, i) => (m.alt ? [[i, m.alt]] : []))) }), 'municipios') : 0;
  // Índice de nombres: cada palabra (al oído) → los lugares que la llevan en el nombre, la marca u otro nombre
  // (en listas de números: Japón tiene seis millones de palabras distintas y con objetos no cabe en la memoria)
  const rank = (p: AtlasPlace) => (p.imp ?? 0) * 3 + p.q / 100 + (p.wd ? 0.3 : 0) + (p.state === 'confirmado' ? 0.2 : p.state === 'cerrado' ? -0.6 : 0) + (p.cat.startsWith('place:') ? 0.3 : 0);
  const score = new Float64Array(o.places.length), ids = new Map<string, number>();
  let word = new Uint32Array(1 << 20), of = new Uint32Array(1 << 20), pairs = 0;
  const twice = (a: Uint32Array) => { const b = new Uint32Array(a.length * 2); b.set(a); return b; };
  o.places.forEach((p, k) => {
    if (!p.name) return;
    score[k] = rank(p);
    const seen = new Set<string>();
    for (const s of [p.name, p.brand ?? '', ...(p.alt ? p.alt.split('|') : [])]) for (const w of tokens(s).all) {
      if (w.length < 2 || STOP.has(w)) continue;
      const key = sound(w);
      if (key.length < 2 || seen.has(key)) continue;
      seen.add(key);
      let id = ids.get(key);
      if (id === undefined) ids.set(key, (id = ids.size));
      if (pairs === word.length) { word = twice(word); of = twice(of); }
      word[pairs] = id; of[pairs++] = k;
    }
  });
  const sorted = [...ids.keys()].sort(), start = new Uint32Array(sorted.length + 1), pos = new Uint32Array(sorted.length), who = new Uint32Array(pairs);
  sorted.forEach((w, i) => { pos[ids.get(w)!] = i; });
  ids.clear();
  for (let k = 0; k < pairs; k++) start[pos[word[k]] + 1]++;
  for (let i = 0; i < sorted.length; i++) start[i + 1] += start[i];
  const next = start.slice();
  for (let k = 0; k < pairs; k++) who[next[pos[word[k]]]++] = of[k];
  const nm = { p: [] as string[], n: [] as number[], len: [] as number[], off }, listed = new Uint8Array(P.length);
  const emit = (from: number, to: number, pre: string): void => {
    // Lugares distintos que tienen alguna palabra con este prefijo
    const set = new Set<number>();
    let big = false;
    for (let i = from; i < to && !big; i++) for (let j = start[i]; j < start[i + 1]; j++) { set.add(who[j]); if (set.size > SHARD * 40) { big = true; break; } }
    if ((set.size > SHARD || big) && pre.length < PREFIX && to - from > 1) {
      return children(from, to, pre);
    }
    if (big) for (let j = start[from]; j < start[to]; j++) set.add(who[j]);
    const all = [...set].sort((a, b) => score[b] - score[a]), list = all.slice(0, SHARD);
    const rows: NameRow[] = list.map((k) => { listed[k] = 1; const p = P[k], layer = LAYERS[inLayer[k]], cell = inCell[k], i = inPos[k]; return { name: p.name, alt: [p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? p.brand : '', p.alt ?? ''].filter(Boolean).join('|') || undefined, at: p.at, cat: p.cat, town: p.town ?? '', q: p.q, state: p.state, imp: p.imp ?? 0, layer, cell, i }; });
    nm.p.push(pre); nm.n.push(all.length);
    nm.len.push(put(gz(encodeShard(rows, catIx, all.length > SHARD ? all.length : 0)), 'nombres'));
  };
  /** Reparte las palabras que empiezan por `pre` según la letra siguiente. */
  function children(from: number, to: number, pre: string): void {
    const d = pre.length;
    let g0 = 0, g1 = 0, a = '', b = '', n = 0, many = 0;
    const flush = () => { if (many) emit(g0, g1, many === 1 ? pre + a : `${pre}~${a}${b}`); many = 0; n = 0; };
    for (let i = from, j = from; i < to; i = j) {
      const ch = sorted[i].slice(0, d + 1);
      for (j = i + 1; j < to && sorted[j].slice(0, d + 1) === ch; ) j++;
      const own = ch.length === d, size = start[j] - start[i];
      // La palabra que es justo el prefijo va sola («kart» frente a «karting»)
      if (own || ch.charCodeAt(d) < 256 || size > FEW) { flush(); emit(i, j, own ? pre + '$' : ch); continue; }
      if (many && n + size > FEW * 2) flush();
      if (!many) { g0 = i; a = ch[d]; }
      g1 = j; b = ch[d]; n += size; many++;
    }
    flush();
  }
  children(0, sorted.length, '');
  // Los que no están en ninguno, por parejas de palabras
  const first: number[] = [];
  LAYERS.reduce((a, l, i) => { first[i] = a; return a + (layers[l]?.id.length ?? 0); }, 0);
  const hidden = function* () { for (let k = 0; k < P.length; k++) if (P[k].name && !listed[k] && inLayer[k] !== 255 && P[k].state !== 'cerrado') yield { names: [P[k].name, ...(P[k].alt?.split('|') ?? [])], cell: first[inLayer[k]] + inCell[k] }; };
  const pairs2 = pairIndex(hidden(), (o) => put(gz(o), 'parejas'), off);
  // Lo más destacado para visitar: importancia, protección y foto; hasta 4.000 por país
  const notable = o.places.filter((p) => p.state !== 'cerrado' && p.name && (p.imp ?? 0) >= 0.12 && /^(tourism|historic|building|natural|waterway|man_made|leisure|bridge|heritage|geological|place:square|amenity:(place_of_worship|theatre|marketplace|fountain|library|arts_centre)|landuse:winter_sports|craft:winery)/.test(p.cat) && !/^(natural:(water|peak)|leisure:(stadium|sports_centre|pitch|marina|golf_course))$/.test(p.cat) || ((p.imp ?? 0) >= 0.45 && /^(natural|leisure):/.test(p.cat)));
  const top = notable.map((p) => ({ p, s: (p.imp ?? 0) + (p.tags?.heritage ? 0.08 : 0) + (p.tags?.image ? 0.06 : 0) + (p.tags?.wikipedia ? 0.04 : 0) })).sort((a, b) => b.s - a.s).slice(0, 4000).map((x) => x.p);
  const tOff = off, x0 = Math.floor(bb[0] * 1e4), y0 = Math.floor(bb[1] * 1e4), tLen = top.length ? put(gz(encodeCell(top, x0, y0, catIx)), 'destacados') : 0;
  const dir: AtlasDir = { v: 1, cc: o.cc, name: o.name, version: o.version, built: new Date().toISOString().slice(0, 10), data: o.data, bbox: bb.map((v) => Math.round(v * 1e4) / 1e4) as AtlasDir['bbox'], n: o.n ?? o.places.length, cats, layers, muni: mLen ? { off: mOff, len: mLen, n: o.munis.length } : undefined, names: nm, ...(pairs2 ? { pairs: pairs2 } : {}), ...(tLen ? { top: { off: tOff, len: tLen, n: top.length, x: x0, y: y0 } } : {}), license: o.license, ...(o.over ? { over: o.over } : {}) };
  const db = gz(dir), head = Buffer.alloc(HEAD);
  head.write('ATLS', 0, 'latin1'); head[4] = 1; head.writeUInt32LE(db.length, 8);
  const fd = fs.openSync(file, 'w');
  fs.writeSync(fd, head); fs.writeSync(fd, db);
  for (const b of blobs) fs.writeSync(fd, b);
  fs.closeSync(fd);
  bySection.directorio = db.length;
  return { dir, bytes: HEAD + db.length + off, bySection };
}
