/**
 * Qué se puede descargar:
 *  - Paquetes de región (rutas y búsqueda sin conexión, y a veces el mapa) publicados en un catálogo:
 *    los genera tools/regiones y los publica el flujo de GitHub «Regiones» (ver docs/mapas-mundiales.md).
 *  - El mapa de cualquier comunidad, provincia, municipio, zona visible o corredor de una ruta, desde
 *    OpenFreeMap, que permite descargas sin conexión de hasta 3.000 teselas y 50 MB cada una, con 4
 *    peticiones a la vez como mucho y empezadas por la persona: una zona grande se divide en partes.
 */
import { dataUrl } from '../api/origin.ts';
import { getJson } from '../api/http.ts';
import { kvGet, kvSet } from './db.ts';
import { words } from './geocoder.ts';
import type { RegionManifest } from './regions.ts';

export type BBox = [number, number, number, number];
type P = [number, number];

export interface CatalogEntry {
  id: string;
  name: string;
  kind: string;
  version: string;
  bbox: BBox;
  base: string;
  /** `url` y `off`: el trozo de un fichero mayor (mapas mundiales); sin ellos, `base` + nombre */
  /** `idx`: índice de trozos, para que una actualización baje solo lo que ha cambiado (Deltas.java) */
  files: Record<string, { size: number; sha256: string; url?: string; off?: number; idx?: { url: string; off: number; size: number } }>;
  manifest: RegionManifest;
}

/** Grupo que se descarga de una vez: una comunidad (mapa, provincias y red principal) o España. */
export interface CatalogGroup {
  id: string;
  name: string;
  kind: string;
  bbox: BBox;
  members: string[];
  /** Lo que debería estar y aún no se ha publicado (nombres de provincias o «mapa de …») */
  missing?: string[];
}

export function validGroup(g: any): g is CatalogGroup {
  return g && typeof g.id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(g.id) && typeof g.name === 'string' && Array.isArray(g.bbox) && g.bbox.length === 4 && g.bbox.every(Number.isFinite) && Array.isArray(g.members) && g.members.every((m: unknown) => typeof m === 'string') && (g.missing === undefined || (Array.isArray(g.missing) && g.missing.every((m: unknown) => typeof m === 'string')));
}

/** Catálogos por orden: el del flujo de publicación de regiones y el de la región de prueba del repositorio. */
export const CATALOGS = [
  dataUrl('regiones/catalogo.json'),
  'https://raw.githubusercontent.com/TsCesar/Atajo/develop/v2.0/regiones/catalogo.json',
];

export function validEntry(e: any): e is CatalogEntry {
  return (
    e && typeof e.id === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(e.id) && typeof e.name === 'string' &&
    Array.isArray(e.bbox) && e.bbox.length === 4 && e.bbox.every(Number.isFinite) &&
    typeof e.base === 'string' && e.base.startsWith('https://') && e.files && typeof e.files === 'object' &&
    Object.entries(e.files).every(([n, f]: [string, any]) => /^[a-z0-9][a-z0-9._-]{0,63}$/.test(n) && f.size > 0 && /^[0-9a-f]{64}$/i.test(f.sha256)) &&
    e.manifest && e.manifest.id === e.id && e.manifest.format === 1
  );
}

/** Lee los catálogos (y guarda el último bueno para cuando no hay conexión). Un catálogo caído no impide el resto. */
export async function loadCatalog(urls = CATALOGS): Promise<{ entries: CatalogEntry[]; groups: CatalogGroup[]; failed: number; cached: boolean }> {
  const res = await Promise.allSettled(urls.map((u) => getJson(u, { timeout: 12000 })));
  const byId = new Map<string, CatalogEntry>();
  const groups = new Map<string, CatalogGroup>();
  let failed = 0;
  for (const r of res) {
    if (r.status !== 'fulfilled' || r.value?.v !== 1 || !Array.isArray(r.value.regions)) { failed++; continue; }
    for (const e of r.value.regions) if (validEntry(e) && (!byId.has(e.id) || (byId.get(e.id)!.version ?? '') < (e.version ?? ''))) byId.set(e.id, e);
    for (const g of Array.isArray(r.value.groups) ? r.value.groups : []) if (validGroup(g) && !groups.has(g.id)) groups.set(g.id, g);
  }
  if (byId.size) {
    const entries = [...byId.values()];
    // Un grupo solo con lo que de verdad está publicado
    const gs = [...groups.values()].map((g) => ({ ...g, members: g.members.filter((m) => byId.has(m)) })).filter((g) => g.members.length);
    kvSet('catalogo', entries);
    kvSet('catalogo-grupos', gs);
    return { entries, groups: gs, failed, cached: false };
  }
  const old = await kvGet<CatalogEntry[]>('catalogo'), oldG = await kvGet<CatalogGroup[]>('catalogo-grupos');
  return { entries: old?.v ?? [], groups: oldG?.v ?? [], failed, cached: !!old };
}

/** Tamaño de un grupo (lo que falta por bajar, si se pasa lo instalado). */
export function groupSize(g: CatalogGroup, entries: CatalogEntry[], have: { id: string; version: string | null }[] = []): { total: number; missing: number; parts: number } {
  let total = 0, missing = 0, parts = 0;
  for (const id of g.members) {
    const e = entries.find((x) => x.id === id);
    if (!e) continue;
    const size = Object.values(e.files).reduce((s, f) => s + f.size, 0);
    total += size;
    parts++;
    const h = have.find((x) => x.id === id);
    if (!h || (h.version ?? '') < (e.version ?? '')) missing += size;
  }
  return { total, missing, parts };
}

// --- zonas de España ---------------------------------------------------------------------------------

export interface Zone { id: string; name: string; kind: 'Comunidad' | 'Provincia' | 'Municipio' | 'Zona'; box: BBox; parent?: string }
let spain: Promise<Zone[]> | null = null;

export function spainZones(): Promise<Zone[]> {
  return (spain ??= fetch('regiones-es.json')
    .then((r) => r.json())
    .then((j) => {
      const ccaa = new Map<string, string>((j.comunidades as any[]).map((c) => [c[0], c[1]]));
      const prov = new Map<string, string>((j.provincias as any[]).map((p) => [p[0], p[1]]));
      return [
        ...(j.comunidades as any[]).map((c): Zone => ({ id: `ccaa:${c[0]}`, name: c[1], kind: 'Comunidad', box: c.slice(2, 6) as BBox })),
        ...(j.provincias as any[]).map((p): Zone => ({ id: `prov:${p[0]}`, name: p[1], kind: 'Provincia', box: p.slice(3, 7) as BBox, parent: ccaa.get(p[2]) })),
        ...(j.municipios as any[]).map((m): Zone => ({ id: `mun:${m[0]}`, name: m[1], kind: 'Municipio', box: m.slice(2, 6) as BBox, parent: prov.get(String(m[0]).slice(0, 2)) })),
      ];
    })
    .catch((e) => {
      spain = null;
      throw e;
    }));
}

const ORDER = { Comunidad: 0, Provincia: 1, Municipio: 2, Zona: 3 };
export function searchZones(all: Zone[], q: string, limit = 12): Zone[] {
  const w = words(q);
  if (!w.length) return [];
  const hits: { z: Zone; s: number }[] = [];
  for (const z of all) {
    const t = words(z.name);
    let s = 0;
    for (const x of w) {
      const m = t.some((y) => y === x) ? 3 : t.some((y) => y.startsWith(x)) ? 2 : 0;
      if (!m) { s = 0; break; }
      s += m;
    }
    if (s) hits.push({ z, s: s * 10 - ORDER[z.kind] * 2 - (words(z.name).length - w.length) });
  }
  return hits.sort((a, b) => b.s - a.s).slice(0, limit).map((h) => h.z);
}

const inside = (b: BBox, p: P) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const areaOf = (b: BBox) => (b[2] - b[0]) * (b[3] - b[1]);
/** Municipio y provincia en los que está un punto (por recuadro: el más pequeño que lo contiene). */
export function zonesAt(all: Zone[], p: P): Zone[] {
  const pick = (k: Zone['kind']) => all.filter((z) => z.kind === k && inside(z.box, p)).sort((a, b) => areaOf(a.box) - areaOf(b.box))[0];
  return [pick('Municipio'), pick('Provincia')].filter(Boolean) as Zone[];
}

// --- partes de la descarga del mapa -------------------------------------------------------------------

export const MAX_TILES = 3000;
/** Máximo de OpenFreeMap por descarga (50 MB); se planifica con margen y se para al llegar al tope. */
export const MAX_BYTES = 50e6;
export const TILE_BYTES = 24000;
export const MIN_Z = 4, MAX_Z = 14;

const tx = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const ty = (lat: number, z: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z);
};

export function tileCount(b: BBox, minZ = MIN_Z, maxZ = MAX_Z): number {
  let n = 0;
  for (let z = minZ; z <= maxZ; z++) n += (tx(b[2], z) - tx(b[0], z) + 1) * (ty(b[1], z) - ty(b[3], z) + 1);
  return n;
}

export function tilesOf(b: BBox, minZ = MIN_Z, maxZ = MAX_Z): string[] {
  const out: string[] = [];
  for (let z = minZ; z <= maxZ; z++)
    for (let x = tx(b[0], z); x <= tx(b[2], z); x++) for (let y = ty(b[3], z); y <= ty(b[1], z); y++) out.push(`${z}/${x}/${y}`);
  return out;
}

/**
 * Divide una zona en partes que cumplen las condiciones de OpenFreeMap. Las teselas de poco zoom se
 * repiten en las partes que las comparten, pero solo se descargan una vez (las ya guardadas se saltan).
 */
export function planParts(b: BBox, maxTiles = MAX_TILES, maxBytes = MAX_BYTES * 0.9): BBox[] {
  const fits = (x: BBox) => { const n = tileCount(x); return n <= maxTiles && n * TILE_BYTES <= maxBytes; };
  const out: BBox[] = [];
  const split = (x: BBox, depth: number) => {
    if (fits(x) || depth > 12) return void out.push(x);
    const k = Math.cos((((x[1] + x[3]) / 2) * Math.PI) / 180);
    if ((x[2] - x[0]) * k >= x[3] - x[1]) {
      const m = (x[0] + x[2]) / 2;
      split([x[0], x[1], m, x[3]], depth + 1);
      split([m, x[1], x[2], x[3]], depth + 1);
    } else {
      const m = (x[1] + x[3]) / 2;
      split([x[0], x[1], x[2], m], depth + 1);
      split([x[0], m, x[2], x[3]], depth + 1);
    }
  };
  split(b, 0);
  return out;
}

/** Trocea una lista de teselas (el corredor de una ruta) en partes de tamaño permitido. */
export function chunk<T>(list: T[], max = MAX_TILES): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += max) out.push(list.slice(i, i + max));
  return out;
}
