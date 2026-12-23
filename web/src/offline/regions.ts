/**
 * Regiones descargadas para usar sin conexión: cuáles hay, cuál cubre una ruta y sus motores.
 *
 * En Android los ficheros viven en el almacenamiento de la app y la WebView los pide como
 * `regiones/<id>/<fichero>` (MainActivity los sirve, descomprimiendo los .gz). Solo se mantiene
 * cargada en memoria una región a la vez.
 */
import { enabled } from '../state/features.ts';
import { signal } from '@preact/signals';
import { setOfflineRouting, type RouteRequest } from '../api/routing.ts';
import { setOfflineSearch } from '../api/search.ts';
import { host, on } from '../native/bridge.ts';
import type { Place } from '../types.ts';
import { parseGraph, type Graph } from './graph.ts';
import { parseIndex, poisNear, reverseOffline, searchOffline, type OfflineIndex } from './geocoder.ts';
import { OfflineRouteError, routeOffline, snap } from './router.ts';
import { provinceAt } from '../api/spain.ts';
import { provinceSlug } from './espana.ts';
import { closeMaps } from './pmtiles.ts';

type P = [number, number];

export interface RegionFile { size: number; raw?: number; sha256: string }
export interface RegionManifest {
  format: number;
  id: string;
  name: string;
  kind: string;
  version: string | null;
  built?: string;
  bbox: [number, number, number, number];
  modes: string[];
  counts: Record<string, number>;
  files: Record<string, RegionFile>;
  attribution: string;
  /** bytes ocupados en el teléfono */
  disk?: number;
}

export const installed = signal<RegionManifest[]>([]);
/** Para el navegador y las pruebas: regiones que se sirven desde la propia web */
let webRegions: RegionManifest[] = [];

export async function refreshRegions(): Promise<RegionManifest[]> {
  let list: RegionManifest[] = webRegions;
  if (host?.regions) {
    try {
      list = JSON.parse(host.regions());
    } catch {
      list = [];
    }
  }
  installed.value = list.filter((r) => r && r.format === 1 && Array.isArray(r.bbox));
  return installed.value;
}
export const setWebRegions = (l: RegionManifest[]) => {
  webRegions = l;
  void refreshRegions();
};

const inside = (b: RegionManifest['bbox'], p: P, m = 0.002) => p[0] >= b[0] - m && p[0] <= b[2] + m && p[1] >= b[1] - m && p[1] <= b[3] + m;
const area = (b: RegionManifest['bbox']) => (b[2] - b[0]) * (b[3] - b[1]);

/** Paquetes con ese fichero (rutas o búsqueda); la red principal solo sirve para unir regiones. */
const withFile = (f: string) => installed.value.filter((r) => r.files?.[f] && r.kind !== 'red');

/**
 * La región que contiene todos los puntos. Primero la provincia real de cada punto (contorno del IGN):
 * los recuadros de provincias vecinas se solapan y el más pequeño no siempre es el bueno. Si no, la
 * región más pequeña cuyo recuadro los contiene.
 */
export function regionFor(points: P[], file = 'routing.bin.gz'): RegionManifest | null {
  const list = withFile(file);
  const ids = points.map((p) => { const pr = provinceAt(p); return pr ? provinceSlug(pr.id) : null; });
  if (ids[0] && ids.every((x) => x === ids[0])) {
    const r = list.find((x) => x.id === ids[0]);
    if (r) return r;
  }
  const ok = list.filter((r) => points.every((p) => inside(r.bbox, p)));
  return ok.sort((a, b) => area(a.bbox) - area(b.bbox))[0] ?? null;
}

const url = (id: string, f: string) => `regiones/${encodeURIComponent(id)}/${f}`;
/** Grafos cargados: hasta tres (salida, red principal y llegada en una ruta entre regiones). */
const graphs = new Map<string, Promise<Graph>>();
let indexCache: { id: string; ix: Promise<OfflineIndex> } | null = null;

async function fetchBuf(u: string): Promise<ArrayBuffer> {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`No se ha podido leer ${u} (${r.status})`);
  return r.arrayBuffer();
}

export function graphFor(id: string): Promise<Graph> {
  let g = graphs.get(id);
  if (g) {
    graphs.delete(id);
    graphs.set(id, g);
    return g;
  }
  g = fetchBuf(url(id, 'routing.bin')).then(parseGraph);
  graphs.set(id, g);
  g.catch(() => { if (graphs.get(id) === g) graphs.delete(id); });
  while (graphs.size > 3) graphs.delete(graphs.keys().next().value!);
  return g;
}

export function indexFor(id: string): Promise<OfflineIndex> {
  if (indexCache?.id !== id) {
    const ix = fetch(url(id, 'search.json')).then(async (r) => {
      if (!r.ok) throw new Error(`Índice de ${id}: ${r.status}`);
      return parseIndex(await r.json());
    });
    indexCache = { id, ix };
    ix.catch(() => { if (indexCache?.ix === ix) indexCache = null; });
  }
  return indexCache.ix;
}

/** Libera la memoria de la región cargada (al borrarla o al salir de la app). */
export function unload(id?: string) {
  if (!id) graphs.clear();
  else graphs.delete(id);
  if (!id || indexCache?.id === id) indexCache = null;
}

export async function offlineRoute(r: RouteRequest): Promise<unknown | null> {
  const pts = [...r.stops] as P[];
  const reg = regionFor(pts);
  if (reg && reg.modes.includes(r.mode)) {
    const g = await graphFor(reg.id);
    return routeOffline(g, { stops: pts, mode: r.mode, avoid: r.avoid, brg: r.brg, alternatives: r.alternatives, exclude: r.exclude as P[] | undefined });
  }
  return crossRoute(r, pts);
}

/**
 * Ruta entre dos regiones sin conexión: desde la salida hasta la red principal en su provincia, por la
 * red principal de España y desde ella hasta el destino en la suya. Sigue calles reales y respeta
 * sentidos y giros prohibidos de cada tramo, pero el punto de enlace es el más cercano de la red
 * principal, así que puede no ser la ruta más corta: con conexión se vuelve a calcular.
 */
async function crossRoute(r: RouteRequest, pts: P[]): Promise<unknown | null> {
  if (pts.length !== 2 || (r.mode !== 'car' && r.mode !== 'moto')) return null;
  const A = regionFor([pts[0]]), B = regionFor([pts[1]]);
  const red = installed.value.find((x) => x.kind === 'red' && x.files?.['routing.bin.gz']);
  if (!A && !B) return null;
  const falta = [!A && 'la de la salida', !B && 'la del destino', !red && 'la red principal de España'].filter(Boolean) as string[];
  if (falta.length) throw new OfflineRouteError(`Sin conexión, para esta ruta falta descargar ${falta.join(' y ')} (Mapas sin conexión). Con conexión se calcula normal.`);
  const [ga, gb, gr] = await Promise.all([graphFor(A!.id), graphFor(B!.id), graphFor(red!.id)]);
  // Enlace con la red principal: el punto más cercano que también esté en el paquete de la provincia
  const join = (p: P, reg: RegionManifest) => snap(gr, p, r.mode, 60000).map((s) => s.q).find((q) => inside(reg.bbox, q, 0));
  const j1 = join(pts[0], A!), j2 = join(pts[1], B!);
  if (!j1 || !j2) throw new OfflineRouteError('No hay una carretera principal descargada que una la salida con el destino. Con conexión se calcula normal.');
  const o = { mode: r.mode, avoid: r.avoid } as const;
  const legs = [
    routeOffline(ga, { ...o, stops: [pts[0], j1], brg: r.brg }),
    routeOffline(gr, { ...o, stops: [j1, j2] }),
    routeOffline(gb, { ...o, stops: [j2, pts[1]] }),
  ];
  return joinRoutes(legs);
}

/** Une varias respuestas de una etapa (formato OSRM) en una sola ruta de una etapa. */
export function joinRoutes(parts: any[]): any {
  const legs = parts.map((p) => p.routes[0].legs[0]);
  const steps: any[] = [];
  legs.forEach((l, i) => {
    let st = l.steps as any[];
    if (i < legs.length - 1) st = st.slice(0, -1); // sin «has llegado» en los enlaces
    if (i > 0) st = st.map((s, k) => (k === 0 ? { ...s, maneuver: { ...s.maneuver, type: 'continue', modifier: 'straight' } } : s));
    steps.push(...st);
  });
  const cat = (k: string) => legs.flatMap((l) => l.annotation?.[k] ?? []);
  const distance = +legs.reduce((s, l) => s + l.distance, 0).toFixed(1), duration = +legs.reduce((s, l) => s + l.duration, 0).toFixed(1);
  const leg = { steps, annotation: { maxspeed: cat('maxspeed'), duration: cat('duration'), distance: cat('distance') }, distance, duration, weight: duration, summary: '', via_waypoints: [] };
  return {
    code: 'Ok',
    routes: [{ legs: [leg], distance, duration, weight: duration, weight_name: 'atajo', joined: parts.length }],
    waypoints: [parts[0].waypoints[0], parts[parts.length - 1].waypoints.at(-1)],
  };
}

export async function offlineSearch(q: string, near: P | null): Promise<Place[]> {
  const all = withFile('search.json.gz');
  const regs = near ? [regionFor([near], 'search.json.gz'), ...all].filter(Boolean) : all;
  const out: Place[] = [];
  for (const reg of [...new Set(regs)].slice(0, 2) as RegionManifest[]) {
    try {
      out.push(...searchOffline(await indexFor(reg.id), q, near, reg.id));
    } catch { /* índice dañado o sin descargar: se sigue con lo demás */ }
  }
  return out.slice(0, 12);
}

export async function offlineReverse(p: P): Promise<Place | null> {
  const reg = regionFor([p], 'search.json.gz');
  if (!reg) return null;
  const [ix, g] = await Promise.all([indexFor(reg.id), graphFor(reg.id).catch(() => null)]);
  return reverseOffline(ix, g, p, reg.id);
}

export async function offlineNearby(cats: string[], p: P, radius: number): Promise<Place[]> {
  const reg = regionFor([p], 'search.json.gz');
  if (!reg) return [];
  return poisNear(await indexFor(reg.id), cats, p, radius, reg.id);
}

// Interruptor de la función (registro de funciones): sin él, la app se comporta como sin regiones
if (enabled('offline-routing')) {
  setOfflineRouting(offlineRoute);
  setOfflineSearch({ search: offlineSearch, reverse: offlineReverse });
}
on('regions', () => {
  unload();
  closeMaps();
  void refreshRegions();
});
void refreshRegions();
