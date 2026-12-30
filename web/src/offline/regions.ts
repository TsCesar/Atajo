/**
 * Regiones descargadas para usar sin conexión: cuáles hay, cuál cubre una ruta y sus motores.
 *
 * En Android los ficheros viven en el almacenamiento de la app y la WebView los pide como
 * `regiones/<id>/<fichero>` (MainActivity los sirve, descomprimiendo los .gz). Solo se mantiene
 * cargada en memoria una región a la vez.
 */
import { msg } from '../i18n/index.ts';
import { enabled } from '../state/features.ts';
import { signal } from '@preact/signals';
import { setOfflineRouting, type RouteRequest } from '../api/routing.ts';
import { setOfflineSearch } from '../api/search.ts';
import { host, on } from '../native/bridge.ts';
import type { Place } from '../types.ts';
import { makeCore, regionIn, regionsIn } from './core.ts';
import { away } from './aparte.ts';
import { provinceAt } from '../api/spain.ts';
import { closeMaps } from './pmtiles.ts';
import { loadWorld, netFor, zoneAt } from './world.ts';
import { setLocalPacks } from '../atlas/live.ts';

type P = [number, number];

export interface RegionFile { size: number; raw?: number; sha256: string; url?: string; off?: number }
export interface RegionManifest {
  format: number;
  id: string;
  name: string;
  /** el nombre de origen, si se descargó con la aplicación en otro idioma */
  es?: string;
  kind: string;
  version: string | null;
  built?: string;
  bbox: [number, number, number, number];
  modes: string[];
  counts: Record<string, number>;
  files: Record<string, RegionFile>;
  attribution: string;
  /** país, región a la que pertenece y contorno aproximado (mapas mundiales) */
  cc?: string;
  region?: string;
  outline?: string[];
  /** red internacional: países cuyas carreteras lleva */
  ccs?: string[];
  /** bytes ocupados en el teléfono */
  disk?: number;
}

export const installed = signal<RegionManifest[]>([]);
/** Descargadas que no se pueden usar: hechas para otra versión de la app. */
export const foreign = signal<RegionManifest[]>([]);
/** Descargadas con algún fichero dañado: se ofrece repararlas. */
export const damaged = signal<Set<string>>(new Set());
const hurt = (id: string, yes = true) => { if (damaged.value.has(id) === yes) return; const s = new Set(damaged.value); if (yes) s.add(id); else s.delete(id); damaged.value = s; };
/** Se ha vuelto a descargar y su huella está comprobada. */
export const healed = (id: string) => hurt(id, false);
/** Lee entera una región y comprueba sus huellas. Devuelve si está bien, o null si no se puede saber. */
export function checkRegion(id: string): Promise<boolean | null> {
  if (!host?.regionCheck) return Promise.resolve(null);
  return new Promise((ok) => {
    const off = on('regioncheck', (r: { id: string; bad: string[] }) => { if (r.id !== id) return; off(); hurt(id, r.bad.length > 0); ok(!r.bad.length); });
    host!.regionCheck!(id);
  });
}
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
  const was = new Map(installed.value.map((r) => [r.id, r.version]));
  foreign.value = list.filter((r) => r && r.format !== 1 && typeof r.id === 'string');
  installed.value = list.filter((r) => r && r.format === 1 && Array.isArray(r.bbox));
  // Lo que se ha vuelto a descargar ya no está dañado
  for (const r of installed.value) if (was.has(r.id) && was.get(r.id) !== r.version) hurt(r.id, false);
  // Lugares descargados: se usan sin conexión y también en línea, si están al día
  setLocalPacks(() => installed.value.filter((r) => r.kind === 'lugares' && r.cc && r.files['lugares.atl']).map((r) => { const at = `regiones/${encodeURIComponent(r.id)}/`; return { cc: r.cc!, ver: r.version ?? '', url: `${at}lugares.atl`, more: r.files['cambios.atl'] && `${at}cambios.atl` }; }));
  return installed.value;
}
export const setWebRegions = (l: RegionManifest[]) => {
  webRegions = l;
  void refreshRegions();
};

export { gapsBetween, joinLegs, joinRoutes } from './core.ts';
/** Las zonas descargadas donde cae un punto, de mejor a peor. */
export const regionsAt = (p: P, file?: string) => regionsIn(installed.value, p, file);
/** La región que contiene todos los puntos, o null. */
export const regionFor = (points: P[], file?: string) => regionIn(installed.value, points, file);

const url = (id: string, f: string) => `regiones/${encodeURIComponent(id)}/${f}`;
async function fetchBuf(u: string): Promise<ArrayBuffer> {
  const r = await fetch(u);
  if (!r.ok) throw new Error(msg('mapas.no_se_ha_podido_leer', { u, codigo: r.status }));
  return r.arrayBuffer();
}

/** No se ha podido leer un fichero instalado: se comprueba, por si está dañado y hay que volver a bajarlo. */
const suspected = new Set<string>();
async function suspect(id: string) {
  if (suspected.has(id) || !installed.value.some((r) => r.id === id)) return;
  suspected.add(id);
  await checkRegion(id);
}

/** Nombre de lo que falta por descargar en un punto, del catálogo guardado. */
async function missingAt(p: P): Promise<string> {
  const z = await zoneAt(p).catch(() => null);
  if (z) return `«${z.zone.n}»${z.zone.n === z.country.n ? '' : ` (${z.country.n})`}`;
  const pr = provinceAt(p);
  return pr ? `«${pr.name}»` : msg('mapas.esa_zona');
}

/** Dos países que ninguna red de carreteras une (España y Marruecos): faltar la red no es que falte por descargar. */
async function apart(a?: string, b?: string): Promise<boolean> {
  if (!a || !b || a === b) return false;
  const { world } = await loadWorld().catch(() => ({ world: null }));
  return !world || !netFor(world, [a, b]);
}

const memory = typeof navigator !== 'undefined' ? (navigator as { deviceMemory?: number }).deviceMemory ?? 4 : 4;
const host_ = { installed: () => installed.peek(), file: (id: string, name: string) => fetchBuf(url(id, name)), suspect: (id: string) => void suspect(id), missingAt, apart, memory };
/** Aquí mismo: en las pruebas, en las herramientas y donde no se pueda poner en marcha el hilo aparte. */
const near = makeCore(host_);
/** Las cuentas van en su propio hilo: calcular una ruta de provincia paraba la pantalla más de un segundo en un teléfono modesto. */
const far = away(host_);
const engine = async () => (await far.ready()) ?? near;

export const offlineRoute = async (r: RouteRequest): Promise<unknown | null> => { const { signal: _s, ...q } = r as RouteRequest & { signal?: AbortSignal }; void _s; return (await engine()).offlineRoute(q as RouteRequest); };
export const offlineMatrix = async (pts: P[], mode: RouteRequest['mode']) => (await engine()).offlineMatrix(pts, mode);
export const offlineSearch = async (q: string, at: P | null): Promise<Place[]> => (await engine()).offlineSearch(q, at);
export const offlineReverse = async (p: P): Promise<Place | null> => (await engine()).offlineReverse(p);
export const offlineNearby = async (cats: string[], p: P, radius: number): Promise<Place[]> => (await engine()).offlineNearby(cats, p, radius);
/** Deja leído lo de un punto, si está descargado. No espera a nadie ni falla. */
export const warmOffline = (p: P, what: { search?: boolean } = {}): void => { if (regionsAt(p).length) void engine().then((e) => e.warm(p, what)).catch(() => {}); };
/** Libera la memoria de una región (al borrarla) o de todas (al salir de la app). */
export function unload(id?: string) { near.unload(id); far.unload(id); }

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
