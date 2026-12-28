export { announce, departure, now } from './phrases.ts';
import type { Hazard } from '../types.ts';
import { cap, sayDist } from './phrases.ts';
import { hazardName } from './hazards.ts';

/** `own`: el límite es el del vehículo; si es menor que el del radar, es el que vale. */
export function hazardPhrase(h: Hazard, d: number, limit: number, own = false): string {
  const lim = own && limit ? Math.min(h.limit ?? limit, limit) : h.limit ?? limit;
  const at = d < 60 ? 'aquí mismo' : `a ${sayDist(d)}`;
  if (h.kind === 'radar') return `Radar ${at}.${lim ? ` Límite, ${lim}.` : ''}`;
  if (h.kind === 'tramo') return `Radar de tramo ${at}.${lim ? ` Límite, ${lim}.` : ''}`;
  return `${cap(h.label || hazardName(h.kind))} ${at}${h.stale ? `, según un dato de las ${h.stale}` : ''}.`;
}
