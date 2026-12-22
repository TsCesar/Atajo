import type { Fix } from '../types.ts';

/** Qué se puede decir de una posición. Una posición estimada en un túnel la marca el motor de navegación aparte. */
export type LocQuality = 'none' | 'gps' | 'approx' | 'old';

/** Una posición deja de ser "actual" a los 45 s sin otra nueva. */
export const STALE_MS = 45_000;
/** Por encima de este error (m) la posición se presenta como aproximada, no como exacta. */
export const APPROX_M = 100;

/**
 * Medida y buena, aproximada (antenas, permiso aproximado o mala precisión) o vieja.
 * Nunca se presenta como exacta una posición que no lo es.
 */
export function qualityOf(f: Fix | null, now: number, precise: boolean): LocQuality {
  if (!f) return 'none';
  if (f.src === 'sim') return 'gps';
  if (f.old || now - f.t > STALE_MS) return 'old';
  if (!precise || f.acc > APPROX_M) return 'approx';
  return 'gps';
}

/** Distancia aproximada en metros (suficiente para distancias de unos pocos km). */
const metres = (a: Fix, b: Fix) => Math.hypot((a.lng - b.lng) * Math.cos((b.lat * Math.PI) / 180), a.lat - b.lat) * 111_195;

/** Velocidad máxima creíble (m/s) entre dos posiciones, descontando su error: 75 m/s son 270 km/h. */
export const MAX_SPEED = 75;

/**
 * Descarta saltos imposibles: una posición de red a 2 km de una buena de hace 3 s no es real.
 * Si varias seguidas coinciden entre sí, sí lo es (el teléfono estaba equivocado antes, no ahora).
 */
export class JumpFilter {
  private jumps: Fix[] = [];

  accept(prev: Fix | null, f: Fix): boolean {
    // Sin referencia buena, o la nueva es precisa: no hay nada con lo que comparar o se confía en ella
    if (!prev || prev.old || f.acc <= 25 || prev.acc > 60) return this.reset();
    const dt = Math.max(1, (f.t - prev.t) / 1000);
    if ((metres(f, prev) - f.acc - prev.acc) / dt < MAX_SPEED) return this.reset();
    this.jumps.push(f);
    const agree = this.jumps.length >= 3 && this.jumps.every((j) => metres(j, f) < Math.max(80, f.acc * 1.5));
    if (agree) return this.reset();
    return false;
  }

  private reset() {
    this.jumps = [];
    return true;
  }
}
