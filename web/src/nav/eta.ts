import type { Mode, Route } from '../types.ts';

/**
 * Atajo Smart ETA: aprende, solo en el teléfono y con permiso, cuánto tardas de verdad frente a lo
 * que prevé el servidor de rutas, por tipo de vía, franja horaria y modo. Estadística simple y
 * explicable, sin IA. Nunca supone velocidades por encima del límite legal.
 */
export type RoadKind = 'urbana' | 'carretera' | 'autovia';
export type Band = 'madrugada' | 'manana' | 'mediodia' | 'tarde' | 'noche';

/** Límite genérico en España si la vía no lo indica (km/h). */
const GENERIC: Record<RoadKind, number> = { urbana: 50, carretera: 90, autovia: 120 };
/** Segundos mínimos de conducción en una casilla y viajes mínimos para usarla. */
export const MIN_SECONDS = 600;
export const MIN_TRIPS = 3;

export interface Cell {
  /** factor aprendido: tiempo real / tiempo previsto */
  f: number;
  /** factor mínimo permitido: ir al límite legal todo el rato */
  min: number;
  /** segundos previstos observados en total */
  obs: number;
}
export interface EtaModel {
  v: 1;
  cells: Record<string, Cell>;
  trips: number;
  /** error medio relativo del servidor y de la predicción aprendida, para comparar */
  err: { base: number; learned: number; n: number };
}
export const emptyModel = (): EtaModel => ({ v: 1, cells: {}, trips: 0, err: { base: 0, learned: 0, n: 0 } });

export function kindOf(limitKmh: number, predSpeedMs: number): RoadKind {
  if (limitKmh >= 100) return 'autovia';
  if (limitKmh >= 60) return 'carretera';
  if (limitKmh > 0) return 'urbana';
  const k = predSpeedMs * 3.6;
  return k >= 85 ? 'autovia' : k >= 55 ? 'carretera' : 'urbana';
}
export function bandOf(hour: number): Band {
  return hour < 6 ? 'madrugada' : hour < 10 ? 'manana' : hour < 16 ? 'mediodia' : hour < 20 ? 'tarde' : 'noche';
}
export const cellKey = (mode: Mode, k: RoadKind, b: Band) => `${mode}|${k}|${b}`;

/** Segundos previstos por el servidor hasta el metro `d` de la ruta. */
export function timeAt(r: Route, d: number): number {
  const L = r.line, n = L.coords.length;
  if (d <= 0) return 0;
  if (d >= L.length) return r.times[n - 1];
  const i = Math.min(n - 2, L.indexAt(d)), a = L.cum[i], b = L.cum[i + 1];
  const t = b > a ? (d - a) / (b - a) : 0;
  return r.times[i] + (r.times[i + 1] - r.times[i]) * t;
}

/** Tipo de vía y límite en el metro `d`. */
function roadAt(r: Route, d: number): { kind: RoadKind; limit: number } {
  const L = r.line, i = Math.min(L.coords.length - 2, Math.max(0, L.indexAt(d)));
  const len = L.cum[i + 1] - L.cum[i], dt = r.times[i + 1] - r.times[i];
  const kind = kindOf(r.limits[i] ?? 0, dt > 0 ? len / dt : 0);
  return { kind, limit: r.limits[i] > 0 ? r.limits[i] : GENERIC[kind] };
}

/**
 * Lo que pasa en un viaje: cada muestra de progreso (metros de la ruta y hora) se reparte entre
 * casillas. Los semáforos y atascos cuentan; las paradas largas (más de 2 minutos casi sin avanzar)
 * y lo hecho fuera de la ruta no: sirven para repostar o perderse, no para medir cómo conduces.
 */
export class TripLog {
  cells: Record<string, { pred: number; real: number; legal: number }> = {};
  moving = 0;
  private route: Route;
  private last: { d: number; t: number } | null = null;
  private mode: Mode;

  constructor(route: Route) {
    this.route = route;
    this.mode = route.mode;
  }

  /** Ruta nueva (recálculo, parada añadida): lo aprendido hasta ahora se conserva. */
  setRoute(r: Route) {
    this.route = r;
    this.last = null;
  }

  /** Segundos seguidos casi parado (semáforo, atasco… o una parada larga). */
  private still = 0;
  /** paradas largas (más de 2 minutos) y su duración total, que no cuentan para aprender */
  longStops = 0;
  longStopS = 0;
  /** metros recorridos sobre la ruta */
  meters = 0;

  sample(d: number, t: number, onRoute = true) {
    const p = this.last;
    if (!p || !onRoute) {
      this.last = { d, t };
      this.still = 0;
      return;
    }
    const dt = (t - p.t) / 1000;
    if (dt <= 0) return;
    if (dt > 600) {
      this.last = { d, t };
      this.still = 0;
      return;
    }
    const dd = d - p.d;
    // Casi parado (menos de 0,5 m/s): se apunta aparte hasta saber si era un semáforo o una parada
    if (dd < 0.5 * dt) {
      this.still += dt;
      this.last = { d: Math.max(d, p.d), t };
      return;
    }
    // Semáforos y atascos de hasta 2 minutos cuentan; paradas más largas (repostar, comer) no
    const wait = this.still <= 120 ? this.still : 0;
    if (this.still > 120) {
      this.longStops++;
      this.longStopS += this.still;
    }
    this.still = 0;
    this.meters += dd;
    this.last = { d, t };
    const pred = timeAt(this.route, d) - timeAt(this.route, p.d);
    if (pred <= 0) return;
    const mid = (p.d + d) / 2, road = roadAt(this.route, mid);
    const k = cellKey(this.mode, road.kind, bandOf(new Date(t).getHours()));
    const c = (this.cells[k] ??= { pred: 0, real: 0, legal: 0 });
    c.pred += pred;
    c.real += dt + wait;
    c.legal += dd / (road.limit / 3.6);
    this.moving += dt + wait;
  }
}

/** Lo observado en el viaje por tipo de vía (todas las franjas juntas): segundos previstos y reales. */
export function tripByKind(trip: TripLog): Partial<Record<RoadKind, { pred: number; real: number; legal: number }>> {
  const out: Partial<Record<RoadKind, { pred: number; real: number; legal: number }>> = {};
  for (const [k, c] of Object.entries(trip.cells)) {
    const kind = k.split('|')[1] as RoadKind, o = (out[kind] ??= { pred: 0, real: 0, legal: 0 });
    o.pred += c.pred;
    o.real += c.real;
    o.legal += c.legal;
  }
  return out;
}

/** Peso (en segundos previstos) de lo aprendido frente a lo que se ve en el viaje en curso. */
export const PRIOR_S = 900;

/**
 * Llegada dinámica: lo que falta, tramo a tramo, con un factor que mezcla lo aprendido (o 1, lo del
 * servidor) con cómo va este viaje en ese tipo de vía. Cuanto más se ha conducido en un tipo de vía,
 * más pesa el viaje actual; sin datos del viaje, queda lo de `remaining`. Nunca por debajo del
 * límite legal ni por encima del doble.
 */
export function dynamicRemaining(r: Route, d: number, m: EtaModel, hour: number, trip: TripLog | null): { secs: number; base: number; learned: boolean; live: boolean } {
  const base = timeAt(r, r.line.length) - timeAt(r, d);
  const now = trip ? tripByKind(trip) : {};
  const L = r.line, band = bandOf(hour);
  let secs = 0, used = false, live = false;
  for (let i = Math.max(0, L.indexAt(d)); i < L.coords.length - 1; i++) {
    const a = Math.max(d, L.cum[i]), b = L.cum[i + 1];
    if (b <= a) continue;
    const pred = timeAt(r, b) - timeAt(r, a);
    const road = roadAt(r, (a + b) / 2), prior = factor(m, cellKey(r.mode, road.kind, band));
    const t = now[road.kind];
    let f = prior ?? 1;
    if (t && t.pred >= 120) {
      const fTrip = t.real / t.pred, min = Math.max(0.6, t.legal / t.pred);
      f = Math.min(2, Math.max(min, (f * PRIOR_S + fTrip * t.pred) / (PRIOR_S + t.pred)));
      live = true;
    }
    if (prior !== null) used = true;
    secs += pred * f;
  }
  return { secs: used || live ? secs : base, base, learned: used, live };
}

/** Un viaje terminado, para el historial (sin lugares ni coordenadas). */
export interface TripRecord {
  /** cuándo empezó */
  t: number;
  mode: Mode;
  km: number;
  /** segundos: previsión del servidor, previsión personal al salir y lo que se tardó en marcha */
  base: number;
  learned: number;
  real: number;
  /** ¿había datos personales al salir? Si no, `learned` es igual a `base` */
  personal: boolean;
  longStops: number;
  longStopS: number;
}

/**
 * Error medio relativo en los viajes del historial: del servidor y de la previsión personal,
 * calculada al salir (antes de aprender del propio viaje: es una evaluación con datos que el modelo
 * aún no había visto). Solo cuentan los viajes con previsión personal.
 */
export function accuracy(list: TripRecord[]): { n: number; base: number; learned: number } {
  const l = list.filter((x) => x.personal && x.real > 0);
  if (!l.length) return { n: 0, base: 0, learned: 0 };
  const e = (k: 'base' | 'learned') => l.reduce((s, x) => s + Math.abs(x[k] - x.real) / x.real, 0) / l.length;
  return { n: l.length, base: e('base'), learned: e('learned') };
}

/** Mezcla un viaje en el modelo. Los viajes largos pesan más; nada baja del límite legal. */
export function learn(m: EtaModel, trip: TripLog, check?: { base: number; learned: number; real: number }): EtaModel {
  const cells = { ...m.cells };
  for (const [k, c] of Object.entries(trip.cells)) {
    if (c.pred < 60) continue;
    const min = Math.max(0.6, c.legal / c.pred), f = Math.min(2, Math.max(min, c.real / c.pred));
    const old = cells[k], w = Math.min(0.5, c.pred / 1800);
    cells[k] = old
      ? { f: old.f + (f - old.f) * Math.max(w, 1 / (old.obs / c.pred + 1)), min: Math.max(0.6, (old.min * old.obs + min * c.pred) / (old.obs + c.pred)), obs: old.obs + c.pred }
      : { f, min, obs: c.pred };
    cells[k].f = Math.min(2, Math.max(cells[k].min, cells[k].f));
  }
  const err = { ...m.err };
  if (check && check.real > 0) {
    err.base = (err.base * err.n + Math.abs(check.base - check.real) / check.real) / (err.n + 1);
    err.learned = (err.learned * err.n + Math.abs(check.learned - check.real) / check.real) / (err.n + 1);
    err.n++;
  }
  return { v: 1, cells, trips: m.trips + 1, err };
}

/** Factor aprendido para una casilla, o null si aún no hay datos suficientes. */
export function factor(m: EtaModel, k: string): number | null {
  if (m.trips < MIN_TRIPS) return null;
  const c = m.cells[k];
  return c && c.obs >= MIN_SECONDS ? Math.min(2, Math.max(c.min, c.f)) : null;
}

/**
 * Segundos que faltan desde el metro `d`, corrigiendo cada tramo con su factor aprendido. Donde no
 * hay datos se usa lo que dice el servidor. `base` es lo mismo sin corregir, para aplicar la
 * proporción a otra estimación (por ejemplo, la que ya incluye el tráfico). `learned` indica si se
 * ha corregido algo.
 */
export function remaining(r: Route, d: number, m: EtaModel, hour: number): { secs: number; base: number; learned: boolean } {
  const base = timeAt(r, r.line.length) - timeAt(r, d);
  if (m.trips < MIN_TRIPS) return { secs: base, base, learned: false };
  const L = r.line, band = bandOf(hour);
  let secs = 0, used = false;
  for (let i = Math.max(0, L.indexAt(d)); i < L.coords.length - 1; i++) {
    const a = Math.max(d, L.cum[i]), b = L.cum[i + 1];
    if (b <= a) continue;
    const pred = timeAt(r, b) - timeAt(r, a);
    const road = roadAt(r, (a + b) / 2), f = factor(m, cellKey(r.mode, road.kind, band));
    if (f !== null) used = true;
    secs += pred * (f ?? 1);
  }
  return { secs: used ? secs : base, base, learned: used };
}
