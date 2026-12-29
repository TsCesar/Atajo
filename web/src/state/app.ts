import { listAnd, msg } from '../i18n/index.ts';
import { parseGpx, stopsFromGpx } from '../api/gpx.ts';
import { conn, onReconnect } from './net.ts';
import { gfx, mapIsSlow } from './graphics.ts';
import { batch, computed, effect, signal } from '@preact/signals';
import { fetchRoutes } from '../api/routing.ts';
import { withTraffic } from '../api/live.ts';
import { detailsAt, type Category } from '../api/overpass.ts';
import { reverse } from '../api/search.ts';
import { inSpain } from '../api/spain.ts';
import { clearResults, mapSettled, openCategory, paintResults, results, selectResult } from './nearby.ts';
import { atlas } from '../atlas/live.ts';
import type { Layer } from '../atlas/format.ts';
import { checkOsm, checkWeb } from '../atlas/verify.ts';
import { applyMine } from './corrections.ts';
import { isAbort } from '../api/http.ts';
import { sunAltitude } from '../api/extras.ts';
import { TILE_ICON, TILE_KIND } from '../api/kinds.ts';
import { host, on } from '../native/bridge.ts';
import type { Sight } from '../api/explore.ts';
import type { SightScope } from '../explore/sights.ts';
import type { Truck } from '../truck/rules.ts';
import type { SettingsTab } from '../ui/settings.tsx';
import { activeTruck, truckOnRoute, truckRoutes } from './truck.ts';
import { addZones, zonesOf, zonesOnRoute } from './zones.ts';
import { ringsOf } from '../nav/lez.ts';
import { tour } from './explore.ts';
import type { RouteHazard } from '../nav/hazards.ts';
import { motorized, type Camera, type Hazard, type Mode, type Place, type Route } from '../types.ts';
import { inBbox, padBbox, simplify, bboxOf, type LngLat } from '../util/geo.ts';
import { view } from '../map/view.ts';
import { batteryFree, darkOff, fix, openBatterySettings, precise, quality, requestLocation } from './location.ts';
import { addRecent, save, saved, set, settings } from './settings.ts';
import { cameraList, incidentList, loadTraffic, onRoute, radarList } from './traffic.ts';
import { reports, syncReports } from './reports.ts';
import { arrived, free, nav, pickUp, reroute, session, start, startFree, stop, unfinished, setToast } from './nav.ts';

// --- pantallas -----------------------------------------------------------------------------------------

export type SearchFor = 'go' | 'from' | 'stop' | 'home' | 'work' | 'detour' | 'last' | 'visit';
/** Quién espera el sitio que se elija al añadir una visita, y alrededor de dónde se busca. */
export const visitTarget = signal<{ at: LngLat; pick: (p: Place) => void } | null>(null);
export type Screen =
  | { id: 'explore' }
  | { id: 'search'; for: SearchFor; text?: string }
  | { id: 'place'; place: Place; loading: boolean }
  | { id: 'results' }
  | { id: 'plan' }
  | { id: 'settings'; tab?: SettingsTab }
  | { id: 'advanced' }
  | { id: 'offline' }
  | { id: 'about' }
  | { id: 'licenses' }
  | { id: 'sights'; scope?: SightScope }
  | { id: 'sightlist'; section: string }
  | { id: 'sightsmap' }
  | { id: 'mysights' }
  | { id: 'sight'; sight: Sight }
  | { id: 'trail'; sight: Sight }
  | { id: 'itinerary' }
  | { id: 'trip' }
  | { id: 'visit' }
  | { id: 'trucks' }
  | { id: 'truckedit'; truck: Truck; fresh?: boolean }
  | { id: 'truckhours' }
  | { id: 'found' }
  | { id: 'usage' }
  | { id: 'categories' }
  | { id: 'gpsdiag' }
  | { id: 'etastats' }
  | { id: 'myplan' }
  | { id: 'correct'; place: Place }
  | { id: 'missing'; name?: string }
  | { id: 'fixes' };
export type Sheet = { id: 'layers' } | { id: 'report' } | { id: 'hazard'; h: Hazard } | { id: 'camera'; c: Camera } | { id: 'steps' } | { id: 'navmenu' };

export const stack = signal<Screen[]>([{ id: 'explore' }]);
export const screen = computed(() => stack.value[stack.value.length - 1]);
export const sheet = signal<Sheet | null>(null);
export const toast = signal<{ text: string; action?: string; run?: () => void; t: number } | null>(null);
/** Hay conexión útil (lo dice Android y lo confirman las peticiones): ver state/net.ts */
export const online = computed(() => conn.value !== 'offline');

let toastTimer = 0;
export function say(text: string, action?: string, run?: () => void, ms = 4500) {
  clearTimeout(toastTimer);
  toast.value = { text, action, run, t: Date.now() };
  toastTimer = setTimeout(() => (toast.value = null), ms) as unknown as number;
}

export const push = (s: Screen) => (stack.value = [...stack.value, s]);
export const home = () => {
  clearResults();
  stack.value = [{ id: 'explore' }];
};

/** Lo que está por encima de las pantallas (preparar un viaje, una elección abierta) y se cierra antes que ellas. Devuelve si ha hecho algo. */
export const backers: (() => boolean)[] = [];
/** Botón atrás. Devuelve false si no queda nada que cerrar y hay que salir de la app. */
export function back(): boolean {
  for (let i = backers.length - 1; i >= 0; i--) if (backers[i]()) return true;
  if (sheet.value) {
    sheet.value = null;
    return true;
  }
  if (arrived.value) {
    arrived.value = null;
    return true;
  }
  if (stack.value.length > 1) {
    const gone = screen.value;
    stack.value = stack.value.slice(0, -1);
    if (gone.id === 'plan') view.showRoutes([], 0);
    if (gone.id === 'results') clearResults();
    if (gone.id === 'sightsmap') view.showPlaces([]);
    if (gone.id === 'place' && screen.value.id !== 'results') view.showPlaces([]);
    if (screen.value.id === 'plan') drawPlan(false);
    if (free.value && screen.value.id === 'explore') view.startFollow();
    return true;
  }
  return false;
}
on('back', () => {
  if (back()) return;
  // En ruta no se sale sin querer: se abre el menú, con "Terminar" a mano
  if (session.value) sheet.value = { id: 'navmenu' };
  else host?.background();
});
// Mientras no haya nada que cerrar, el gesto «atrás» es del sistema: enseña el escritorio al deslizar
if (host?.backable) effect(() => host!.backable!(!!sheet.value || !!arrived.value || stack.value.length > 1 || !!session.value));
on('endtrip', () => endTrip());

// --- tema ---------------------------------------------------------------------------------------------

const minute = signal(Date.now());
if (typeof window !== 'undefined') setInterval(() => (minute.value = Date.now()), 60e3);
const systemDark = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-color-scheme: dark)');
export const dark = computed(() => {
  const t = settings.value.theme;
  if (t !== 'auto') return t === 'dark';
  const f = fix.value;
  // Sin posición todavía, lo que diga el sistema
  return f ? sunAltitude([+f.lng.toFixed(1), +f.lat.toFixed(1)], minute.value) < -1.5 : !!systemDark?.matches;
});

// --- sitios ----------------------------------------------------------------------------------------------

let placeCtl: AbortController | null = null;

/** Capas donde puede estar un símbolo del mapa, según su icono: así no se leen todas. */
function layersOfIcon(icon = ''): Layer[] {
  if (/restaurant|fast-food|cafe|bar|beer|ice-cream/.test(icon)) return ['comida'];
  if (/lodging|campsite|shelter/.test(icon)) return ['alojamiento'];
  if (/grocery|bakery|shop|slaughter|clothing|alcohol|convenience|hairdresser|furniture|hardware|florist|jewelry|optician|laundry|mobile|gift/.test(icon)) return ['tiendas'];
  if (/museum|attraction|park|garden|castle|monument|historic|worship|theatre|cinema|stadium|pitch|swimming|zoo|gallery|viewpoint|golf|playground|beach|natural/.test(icon)) return ['turismo'];
  if (/fuel|parking|pharmacy|hospital|doctor|dentist|bank|school|college|library|police|fire|post|town-hall|rail|bus|airport|charging|toilet|car|bicycle|veterinary|embassy/.test(icon)) return ['servicios'];
  return ['servicios', 'comida', 'tiendas', 'turismo', 'alojamiento', 'empresas'];
}
/** Ficha completa: del paquete de lugares y, si allí no está, de OpenStreetMap en vivo. */
async function detailsOf(p: Place, signal: AbortSignal): Promise<Place | null> {
  if (p.live?.ref) { const f = await atlas.full(p, signal).catch(() => null); if (f) return f; }
  if (!p.live) { const f = await atlas.at(p.name, p.at, layersOfIcon(p.icon), signal).catch(() => null); if (f) return f; }
  return online.value && !p.live ? detailsAt(p.name, p.at, signal) : null;
}
/** Cambia la ficha que está abierta, si sigue siendo la misma. */
function patchPlace(id: string, f: (p: Place) => Place, loading = false) {
  const cur = screen.value;
  if (cur.id === 'place' && cur.place.id === id) stack.value = [...stack.value.slice(0, -1), { id: 'place', place: f(cur.place), loading }];
}

export function openPlace(p: Place, o: { fly?: boolean; replace?: boolean } = {}) {
  placeCtl?.abort();
  const ctl = (placeCtl = new AbortController());
  // Del índice de nombres solo viene lo justo; de un símbolo del mapa, el nombre
  const thin = !!p.live?.ref && p.id.startsWith('lp:') && !p.live.date && !p.tags?.phone && !p.tags?.website;
  const needs = (!p.tags || thin) && !p.fuel && !p.id.startsWith('pt:') && !p.id.startsWith('of:') && p.kind !== 'Dirección' && p.kind !== 'Calle';
  p = applyMine(p);
  const s: Screen = { id: 'place', place: p, loading: needs };
  stack.value = o.replace || screen.value.id === 'place' ? [...stack.value.slice(0, -1), s] : [...stack.value, s];
  sheet.value = null;
  if (stack.value.some((x) => x.id === 'results')) paintResults(p.id);
  else view.showPlaces([{ p }], p.id);
  if (o.fly !== false) view.go(p.at, 15.5);
  if (!needs) return void freshen(p, ctl.signal);
  detailsOf(p, ctl.signal)
    .catch(() => null)
    .then((d) => {
      if (ctl.signal.aborted) return;
      const place = d ? applyMine({ ...d, id: p.id, kind: d.kind ?? p.kind, icon: p.icon ?? d.icon, address: p.address && p.address.length > (d.address?.length ?? 0) ? p.address : d.address, quality: p.quality }) : p;
      patchPlace(p.id, () => place);
      if (!place.address) fillAddress(place);
      void freshen(place, ctl.signal);
    });
}

/**
 * Al abrir una ficha se comprueba en segundo plano si hay algo más reciente, solo cuando hace falta: los
 * datos tienen más de una semana, son dudosos o antiguos. `force`: lo ha pedido la persona.
 */
export async function freshen(p: Place, signal?: AbortSignal, force = false): Promise<'igual' | 'cambios' | 'nada'> {
  const l = p.live;
  if (!l || !p.osm || !online.value) return 'nada';
  const old = Date.now() - Date.parse(l.ver) > 7 * 86400e3 || l.state === 'contradictorio' || l.state === 'antiguo';
  if (!force && !old) return 'nada';
  const c = await checkOsm(p, signal).catch(() => null);
  if (!c || signal?.aborted) return 'nada';
  patchPlace(p.id, (x) => ({ ...x, tags: { ...(x.tags ?? {}), ...c.tags }, live: { ...x.live!, checked: Date.now(), ...(c.gone ? { state: 'contradictorio' as const } : {}) } }));
  return c.changed.length || c.gone ? 'cambios' : 'igual';
}
/** Comprueba el sitio con su propia web y con el mapa en vivo (botón «Comprobar ahora»). */
export async function checkNow(p: Place) {
  const [web, map] = await Promise.all([checkWeb(p).catch(() => null), freshen(p, undefined, true)]);
  if (web) patchPlace(p.id, (x) => ({ ...x, tags: { ...(x.tags ?? {}), ...web.tags }, live: x.live && { ...x.live, checked: Date.now() } }));
  const news = web?.changed.length ? msg('comprobar.actualizado', { que: listAnd(web.changed) }) : map === 'cambios' ? 'Datos actualizados' : web || map === 'igual' ? 'Comprobado: sin cambios' : 'No hay ninguna fuente en línea donde comprobarlo ahora';
  say(news);
}

function fillAddress(p: Place) {
  reverse(p.at, placeCtl?.signal)
    .then((r) => {
      const cur = screen.value;
      if (!r || cur.id !== 'place' || cur.place.id !== p.id) return;
      const line = r.kind === 'Dirección' || r.kind === 'Calle' ? [r.name, r.address].filter(Boolean).join(', ') : r.address;
      stack.value = [...stack.value.slice(0, -1), { ...cur, place: { ...cur.place, address: line } }];
    })
    .catch(() => {});
}

/** Pulsación larga en el mapa. */
export function openPoint(at: LngLat) {
  placeCtl?.abort();
  const ctl = (placeCtl = new AbortController());
  const p: Place = { id: `pt:${at.map((x) => x.toFixed(6)).join()}`, name: 'Punto en el mapa', icon: 'marker', at };
  host?.vibrate(18);
  openPlace(p, { fly: false });
  reverse(at, ctl.signal)
    .then((r) => {
      const cur = screen.value;
      if (!r || cur.id !== 'place' || cur.place.id !== p.id) return;
      stack.value = [...stack.value.slice(0, -1), { id: 'place', loading: false, place: { ...r, id: p.id, at, tags: undefined } }];
    })
    .catch(() => {});
}

// --- búsqueda por categoría --------------------------------------------------------------------------------
// Está en nearby.ts; se reexporta porque la usan todas las pantallas

export { aheadOf, clearResults, countriesWithPlaces, destination, facetsOf, isHere, openCategory, paintResults, preOf, refilter, resort, results, retry, scopeOf, selectResult, showMore, showWeak, showWho, titleOf, type Pre, type Results, type Scope } from './nearby.ts';

/**
 * «Qué ver cerca»: el mismo módulo (Explore) desde el menú pequeño, el completo, el buscador y la lista
 * de categorías; mismos resultados, filtros y selección, porque es la misma pantalla y el mismo estado.
 */
export function openSights(o: { family?: boolean; scope?: SightScope } = {}) {
  if (o.family) sightsFamily.value = true;
  push({ id: 'sights', scope: o.scope });
}
/** Abre una categoría; «Qué ver cerca» va siempre al módulo Explore. */
export const openAnyCategory = (c: Category) => (c.id === 'sights' ? openSights() : openCategory(c));
/** Se ha pedido «con niños» al buscar: Explore empieza con el filtro de planes en familia. */
export const sightsFamily = signal(false);

// --- planificador -------------------------------------------------------------------------------------------

export interface Plan {
  /** null = mi ubicación */
  from: Place | null;
  stops: Place[];
  mode: Mode;
  routes: Route[];
  sel: number;
  loading: boolean;
  error: string;
  hazards: Record<string, RouteHazard[]>;
  /** es un día de un viaje (state/outing.ts): se hace visita a visita */
  day?: { trip: string; name: string; n: number; visits: import('./outing.ts').Visit[] };
}
export const plan = signal<Plan>({ from: null, stops: [], mode: 'car', routes: [], sel: 0, loading: false, error: '', hazards: {} });
let planCtl: AbortController | null = null;

export function directions(to: Place, from: Place | null = null) {
  addRecent(to);
  plan.value = { ...plan.value, from, stops: [to], mode: settings.value.mode, routes: [], sel: 0, day: undefined };
  stack.value = [...stack.value.filter((s) => s.id === 'explore'), { id: 'plan' }];
  clearResults();
  compute();
}

/** Abre en el planificador una ruta GPX de otra app: sus puntos de ruta o, de un track, puntos repartidos. */
export function importGpx(text: string) {
  const g = parseGpx(text);
  if (!g) return say('Ese archivo no tiene una ruta GPX que Atajo entienda');
  const l = stopsFromGpx(g).map((x, i): Place => ({ id: `gpx:${i}:${x.at.join()}`, name: x.name, kind: 'Punto de la ruta GPX', icon: 'marker', at: x.at }));
  if (session.value) return say('Termina la ruta actual para abrir otra');
  directions(l[l.length - 1]);
  editPlan({ stops: l });
  say(g.points.length > l.length ? msg('gpx.puntos_de', { nombre: g.name, n: l.length, total: g.points.length }) : msg('gpx.puntos', { nombre: g.name, n: l.length }));
}

export function editPlan(p: Partial<Pick<Plan, 'from' | 'stops' | 'mode'>>) {
  if (p.mode) set({ mode: p.mode });
  plan.value = { ...plan.value, ...p };
  compute();
}

export const me = (): LngLat | null => (fix.value ? [fix.value.lng, fix.value.lat] : null);

export async function compute() {
  planCtl?.abort();
  const ctl = (planCtl = new AbortController());
  const p = plan.value, a = p.from?.at ?? me();
  if (!a) {
    plan.value = { ...p, routes: [], loading: false, error: 'Todavía no sé dónde estás. Activa la ubicación o elige un punto de salida.' };
    return;
  }
  if (!p.stops.length) return;
  plan.value = { ...p, loading: true, error: '', routes: [], sel: 0, hazards: {} };
  view.showRoutes([], 0, planStops());
  view.bounds(bboxOf([a, ...p.stops.map((s) => s.at)]));
  try {
    const avoid = settings.value.avoid, stops = [a, ...p.stops.map((s) => s.at)];
    if (p.mode === 'truck' && !activeTruck.value) return void (plan.value = { ...plan.value, loading: false, error: '' });
    let routes = p.mode === 'truck' ? await truckRoutes({ stops, avoid, alternatives: true, signal: ctl.signal }) : await fetchRoutes({ stops, mode: p.mode, avoid, alternatives: true, signal: ctl.signal });
    if (ctl.signal.aborted) return;
    routes = tag(routes);
    plan.value = { ...plan.value, routes, loading: false };
    drawPlan(true);
    await enrich(routes, stops, ctl);
  } catch (e) {
    if (isAbort(e) || ctl.signal.aborted) return;
    plan.value = { ...plan.value, loading: false, error: (e as Error).message || 'No se ha podido calcular la ruta.' };
  }
}

/** Lo que mejora unas rutas que ya se están viendo, sin hacer esperar. */
async function enrich(routes: Route[], stops: LngLat[], ctl: AbortController) {
  // Lo que sigue mejora la respuesta sin hacer esperar: tráfico, radares, incidencias y cortes
  const key = settings.value.trafficKey;
  if (key) {
    const live = await Promise.all(routes.map((r) => withTraffic(r, key).catch(() => r)));
    if (ctl.signal.aborted) return;
    routes = tag(live.sort((x, y) => x.duration - y.duration));
    plan.value = { ...plan.value, routes, sel: 0 };
    drawPlan(false);
  }
  await loadTraffic(routes.flatMap((r) => simplify(r.line.coords, 1500)), undefined, routes.flatMap((r) => r.roads.flatMap((x) => x.refs)));
  if (ctl.signal.aborted) return;
  // Una copia de cada ruta: las tarjetas solo se vuelven a pintar si cambia el objeto
  if (await addZones(routes)) routes = routes.map((r) => ({ ...r }));
  if (ctl.signal.aborted) return;
  const hazards = Object.fromEntries(routes.map((r) => [r.id, alertsOf(r)]));
  plan.value = { ...plan.value, routes, hazards };
  await dodge(stops, ctl);
}
/** Unas rutas que ya estaban calculadas, puestas otra vez en pantalla: se miran de nuevo el tráfico y los avisos, que sí pueden haber cambiado. */
export function showPlan(p: Partial<Plan>) {
  planCtl?.abort();
  const ctl = (planCtl = new AbortController());
  plan.value = { ...plan.value, ...p, loading: false, error: '' };
  drawPlan(true);
  const x = plan.value, a = x.from?.at ?? me() ?? x.routes[0]?.line.coords[0];
  if (a && x.routes.length) void enrich(x.routes, [a, ...x.stops.map((s) => s.at)], ctl).catch(() => {});
}

const alertsOf = (r: Route) => [...onRoute(r), ...truckOnRoute(r), ...zonesOnRoute(r)].sort((x, y) => x.d - y.d);

/** Busca otra ruta que no entre en las zonas de bajas emisiones donde el vehículo no puede circular. Se pide a mano: puede dar mucho rodeo. */
export async function avoidZones(r: Route) {
  const p = plan.value, a = p.from?.at ?? me(), areas = zonesOf(r).filter((x) => x.v.can === 'no').flatMap((x) => ringsOf(x.h.z));
  if (!a || !areas.length || p.loading) return;
  planCtl?.abort();
  const ctl = (planCtl = new AbortController());
  plan.value = { ...p, loading: true };
  const q = { stops: [a, ...p.stops.map((s) => s.at)], avoid: settings.value.avoid, areas, signal: ctl.signal }, l = await (p.mode === 'truck' ? truckRoutes(q) : fetchRoutes({ ...q, mode: p.mode })).catch(() => []);
  if (ctl.signal.aborted) return;
  await addZones(l);
  const ok = l.find((x) => !zonesOf(x).some((z) => z.v.can === 'no'));
  plan.value = { ...plan.value, loading: false };
  if (!ok) return say('No hay otra ruta que evite la zona sin entrar en ella', undefined, undefined, 6000);
  const x: Route = { ...ok, id: `${ok.id}-z`, tag: 'Evita la zona', areas };
  plan.value = { ...plan.value, routes: [x, ...p.routes].slice(0, 3), sel: 0, hazards: { ...plan.value.hazards, [x.id]: alertsOf(x) } };
  drawPlan(true);
}

/** Si la mejor ruta pasa por una carretera cortada según la DGT, busca otra que la esquive. */
async function dodge(stops: LngLat[], ctl: AbortController) {
  const p = plan.value, best = p.routes[0];
  if (!best || !motorized(p.mode)) return;
  const cuts = (p.hazards[best.id] ?? []).filter((x) => x.h.kind === 'closed');
  if (!cuts.length) return;
  const clean = p.routes.findIndex((r) => !(p.hazards[r.id] ?? []).some((x) => x.h.kind === 'closed'));
  if (clean > 0) {
    plan.value = { ...p, sel: clean };
    return drawPlan(false);
  }
  const exclude = cuts.flatMap((x) => [x.h.at, ...(x.h.to ? [x.h.to] : [])]);
  const [alt] = await (p.mode === 'truck' ? truckRoutes({ stops, avoid: settings.value.avoid, exclude, signal: ctl.signal }) : fetchRoutes({ stops, mode: p.mode, avoid: settings.value.avoid, exclude, signal: ctl.signal })).catch(() => []);
  if (!alt || ctl.signal.aborted) return;
  const hz = onRoute(alt);
  if (hz.some((x) => x.h.kind === 'closed')) return;
  const r: Route = { ...alt, id: alt.id + '-d', avoids: cuts[0].h.road ?? 'la carretera cortada' };
  plan.value = { ...plan.value, routes: [r, ...plan.value.routes].slice(0, 3), sel: 0, hazards: { ...plan.value.hazards, [r.id]: hz } };
  drawPlan(true);
}

function tag(routes: Route[]): Route[] {
  const fast = Math.min(...routes.map((r) => r.duration)), short = Math.min(...routes.map((r) => r.distance));
  const anyToll = routes.some((r) => r.tolls.length);
  return routes.map((r) => ({
    ...r,
    tag: r.duration === fast ? 'La más rápida' : anyToll && !r.tolls.length ? 'Sin peajes' : r.distance === short ? 'La más corta' : undefined,
  }));
}

const planStops = () => {
  const p = plan.value;
  return [...(p.from ? [{ at: p.from.at, icon: 'circle' }] : []), ...p.stops.map((s, i) => ({ at: s.at, icon: i === p.stops.length - 1 ? 'flag-checkered' : 'marker' }))];
};

export function drawPlan(fit: boolean) {
  const p = plan.value;
  view.showRoutes(p.routes, p.sel, planStops());
  if (fit && p.routes[p.sel]) view.fitRoute(p.routes[p.sel]);
}

export function choose(i: number) {
  if (i === plan.value.sel || !plan.value.routes[i]) return;
  plan.value = { ...plan.value, sel: i };
  drawPlan(false);
}

/** Quien quiera hacerse cargo de empezar la ruta (los viajes por días). Devuelve si lo ha hecho. */
export const starters: ((simulate: boolean) => boolean)[] = [];
export function go(simulate = false) {
  const p = plan.value, r = p.routes[p.sel];
  if (!r) return;
  if (!starters.some((f) => f(simulate))) {
    stack.value = [{ id: 'explore' }];
    view.showRoutes([r], 0, planStops().slice(p.from ? 1 : 0));
    start(r, p.stops, simulate);
  }
  if (!simulate && !precise.value) say('Con la ubicación aproximada no se puede guiar bien.', 'Usar la precisa', requestLocation, 12000);
  else if (!simulate && !batteryFree.value && !localStorage.getItem('aviso-bateria')) {
    // Algunos fabricantes cierran las apps en segundo plano aunque estén guiando: se avisa una vez
    localStorage.setItem('aviso-bateria', '1');
    say('Para que Android no corte la ruta con la pantalla apagada, quita a Atajo el ahorro de batería.', 'Ajustar', openBatterySettings, 14000);
  } else if (!simulate && darkOff.value) say('Tienes puesto el ahorro de batería: en este móvil apaga el GPS al apagar la pantalla. Déjala encendida o quítalo durante el viaje.', undefined, undefined, 12000);
}

export function drive() {
  home();
  startFree();
}

export function endTrip() {
  const ses = session.value, left = nav.value?.remaining ?? 0;
  sheet.value = null;
  stop();
  home();
  // Un toque sin querer en marcha no debe dejar a nadie sin ruta
  if (ses && !ses.sim && left > 300) {
    say('Ruta terminada', 'Reanudar', () => {
      view.showRoutes([ses.route], 0, ses.stops.map((s, i, a) => ({ at: s.at, icon: i === a.length - 1 ? 'flag-checkered' : 'marker' })));
      start(ses.route, ses.stops);
      if (fix.value) reroute(fix.value);
    }, 8000);
  }
}

// --- capas de avisos en el mapa ----------------------------------------------------------------------------

let drawn: string = '';
/** Solo se dibuja lo que queda a mano: toda España de golpe no aporta nada y pesa. */
export function paintTraffic(force = false) {
  if (!view.map) return;
  const s = settings.value, b = view.box, z = view.map.getZoom();
  const wide = padBbox(b, 30000);
  const key = [b.map((x) => x.toFixed(1)).join(), z > 6.5, s.showIncidents, s.showRadars, s.showCameras, incidentList.value.length, radarList.value.length, cameraList.value.length, reports.value.map((r) => r.id).join()].join('|');
  if (!force && key === drawn) return;
  drawn = key;
  const list: Hazard[] = [...reports.value];
  if (z > 6.5) {
    if (s.showIncidents) list.push(...incidentList.value.filter((h) => inBbox(h.at, wide) && (z > 9 || h.kind !== 'works')));
    if (s.showRadars && z > 8) list.push(...radarList.value.filter((h) => inBbox(h.at, wide)));
  }
  view.showHazards(list);
  view.showCameras(s.showCameras && z > 8 ? cameraList.value.filter((c) => inBbox(c.at, wide)) : []);
}

let lastLoad = '';
export function loadAround() {
  const c = view.center, z = view.map.getZoom();
  if (z < 8) return;
  const k = c.map((x) => Math.floor(x * 2)).join() + Math.floor(Date.now() / 24e4);
  if (k === lastLoad) return;
  lastLoad = k;
  loadTraffic([c]).then(() => paintTraffic());
  syncReports(padBbox(view.box, 20000));
}

// --- arranque -------------------------------------------------------------------------------------------------

// Los mensajes del viaje (parada añadida o no, sin conexión) salen como el resto de avisos breves
setToast((t) => say(t));

// Al volver la conexión: tráfico, incidencias y avisos de la zona otra vez al día
onReconnect.add(() => {
  lastLoad = '';
  loadAround();
});

/** Ya hay mapa. La interfaz se enseña antes de crearlo. */
export const mapUp = signal(false);
export function startMap(el: HTMLElement) {
  const last = JSON.parse(localStorage.getItem('camara') ?? 'null') as { center: LngLat; zoom: number } | null;
  const s = settings.value;
  const q = gfx.value;
  view.init(el, { dark: dark.value, satellite: s.satellite, relief: s.relief && q.extras, buildings3d: s.buildings3d && q.extras, lite: q.lite, trafficKey: s.trafficKey || undefined }, last ?? { center: [-3.7038, 40.2], zoom: 5.4 }, {
    poi: (p) => openPlace({ id: `poi:${p.name}:${p.at.join()}`, name: p.name, kind: TILE_KIND[p.cls] ?? 'Lugar', icon: TILE_ICON[p.cls] ?? 'marker', at: p.at }, { fly: false }),
    hold: (at) => !session.value && openPoint(at),
    tap: () => {
      if (sheet.value) sheet.value = null;
      else if (screen.value.id === 'place') back();
    },
    place: (id) => {
      if (screen.value.id === 'sightsmap') {
        const x = tour.value?.list.find((y) => y.id === id);
        if (x) push({ id: 'sight', sight: x });
        return;
      }
      const p = id === 'parked' ? parkedPlace() : results.value?.list.find((x) => x.id === id);
      if (p) { if (id !== 'parked') selectResult(id); openPlace(p, { fly: false }); }
    },
    hazard: (id) => {
      const h = [...reports.value, ...incidentList.value, ...radarList.value].find((x) => x.id === id);
      if (h) sheet.value = { id: 'hazard', h };
    },
    camera: (id) => {
      const c = cameraList.value.find((x) => x.id === id);
      if (c) sheet.value = { id: 'camera', c };
    },
    route: (i) => choose(i),
    moved: () => {},
  }, q);
  view.onSlow = mapIsSlow;
  view.cursor('dot');
  // Siguiendo la posición, la cámara «termina de moverse» en cada imagen: guardar dónde está, buscar avisos y repintar sesenta veces
  // por segundo no sirve de nada. Se hace al parar, y si no para, cada dos segundos
  let later = 0, since = 0, hand = false;
  view.map.on('moveend', (e) => {
    if (view.follow === 'nav' || view.resizing) return;
    const now = performance.now();
    hand ||= !!(e as { originalEvent?: Event }).originalEvent;
    since ||= now;
    clearTimeout(later);
    later = window.setTimeout(settle, now - since > 2000 ? 0 : 160);
  });
  function settle() {
    const byHand = hand;
    since = 0; hand = false;
    if (view.follow === 'nav') return;
    mapSettled(byHand);
    const c = view.center;
    try {
      localStorage.setItem('camara', JSON.stringify({ center: c, zoom: +view.map.getZoom().toFixed(2) }));
    } catch { /* sin espacio */ }
    view.set({ spain: inSpain(c) });
    paintTraffic();
    loadAround();
  }
  view.map.on('style.load', () => paintTraffic(true));
  view.map.once('load', loadAround);
  effect(() => {
    const t = settings.value, q = gfx.value;
    // El perfil gráfico manda sobre los adornos: en Rendimiento y Ahorro no hay 3D ni relieve
    view.setQuality(q);
    view.set({ dark: dark.value, satellite: t.satellite, relief: t.relief && q.extras, buildings3d: t.buildings3d && q.extras, lite: q.lite, trafficKey: t.trafficKey || undefined });
  });
  effect(() => {
    void [incidentList.value, radarList.value, cameraList.value, reports.value, settings.value];
    paintTraffic();
  });
  effect(() => {
    const s = screen.value, show = !session.value && !free.value && s.id !== 'plan' && !(s.id === 'place' && s.place.id === 'parked');
    view.showCar(show ? saved.value.parked?.at ?? null : null);
  });
  let first = true;
  effect(() => {
    const f = fix.value;
    if (!f) return;
    view.fix(f);
    view.puckQuality(quality.value);
    if (first) {
      first = false;
      if (!session.value && !free.value && screen.value.id === 'explore') view.setFollow('center');
      loadTraffic([[f.lng, f.lat]]).then(() => paintTraffic());
    }
  });
}

/**
 * Viaje que se quedó a medias. Si lo que se cerró fue solo la página (Android recupera memoria en plena ruta), sigue sin preguntar; si
 * fue la app, se ofrece seguir. En los dos casos por la misma ruta, sin volver a pedirla.
 */
export async function takeUpTrip(auto: boolean) {
  const trip = unfinished();
  if (!trip) return void (auto && host?.navStop());
  const again = async () => {
    stack.value = [{ id: 'explore' }];
    if (await pickUp(trip).catch(() => false)) return;
    if (auto) host?.navStop();
    plan.value = { ...plan.value, from: null, stops: trip.stops, mode: trip.mode, routes: [], sel: 0 };
    stack.value = [{ id: 'explore' }, { id: 'plan' }];
    void compute();
  };
  if (auto) return again();
  offered = () => void again();
  const ask = () => { if (offered && !session.value) say(`Ibas hacia ${trip.stops[trip.stops.length - 1].name}`, 'Seguir', takeIt, 15000); };
  // Android puede haber vuelto a abrir la aplicación con la pantalla apagada: hasta que se encienda no lo vería nadie
  if (document.visibilityState === 'visible') ask();
  else document.addEventListener('visibilitychange', ask, { once: true });
}
/** La ruta que se ofrece seguir. Vale aunque la pregunta ya se haya ido de la pantalla: también se pide tocando la notificación. */
let offered: (() => void) | null = null;
function takeIt() {
  const go = offered;
  offered = null;
  if (go && !session.value) go();
}
on('seguir', takeIt);

export const parkedPlace = (): Place | null => (saved.value.parked ? { id: 'parked', name: 'Tu coche', kind: 'Aparcamiento', icon: 'car', at: saved.value.parked.at, tags: {} } : null);
export const setHome = (p: Place) => batch(() => { save({ home: p }); say('Casa guardada'); });
export const setWork = (p: Place) => batch(() => { save({ work: p }); say('Trabajo guardado'); });
