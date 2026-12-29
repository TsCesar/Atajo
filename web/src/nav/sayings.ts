export { announce, departure, now } from './phrases.ts';
import type { Hazard } from '../types.ts';
import { cap, msg } from '../i18n/index.ts';
import { limitOf } from '../i18n/units.ts';
import { sayDist } from './phrases.ts';
import { hazardName } from './hazards.ts';

/** `own`: el límite es el del vehículo; si es menor que el del radar, es el que vale. */
export function hazardPhrase(h: Hazard, d: number, limit: number, own = false): string {
  const max = own && limit ? Math.min(h.limit ?? limit, limit) : h.limit ?? limit, lim = max ? limitOf(max) : 0;
  const donde = d < 60 ? msg('guia.aqui_mismo') : msg('guia.a_dist', { dist: sayDist(d) });
  if (h.kind === 'radar') return lim ? msg('guia.radar_limite', { donde, limite: lim }) : msg('guia.radar', { donde });
  if (h.kind === 'tramo') return lim ? msg('guia.tramo_limite', { donde, limite: lim }) : msg('guia.tramo', { donde });
  const que = cap(h.label || hazardName(h.kind));
  return h.stale ? msg('guia.peligro_dato', { que, donde, hora: h.stale }) : msg('guia.peligro', { que, donde });
}
