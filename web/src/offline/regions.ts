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
import { routeOffline } from './router.ts';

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

/** La región más pequeña que contiene todos los puntos. */
export function regionFor(points: P[]): RegionManifest | null {
  const ok = installed.value.filter((r) => points.every((p) => inside(r.bbox, p)));
  return ok.sort((a, b) => area(a.bbox) - area(b.bbox))[0] ?? null;
}

const url = (id: string, f: string) => `regiones/${encodeURIComponent(id)}/${f}`;
let graphCache: { id: string; g: Promise<Graph> } | null = null;
let indexCache: { id: string; ix: Promise<OfflineIndex> } | null = null;

async function fetchBuf(u: string): Promise<ArrayBuffer> {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`No se ha podido leer ${u} (${r.status})`);
  return r.arrayBuffer();
}

export function graphFor(id: string): Promise<Graph> {
  if (graphCache?.id !== id) {
    const g = fetchBuf(url(id, 'routing.bin')).then(parseGraph);
    graphCache = { id, g };
    g.catch(() => { if (graphCache?.g === g) graphCache = null; });
  }
  return graphCache.g;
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
  if (!id || graphCache?.id === id) graphCache = null;
  if (!id || indexCache?.id === id) indexCache = null;
}

export async function offlineRoute(r: RouteRequest): Promise<unknown | null> {
  const pts = [...r.stops] as P[];
  const reg = regionFor(pts);
  if (!reg || !reg.modes.includes(r.mode)) return null;
  const g = await graphFor(reg.id);
  return routeOffline(g, { stops: pts, mode: r.mode, avoid: r.avoid, brg: r.brg, alternatives: r.alternatives, exclude: r.exclude as P[] | undefined });
}

export async function offlineSearch(q: string, near: P | null): Promise<Place[]> {
  const regs = near ? [regionFor([near]), ...installed.value].filter(Boolean) : installed.value;
  const out: Place[] = [];
  for (const reg of [...new Set(regs)].slice(0, 2) as RegionManifest[]) {
    try {
      out.push(...searchOffline(await indexFor(reg.id), q, near, reg.id));
    } catch { /* índice dañado o sin descargar: se sigue con lo demás */ }
  }
  return out.slice(0, 12);
}

export async function offlineReverse(p: P): Promise<Place | null> {
  const reg = regionFor([p]);
  if (!reg) return null;
  const [ix, g] = await Promise.all([indexFor(reg.id), graphFor(reg.id).catch(() => null)]);
  return reverseOffline(ix, g, p, reg.id);
}

export async function offlineNearby(cats: string[], p: P, radius: number): Promise<Place[]> {
  const reg = regionFor([p]);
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
  void refreshRegions();
});
void refreshRegions();
