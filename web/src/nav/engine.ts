import { msg } from '../i18n/index.ts';
import { limitOf } from '../i18n/units.ts';
import { motorized, type Fix, type Lane, type Maneuver, type Mode, type RoadSpan, type Route } from '../types.ts';
import { angDiff, dist, offset, type LngLat } from '../util/geo.ts';
import { alongTurns } from './turns.ts';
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
  /** ese límite es el de tu vehículo, no el de la señal */
  limitOwn: boolean;
  speeding: boolean;
  /**
   * De dónde sale la posición: medida; todavía ninguna (se espera a la señal); calculada sobre la ruta mientras no hay señal; o la
   * última que hubo, sin nada con lo que seguir calculando.
   */
  gps: 'ok' | 'waiting' | 'estimated' | 'lost';
  /** ms desde la última posición de verdad (0 si acaba de llegar o si no ha llegado ninguna) */
  silent: number;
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
/** Sin una posición nueva en este tiempo, lo que hay en pantalla ya no es «dónde estás» sino «dónde estabas». Parado, tarda más en importar. */
const LOST_MS = 8000, LOST_STILL_MS = 20_000;
/** Un hueco más corto entre posiciones es normal (calles estrechas, árboles, un receptor sencillo): se sigue calculando, pero no se alarma a nadie. */
export const TELL_MS = 6000;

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
  /** última posición buena, y hora de la última de cualquier clase */
  private good: Fix | null = null;
  private seen = 0;
  /** hora de la última velocidad medida por el receptor */
  private measured = 0;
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
  /** giro acumulado según el giroscopio, y cuánto llevaba y dónde estaba al perder la señal */
  private yaw: { v: number; t: number } | null = null;
  private yawAt: { v: number; d: number } | null = null;
  /** el receptor no usa ningún satélite, y desde cuándo */
  private dark = 0;
  /** metros que se podrían haber recorrido sin que la posición estimada haya avanzado */
  private drift = 0;
  /** viaje retomado: la primera posición dice por dónde se va */
  private seeking = false;
  /** margen con el que se quedó la última corrección por el giro, y lo estimado desde ella */
  private fixedBy: { slack: number; m: number; ms: number } | null = null;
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

  /** Cuánto ha girado el coche desde que empezó la ruta (grados, como las agujas del reloj). */
  setTurn(yaw: number, t: number) {
    this.yaw = { v: yaw, t };
  }

  /** Satélites en uso (null: el teléfono no lo dice). Sin ninguno, una posición poco precisa es de antenas aunque no lo diga. */
  setSky(used: number | null, t: number) {
    if (used !== 0) this.dark = 0;
    else this.dark ||= t;
  }

  /** Se retoma un viaje cortado: se busca en toda la ruta con la primera posición que llegue, no solo al principio. */
  resume() {
    this.seeking = true;
  }

  setHazards(h: RouteHazard[]) {
    this.hazards = h;
  }

  /**
   * Sitúa la navegación en mitad de la ruta: al retomar un viaje que se cortó no se está al principio. Devuelve cuántas paradas
   * quedan atrás, o null si se está lejos de la ruta.
   */
  private seek(fix: Fix): number | null {
    const hit = this.route.line.project([fix.lng, fix.lat], 0, Infinity, fix.speed && fix.speed > 3 ? fix.brg : null);
    if (!hit || hit.off > Math.max(60, fix.acc + 40)) return null;
    this.d = hit.d;
    this.started = true;
    const { stops, mode } = this.route;
    while (this.stopsDone < stops.length - 1 && stops[this.stopsDone] < this.d - ARRIVE[mode]) this.stopsDone++;
    return this.stopsDone;
  }

  /** La ruta cambia mientras se va sin señal: la posición sigue siendo la calculada, con la duda que ya llevaba. */
  adopt(o: NavEngine, t: number): NavState {
    const hit = this.route.line.project(o.route.line.at(o.d).p, 0, 3000);
    this.d = hit && hit.off < 80 ? hit.d : 0;
    this.started = true;
    for (const k of ['good', 'seen', 'measured', 'lastT', 'v', 'raw', 'rawBrg', 'estimatedM', 'estimatedMs', 'estimated', 'drift', 'dark', 'still', 'roughSaid'] as const) (this as any)[k] = o[k];
    return this.snapshot(t);
  }

  get distance() {
    return this.d;
  }

  update(fix: Fix): NavState {
    const { line, mode } = this.route;
    const motor = motorized(mode);
    if (this.seen && fix.t <= this.seen) return this.snapshot(fix.t);
    const dt = this.lastT ? Math.max(0, Math.min(30, (fix.t - this.lastT) / 1000)) : 0;
    this.seen = this.lastT = fix.t;
    // Una posición muy imprecisa (típica dentro de un túnel) no debe mover el ajuste. Tampoco la que da el teléfono con las antenas
    // cuando ya no ve ningún satélite: en un túnel urbano cae en la calle de al lado y parecería un desvío
    const dark = motor && this.dark > 0 && fix.acc > 20;
    if (dark || fix.acc > (motor ? 90 : 60)) {
      // Sin ninguna buena todavía, no hay desde dónde calcular: se sigue esperando
      if (!this.good) return this.snapshot(fix.t);
      // Si el receptor no mide su velocidad, sacarla de dos posiciones así es ruido: se sigue con la que se llevaba
      if (!dark && fix.speed !== null) this.v = fix.speed;
      this.advance(this.cruise(this.v), dt);
      return this.after(fix.t, true);
    }
    // Sin velocidad del receptor, se calcula con el desplazamiento. Si hasta hace nada la medía, esta viene de otro sitio (antenas):
    // el salto entre una y otra no es velocidad, y se sigue con la que se llevaba
    const prev = this.good;
    let v = fix.speed;
    if (v !== null) this.measured = fix.t;
    else if (prev && fix.t - this.measured < 10_000) v = this.v;
    else if (prev) {
      const moved = dist([prev.lng, prev.lat], [fix.lng, fix.lat]);
      v = moved > prev.acc * 0.5 ? moved / ((fix.t - prev.t) / 1000) : 0;
    }
    v = v ?? 0;
    const p: LngLat = [fix.lng, fix.lat];
    this.good = fix;
    this.v = v;
    this.raw = p;
    if (fix.brg !== null && v > 1) this.rawBrg = fix.brg;
    if (this.seeking) {
      this.seeking = false;
      this.seek(fix);
    }
    // Al volver la señal (salida de un túnel, un semáforo bajo un puente), la posición estimada puede ir adelantada o
    // atrasada: se busca en la ruta desde donde se perdió hasta algo más allá, en vez de dar al coche por perdido
    const blind = this.estimatedMs ? this.margin() * 2 : 0, ran = blind ? this.estimatedM : 0;
    this.estimatedM = 0;
    this.estimatedMs = 0;
    this.fixedBy = null;
    this.drift = 0;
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
      this.yawAt = this.yaw && fix.t - this.yaw.t < 4000 ? { v: this.yaw.v, d: this.d } : null;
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
    const silent = this.seen ? t - this.seen : 0;
    if (motor && this.status === 'going' && this.started && silent > 2200 && this.v > 3) {
      const inTunnel = this.route.tunnels.some(([a, b]) => this.d >= a - 60 && this.d <= b + 40);
      if (inTunnel || this.estimatedM < 500) {
        // Si el teléfono ha tenido la app dormida un rato, no se da por hecho que se haya seguido a la misma velocidad: se avanza
        // unos segundos y lo demás cuenta como incertidumbre, hasta que haya otra posición
        const gap = (t - this.lastT) / 1000, dt = Math.min(gap, 10);
        this.lastT = t;
        this.estimatedMs += (gap - dt) * 1000;
        this.drift += this.still ? 0 : this.v * (gap - dt);
        this.advance(this.cruise(this.v), dt);
        return this.after(t, true);
      }
      // Fuera de un túnel no se sigue avanzando a ciegas: la posición se queda donde está y lo que crece es la duda
      const dt = (t - this.lastT) / 1000;
      this.lastT = t;
      this.estimatedMs += dt * 1000;
      this.drift += this.still ? 0 : this.v * dt;
    }
    return this.snapshot(t);
  }

  /** Velocidad a la que se supone que se sigue sin señal: parado si el acelerómetro lo dice; si no, la de antes sin pasar del límite. */
  private cruise(v: number) {
    // Tras unos segundos a ciegas se supone que se respeta el límite de la vía, no la velocidad de entrada
    const limit = this.route.limits[this.route.line.indexAt(this.d)] ?? 0;
    return this.still ? 0 : limit > 0 && this.estimatedMs > 8000 ? Math.min(v, (limit / 3.6) * 1.05) : v;
  }

  private advance(v: number, dt: number) {
    const step = v * dt;
    this.estimatedM += step;
    this.estimatedMs += dt * 1000;
    this.d = Math.min(this.route.line.length, this.d + step);
    this.byTurn();
  }

  /**
   * En un túnel con curvas, el giro del coche dice por cuál va: si la carretera ya ha torcido treinta grados y el coche solo quince,
   * va más atrás de lo que se calculaba. En recta no dice nada y no se toca.
   */
  private byTurn() {
    if (!this.yaw || !this.yawAt || this.lastT - this.yaw.t > 4000) return;
    const m = this.margin(), hit = alongTurns(this.route.line, this.yawAt.d, this.d, this.yaw.v - this.yawAt.v, m * 2 + 40);
    if (!hit || hit.slack >= m) return;
    this.d = Math.max(this.yawAt.d, Math.min(this.route.line.length, hit.d));
    this.fixedBy = { slack: hit.slack, m: this.estimatedM, ms: this.estimatedMs };
  }

  /** Margen de la posición estimada: crece con lo recorrido a ciegas (la velocidad real varía) y con el tiempo. */
  private margin() {
    const f = this.fixedBy;
    return Math.round((f ? f.slack : 12) + 0.12 * (this.estimatedM - (f?.m ?? 0)) + 0.6 * ((this.estimatedMs - (f?.ms ?? 0)) / 1000) + this.drift);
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
    if (s.estimated && s.uncertainty > 25 && s.silent > TELL_MS && !this.roughSaid) {
      this.roughSaid = true;
      say({ text: 'Sin señal GPS: calculo la posición. Las distancias son aproximadas.', prio: 0 });
    } else if (!s.estimated && this.roughSaid) {
      this.roughSaid = false;
      say({ text: 'Señal GPS recuperada.', prio: 0 });
    }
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
        say({ text: hazardPhrase(x.h, left, s.limit, s.limitOwn), prio: 1, chime: 'alert' });
      } else if (done === 1 && stage === 2 && over) {
        this.alerted.set(k, 2);
        say({ text: msg('guia.radar_baja', { limite: limitOf(s.limit) }), prio: 1, chime: 'speed' });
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
    const d = this.d, v = this.v, silent = this.good ? Math.max(0, t - this.good.t) : 0;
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
      limitOwn: limit > 0 && !!this.route.ownLimit?.[pos.i],
      speeding: limit > 0 && v * 3.6 > limit + (this.o.tolerance ?? 5),
      gps: !this.good ? 'waiting' : this.estimated ? 'estimated' : silent > (this.still || v < 1 ? LOST_STILL_MS : LOST_MS) ? 'lost' : 'ok',
      silent,
      estimated: this.estimated,
      uncertainty: this.estimated ? this.margin() : 0,
      alert,
      zone: this.zone(t, limit, !!this.route.ownLimit?.[pos.i]),
      stopsDone: Math.min(this.stopsDone, stops.length - 1),
    };
  }

  /** Velocidad media dentro de un radar de tramo. */
  private zone(t: number, limit: number, own = false): NavState['zone'] {
    const z = this.zoneIn;
    if (z && (this.d > z.x.end! || this.d < z.x.d - 50)) this.zoneIn = null;
    if (!this.zoneIn) {
      const x = this.hazards.find((h) => h.h.kind === 'tramo' && h.end !== undefined && this.d >= h.d && this.d < h.end);
      if (!x) return null;
      this.zoneIn = { x, t, d: this.d };
    }
    const { x, t: t0, d: d0 } = this.zoneIn;
    const s = (t - t0) / 1000;
    return { avg: s > 4 ? ((this.d - d0) / s) * 3.6 : this.v * 3.6, left: x.end! - this.d, limit: own && limit ? Math.min(x.h.limit ?? limit, limit) : x.h.limit ?? limit };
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
