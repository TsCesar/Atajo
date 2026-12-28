import { Line, angDiff, decodePolyline, dist, type LngLat } from '../util/geo.ts';
import { motorized, type Lane, type Maneuver, type ManeuverType, type Mode, type Modifier, type RoadSpan, type Route } from '../types.ts';
import { isLight, type Truck } from '../truck/rules.ts';
import { getJson, HttpError, isAbort } from './http.ts';
import { conn } from '../state/net.ts';

export interface Avoid {
  tolls: boolean;
  motorways: boolean;
  ferries: boolean;
  unpaved: boolean;
}

export interface RouteRequest {
  stops: LngLat[];
  mode: Mode;
  avoid: Avoid;
  /** rumbo actual: al recalcular en marcha evita que la ruta empiece con un cambio de sentido */
  brg?: number | null;
  alternatives?: boolean;
  /** puntos que no se pueden atravesar (cortes de carretera) */
  exclude?: LngLat[];
  /** zonas donde no se puede entrar (anillos cerrados) */
  areas?: LngLat[][];
  /** se está conduciendo y hace falta ya: con la red floja vale la ruta que calcula el teléfono */
  urgent?: boolean;
  /** vehículo pesado (mode «truck») y hora de salida, para las restricciones con horario */
  truck?: Truck;
  when?: Date;
  signal?: AbortSignal;
}

const VALHALLA = 'https://valhalla1.openstreetmap.de/route';
/** El camión no está: ese servidor no conoce sus restricciones y una ruta de coche no vale en su lugar. */
const OSRM: Partial<Record<Mode, string>> = {
  car: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
  moto: 'https://routing.openstreetmap.de/routed-car/route/v1/driving/',
  bike: 'https://routing.openstreetmap.de/routed-bike/route/v1/driving/',
  foot: 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/',
};
const COSTING: Record<Mode, string> = { car: 'auto', moto: 'motorcycle', bike: 'bicycle', foot: 'pedestrian', truck: 'truck' };

export class RouteError extends Error {}

export function valhallaUrl(r: RouteRequest): string {
  // Furgoneta y autocaravana van por las calles de un coche, con sus medidas; las señales de camión no les tocan
  const light = r.mode === 'truck' && !!r.truck && isLight(r.truck), costing = light ? 'auto' : COSTING[r.mode];
  const motor = motorized(r.mode);
  const opts: Record<string, unknown> = { use_ferry: r.avoid.ferries ? 0 : 0.5 };
  if (motor) {
    opts.use_tolls = r.avoid.tolls ? 0 : 0.5;
    if (r.avoid.motorways) opts.use_highways = 0;
    if (r.avoid.unpaved && r.mode !== 'moto') opts.exclude_unpaved = true;
  }
  if (light) Object.assign(opts, { height: r.truck!.height, width: r.truck!.width, ...(r.truck!.kind === 'furgoneta' || r.truck!.mma > 3.5 ? { top_speed: 90 } : {}) });
  else if (r.mode === 'truck' && r.truck) {
    const t = r.truck;
    // Medidas reales y masa de este viaje; las vías con «hgv=no» quedan fuera (es lo que hace por defecto)
    Object.assign(opts, { height: t.height, width: t.width, length: t.length, weight: t.weight, axle_load: t.axle, axle_count: t.axles, hazmat: t.adr.on, top_speed: 90, use_truck_route: 0.6 });
  }
  const locations = r.stops.map(([lon, lat], i) => ({
    lat: +lat.toFixed(6),
    lon: +lon.toFixed(6),
    type: 'break',
    ...(i === 0 && r.brg != null && motor ? { heading: Math.round(r.brg), heading_tolerance: 50 } : {}),
  }));
  const q = {
    locations,
    costing,
    costing_options: { [costing]: opts },
    format: 'osrm',
    language: 'es-ES',
    units: 'kilometers',
    alternates: r.alternatives && r.stops.length === 2 ? 2 : 0,
    banner_instructions: false,
    voice_instructions: false,
    filters: {
      attributes: ['shape_attributes.speed_limit', 'shape_attributes.time', 'shape_attributes.length'],
      action: 'include',
    },
    ...(r.exclude?.length ? { exclude_locations: r.exclude.slice(0, 40).map(([lon, lat]) => ({ lat, lon })) } : {}),
    ...(r.areas?.length ? { exclude_polygons: r.areas.map((a) => a.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)])) } : {}),
  };
  return `${VALHALLA}?json=${encodeURIComponent(JSON.stringify(q))}`;
}

export function osrmUrl(r: RouteRequest): string {
  const pts = r.stops.map((p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`).join(';');
  const bearings =
    r.brg != null ? `&bearings=${[`${Math.round(r.brg)},50`, ...r.stops.slice(1).map(() => '')].join(';')}` : '';
  return (
    `${OSRM[r.mode]}${pts}?overview=false&geometries=polyline6&steps=true&annotations=duration,distance` +
    `&alternatives=${r.alternatives && r.stops.length === 2 ? 2 : 'false'}${bearings}`
  );
}

/** Pide la ruta a Valhalla y, si no responde, al OSRM de la comunidad OpenStreetMap. */
/** Motor sin conexión (offline/regions.ts): devuelve una respuesta en formato OSRM o null si no hay región. */
type OfflineRouter = (r: RouteRequest) => Promise<unknown | null>;
let offlineRouter: OfflineRouter | null = null;
export const setOfflineRouting = (f: OfflineRouter | null) => {
  offlineRouter = f;
};

async function offlineRoutes(r: RouteRequest): Promise<Route[] | null> {
  if (!offlineRouter) return null;
  const j = await offlineRouter(r);
  return j ? parseRoutes(j, r.mode, 'offline') : null;
}

export async function fetchRoutes(r: RouteRequest): Promise<Route[]> {
  if (r.mode === 'truck' && !r.truck) throw new RouteError('Elige o crea primero el perfil de tu vehículo.');
  // Sin conexión: directamente con la región descargada, sin esperar a que fallen los servidores
  if (conn.value === 'offline' && offlineRouter) {
    let routes: Route[] | null = null;
    try {
      routes = await offlineRoutes(r);
    } catch (e) {
      throw new RouteError(e instanceof Error ? e.message : String(e));
    }
    if (routes?.length) return routes;
    throw new RouteError('Sin conexión, y esta ruta no está en ninguna región descargada. Descárgala en «Mapas sin conexión» para calcular rutas sin internet.');
  }
  const ctl = new AbortController(), stop = () => ctl.abort();
  if (r.signal?.aborted) stop();
  r.signal?.addEventListener('abort', stop, { once: true });
  const net = onlineRoutes({ ...r, signal: ctl.signal });
  if (r.urgent && offlineRouter) {
    // En marcha no se puede esperar medio minuto a que un servidor falle: pasados unos segundos vale la calculada en el teléfono
    let timer = 0;
    const got = await Promise.race([net.catch(() => null), new Promise<null>((ok) => (timer = setTimeout(ok, conn.value === 'weak' ? HASTE_MS / 2 : HASTE_MS, null) as unknown as number))]);
    clearTimeout(timer);
    if (got) return got;
    const local = r.signal?.aborted ? null : await offlineRoutes(r).catch(() => null);
    if (local?.length) {
      net.catch(() => {});
      stop();
      return local;
    }
  }
  try {
    return await net;
  } catch (e) {
    if (r.signal?.aborted || isAbort(e)) throw e;
    // Los dos servidores han fallado (o no hay red de verdad): la región descargada, si cubre la ruta
    const routes = await offlineRoutes(r).catch(() => null);
    if (routes?.length) return routes;
    throw new RouteError(r.mode === 'truck' ? explainTruck(e) : explain(e));
  } finally {
    r.signal?.removeEventListener('abort', stop);
  }
}

/** Lo que se espera a los servidores al recalcular en marcha, si el teléfono puede calcular la ruta él mismo. */
export const HASTE_MS = 6000;

/** Valhalla y, si falla, el OSRM de la comunidad. Si fallan los dos, el error del primero. */
async function onlineRoutes(r: RouteRequest): Promise<Route[]> {
  let first: unknown;
  try {
    const j = await getJson(valhallaUrl(r), { signal: r.signal, timeout: 20000 });
    const routes = parseRoutes(j, r.mode, 'valhalla');
    if (routes.length) return routes;
  } catch (e) {
    if (isAbort(e)) throw e;
    first = e;
  }
  if (OSRM[r.mode]) try {
    const j = await getJson(osrmUrl(r), { signal: r.signal, timeout: 15000 });
    const routes = parseRoutes(j, r.mode, 'osrm');
    if (routes.length) return routes;
  } catch (e) {
    if (isAbort(e)) throw e;
    first ??= e;
  }
  throw first ?? new HttpError('http', 400, 'NoRoute');
}

/** Sin ruta de camión se dice, y no se ofrece la de coche: puede llevar a un puente o a una calle por los que no cabe. */
function explainTruck(e: unknown): string {
  const s = e instanceof HttpError && /No path|NoRoute|442/.test(e.body) ? 'No hay una ruta apta para tu vehículo entre esos puntos con las restricciones registradas.' : e instanceof HttpError && /No suitable edges|171/.test(e.body) ? 'Ningún acceso apto para tu vehículo cerca de ese punto. Prueba con la entrada de mercancías o una calle más ancha.' : explain(e);
  return `${s} No se usa una ruta de coche en su lugar.`;
}

function explain(e: unknown): string {
  if (e instanceof HttpError) {
    if (e.kind === 'offline') return 'Sin conexión. Comprueba los datos móviles o el wifi e inténtalo otra vez.';
    if (e.kind === 'timeout') return 'El servidor de rutas tarda demasiado. Inténtalo otra vez.';
    if (e.status === 429) return 'Demasiadas peticiones seguidas. Espera unos segundos.';
    if (/No path|NoRoute|442/.test(e.body)) return 'No hay ninguna ruta entre esos dos puntos con este medio de transporte.';
    if (/No suitable edges|171|NoSegment/.test(e.body)) return 'No hay ninguna vía cerca de ese punto.';
    if (/exceeds the max|154/.test(e.body)) return 'La distancia es demasiado larga para este medio de transporte.';
  }
  return 'No se ha podido calcular la ruta. Inténtalo otra vez.';
}

// ---------------------------------------------------------------------------------------------

const uniq = <T>(a: T[]) => [...new Set(a)];

export function splitRefs(s?: string): string[] {
  const l = uniq((s ?? '').split(/[;,]/).map((x) => x.trim()).filter(Boolean));
  // La E-xx europea solo acompaña: en España el cartel manda con la referencia nacional
  return l.sort((a, b) => +/^E[- ]?\d/.test(a) - +/^E[- ]?\d/.test(b));
}

function splitDest(s?: string): { refs: string[]; dest?: string } {
  if (!s) return { refs: [] };
  const k = s.indexOf(':');
  const refs = k > 0 ? splitRefs(s.slice(0, k)) : [];
  const names = uniq((k > 0 ? s.slice(k + 1) : s).split(/[,;]/).map((x) => x.trim()).filter(Boolean));
  return { refs, dest: names.slice(0, 3).join(', ') || undefined };
}

const MOD = new Set(['uturn', 'sharp right', 'right', 'slight right', 'straight', 'slight left', 'left', 'sharp left']);

function maneuverType(step: any): ManeuverType | null {
  const m = step.maneuver, straight = !m.modifier || m.modifier === 'straight';
  if (step.mode === 'ferry') return 'ferry';
  switch (m.type) {
    case 'depart': return 'depart';
    case 'arrive': return 'arrive';
    case 'turn': return straight ? null : 'turn';
    case 'continue': return straight || /^slight/.test(m.modifier) ? null : 'continue';
    case 'merge': return 'merge';
    case 'on ramp': return 'onramp';
    case 'off ramp': return 'offramp';
    case 'fork': return straight && !step.intersections?.[0]?.lanes ? null : 'fork';
    case 'end of road': return 'endofroad';
    case 'roundabout':
    case 'rotary':
    case 'roundabout turn': return 'roundabout';
    case 'exit roundabout':
    case 'exit rotary': return 'exitroundabout';
    default: return null; // 'new name', 'notification': cambian el nombre de la vía, no hay que hacer nada
  }
}

const lanesOf = (l: any[] | undefined): Lane[] | undefined =>
  l?.length && l.length > 1
    ? l.map((x) => ({
        dirs: x.indications?.length ? x.indications : ['none'],
        ok: !!x.valid,
        best: !!(x.active ?? x.valid),
        use: x.valid_indication,
      }))
    : undefined;

function pushSpan(a: [number, number][], from: number, to: number) {
  const l = a[a.length - 1];
  if (l && from - l[1] < 5) l[1] = to;
  else if (to > from) a.push([from, to]);
}

/** Convierte la respuesta (formato OSRM, que hablan Valhalla y OSRM) al modelo de la app. */
export function parseRoutes(json: any, mode: Mode, source: Route['source']): Route[] {
  if (json?.code && json.code !== 'Ok') throw new HttpError('http', 400, `${json.code} ${json.message ?? ''}`);
  return (json?.routes ?? []).map((r: any, n: number) => parseRoute(r, mode, source, n));
}

function parseRoute(r: any, mode: Mode, source: Route['source'], n: number): Route {
  const coords: LngLat[] = [];
  const segLimit: number[] = [];
  const segTime: number[] = [];
  type Raw = { step: any; leg: number; from: number; to: number; off: number };
  const raw: Raw[] = [];

  r.legs.forEach((leg: any, li: number) => {
    const legStart = Math.max(0, coords.length - 1);
    for (const step of leg.steps) {
      const pts = decodePolyline(step.geometry, 6);
      if (!coords.length && pts.length) coords.push(pts[0]);
      const from = coords.length - 1;
      for (const p of pts) {
        const q = coords[coords.length - 1];
        if (p[0] !== q[0] || p[1] !== q[1]) coords.push(p);
      }
      raw.push({ step, leg: li, from, to: coords.length - 1, off: legStart });
    }
    const a = leg.annotation ?? {}, segs = coords.length - 1 - legStart;
    const ms: any[] = a.maxspeed ?? [], du: number[] = a.duration ?? [], di: number[] = a.distance ?? [];
    const size = Math.max(ms.length, du.length);
    // Normalmente hay una anotación por tramo; si no cuadra, se casan por distancia recorrida
    let at: (i: number) => number = (i) => i;
    if (size !== segs && di.length) {
      const cum: number[] = [];
      di.reduce((s, x, i) => (cum[i] = s + x), 0);
      let d = 0, k = 0;
      const map: number[] = [];
      for (let i = 0; i < segs; i++) {
        const l = dist(coords[legStart + i], coords[legStart + i + 1]);
        const mid = d + l / 2;
        while (k < cum.length - 1 && cum[k] < mid) k++;
        map.push(k);
        d += l;
      }
      at = (i) => map[i];
    }
    for (let i = 0; i < segs; i++) {
      const m = ms[at(i)];
      const v = m && typeof m.speed === 'number' ? m.speed * (/mph/i.test(m.unit ?? '') ? 1.609344 : 1) : 0;
      segLimit.push(Math.round(v));
      segTime.push(size === segs ? du[i] ?? NaN : NaN);
    }
  });

  const line = new Line(coords);
  const times = new Float64Array(coords.length);
  for (const { step, from, to } of raw) {
    let sum = 0;
    for (let i = from; i < to; i++) sum += segTime[i] || 0;
    const len = line.cum[to] - line.cum[from];
    for (let i = from; i < to; i++) {
      const w = sum > 0 && !Number.isNaN(segTime[i]) ? segTime[i] / sum : len > 0 ? (line.cum[i + 1] - line.cum[i]) / len : 0;
      times[i + 1] = times[i] + w * step.duration;
    }
  }

  const tunnels: [number, number][] = [], tolls: [number, number][] = [], restricted: [number, number][] = [], laneHints: Route['laneHints'] = [];
  const roads: RoadSpan[] = [], steps: Maneuver[] = [], stops: number[] = [];
  let motorwayM = 0, ferry = false;

  const vertexOf = (raw: Raw, x: any): number => {
    if (typeof x.geometry_index === 'number' && source === 'valhalla') return Math.min(raw.off + x.geometry_index, coords.length - 1);
    let best = raw.from, bd = Infinity;
    for (let i = raw.from; i <= raw.to; i++) {
      const d = Math.abs(coords[i][0] - x.location[0]) + Math.abs(coords[i][1] - x.location[1]);
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };

  raw.forEach((cur, k) => {
    const { step } = cur, m = step.maneuver, d = line.cum[cur.from];
    const ints: any[] = step.intersections ?? [];
    const motorway = !!ints[0]?.classes?.includes('motorway');
    const refs = splitRefs(step.ref);
    const name = step.name && !refs.includes(step.name) ? String(step.name).split(/;\s*/)[0] : undefined;

    ints.forEach((x, i) => {
      const a = line.cum[vertexOf(cur, x)];
      const b = i + 1 < ints.length ? line.cum[vertexOf(cur, ints[i + 1])] : line.cum[cur.to];
      if (x.classes?.includes('tunnel')) pushSpan(tunnels, a, b);
      if (x.classes?.includes('toll')) pushSpan(tolls, a, b);
      if (x.classes?.includes('restricted')) pushSpan(restricted, a, b);
      if (x.classes?.includes('motorway')) motorwayM += b - a;
      const lanes = i > 0 ? lanesOf(x.lanes) : undefined;
      // Solo interesan los carriles en los que equivocarse tiene consecuencias
      if (lanes && lanes.some((l) => !l.ok)) laneHints.push({ d: a, lanes });
    });

    const last = roads[roads.length - 1];
    if (cur.to > cur.from && (!last || last.name !== name || last.refs.join() !== refs.join()))
      roads.push({ d, name, refs, motorway });

    const type = maneuverType(step);
    if (type === 'ferry') ferry = true;
    const lastLeg = cur.leg === r.legs.length - 1;
    if (type === 'arrive') stops.push(d);
    if (!type || (type === 'depart' && cur.leg > 0)) return;

    const sign = splitDest(step.destinations);
    const man: Maneuver = {
      d,
      type: type === 'arrive' && !lastLeg ? 'waypoint' : type,
      mod: MOD.has(m.modifier) ? (m.modifier as Modifier) : undefined,
      refs: sign.refs.length ? sign.refs : refs,
      name,
      dest: sign.dest,
      exitRef: step.exits ? String(step.exits).replace(/;\s*/g, ' / ') : undefined,
      lanes: lanesOf(ints[0]?.lanes),
      motorway,
    };
    if (man.type === 'waypoint') man.stop = cur.leg;
    if (step.driving_side === 'left') man.leftHand = true;
    if (type === 'roundabout') {
      man.exit = m.exit;
      const out = raw[k + 1]?.step;
      if (out && /^exit (roundabout|rotary)$/.test(out.maneuver.type)) {
        man.angle = angDiff(m.bearing_before, out.maneuver.bearing_after);
        const o = splitDest(out.destinations), rr = splitRefs(out.ref);
        man.name = out.name && !rr.includes(out.name) ? out.name : undefined;
        man.refs = o.refs.length ? o.refs : rr;
        man.dest = o.dest;
      } else if (m.type === 'roundabout turn') man.angle = angDiff(m.bearing_before, m.bearing_after);
    }
    steps.push(man);
  });

  steps.forEach((m, i) => {
    if (!['onramp', 'offramp', 'fork', 'merge'].includes(m.type) || m.name || m.refs.length || m.dest) return;
    const until = steps.slice(i + 1).find((x) => x.type !== 'merge')?.d ?? line.length;
    const road = roads.find((x) => x.d >= m.d - 1 && x.d < Math.min(until, m.d + 2500) && (x.refs.length || x.name));
    if (road) {
      m.refs = road.refs;
      m.name = road.name;
      m.motorway ||= road.motorway;
    }
  });

  return {
    id: `${source}-${n}-${Math.round(r.distance)}-${Math.round(r.duration)}`,
    mode,
    line,
    distance: r.distance,
    duration: r.duration,
    live: false,
    delay: 0,
    steps,
    roads,
    limits: Int16Array.from(segLimit),
    times,
    laneHints,
    tunnels,
    tolls,
    restricted: restricted.length ? restricted : undefined,
    ferry,
    motorwayShare: line.length ? motorwayM / line.length : 0,
    stops,
    summary: summarize(roads, line.length),
    source,
    // Lo que ha comprobado el motor sin conexión sobre sus propias restricciones de camión
    ...(Array.isArray(r.truck) ? { truckRaw: r.truck } : {}),
    ...(Array.isArray(r.gaps) && r.gaps.length ? { gaps: r.gaps } : {}),
  };
}

/** "A-2 y M-40": las dos vías con más kilómetros, en el orden en que se recorren. */
function summarize(roads: RoadSpan[], total: number): string {
  const len = new Map<string, { m: number; d: number }>();
  roads.forEach((r, i) => {
    const k = r.refs[0] ?? r.name;
    if (!k) return;
    const m = (roads[i + 1]?.d ?? total) - r.d, e = len.get(k);
    if (e) e.m += m;
    else len.set(k, { m, d: r.d });
  });
  const top = [...len].sort((a, b) => b[1].m - a[1].m).slice(0, 2);
  const keep = top.filter(([, v], i) => i === 0 || v.m > total * 0.12).sort((a, b) => a[1].d - b[1].d);
  return keep.map(([k]) => k).join(' y ');
}

/** Distancia acumulada → segundos acumulados. */
export function timeAt(r: Route, d: number): number {
  const i = r.line.indexAt(d), c = r.line.cum;
  const seg = c[i + 1] - c[i];
  const t = seg > 0 ? Math.max(0, Math.min(1, (d - c[i]) / seg)) : 0;
  return r.times[i] + ((r.times[i + 1] ?? r.times[i]) - r.times[i]) * t;
}
