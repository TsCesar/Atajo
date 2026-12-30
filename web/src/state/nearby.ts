/**
 * Sitios de un tipo: cerca, en la zona visible, en todo el municipio, la provincia o el país, a pie de ruta,
 * alrededor del destino o en otro sitio. Salen de los paquetes de lugares (Live Places), que no dependen de
 * que un servidor de consultas esté libre; OpenStreetMap en vivo queda como respaldo donde no hay paquete.
 *
 * Se enseña lo más cercano en cuanto llega y se sigue leyendo hacia fuera hasta tener el municipio entero. Cada
 * sitio sabe de qué municipio es, así que los de los pueblos de al lado salen también, pero distinguidos. «No hay»
 * y «no se ha podido buscar» son cosas distintas y se dicen de forma distinta.
 */
import { fmtDay } from '../nav/phrases.ts';
import { compare, dec, low, msg } from '../i18n/index.ts';
import { catName } from '../i18n/kinds.ts';
import { signal } from '@preact/signals';
import { alongRoute, around, inArea, overpassRaw, roadLines, within, type Category } from '../api/overpass.ts';
import { stations } from '../api/fuel.ts';
import { getJson, health } from '../api/http.ts';
import { inSpain, provinceAt, provincesAlong } from '../api/spain.ts';
import { countryBox, countryName } from '../api/world.ts';
import { timeAt } from '../api/routing.ts';
import { atlas, getPointer, packInfo } from '../atlas/live.ts';
import type { AtlasMuni, Area, Finder } from '../atlas/set.ts';
import { offlineNearby } from '../offline/regions.ts';
import { view } from '../map/view.ts';
import { detourEstimate } from '../nav/smartstops.ts';
import { muniAt, muniNamed, sameMuni } from '../search/area.ts';
import { gazetteer } from '../search/gazetteer.ts';
import type { Intent, Need } from '../search/intent.ts';
import { CARTO, onTheMap, sitesOfKind } from '../search/official.ts';
import { plainRegion, regionNamed } from '../search/regions.ts';
import { cuisineLabel, cuisinesOf } from '../search/words.ts';
import { closest } from '../explore/sights.ts';
import { fold } from '../search/text.ts';
import { CATEGORIES } from '../search/catalog.ts';
import type { FuelStation, Place } from '../types.ts';
import { filterCount, noFilters, passes, type Facets, type Filters, type Offer } from '../util/facts.ts';
import { Line, bboxOf, dist, inBbox, padBbox, simplify, type BBox, type LngLat } from '../util/geo.ts';
import { ministryHours, openNow } from '../util/hours.ts';
import { openAt } from '../util/zone.ts';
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
  | { kind: 'muni'; name?: string; cc?: string; at?: LngLat }
  | { kind: 'region'; name?: string; cc?: string }
  | { kind: 'country'; cc: string }
  | { kind: 'route' }
  | { kind: 'dest' }
  | { kind: 'place'; name: string; at: LngLat }
  /** a pie de una carretera: «A-66» */
  | { kind: 'road'; ref: string };

/** Matices que vienen de lo escrito: «Mercadona», «italiano», «abierto», «barata», «de guardia». */
export type Pre = Pick<Intent, 'brand' | 'cuisine' | 'open' | 'cheap' | 'allday' | 'guard' | 'best' | 'maxKm' | 'others'> & { needs?: Need[]; /** se ha buscado por este nombre y no consta: se enseñan los de su tipo, y se dice */ asked?: string; /** lo escrito llevaba una errata: lo que se ha entendido */ guess?: string };
/** Municipio donde se busca. Cada sitio del paquete lleva el identificador del suyo. */
export interface Here { id: number; cc: string; name: string; region?: string }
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
  /** municipio de referencia, para separar lo de aquí de lo de los pueblos de al lado */
  here?: Here;
  /** se ven todos, los del municipio o los de los demás */
  who: 'all' | 'here' | 'other';
  /** con «abierto ahora» puesto, cuántos se quedan fuera porque nadie dice su horario */
  unsure: number;
  /** elegido, en la lista y en el mapa a la vez */
  sel?: string;
  /** hasta qué distancia se ha mirado todo (metros) */
  radius?: number;
  /** quedan zonas por mirar */
  more: boolean;
  /** cuántos se ven en la lista; «Mostrar más» lo amplía */
  shown: number;
  /** avisos para el usuario (antigüedad de los datos sin conexión, cobertura parcial) */
  notes: string[];
  pre?: Pre;
  /** centro de la búsqueda, y si es donde estás */
  at: LngLat;
  mine: boolean;
}
export const results = signal<Results | null>(null);
let resCtl: AbortController | null = null;
/** El mapa se ha movido a mano desde la última búsqueda: se ofrece «Buscar aquí». */
export const mapMoved = signal(false);
let rest: { at: LngLat; z: number } | null = null;
/** El último movimiento del mapa lo hizo una persona: está mirando otro sitio, y lo que pida es de allí. */
let byHand = false;
/** Lo avisa el mapa cada vez que se para. `hand`: lo ha movido una persona. */
export function mapSettled(hand: boolean) {
  byHand = hand;
  if (!results.value || !view.map) return;
  const c = view.center, z = view.map.getZoom(), b = view.box, w = dist([b[0], c[1]], [b[2], c[1]]);
  if (!hand || !rest) rest = { at: c, z };
  else if (dist(c, rest.at) > w * 0.18 || Math.abs(z - rest.z) > 0.8) mapMoved.value = true;
}
/** Lector de la búsqueda en curso, para seguir con «Mostrar más». */
let finder: Finder | null = null;
/** Qué cuenta como resultado en la búsqueda en curso, para seguir con lo mismo. */
let keepNow: (p: Place) => boolean = () => true;
let again: (() => void) | null = null;
/** Repite la última búsqueda (botón «Reintentar»). */
export const retry = () => again?.();

export const FAIL = msg('comun.no_se_ha_podido_completar_la_busqueda');
const PAGE = 60;

const fuelPlace = (s: FuelStation): Place => ({ town: s.town, id: s.id, name: s.name, kind: 'Gasolinera', icon: 'fuel', address: [s.address, s.town].filter(Boolean).join(', '), at: s.at, fuel: s, src: ['ministerio'] });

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
export const ofCuisine = (p: Place, c: string): boolean => {
  if (c.includes('+')) return c.split('+').some((k) => ofCuisine(p, k));
  const t = p.tags ?? {}, [x] = cuisinesOf(c);
  if (!x) return false;
  if ((c === 'veggie' && /^(yes|only)$/.test(t['diet:vegetarian'] ?? t['diet:vegan'] ?? '')) || (c === 'glutenfree' && /^(yes|only)$/.test(t['diet:gluten_free'] ?? '')) || (c === 'halal' && /^(yes|only)$/.test(t['diet:halal'] ?? ''))) return true;
  return x.test.test(fold(t.cuisine ?? '')) || x.test.test((t['atajo:cat'] ?? '').replace(/_/g, ' ')) || x.test.test(fold(p.name));
};
/** Lo que pide lo escrito y ninguna fuente abierta sabe: se dice, en vez de hacer como que se ha filtrado. */
function honest(cat: Category, pre?: Pre): string[] {
  const l: string[] = [];
  if (pre?.asked) l.push(msg('resultados.no_consta_ningun_sitio_que_se_llame', { nombre: pre.asked }));
  if (pre?.guess) l.push(msg('buscar.por_si_querias_decir', { propuesta: pre.guess }));
  if (pre?.needs?.includes('urgent')) l.push(msg('resultados.salen_los_que_dicen_que_atienden'));
  if (pre?.needs?.includes('fast')) l.push(msg('resultados.solo_salen_los_que_consta_que_llegan_a'));
  if (pre?.needs?.includes('simple')) l.push(msg('resultados.no_hay_precios_abiertos_de'));
  if (pre?.guard) l.push(msg('resultados.ninguna_fuente_abierta_dice_que'));
  if (pre?.cheap && cat.id !== 'fuel' && !pre.needs?.includes('simple')) l.push(msg('resultados.no_hay_precios_fiables_de_estos_sitios'));
  if (pre?.best) l.push(msg('resultados.atajo_no_tiene_valoraciones_fiables'));
  if (pre?.needs?.includes('parking')) l.push(msg('resultados.no_consta_cuales_tienen_aparcamiento'));
  if (pre?.cuisine) l.push(msg('resultados.solo_salen_los_que_consta_que_lo_son'));
  return l;
}
const OFFERS_OF: Partial<Record<Need, Offer>> = { takeaway: 'takeaway', delivery: 'delivery', terrace: 'terrace', wifi: 'wifi', dogs: 'dogs' };
/** Filtros con los que empieza una búsqueda, según lo escrito. */
const asked = (pre?: Pre): Filters => ({ ...noFilters(), open: !!pre?.open, allday: !!pre?.allday, access: !!pre?.needs?.includes('wheelchair'), maxKm: pre?.maxKm ?? 0, minKw: pre?.needs?.includes('fast') ? 50 : 0, urgent: !!pre?.needs?.includes('urgent'), simple: !!pre?.needs?.includes('simple'), offers: (pre?.needs ?? []).flatMap((n) => OFFERS_OF[n] ?? []) });
/** Cómo se titula la lista: «Restaurantes italianos», «Repsol: gasolineras». */
export const titleOf = (cat: Category, pre?: Pre) => (pre?.brand ? `${pre.brand}: ${low(catName(cat))}` : (pre?.cuisine && cuisineLabel(pre.cuisine)) || catName(cat));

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

/** Con menos de estos a esta distancia (m), se le pregunta también al callejero oficial: con más, no hace falta molestarle. */
const FEW = 3, CLOSE = 10000;
const few = (l: Place[], at: LngLat) => l.filter((p) => dist(at, p.at) < CLOSE).length < FEW;
const asking = new Map<string, Promise<Place[]>>();
/**
 * Los de un tipo que constan en el callejero oficial de España en el municipio de un punto y en su provincia. Se recuerda: la lista que sale al
 * escribir y la del mapa piden lo mismo. Sin España, sin red o sin respuesta, ninguno.
 */
async function official(cat: Category, at: LngLat, muni: Promise<AtlasMuni | null> | null, sig: AbortSignal): Promise<Place[]> {
  if (!onTheMap(cat.id) || !inSpain(at) || conn.value === 'offline' || health.resting(new URL(CARTO).hostname)) return [];
  const m = await (muni ?? atlas.muniAt(at, sig).catch(() => null));
  if (!m || m.cc !== 'ES' || sig.aborted) return [];
  const key = `${cat.id}|${m.id}`;
  let p = asking.get(key);
  if (!p) {
    // Sin la señal de quien lo pide: si cambia de pantalla, la respuesta le sirve a la siguiente
    p = sitesOfKind((u, o) => getJson(u, o), cat, m.name, provinceAt(at)?.name ?? null);
    asking.set(key, p); p.catch(() => asking.delete(key));
    if (asking.size > 40) asking.delete(asking.keys().next().value!);
  }
  return p.catch(() => []);
}
/** Añade a una lista los del callejero oficial que no estén ya: un circuito ocupa cientos de metros y cada fuente pone su punto donde quiere. */
const withOfficial = (l: Place[], more: Place[]) => [...l, ...more.filter((p) => !l.some((o) => { const d = dist(o.at, p.at); return d < 150 || (d < 3000 && (fold(o.name).includes(fold(p.name)) || fold(p.name).includes(fold(o.name)))); }))];

/** «Datos de lugares del 23/12/2026», cuando se usan sin conexión y no son de ahora. */
const dataNote = (l: Place[]) => { const v = l.find((p) => p.live)?.live?.ver; return v ? [msg('resultados.sin_conexion_datos_de_lugares_del', { dia: fmtDay(v, true) })] : []; };

/** Metros que se leen solos alrededor, como mucho: más allá, a petición («Buscar más lejos»). */
const REACH = 60000;
/** Con el municipio a medias, se sigue leyendo sin que lo pidan hasta tener estos: los más cercanos ya están. */
const ENOUGH = 400;
/** Una lectura cada vez: «Mostrar más» espera a la que esté en marcha. */
let turn: Promise<unknown> = Promise.resolve();
const inTurn = <T>(f: () => Promise<T>): Promise<T> => { const p = turn.then(f, f); turn = p.catch(() => {}); return p; };

/** Vuelve a hacer la lista a partir de todo lo encontrado: filtros, municipio elegido y cuántos no dicen su horario. */
function relist(r: Results): Results {
  const side = r.who === 'all' || !r.here ? r.all : r.all.filter((p) => isHere(p, r.here!) === (r.who === 'here'));
  const fs = side.map((p) => ({ p, x: facetsOf(p, r.at, r.route) })), con = settings.value.evConnector;
  const list = fs.filter(({ x }) => passes(x, r.filters, con)).map(({ p }) => p);
  const unsure = r.filters.open && !r.filters.unsure ? fs.filter(({ x }) => x.open === null && passes({ ...x, open: true }, r.filters, con)).length : 0;
  return { ...r, list, unsure };
}
/** ¿Es del municipio de referencia? Sin saberlo (un dato en vivo), undefined. */
export const isHere = (p: Place, h: Here): boolean | undefined => (p.muni !== undefined && p.live ? p.muni === h.id && p.live.cc === h.cc : p.town ? sameMuni(p.town, h.name) : undefined);

/**
 * Busca sitios de una categoría. `how`: true = zona visible (compatibilidad), o un ámbito. `pre` son los
 * matices de lo escrito (marca, cocina, abierto).
 */
export async function openCategory(cat: Category, how: boolean | Scope = false, pre?: Pre) {
  resCtl?.abort();
  const ctl = (resCtl = new AbortController()), sig = ctl.signal;
  finder = null;
  again = () => void openCategory(cat, how, pre);
  mapMoved.value = false; rest = view.map ? { at: view.center, z: view.map.getZoom() } : null;
  const ses = session.value, s = nav.value;
  let scope: Scope = typeof how === 'object' ? how : how ? { kind: 'view' } : ses && s ? { kind: 'route' } : { kind: 'near' };
  if (scope.kind === 'route' && !(ses && s) && !plan.value.routes.length) scope = { kind: 'near' };
  if (scope.kind === 'dest' && !destination()) scope = { kind: 'near' };
  const route = scope.kind === 'route', around = scope.kind === 'near' || scope.kind === 'dest' || scope.kind === 'place' || scope.kind === 'road';
  const line = route ? (ses?.route ?? plan.value.routes[plan.value.sel]).line : null, from = route ? (s?.d ?? 0) : 0;
  const me: LngLat | null = fix.value ? [fix.value.lng, fix.value.lat] : null;
  const seen = me && inBbox(me, view.box);
  let at: LngLat = scope.kind === 'place' ? scope.at : scope.kind === 'dest' ? destination()! : scope.kind === 'view' ? view.center : scope.kind === 'muni' && scope.at ? scope.at : me && (seen || !byHand || view.map.getZoom() < 9) ? me : view.center;
  // Los filtros se mantienen al buscar otra vez lo mismo en otro sitio
  const prev = results.value, same = prev?.cat.id === cat.id && JSON.stringify(prev.pre ?? {}) === JSON.stringify(pre ?? {});
  const said = honest(cat, pre);
  results.value = {
    cat, list: [], all: [], weak: [], withWeak: false, filters: same ? prev!.filters : asked(pre), loading: true, error: '', who: 'all', unsure: 0,
    sort: same ? prev!.sort : pre?.cheap && cat.id === 'fuel' ? 'cheap' : 'near', route: route && !!ses, scope, more: false, shown: PAGE, notes: said, pre, at, mine: at === me,
  };
  if (!(route && ses) && !stack.value.some((x) => x.id === 'results')) push({ id: 'results' });
  const road = scope.kind === 'road' ? onRoad(scope.ref, at, sig) : null, brand = keeper(pre);
  let along: ((p: Place) => boolean) | null = null;
  const keep = (keepNow = (p: Place) => brand(p) && (!road || !!along?.(p)));
  const show = (list: Place[], extra: Partial<Results> = {}, done = false) => {
    if (sig.aborted || !results.value) return;
    const r = results.value, { sure: all, weak } = split(sortResults(list.filter(keep), r.sort, at, route), r.withWeak);
    results.value = relist({ ...r, ...extra, notes: [...said, ...(extra.notes ?? [])], all, weak, loading: !done });
    paintResults();
  };
  const fail = () => { if (!sig.aborted && results.value) results.value = { ...results.value, loading: false, error: conn.value === 'offline' ? msg('resultados.sin_conexion_y_sin_datos_guardados_de') : FAIL }; };
  /** El mapa se mueve una sola vez por búsqueda, y nada si lo más cercano ya se ve. */
  let fitted = false; if (view.map && scope.kind !== 'view' && !route) view.holdCamera(1500);
  const fit = () => {
    if (fitted || sig.aborted || scope.kind === 'view' || route || !view.map) return;
    const l = results.value?.list.length ? results.value.list : results.value?.all ?? [];
    if (!l.length) return;
    fitted = true; view.holdCamera(0);
    const near = around ? closestGroup(l, at) : l.filter((p) => !results.value!.here || isHere(p, results.value!.here) !== false).slice(0, 300), z = view.map.getZoom();
    const inside = near.filter((p) => inBbox(p.at, view.box)).length;
    if (around && z >= 11.5 && z <= 17 && inBbox(at, view.box) && inside >= Math.min(6, near.length)) return;
    view.bounds(bboxOf([...(around || !near.length ? [at] : []), ...near.map((p) => p.at)]), { maxZoom: 15.5 });
  };

  try {
    if (road) { along = await road; if (sig.aborted) return; }
    // De qué municipio es el punto donde se busca: se averigua a la vez, sin hacer esperar a los resultados
    const place = around ? atlas.muniAt(at, sig).then((m) => { if (m && !sig.aborted && results.value) results.value = relist({ ...results.value, here: { id: m.id, cc: m.cc, name: m.name, region: m.region } }); return m; }).catch(() => null) : null;
    // Gasolineras de España: del Ministerio, con el precio de hoy
    if (cat.id === 'fuel' && !(scope.kind === 'country' && scope.cc !== 'ES')) {
      const l = await fuelIn(scope, at, line, from, sig).catch(() => null);
      if (sig.aborted) return;
      if (road && l) l.list = l.list.filter(keep);
      if (l?.list.length) {
        const here = l.muni && { id: l.muni.id, cc: l.muni.cc, name: l.muni.name, region: l.muni.region };
        show(l.list, { area: l.area, muni: l.area ? { name: l.area } : undefined, radius: l.radius, ...(here ? { here } : {}) }, true);
        await place;
        return fit();
      }
    }
    // Zona donde buscar
    let area: Area | null = null, name: string | undefined, muni: AtlasMuni | null = null;
    if (scope.kind === 'route') area = { kind: 'route', line: line!, from, to: Math.min(line!.length, from + 150000), width: 700 };
    else if (scope.kind === 'view') area = { kind: 'box', box: view.box, at };
    else if (scope.kind === 'country') { at = await anchor(scope.cc, me); area = { kind: 'country', cc: scope.cc, at }; name = countryName(scope.cc); }
    else if (scope.kind === 'region' && scope.name) {
      const r = await regionArea(scope.name, scope.cc ?? 'ES', me && inSpain(me) ? me : at, sig);
      if (r) { area = r.area; name = r.name; at = r.area.at; }
    } else if (scope.kind === 'muni' || scope.kind === 'region') {
      muni = await findMuni(scope, at, sig);
      if (muni) {
        // Desde donde estás si es el tuyo; si no, desde el centro del pueblo
        if (scope.kind === 'muni') { at = me && inBbox(me, muni.box) ? me : inBbox(at, muni.box) ? at : mid(muni.box); area = { kind: 'muni', muni, at }; name = muni.name; }
        else { const r = await atlas.regionOf(muni, sig); if (r) { area = { kind: 'region', cc: muni.cc, region: r.name, munis: r.munis, box: r.box, at }; name = r.name; } }
      } else if (scope.name) {
        // Un barrio, una comarca o una zona que no es un municipio («el Barrio Húmedo»): alrededor de ella
        const p = await findPlace(scope.name, me ?? at, sig).catch(() => null);
        if (sig.aborted) return;
        if (p) return void openCategory(cat, { kind: 'place', name: p.name, at: p.at }, pre);
        results.value = { ...results.value!, loading: false, area: scope.name, error: msg('resultados.no_encuentro_prueba_con_el_nombre_del', { nombre: scope.name }) };
        return;
      }
    } else area = { kind: 'near', at, max: Math.max(REACH, cat.near) };
    if (sig.aborted) return;
    if (name) results.value = { ...results.value!, area: name, at, ...(muni ? { muni: { name: muni.name, region: muni.region, cc: muni.cc } } : {}), ...(muni && scope.kind === 'muni' ? { here: { id: muni.id, cc: muni.cc, name: muni.name, region: muni.region } } : {}) };

    // Los paquetes de lugares; si en unos segundos no han dado nada, se pregunta también en vivo
    let got = false, live: Promise<Place[] | null> | null = null, liveList: Place[] = [], ok = false;
    let list = (): Place[] => [];
    const askLive = () => (live ??= liveSearch(cat, scope, at, line, from, keep, sig).then((l) => { liveList = l; if (l.length) show(mergeLists(list(), l)); return l; }, (e) => { if (sig.aborted) throw e; return null; }));
    if (cat.live && conn.value !== 'offline') void askLive()?.catch(() => {});
    if (area && cat.live !== 'only') {
      const patience = setTimeout(() => { if (!got && !sig.aborted && conn.value !== 'offline') void askLive()?.catch(() => {}); }, 6000);
      try {
        const { finder: f, missing } = await atlas.find(cat, area, sig);
        finder = f;
        list = () => (route ? alongLine(f.all, line!, from) : f.all);
        const d = around ? (p: Place) => dist(at, p.at) : undefined;
        const extra = (): Partial<Results> => ({ radius: around ? Math.min(f.complete, REACH) : undefined, more: !f.done });
        const part = () => { if (list().some(keep)) got = true; show(mergeLists(list(), liveList), extra()); };
        // Municipios y rutas, enteros; lo demás, por entregas desde lo más cercano
        const whole = scope.kind === 'muni' || scope.kind === 'route';
        await inTurn(async () => {
          do await f.next(whole ? Infinity : 24, { signal: sig, keep, dist: d, onPart: () => { part(); fit(); }, budget: whole ? 200 : 36 });
          while (whole && !f.done && !sig.aborted);
        });
        ok = f.read > 0 && f.failed.length === 0 && !(missing.length && !f.all.length);
        if (ok || f.all.length) {
          clearTimeout(patience);
          part(); fit();
          // Lo que falta del municipio, sin que haya que pedirlo
          if (around) await inTurn(async () => {
            const m = await place, far = m ? Math.max(...corners(m.box).map((c) => dist(at, c))) : 0;
            while (!f.done && !sig.aborted && f.complete < Math.min(far, REACH) && f.read < 110 && f.all.filter(keep).length < ENOUGH) await f.next(80, { signal: sig, keep, dist: d, onPart: part, budget: 12 });
          });
          // Al buscar en un municipio, los pueblos de al lado van detrás
          let others: Place[] = [];
          if (scope.kind === 'muni' && muni) others = await outside(cat, muni, at, keep, sig).catch(() => []);
          const l = live && cat.live ? await live : null;
          let all = mergeLists(mergeLists(list(), l ?? liveList), others);
          if ((around || scope.kind === 'muni') && onTheMap(cat.id) && !pre?.brand && few(all, at)) {
            show(all, extra());
            all = withOfficial(all, (await official(cat, at, muni ? Promise.resolve(muni) : place, sig)).filter((p) => dist(at, p.at) < REACH));
          }
          return void show(all, { ...extra(), notes: conn.value === 'offline' ? dataNote(f.all) : [] }, true), fit();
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

/** Qué cuenta como resultado de lo escrito: la marca y la cocina. */
const keeper = (pre?: Pre) => (p: Place) => (!pre?.brand || ofBrand(p, pre.brand)) && (!pre?.cuisine || ofCuisine(p, pre.cuisine));
const corners = (b: BBox): LngLat[] => [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]];
/** Los más cercanos que caben juntos en el mapa: uno suelto a 30 km no aleja el zoom de los doce de aquí al lado. */
function closestGroup(l: Place[], at: LngLat): Place[] {
  const d = l.map((p) => ({ p, d: dist(at, p.at) })).sort((a, b) => a.d - b.d).slice(0, 14);
  let n = Math.min(3, d.length);
  while (n < d.length && d[n].d <= Math.max(1500, d[n - 1].d * 2.5)) n++;
  return d.slice(0, n).map((x) => x.p);
}
/** Los de los municipios de alrededor, de cerca a lejos. */
async function outside(cat: Category, m: AtlasMuni, at: LngLat, keep: (p: Place) => boolean, sig: AbortSignal): Promise<Place[]> {
  const { finder: f } = await atlas.find(cat, { kind: 'near', at, max: 40000 }, sig), other = (p: Place) => keep(p) && !(p.muni === m.id && p.live?.cc === m.cc);
  await f.next(20, { signal: sig, keep: other, dist: (p) => dist(at, p.at), budget: 30 });
  return f.all.filter(other).map((p) => ({ p, d: dist(at, p.at) })).sort((a, b) => a.d - b.d).slice(0, 30).map((x) => x.p);
}

/**
 * Qué sitios están a pie de una carretera: los que quedan a menos de 700 m de ella (una estación de servicio está a la salida, no en el
 * arcén) y los que la llevan en su dirección, que es lo único que hay sin conexión.
 */
async function onRoad(ref: string, at: LngLat, sig: AbortSignal): Promise<(p: Place) => boolean> {
  const [a, b] = ref.split('-'), said = new RegExp(`\\b${a}[- .]?${b}\\b`, 'i'), lines = conn.value === 'offline' ? [] : await roadLines(ref, at, sig).catch(() => [] as LngLat[][]);
  const k = Math.cos((at[1] * Math.PI) / 180) * 111195, m = 111195, cell = 0.02, grid = new Map<string, [LngLat, LngLat][]>();
  for (const l of lines) for (let i = 1; i < l.length; i++) {
    const x0 = Math.floor(Math.min(l[i - 1][0], l[i][0]) / cell) - 1, x1 = Math.floor(Math.max(l[i - 1][0], l[i][0]) / cell) + 1, y0 = Math.floor(Math.min(l[i - 1][1], l[i][1]) / cell) - 1, y1 = Math.floor(Math.max(l[i - 1][1], l[i][1]) / cell) + 1;
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const c = `${x}:${y}`, had = grid.get(c); if (had) had.push([l[i - 1], l[i]]); else grid.set(c, [[l[i - 1], l[i]]]); }
  }
  return (p) => {
    if (said.test(`${p.address ?? ''} ${p.name}`)) return true;
    return (grid.get(`${Math.floor(p.at[0] / cell)}:${Math.floor(p.at[1] / cell)}`) ?? []).some(([u, v]) => {
      const ux = (u[0] - p.at[0]) * k, uy = (u[1] - p.at[1]) * m, dx = (v[0] - u[0]) * k, dy = (v[1] - u[1]) * m, t = Math.max(0, Math.min(1, -(ux * dx + uy * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(ux + t * dx, uy + t * dy) < 700;
    });
  };
}

const mid = (b: BBox): LngLat => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
/** Metros hasta el borde de un recuadro (0 dentro). */
const toBox = (p: LngLat, b: BBox) => dist(p, [Math.min(Math.max(p[0], b[0]), b[2]), Math.min(Math.max(p[1], b[1]), b[3])]);
/** Desde dónde se mide en un país entero: desde aquí si es este o uno cercano; si no, desde su ciudad más conocida. */
async function anchor(cc: string, me: LngLat | null): Promise<LngLat> {
  const { countryAt } = await import('../api/world.ts'), box = countryBox(cc);
  if (me && (countryAt(me) === cc || (box && toBox(me, box) < 1000e3))) return me;
  const c = view.center;
  if (countryAt(c) === cc && view.map.getZoom() > 6) return c;
  return (await gazetteer())?.capital(cc)?.at ?? c;
}
/** Una comunidad, una provincia o una isla por su nombre, de España o de otro país. */
export async function regionArea(name: string, cc: string, at: LngLat, sig: AbortSignal): Promise<{ name: string; area: Extract<Area, { kind: 'region' | 'box' }> } | null> {
  // Las de España, con sus provincias; las del resto del mundo, por su nombre en los paquetes y, si no coincide, por su recuadro
  const r = (cc === 'ES' ? regionNamed(name) : null) ?? (await gazetteer())?.regions?.named(name, cc, cc)[0] ?? null, from = (b: BBox): LngLat => (toBox(at, b) < 400e3 ? at : mid(b));
  const parts = new Set((r?.parts ?? [name]).map(plainRegion)), munis = (await atlas.munis(r?.cc ?? cc, sig).catch(() => [])).filter((m) => m.region && parts.has(plainRegion(m.region)));
  if (!munis.length) return r?.box ? { name: r.name, area: { kind: 'box', box: r.box, cc: r.cc, at: from(r.box) } } : null;
  const box = munis.reduce<BBox>((b, m) => [Math.min(b[0], m.box[0]), Math.min(b[1], m.box[1]), Math.max(b[2], m.box[2]), Math.max(b[3], m.box[3])], [180, 90, -180, -90]);
  return { name: r?.name ?? munis[0].region, area: { kind: 'region', cc: r?.cc ?? cc, region: name, munis, box, at: from(box) } };
}
async function findMuni(scope: Scope & { kind: 'muni' | 'region' }, at: LngLat, sig: AbortSignal): Promise<AtlasMuni | null> {
  if (scope.kind === 'muni' && scope.name) {
    const g = await gazetteer(), t = scope.at && scope.cc ? { at: scope.at, cc: scope.cc } : g?.best(scope.name, at, scope.cc) ?? null;
    const m = (await atlas.muniNamed(scope.name, scope.cc ?? t?.cc ?? 'ES', t?.at ?? at, sig).catch(() => null)) ?? (t ? await atlas.muniAt(t.at, sig).catch(() => null) : null);
    if (m) return m;
    return null;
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
export async function nearestOf(id: string, at: LngLat, n: number, sig: AbortSignal, pre?: Pre, more?: (l: Place[]) => void): Promise<Place[]> {
  if (id === 'fuel' && inSpain(at) && !pre?.brand) {
    const l = await fuelNear(at, null, null).catch(() => [] as Place[]);
    if (l.length) return l.map((p) => ({ p, d: dist(at, p.at) })).sort((a, b) => a.d - b.d).slice(0, n).map((x) => x.p);
  }
  const need = asked(pre), picky = !!(pre?.brand || pre?.cuisine || filterCount(need)), con = settings.value.evConnector, ok = keeper(pre);
  const l = await closest(id, at, picky ? 40000 : 25000, n, sig, picky ? (p) => ok(p) && passes(facetsOf(p, at, false), need, con) : undefined), cat = CATEGORIES.find((c) => c.id === id);
  // Si aquí hay poco, lo que tenga el callejero oficial llega detrás, sin hacer esperar a esto
  if (more && cat && onTheMap(id) && !picky && few(l, at)) void official(cat, at, null, sig).then((x) => {
    const all = withOfficial(l, x.filter((p) => dist(at, p.at) < 25000));
    if (all.length > l.length && !sig.aborted) more(all.sort((a, b) => dist(at, a.at) - dist(at, b.at)).slice(0, n));
  }).catch(() => {});
  return l;
}
async function fuelIn(scope: Scope, at: LngLat, line: Line | null, from: number, sig: AbortSignal): Promise<{ list: Place[]; area?: string; box?: BBox; radius?: number; muni?: AtlasMuni } | null> {
  if (scope.kind === 'route') return { list: await fuelNear(at, null, line!.slice(from, from + 120000)) };
  if ((!inSpain(at) && !(scope.kind === 'muni' && scope.name)) || (scope.kind === 'region' && scope.name)) return null;
  if (scope.kind === 'view') return { list: await fuelNear(at, view.box, null) };
  if (scope.kind === 'muni' || scope.kind === 'region') {
    const m = await findMuni(scope, at, sig);
    if (!m || m.cc !== 'ES') return null;
    const reg = scope.kind === 'region' ? await atlas.regionOf(m, sig) : null, box = reg?.box ?? m.box, fuel = settings.value.fuel;
    const all = (await stations(provincesAlong([[box[0], box[1]], [box[2], box[3]], [box[0], box[3]], [box[2], box[1]], mid(m.box), at]))).filter((x) => x.prices[fuel]);
    const names = new Set(reg?.munis.map((x) => fold(x.name)));
    return { list: all.filter((x) => (reg ? names.has(fold(x.town)) || inBbox(x.at, box) && reg.munis.some((y) => sameMuni(x.town, y.name)) : sameMuni(x.town, m.name))).map(fuelPlace), area: reg?.name ?? m.name, box, ...(reg ? {} : { muni: m }) };
  }
  if (scope.kind === 'country') return null;
  const r = scope.kind === 'road' ? 60000 : AROUND;
  return { list: await fuelNear(at, null, null, r), radius: r };
}
const AROUND = 25000;
export async function fuelNear(at: LngLat, box: BBox | null, line: LngLat[] | null, r = AROUND): Promise<Place[]> {
  const near = padBbox([at[0], at[1], at[0], at[1]], r);
  const corners: LngLat[] = line ? simplify(line, 3000) : [at, [near[0], near[1]], [near[2], near[3]], [near[0], near[3]], [near[2], near[1]]];
  const all = await stations(provincesAlong(corners));
  const fuel = settings.value.fuel, ok = all.filter((s) => s.prices[fuel]);
  if (line) {
    const l = new Line(line);
    return ok.flatMap((s) => { const p = l.passes(s.at, 700)[0]; return p ? [{ ...fuelPlace(s), ahead: p.d } as Place] : []; });
  }
  if (box) return ok.filter((s) => inBbox(s.at, box)).map(fuelPlace);
  return ok.filter((s) => dist(at, s.at) < r).map(fuelPlace);
}

/** Enseña más filas y, si se acaban, sigue buscando más lejos. */
export async function showMore() {
  const r = results.value;
  if (!r) return;
  if (r.list.length > r.shown) results.value = { ...r, shown: r.shown + PAGE };
  const f = finder, sig = resCtl?.signal;
  if (!f || f.done || r.list.length > r.shown + PAGE || !sig) return;
  results.value = { ...results.value!, loading: true };
  const keep = keepNow, near = r.scope.kind === 'near' || r.scope.kind === 'dest' || r.scope.kind === 'place' || r.scope.kind === 'road';
  await inTurn(() => f.next(PAGE, { signal: sig, keep, budget: 48, dist: near ? (p) => dist(r.at, p.at) : undefined })).catch(() => []);
  if (sig.aborted || !results.value) return;
  const now = results.value, { sure: all, weak } = split(sortResults(mergeLists(f.all.filter(keep), now.all.filter((p) => !p.live)), now.sort, r.at, r.route), now.withWeak);
  results.value = relist({ ...now, all, weak, shown: now.shown + PAGE, loading: false, more: !f.done, radius: r.radius === undefined ? undefined : Math.min(f.complete, REACH) });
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
  results.value = relist({ ...r, sort, all: sortResults(r.all, sort, r.at, r.route) });
  paintResults();
}

/** Enseña también los pendientes de confirmar, cada uno en su sitio de la lista. */
export function showWeak() {
  const r = results.value;
  if (!r) return;
  results.value = relist({ ...r, all: sortResults([...r.all, ...r.weak], r.sort, r.at, r.route), weak: [], withWeak: true });
  paintResults();
}

/** Lo que se sabe de cada resultado para filtrar y para enseñarlo en la fila (llegada y desvío en ruta). */
export function facetsOf(p: Place, at: LngLat, route: boolean): Facets {
  const t = p.tags ?? {};
  const oh = t.opening_hours ?? (p.fuel?.hours ? ministryHours(p.fuel.hours) ?? undefined : undefined);
  const x: Facets = { tags: t, name: p.name, open: oh ? openNow(openAt(oh, p.at)) : null, meters: route ? aheadOf(p) ?? 0 : dist(at, p.at), price: p.fuel?.prices[settings.value.fuel] };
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
export function refilter(f: Filters) {
  const r = results.value;
  if (!r) return;
  results.value = relist({ ...r, filters: f, shown: PAGE });
  paintResults();
}
/** Todos, solo los de este municipio o solo los de los demás. */
export function showWho(who: Results['who']) {
  const r = results.value;
  if (!r) return;
  results.value = relist({ ...r, who, shown: PAGE });
  paintResults();
}
/** Elige un sitio: se marca en el mapa y en la lista, aunque estuviera más abajo de lo que se veía. */
export function selectResult(id?: string) {
  const r = results.value;
  if (!r || r.sel === id) return;
  const i = id ? r.list.findIndex((p) => p.id === id) : -1;
  results.value = { ...r, sel: id, shown: i >= r.shown ? i + 20 : r.shown };
  paintResults();
}

/** Pone los resultados en el mapa. En las gasolineras el color dice si son baratas o caras; los de otros municipios, más apagados. */
export function paintResults(selected = results.value?.sel) {
  const r = results.value;
  if (!r || !view.map) return;
  const f = settings.value.fuel;
  const prices = r.list.flatMap((p) => p.fuel?.prices[f] ?? []).sort((a, b) => a - b);
  const q = (k: number) => prices[Math.floor((prices.length - 1) * k)];
  view.showPlaces(
    r.list.slice(0, 1500).map((p) => {
      const x = p.fuel?.prices[f];
      if (x === undefined) return r.here && r.who === 'all' && isHere(p, r.here) === false ? { p, color: OTHER_TOWN } : { p };
      return { p, price: x, label: dec(x, 3, 3), color: x <= q(0.3) ? '#1E7F3C' : x >= q(0.75) ? '#B3261E' : '#8A6A00' };
    }),
    selected,
  );
}
const OTHER_TOWN = '#7D5A6C';
export function clearResults() {
  resCtl?.abort();
  finder = null;
  results.value = null;
  if (view.map) view.showPlaces([]);
}
/** ¿Hay paquete de lugares de ese país? Para ofrecer «Otro país» solo donde se puede buscar. */
export const countriesWithPlaces = async () => Object.keys((await getPointer())?.paises ?? {}).filter((cc) => cc !== 'ZZ').map((cc) => ({ cc, name: countryName(cc), n: packInfo(cc)?.n ?? 0 })).sort((a, b) => compare(a.name, b.name));

/** Dónde hay que buscar según lo escrito. `null`: hace falta encontrar antes un sitio de referencia. */
export function scopeOf(i: Intent): Scope | null {
  const w = i.where;
  if (!w || w.kind === 'me') return { kind: 'near' };
  if (w.kind === 'view' || w.kind === 'route' || w.kind === 'dest' || w.kind === 'muni') return { kind: w.kind };
  if (w.kind === 'region') return { kind: 'region', name: w.name, cc: w.cc };
  if (w.kind === 'country') return { kind: 'country', cc: w.cc };
  if (w.kind === 'road') return { kind: 'road', ref: w.ref };
  if (w.kind === 'place') return w.small && w.at ? { kind: 'place', name: w.name, at: w.at } : { kind: 'muni', name: w.name, cc: w.cc, at: w.at };
  return null;
}
export const preOf = (i: Intent): Pre => ({ brand: i.brand, cuisine: i.cuisine, open: i.open, cheap: i.cheap, allday: i.allday, guard: i.guard, best: i.best, needs: i.needs, maxKm: i.maxKm, others: i.others });
