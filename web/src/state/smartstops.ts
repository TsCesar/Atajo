import { msg } from '../i18n/index.ts';
import { effect, signal } from '@preact/signals';
import { fetchRoutes } from '../api/routing.ts';
import { overpass, toPlace, type OsmElement } from '../api/overpass.ts';
import { isAbort } from '../api/http.ts';
import { fmtPrice, stations } from '../api/fuel.ts';
import { provinceAt } from '../api/spain.ts';
import { choose, emptyMemory, fuelSavings, interpret, quietBeforeTurn, reasonFor, remember, STOP_CATS, type Candidate, type Context, type Memory, type Pick, type StopCat } from '../nav/smartstops.ts';
import { fmtDist, fmtDur } from '../nav/phrases.ts';
import type { Place, Route } from '../types.ts';
import { dist, simplify } from '../util/geo.ts';
import { compatible, maxPower } from '../util/facts.ts';
import { openNow } from '../util/hours.ts';
import { openAt } from '../util/zone.ts';
import { atlas } from '../atlas/live.ts';
import type { Layer } from '../atlas/format.ts';
import { isTruck, tagsOf } from '../atlas/kinds.ts';
import { appCategoryOfPlace } from '../search/categories.ts';
import { activeTruck, truckRoutes } from './truck.ts';
import { ofCuisine } from './nearby.ts';
import { host, on } from '../native/bridge.ts';
import { addStop, hooks, nav, prompt, session, stopsWith, type Session } from './nav.ts';
import { evNow } from './ev.ts';
import { settings } from './settings.ts';
import { say } from './speaker.ts';
import { enabled } from './features.ts';

/**
 * Smart Stops en marcha: busca sitios a pie de ruta (una consulta por cada 40 km), decide con
 * nav/smartstops.ts y, antes de proponer, calcula el desvío real con el servidor de rutas solo para
 * el elegido. La tarjeta no tapa las indicaciones y desaparece sola.
 */
const KEY = 'paradas-memoria';
function load(): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return m && typeof m.shown === 'object' ? { ...emptyMemory(), ...m } : emptyMemory();
  } catch {
    return emptyMemory();
  }
}
export const stopsMemory = signal<Memory>(load());
const keep = (m: Memory) => {
  stopsMemory.value = m;
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch { /* sin espacio */ }
};
export const forgetStops = () => {
  localStorage.removeItem(KEY);
  stopsMemory.value = emptyMemory();
};

export const CAT_ICON: Record<StopCat, string> = { rest: 'coffee', fuel: 'gas-pump', charge: 'charging-station', food: 'fork-knife', cafe: 'coffee', wc: 'toilet', sight: 'binoculars', parking: 'letter-circle-p', market: 'shopping-cart', hotel: 'bed' };
export const CAT_SHORT: Record<StopCat, string> = { rest: msg('paradas.area_de_descanso'), fuel: msg('paradas.gasolinera'), charge: msg('paradas.recarga'), food: msg('paradas.restaurante'), cafe: msg('paradas.cafeteria'), wc: msg('paradas.aseos'), sight: msg('paradas.que_ver'), parking: msg('paradas.aparcamiento'), market: msg('paradas.supermercado'), hotel: msg('paradas.alojamiento') };

const camper = () => settings.value.mode === 'truck' && activeTruck.value?.kind === 'autocaravana', electric = () => settings.value.mode === 'car' && settings.value.motor === 'electrico';
/** Tipos de parada que valen para el vehículo: a un eléctrico no se le propone repostar, y las recargas van aunque no se hayan marcado. */
const wanted = (): Record<StopCat, boolean> => { const c = settings.value.stopsCats; return electric() ? { ...c, fuel: false, charge: true } : c; };
/** Qué ofrece un sitio de OpenStreetMap, según sus etiquetas. */
export function catsOf(t: Record<string, string>): StopCat[] {
  const c = new Set<StopCat>();
  if (t.highway === 'services' || t.highway === 'rest_area') c.add('rest');
  if (t.amenity === 'fuel') c.add('fuel');
  if (t.amenity === 'charging_station') c.add('charge');
  if (t.amenity === 'restaurant' || t.amenity === 'fast_food') c.add('food');
  if (t.amenity === 'cafe') c.add('cafe');
  if (t.amenity === 'toilets' || t.toilets === 'yes') c.add('wc');
  if (/^(viewpoint|attraction|museum)$/.test(t.tourism ?? '') || /^(castle|monument)$/.test(t.historic ?? '')) c.add('sight');
  if (t.amenity === 'parking' && !/^(private|no|customers)$/.test(t.access ?? '')) c.add('parking');
  if (t.shop === 'supermarket') c.add('market');
  // Con una autocaravana se duerme en ella: áreas y campings, no hoteles
  if ((camper() ? /^(caravan_site|camp_site)$/ : /^(hotel|motel|guest_house|hostel)$/).test(t.tourism ?? '')) c.add('hotel');
  return [...c];
}

/** Sitios a menos de 250 m entre sí son la misma parada (un área de servicio con su gasolinera y su bar). */
export function toCandidates(els: OsmElement[], route: Route, from: number, to: number, now = new Date()): Candidate[] {
  const raw = els.flatMap((e) => {
    let cats = catsOf(e.tags);
    // Un cargador sin el conector del coche o de los lentos no saca de un apuro en mitad de un viaje
    if (electric() && cats.includes('charge') && (compatible(e.tags, settings.value.evConnector) === false || (maxPower(e.tags) ?? 50) < 20)) cats = cats.filter((c) => c !== 'charge');
    const pr = route.line.project(e.at, from, to);
    if (!cats.length || !pr) return [];
    const oh = e.tags.opening_hours ? openAt(e.tags.opening_hours, e.at, now.getTime()) : null;
    const likes = settings.value.foodLikes, food = cats.includes('food') || cats.includes('cafe');
    return [{ id: e.key ? `lp:${e.key}` : `osm:${e.type[0]}${e.id}`, name: toPlace(e).name, cats, ...(food && likes.length ? { liked: likes.some((k) => ofCuisine({ id: '', name: e.tags.name ?? '', at: e.at, tags: e.tags }, k)) } : {}), ...(food ? { cheap: /^(fast_food|cafe|bar|pub)$/.test(e.tags.amenity ?? '') || e.tags.highway === 'services' } : {}), at: e.at, d: pr.d, off: pr.off, open: oh ? openNow(oh) : e.tags.opening_hours === '24/7' ? true : null, interest: e.tags.wikipedia || e.tags.wikidata ? 0.8 : 0.4, area: e.tags.highway === 'services' || e.tags.highway === 'rest_area', tags: e.tags }];
  });
  raw.sort((a, b) => Number(b.area) - Number(a.area));
  const out: (Candidate & { area: boolean; tags: Record<string, string> })[] = [];
  for (const c of raw) {
    const twin = out.find((o) => dist(o.at, c.at) < 250);
    if (twin) {
      for (const k of c.cats) if (!twin.cats.includes(k)) twin.cats.push(k);
      if (twin.open === null) twin.open = c.open;
      twin.tags = { ...c.tags, ...twin.tags };
    } else out.push({ ...c, cats: [...c.cats] });
  }
  for (const c of out) detailTags.set(c.id, c.tags);
  return out.map(({ area: _, tags: __, ...c }) => c);
}

/** Etiquetas de cada candidato, para «Ver detalles». */
const detailTags = new Map<string, Record<string, string>>();

const FILTERS: Partial<Record<StopCat, string>> & { base: string } = {
  base: 'nwr[highway~"^(services|rest_area)$"]',
  fuel: 'nwr[amenity=fuel]', charge: 'nwr[amenity=charging_station]', food: 'nwr[amenity~"^(restaurant|fast_food|cafe)$"][name]',
  wc: 'nwr[amenity=toilets][access!~"private|no"]', sight: 'nwr[tourism~"^(viewpoint|attraction|museum)$"][name][~"^(wikipedia|wikidata)$"~"."]',
  parking: 'nwr[amenity=parking][access!~"private|no|customers"]', market: 'nwr[shop=supermarket][name]', hotel: 'nwr[tourism~"^(hotel|motel|guest_house|hostel)$"][name]',
};
const CAMPER: typeof FILTERS = {
  ...FILTERS, hotel: 'nwr[tourism~"^(caravan_site|camp_site)$"]',
};
/** Solo se pregunta por lo que está activado: menos datos y menos carga para Overpass. */
const filtersFor = (cats: Record<StopCat, boolean>) => [FILTERS.base, ...STOP_CATS.filter((c) => cats[c.id] && FILTERS[c.id]).map((c) => (camper() ? CAMPER : FILTERS)[c.id]!)].filter((f, i, a) => a.indexOf(f) === i);

let cands: Candidate[] = [];
let span = { route: '', from: -1, to: -1, at: 0 };
let ctl: AbortController | null = null;
/** El cálculo del desvío de la candidata elegida, para poder cancelarlo */
let proposing: AbortController | null = null;
let driving = { since: 0, still: 0, done: 0, m: 0, t: 0 };
let lastCheck = 0;
let busy = false;

/** Lo que hay a pie de ruta según los paquetes de lugares. null si no hay paquete de ese país. */
async function fromPacks(r: Route, from: number, to: number, signal: AbortSignal): Promise<OsmElement[] | null> {
  const on = wanted(), truck = r.mode === 'truck', out: OsmElement[] = [];
  const layers: Layer[] = [truck ? 'camion' : 'servicios', ...(truck ? ['servicios' as const] : []), ...(on.food || on.cafe ? ['comida' as const] : []), ...(on.market ? ['tiendas' as const] : []), ...(on.hotel ? ['alojamiento' as const] : []), ...(on.sight ? ['turismo' as const] : [])];
  const { finder, missing } = await atlas.scan(layers, (p) => {
    if (!p.name && !/services|rest_area|fuel|toilets|parking/.test(p.cat)) return false;
    const t = tagsOf(p), app = p.cat.includes(':') ? null : APP_TAG[appCategoryOfPlace(p.cat, p.name) ?? ''];
    // Un camión no puede parar en cualquier aparcamiento: solo cuentan los suyos
    const tags: Record<string, string> = app ? { ...t, [app[0]]: app[1] } : truck && isTruck(p.cat, t) && t.amenity === 'parking' ? { ...t, highway: 'rest_area' } : t;
    if (truck && tags.amenity === 'parking' && !tags.highway) return false;
    if (p.q >= 35 && catsOf(tags).length) out.push({ id: out.length, key: p.id, type: 'node', at: p.at, tags: { ...tags, ...((p.imp ?? 0) > 0.3 ? { wikidata: p.wd ?? 'si' } : {}) } });
    return false;
  }, { kind: 'route', line: r.line, from, to, width: truck ? 900 : 600 }, signal);
  while (!finder.done && !signal.aborted) await finder.next(Infinity, { signal, budget: 60 });
  return missing.length && !out.length ? null : out;
}
const APP_TAG: Record<string, [string, string]> = { fuel: ['amenity', 'fuel'], charge: ['amenity', 'charging_station'], food: ['amenity', 'restaurant'], fastfood: ['amenity', 'fast_food'], cafe: ['amenity', 'cafe'], wc: ['amenity', 'toilets'], parking: ['amenity', 'parking'], market: ['shop', 'supermarket'], hotel: ['tourism', 'hotel'] };

async function fetchAhead(ses: Session, d: number) {
  const r = ses.route, from = d, to = Math.min(r.line.length, d + 60_000);
  span = { route: r.id, from, to, at: Date.now() };
  ctl?.abort();
  const c = (ctl = new AbortController());
  const pts = simplify(r.line.slice(from, to), 80).slice(0, 150);
  if (pts.length < 2) return;
  const around = pts.map((p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(',');
  try {
    // Los paquetes de lugares; la consulta en vivo, solo donde no los hay
    const els = (await fromPacks(r, from, to, c.signal).catch((e) => { if (c.signal.aborted) throw e; return null; })) ?? (await overpass(`[out:json][timeout:25];(${filtersFor(wanted()).map((f) => `${f}(around:600,${around});`).join('')});out center tags 200;`, c.signal));
    if (c.signal.aborted || !active()) return;
    const list = await withPrices(toCandidates(els, r, from, to), c.signal);
    // Los precios llegan después: la ruta puede haber cambiado entretanto
    if (c.signal.aborted || !active()) return;
    cands = list;
  } catch (e) {
    if (!isAbort(e)) span.at = Date.now() - 4 * 60e3; // reintentar en un minuto
  }
}

const label = (p: Pick, real: boolean) => msg('paradas.min_de_desvio', { x: real ? '+' : '≈ +', x2: Math.max(1, Math.round(p.detour / 60)) });

/** Pausadas en este viaje desde el menú de la ruta (se reactivan al empezar otro). */
export const stopsPaused = signal(false);

/** ¿Siguen activadas? Lo que llega después de desactivarlas se descarta. */
const active = () => settings.value.stopsFreq !== 'off' && !stopsPaused.value && enabled('smart-stops');

/**
 * Precios del Ministerio para las gasolineras candidatas (España) y el ahorro real estimado de cada una
 * frente a la mediana de la ruta, con los litros y el consumo de los ajustes.
 */
async function withPrices(list: Candidate[], signal: AbortSignal): Promise<Candidate[]> {
  const fuel = list.filter((c) => c.cats.includes('fuel'));
  if (fuel.length < 3 || !wanted().fuel || !enabled('smart-stops-fuel')) return list;
  const provs = [...new Set(fuel.map((c) => provinceAt(c.at)?.id).filter((x): x is string => !!x))];
  if (!provs.length) return list;
  const st = await stations(provs).catch(() => []);
  if (signal.aborted || !st.length) return list;
  const type = settings.value.fuel;
  const priced = list.map((c) => {
    if (!c.cats.includes('fuel')) return c;
    let best: (typeof st)[number] | null = null, bd = 120;
    for (const x of st) { const d = dist(x.at, c.at); if (d < bd) { bd = d; best = x; } }
    const price = best?.prices[type];
    return price ? { ...c, price } : c;
  });
  // Sin consumo puesto, el desvío se cuenta con un consumo medio (6,5 l/100 km)
  return fuelSavings(priced, settings.value.fuelLiters, settings.value.consumption || 6.5);
}

async function propose(p: Pick, ses: Session, here: [number, number], left: number, d: number, why: string) {
  busy = true;
  proposing?.abort();
  const c = (proposing = new AbortController());
  let detour = p.detour, real = false;
  const place: Place = { id: p.c.id, name: p.c.name, kind: CAT_SHORT[p.cat], icon: 'marker', at: p.c.at };
  try {
    // Desvío real solo para el elegido, con las paradas en el mismo orden que si se acepta
    const req = { stops: [here, ...stopsWith(ses, place).map((x) => x.at)], avoid: settings.value.avoid, signal: c.signal };
    const [r] = ses.route.mode === 'truck' ? await truckRoutes(req) : await fetchRoutes({ ...req, mode: ses.route.mode });
    detour = Math.max(0, r.duration - left);
    real = true;
  } catch { /* se queda la estimación, marcada con ≈ */ } finally {
    busy = false;
    if (proposing === c) proposing = null;
  }
  // Mientras se calculaba: el viaje puede haber terminado o cambiado de ruta, las recomendaciones pueden
  // estar ya desactivadas, o puede haber salido otro aviso más importante
  if (c.signal.aborted || session.value !== ses || prompt.value || !active() || !wanted()[p.cat]) return;
  // Ni a punto de hacer una maniobra (puede haber llegado mientras se calculaba el desvío)
  const n = nav.value;
  if (n?.next && n.toNext < quietBeforeTurn(n.speed)) return;
  const cap = settings.value.stopsMaxDetour ? settings.value.stopsMaxDetour * 60 : 15 * 60;
  if (detour > cap) return void keep(remember(stopsMemory.value, p, 'shown', Date.now()));
  const pick = { ...p, detour };
  keep(remember(stopsMemory.value, pick, 'shown', Date.now()));
  const what = p.c.cats.map((k) => CAT_SHORT[k]).join(' · ');
  const priceTxt = p.c.price ? ` · ${fmtPrice(p.c.price)}/l` : '';
  const accept = () => {
    keep(remember(stopsMemory.value, pick, 'accepted', Date.now()));
    void addStop(place);
  };
  const dismiss = () => keep(remember(stopsMemory.value, pick, 'dismissed', Date.now()));
  prompt.value = {
    id: `parada:${p.c.id}`, title: p.c.name, detail: `${what}${priceTxt}\n${label(pick, real)} · ${msg('donde.a_dist', { dist: fmtDist(Math.max(0, p.c.d - d)) })}\n${why}`,
    icons: p.c.cats.map((k) => CAT_ICON[k]), yes: msg('paradas.anadir_parada'), no: msg('paradas.descartar'), until: Date.now() + 30_000,
    onYes: accept,
    onNo: dismiss,
    more: () => {
      const cur = prompt.value;
      if (cur?.id === `parada:${p.c.id}`) prompt.value = { ...cur, until: Date.now() + 60_000 };
      stopDetail.value = { pick, real, distance: Math.max(0, p.c.d - d), why, tags: detailTags.get(p.c.id) ?? {}, accept, dismiss };
    },
    voice: !!host?.dictate,
  };
  if (settings.value.voice !== 'all' || !settings.value.stopsVoice) return;
  // Con las manos en el volante: se dice, se pregunta y se escucha la respuesta. Solo con la app delante y si se ha pedido
  const ask = settings.value.stopsReply && !!host?.dictate && document.visibilityState === 'visible';
  const text = msg('paradas.a_de_desvio_la_anado', { que: CAT_SHORT[p.cat], dist: fmtDist(Math.max(0, p.c.d - d)), real: !!(real), dur: fmtDur(detour), pregunta: !!(ask) });
  say({ text, prio: 0 });
  // El micrófono se abre cuando la voz ha terminado, para que el dictado no se oiga a sí mismo
  if (ask) setTimeout(() => { if (prompt.peek()?.id === `parada:${p.c.id}` && document.visibilityState === 'visible') listenAnswer(); }, 900 + (text.length * 75) / settings.value.voiceRate);
}

hooks.push({
  start() {
    stopsPaused.value = false;
    cands = [];
    span = { route: '', from: -1, to: -1, at: 0 };
    driving = { since: Date.now(), still: 0, done: 0, m: 0, t: 0 };
    lastCheck = 0;
  },
  route() {
    // Otra ruta: lo buscado y lo que se estaba calculando ya no vale (sus distancias eran de la anterior)
    span = { route: '', from: -1, to: -1, at: 0 };
    ctl?.abort();
    proposing?.abort();
    cands = [];
  },
  end() {
    ctl?.abort();
    proposing?.abort();
    cands = [];
    stopDetail.value = null;
  },
  state(s, ses) {
    const st = settings.value;
    if (!active() || s.status !== 'going') return;
    const now = Date.now();
    // El tiempo al volante vuelve a cero al llegar a una parada o tras 10 minutos parado
    if (s.stopsDone !== driving.done) driving = { since: now, still: 0, done: s.stopsDone, m: 0, t: now };
    // Distancia conducida (la DGT habla de dos horas o 200 km)
    if (driving.t && now > driving.t) driving.m += Math.min(60, (now - driving.t) / 1000) * s.speed;
    driving.t = now;
    if (s.speed < 1) {
      if (!driving.still) driving.still = now;
      else if (now - driving.still > 10 * 60e3) driving = { ...driving, since: now, m: 0 };
    } else driving.still = 0;
    // Buscar más adelante cada 40 km, como mucho una vez cada 5 minutos
    const stale = span.route !== ses.route.id || s.d > span.from + 40_000;
    if (stale && now - span.at > 5 * 60e3) void fetchAhead(ses, s.d);
    if (busy || prompt.value || now - lastCheck < 20_000) return;
    lastCheck = now;
    const ctx: Context = { now, hour: new Date(now).getHours() + new Date(now).getMinutes() / 60, driven: (now - driving.since) / 1000, drivenM: driving.m, leftS: s.left, leftM: s.remaining, d: s.d, toNext: s.next ? s.toNext : Infinity, speed: s.speed, truck: ses.route.mode === 'truck' && (activeTruck.value?.mma ?? 0) > 3.5 && !camper(), ...(evNow.value ? { battery: { ...evNow.value, end: st.ev.end } } : {}) };
    const pick = choose(cands, ctx, { freq: st.stopsFreq, cats: wanted(), learn: st.stopsLearn && enabled('smart-stops-learning'), maxDetour: st.stopsMaxDetour, minutes: st.stopsMinutes, cheap: st.stopsBudget === 'bajo' }, stopsMemory.value);
    if (pick) void propose(pick, ses, s.at, s.left, s.d, reasonFor(pick, ctx));
  },
});

// Al desactivarlas (o una categoría): se cancela lo que esté en marcha y se quita la tarjeta pendiente
effect(() => {
  const st = settings.value;
  if (st.stopsFreq === 'off' || stopsPaused.value || !enabled('smart-stops')) {
    ctl?.abort();
    proposing?.abort();
    cands = [];
    span = { route: '', from: -1, to: -1, at: 0 };
    stopDetail.value = null;
    if (prompt.peek()?.id.startsWith('parada:')) prompt.value = null;
  }
});

/** «Ver detalles» de la parada propuesta */
export interface StopDetail { pick: Pick; real: boolean; distance: number; why: string; tags: Record<string, string>; accept(): void; dismiss(): void }
export const stopDetail = signal<StopDetail | null>(null);

let listening = '';
export function listenAnswer() {
  const p = prompt.value;
  if (!p || !host?.dictate) return;
  listening = p.id;
  host.dictate(msg('paradas.anadir_parada_o_descartar'));
}
on('dictated', (t: string) => {
  const p = prompt.peek();
  if (!listening || !p || p.id !== listening) return;
  listening = '';
  const a = interpret(t ?? '');
  if (a === 'yes') { prompt.value = null; p.onYes(); }
  else if (a === 'no') { prompt.value = null; p.onNo?.(); say({ text: msg('paradas.descartada'), prio: 0 }); }
  else say({ text: msg('paradas.no_te_he_entendido_usa_los_botones'), prio: 0 });
});

export { STOP_CATS };
