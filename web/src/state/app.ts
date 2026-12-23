import { parseGpx, stopsFromGpx } from '../api/gpx.ts';
import { conn, onReconnect } from './net.ts';
import { gfx, mapSlow } from './graphics.ts';
import { batch, computed, effect, signal } from '@preact/signals';
import { fetchRoutes, timeAt } from '../api/routing.ts';
import { withTraffic } from '../api/live.ts';
import { alongRoute, around, detailsAt, inArea, overpassRaw, within, type Category } from '../api/overpass.ts';
import { findPlace, openIndex, reverse } from '../api/search.ts';
import { muniAt, muniNamed, sameMuni, type Muni } from '../search/area.ts';
import { appCategoryOfPlace } from '../search/categories.ts';
import { toPlace as openToPlace } from '../search/openindex.ts';
import { fold } from '../search/text.ts';
import { stations } from '../api/fuel.ts';
import { inSpain, provincesAlong } from '../api/spain.ts';
import { isAbort } from '../api/http.ts';
import { sunAltitude } from '../api/extras.ts';
import { TILE_ICON, TILE_KIND } from '../api/kinds.ts';
import { host, on } from '../native/bridge.ts';
import type { Sight } from '../api/explore.ts';
import type { RouteHazard } from '../nav/hazards.ts';
import type { Camera, FuelStation, Hazard, Mode, Place, Route } from '../types.ts';
import { Line, dist, inBbox, padBbox, simplify, bboxOf, type BBox, type LngLat } from '../util/geo.ts';
import { noFilters, passes, type Facets, type Filters } from '../util/facts.ts';
import { ministryHours, openState } from '../util/hours.ts';
import { detourEstimate } from '../nav/smartstops.ts';
import { view } from '../map/view.ts';
import { batteryFree, fix, openBatterySettings, precise, quality, requestLocation } from './location.ts';
import { addRecent, save, saved, set, settings } from './settings.ts';
import { cameraList, incidentList, loadTraffic, onRoute, radarList } from './traffic.ts';
import { reports, syncReports } from './reports.ts';
import { arrived, free, nav, reroute, session, start, startFree, stop, unfinished, setToast } from './nav.ts';

// --- pantallas -----------------------------------------------------------------------------------------

export type SearchFor = 'go' | 'from' | 'stop' | 'home' | 'work' | 'detour';
export type Screen =
  | { id: 'explore' }
  | { id: 'search'; for: SearchFor; text?: string }
  | { id: 'place'; place: Place; loading: boolean }
  | { id: 'results' }
  | { id: 'plan' }
  | { id: 'settings' }
  | { id: 'offline' }
  | { id: 'about' }
  | { id: 'licenses' }
  | { id: 'sights' }
  | { id: 'sight'; sight: Sight }
  | { id: 'itinerary' }
  | { id: 'privacy' }
  | { id: 'usage' }
  | { id: 'categories' }
  | { id: 'gpsdiag' }
  | { id: 'etastats' }
  | { id: 'myplan' };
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

/** Botón atrás. Devuelve false si no queda nada que cerrar y hay que salir de la app. */
export function back(): boolean {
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

export function openPlace(p: Place, o: { fly?: boolean; replace?: boolean } = {}) {
  placeCtl?.abort();
  const ctl = (placeCtl = new AbortController());
  const needs = !p.tags && !p.fuel && !p.id.startsWith('pt:') && p.kind !== 'Dirección' && p.kind !== 'Calle';
  const s: Screen = { id: 'place', place: p, loading: needs };
  stack.value = o.replace || screen.value.id === 'place' ? [...stack.value.slice(0, -1), s] : [...stack.value, s];
  sheet.value = null;
  if (stack.value.some((x) => x.id === 'results')) paintResults(p.id);
  else view.showPlaces([{ p }], p.id);
  if (o.fly !== false) view.go(p.at, 15.5);
  if (!needs) return;
  detailsAt(p.name, p.at, ctl.signal)
    .catch(() => null)
    .then((d) => {
      const cur = screen.value;
      if (ctl.signal.aborted || cur.id !== 'place' || cur.place.id !== p.id) return;
      const place = d ? { ...d, id: p.id, kind: d.kind ?? p.kind, icon: p.icon ?? d.icon, address: p.address ?? d.address } : p;
      stack.value = [...stack.value.slice(0, -1), { id: 'place', place, loading: false }];
      if (!place.address) fillAddress(place);
    });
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

/** Dónde buscar sitios de una categoría. */
export type Scope =
  | { kind: 'near' }
  | { kind: 'view' }
  | { kind: 'muni'; name?: string }
  | { kind: 'route' }
  | { kind: 'dest' }
  | { kind: 'place'; name: string; at: LngLat };

/** Matices que vienen de lo escrito: «Mercadona», «italiano», «abierto», «barata». */
export interface Pre {
  brand?: string;
  cuisine?: string;
  open?: boolean;
  cheap?: boolean;
}

export interface Results {
  cat: Category;
  list: Place[];
  loading: boolean;
  error: string;
  sort: 'near' | 'cheap';
  /** se está buscando a pie de ruta, sin salir de la navegación */
  route: boolean;
  /** todo lo encontrado; `list` es lo que pasa los filtros */
  all: Place[];
  filters: Filters;
  scope: Scope;
  /** municipio de «Todo el municipio» */
  muni?: Muni | null;
  /** radio usado alrededor de un punto (metros) */
  radius?: number;
  /** cuántos se ven en la lista; «Mostrar más» lo amplía */
  shown: number;
  /** avisos para el usuario: cobertura parcial, fuentes sin respuesta */
  notes: string[];
  pre?: Pre;
  /** centro de la búsqueda */
  at: LngLat;
}
export const results = signal<Results | null>(null);
let resCtl: AbortController | null = null;

const fuelPlace = (s: FuelStation): Place => ({ id: s.id, name: s.name, kind: 'Gasolinera', icon: 'fuel', address: [s.address, s.town].filter(Boolean).join(', '), at: s.at, fuel: s, src: ['ministerio'] });

/** Destino del plan o de la navegación en curso. */
export function destination(): LngLat | null {
  const st = plan.value.stops;
  return st.length ? st[st.length - 1].at : null;
}

/** ¿El sitio es de esa marca o lo dice su nombre? */
const ofBrand = (p: Place, brand: string) => {
  const b = fold(brand);
  return [p.name, p.tags?.brand, p.tags?.operator].some((x) => x && fold(x).includes(b));
};
/** ¿Sirve esa cocina? Etiqueta de OSM, categoría del índice abierto o el nombre. */
const CUISINE_WORDS: Record<string, RegExp> = { italian: /ital|pizz|trattoria|pasta/, chinese: /chin|wok/, japanese: /japo|sushi|ramen/, mexican: /mexic|taco/, indian: /indi|hindu|curry/, kebab: /kebab|turc|doner/, burger: /burger|hamburg/, vegetarian: /vegetar|vegan/, seafood: /marisc|pescad|seafood/, grill: /asador|parrill|brasa|grill/, tapas: /tapas/, regional: /tradicional|casera|regional|leones|gallego|asturian|vasc/ };
const ofCuisine = (p: Place, c: string) => {
  const t = p.tags ?? {}, re = CUISINE_WORDS[c];
  return (t.cuisine ?? '').includes(c) || (t['atajo:cat'] ?? '').includes(c) || (!!re && re.test(fold(p.name)));
};

/** Junta listas de varias fuentes sin repetir el mismo sitio (mismo sitio = muy cerca y del mismo tipo o nombre). */
function mergeLists(base: Place[], extra: Place[]): Place[] {
  const out = [...base];
  for (const p of extra) {
    const twin = out.find((o) => {
      const d = dist(o.at, p.at);
      return d < 40 || (d < 150 && (fold(o.name).includes(fold(p.name)) || fold(p.name).includes(fold(o.name))));
    });
    if (twin) {
      twin.tags = { ...(p.tags ?? {}), ...(twin.tags ?? {}) };
      twin.src = [...new Set([...(twin.src ?? ['osm']), ...(p.src ?? [])])];
    } else out.push(p);
  }
  return out;
}

/** Sitios del índice abierto de esa categoría (los que no están en OSM salen de aquí). */
async function openOfCategory(cat: Category, near: { at: LngLat; r: number } | null, box: BBox | null, signal: AbortSignal): Promise<Place[]> {
  if (cat.id === 'fuel' || cat.id === 'charge') return [];
  try {
    const l = box ? await openIndex.within(box, signal) : near ? await openIndex.around(near.at, near.r, signal) : [];
    return l.filter((o) => appCategoryOfPlace(o.cat, o.name) === cat.id).map((o) => ({ ...openToPlace(o), tags: { ...openToPlace(o).tags, 'atajo:cat': o.cat } }));
  } catch (e) {
    if (signal.aborted) throw e;
    return [];
  }
}

/**
 * Busca sitios de una categoría. `how`: true = zona visible (compatibilidad), o un ámbito: cerca de mí
 * (se amplía el radio hasta encontrar suficientes), todo el municipio (límite real), en mi ruta,
 * alrededor del destino o en otro sitio. `pre` son los matices de lo escrito (marca, cocina, abierto).
 */
export async function openCategory(cat: Category, how: boolean | Scope = false, pre?: Pre) {
  resCtl?.abort();
  const ctl = (resCtl = new AbortController());
  const ses = session.value, s = nav.value;
  let scope: Scope = typeof how === 'object' ? how : how ? { kind: 'view' } : ses && s ? { kind: 'route' } : { kind: 'near' };
  if (scope.kind === 'route' && !(ses && s)) scope = { kind: 'near' };
  if (scope.kind === 'dest' && !destination()) scope = { kind: 'near' };
  const route = scope.kind === 'route';
  const me: LngLat | null = fix.value ? [fix.value.lng, fix.value.lat] : null;
  const seen = me && inBbox(me, view.box);
  const at: LngLat = scope.kind === 'place' ? scope.at : scope.kind === 'dest' ? destination()! : scope.kind === 'view' ? view.center : me && (seen || view.map.getZoom() < 9) ? me : view.center;
  // Los filtros se mantienen al buscar otra vez la misma categoría
  const prev = results.value;
  const filters = prev?.cat.id === cat.id ? prev.filters : { ...noFilters(), open: !!pre?.open };
  results.value = { cat, list: [], all: [], filters, loading: true, error: '', sort: cat.id === 'fuel' ? 'cheap' : 'near', route, scope, shown: 60, notes: [], pre, at };
  if (!route && !stack.value.some((x) => x.id === 'results')) push({ id: 'results' });
  const keep = (l: Place[]) => l.filter((p) => (!pre?.brand || ofBrand(p, pre.brand)) && (!pre?.cuisine || ofCuisine(p, pre.cuisine)));
  const show = (list: Place[], extra: Partial<Results> = {}, done = false) => {
    if (ctl.signal.aborted) return;
    const r = results.value!;
    const all = sortResults(keep(list), r.sort, at, route);
    results.value = { ...r, ...extra, all, list: filtered(all, r.filters, at, route), loading: !done };
    paintResults();
  };
  try {
    const notes: string[] = [];
    let list: Place[] = [];
    if (scope.kind === 'route') {
      if (cat.id === 'fuel') list = await fuelNear(at, null, ses!.route.line.slice(s!.d, s!.d + 120000));
      if (!list.length) list = await alongRoute(cat, ses!.route.line, s!.d, ctl.signal);
      show(list, {}, true);
    } else if (scope.kind === 'view') {
      if (cat.id === 'fuel' && inSpain(at)) list = await fuelNear(at, view.box, null);
      if (!list.length) list = await within(cat, view.box, ctl.signal);
      show(list);
      const extra = await openOfCategory(cat, null, view.box, ctl.signal);
      if (extra.length) notes.push(OPEN_NOTE);
      show(mergeLists(list, extra), { notes }, true);
    } else if (scope.kind === 'muni') {
      const muni = scope.name ? await muniNamed(overpassRaw, (n) => findPlace(n, at, ctl.signal), scope.name, ctl.signal) : await muniAt(overpassRaw, at, ctl.signal);
      if (ctl.signal.aborted) return;
      if (!muni) {
        results.value = { ...results.value!, loading: false, error: scope.name ? `No se encuentra el municipio «${scope.name}».` : 'No se ha podido saber en qué municipio estás. Prueba con «Cerca de mí» o «Buscar aquí».' };
        return;
      }
      results.value = { ...results.value!, muni };
      if (cat.id === 'fuel') {
        const box = muni.box ?? padBbox([at[0], at[1], at[0], at[1]], 20000);
        const corners: LngLat[] = [[box[0], box[1]], [box[2], box[3]], [box[0], box[3]], [box[2], box[1]], at];
        const fuel = settings.value.fuel;
        list = (await stations(provincesAlong(corners))).filter((x) => x.prices[fuel] && sameMuni(x.town, muni.name)).map(fuelPlace);
      } else list = await inArea(cat, muni.area, ctl.signal);
      show(list, { muni });
      if (muni.box) {
        const extra = (await openOfCategory(cat, null, muni.box, ctl.signal)).filter((p) => !p.address || fold(p.address).includes(fold(muni.name)));
        if (extra.length) notes.push(OPEN_NOTE);
        list = mergeLists(list, extra);
      }
      notes.push(cat.id === 'fuel' ? 'Gasolineras del municipio según el Ministerio, con sus precios.' : 'Límite municipal de OpenStreetMap (IGN). Puede faltar algún establecimiento que no esté en los datos abiertos.');
      if (muni.box && view.map) view.bounds(muni.box, { maxZoom: 15 });
      show(list, { muni, notes }, true);
      return;
    } else {
      // Cerca: se empieza con el radio de la categoría y se amplía hasta tener suficientes (máx. 50 km)
      let r = cat.near;
      if (cat.id === 'fuel' && inSpain(at)) {
        list = await fuelNear(at, null, null);
        show(list, { radius: 15000 });
      } else {
        list = await around(cat, at, r, ctl.signal);
        show(list, { radius: r });
        while (keep(list).length < 12 && r < 50000 && !ctl.signal.aborted) {
          r = Math.min(50000, r * 3);
          list = await around(cat, at, r, ctl.signal);
          show(list, { radius: r });
        }
      }
      const extra = await openOfCategory(cat, { at, r: Math.max(r, 3000) }, null, ctl.signal);
      if (extra.length) notes.push(OPEN_NOTE);
      list = mergeLists(list, extra);
      show(list, { radius: r, notes }, true);
    }
    if (ctl.signal.aborted) return;
    const all = results.value!.all;
    if (all.length && scope.kind !== 'view' && !route) view.bounds(bboxOf([at, ...all.slice(0, 14).map((p) => p.at)]), { maxZoom: 15.5 });
  } catch (e) {
    if (isAbort(e) || ctl.signal.aborted) return;
    results.value = { ...results.value!, loading: false, error: online.value ? 'El buscador de sitios no responde. Inténtalo otra vez.' : 'Sin conexión: no se pueden buscar sitios.' };
  }
}

const OPEN_NOTE = 'Incluye sitios del índice abierto (Overture), que no están en OpenStreetMap: pueden no estar al día.';

/**
 * «Qué ver cerca»: el mismo módulo (Explore) desde el menú pequeño, el completo, el buscador y la lista
 * de categorías; mismos resultados, filtros y selección, porque es la misma pantalla y el mismo estado.
 */
export function openSights(o: { family?: boolean } = {}) {
  if (o.family) sightsFamily.value = true;
  push({ id: 'sights' });
}
/** Abre una categoría; «Qué ver cerca» va siempre al módulo Explore. */
export const openAnyCategory = (c: Category) => (c.id === 'sights' ? openSights() : openCategory(c));
/** Se ha pedido «con niños» al buscar: Explore empieza con el filtro de planes en familia. */
export const sightsFamily = signal(false);

/** Enseña más filas de la lista (y en el mapa). */
export function showMore() {
  const r = results.value;
  if (r) results.value = { ...r, shown: r.shown + 60 };
}

async function fuelNear(at: LngLat, box: [number, number, number, number] | null, line: LngLat[] | null): Promise<Place[]> {
  const near = padBbox([at[0], at[1], at[0], at[1]], 15000);
  const corners: LngLat[] = line ? simplify(line, 3000) : [at, [near[0], near[1]], [near[2], near[3]], [near[0], near[3]], [near[2], near[1]]];
  const all = await stations(provincesAlong(corners));
  const fuel = settings.value.fuel, ok = all.filter((s) => s.prices[fuel]);
  if (line) {
    const l = new Line(line);
    return ok.flatMap((s) => {
      const p = l.passes(s.at, 700)[0];
      return p ? [{ ...fuelPlace(s), ahead: p.d } as Place] : [];
    });
  }
  if (box) return ok.filter((s) => inBbox(s.at, box)).map(fuelPlace);
  // Todas las de 15 km a la redonda (antes, solo 60): ordenadas por precio o distancia
  return ok.filter((s) => dist(at, s.at) < 15000).map(fuelPlace);
}

export const aheadOf = (p: Place): number | undefined => (p as Place & { ahead?: number }).ahead;

function sortResults(l: Place[], by: Results['sort'], at: LngLat, route: boolean): Place[] {
  const f = settings.value.fuel;
  const near = (p: Place) => (route ? aheadOf(p) ?? 0 : dist(at, p.at));
  return [...l].sort((a, b) => (by === 'cheap' && a.fuel && b.fuel ? (a.fuel.prices[f] ?? 9) - (b.fuel.prices[f] ?? 9) : near(a) - near(b)));
}

export function resort(sort: Results['sort']) {
  const r = results.value;
  if (!r) return;
  const at: LngLat = fix.value ? [fix.value.lng, fix.value.lat] : view.center;
  const all = sortResults(r.all, sort, at, r.route);
  results.value = { ...r, sort, all, list: filtered(all, r.filters, at, r.route) };
}

/** Lo que se sabe de cada resultado para filtrar y para enseñarlo en la fila (llegada y desvío en ruta). */
export function facetsOf(p: Place, at: LngLat, route: boolean): Facets {
  const t = p.tags ?? {};
  const oh = t.opening_hours ?? (p.fuel?.hours ? ministryHours(p.fuel.hours) ?? undefined : undefined);
  const x: Facets = { tags: t, open: oh ? openState(oh)?.open ?? null : null, meters: route ? aheadOf(p) ?? 0 : dist(at, p.at), price: p.fuel?.prices[settings.value.fuel] };
  const ses = session.value, s = nav.value;
  if (route && ses && s) {
    const ahead = aheadOf(p) ?? 0, r = ses.route;
    const pr = r.line.project(p.at, s.d, Math.min(r.line.length, s.d + ahead + 2000));
    x.detour = detourEstimate(pr?.off ?? 0);
    // Tiempo hasta allí con el ritmo de la ruta, corregido como la llegada que se ve en pantalla
    const base = timeAt(r, r.line.length) - timeAt(r, s.d), k = base > 60 && s.left ? s.left / base : 1;
    x.arrive = Date.now() + (timeAt(r, Math.min(r.line.length, s.d + ahead)) - timeAt(r, s.d)) * k * 1000;
  }
  return x;
}

const filtered = (l: Place[], f: Filters, at: LngLat, route: boolean) => l.filter((p) => passes(facetsOf(p, at, route), f, settings.value.evConnector));

export function refilter(f: Filters) {
  const r = results.value;
  if (!r) return;
  const at: LngLat = fix.value ? [fix.value.lng, fix.value.lat] : view.center;
  results.value = { ...r, filters: f, list: filtered(r.all, f, at, r.route) };
  paintResults();
}

/** Pone los resultados en el mapa. En las gasolineras el color dice si son baratas o caras. */
export function paintResults(selected?: string) {
  const r = results.value;
  if (!r) return;
  const f = settings.value.fuel;
  const prices = r.list.flatMap((p) => p.fuel?.prices[f] ?? []).sort((a, b) => a - b);
  const q = (k: number) => prices[Math.floor((prices.length - 1) * k)];
  view.showPlaces(
    r.list.slice(0, Math.max(150, r.shown)).map((p) => {
      const x = p.fuel?.prices[f];
      if (x === undefined) return { p };
      return { p, label: x.toFixed(3).replace('.', ','), color: x <= q(0.3) ? '#1E7F3C' : x >= q(0.75) ? '#B3261E' : '#8A6A00' };
    }),
    selected,
  );
}

export function clearResults() {
  resCtl?.abort();
  results.value = null;
  if (view.map) view.showPlaces([]);
}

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
}
export const plan = signal<Plan>({ from: null, stops: [], mode: 'car', routes: [], sel: 0, loading: false, error: '', hazards: {} });
let planCtl: AbortController | null = null;

export function directions(to: Place, from: Place | null = null) {
  addRecent(to);
  plan.value = { ...plan.value, from, stops: [to], mode: settings.value.mode, routes: [], sel: 0 };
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
  say(`${g.name}: ${l.length} puntos${g.points.length > l.length ? ` (de ${g.points.length})` : ''}`);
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
    let routes = await fetchRoutes({ stops, mode: p.mode, avoid, alternatives: true, signal: ctl.signal });
    if (ctl.signal.aborted) return;
    routes = tag(routes);
    plan.value = { ...plan.value, routes, loading: false };
    drawPlan(true);
    // Lo que sigue mejora la respuesta sin hacer esperar: tráfico, radares, incidencias y cortes
    const key = settings.value.trafficKey;
    if (key) {
      const live = await Promise.all(routes.map((r) => withTraffic(r, key).catch(() => r)));
      if (ctl.signal.aborted) return;
      routes = tag(live.sort((x, y) => x.duration - y.duration));
      plan.value = { ...plan.value, routes, sel: 0 };
      drawPlan(false);
    }
    await loadTraffic(routes.flatMap((r) => simplify(r.line.coords, 1500)));
    if (ctl.signal.aborted) return;
    const hazards = Object.fromEntries(routes.map((r) => [r.id, onRoute(r)]));
    plan.value = { ...plan.value, hazards };
    await dodge(stops, ctl);
  } catch (e) {
    if (isAbort(e) || ctl.signal.aborted) return;
    plan.value = { ...plan.value, loading: false, error: (e as Error).message || 'No se ha podido calcular la ruta.' };
  }
}

/** Si la mejor ruta pasa por una carretera cortada según la DGT, busca otra que la esquive. */
async function dodge(stops: LngLat[], ctl: AbortController) {
  const p = plan.value, best = p.routes[0];
  if (!best || (p.mode !== 'car' && p.mode !== 'moto')) return;
  const cuts = (p.hazards[best.id] ?? []).filter((x) => x.h.kind === 'closed');
  if (!cuts.length) return;
  const clean = p.routes.findIndex((r) => !(p.hazards[r.id] ?? []).some((x) => x.h.kind === 'closed'));
  if (clean > 0) {
    plan.value = { ...p, sel: clean };
    return drawPlan(false);
  }
  const exclude = cuts.flatMap((x) => [x.h.at, ...(x.h.to ? [x.h.to] : [])]);
  const [alt] = await fetchRoutes({ stops, mode: p.mode, avoid: settings.value.avoid, exclude, signal: ctl.signal }).catch(() => []);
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

export function go(simulate = false) {
  const p = plan.value, r = p.routes[p.sel];
  if (!r) return;
  stack.value = [{ id: 'explore' }];
  view.showRoutes([r], 0, planStops().slice(p.from ? 1 : 0));
  start(r, p.stops, simulate);
  if (!simulate && !precise.value) say('Con la ubicación aproximada no se puede guiar bien.', 'Usar la precisa', requestLocation, 12000);
  else if (!simulate && !batteryFree.value && !localStorage.getItem('aviso-bateria')) {
    // Algunos fabricantes cierran las apps en segundo plano aunque estén guiando: se avisa una vez
    localStorage.setItem('aviso-bateria', '1');
    say('Para que Android no corte la ruta con la pantalla apagada, quita a Atajo el ahorro de batería.', 'Ajustar', openBatterySettings, 14000);
  }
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
      const p = id === 'parked' ? parkedPlace() : results.value?.list.find((x) => x.id === id);
      if (p) openPlace(p, { fly: false });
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
  view.onSlow = (slow) => (mapSlow.value = slow);
  view.cursor('dot');
  view.map.on('moveend', () => {
    if (view.follow === 'nav') return;
    const c = view.center;
    try {
      localStorage.setItem('camara', JSON.stringify({ center: c, zoom: +view.map.getZoom().toFixed(2) }));
    } catch { /* sin espacio */ }
    view.set({ spain: inSpain(c) });
    paintTraffic();
    loadAround();
  });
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
  const trip = unfinished();
  if (trip) {
    say(`Ibas hacia ${trip.stops[trip.stops.length - 1].name}`, 'Seguir', () => {
      plan.value = { ...plan.value, from: null, stops: trip.stops, mode: trip.mode, routes: [], sel: 0 };
      stack.value = [{ id: 'explore' }, { id: 'plan' }];
      compute();
    }, 15000);
  }
}

export const parkedPlace = (): Place | null => (saved.value.parked ? { id: 'parked', name: 'Tu coche', kind: 'Aparcamiento', icon: 'car', at: saved.value.parked.at, tags: {} } : null);
export const setHome = (p: Place) => batch(() => { save({ home: p }); say('Casa guardada'); });
export const setWork = (p: Place) => batch(() => { save({ work: p }); say('Trabajo guardado'); });
