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
import { F_FERRY, MODE_BIT, parseGraph, wayFlags, type Graph } from './graph.ts';
import { parseIndex, poisNear, reverseOffline, searchOffline, type OfflineIndex } from './geocoder.ts';
import { approach, costsTo, joinsNear, OfflineRouteError, routeBetween, routeOffline, snap } from './router.ts';
import { provinceAt } from '../api/spain.ts';
import { countryAt } from '../api/world.ts';
import { dist } from '../util/geo.ts';
import { provinceSlug } from './espana.ts';
import { closeMaps } from './pmtiles.ts';
import { loadWorld, netFor, zoneAt, zoneGap, zoneHas } from './world.ts';
import { setLocalPacks } from '../atlas/live.ts';

type P = [number, number];

export interface RegionFile { size: number; raw?: number; sha256: string; url?: string; off?: number }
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

const inside = (b: RegionManifest['bbox'], p: P, m = 0.002) => p[0] >= b[0] - m && p[0] <= b[2] + m && p[1] >= b[1] - m && p[1] <= b[3] + m;
const area = (b: RegionManifest['bbox']) => (b[2] - b[0]) * (b[3] - b[1]);

/** Paquetes con ese fichero (rutas o búsqueda); la red principal solo sirve para unir regiones. */
const withFile = (f: string) => installed.value.filter((r) => r.files?.[f] && r.kind !== 'red' && r.kind !== 'lugares');

/**
 * Zonas descargadas donde cae un punto, de mejor a peor: la que lo tiene dentro de su contorno; la provincia
 * que le corresponde (paquetes de la RC2, que no llevan contorno); y las que solo lo tienen en el recuadro o en
 * los 3 km de margen que comparten las zonas vecinas.
 */
export function regionsAt(p: P, file = 'routing.bin.gz'): { r: RegionManifest; rank: number }[] {
  const pr = provinceAt(p), slug = pr ? provinceSlug(pr.id) : '';
  return withFile(file)
    .filter((r) => inside(r.bbox, p))
    .map((r) => { const gap = r.outline ? zoneGap({ p: r.outline, b: r.bbox }, p) : -1; return { r, rank: gap === 0 ? 0 : gap > 0 ? (gap < 2500 ? 2 : 9) : slug && r.id === slug ? 1 : 3 }; })
    .filter((x) => x.rank < 9)
    .sort((a, b) => a.rank - b.rank || area(a.r.bbox) - area(b.r.bbox));
}
/** La región que contiene todos los puntos, o null. */
export function regionFor(points: P[], file = 'routing.bin.gz'): RegionManifest | null {
  const each = points.map((p) => regionsAt(p, file));
  if (!each.length || each.some((l) => !l.length)) return null;
  const score = (r: RegionManifest) => each.reduce((s, l) => s + (l.find((x) => x.r.id === r.id)?.rank ?? 99), 0);
  const best = each[0].map((x) => x.r).filter((r) => each.every((l) => l.some((x) => x.r.id === r.id))).sort((a, b) => score(a) - score(b))[0];
  // Si algún punto está claramente en otra zona descargada, no vale una que solo lo roza
  return best && each.every((l) => (l.find((x) => x.r.id === best.id)?.rank ?? 99) <= Math.max(2, l[0].rank)) ? best : null;
}

const url = (id: string, f: string) => `regiones/${encodeURIComponent(id)}/${f}`;
/** Grafos cargados: hasta tres (salida, red principal y llegada); dos en móviles con poca memoria. */
const KEEP_GRAPHS = typeof navigator !== 'undefined' && ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) <= 2 ? 2 : 3;
const graphs = new Map<string, Promise<Graph>>();
let indexCache: { id: string; ix: Promise<OfflineIndex> } | null = null;

async function fetchBuf(u: string): Promise<ArrayBuffer> {
  const r = await fetch(u);
  if (!r.ok) throw new Error(`No se ha podido leer ${u} (${r.status})`);
  return r.arrayBuffer();
}

/** No se ha podido leer un fichero instalado: se comprueba, por si está dañado y hay que volver a bajarlo. */
const suspected = new Set<string>();
async function suspect(id: string) {
  if (suspected.has(id) || !installed.value.some((r) => r.id === id)) return;
  suspected.add(id);
  await checkRegion(id);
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
  g.catch(() => { if (graphs.get(id) === g) graphs.delete(id); void suspect(id); });
  while (graphs.size > KEEP_GRAPHS) graphs.delete(graphs.keys().next().value!);
  return g;
}

export function indexFor(id: string): Promise<OfflineIndex> {
  if (indexCache?.id !== id) {
    const ix = fetch(url(id, 'search.json')).then(async (r) => {
      if (!r.ok) throw new Error(`Índice de ${id}: ${r.status}`);
      return parseIndex(await r.json());
    });
    indexCache = { id, ix };
    ix.catch(() => { if (indexCache?.ix === ix) indexCache = null; void suspect(id); });
  }
  return indexCache.ix;
}

/** Libera la memoria de la región cargada (al borrarla o al salir de la app). */
export function unload(id?: string) {
  if (!id) graphs.clear();
  else graphs.delete(id);
  if (!id || indexCache?.id === id) indexCache = null;
}

/**
 * La zona descargada de un punto. El contorno de una zona va a grandes rasgos y puede no recoger un islote aunque su mapa sí lo traiga:
 * entonces vale la que tenga una calle a su lado.
 */
async function zoneOf(p: P, mode: RouteRequest['mode']): Promise<RegionManifest | undefined> {
  const r = regionsAt(p)[0]?.r;
  if (r) return r;
  const l = withFile('routing.bin.gz').filter((x) => x.kind !== 'red' && x.outline && inside(x.bbox, p, 0)).map((x) => ({ x, gap: zoneGap({ p: x.outline, b: x.bbox }, p) })).filter((q) => q.gap < 150000).sort((a, b) => a.gap - b.gap);
  for (const { x } of l.slice(0, 2)) if (snap(await graphFor(x.id), p, mode).length) return x;
  return undefined;
}
/** La zona que tiene todos los puntos, islotes incluidos. */
async function zoneOfAll(pts: P[], mode: RouteRequest['mode']): Promise<RegionManifest | null> {
  const r = regionFor(pts);
  if (r || pts.every((p) => regionsAt(p).length)) return r;
  let one: RegionManifest | undefined;
  for (const p of pts) { const z = await zoneOf(p, mode); if (!z || (one && one.id !== z.id)) return null; one = z; }
  return one ?? null;
}

const truckOf = (r: RouteRequest) => (r.mode === 'truck' && r.truck ? { truck: { t: r.truck, when: r.when ?? new Date() } } : {});

/**
 * Ruta con lo descargado. Dentro de una zona, directa; entre zonas o entre países, por etapas: calles de la zona
 * de salida, carreteras principales y calles de la de llegada. Con paradas, cada tramo por su cuenta.
 */
export async function offlineRoute(r: RouteRequest): Promise<unknown | null> {
  const pts = [...r.stops] as P[], reg = await zoneOfAll(pts, r.mode), t = truckOf(r);
  if (reg && (reg.modes.includes(r.mode) || r.mode === 'truck')) {
    const g = await graphFor(reg.id);
    try {
      return routeOffline(g, { stops: pts, mode: r.mode, avoid: r.avoid, brg: r.brg, alternatives: r.alternatives, exclude: r.exclude as P[] | undefined, areas: r.areas as P[][] | undefined, ...t });
    } catch (e) {
      if (r.mode === 'truck' && e instanceof OfflineRouteError) { const p2 = await truckEnds(r, pts); if (p2) return routeOffline(g, { stops: p2, mode: r.mode, avoid: r.avoid, exclude: r.exclude as P[] | undefined, areas: r.areas as P[][] | undefined, ...t }); }
      // Cerca del borde de la zona puede haber paso solo por la de al lado
      if (pts.length !== 2 || !(e instanceof OfflineRouteError) || r.mode === 'bike' || r.mode === 'foot') throw e;
      const x = await legBetween(r, pts[0], pts[1], r.brg ?? null, true).catch(() => null);
      if (x) return x;
      throw e;
    }
  }
  const known = pts.some((p) => regionsAt(p).length) || installed.value.some((x) => x.kind === 'red');
  if (!known) return null;
  const run = async (l: P[], brg: number | null) => { const legs: any[] = []; for (let i = 1; i < l.length; i++) legs.push(await legBetween(r, l[i - 1], l[i], i === 1 ? brg : null)); return joinLegs(legs); };
  try {
    return await run(pts, r.brg ?? null);
  } catch (e) {
    const p2 = r.mode === 'truck' && e instanceof OfflineRouteError && pts.every((p) => regionsAt(p).length) ? await truckEnds(r, pts) : null;
    if (!p2) throw e;
    return run(p2, null);
  }
}

/**
 * Un camión no puede llegar a cualquier puerta: si la salida, una parada o el destino están en calles por las que no
 * cabe, se usa el punto más cercano al que sí llega. La ficha de la ruta dice a cuántos metros queda. null si no cambia nada.
 */
async function truckEnds(r: RouteRequest, pts: P[]): Promise<P[] | null> {
  const o = { avoid: r.avoid, ...truckOf(r) }, out: P[] = [];
  let moved = false, prev: { id: string; q: P } | null = null;
  for (const [i, p] of pts.entries()) {
    const reg = regionsAt(p)[0]?.r;
    if (!reg) return null;
    const g = await graphFor(reg.id);
    let from: P[] | null = i && prev?.id === reg.id ? [prev.q] : null;
    // Viene de otra zona: tiene que haber paso desde las carreteras principales de alrededor
    if (i && !from) from = joinsNear(g, p, 'truck', 45000, (_, c) => /^(motorway|trunk|primary)$/.test(c), pts[i - 1], 6);
    const x = approach(g, p, o, from?.length ? from : null);
    if (!x) return null;
    if (x.d > 40) moved = true;
    out.push(x.q); prev = { id: reg.id, q: x.q };
  }
  return moved ? out : null;
}

const nets = (a: P, b: P, ca?: string, cb?: string) => {
  // La red de un país puede tener un recuadro muy ancho (transbordadores): cuentan los países cuyas carreteras lleva
  const own = (x: RegionManifest) => { const l = x.ccs ?? (x.cc ? [x.cc] : null); return !l || ((!ca || l.includes(ca)) && (!cb || l.includes(cb))); };
  const has = (x: RegionManifest) => own(x) && inside(x.bbox, a, 0.05) && inside(x.bbox, b, 0.05);
  // Primero la del país; si la ruta cambia de país, la internacional que los cubra
  return installed.value.filter((x) => x.kind === 'red' && x.files?.['routing.bin.gz'] && has(x)).sort((x, y) => area(x.bbox) - area(y.bbox));
};
/** Nombre de lo que falta por descargar en un punto, del catálogo guardado. */
async function missingAt(p: P): Promise<string> {
  const z = await zoneAt(p).catch(() => null);
  if (z) return `«${z.zone.n}»${z.zone.n === z.country.n ? '' : ` (${z.country.n})`}`;
  const pr = provinceAt(p);
  return pr ? `«${pr.name}»` : 'esa zona';
}

/**
 * Países que la línea recta cruza y cuyas carreteras no lleva la red: por allí no se puede pasar, y la ruta puede dar
 * un rodeo. Solo cuentan los que ocupan un trecho apreciable del camino.
 */
export function gapsBetween(a: P, b: P, have: string[]): string[] {
  const n = Math.max(2, Math.ceil(dist(a, b) / 8000)), km = new Map<string, number>();
  for (let i = 1; i < n; i++) { const c = countryAt([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); if (c && !have.includes(c)) km.set(c, (km.get(c) ?? 0) + dist(a, b) / n / 1000); }
  return [...km].filter(([, k]) => k > 25).sort((x, y) => y[1] - x[1]).map(([c]) => c);
}

/** Un tramo entre dos puntos, aunque estén en zonas o países distintos. `force`: por la red aunque compartan zona. */
async function legBetween(r: RouteRequest, a: P, b: P, brg: number | null, force = false): Promise<any> {
  const t = truckOf(r), base = { mode: r.mode, avoid: r.avoid, ...t }, one = force ? null : await zoneOfAll([a, b], r.mode);
  if (one) return routeOffline(await graphFor(one.id), { ...base, stops: [a, b], brg, exclude: r.exclude as P[] | undefined, areas: r.areas as P[][] | undefined });
  if (r.mode === 'bike' || r.mode === 'foot') throw new OfflineRouteError('Sin conexión, las rutas a pie y en bici solo se calculan dentro de una misma zona descargada.');
  const A = await zoneOf(a, r.mode), B = await zoneOf(b, r.mode), net = nets(a, b, A?.cc, B?.cc);
  const lack = [!A && await missingAt(a), !B && await missingAt(b), !net.length && 'las carreteras principales que unen las dos zonas'].filter(Boolean) as string[];
  if (A && B && !net.length && (await apart(A, B))) { const sea = await bySea(r, a, b, A, B, brg); if (sea) return sea; }
  if (lack.length) throw new OfflineRouteError(`Para esta ruta sin conexión falta descargar ${lack.join(' y ')}. Puedes hacerlo en «Mapas sin conexión».`);
  let why: unknown;
  for (const n of net.slice(0, 2)) {
    try {
      const j = await crossRoute(r, a, b, A!, B!, n, brg), gaps = A!.cc && B!.cc && A!.cc !== B!.cc ? gapsBetween(a, b, n.ccs ?? [A!.cc, B!.cc]) : [];
      if (gaps.length) j.routes[0].gaps = gaps;
      // De Helsinki a Tallin se puede ir rodeando el Báltico, 3.800 km: con un rodeo así se mira si hay un transbordador que tarde menos
      const line = dist(a, b), by = r.avoid.ferries || atSea || j.routes[0].distance < 2.5 * line + 150000 ? null : await bySea(r, a, b, A!, B!, brg).catch(() => null);
      return by && by.routes[0].duration < j.routes[0].duration ? by : j;
    } catch (e) {
      why = e;
      if (!(e instanceof OfflineRouteError)) throw e;
    }
  }
  const sea = await bySea(r, a, b, A!, B!, brg);
  if (sea) return sea;
  throw why;
}

/**
 * Muelles al otro lado del mar. Las líneas de transbordador van enteras en las calles de las dos orillas: la de Barcelona a Palma está en la
 * zona de Barcelona y en la de Mallorca, aunque de la otra orilla solo lleve el punto donde atraca. Uno por puerto.
 */
const ports = new WeakMap<Graph, Map<string, P[]>>();
function farPorts(g: Graph, reg: RegionManifest, mode: RouteRequest['mode']): P[] {
  const m = ports.get(g) ?? new Map<string, P[]>(); ports.set(g, m);
  let l = m.get(mode);
  if (!l) {
    const bit = MODE_BIT[mode]; l = [];
    for (let e = 0; e < g.edges; e++) {
      if (!(wayFlags(g, e) & F_FERRY) || !(g.edgeAcc[e] & bit)) continue;
      const v = g.edgeTo[e], q: P = [g.nodeLon[v] / 1e6, g.nodeLat[v] / 1e6];
      if ((reg.outline ? !zoneHas({ p: reg.outline, b: reg.bbox }, q) : !inside(reg.bbox, q, 0)) && !l.some((x) => dist(x, q) < 300)) l.push(q);
    }
    m.set(mode, l);
  }
  return l;
}
const NO_SEA = 'Por tierra no hay camino con lo que tienes descargado, y has pedido evitar los ferris.';
let atSea = false;
/**
 * Cuando por tierra no se llega: hasta un puerto, en transbordador y hasta el destino, con las zonas de los dos puertos descargadas. Si solo
 * falta la del puerto, el error dice cuál. No sabe de horarios ni de billetes: el tiempo es el de la travesía.
 */
async function bySea(r: RouteRequest, a: P, b: P, A: RegionManifest, B: RegionManifest, brg: number | null): Promise<any | null> {
  if (atSea) return null;
  const o = { mode: r.mode, avoid: { ...r.avoid, ferries: false }, ...truckOf(r) }, ga = await graphFor(A.id), gb = B.id === A.id ? ga : await graphFor(B.id);
  const from = farPorts(ga, A, r.mode), to = farPorts(gb, B, r.mode), near = (l: P[], p: P) => [...l].sort((x, y) => dist(x, p) - dist(y, p)).slice(0, 5), at = (q: P) => regionsAt(q)[0]?.r;
  // Lo que se tarda por tierra hasta un puerto, a ojo: solo sirve para probar primero los que tienen sentido
  const land = (x: P, y: P) => (dist(x, y) * 1.3) / 22, best = <T extends { w: number }>(l: T[]) => l.filter((x) => Number.isFinite(x.w)).sort((x, y) => x.w - y.w);
  const part = async (id: string, x: P, y: P, first = false) => routeOffline(await graphFor(id), { ...o, stops: [x, y], ...(first ? { brg } : {}) });
  // 1. Una línea entre las dos zonas: la que menos tarda en total
  const all = [...near(to.filter((q) => at(q)?.id === A.id), a), ...near(from.filter((q) => at(q)?.id === B.id), b)];
  if (all.length) {
    const ca = costsTo(ga, a, all, { ...o, brg }), cb = costsTo(gb, b, all, o, true), one = best(all.map((q, i) => ({ q, w: ca[i] + cb[i] })))[0];
    if (one && r.avoid.ferries) throw new OfflineRouteError(NO_SEA);
    if (one) return joinRoutes([await part(A.id, a, one.q, true), await part(B.id, one.q, b)]);
  }
  // 2. El puerto está en otra zona: hasta él, por tierra
  atSea = true;
  try {
    // (el muelle propio, si el contorno no llega hasta él, no es la otra orilla)
    const f = near(from.filter((q) => at(q)?.id !== A.id), b), t = near(to.filter((q) => at(q)?.id !== B.id), a), cf = costsTo(ga, a, f, { ...o, brg }), ct = costsTo(gb, b, t, o, true);
    const plans = best<{ w: number; go: () => Promise<any[]>; q: P[] }>([
      ...t.map((q, i) => ({ w: land(a, q) + ct[i], q: [q], go: async () => [await legBetween(r, a, q, brg), await part(B.id, q, b)] })),
      ...f.map((q, i) => ({ w: cf[i] + land(q, b), q: [q], go: async () => [await part(A.id, a, q, true), await legBetween(r, q, b, null)] })),
      ...f.slice(0, 3).flatMap((x, i) => t.slice(0, 3).map((y, k) => ({ w: cf[i] + land(x, y) + ct[k], q: [x, y], go: async () => [await part(A.id, a, x, true), await legBetween(r, x, y, null), await part(B.id, y, b)] }))),
    ]);
    if (plans.length && r.avoid.ferries) throw new OfflineRouteError(NO_SEA);
    for (const x of plans.filter((y) => y.q.every(at)).slice(0, 3)) { try { return joinRoutes(await x.go()); } catch (e) { if (!(e instanceof OfflineRouteError)) throw e; } }
    // Hay transbordador, pero no lo que rodea a su puerto
    const lack = plans.find((y) => y.q.length === 1 && !at(y.q[0]));
    if (lack && !plans.some((y) => y.q.every(at))) throw new OfflineRouteError(`Por tierra no se llega. Para ir en ferry sin conexión falta descargar ${await missingAt(lack.q[0])}, donde está el puerto. Puedes hacerlo en «Mapas sin conexión».`);
    return null;
  } finally { atSea = false; }
}
/** Dos países que ninguna red de carreteras une (España y Marruecos): faltar la red no es que falte por descargar. */
async function apart(A: RegionManifest, B: RegionManifest): Promise<boolean> {
  if (!A.cc || !B.cc || A.cc === B.cc) return false;
  const { world } = await loadWorld().catch(() => ({ world: null }));
  return !world || !netFor(world, [A.cc, B.cc]);
}
/** Punto de la línea recta donde se sale de la zona. */
function borderPoint(A: RegionManifest, a: P, b: P): P {
  const has = (p: P) => (A.outline ? zoneHas({ p: A.outline, b: A.bbox }, p) : inside(A.bbox, p, 0));
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const m = (lo + hi) / 2; if (has([a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m])) lo = m; else hi = m; }
  return [a[0] + (b[0] - a[0]) * lo, a[1] + (b[1] - a[1]) * lo];
}

/**
 * Zonas distintas: por las carreteras principales (salida → red → llegada) y, si las zonas se tocan, también
 * directamente por una carretera de la frontera, que está en las dos. Se prueban varios enlaces a cada lado, con
 * lo que cuesta llegar a cada uno, y se elige la combinación más rápida.
 */
async function crossRoute(r: RouteRequest, a: P, b: P, A: RegionManifest, B: RegionManifest, net: RegionManifest, brg: number | null): Promise<any> {
  const o = { mode: r.mode, avoid: r.avoid, ...truckOf(r) }, ga = await graphFor(A.id), gb = B.id === A.id ? ga : await graphFor(B.id);
  const inB = (q: P) => (B.outline ? zoneHas({ p: B.outline, b: B.bbox }, q) : inside(B.bbox, q, 0));
  // 1. Por la frontera
  let direct: { q: P; w: number } | null = null;
  if (A.id !== B.id && A.bbox[0] <= B.bbox[2] && B.bbox[0] <= A.bbox[2] && A.bbox[1] <= B.bbox[3] && B.bbox[1] <= A.bbox[3]) {
    const qs = joinsNear(ga, borderPoint(A, a, b), r.mode, 15000, (q, c) => /^(motorway|trunk|primary|secondary|tertiary)/.test(c) && inB(q), b, 8);
    if (qs.length) {
      const x = costsTo(ga, a, qs, { ...o, brg }), y = costsTo(gb, b, qs, o, true);
      qs.forEach((q, i) => { const w = x[i] + y[i]; if (Number.isFinite(w) && (!direct || w < direct.w)) direct = { q, w }; });
    }
  }
  // 2. Por las carreteras principales. La red de toda Europa ocupa cientos de megas: en un teléfono con poca memoria
  // cerraría la aplicación, y es mejor decirlo
  if ((net.files['routing.bin.gz']?.size ?? 0) > 70e6 && ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) <= 2) throw new OfflineRouteError('Este teléfono no tiene memoria suficiente para calcular sin conexión un viaje por tantos países. Pon una parada en un país intermedio o calcúlalo con conexión.');
  const gr = await graphFor(net.id);
  const near = (p: P, reg: RegionManifest, to: P) => { for (const rad of [12000, 45000]) { const l = joinsNear(gr, p, r.mode, rad, (q) => (reg.outline ? zoneHas({ p: reg.outline, b: reg.bbox }, q) : inside(reg.bbox, q, 0)), to); if (l.length >= 2 || (l.length && rad > 12000)) return l; } return []; };
  const ja = near(a, A, b), jb = near(b, B, a), ca = costsTo(ga, a, ja, { ...o, brg }), cb = costsTo(gb, b, jb, o, true);
  const from = ja.map((q, i) => ({ q, pen: ca[i] })).filter((x) => Number.isFinite(x.pen)), to = jb.map((q, i) => ({ q, pen: cb[i] })).filter((x) => Number.isFinite(x.pen));
  const mid = from.length && to.length ? routeBetween(gr, from, to, o) : null;
  const best = direct as { q: P; w: number } | null;
  if (best && (!mid || best.w <= mid.json.routes[0].weight)) return joinRoutes([routeOffline(await graphFor(A.id), { ...o, stops: [a, best.q], brg }), routeOffline(await graphFor(B.id), { ...o, stops: [best.q, b] })]);
  if (!mid) throw new OfflineRouteError(r.mode === 'truck' ? 'No hay una ruta apta para tu camión con los mapas descargados.' : 'No hay una carretera principal descargada que una la salida con el destino. Con conexión se calcula normal.');
  const q1 = from[mid.from].q, q2 = to[mid.to].q;
  return joinRoutes([routeOffline(await graphFor(A.id), { ...o, stops: [a, q1], brg }), mid.json, routeOffline(await graphFor(B.id), { ...o, stops: [q2, b] })]);
}

/** Une los tramos entre paradas en una ruta con varias etapas, como las que da el servidor. */
export function joinLegs(parts: any[]): any {
  if (parts.length === 1) return parts[0];
  const rs = parts.map((p) => p.routes[0]);
  return {
    code: 'Ok',
    routes: [{ legs: rs.flatMap((x) => x.legs), distance: +rs.reduce((s, x) => s + x.distance, 0).toFixed(1), duration: +rs.reduce((s, x) => s + x.duration, 0).toFixed(1), weight: rs.reduce((s, x) => s + (x.weight ?? 0), 0), weight_name: 'atajo', ...(rs.some((x) => x.gaps) ? { gaps: [...new Set(rs.flatMap((x) => x.gaps ?? []))] } : {}), ...(rs.some((x) => x.truck) ? { truck: rs.flatMap((x) => x.truck ?? []) } : {}) }],
    waypoints: [parts[0].waypoints[0], ...parts.map((p) => p.waypoints[p.waypoints.length - 1])],
  };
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
    routes: [{ legs: [leg], distance, duration, weight: duration, weight_name: 'atajo', joined: parts.length, ...(parts.some((p) => p.routes[0].truck) ? { truck: parts.flatMap((p) => p.routes[0].truck ?? []) } : {}) }],
    waypoints: [parts[0].waypoints[0], parts[parts.length - 1].waypoints.at(-1)],
  };
}

/** Minutos y metros entre varios puntos de una misma zona descargada, por sus calles. null si no la cubre. */
export async function offlineMatrix(pts: P[], mode: RouteRequest['mode']): Promise<{ min: number[][]; m: number[][]; real: boolean } | null> {
  const reg = regionFor(pts);
  if (!reg || pts.length > 16) return null;
  const g = await graphFor(reg.id), o = { mode, avoid: { tolls: false, motorways: false, ferries: false, unpaved: false } };
  const min = pts.map((a, i) => costsTo(g, a, pts, o).map((s, j) => (i === j ? 0 : s / 60)));
  const pace = mode === 'foot' ? 4.8 : mode === 'bike' ? 15 : 35;
  return { min, m: min.map((r) => r.map((x) => (x * 1000 * pace) / 60)), real: true };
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
