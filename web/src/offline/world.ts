/**
 * Catálogo mundial de mapas sin conexión (tools/mundo): países publicados, sus zonas y las redes de carreteras
 * que las unen. Solo salen países que de verdad se pueden descargar. Todo se maneja como una descarga por
 * país, región, zona, municipio o corredor, aunque por dentro sean varios ficheros.
 */
import { countryAt } from '../api/world.ts';
import { getJson } from '../api/http.ts';
import { dataUrl, fromOrigin, hosted } from '../api/origin.ts';
import { getPointer, LIVE_BASE, type PackInfo } from '../atlas/live.ts';
import { decodePolyline, pointInPolygon, type BBox, type LngLat } from '../util/geo.ts';
import type { CatalogEntry, CatalogGroup } from './catalog.ts';
import { kvGet, kvSet } from './db.ts';
import type { RegionManifest } from './regions.ts';
import { plainRegion, type Region } from '../search/regions.ts';
import { fold } from '../search/text.ts';
import { signal } from '@preact/signals';

export const WORLD_BASE = dataUrl('mapas/');
type FileRow = [number, number, string];
export interface WorldZone { id: string; n: string; r?: string; b: BBox; p?: string[]; v: string; f: string; files: Record<string, FileRow>; /** índices de trozos: dónde empiezan y cuánto miden */ x?: Record<string, [number, number]>; raw?: number; c: Record<string, number> }
export interface WorldCountry { cc: string; n: string; k: string; v: string; t: number; z: number; b: BBox; f: string; red?: boolean; camion?: { f: string; v: string; size: number; sha256: string; n: number } }
export interface WorldNet { id: string; n: string; b: BBox; v: string; f: string; base: string; files: Record<string, FileRow>; ccs: string[] }
export interface World { v: 2; generado: string; paises: WorldCountry[]; redes: WorldNet[] }
export interface CountryDetail { v: 2; cc: string; n: string; k: string; datos: string; t: number; b: BBox; base: string; zonas: WorldZone[]; red?: WorldZone }

const okId = (s: unknown) => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(s);
const okFiles = (f: any) => f && typeof f === 'object' && Object.entries(f).every(([n, r]: [string, any]) => /^[a-z0-9][a-z0-9._-]{0,63}$/.test(n) && Array.isArray(r) && r[0] >= 0 && r[1] > 0 && /^[0-9a-f]{64}$/i.test(r[2]));
const okBox = (b: any) => Array.isArray(b) && b.length === 4 && b.every(Number.isFinite);
export const validWorld = (j: any): j is World => j?.v === 2 && Array.isArray(j.paises) && j.paises.every((p: any) => /^[A-Z]{2}$/.test(p.cc) && typeof p.n === 'string' && typeof p.f === 'string' && okBox(p.b));
export const validDetail = (j: any): j is CountryDetail => j?.v === 2 && typeof j.base === 'string' && j.base.startsWith('https://') && Array.isArray(j.zonas) && j.zonas.length > 0 && j.zonas.every((z: any) => okId(z.id) && okBox(z.b) && okFiles(z.files));

let mem: { t: number; w: World } | null = null;
/** El catálogo publicado es de un formato que esta versión no entiende: hay que actualizar la app para descargar más. */
export const tooNew = signal(false);
type Loaded = { world: World | null; cached: boolean };
let asking: Promise<Loaded> | null = null;
/** Catálogo: al momento lo guardado y, si es viejo, el nuevo. Lo piden varias partes de una pantalla a la vez: se baja una sola. */
export async function loadWorld(force = false): Promise<Loaded> {
  if (mem && !force && Date.now() - mem.t < 3600e3) return { world: mem.w, cached: false };
  return (asking ??= askWorld().finally(() => { asking = null; }));
}
async function askWorld(): Promise<Loaded> {
  try {
    const w = await fromOrigin(`${WORLD_BASE}mapas.json`, (u) => getJson(u, { timeout: 12000 }));
    tooNew.value = (w?.v ?? 0) > 2;
    if (!validWorld(w)) throw new Error('catálogo');
    mem = { t: Date.now(), w };
    void kvSet('mundo', w);
    return { world: w, cached: false };
  } catch {
    const o = await kvGet<World>('mundo');
    return { world: o && validWorld(o.v) ? o.v : null, cached: true };
  }
}
/** Zonas de un país. La ficha lleva la fecha en el nombre: si no cambia, no se vuelve a pedir. */
export async function loadCountry(p: WorldCountry): Promise<CountryDetail | null> {
  const key = `mundo:${p.f}`, o = await kvGet<CountryDetail>(key);
  if (o && validDetail(o.v)) return o.v;
  const j = await fromOrigin(WORLD_BASE + p.f, (u) => getJson(u, { timeout: 20000 })).catch(() => null);
  if (!validDetail(j)) return null;
  void kvSet(key, j);
  return j;
}

/** Contorno aproximado (1 km) de una zona. */
const cache = new Map<string, LngLat[][]>();
const ringsOf = (z: { p?: string[] }) => { const k = z.p![0]; let r = cache.get(k); if (!r) { r = z.p!.map((s) => decodePolyline(s, 2)); if (cache.size > 400) cache.clear(); cache.set(k, r); } return r; };
export function zoneHas(z: { p?: string[]; b: BBox }, at: LngLat): boolean {
  if (at[0] < z.b[0] || at[0] > z.b[2] || at[1] < z.b[1] || at[1] > z.b[3]) return false;
  return !z.p?.length || pointInPolygon(at, ringsOf(z));
}
/** Metros hasta la zona (0 si está dentro). Las vecinas comparten un margen de unos 3 km. */
export function zoneGap(z: { p?: string[]; b: BBox }, at: LngLat): number {
  if (zoneHas(z, at)) return 0;
  const k = Math.cos((at[1] * Math.PI) / 180) * 111320, box: LngLat[] = [[z.b[0], z.b[1]], [z.b[2], z.b[1]], [z.b[2], z.b[3]], [z.b[0], z.b[3]], [z.b[0], z.b[1]]];
  let best = Infinity;
  for (const r of z.p?.length ? ringsOf(z) : [box]) for (let i = 1; i < r.length; i++) {
    const ax = (r[i - 1][0] - at[0]) * k, ay = (r[i - 1][1] - at[1]) * 111320, vx = (r[i][0] - r[i - 1][0]) * k, vy = (r[i][1] - r[i - 1][1]) * 111320, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / l)) : 0;
    best = Math.min(best, Math.hypot(ax + t * vx, ay + t * vy));
  }
  return best;
}

// --- de la ficha a lo que entiende el gestor de descargas ----------------------------------------------------------------

/** `only`: solo esos ficheros (rutas y búsqueda, cuando el mapa es el de un municipio). */
function entry(z: WorldZone, d: Pick<CountryDetail, 'cc' | 'base' | 'n'>, kind: string, only?: RegExp): CatalogEntry {
  const files = Object.fromEntries(Object.entries(z.files).filter(([n]) => !only || only.test(n)).map(([n, [off, size, sha256]]) => [n, { size, sha256, off, url: hosted(d.base + z.f), ...(z.x?.[n] ? { idx: { url: hosted(d.base + z.f), off: z.x[n][0], size: z.x[n][1] } } : {}) }]));
  const manifest: RegionManifest = { format: 1, id: z.id, name: z.n, kind, version: z.v, bbox: z.b, modes: ['car', 'moto', 'bike', 'foot', 'truck'], counts: z.c, files, attribution: '© colaboradores de OpenStreetMap (ODbL)', cc: d.cc, ...(z.r ? { region: z.r } : {}), ...(z.p ? { outline: z.p } : {}) };
  return { id: z.id, name: z.n, kind, version: z.v, bbox: z.b, base: d.base, files, manifest };
}
/** Lugares de un país para usar sin conexión; se actualizan aparte de los mapas. Si solo hay cambios desde el entero, al actualizar baja solo ese fichero. */
export function placesEntry(cc: string, name: string, p: PackInfo, b: BBox): CatalogEntry {
  const files = { 'lugares.atl': { size: p.size, sha256: p.sha256, url: hosted(LIVE_BASE + p.f), ...(p.x ? { idx: { url: hosted(`${LIVE_BASE}${p.f}.idx`), off: 0, size: p.x } } : {}) }, ...(p.mas ? { 'cambios.atl': { size: p.mas.size, sha256: p.mas.sha256, url: hosted(LIVE_BASE + p.mas.f) } } : {}) }, id = `lugares-${cc.toLowerCase()}`;
  return { id, name: `Lugares de ${name}`, kind: 'lugares', version: p.v, bbox: b, base: LIVE_BASE, files, manifest: { format: 1, id, name: `Lugares de ${name}`, kind: 'lugares', version: p.v, bbox: b, modes: [], counts: { places: p.n }, files, attribution: '© colaboradores de OpenStreetMap (ODbL), Overture Maps Foundation y registros oficiales', cc } };
}
export interface Offer { group: CatalogGroup; entries: CatalogEntry[] }
/**
 * Una descarga: el país entero (sin `zones`) o unas zonas suyas, con las carreteras principales y, si se
 * quiere, los lugares del país.
 */
export async function offer(d: CountryDetail, zones?: WorldZone[], o: { places?: boolean; name?: string; id?: string; routing?: boolean } = {}): Promise<Offer> {
  const zs = zones ?? d.zonas, entries = zs.map((z) => entry(z, d, 'zona', o.routing ? /routing|search/ : undefined));
  if (d.red && d.zonas.length > 1) entries.push(entry(d.red, d, 'red'));
  if (o.places !== false) { const p = (await getPointer())?.paises[d.cc]; if (p) entries.push(placesEntry(d.cc, d.n, p, d.b)); }
  const box = zs.reduce<BBox>((b, z) => [Math.min(b[0], z.b[0]), Math.min(b[1], z.b[1]), Math.max(b[2], z.b[2]), Math.max(b[3], z.b[3])], [180, 90, -180, -90]);
  const name = o.name ?? (zones ? (zones.length === 1 ? zones[0].n : `${zones.length} zonas de ${d.n}`) : d.n);
  return { group: { id: o.id ?? (zones ? `zonas-${d.cc.toLowerCase()}-${zones.map((z) => z.id).join('').length}-${zones.length === 1 ? zones[0].id : zones.length}` : `pais-${d.cc.toLowerCase()}`), name, kind: zones ? 'zona' : 'pais', bbox: box, members: entries.map((e) => e.id) }, entries };
}
/** Red de carreteras que une países. */
/** La red internacional más pequeña que une todos esos países. */
export const netFor = (w: World, ccs: string[]): WorldNet | undefined => w.redes.filter((n) => ccs.every((c) => n.ccs.includes(c))).sort((a, b) => a.files['routing.bin.gz'][1] - b.files['routing.bin.gz'][1])[0];
export const netEntry = (n: WorldNet): CatalogEntry => { const e = entry({ id: n.id, n: n.n, b: n.b, v: n.v, f: n.f, files: n.files, c: {} }, { cc: '', base: n.base, n: n.n }, 'red'); return { ...e, manifest: { ...e.manifest, ccs: n.ccs } }; };

/** Lo que hay publicado hoy de algo que se estaba bajando, por su identificador: una zona, una red de carreteras o los lugares de un país. */
export async function published(id: string): Promise<CatalogEntry | null> {
  const places = /^lugares-([a-z]{2})$/.exec(id)?.[1].toUpperCase();
  if (places) { const p = (await getPointer(true))?.paises[places], own = (await loadWorld()).world?.paises.find((c) => c.cc === places); return p ? placesEntry(places, own?.n ?? places, p, own?.b ?? [-180, -90, 180, 90]) : null; }
  const { world } = await loadWorld(true), net = world?.redes.find((n) => n.id === id), c = world?.paises.find((p) => p.cc.toLowerCase() === id.slice(0, 2) && id[2] === '-');
  if (net) return netEntry(net);
  const d = c && (await loadCountry(c));
  return d ? (await offer(d, undefined, { places: false })).entries.find((e) => e.id === id) ?? null : null;
}

/** Regiones de un país (agrupan zonas): comunidades de España, estados alemanes partidos en dos… */
export function regionsOf(d: CountryDetail): { name: string; zones: WorldZone[]; bytes: number }[] {
  const m = new Map<string, WorldZone[]>();
  for (const z of d.zonas) (m.get(z.r || z.n) ?? m.set(z.r || z.n, []).get(z.r || z.n)!).push(z);
  return [...m].map(([name, zones]) => ({ name, zones, bytes: zones.reduce((s, z) => s + sizeOf(z), 0) })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
/**
 * Zonas que hacen falta para tener una región entera («Castilla y León», «Toscana», «provincia de León»). Primero por su nombre: la zona
 * lleva el de la región, o el de dos que van juntas. Si el país se ha repartido de otra forma, por dónde caen sus poblaciones.
 */
export function zonesOfRegion(d: CountryDetail, r: Region, towns: LngLat[]): WorldZone[] {
  const names = new Set([r.name, ...(r.parts?.length === 1 || r.box ? r.parts ?? [] : [])].flatMap((n) => [fold(n), plainRegion(n)]));
  const same = (s?: string) => !!s && (names.has(fold(s)) || s.replace(/ y alrededores$/, '').split(' y ').some((x) => names.has(plainRegion(x.replace(/( (norte|sur|este|oeste))+$/, '')))));
  const byRegion = d.zonas.filter((z) => same(z.r));
  if (byRegion.length) return byRegion;
  const byName = d.zonas.filter((z) => same(z.n));
  if (byName.length) return byName;
  const n = new Map<WorldZone, number>();
  for (const t of towns) { const z = d.zonas.find((x) => zoneHas(x, t)); if (z) n.set(z, (n.get(z) ?? 0) + 1); }
  // Un recuadro se mete en las regiones de al lado: cuentan las zonas con una parte apreciable de las poblaciones
  const all = [...n.values()].reduce((a, b) => a + b, 0);
  return [...n].filter(([, k]) => k >= all * 0.2).map(([z]) => z);
}
export const sizeOf = (z: WorldZone) => Object.values(z.files).reduce((s, f) => s + f[1], 0);
/**
 * País publicado y zona de un punto. El contorno va a grandes rasgos y no recoge todos los islotes (Miami Beach, Patmos): si no lo tiene
 * ninguna, vale la más cercana de las que lo abarcan con su recuadro.
 */
export async function zoneAt(at: LngLat): Promise<{ country: WorldCountry; detail: CountryDetail; zone: WorldZone } | null> {
  const { world } = await loadWorld(), own = countryAt(at);
  let near: { gap: number; z: { country: WorldCountry; detail: CountryDetail; zone: WorldZone } | null } = { gap: 60000, z: null };
  // Primero, el país donde cae el punto: el recuadro de Francia, con ultramar, abarca León
  for (const c of (world?.paises ?? []).filter((p) => at[0] >= p.b[0] && at[0] <= p.b[2] && at[1] >= p.b[1] && at[1] <= p.b[3]).sort((a, b) => Number(b.cc === own) - Number(a.cc === own) || (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]) - (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]))) {
    const d = await loadCountry(c), z = d?.zonas.filter((x) => zoneHas(x, at)).sort((a, b) => (a.b[2] - a.b[0]) - (b.b[2] - b.b[0]))[0];
    if (d && z) return { country: c, detail: d, zone: z };
    for (const x of z || !d ? [] : d.zonas) if (at[0] >= x.b[0] && at[0] <= x.b[2] && at[1] >= x.b[1] && at[1] <= x.b[3]) { const gap = zoneGap(x, at); if (gap < near.gap) near = { gap, z: { country: c, detail: d!, zone: x } }; }
  }
  return near.z;
}
/**
 * Zonas que entran en lo que se ve del mapa, de cualquier país publicado. Se mira por puntos repartidos por todo el recuadro: con las cuatro
 * esquinas y el centro, lo de en medio se quedaba sin mapa (de León salían Asturias y Valladolid, pero no Zamora ni Palencia).
 */
export async function zonesIn(b: BBox): Promise<{ detail: CountryDetail; zone: WorldZone }[]> {
  const out = new Map<string, { detail: CountryDetail; zone: WorldZone }>(), N = 24, mid: LngLat = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], pts: LngLat[] = [mid];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) pts.push([b[0] + ((b[2] - b[0]) * i) / N, b[1] + ((b[3] - b[1]) * j) / N]);
  for (const p of pts) {
    // Las zonas de un país se solapan un poco y vale cualquiera; la del país de al lado llega hasta aquí, pero solo trae lo suyo
    const own = countryAt(p);
    if (!own || [...out.values()].some((x) => x.detail.cc === own && zoneHas(x.zone, p))) continue;
    const z = await zoneAt(p);
    if (z && zoneHas(z.zone, p)) out.set(z.zone.id, z);
  }
  // Solo mar o un islote que no sale en los contornos: la zona más cercana
  if (!out.size) for (const p of [mid, pts[1], pts[N + 1], pts[pts.length - N - 1], pts[pts.length - 1]]) { const z = await zoneAt(p); if (z) out.set(z.zone.id, z); }
  return [...out.values()];
}
/** Zonas por las que pasa una línea (corredor de una ruta), de cualquier país publicado. */
export async function zonesAlong(coords: LngLat[]): Promise<{ detail: CountryDetail; zone: WorldZone }[]> {
  const out = new Map<string, { detail: CountryDetail; zone: WorldZone }>();
  let last: { detail: CountryDetail; zone: WorldZone } | null = null;
  for (let i = 0; i < coords.length; i += Math.max(1, Math.floor(coords.length / 400))) {
    if (last && zoneHas(last.zone, coords[i])) continue;
    const z = await zoneAt(coords[i]);
    if (z) { last = z; out.set(z.zone.id, z); }
  }
  return [...out.values()];
}
