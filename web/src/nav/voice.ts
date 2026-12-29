import { msg } from '../i18n/index.ts';
import type { Maneuver, Mode, Route } from '../types.ts';
import { announce, announceRough, now as sayNow, sayDist, sayName, withArticle } from './phrases.ts';

export interface Utterance {
  text: string;
  /** 2 = maniobra inminente: interrumpe lo que se esté diciendo */
  prio: 0 | 1 | 2;
}

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Distancias de aviso según la velocidad: lejos, preparación, cerca y ahora. */
export function thresholds(mode: Mode, v: number): { far: number; mid: number; near: number; now: number } {
  if (mode === 'foot') return { far: 0, mid: 0, near: 45, now: 12 };
  if (mode === 'bike') return { far: 0, mid: 250, near: 80, now: 22 };
  const now = clamp(v * 3.2, 20, 80), near = clamp(v * 9, 80, 300);
  if (v > 22) return { far: 2000, mid: 800, near, now };
  if (v > 14) return { far: 1000, mid: 450, near, now };
  return { far: 0, mid: 300, near, now };
}

type Level = 'far' | 'mid' | 'near' | 'now' | 'rough';

/** Decide qué decir y cuándo. No sabe nada de altavoces: devuelve frases. */
export class VoiceGuide {
  private route: Route;
  private said = new Map<number, Set<Level>>();
  private idx = -1;
  private lastAt = -1e9;
  private lastD = 0;

  constructor(route: Route) {
    this.route = route;
  }

  private has(i: number, l: Level) {
    return this.said.get(i)?.has(l) ?? false;
  }
  private mark(i: number, ...l: Level[]) {
    let s = this.said.get(i);
    if (!s) this.said.set(i, (s = new Set()));
    for (const x of l) s.add(x);
  }

  /** `next` es el índice en route.steps de la próxima maniobra; `d` los metros que faltan. */
  update(next: number, d: number, speed: number, t: number, uncertainty = 0): Utterance | null {
    const steps = this.route.steps, m = steps[next];
    if (!m) return null;
    // Posición estimada con un margen grande: nada de distancias exactas ni de «gira ahora»
    if (uncertainty > Math.max(25, d * 0.3)) return this.rough(next, d, speed, t, uncertainty);
    const mode = this.route.mode;
    const v = Math.max(speed, mode === 'foot' ? 1.2 : mode === 'bike' ? 3 : 6);
    const th = thresholds(mode, v);
    const changed = next !== this.idx;
    const sinceLast = t - this.lastAt;

    if (changed) {
      const first = this.idx < 0;
      this.idx = next;
      // Tramo largo por delante: se confirma por dónde se sigue y se calla
      const road = this.roadAt(m.d - d);
      if (!first && d > Math.max(3000, th.far * 1.4) && mode !== 'foot' && road) {
        this.lastAt = t;
        this.lastD = d;
        return { text: msg('guia.sigue_por', { via: sayName(withArticle(road)), dist: sayDist(d) }), prio: 0 };
      }
    }

    const follow = this.followUp(next, v);
    const emit = (text: string, prio: Utterance['prio']): Utterance => {
      this.lastAt = t;
      this.lastD = d;
      return { text, prio };
    };

    if (d <= th.now && !this.has(next, 'now')) {
      this.mark(next, 'now', 'near', 'mid', 'far');
      // Incorporarse al carril o salir de la glorieta ya se ha anunciado: repetirlo estorba
      if (m.type === 'merge' && sinceLast < 12000) return null;
      if (m.type === 'arrive' || m.type === 'waypoint') return null; // lo dice el motor al llegar
      return emit(sayNow(m, follow), 2);
    }
    if (d <= th.near && d > th.now * 1.5 && !this.has(next, 'near')) {
      const heard = this.has(next, 'mid');
      this.mark(next, 'near', 'mid', 'far');
      if (m.type === 'exitroundabout') return null;
      if ((m.type === 'arrive' || m.type === 'waypoint') && heard) return null; // con una vez basta
      if (sinceLast < 5000 && Math.abs(this.lastD - d) < 90) return null;
      return emit(announce(m, d, follow), 1);
    }
    if (th.mid && d <= th.mid && d > th.near * 1.3 && !this.has(next, 'mid')) {
      this.mark(next, 'mid', 'far');
      if (m.type === 'exitroundabout' || m.type === 'merge') return null;
      if (sinceLast < 9000 && !changed) return null;
      return emit(announce(m, d, null, true), 1);
    }
    if (th.far && d <= th.far && d > th.mid * 1.4 && !this.has(next, 'far')) {
      this.mark(next, 'far');
      if (m.type === 'exitroundabout' || m.type === 'merge' || (m.type === 'fork' && !m.dest)) return null;
      return emit(announce(m, d), 0);
    }
    return null;
  }

  private rough(next: number, d: number, speed: number, t: number, u: number): Utterance | null {
    const m = this.route.steps[next], mode = this.route.mode;
    const v = Math.max(speed, mode === 'foot' ? 1.2 : mode === 'bike' ? 3 : 6), th = thresholds(mode, v);
    // Una sola vez por maniobra, cuando podría estar ya cerca teniendo en cuenta el margen
    if (d - u > th.near || this.has(next, 'rough')) return null;
    this.mark(next, 'rough', 'far', 'mid');
    if (d - u <= th.now) this.mark(next, 'near');
    this.lastAt = t;
    this.lastD = d;
    return { text: announceRough(m, this.followUp(next, v)), prio: 1 };
  }

  /** Segunda maniobra, si llega tan pronto que no dará tiempo a anunciarla aparte. */
  private followUp(i: number, v: number): Maneuver | null {
    const a = this.route.steps[i], b = this.route.steps[i + 1];
    if (!b || a.type === 'arrive' || b.type === 'exitroundabout' || b.type === 'merge') return null;
    const gap = b.d - a.d;
    if (gap > clamp(v * 6, 30, 160)) return null;
    this.mark(i + 1, 'near', 'mid', 'far');
    return b;
  }

  private roadAt(d: number): string | undefined {
    const rs = this.route.roads;
    let r = rs[0];
    for (const x of rs) {
      if (x.d > d + 5) break;
      r = x;
    }
    return r?.refs[0] && r.motorway ? r.refs[0] : r?.name ?? r?.refs[0];
  }
}
