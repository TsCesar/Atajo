import { motorized, type Fix, type Lane, type Maneuver, type Mode, type RoadSpan, type Route } from '../types.ts';
import { angDiff, dist, offset, type LngLat } from '../util/geo.ts';
import { timeAt } from '../api/routing.ts';
import { announce, departure, hazardPhrase, now as sayNow } from './sayings.ts';
import { leadDistance, type RouteHazard } from './hazards.ts';
import { VoiceGuide, type Utterance } from './voice.ts';

/** Todo lo que la pantalla de navegación necesita saber en cada instante. */
export interface NavState {
  status: 'going' | 'off' | 'arrived';
  at: LngLat;
  brg: number;
  /** m/s */
  speed: number;
  /** metros recorridos de la ruta */
  d: number;
  remaining: number;
  /** segundos que faltan */
  left: number;
  /** hora de llegada, ms */
  eta: number;
  next: Maneuver | null;
  nextIndex: number;
  toNext: number;
  /** maniobra siguiente, si está encadenada */
  then: Maneuver | null;
  lanes: Lane[] | null;
  /** los carriles son de un cruce anterior a la maniobra, que se pasa de largo */
  lanesBefore: boolean;
  road: RoadSpan | null;
  /** km/h; 0 = desconocido */
  limit: number;
  speeding: boolean;
  /** sin señal GPS: la posición se estima */
  estimated: boolean;
  /** metros de incertidumbre de la posición estimada (0 si es medida) */
  uncertainty: number;
  alert: { x: RouteHazard; left: number } | null;
  zone: { avg: number; left: number; limit: number } | null;
  /** paradas intermedias ya alcanzadas */
  stopsDone: number;
  /** la hora de llegada está corregida con lo aprendido de tus viajes (Smart ETA) */
  learned?: boolean;
}

export interface NavOptions {
  hazards?: RouteHazard[];
  /** km/h de margen sobre el límite antes de avisar */
  tolerance?: number;
  say?: (u: Utterance & { chime?: 'alert' | 'speed' | 'arrive' }) => void;
  onOffRoute?: (fix: Fix) => void;
  onArrive?: () => void;
  onStop?: (index: number) => void;
}

const MAX_OFF: Record<Mode, number> = { car: 38, moto: 38, bike: 32, foot: 35, truck: 40 };
const ARRIVE: Record<Mode, number> = { car: 28, moto: 28, bike: 18, foot: 14, truck: 35 };

/**
 * Motor de navegación. Recibe posiciones y devuelve el estado; no toca el mapa ni el altavoz.
 * Ajusta la posición a la ruta, detecta desvíos, estima en los túneles y coordina los avisos.
 */
export class NavEngine {
  readonly route: Route;
  private o: NavOptions;
  private voice: VoiceGuide;
  private d = 0;
  private v = 0;
  private lastFix: Fix | null = null;
  private lastT = 0;
  private offSince = 0;
  private offCount = 0;
  private offFrom: LngLat | null = null;
  private status: NavState['status'] = 'going';
  private raw: LngLat;
  private rawBrg = 0;
  private started = false;
  private estimatedM = 0;
  /** ya hay una posición buena sobre la ruta: se puede suavizar la siguiente */
  private settled = false;
  /** ms acumulados estimando desde la última posición buena */
  private estimatedMs = 0;
  /** el acelerómetro dice que el vehículo está parado */
  private still = false;
  private hazards: RouteHazard[] = [];
  private alerted = new Map<string, number>();
  private overSince = 0;
  private overSaid = 0;
  private zoneIn: { x: RouteHazard; t: number; d: number } | null = null;
  private stopsDone = 0;
  private factor = 1;

  constructor(route: Route, o: NavOptions = {}) {
    this.route = route;
    this.o = o;
    this.voice = new VoiceGuide(route);
    this.raw = route.line.coords[0];
    this.hazards = o.hazards ?? [];
    const base = route.times[route.times.length - 1];
    if (route.live && base > 0) this.factor = route.duration / base;
  }

  /** Movimiento según el acelerómetro: parado en un atasco dentro de un túnel no se avanza. */
  setMotion(m: 'moving' | 'still' | 'unknown') {
    this.still = m === 'still';
  }

  setHazards(h: RouteHazard[]) {
    this.hazards = h;
  }

  get distance() {
    return this.d;
  }

  update(fix: Fix): NavState {
    const { line, mode } = this.route;
    const motor = motorized(mode);
    const prev = this.lastFix;
    const dt = this.lastT ? Math.max(0, Math.min(30, (fix.t - this.lastT) / 1000)) : 0;
    if (prev && fix.t <= prev.t) return this.snapshot(fix.t);
    // Sin velocidad del receptor, se calcula con el desplazamiento
    let v = fix.speed;
    if (v === null && prev && fix.t > prev.t) {
      const moved = dist([prev.lng, prev.lat], [fix.lng, fix.lat]);
      v = moved > prev.acc * 0.5 ? moved / ((fix.t - prev.t) / 1000) : 0;
    }
    v = v ?? 0;
    const p: LngLat = [fix.lng, fix.lat];
    this.lastFix = fix;
    this.lastT = fix.t;
    this.v = v;
    this.raw = p;
    if (fix.brg !== null && v > 1) this.rawBrg = fix.brg;

    // Una posición muy imprecisa (típica dentro de un túnel) no debe mover el ajuste
    if (fix.acc > (motor ? 90 : 60)) {
      this.advance(v, dt);
      return this.after(fix.t, true);
    }
    // Al volver la señal (salida de un túnel, un semáforo bajo un puente), la posición estimada puede ir adelantada o
    // atrasada: se busca en la ruta desde donde se perdió hasta algo más allá, en vez de dar al coche por perdido
    const blind = this.estimatedMs ? this.margin() * 2 : 0, ran = blind ? this.estimatedM : 0;
    this.estimatedM = 0;
    this.estimatedMs = 0;
    const heading = v > (motor ? 3 : 1.2) ? fix.brg : null;
    const back = this.started ? 25 + fix.acc + blind + ran : 0;
    const win = this.started ? Math.max(90, v * dt * 2.5 + 70 + fix.acc) + blind + ran * 0.4 : Math.min(line.length, 1500);
    const guess = this.d + v * dt;
    const tol = Math.max(MAX_OFF[mode] - 13, Math.min(MAX_OFF[mode] + 22, fix.acc + 20));
    const fits = (q: { off: number; brg: number } | null, t: number) =>
      q !== null && q.off <= t && (heading === null || Math.abs(angDiff(heading, q.brg)) < 100);

    let hit = line.project(p, Math.max(0, this.d - back), this.d + win, heading);
    if (!fits(hit, tol)) {
      // ¿Se ha saltado un trozo (atajo, gasolinera) y ha vuelto a entrar más adelante?
      const ahead = line.project(p, this.d, Math.min(line.length, this.d + 4000), heading);
      hit = fits(ahead, 22) && (heading === null || Math.abs(angDiff(heading, ahead!.brg)) < 45) ? ahead : null;
    }
    if (hit) {
      this.started = true;
      this.offCount = 0;
      this.offSince = 0;
      this.status = this.status === 'arrived' ? 'arrived' : 'going';
      // Parado, el GPS baila: la posición no retrocede por ruido
      if (blind) this.d = hit.d;
      else if (this.settled && v > 3 && fix.acc > 12 && dt > 0 && dt < 4 && Math.abs(hit.d - guess) < fix.acc * 1.5) {
        // Señal regular (calles estrechas, árboles): se pesa la medida según su precisión, sin saltos adelante y atrás
        this.d = Math.min(line.length, guess + (hit.d - guess) * Math.max(0.3, Math.min(1, 9 / fix.acc)));
      } else this.d = hit.d < this.d ? Math.max(hit.d, this.d - (v > 2 ? 12 : 3)) : hit.d;
      this.settled = true;
    } else if (this.status !== 'arrived') {
      if (!this.offCount++) {
        this.offSince = fix.t;
        this.offFrom = p;
      }
      const gone = this.offFrom ? dist(this.offFrom, p) : 0;
      if (this.offCount >= 3 && fix.t - this.offSince >= 2500 && (gone > 18 || !this.started)) {
        const first = this.status !== 'off';
        this.status = 'off';
        if (first) this.o.onOffRoute?.(fix);
      }
    }
    return this.after(fix.t, false);
  }

  /** Reloj: mantiene la posición avanzando cuando el GPS calla (túneles, garajes). */
  tick(t: number): NavState {
    const motor = motorized(this.route.mode);
    const silent = this.lastFix ? t - this.lastFix.t : 0;
    if (motor && this.status === 'going' && this.started && silent > 2200 && this.v > 3) {
      const inTunnel = this.route.tunnels.some(([a, b]) => this.d >= a - 60 && this.d <= b + 40);
      if (inTunnel || this.estimatedM < 500) {
        const dt = (t - this.lastT) / 1000;
        this.lastT = t;
        // Tras unos segundos a ciegas se supone que se respeta el límite de la vía, no la velocidad de entrada
        const limit = this.route.limits[this.route.line.indexAt(this.d)] ?? 0;
        const v = limit > 0 && this.estimatedMs > 8000 ? Math.min(this.v, (limit / 3.6) * 1.05) : this.v;
        this.advance(this.still ? 0 : v, dt);
        return this.after(t, true);
      }
    }
    return this.snapshot(t);
  }

  private advance(v: number, dt: number) {
    const step = v * dt;
    this.estimatedM += step;
    this.estimatedMs += dt * 1000;
    this.d = Math.min(this.route.line.length, this.d + step);
  }

  /** Margen de la posición estimada: crece con lo recorrido a ciegas (la velocidad real varía) y con el tiempo. */
  private margin() {
    return Math.round(12 + 0.12 * this.estimatedM + 0.6 * (this.estimatedMs / 1000));
  }

  private estimated = false;
  private roughSaid = false;

  private after(t: number, estimated: boolean): NavState {
    this.estimated = estimated;
    const s = this.snapshot(t);
    if (this.status === 'going') {
      this.arrivals(s);
      if ((this.status as string) === 'arrived') return this.snapshot(t);
      this.speak(s, t);
    }
    return s;
  }

  private arrivals(s: NavState) {
    const { stops, mode } = this.route;
    const end = stops.length - 1;
    while (this.stopsDone < end && this.d >= stops[this.stopsDone] - ARRIVE[mode]) {
      const m = this.route.steps.find((x) => x.type === 'waypoint' && x.stop === this.stopsDone);
      if (m) this.o.say?.({ text: sayNow(m), prio: 2, chime: 'arrive' });
      this.o.onStop?.(this.stopsDone);
      this.stopsDone++;
    }
    const last = this.route.line.coords[this.route.line.coords.length - 1];
    const near = dist(this.raw, last);
    // Con la posición estimada y un margen grande no se da por llegado: se espera a la señal (o a «Terminar»)
    if (this.started && !(s.estimated && s.uncertainty > 40) && (s.remaining <= ARRIVE[mode] || (s.remaining < 90 && near < 40 && s.speed < 1.5))) {
      this.status = 'arrived';
      const m = this.route.steps[this.route.steps.length - 1];
      this.o.say?.({ text: sayNow(m), prio: 2, chime: 'arrive' });
      this.o.onArrive?.();
    }
  }

  /** Frase de salida. Se llama una vez al empezar. */
  intro(): string {
    const first = this.route.steps[0];
    return departure(first?.type === 'depart' ? first : undefined, this.route.mode, this.route.duration);
  }

  private speak(s: NavState, t: number) {
    const say = this.o.say;
    if (!say || !this.started) return;
    // Sin GPS (túnel): se avisa una vez de que la posición es una estimación
    if (s.estimated && s.uncertainty > 25 && !this.roughSaid) {
      this.roughSaid = true;
      say({ text: 'Sin señal GPS: calculo la posición. Las distancias son aproximadas.', prio: 0 });
    } else if (!s.estimated) this.roughSaid = false;
    const u = this.voice.update(s.nextIndex, s.toNext, s.speed, t, s.estimated ? s.uncertainty : 0);
    if (u) say(u);

    // Los avisos esperan si hay una maniobra inmediata: primero, no equivocarse de calle
    const busy = s.next && s.next.type !== 'arrive' && s.toNext < Math.max(60, s.speed * 4);
    if (s.alert && !busy) {
      const { x, left } = s.alert, k = `${x.h.id}@${Math.round(x.d)}`;
      const lead = leadDistance(x.h.kind, s.speed);
      const stage = left <= Math.max(120, s.speed * 6) && x.h.kind === 'radar' ? 2 : 1;
      const done = this.alerted.get(k) ?? 0;
      const over = s.limit > 0 && s.speed * 3.6 > s.limit + 2;
      if (done < 1 && left <= lead) {
        this.alerted.set(k, stage);
        say({ text: hazardPhrase(x.h, left, s.limit), prio: 1, chime: 'alert' });
      } else if (done === 1 && stage === 2 && over) {
        this.alerted.set(k, 2);
        say({ text: `Radar. Baja a ${s.limit}.`, prio: 1, chime: 'speed' });
      }
    }

    const tol = this.o.tolerance ?? 5;
    if (s.limit > 0 && s.speed * 3.6 > s.limit + tol) {
      this.overSince ||= t;
      if (t - this.overSince > 3000 && t - this.overSaid > 60000) {
        this.overSaid = t;
        say({ text: '', prio: 0, chime: 'speed' });
      }
    } else this.overSince = 0;
  }

  private snapshot(t: number): NavState {
    const { line, steps, roads, limits, times, stops } = this.route;
    const arrived = this.status === 'arrived';
    const off = this.status === 'off' || (this.offCount > 1 && !arrived);
    const pos = line.at(this.d);
    const d = this.d, v = this.v;
    const remaining = Math.max(0, line.length - d);
    const left = Math.max(0, (times[times.length - 1] - timeAt(this.route, d)) * this.factor);

    let i = steps.findIndex((m) => m.d > d + 1 && m.type !== 'depart');
    if (i < 0) i = steps.length - 1;
    const next = steps[i] ?? null;
    const toNext = next ? Math.max(0, next.d - d) : 0;
    const after = steps[i + 1];
    const chain = next && after && after.type !== 'exitroundabout' && after.d - next.d < Math.max(90, Math.min(400, v * 13));

    // Carriles de la maniobra o de un cruce anterior en el que hay que colocarse bien
    const look = Math.max(160, Math.min(1200, v * 26));
    let lanes: Lane[] | null = null, lanesBefore = false;
    const hint = this.route.laneHints.find((x) => x.d > d && x.d < (next?.d ?? Infinity) - 40);
    if (hint && hint.d - d < Math.max(90, v * 11)) {
      lanes = hint.lanes;
      lanesBefore = true;
    } else if (next?.lanes && toNext < look) lanes = next.lanes;

    let road: RoadSpan | null = null;
    for (const r of roads) {
      if (r.d > d + 3) break;
      road = r;
    }
    const limit = limits[pos.i] ?? 0;

    let alert: NavState['alert'] = null;
    for (const x of this.hazards) {
      if (x.d < d - 15) continue;
      const gap = x.d - d;
      if (gap > leadDistance(x.h.kind, v) * 1.15) break;
      alert = { x, left: Math.max(0, gap) };
      break;
    }

    return {
      status: this.status,
      at: off ? this.raw : pos.p,
      brg: off ? this.rawBrg : line.heading(d, 18),
      speed: v,
      d,
      remaining,
      left,
      eta: t + left * 1000,
      next,
      nextIndex: i,
      toNext,
      then: chain ? after : null,
      lanes,
      lanesBefore,
      road,
      limit,
      speeding: limit > 0 && v * 3.6 > limit + (this.o.tolerance ?? 5),
      estimated: this.estimated,
      uncertainty: this.estimated ? this.margin() : 0,
      alert,
      zone: this.zone(t, limit),
      stopsDone: Math.min(this.stopsDone, stops.length - 1),
    };
  }

  /** Velocidad media dentro de un radar de tramo. */
  private zone(t: number, limit: number): NavState['zone'] {
    const z = this.zoneIn;
    if (z && (this.d > z.x.end! || this.d < z.x.d - 50)) this.zoneIn = null;
    if (!this.zoneIn) {
      const x = this.hazards.find((h) => h.h.kind === 'tramo' && h.end !== undefined && this.d >= h.d && this.d < h.end);
      if (!x) return null;
      this.zoneIn = { x, t, d: this.d };
    }
    const { x, t: t0, d: d0 } = this.zoneIn;
    const s = (t - t0) / 1000;
    return { avg: s > 4 ? ((this.d - d0) / s) * 3.6 : this.v * 3.6, left: x.end! - this.d, limit: x.h.limit ?? limit };
  }
}

/** Genera posiciones como las de un GPS a lo largo de una ruta, para previsualizar y para las pruebas. */
export class Simulator {
  private route: Route;
  d: number;
  v = 0;

  constructor(route: Route, from = 0) {
    this.route = route;
    this.d = from;
  }

  step(dt: number, t: number, noise = 0): Fix | null {
    const { line, times, steps, limits, mode } = this.route;
    if (this.d >= line.length) return null;
    const i = line.indexAt(this.d);
    const seg = line.cum[i + 1] - line.cum[i], ts = times[i + 1] - times[i];
    const lim = limits[i] ? limits[i] / 3.6 : Infinity;
    let goal = Math.min(ts > 0.05 ? (seg / ts) * 1.15 : 8, lim, mode === 'foot' ? 1.4 : mode === 'bike' ? 6 : 38);
    if (motorized(mode)) goal = Math.max(goal, 4);
    // Frena antes de girar, como haría cualquiera
    const turn = steps.find((m) => m.d > this.d && /turn|roundabout|endofroad|arrive|offramp/.test(m.type));
    if (turn) goal = Math.min(goal, Math.sqrt(2 * 1.6 * Math.max(0, turn.d - this.d)) + (turn.type === 'offramp' ? 14 : 5));
    this.v += Math.max(-4 * dt, Math.min(2.2 * dt, goal - this.v));
    this.d = Math.min(line.length, this.d + this.v * dt);
    const q = line.at(this.d);
    const r = () => (Math.random() + Math.random() - 1) * noise;
    const p = noise ? offset(offset(q.p, 0, r()), 90, r()) : q.p;
    return { lng: p[0], lat: p[1], acc: Math.max(4, noise), speed: this.v, brg: q.brg, t };
  }
}

export { announce };
