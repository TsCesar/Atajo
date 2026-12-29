import type { Fix } from '../types.ts';
import { APPROX_M, qualityOf } from './fixes.ts';

/**
 * Qué pasa con la posición y por qué. Hasta la RC4 casi todo se decía igual, «Sin señal GPS», y en las pruebas sin internet no había forma de
 * saber si faltaban los satélites, el permiso o nada en absoluto (RC4-026). Son cosas distintas y cada una se arregla de una manera.
 */
export type Trouble =
  /** sin permiso de ubicación */
  | 'denied'
  /** la ubicación del teléfono está apagada */
  | 'off'
  /** encendida, pero sin el receptor de satélites: solo wifi y antenas, que sin internet no dan nada */
  | 'nets'
  /** el ahorro de batería la corta */
  | 'saver'
  /** todavía no ha llegado ninguna posición */
  | 'first'
  /** no llega la señal de los satélites: techo, túnel, garaje */
  | 'sky'
  /** se ven satélites, pero pocos o flojos para calcular */
  | 'weak'
  /** hay señal de sobra y aun así no llegan posiciones nuevas */
  | 'old'
  /** llega, pero imprecisa */
  | 'rough'
  /** imprecisa porque solo se ha dado permiso para la aproximada */
  | 'approx';

export interface Sky { used: number; view: number; strong?: number; t: number }
export interface WhereInput {
  status: 'idle' | 'asking' | 'searching' | 'ok' | 'denied' | 'off';
  fix: Fix | null;
  /** hora de las posiciones (util/clock.ts) */
  now: number;
  /** permiso para la posición precisa */
  precise: boolean;
  /** el receptor de satélites está encendido (true si no se sabe) */
  gps: boolean;
  sky: Sky | null;
  /** el ahorro de batería apaga la ubicación con la pantalla apagada, o tiene restringida la app */
  saver: boolean;
}

/** Un recuento de satélites de hace más de esto no dice nada de ahora. */
const SKY_MS = 20_000;

/** Lo que falla, o null si la posición es buena y de ahora. */
export function trouble(x: WhereInput): Trouble | null {
  if (x.status === 'denied') return 'denied';
  if (x.status === 'off') return 'off';
  const q = qualityOf(x.fix, x.now, x.precise);
  if (q === 'gps') return null;
  // Con la ubicación encendida pero sin satélites, la causa es esa aunque aún llegue alguna posición de antenas
  if (!x.gps && (q !== 'approx' || (x.fix?.src ?? '') === 'network')) return 'nets';
  if (q === 'approx') return x.precise ? 'rough' : 'approx';
  const sky = x.sky && x.now - x.sky.t < SKY_MS && x.sky.used >= 0 ? x.sky : null;
  if (sky) {
    const good = sky.strong ?? sky.used;
    if (!sky.view || (!good && !sky.used)) return x.fix ? 'sky' : 'first';
    if (good < 4) return 'weak';
  }
  if (x.saver) return 'saver';
  return x.fix ? (sky ? 'old' : 'sky') : 'first';
}

/** Metros a partir de los que una posición deja de ser exacta. */
export { APPROX_M };
