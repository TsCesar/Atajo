import { lang, langName, low, msg } from '../i18n/index.ts';
import { batch, signal } from '@preact/signals';
import { fetchRoutes as plainRoutes, type RouteRequest } from '../api/routing.ts';
import { limitHere, truckOnRoute, truckRoutes } from './truck.ts';
import { addZones, zonesOnRoute } from './zones.ts';
import { roadAt, withTraffic, type RoadHere } from '../api/live.ts';
import { host, on } from '../native/bridge.ts';
import { leadDistance } from '../nav/hazards.ts';
import { NavEngine, Simulator, type NavState } from '../nav/engine.ts';
import { insertIndex } from '../nav/smartstops.ts';
import { conn, onOffline, onReconnect } from './net.ts';
import { regionFor } from '../offline/regions.ts';
import { fmtClock, fmtDist, fmtDur, heading, sayDist, target, sayDur } from '../nav/phrases.ts';
import { hazardPhrase } from '../nav/sayings.ts';
import { maneuverPng } from '../ui/maneuver.ts';
import { motorized } from '../types.ts';
import type { Fix, Hazard, Place, Route } from '../types.ts';
import { view } from '../map/view.ts';
import { kvDel, kvGet, kvSet } from '../offline/db.ts';
import { fetchTiles, tilesAlong } from '../offline/tiles.ts';
import { angDiff, bearing, dist, Line, simplify, type LngLat } from '../util/geo.ts';
import { fix, gnss, locationMode, motion, muted, onFix, pushFix, turned, useCompass } from './location.ts';
import { gpsNow, toWall } from '../util/clock.ts';
import { save, settings } from './settings.ts';
import { hasVoice, hush, say } from './speaker.ts';
import { audible, incidentList, loadTraffic, onRoute, radarList } from './traffic.ts';
import { reports, syncReports, vote } from './reports.ts';

export interface Session {
  route: Route;
  /** paradas pendientes; la última es el destino */
  stops: Place[];
  sim: boolean;
}

/** Pregunta que se puede responder de un toque en marcha. */
export interface Prompt {
  id: string;
  title: string;
  detail?: string;
  hazard?: Hazard;
  /** iconos de lo que ofrece (paradas inteligentes) */
  icons?: string[];
  yes: string;
  no: string;
  onYes(): void;
  onNo?(): void;
  until: number;
  /** «Ver detalles» (paradas inteligentes) */
  more?(): void;
  /** responder de palabra: se escucha y se interpreta «añadir» o «descartar» */
  voice?: boolean;
}

export const session = signal<Session | null>(null);

/**
 * Enganches del viaje para módulos que observan la navegación sin que esta dependa de ellos
 * (llegada estimada que aprende, paradas inteligentes). `adjust` puede corregir lo que se muestra.
 */
export interface TripHooks {
  start?(ses: Session): void;
  state?(s: NavState, ses: Session): void;
  route?(r: Route, ses: Session): void;
  end?(arrived: boolean, ses: Session): void;
  adjust?(s: NavState, ses: Session): NavState;
}
export const hooks: TripHooks[] = [];
const each = (f: (h: TripHooks) => void) => {
  for (const h of hooks)
    try {
      f(h);
    } catch (e) {
      // Un módulo opcional nunca debe parar la navegación
      console.warn(e);
    }
};
export const nav = signal<NavState | null>(null);
export const rerouting = signal(false);
export const prompt = signal<Prompt | null>(null);
export const arrived = signal<{ place: Place; sim: boolean } | null>(null);
/** Conducción sin destino. */
export const free = signal<{ road: RoadHere | null; alert: { h: Hazard; d: number } | null } | null>(null);

let engine: NavEngine | null = null;
// El acelerómetro solo habla navegando; se reenvía al motor en cuanto cambia
motion.subscribe((m) => engine?.setMotion(m));
turned.subscribe((y) => y && engine?.setTurn(y.v, y.t));
gnss.subscribe((g) => engine?.setSky(g && g.used >= 0 ? g.used : null, gpsNow()));
/** Una posición de hace más de esto no dice dónde se está al empezar: se espera a otra. */
const FRESH_MS = 20_000;
let sim: Simulator | null = null;
let simTimer = 0;
export const simSpeed = signal(1);
let stopFix: (() => void) | null = null;
let clock = 0;
let lastRefresh = 0;
let passed = new Set<string>();
let knownClosures = new Set<string>();
let retryAt = 0;
let upgradeAt = 0;
let offTold = 0;

function makeEngine(route: Route): NavEngine {
  const e = new NavEngine(route, {
    tolerance: settings.value.tolerance,
    say,
    onOffRoute: (f) => reroute(f),
    onArrive: () => finish(),
    onStop: () => {
      const s = session.value;
      if (s && s.stops.length > 1) session.value = { ...s, stops: s.stops.slice(1) };
    },
  });
  e.setHazards(audible(alertsOn(route)));
  // Lo que dicen los sensores solo llega cuando cambia: un motor nuevo tiene que saber lo que ya se sabía
  e.setMotion(motion.value);
  if (turned.value) e.setTurn(turned.value.v, turned.value.t);
  if (gnss.value && gnss.value.used >= 0) e.setSky(gnss.value.used, gnss.value.t);
  return e;
}

/** Desde dónde se pide otra ruta en marcha: la última posición medida o, sin señal, donde se calcula que se va. */
function origin(): Fix | null {
  const s = nav.value;
  return s?.gps === 'estimated' ? { lng: s.at[0], lat: s.at[1], acc: s.uncertainty, speed: s.speed, brg: s.brg, t: gpsNow() } : fix.value;
}

/** Cambia la ruta en marcha sin soltar lo que se sabe de la posición: si se iba calculando, se sigue calculando. */
function swap(route: Route, ses: Session, stops = ses.stops) {
  const old = engine, blind = nav.value?.gps === 'estimated' || nav.value?.gps === 'lost', f = fix.value;
  engine = makeEngine(route);
  session.value = { ...ses, stops, route };
  each((h) => h.route?.(route, session.value!));
  if (sim) {
    sim = new Simulator(route);
    muted.real = true;
  }
  onRouteCache = alertsOn(route);
  const now = gpsNow();
  if (old && blind && !sim) publish(engine.adopt(old, now));
  else if (f) publish(engine.update({ ...f, t: now }));
}

/** `again`: se retoma un viaje cortado, así que no se está al principio de la ruta. */
/** Ya se ha dicho que falta la voz de este idioma: con una vez basta. */
let toldVoice = false;
export function start(route: Route, stops: Place[], simulate = false, again = false) {
  stop(false);
  arrived.value = null;
  engine = makeEngine(route);
  if (again) engine.resume();
  knownClosures = new Set(onRoute(route).filter((x) => x.h.kind === 'closed').map((x) => x.h.id));
  passed = new Set();
  batch(() => {
    session.value = { route, stops, sim: simulate };
    prompt.value = null;
    rerouting.value = false;
    free.value = null;
  });
  stopFix = onFix(onPosition);
  muted.real = simulate;
  locationMode(simulate ? 'browse' : 'nav');
  useCompass(route.mode === 'foot');
  host?.screenOn(true);
  host?.navStart(JSON.stringify({ title: msg('ruta.navegando'), text: stops[stops.length - 1]?.name ?? '' }));
  if (host && !hasVoice.value && !toldVoice && settings.value.voice === 'all') { toldVoice = true; setTimeout(() => toastSay(msg('voz.sin_voz', { idioma: langName(lang) })), 1200); }
  say({ text: route.source === 'sendero' ? msg('ruta.unas_andando_sigue_la_linea', { nombre: stops[stops.length - 1]?.name ?? msg('ruta.ruta_a_pie'), dist: sayDist(route.distance), dur: sayDur(route.duration) }) : again ? msg('ruta.sigo_con_la_ruta_hacia', { nombre: stops[stops.length - 1]?.name ?? msg('ruta.tu_destino') }) : engine.intro(), prio: 1 });

  // Sin una posición de ahora mismo no se da ninguna por buena: el motor espera a que llegue, y la pantalla lo dice
  const f = fix.value, now = gpsNow(), c = route.line.coords[0];
  const first: Fix | null = simulate ? { lng: c[0], lat: c[1], acc: 5, speed: 0, brg: route.line.segBearing(0), t: now } : f && !f.old && now - f.t < FRESH_MS ? { ...f, t: now } : null;
  if (simulate) {
    sim = new Simulator(route);
    simLoop(now);
  }
  each((h) => h.start?.(session.value!));
  publish(first ? engine.update(first) : engine.tick(now));
  view.set({ driving: true });
  view.cursor(route.mode === 'foot' ? 'arrow' : settings.value.cursor);
  view.fix(first ?? { lng: c[0], lat: c[1], acc: 0, speed: 0, brg: route.line.segBearing(0), t: now });
  view.startFollow();
  beat = { native: 0, own: now };
  clock = window.setInterval(ownBeat, 1000);
  lastRefresh = Date.now();
  // Se guarda el mapa del camino por si se pierde la cobertura
  if (!simulate) fetchTiles(tilesAlong(simplify(route.line.coords, 250)).slice(0, 1600), 0).catch(() => {});
}

function simLoop(t: number) {
  clearInterval(simTimer);
  let now = t;
  simTimer = window.setInterval(() => {
    if (!sim) return;
    view.rate = simSpeed.value;
    now = Math.max(now + 1000, gpsNow());
    let f: Fix | null = null;
    for (let i = 0; i < simSpeed.value; i++) f = sim.step(1, now) ?? f;
    if (f) pushFix({ ...f, t: now }, true);
    else {
      const r = session.value?.route;
      const end = r?.line.coords[r.line.coords.length - 1];
      if (end) pushFix({ lng: end[0], lat: end[1], acc: 4, speed: 0, brg: null, t: now }, true);
    }
  }, 1000);
}

function onPosition(f: Fix) {
  if (!engine) return;
  publish(engine.update(f));
}

/** Última vez que dieron el pulso el servicio nativo y el temporizador de la página. */
let beat = { native: 0, own: 0 };
/**
 * El pulso de la página. Si llega tarde, la página ha estado ocupada (sin internet, las rutas se calculan aquí) o dormida, y las posiciones de ese
 * rato están en la cola: se atienden antes de decir que no hay señal. La RC4 no lo miraba, y daba el GPS por perdido teniéndolo.
 */
function ownBeat() {
  const now = gpsNow(), late = now - beat.own > 2200;
  beat.own = now;
  if (!late && now - beat.native > 3500) tick();
}
function tick() {
  if (!engine || !session.value) return;
  const now = Date.now();
  if (!sim) publish(engine.tick(gpsNow()));
  if (nav.value?.status === 'off' && !rerouting.value && now > retryAt && fix.value) reroute(fix.value);
  // Una ruta calculada en el teléfono con la conexión floja se cambia por una en línea en cuanto se puede
  if (session.value.route.source === 'offline' && conn.value === 'online' && !rerouting.value && now > upgradeAt && fix.value && nav.value?.gps === 'ok') {
    upgradeAt = now + 90e3;
    void upgradeOnline(session.value, fix.value);
  }
  if (prompt.value && now > prompt.value.until) prompt.value = null;
  if (now - lastRefresh > 5 * 60e3) refresh();
  else shareIn(nav.value?.at);
}

let lastSync = 0;
/** Con servidor propio, los avisos de los demás se piden cada minuto. */
function shareIn(at?: LngLat) {
  const now = Date.now();
  if (!at || !settings.value.server || now - lastSync < 60e3) return;
  lastSync = now;
  const [x, y] = at;
  syncReports([x - 0.4, y - 0.3, x + 0.4, y + 0.3]).then(placeHazards);
}
// Con la pantalla apagada el navegador frena los temporizadores: el pulso lo da el servicio nativo, con la hora a la que lo dio. Si llega con
// retraso es que la página estaba ocupada y detrás vienen más posiciones: ese no cuenta
on('tick', (at: number | null) => {
  const now = gpsNow();
  if (typeof at === 'number') { beat.native = now; if (now - at > 1200) return; }
  tick();
});

function publish(raw: NavState) {
  const before = nav.value;
  let ses = session.value;
  if (!ses) return;
  // Al retomar un viaje puede haberse pasado ya alguna parada
  const left = ses.route.stops.length - raw.stopsDone;
  if (left > 0 && ses.stops.length > left) session.value = ses = { ...ses, stops: ses.stops.slice(-left) };
  // El motor cuenta con el reloj de las posiciones; la hora de llegada se lee en el del teléfono
  let s = { ...raw, eta: toWall(raw.eta) };
  for (const h of hooks) if (h.adjust) s = h.adjust(s, ses);
  nav.value = s;
  view.update(s, ses.route);
  notify(s, before);
  remember(ses);
  askIfStill(s);
  each((h) => h.state?.(s, ses));
}

const TRIP = 'viaje', LIVE = 'ruta-en-curso';
let savedStops: Place[] | null = null;
let savedAt = 0;
let savedRoute: Route | null = null;
type Kept = Omit<Route, 'line'> & { coords: LngLat[] };

/** Apunta a dónde íbamos, por si el teléfono cierra la app a medio camino. */
function remember(ses: Session) {
  const now = Date.now();
  if (ses.sim) return;
  if (ses.route !== savedRoute) {
    // La ruta entera, para poder seguir por ella también sin conexión
    const { line, ...rest } = (savedRoute = ses.route);
    void kvSet(LIVE, { ...rest, coords: line.coords } satisfies Kept);
  }
  if (ses.stops === savedStops && now - savedAt < 30000) return;
  savedStops = ses.stops;
  savedAt = now;
  try {
    localStorage.setItem(TRIP, JSON.stringify({ t: now, mode: ses.route.mode, stops: ses.stops.map(({ id, name, kind, icon, address, at }) => ({ id, name, kind, icon, address, at })) }));
  } catch { /* sin espacio */ }
}

function forget() {
  savedStops = savedRoute = null;
  localStorage.removeItem(TRIP);
  void kvDel(LIVE);
}

export interface Unfinished {
  mode: Route['mode'];
  stops: Place[];
}

/** Retoma un viaje cortado por la misma ruta que se llevaba, sin volver a calcularla: sirve igual sin conexión. */
export async function pickUp(trip: Unfinished): Promise<boolean> {
  const x = await kvGet<Kept>(LIVE);
  if (!x || x.v.mode !== trip.mode || session.value || !x.v.coords?.length || x.v.stops.length < trip.stops.length) return false;
  const { coords, ...rest } = x.v, route: Route = { ...rest, line: new Line(coords) };
  view.showRoutes([route], 0, trip.stops.map((s, i, a) => ({ at: s.at, icon: i === a.length - 1 ? 'flag-checkered' : 'marker' })));
  start(route, trip.stops, false, true);
  return true;
}

/** Ruta que se quedó a medias hace menos de dos horas. */
export function unfinished(): Unfinished | null {
  try {
    const x = JSON.parse(localStorage.getItem(TRIP) ?? 'null');
    localStorage.removeItem(TRIP);
    return x?.stops?.length && Date.now() - x.t < 2 * 3600e3 ? x : null;
  } catch {
    return null;
  }
}

let lastNote = '';
let lastPng = '';
function notify(s: NavState, before: NavState | null) {
  if (!host || !session.value) return;
  const m = s.next, t = m ? target(m) : {};
  const title = rerouting.value ? msg('ruta.recalculando_la_ruta') : m ? `${fmtDist(s.toNext)}  ${t.hacia ?? t.por ?? heading(m)}` : msg('ruta.navegando');
  const text = msg('ruta.llegada_quedan_y', { rumbo: m ? heading(m) + '. ' : '', hora: fmtClock(s.eta), dist: fmtDist(s.remaining), dur: fmtDur(s.left) });
  const key = title + text;
  if (key === lastNote) return;
  lastNote = key;
  const png = m && (!before || before.nextIndex !== s.nextIndex || !lastPng) ? (lastPng = maneuverPng(m)) : '';
  host.navUpdate(JSON.stringify({ title, text, png, brief: m ? fmtDist(s.toNext) : '' }));
}

/** Al pasar por un aviso de otro conductor se pregunta si sigue ahí. */
function askIfStill(s: NavState) {
  for (const x of onRouteCache) {
    if (!x.h.id.startsWith('rep:') || x.h.mine || passed.has(x.h.id) || x.d > s.d - 30 || x.d < s.d - 400) continue;
    passed.add(x.h.id);
    const h = x.h;
    prompt.value = {
      id: h.id, title: msg('ruta.sigue_ahi', { que: h.label }), hazard: h, yes: msg('ruta.si'), no: msg('ruta.ya_no'), until: Date.now() + 9000,
      onYes: () => vote(h.id, true),
      onNo: () => vote(h.id, false),
    };
    return;
  }
}
let onRouteCache: ReturnType<typeof onRoute> = [];
/** Un camión nunca se desvía por una ruta de coche: la suya se calcula y se comprueba con su perfil. */
async function fetchRoutes(q: RouteRequest): Promise<Route[]> {
  // Si la ruta rodeaba una zona donde no se puede entrar, la nueva también
  const areas = session.value?.route.areas, r = areas ? { ...q, areas } : q, l = await (r.mode === 'truck' ? truckRoutes(r) : plainRoutes(r));
  if (areas) for (const x of l) x.areas = areas;
  return l;
}
const alertsOn = (r: Route) => [...onRoute(r), ...truckOnRoute(r), ...zonesOnRoute(r)].sort((a, b) => a.d - b.d);

/** Vuelve a colocar los avisos sobre la ruta y mira si ha aparecido un corte por delante. */
export function placeHazards() {
  const ses = session.value;
  if (!engine || !ses) return;
  onRouteCache = alertsOn(ses.route);
  engine.setHazards(audible(onRouteCache));
  // Las zonas de una ruta recién calculada se buscan una vez, sin hacer esperar
  if (!ses.route.zones) void addZones([ses.route]).then((some) => some && session.value?.route === ses.route && placeHazards());
  const d = engine.distance;
  const cut = onRouteCache.find((x) => x.h.kind === 'closed' && x.d > d + 800 && !knownClosures.has(x.h.id));
  if (!cut) return;
  knownClosures.add(cut.h.id);
  const left = cut.d - d;
  say({ text: msg('ruta.atencion_a_quieres_esquivarlo', { que: low(cut.h.label), dist: sayDist(left) }), prio: 1, chime: 'alert' });
  const exclude = [cut.h.at, ...(cut.h.to ? [cut.h.to] : [])];
  const ask = (detail: string, onYes: () => void) => {
    prompt.value = { id: cut.h.id, title: msg('ruta.que_a_dist', { que: cut.h.label, dist: fmtDist(left) }), detail, hazard: cut.h, yes: msg('ruta.esquivarlo'), no: msg('ruta.seguir'), until: Date.now() + 25000, onYes };
  };
  const why = [cut.h.road, cut.h.detail].filter(Boolean).join(', ');
  const f = fix.value;
  if (!f) return ask(why, () => fix.value && reroute(fix.value, exclude));
  // Antes de preguntar se calcula la alternativa, para decir lo que cuesta: tiempo, distancia y llegada
  void fetchRoutes({ stops: [[f.lng, f.lat], ...ses.stops.map((p) => p.at)], mode: ses.route.mode, avoid: settings.value.avoid, brg: f.speed && f.speed > 2 ? f.brg : null, exclude })
    .then(([alt]) => {
      if (session.value !== ses) return;
      const s = nav.value, dt = alt.duration - (s?.left ?? alt.duration), dm = alt.distance - (s?.remaining ?? alt.distance);
      const cost = `${dt >= 30 ? msg('ruta.mas', { dur: fmtDur(dt) }) : dt <= -30 ? msg('ruta.menos', { dur: fmtDur(-dt) }) : msg('ruta.mismo_tiempo')} · ${dm >= 0 ? '+' : '−'}${fmtDist(Math.abs(dm))} · ${msg('ruta.llegada_a', { hora: fmtClock(Date.now() + alt.duration * 1000) })}`;
      ask(why ? `${why}\n${cost}` : cost, () => applyRoute(alt, ses));
    })
    .catch(() => session.value === ses && ask(why, () => fix.value && reroute(fix.value, exclude)));
}

/** Pone una ruta ya calculada como la de la navegación en curso (por ejemplo, la que esquiva un corte). */
function applyRoute(route: Route, ses: Session) {
  if (session.value === ses) swap(route, ses);
}

// Sin conexión se sigue con la ruta en memoria y los mapas guardados; al volver, se pone todo al día
onReconnect.add(() => {
  const ses = session.value;
  if (!ses) return;
  void refresh();
  if (nav.value?.status === 'off' && !rerouting.value && fix.value) void reroute(fix.value);
  else if (ses.route.source === 'offline' && fix.value && !rerouting.value) void upgradeOnline(ses, fix.value);
});
/** Sin conexión, ¿puede el teléfono calcular otra ruta si hay un desvío? Lo dice la pantalla de navegación mientras no haya internet. */
export const canReroute = signal(false);
const lookBackup = () => {
  const ses = session.value;
  canReroute.value = !!ses && !!regionFor([ses.route.line.coords[0], ...ses.stops.map((p) => p.at)]);
};
onOffline.add(lookBackup);
session.subscribe(() => conn.value === 'offline' && lookBackup());

/** Al volver la conexión, una ruta calculada sin ella se cambia por una en línea (con tráfico si lo hay). */
async function upgradeOnline(ses: Session, f: Fix) {
  try {
    const [r] = await fetchRoutes({
      stops: [[f.lng, f.lat], ...ses.stops.map((p) => p.at)],
      mode: ses.route.mode,
      avoid: settings.value.avoid,
      brg: f.speed && f.speed > 2 ? f.brg : null,
    });
    if (r.source === 'offline' || session.value !== ses || rerouting.value) return;
    const route = settings.value.trafficKey ? await withTraffic(r, settings.value.trafficKey).catch(() => r) : r;
    applyRoute(route, ses);
    toastSay(msg('ruta.conexion_recuperada_ruta_puesta_al_dia'));
  } catch { /* se sigue con la ruta sin conexión */ }
}

async function refresh() {
  lastRefresh = Date.now();
  const s = nav.value, ses = session.value;
  if (!s || !ses) return;
  const ahead = ses.route.line.at(Math.min(ses.route.line.length, s.d + 30000)).p;
  await loadTraffic([s.at, ahead], 4 * 60e3, ses.route.roads.flatMap((x) => x.refs));
  const [x, y] = s.at;
  await syncReports([x - 0.4, y - 0.3, x + 0.4, y + 0.3]);
  placeHazards();
}

/** Nueva ruta desde donde estamos, respetando las paradas que faltan y el sentido de la marcha. */
export async function reroute(f: Fix, exclude: LngLat[] = []) {
  const ses = session.value;
  if (!ses || rerouting.value) return;
  // Un sendero no se cambia por otro camino: se dice, y la pantalla enseña hacia dónde queda
  if (ses.route.source === 'sendero') {
    if (Date.now() > offTold) say({ text: msg('ruta.te_has_salido_del_sendero'), prio: 1, chime: 'alert' });
    offTold = Date.now() + 90e3;
    return;
  }
  rerouting.value = true;
  retryAt = Date.now() + 8000;
  try {
    const closures = exclude.length ? exclude : [];
    const [r] = await fetchRoutes({
      stops: [[f.lng, f.lat], ...ses.stops.map((p) => p.at)],
      mode: ses.route.mode,
      avoid: settings.value.avoid,
      brg: f.speed && f.speed > 2 ? f.brg : null,
      exclude: closures,
      urgent: true,
    });
    if (session.value !== ses && session.value?.stops !== ses.stops) return;
    const route = settings.value.trafficKey ? await withTraffic(r, settings.value.trafficKey).catch(() => r) : r;
    swap(route, session.value ?? ses);
    loadTraffic(simplify(route.line.coords, 2000), undefined, route.roads.flatMap((x) => x.refs)).then(placeHazards);
  } catch {
    retryAt = Date.now() + 12000;
  } finally {
    rerouting.value = false;
  }
}

/**
 * Añade una parada en su sitio a lo largo de la ruta (delante de la primera parada que queda más
 * lejos), conservando el destino y las demás. La ruta actual sigue guiando hasta que la nueva está
 * lista; si no se puede calcular, se queda la de antes y se dice.
 */
/**
 * Paradas que quedarían al añadir `p`: en su sitio a lo largo de la ruta (delante de la primera parada que
 * queda más lejos). Lo usan tanto añadir la parada como calcular su desvío, para que sean el mismo orden.
 */
export function stopsWith(ses: Session, p: Place): Place[] {
  const along = ses.route.line.project(p.at)?.d ?? 0;
  const marks = ses.route.stops.length === ses.stops.length ? ses.route.stops : ses.stops.map(() => Infinity);
  const i = insertIndex(marks, along);
  return [...ses.stops.slice(0, i), p, ...ses.stops.slice(i)];
}

export async function addStop(p: Place): Promise<boolean> {
  const ses = session.value, f = origin();
  if (!ses || !f) return false;
  if (ses.route.source === 'sendero') { toastSay(msg('ruta.a_una_ruta_senalizada_no_se_le_pueden')); return false; }
  const stops = stopsWith(ses, p);
  rerouting.value = true;
  try {
    const [r] = await fetchRoutes({ stops: [[f.lng, f.lat], ...stops.map((x) => x.at)], mode: ses.route.mode, avoid: settings.value.avoid, brg: f.speed && f.speed > 2 ? f.brg : null });
    if (session.value !== ses) return false;
    const route = settings.value.trafficKey ? await withTraffic(r, settings.value.trafficKey).catch(() => r) : r;
    if (session.value !== ses) return false;
    swap(route, ses, stops);
    view.showStops(stops.map((x, k, a) => ({ at: x.at, icon: k === a.length - 1 ? 'flag-checkered' : 'marker' })));
    toastSay(msg('comun.parada_anadida', { nombre: p.name }));
    return true;
  } catch {
    toastSay(msg('ruta.no_se_ha_podido_anadir_la_parada'));
    return false;
  } finally {
    rerouting.value = false;
  }
}

/** Mensaje breve en pantalla (lo pone el estado de la app; aquí se evita la dependencia circular). */
export let toastSay: (t: string) => void = () => {};
export const setToast = (f: (t: string) => void) => (toastSay = f);

function finish() {
  const s = session.value;
  if (!s) return;
  const place = s.stops[s.stops.length - 1];
  const motor = motorized(s.route.mode);
  if (motor && !s.sim && settings.value.rememberParking && fix.value) save({ parked: { at: [fix.value.lng, fix.value.lat], t: Date.now() } });
  if (ended !== s) {
    ended = s;
    each((h) => h.end?.(true, s));
  }
  setTimeout(() => {
    if (session.value !== s && session.value?.route !== s.route) return;
    stop(false);
    arrived.value = { place, sim: s.sim };
  }, 2500);
}

/** Viaje cuyo final ya se ha comunicado a los enganches. */
let ended: Session | null = null;

export function stop(quiet = true) {
  const was = session.value;
  if (was && ended !== was) {
    ended = was;
    each((h) => h.end?.(false, was));
  }
  if (quiet) hush();
  stopFix?.();
  stopFix = null;
  clearInterval(clock);
  clearInterval(simTimer);
  sim = null;
  simSpeed.value = view.rate = 1;
  muted.real = false;
  engine = null;
  lastNote = lastPng = '';
  const had = session.value || free.value;
  if (session.value) forget();
  batch(() => {
    session.value = null;
    nav.value = null;
    prompt.value = null;
    free.value = null;
  });
  if (!had) return;
  view.update(null, null);
  view.showRoutes([], 0);
  view.set({ driving: false });
  view.cursor('dot');
  view.setFollow('center');
  host?.screenOn(false);
  host?.navStop();
  locationMode('browse');
  useCompass(true);
}

// --- conducir sin destino ----------------------------------------------------------------------------

let roadT = 0;
let roadP: LngLat | null = null;
const cried = new Map<string, number>();

export function startFree() {
  stop(false);
  free.value = { road: null, alert: null };
  stopFix = onFix(onFree);
  locationMode('nav');
  host?.screenOn(true);
  host?.navStart(JSON.stringify({ title: msg('ruta.modo_conduccion'), text: msg('ruta.avisos_de_radares_y_trafico_activados') }));
  view.set({ driving: true });
  view.cursor(settings.value.cursor);
  view.startFollow();
  if (fix.value) onFree(fix.value);
  clock = window.setInterval(() => {
    if (free.value && fix.value) shareIn([fix.value.lng, fix.value.lat]);
    if (free.value && fix.value && Date.now() - lastRefresh > 5 * 60e3) {
      lastRefresh = Date.now();
      loadTraffic([[fix.value.lng, fix.value.lat]], 4 * 60e3);
    }
  }, 5000);
}

let overT = 0;
function onFree(f: Fix) {
  const cur = free.value;
  if (!cur) return;
  const at: LngLat = [f.lng, f.lat], v = f.speed ?? 0, now = Date.now();
  if (now - roadT > 12000 && v > 4 && f.brg !== null && (!roadP || dist(roadP, at) > 90)) {
    roadT = now;
    roadP = at;
    roadAt(at, f.brg).then((r) => free.value && (free.value = { ...free.value, road: r })).catch(() => {});
  }
  let best: { h: Hazard; d: number } | null = null;
  const here = limitHere(cur.road, at, settings.value.mode === 'truck');
  if (v > 5 && f.brg !== null) {
    const s = settings.value;
    const pool = [...(s.alertRadars ? radarList.value : []), ...(s.alertIncidents ? incidentList.value : []), ...reports.value];
    for (const h of pool) {
      if (Math.abs(h.at[1] - at[1]) > 0.02 || Math.abs(h.at[0] - at[0]) > 0.026) continue;
      const d = dist(at, h.at);
      if (d > leadDistance(h.kind, v) || d < 25 || Math.abs(angDiff(f.brg, bearing(at, h.at))) > (d > 300 ? 14 : 24)) continue;
      if (!best || d < best.d) best = { h, d };
    }
    if (best && now - (cried.get(best.h.id) ?? 0) > 10 * 60e3) {
      cried.set(best.h.id, now);
      say({ text: hazardPhrase(best.h, best.d, here.v, here.own), prio: 1, chime: 'alert' });
    }
    const lim = here.v;
    if (lim && v * 3.6 > lim + s.tolerance) {
      if (now - overT > 60000) {
        overT = now;
        say({ text: '', prio: 0, chime: 'speed' });
      }
    }
  }
  free.value = { ...free.value!, alert: best };
}
