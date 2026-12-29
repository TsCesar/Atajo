/**
 * Atajo Live Places, formato de los paquetes de lugares (.atl). Un fichero por país: lo generan los
 * flujos de tools/atlas y lo leen igual la app en línea (por rangos, solo los trozos que hacen falta) y
 * sin conexión (el mismo fichero descargado). No depende del teléfono: lo usan también las herramientas.
 *
 *   0  «ATLS»   4  versión (1)   8  longitud del directorio (uint32 LE)   12  directorio (JSON gzip)
 *   …  trozos gzip, en el orden del directorio: celdas de cada capa, tabla de municipios e índice de nombres
 *
 * «senderos» repite las rutas a pie de «turismo» con su trazado. Va la última: el índice de nombres apunta a la capa por su número.
 * Capas: los lugares se reparten por tipo (servicios, comida, tiendas…), cada una con su rejilla
 * (quadtree). Buscar farmacias no obliga a bajar los bares.
 */
import { msg } from '../i18n/index.ts';
import type { LngLat } from '../util/geo.ts';
import type { PairDir } from './pairs.ts';

export const LAYERS = ['servicios', 'comida', 'alojamiento', 'tiendas', 'turismo', 'empresas', 'poblaciones', 'camion', 'senderos'] as const;
export type Layer = (typeof LAYERS)[number];

/** Estado de un lugar según lo que dicen las fuentes y cuándo lo dicen. */
export const STATE = { unico: 0, confirmado: 1, cerrado: 2, temporal: 3, contradictorio: 4, antiguo: 5 } as const;
export type PlaceState = keyof typeof STATE;
export const STATE_NAMES = Object.keys(STATE) as PlaceState[];

/** De dónde sale cada dato (bits). La app no lo enseña en la ficha: está en el diagnóstico y en la documentación. */
export const SRC = { osm: 1, meta: 2, microsoft: 4, foursquare: 8, alltheplaces: 16, brightquery: 32, otras: 64, oficial: 128, wikidata: 256 } as const;

export interface LayerDir {
  /** celdas: identificador del quadtree, recuadro (grados × 1e4), lugares y bytes de cada una */
  id: string[];
  box: number[];
  n: number[];
  len: number[];
  /** dónde empieza la primera (desde el inicio de los trozos) */
  off: number;
}
export interface AtlasDir {
  v: 1;
  cc: string;
  name: string;
  /** versión del paquete (AAAA-MM-DD, con sufijo si hay varias el mismo día) */
  version: string;
  built: string;
  /** fecha de los datos de cada fuente */
  data: Record<string, string>;
  /** recuadro del país (o de la zona del paquete) */
  bbox: [number, number, number, number];
  n: number;
  /** tipos: «amenity:pharmacy» (OpenStreetMap) o la categoría de Overture */
  cats: string[];
  layers: Partial<Record<Layer, LayerDir>>;
  /** municipios: trozo aparte */
  muni?: { off: number; len: number; n: number };
  /** índice de nombres: prefijos (al oído) ordenados, lugares y bytes de cada trozo */
  names?: { p: string[]; n: number[]; len: number[]; off: number };
  /** celdas de los que no caben en el índice de nombres, por parejas de palabras (pairs.ts). Las celdas van numeradas seguidas, capa por capa */
  pairs?: PairDir;
  /** los sitios para visitar más conocidos del país, de más a menos */
  top?: { off: number; len: number; n: number; x: number; y: number };
  license: string;
}
/** Municipio: identificador, nombre, provincia o región, recuadro y número de lugares. */
export interface MuniRow {
  id: number;
  name: string;
  region: string;
  box: [number, number, number, number];
  n: number;
  /** el nombre oficial, si es otro: «Lérida» es Lleida; «Orense», Ourense */
  alt?: string;
}

export interface AtlasPlace {
  /** estable entre versiones: «n123» (OpenStreetMap), «g…» (huella del identificador de Overture), «q42» (Wikidata) */
  id: string;
  name: string;
  at: LngLat;
  cat: string;
  /** fiabilidad 0-100 */
  q: number;
  state: PlaceState;
  /** último dato que lo respalda, AAAAMM (0 si no se sabe) */
  date: number;
  src: number;
  addr?: string;
  town?: string;
  muni?: number;
  pc?: string;
  phone?: string;
  web?: string;
  hours?: string;
  brand?: string;
  /** otros nombres (en otros idiomas, oficial, antiguo); si `name` está en otro alfabeto, el primero es el que se enseña */
  alt?: string;
  /** lo conocido que es, 0-1 (enlaces de Wikidata) */
  imp?: number;
  wd?: string;
  tags?: Record<string, string>;
  /** AAAAMM en que apareció por primera vez en los datos (solo si es reciente) */
  since?: number;
  /** palabras del nombre ya normalizadas (se calculan una vez) */
  t?: string[];
}
/** Entrada del índice de nombres: lo justo para ordenar y para ir a buscar la ficha completa. */
export interface NameRow {
  name: string;
  alt?: string;
  at: LngLat;
  cat: string;
  town: string;
  q: number;
  state: PlaceState;
  imp: number;
  layer: Layer;
  cell: number;
  i: number;
}

export const HEAD = 12;
export class AtlasError extends Error {}

export function headOf(b: Uint8Array): number {
  if (b.length < HEAD || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'ATLS') throw new AtlasError(msg('format.no_es_un_paquete_de_lugares'));
  if (b[4] !== 1) throw new AtlasError(msg('format.version_del_paquete_de_lugares_hace', { b: b[4] }));
  return new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(8, true);
}

// --- columnas ----------------------------------------------------------------------------------------------
// Cada celda es JSON por columnas: se comprime mejor que por filas. Una columna vacía no se guarda; una con
// pocos valores va como {i: posiciones (diferencias), v: valores}.

type Col = unknown[] | { i: number[]; v: unknown[] };
export function pack(vals: unknown[]): Col | undefined {
  const at: number[] = [];
  vals.forEach((v, i) => { if (v !== undefined && v !== null && v !== '' && v !== 0) at.push(i); });
  if (!at.length) return undefined;
  if (at.length * 2 < vals.length) return { i: at.map((x, k) => (k ? x - at[k - 1] : x)), v: at.map((i) => vals[i]) };
  return vals.map((v) => (v === undefined || v === '' ? null : v));
}
export function unpack(c: Col | undefined, n: number): any[] {
  if (!c) return new Array(n);
  if (Array.isArray(c)) return c;
  const out = new Array(n);
  let at = 0;
  c.i.forEach((d, k) => { at += d; out[at] = c.v[k]; });
  return out;
}

export interface CellJson { n: string[]; x: number[]; y: number[]; c: number[]; id: string[]; T?: string[]; M?: number[]; [k: string]: unknown }

/** Celda → JSON por columnas. `x0,y0`: esquina suroeste (grados × 1e4). */
export function encodeCell(l: AtlasPlace[], x0: number, y0: number, catIx: Map<string, number>): CellJson {
  const towns = [...new Set(l.map((p) => `${p.town ?? ''}|${p.muni ?? 0}`))], tix = new Map(towns.map((t, i) => [t, i]));
  const X = Math.round(x0 * 10), Y = Math.round(y0 * 10);
  return JSON.parse(JSON.stringify({
    n: l.map((p) => p.name), x: l.map((p) => Math.round(p.at[0] * 1e5) - X), y: l.map((p) => Math.round(p.at[1] * 1e5) - Y),
    c: l.map((p) => catIx.get(p.cat) ?? 0), id: l.map((p) => p.id),
    T: towns.map((t) => t.slice(0, t.lastIndexOf('|'))), M: towns.map((t) => +t.slice(t.lastIndexOf('|') + 1)), m: l.map((p) => tix.get(`${p.town ?? ''}|${p.muni ?? 0}`)!),
    q: pack(l.map((p) => p.q)), s: pack(l.map((p) => STATE[p.state])), d: pack(l.map((p) => p.date)), f: pack(l.map((p) => p.src)),
    a: pack(l.map((p) => p.addr)), pc: pack(l.map((p) => p.pc)), p: pack(l.map((p) => p.phone)), w: pack(l.map((p) => p.web)), h: pack(l.map((p) => p.hours)),
    b: pack(l.map((p) => p.brand)), o: pack(l.map((p) => p.alt)), i: pack(l.map((p) => (p.imp ? Math.round(p.imp * 100) : 0))), wd: pack(l.map((p) => p.wd)),
    t: pack(l.map((p) => (p.tags && Object.keys(p.tags).length ? p.tags : null))), e: pack(l.map((p) => p.since)),
  }));
}

export function decodeCell(j: CellJson, x0: number, y0: number, cats: string[]): AtlasPlace[] {
  const N = j?.n?.length ?? 0;
  if (!Array.isArray(j?.n) || !Array.isArray(j.x) || !Array.isArray(j.y) || !Array.isArray(j.c) || !Array.isArray(j.id) || j.x.length !== N || j.y.length !== N || j.c.length !== N || j.id.length !== N) throw new AtlasError(msg('format.celda_danada'));
  const X = Math.round(x0 * 10), Y = Math.round(y0 * 10), u = (k: string) => unpack(j[k] as Col, N);
  const q = u('q'), s = u('s'), d = u('d'), f = u('f'), a = u('a'), pc = u('pc'), p = u('p'), w = u('w'), h = u('h'), b = u('b'), o = u('o'), i = u('i'), wd = u('wd'), t = u('t'), e = u('e'), m = j.m as number[];
  const out: AtlasPlace[] = new Array(N);
  for (let k = 0; k < N; k++) {
    const r: AtlasPlace = { id: j.id[k], name: j.n[k], at: [(j.x[k] + X) / 1e5, (j.y[k] + Y) / 1e5], cat: cats[j.c[k]] ?? '', q: q[k] || 0, state: STATE_NAMES[s[k] || 0] ?? 'unico', date: d[k] || 0, src: f[k] || 0 };
    const tn = m?.[k];
    if (tn !== undefined) { if (j.T?.[tn]) r.town = j.T[tn]; if (j.M?.[tn]) r.muni = j.M[tn]; }
    if (a[k]) r.addr = a[k];
    if (pc[k]) r.pc = pc[k];
    if (p[k]) r.phone = p[k];
    if (w[k]) r.web = w[k];
    if (h[k]) r.hours = h[k];
    if (b[k]) r.brand = b[k];
    if (o[k]) r.alt = o[k];
    if (i[k]) r.imp = i[k] / 100;
    if (wd[k]) r.wd = wd[k];
    if (t[k]) r.tags = t[k];
    if (e[k]) r.since = e[k];
    out[k] = r;
  }
  return out;
}

export interface ShardJson { n: string[]; x: number[]; y: number[]; c: number[]; T: string[]; m: number[]; L: number[]; r: number[]; j: number[]; tr?: number; [k: string]: unknown }
export function encodeShard(l: NameRow[], catIx: Map<string, number>, truncated = 0): ShardJson {
  const towns = [...new Set(l.map((p) => p.town))], tix = new Map(towns.map((t, i) => [t, i]));
  return JSON.parse(JSON.stringify({
    n: l.map((p) => p.name), x: l.map((p) => Math.round(p.at[0] * 1e4)), y: l.map((p) => Math.round(p.at[1] * 1e4)), c: l.map((p) => catIx.get(p.cat) ?? 0),
    T: towns, m: l.map((p) => tix.get(p.town)!), L: l.map((p) => LAYERS.indexOf(p.layer)), r: l.map((p) => p.cell), j: l.map((p) => p.i),
    q: pack(l.map((p) => p.q)), s: pack(l.map((p) => STATE[p.state])), i: pack(l.map((p) => Math.round(p.imp * 100))), o: pack(l.map((p) => p.alt)), tr: truncated || undefined,
  }));
}
export function decodeShard(j: ShardJson, cats: string[]): NameRow[] {
  const N = j?.n?.length ?? 0;
  if (!Array.isArray(j?.n) || [j.x, j.y, j.c, j.m, j.L, j.r, j.j].some((a) => !Array.isArray(a) || a.length !== N)) throw new AtlasError(msg('format.indice_de_nombres_danado'));
  const q = unpack(j.q as Col, N), s = unpack(j.s as Col, N), i = unpack(j.i as Col, N), o = unpack(j.o as Col, N);
  return j.n.map((name, k) => ({
    name, at: [j.x[k] / 1e4, j.y[k] / 1e4] as LngLat, cat: cats[j.c[k]] ?? '', town: j.T[j.m[k]] ?? '', q: q[k] || 0, state: STATE_NAMES[s[k] || 0] ?? 'unico',
    imp: (i[k] || 0) / 100, layer: LAYERS[j.L[k]] ?? 'empresas', cell: j.r[k], i: j.j[k], ...(o[k] ? { alt: o[k] as string } : {}),
  }));
}
