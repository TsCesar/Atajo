import { provinceAt } from '../api/spain.ts';
import { countryName } from '../api/world.ts';
import { landOf } from '../explore/find.ts';
import { fold } from '../search/text.ts';
import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';

interface Spot { address?: string; at: LngLat; kind?: string; live?: { cc?: string } | null }
/** Dirección con la provincia, si no la dice ya: «Calle Mayor, 3, Astorga (León)». Fuera de España va tal como viene. */
export function whereabouts(p: Spot, cc = landOf(p as Pick<Place, 'at' | 'live' | 'address'>)): string | undefined {
  if (cc !== 'ES' || p.kind === 'Dirección' || p.kind === 'Calle') return p.address;
  const pr = provinceAt(p.at)?.name;
  return !pr || fold(p.address ?? '').includes(fold(pr)) ? p.address : p.address ? `${p.address} (${pr})` : pr;
}
/** Lo mismo, y con el país si no es el de quien pregunta: «París, Francia». */
export function farabouts(p: Spot, home: string): string {
  const cc = landOf(p as Pick<Place, 'at' | 'live' | 'address'>), w = whereabouts(p, cc), name = cc && cc !== home ? countryName(cc) : '';
  return [w, w && name && fold(w).endsWith(fold(name)) ? '' : name].filter(Boolean).join(', ');
}
