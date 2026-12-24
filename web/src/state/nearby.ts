/**
 * Sitios de un tipo: cerca, en la zona visible, en todo el municipio, la provincia o el país, a pie de ruta,
 * alrededor del destino o en otro sitio. Salen de los paquetes de lugares (Live Places), que no dependen de
 * que un servidor de consultas esté libre; OpenStreetMap en vivo queda como respaldo donde no hay paquete.
 *
 * Se enseña lo más cercano en cuanto llega y se sigue leyendo hacia fuera. «No hay» y «no se ha podido
 * buscar» son cosas distintas y se dicen de forma distinta.
 */
import { signal } from '@preact/signals';
import { alongRoute, around, inArea, overpassRaw, within, type Category } from '../api/overpass.ts';
import { stations } from '../api/fuel.ts';
import { inSpain, provincesAlong } from '../api/spain.ts';
import { countryName, whereOf } from '../api/world.ts';
import { timeAt } from '../api/routing.ts';
import { atlas, getPointer, packInfo } from '../atlas/live.ts';
import type { AtlasMuni, Area, Finder } from '../atlas/set.ts';
import { offlineNearby } from '../offline/regions.ts';
import { view } from '../map/view.ts';
import { detourEstimate } from '../nav/smartstops.ts';
import { muniAt, muniNamed, sameMuni } from '../search/area.ts';
import { gazetteer } from '../search/gazetteer.ts';
import { closest } from '../explore/sights.ts';
import { fold } from '../search/text.ts';
import type { FuelStation, Place } from '../types.ts';
import { noFilters, passes, type Facets, type Filters } from '../util/facts.ts';
import { Line, bboxOf, dist, inBbox, padBbox, simplify, type BBox, type LngLat } from '../util/geo.ts';
import { ministryHours, openNow, openState } from '../util/hours.ts';
import { split } from '../util/live.ts';
import { findPlace } from '../api/search.ts';
import { fix } from './location.ts';
import { nav, session } from './nav.ts';
import { conn } from './net.ts';
import { settings } from './settings.ts';
import { plan, push, stack } from './app.ts';

/** Dónde buscar sitios de una categoría. */
export type Scope =
  | { kind: 'near' }
  | { kind: 'view' }
  | { kind: 'muni'; name?: string; cc?: string }
  | { kind: 'region' }
  | { kind: 'country'; cc: string }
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
  /** no se ha podido buscar (con botón para repetir); vacío si la búsqueda ha ido bien aunque no haya nada */
  error: string;
  sort: 'near' | 'cheap';
  /** se está buscando a pie de ruta, sin salir de la navegación */
  route: boolean;
  /** todo lo encontrado; `list` es lo que pasa los filtros */
  all: Place[];
  /** pendientes de confirmar, apartados de la lista hasta que se piden */
  weak: Place[];
  /** se ha pedido verlos también */
  withWeak: boolean;
  filters: Filters;
  scope: Scope;
  /** nombre del municipio, la provincia o el país */
  area?: string;
  muni?: { name: string; region?: string; cc?: string } | null;
  /** hasta qué distancia se ha mirado todo (metros) */
  radius?: number;
  /** quedan zonas por mirar */
  more: boolean;
  /** cuántos se ven en la lista; «Mostrar más» lo amplía */
  shown: number;
  /** avisos para el usuario (antigüedad de los datos sin conexión, cobertura parcial) */
  notes: string[];
  pre?: Pre;
  /** centro de la búsqueda */
  at: LngLat;
}
export const results = signal<Results | null>(null);
let resCtl: AbortController | null = null;
/** Lector de la búsqueda en curso, para seguir con «Mostrar más». */
let finder: Finder | null = null;
let again: (() => void) | null = null;
/** Repite la última búsqueda (botón «Reintentar»). */
export const retry = () => again?.();

export const FAIL = 'No se ha podido completar la búsqueda. Comprueba la conexión y vuelve a intentarlo.';
const PAGE = 60;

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
/** ¿Sirve esa cocina? Etiqueta de OSM, categoría de los datos abiertos o el nombre. */
const CUISINE_WORDS: Record<string, RegExp> = { italian: /ital|pizz|trattoria|pasta/, chinese: /chin|wok/, japanese: /japo|sushi|ramen/, mexican: /mexic|taco/, indian: /indi|hindu|curry/, kebab: /kebab|turc|doner/, burger: /burger|hamburg/, vegetarian: /vegetar|vegan/, seafood: /marisc|pescad|seafood/, grill: /asador|parrill|brasa|grill/, tapas: /tapas/, regional: /tradicional|casera|regional|leones|gallego|asturian|vasc/ };
export const ofCuisine = (p: Place, c: string) => {
  const t = p.tags ?? {}, re = CUISINE_WORDS[c];
  return (t.cuisine ?? '').includes(c) || (t['atajo:cat'] ?? '').includes(c) || (!!re && re.test(fold(p.name)));
};

/** Junta listas de varias fuentes sin repetir el mismo sitio (mismo sitio = muy cerca y del mismo tipo o nombre). */
export function mergeLists(base: Place[], extra: Place[]): Place[] {
  const out = [...base], ids = new Set(base.map((p) => p.id));
  for (const p of extra) {
    if (ids.has(p.id)) continue;
    const twin = out.find((o) => {
      const d = dist(o.at, p.at);
      return d < 40 || (d < 150 && (fold(o.name).includes(fold(p.name)) || fold(p.name).includes(fold(o.name))));
    });
    if (twin) {
      twin.tags = { ...(p.tags ?? {}), ...(twin.tags ?? {}) };
      twin.live ??= p.live;
      twin.src = [...new Set([...(twin.src ?? ['osm']), ...(p.src ?? [])])];
    } else out.push(p);
  }
  return out;
}

/** «Datos de lugares del 23/12/2026», cuando se usan sin conexión y no son de ahora. */
const dataNote = (l: Place[]) => { const v = l.find((p) => p.live)?.live?.ver; return v ? [`Sin conexión: datos de lugares del ${v.split('-').reverse().join('/')}.`] : []; };

/**
 * Busca sitios de una categoría. `how`: true = zona visible (compatibilidad), o un ámbito. `pre` son los
 * matices de lo escrito (marca, cocina, abierto).
 */
export async function openCategory(cat: Category, how: boolean | Scope = false, pre?: Pre) {
  resCtl?.abort();
  const ctl = (resCtl = new AbortController()), sig = ctl.signal;
  finder = null;
  again = () => void openCategory(cat, how, pre);
  const ses = session.value, s = nav.value;
  let scope: Scope = typeof how === 'object' ? how : how ? { kind: 'view' } : ses && s ? { kind: 'route' } : { kind: 'near' };
  if (scope.kind === 'route' && !(ses && s) && !plan.value.routes.length) scope = { kind: 'near' };
  if (scope.kind === 'dest' && !destination()) scope = { kind: 'near' };
  const route = scope.kind === 'route';
  const line = route ? (ses?.route ?? plan.value.routes[plan.value.sel]).line : null, from = route ? (s?.d ?? 0) : 0;
  const me: LngLat | null = fix.value ? [fix.value.lng, fix.value.lat] : null;
  const seen = me && inBbox(me, view.box);
  let at: LngLat = scope.kind === 'place' ? scope.at : scope.kind === 'dest' ? destination()! : scope.kind === 'view' ? view.center : me && (seen || view.map.getZoom() < 9) ? me : view.center;
  // Los filtros se mantienen al buscar otra vez la misma categoría
  const prev = results.value;
  const filters = prev?.cat.id === cat.id ? prev.filters : { ...noFilters(), open: !!pre?.open };
  results.value = { cat, list: [], all: [], weak: [], withWeak: false, filters, loading: true, error: '', sort: cat.id === 'fuel' ? 'cheap' : 'near', route: route && !!ses, scope, more: false, shown: PAGE, notes: [], pre, at };
  if (!(route && ses) && !stack.value.some((x) => x.id === 'results')) push({ id: 'results' });
  const keep = (p: Place) => (!pre?.brand || ofBrand(p, pre.brand)) && (!pre?.cuisine || ofCuisine(p, pre.cuisine));
  const show = (list: Place[], extra: Partial<Results> = {}, done = false) => {
    if (sig.aborted || !results.value) return;
    const r = results.value, { sure: all, weak } = split(sortResults(list.filter(keep), r.sort, at, route), r.withWeak);
    results.value = { ...r, ...extra, all, weak, list: filtered(all, r.filters, at, route), loading: !done };
    paintResults();
  };
  const fail = () => { if (!sig.aborted && results.value) results.value = { ...results.value, loading: false, error: conn.value === 'offline' ? 'Sin conexión y sin datos guardados de esta zona. Descárgala en «Mapas sin conexión» para buscar aquí sin red.' : FAIL }; };
  const fit = (box?: BBox) => {
    if (sig.aborted || scope.kind === 'view' || route || !view.map) return;
    const all = results.value?.all ?? [];
    if (box) view.bounds(box, { maxZoom: 15 });
    else if (all.length) view.bounds(bboxOf([at, ...all.slice(0, 14).map((p) => p.at)]), { maxZoom: 15.5 });
  };

  try {
    // Gasolineras de España: del Ministerio, con el precio de hoy
    if (cat.id === 'fuel' && !(scope.kind === 'country' && scope.cc !== 'ES')) {
      const l = await fuelIn(scope, at, line, from, sig).catch(() => null);
      if (sig.aborted) return;
      if (l?.list.length) {
        show(l.list, { area: l.area, muni: l.area ? { name: l.area } : undefined, radius: l.radius, notes: [] }, true);
        return fit(l.box);
      }
    }
    // Zona donde buscar
    let area: Area | null = null, name: string | undefined, muni: AtlasMuni | null = null;
    if (scope.kind === 'route') area = { kind: 'route', line: line!, from, to: Math.min(line!.length, from + 150000), width: 700 };
    else if (scope.kind === 'view') area = { kind: 'box', box: view.box, at };
    else if (scope.kind === 'country') { at = await anchor(scope.cc, me); area = { kind: 'country', cc: scope.cc, at }; name = countryName(scope.cc); }
    else if (scope.kind === 'muni' || scope.kind === 'region') {
      muni = await findMuni(scope, at, sig);
      if (muni) {
        if (scope.kind === 'muni') { if (!inBbox(at, muni.box)) at = mid(muni.box); area = { kind: 'muni', muni, at }; name = muni.name; }
        else { const r = await atlas.regionOf(muni, sig); if (r) { area = { kind: 'region', cc: muni.cc, region: r.name, munis: r.munis, box: r.box, at }; name = r.name; } }
      }
    } else area = { kind: 'near', at, max: Math.max(60000, cat.near) };
    if (sig.aborted) return;
    if (name) results.value = { ...results.value!, area: name, at, ...(muni ? { muni: { name: muni.name, region: muni.region, cc: muni.cc } } : {}) };

    // Los paquetes de lugares; si en unos segundos no han dado nada, se pregunta también en vivo
    let got = false, live: Promise<Place[] | null> | null = null, liveList: Place[] = [], ok = false;
    const askLive = () => (live ??= liveSearch(cat, scope, at, line, from, keep, sig).then((l) => { liveList = l; if (!got && l.length) show(l, { notes: [] }); return l; }, (e) => { if (sig.aborted) throw e; return null; }));
    if (area) {
      const patience = setTimeout(() => { if (!got && !sig.aborted && conn.value !== 'offline') void askLive()?.catch(() => {}); }, 6000);
      try {
        const { finder: f, missing } = await atlas.find(cat, area, sig);
        finder = f;
        const list = () => (route ? alongLine(f.all, line!, from) : f.all);
        const extra = (): Partial<Results> => ({ radius: scope.kind === 'near' || scope.kind === 'dest' || scope.kind === 'place' ? Math.min(f.complete, 60000) : undefined, more: !f.done });
        const part = () => { if (list().some(keep)) got = true; show(mergeLists(list(), liveList), extra()); };
        // Municipios y rutas, enteros; lo demás, por entregas desde lo más cercano
        const whole = scope.kind === 'muni' || scope.kind === 'route';
        do await f.next(whole ? Infinity : 24, { signal: sig, keep, dist: scope.kind === 'near' || scope.kind === 'dest' || scope.kind === 'place' ? (p) => dist(at, p.at) : undefined, onPart: part, budget: whole ? 200 : 36 });
        while (whole && !f.done && !sig.aborted);
        ok = f.read > 0 && f.failed.length === 0 && !(missing.length && !f.all.length);
        if (missing.length && !f.all.length) ok = false;
        if (ok || f.all.length) {
          clearTimeout(patience);
          show(mergeLists(list(), liveList), { ...extra(), notes: conn.value === 'offline' ? dataNote(f.all) : [] }, true);
          return fit(muni && scope.kind === 'muni' ? muni.box : undefined);
        }
      } catch (e) {
        if (sig.aborted) return;
      } finally {
        clearTimeout(patience);
      }
    }
    if (conn.value === 'offline') {
      const l = await offlineNearby([cat.id], at, 40000).catch(() => []);
      return l.length ? show(l, { notes: [] }, true) : fail();
    }
    const l = await askLive();
    if (sig.aborted) return;
    if (l) { show(l, { notes: [] }, true); fit(); } else fail();
  } catch (e) {
    if (!sig.aborted) fail();
  }
}

const mid = (b: BBox): LngLat => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
/** Punto de partida para buscar en un país: donde está el usuario si es ese; si no, su ciudad más conocida. */
async function anchor(cc: string, me: LngLat | null): Promise<LngLat> {
  const { countryAt } = await import('../api/world.ts');
  if (me && countryAt(me) === cc) return me;
  const c = view.center;
  if (countryAt(c) === cc && view.map.getZoom() > 6) return c;
  return (await gazetteer())?.capital(cc)?.at ?? c;
}
async function findMuni(scope: Scope & { kind: 'muni' | 'region' }, at: LngLat, sig: AbortSignal): Promise<AtlasMuni | null> {
  if (scope.kind === 'muni' && scope.name) {
    const g = await gazetteer(), t = g?.best(scope.name, at, scope.cc) ?? null;
    const m = (await atlas.muniNamed(scope.name, scope.cc ?? t?.cc ?? 'ES', t?.at ?? at, sig).catch(() => null)) ?? (t ? await atlas.muniAt(t.at, sig).catch(() => null) : null);
    if (m) return m;
    // Una aldea o un barrio: el municipio al que pertenece
    const p = t ?? (await findPlace(scope.name, at, sig).catch(() => null));
    return p ? atlas.muniAt(p.at, sig).catch(() => null) : null;
  }
  return atlas.muniAt(at, sig).catch(() => null);
}

/** Lo que cae a menos de 700 m de la ruta, con lo que falta para llegar. */
function alongLine(l: Place[], line: Line, from: number): Place[] {
  return l.flatMap((p) => { const x = line.passes(p.at, 700).find((y) => y.d >= from - 50); return x ? [{ ...p, ahead: Math.max(0, x.d - from) } as Place] : []; });
}

/** Respaldo: OpenStreetMap en vivo. Lanza si no contesta nadie. */
async function liveSearch(cat: Category, scope: Scope, at: LngLat, line: Line | null, from: number, keep: (p: Place) => boolean, sig: AbortSignal): Promise<Place[]> {
  if (scope.kind === 'route') return alongRoute(cat, line!, from, sig);
  if (scope.kind === 'view') return within(cat, view.box, sig);
  if (scope.kind === 'muni') {
    const m = scope.name ? await muniNamed(overpassRaw, (n) => findPlace(n, at, sig), scope.name, sig) : await muniAt(overpassRaw, at, sig);
    if (m) return inArea(cat, m.area, sig);
  }
  let r = cat.near, l = await around(cat, at, r, sig);
  if (l.filter(keep).length < 8 && r < 40000) { r = Math.min(40000, r * 5); l = await around(cat, at, r, sig); }
  return l;
}

/** Gasolineras del Ministerio en cada ámbito. */
/** Las más cercanas de un tipo, para enseñarlas al escribir. Las gasolineras de España, del registro oficial (con precio). */
export async function nearestOf(id: string, at: LngLat, n: number, sig: AbortSignal): Promise<Place[]> {
  if (id === 'fuel' && inSpain(at)) {
    const l = await fuelNear(at, null, null).catch(() => [] as Place[]);
    if (l.length) return l.map((p) => ({ p, d: dist(at, p.at) })).sort((a, b) => a.d - b.d).slice(0, n).map((x) => x.p);
  }
  return closest(id, at, 25000, n, sig);
}
async function fuelIn(scope: Scope, at: LngLat, line: Line | null, from: number, sig: AbortSignal): Promise<{ list: Place[]; area?: string; box?: BBox; radius?: number } | null> {
  if (scope.kind === 'route') return { list: await fuelNear(at, null, line!.slice(from, from + 120000)) };
  if (!inSpain(at) && !(scope.kind === 'muni' && scope.name)) return null;
  if (scope.kind === 'view') return { list: await fuelNear(at, view.box, null) };
  if (scope.kind === 'muni' || scope.kind === 'region') {
    const m = await findMuni(scope, at, sig);
    if (!m || m.cc !== 'ES') return null;
    const reg = scope.kind === 'region' ? await atlas.regionOf(m, sig) : null, box = reg?.box ?? m.box, fuel = settings.value.fuel;
    const all = (await stations(provincesAlong([[box[0], box[1]], [box[2], box[3]], [box[0], box[3]], [box[2], box[1]], mid(m.box), at]))).filter((x) => x.prices[fuel]);
    const names = new Set(reg?.munis.map((x) => fold(x.name)));
    return { list: all.filter((x) => (reg ? names.has(fold(x.town)) || inBbox(x.at, box) && reg.munis.some((y) => sameMuni(x.town, y.name)) : sameMuni(x.town, m.name))).map(fuelPlace), area: reg?.name ?? m.name, box };
  }
  if (scope.kind === 'country') return null;
  return { list: await fuelNear(at, null, null), radius: 15000 };
}
export async function fuelNear(at: LngLat, box: BBox | null, line: LngLat[] | null): Promise<Place[]> {
  const near = padBbox([at[0], at[1], at[0], at[1]], 15000);
  const corners: LngLat[] = line ? simplify(line, 3000) : [at, [near[0], near[1]], [near[2], near[3]], [near[0], near[3]], [near[2], near[1]]];
  const all = await stations(provincesAlong(corners));
  const fuel = settings.value.fuel, ok = all.filter((s) => s.prices[fuel]);
  if (line) {
    const l = new Line(line);
    return ok.flatMap((s) => { const p = l.passes(s.at, 700)[0]; return p ? [{ ...fuelPlace(s), ahead: p.d } as Place] : []; });
  }
  if (box) return ok.filter((s) => inBbox(s.at, box)).map(fuelPlace);
  // Todas las de 15 km a la redonda, ordenadas por precio o distancia
  return ok.filter((s) => dist(at, s.at) < 15000).map(fuelPlace);
}

/** Enseña más filas y, si se acaban, sigue buscando más lejos. */
export async function showMore() {
  const r = results.value;
  if (!r) return;
  if (r.list.length > r.shown) results.value = { ...r, shown: r.shown + PAGE };
  const f = finder, sig = resCtl?.signal;
  if (!f || f.done || r.list.length > r.shown + PAGE || !sig) return;
  results.value = { ...results.value!, loading: true };
  const keep = (p: Place) => (!r.pre?.brand || ofBrand(p, r.pre.brand)) && (!r.pre?.cuisine || ofCuisine(p, r.pre.cuisine));
  await f.next(PAGE, { signal: sig, keep, budget: 48 }).catch(() => []);
  if (sig.aborted || !results.value) return;
  const { sure: all, weak } = split(sortResults(mergeLists(f.all.filter(keep), r.all.filter((p) => !p.live)), results.value.sort, r.at, r.route), results.value.withWeak);
  results.value = { ...results.value, all, weak, list: filtered(all, results.value.filters, r.at, r.route), shown: results.value.shown + PAGE, loading: false, more: !f.done, radius: r.radius === undefined ? undefined : Math.min(f.complete, 60000) };
  paintResults();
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
  const all = sortResults(r.all, sort, r.at, r.route);
  results.value = { ...r, sort, all, list: filtered(all, r.filters, r.at, r.route) };
}

/** Enseña también los pendientes de confirmar, cada uno en su sitio de la lista. */
export function showWeak() {
  const r = results.value;
  if (!r) return;
  const all = sortResults([...r.all, ...r.weak], r.sort, r.at, r.route);
  results.value = { ...r, all, weak: [], withWeak: true, list: filtered(all, r.filters, r.at, r.route) };
  paintResults();
}

/** Lo que se sabe de cada resultado para filtrar y para enseñarlo en la fila (llegada y desvío en ruta). */
export function facetsOf(p: Place, at: LngLat, route: boolean): Facets {
  const t = p.tags ?? {};
  const oh = t.opening_hours ?? (p.fuel?.hours ? ministryHours(p.fuel.hours) ?? undefined : undefined);
  const x: Facets = { tags: t, open: oh ? openNow(openState(oh, new Date(), whereOf(p.at))) : null, meters: route ? aheadOf(p) ?? 0 : dist(at, p.at), price: p.fuel?.prices[settings.value.fuel] };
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
  results.value = { ...r, filters: f, list: filtered(r.all, f, r.at, r.route) };
  paintResults();
}

/** Pone los resultados en el mapa. En las gasolineras el color dice si son baratas o caras. */
export function paintResults(selected?: string) {
  const r = results.value;
  if (!r || !view.map) return;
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
  finder = null;
  results.value = null;
  if (view.map) view.showPlaces([]);
}
/** ¿Hay paquete de lugares de ese país? Para ofrecer «Otro país» solo donde se puede buscar. */
export const countriesWithPlaces = async () => Object.keys((await getPointer())?.paises ?? {}).filter((cc) => cc !== 'ZZ').map((cc) => ({ cc, name: countryName(cc), n: packInfo(cc)?.n ?? 0 })).sort((a, b) => a.name.localeCompare(b.name, 'es'));
