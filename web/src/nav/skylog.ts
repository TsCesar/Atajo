import type { Trouble } from './where.ts';

/**
 * Cómo ha ido la señal: cuántas posiciones han llegado, cuánto se ha esperado entre una y otra y qué pasaba cuando no llegaban. La pérdida larga de
 * GPS sin internet (RC4-033) no se deja ver en ningún emulador; con esto, quien la sufra en su teléfono puede enseñar qué ha pasado en vez de contarlo.
 * No guarda ninguna posición: solo horas, esperas, precisión y satélites.
 */
export interface Where { online: boolean; nav: boolean; used: number; view: number; why: Trouble | null }
/** Un rato seguido con la misma red y con ruta o sin ella. `worst`, segundos de la espera más larga; `out`, posiciones descartadas. */
export interface Leg { a: number; b: number; online: boolean; nav: boolean; n: number; worst: number; acc: number; out: number }
/**
 * Un hueco sin posiciones. `used` y `view`, satélites en ese momento; -1 si el teléfono no lo dice. `first`, se esperaba la primera; `asked`, veces que
 * se le ha vuelto a pedir al receptor porque no contestaba.
 */
export interface Hole { t: number; s: number; used: number; view: number; why: Trouble | null; online: boolean; nav: boolean; first?: boolean; asked?: number }
export interface SkyBook { legs: Leg[]; holes: Hole[] }

/** Lo que un receptor corriente puede callar sin que pase nada. */
const QUIET_S = 6;
/** Y lo que puede tardar en dar la primera recién encendido. */
const FIRST_S = 15;
const LEGS = 40, HOLES = 80, KEEP_MS = 14 * 864e5, APART_MS = 10 * 60e3;

export class SkyLog {
  book: SkyBook;
  private last = 0;
  /** Desde cuándo se espera la primera. */
  private from = 0;
  private open: Hole | null = null;
  constructor(book?: Partial<SkyBook> | null, now = Date.now()) {
    const fresh = <T extends { t?: number; b?: number }>(l: unknown): T[] => (Array.isArray(l) ? (l as T[]).filter((x) => now - (x.b ?? x.t ?? 0) < KEEP_MS) : []);
    this.book = { legs: fresh<Leg>(book?.legs), holes: fresh<Hole>(book?.holes) };
  }
  private leg(wall: number, w: Where): Leg {
    const l = this.book.legs.at(-1);
    if (l && l.online === w.online && l.nav === w.nav && wall - l.b < APART_MS && wall >= l.a) return l;
    const n: Leg = { a: wall, b: wall, online: w.online, nav: w.nav, n: 0, worst: 0, acc: 0, out: 0 };
    this.book.legs.push(n);
    if (this.book.legs.length > LEGS) this.book.legs.shift();
    return n;
  }
  /** Ha llegado una posición: `at`, su hora en el reloj que no salta; `wall`, la hora que se lee en el teléfono. */
  fix(at: number, wall: number, acc: number, w: Where) {
    const l = this.leg(wall, w), first = !this.last, since = this.last || this.from, wait = since ? (at - since) / 1000 : 0;
    if (this.open) this.shut(wait);
    else if (wait > (first ? FIRST_S : QUIET_S)) this.note(wall - wait * 1000, wait, { ...w, why: null }, first);
    this.from = 0;
    if (wait > 0) l.worst = Math.max(l.worst, wait);
    l.b = wall; l.n++; l.acc += (acc - l.acc) / l.n;
    if (at > this.last) this.last = at;
  }
  /** Ha llegado una que no vale: vieja, sin precisión o a kilómetros de la anterior. */
  refused(wall: number, w: Where) { const l = this.leg(wall, w); l.out++; l.b = wall; }
  /** Se está pidiendo la posición y aún no ha llegado ninguna: la espera cuenta desde la primera vez que se dice. null, no se está pidiendo. */
  asked(at: number | null) {
    if (at === null) this.from = 0;
    else if (!this.last && !this.from) this.from = at;
  }
  /** El pulso, cada pocos segundos: si no llega nada, se apunta mientras dura, que es cuando se sabe por qué. true si ha apuntado algo. */
  beat(now: number, wall: number, w: Where): boolean {
    const first = !this.last, since = this.last || this.from, wait = (now - since) / 1000;
    if (!since || wait <= (first ? FIRST_S : QUIET_S)) return false;
    if (!this.open) this.open = this.note(wall - wait * 1000, wait, w, first);
    else {
      const h = this.open;
      h.s = wait;
      if (w.why && !h.why) h.why = w.why;
      // Recién encendido se van viendo poco a poco: lo que dice algo es a cuántos ha llegado sin dar ninguna posición
      if (h.first) { h.used = Math.max(h.used, w.used); h.view = Math.max(h.view, w.view); }
    }
    const l = this.leg(wall, w); l.worst = Math.max(l.worst, wait); l.b = wall;
    return true;
  }
  /** El receptor no contestaba y se le ha vuelto a pedir la posición (Locator.java). */
  poke() { if (this.open) this.open.asked = (this.open.asked ?? 0) + 1; }
  /** La ubicación se ha dejado de pedir a propósito (la aplicación está detrás y sin ruta): lo que no llegue no es un hueco. */
  rest() { this.last = this.from = 0; this.open = null; }
  clear() { this.book = { legs: [], holes: [] }; this.rest(); }
  private shut(wait: number) { if (this.open && wait > 0) this.open.s = wait; this.open = null; }
  private note(t: number, s: number, w: Where, first = false): Hole {
    const h: Hole = { t, s, used: w.used, view: w.view, why: w.why, online: w.online, nav: w.nav, ...(first && { first }) };
    this.book.holes.push(h);
    if (this.book.holes.length > HOLES) this.book.holes.shift();
    return h;
  }
}
