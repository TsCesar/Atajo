/**
 * Límites generales de velocidad de los vehículos pesados, por país: [carretera, calzadas separadas, autopista], en km/h.
 *
 * El límite que viene con la ruta es el de la señal o el general de los turismos: en una autovía a 120, un camión va a 90. El que se
 * enseña y con el que se avisa es el menor de los dos. Cuando las fuentes consultadas no coinciden se toma el más bajo, y de los
 * países que no están aquí no se dice nada (fuentes y fecha, en docs/camiones-normativa.md). España: Reglamento General de
 * Circulación, artículo 48, y diez kilómetros por hora menos con mercancías peligrosas.
 */
import { countriesNear } from '../api/world.ts';
import type { Route } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import type { Truck } from './rules.ts';

export type Caps = [number, number, number];
/** Reglas por país, de la más exigente a la general: la primera que cumple el vehículo. */
const HEAVY: Record<string, { over: number; joined?: boolean; v: Caps }[]> = {
  ES: [{ over: 3.5, v: [80, 90, 90] }],
  PT: [{ over: 3.5, joined: true, v: [70, 70, 70] }, { over: 3.5, v: [80, 80, 90] }],
  FR: [{ over: 12, v: [80, 80, 90] }, { over: 3.5, v: [80, 90, 90] }],
  IT: [{ over: 12, v: [70, 70, 80] }, { over: 3.5, joined: true, v: [70, 70, 80] }, { over: 3.5, v: [80, 80, 100] }],
  DE: [{ over: 7.5, v: [60, 80, 80] }, { over: 3.5, joined: true, v: [60, 80, 80] }, { over: 3.5, v: [80, 80, 80] }],
  AT: [{ over: 3.5, v: [70, 80, 80] }],
  CH: [{ over: 3.5, v: [80, 80, 80] }],
  LI: [{ over: 3.5, v: [80, 80, 80] }],
  BE: [{ over: 7.5, v: [60, 80, 80] }, { over: 3.5, v: [70, 80, 80] }],
  NL: [{ over: 3.5, v: [80, 80, 80] }],
  LU: [{ over: 3.5, v: [75, 75, 90] }],
  DK: [{ over: 3.5, v: [80, 80, 80] }],
  SE: [{ over: 3.5, v: [80, 80, 80] }],
  FI: [{ over: 3.5, v: [80, 80, 80] }],
  NO: [{ over: 3.5, v: [80, 80, 80] }],
  IE: [{ over: 3.5, v: [80, 80, 80] }],
  GB: [{ over: 7.5, v: [80, 96, 96] }, { over: 3.5, joined: true, v: [80, 96, 96] }, { over: 3.5, v: [80, 96, 112] }],
  // Escocia e Irlanda del Norte no subieron los de más de 7,5 t en 2015
  'GB-N': [{ over: 7.5, v: [64, 80, 96] }, { over: 3.5, joined: true, v: [64, 80, 96] }, { over: 3.5, v: [80, 96, 112] }],
  PL: [{ over: 3.5, v: [70, 70, 80] }],
  CZ: [{ over: 3.5, v: [80, 80, 80] }],
  SK: [{ over: 3.5, v: [80, 80, 80] }],
  HU: [{ over: 3.5, v: [70, 70, 80] }],
  SI: [{ over: 7.5, v: [70, 70, 80] }, { over: 3.5, v: [80, 80, 80] }],
  HR: [{ over: 3.5, v: [70, 70, 80] }],
  RS: [{ over: 3.5, v: [70, 70, 80] }],
  RO: [{ over: 7.5, v: [70, 80, 90] }, { over: 3.5, joined: true, v: [70, 80, 90] }, { over: 3.5, v: [80, 90, 100] }],
  BG: [{ over: 3.5, joined: true, v: [70, 70, 90] }, { over: 3.5, v: [80, 80, 100] }],
  GR: [{ over: 3.5, joined: true, v: [70, 70, 70] }, { over: 3.5, v: [80, 80, 85] }],
  CY: [{ over: 3.5, v: [64, 70, 80] }],
  EE: [{ over: 7.5, v: [70, 90, 90] }, { over: 3.5, v: [90, 90, 90] }],
  LV: [{ over: 3.5, v: [70, 70, 70] }],
  LT: [{ over: 3.5, v: [70, 70, 90] }],
};
export const KNOWN = Object.keys(HEAVY).filter((c) => c.length === 2);
/** Escocia (al norte de la línea del Solway al Tweed) e Irlanda del Norte. */
const northern = (p: LngLat) => (p[0] < -5.3 ? p[1] > 54 : p[1] > 55 + Math.max(-0.1, (p[0] + 3.05) * 0.79));
const isJoined = (t: Truck) => t.trailer || t.kind === 'articulado' || t.kind === 'trenCarretera' || t.kind === 'remolque';

/** Límites del vehículo en un país; null = los de los turismos, o no se sabe. */
export function capsOf(cc: string, t: Truck): Caps | null {
  // En España las furgonetas llevan los de los camiones (artículo 48); una autocaravana, solo si pasa de 3,5 t
  if (cc === 'ES') { if (t.kind === 'autocaravana' && t.mma <= 3.5) return null; const d = t.adr.on ? 10 : 0; return [80 - d, 90 - d, 90 - d]; }
  if (t.mma <= 3.5 || t.kind === 'autocaravana') return null;
  // El articulado portugués va como el camión solo: la norma rebaja al que lleva remolque
  const joined = isJoined(t) && !(cc === 'PT' && (t.kind === 'articulado' || t.kind === 'cisterna'));
  return HEAVY[cc]?.find((x) => t.mma > x.over && (!x.joined || joined))?.v ?? null;
}

const countryOf = (p: LngLat) => { const cc = countriesNear(p, 300, 1)[0]; return cc === 'GB' && northern(p) ? 'GB-N' : cc; };
const pick = (c: Caps, fast: boolean, posted: number) => (fast ? c[2] : posted >= 100 ? c[1] : c[0]);
/** Límite del vehículo en un punto si manda sobre el de la señal; 0 si no. Sin límite conocido solo se dice en autopista: en las demás puede ser una calle. */
export function capOf(at: LngLat, t: Truck, fast: boolean, posted: number): number {
  const cc = countryOf(at), c = cc && capsOf(cc, t);
  if (!c) return 0;
  const v = pick(c, fast, posted);
  return (posted ? posted > v : fast) ? v : 0;
}

/** Baja los límites de la ruta a los del vehículo y apunta en cuáles lo ha hecho. Devuelve los países sin datos. */
export function capRoute(r: Route, t: Truck): string[] {
  const n = r.limits.length, own = r.ownLimit ?? new Uint8Array(n), missing = new Set<string>();
  let cc: string | undefined, next = 0, road = 0;
  for (let i = 0; i < n; i++) {
    const d = r.line.cum[i];
    if (d >= next) { cc = countryOf(r.line.coords[i]); next = d + 2500; }
    while (road + 1 < r.roads.length && r.roads[road + 1].d <= d + 1) road++;
    if (!cc) continue;
    const caps = capsOf(cc, t);
    if (!caps) { if (t.mma > 3.5 && t.kind !== 'autocaravana' && !HEAVY[cc]) missing.add(cc); continue; }
    const fast = !!r.roads[road]?.motorway, posted = r.limits[i], cap = pick(caps, fast, posted);
    if (posted ? posted > cap : fast) { r.limits[i] = cap; own[i] = 1; }
  }
  if (own.some(Boolean)) r.ownLimit = own;
  return [...missing];
}
