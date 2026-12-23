/**
 * Restricciones de tráfico a camiones por días y horas (España: resolución anual de la DGT, BOE). Llegan en un
 * fichero de datos con cada tramo situado en el mapa: se cruzan con la ruta, con la hora a la que se pasará por allí
 * y con el camión. Si para el año de la ruta no hay resolución publicada, se dice.
 */
import { cached } from '../offline/db.ts';
import { getJson } from '../api/http.ts';
import { countriesNear } from '../api/world.ts';
import { WORLD_BASE } from '../offline/world.ts';
import type { Route } from '../types.ts';
import { decodePolyline, type LngLat } from '../util/geo.ts';
import { onLine, type Limit } from './check.ts';
import { isLight, type Truck } from './rules.ts';

export interface CalRow { r: string; a?: [number | null, string]; b?: [number | null, string]; h: [number, number][]; s?: string; w: 'mma7.5' | 'ejes4' | 'adr' | 'especial' | 'adelantar'; d: string[] | 'siempre' | 'laborables'; m: string; n?: string; p?: string; g?: string[] }
export interface Calendar { v: 1; anio: number; norma: { id: string; fecha: string; url: string; modifican?: string[] }; festivos: string[]; tramos: CalRow[] }
export interface CalendarHit {
  row: CalRow;
  /** metros desde la salida; null = afecta a todas las carreteras o no se ha podido situar */
  d: number | null;
  /** se pasará por allí con la restricción activa */
  active: boolean;
  /** hora a la que se pasa */
  at: number;
  text: string;
}
const load = (y: number) => cached<Calendar | null>(`camion:calendario:es:${y}`, 5 * 864e5, () => getJson(`${WORLD_BASE}camion-calendario-es-${y}.json`, { timeout: 15000 })).then((r) => r.v);
const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
export const hoursText = (h: [number, number][]) => h.map(([a, b]) => `de ${hhmm(a)} a ${hhmm(b)}`).join(' y ');
/** ¿Afecta esa fila al camión? */
export function affects(r: CalRow, t: Truck): boolean {
  // Son para el transporte de mercancías; una furgoneta no llega a 7,5 t
  if (isLight(t) && r.w !== 'adr') return false;
  if (r.w === 'mma7.5') return t.mma > 7.5;
  if (r.w === 'ejes4') return t.axles >= 4;
  if (r.w === 'adr') return t.adr.on;
  // Los que necesitan autorización por masas o dimensiones
  if (r.w === 'especial') return t.height > 4 || t.width > 2.6 || t.length > 18.75 || t.mma > 44;
  return false;
}
const iso = (t: number) => new Date(t).toLocaleDateString('sv-SE');
/** ¿Está activa a esa hora? */
export function activeAt(r: CalRow, c: Pick<Calendar, 'festivos'>, t: number): boolean {
  const day = iso(t), d = new Date(t), m = d.getHours() * 60 + d.getMinutes(), w = d.getDay();
  const today = r.d === 'siempre' || (r.d === 'laborables' ? w > 0 && w < 6 && !c.festivos.includes(day) : r.d.includes(day));
  return today && r.h.some(([a, b]) => m >= a && m < b);
}
/** ¿Toca ese día, aunque sea a otra hora? */
const thatDay = (r: CalRow, t: number) => r.d === 'siempre' || r.d === 'laborables' || r.d.includes(iso(t));

/** Restricciones por calendario que afectan a un camión en una ruta que sale a una hora. */
export async function calendarAlong(route: Route, t: Truck, when: Date, _signal?: AbortSignal): Promise<CalendarHit[]> {
  let spain = false;
  for (let d = 0; d <= route.line.length && !spain; d += 25000) spain = countriesNear(route.line.at(d).p, 300, 1)[0] === 'ES';
  if (!spain) return [];
  const y = when.getFullYear(), c = await load(y).catch(() => null);
  if (!c) return [{ row: { r: '*', h: [], w: 'mma7.5', d: [], m: '' }, d: null, active: false, at: when.getTime(), text: `Todavía no hay calendario oficial de restricciones para ${y}: consulta la web de la DGT antes de salir.` }];
  const rows = c.tramos.filter((r) => affects(r, t)), limits: Limit[] = [];
  rows.forEach((r, i) => r.g?.forEach((g) => limits.push({ line: decodePolyline(g, 5), rule: {}, name: r.r, id: String(i) })));
  const out: CalendarHit[] = [], seen = new Set<string>(), start = when.getTime();
  const passes = (d: number) => start + secondsAt(route, d) * 1000;
  // Solo cuenta el sentido de la restricción: su trazado y la ruta tienen que ir igual
  for (const h of onLine(limits, route.line).filter((x) => x.dir > 0)) {
    const r = rows[+h.limit.id], at = passes(h.d), k = `${h.limit.id}|${iso(at)}`;
    if (seen.has(k) || !thatDay(r, at)) continue;
    seen.add(k);
    out.push({ row: r, d: h.d, active: activeAt(r, c, at), at, text: `${r.r}, de ${r.a![1]} (km ${km(r.a![0])}) a ${r.b![1]} (km ${km(r.b![0])}): ${hoursText(r.h)}` });
  }
  const end = passes(route.line.length);
  for (const r of rows) {
    if (r.r === '*' && (thatDay(r, start) || thatDay(r, end))) out.push({ row: r, d: null, active: activeAt(r, c, start) || activeAt(r, c, end), at: start, text: `Todas las carreteras${r.n ? ` ${r.n}` : ''}: ${hoursText(r.h)}` });
    // Sin situar en el mapa: solo se enseña si la ruta va por esa carretera ese día
    else if (r.r !== '*' && !r.g && (thatDay(r, start) || thatDay(r, end)) && route.roads.some((x) => x.refs.some((q) => q.replace(/[\s-]/g, '').toUpperCase() === r.r.replace(/[\s-]/g, '').toUpperCase()))) out.push({ row: r, d: null, active: false, at: start, text: `${r.r}, de ${r.a![1]} a ${r.b![1]}: ${hoursText(r.h)}. Comprueba si tu recorrido pasa por ese tramo` });
  }
  return out.sort((a, b) => Number(b.active) - Number(a.active) || (a.d ?? 1e12) - (b.d ?? 1e12)).slice(0, 25);
}
const km = (x: number | null) => (x === null ? '?' : String(x).replace('.', ','));
/** Segundos de la salida a un punto de la ruta. */
function secondsAt(r: Route, d: number): number {
  const c = r.line.cum;
  let a = 0, b = c.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (c[m] <= d) a = m; else b = m; }
  return r.times[a] + (c[b] > c[a] ? ((d - c[a]) / (c[b] - c[a])) * (r.times[b] - r.times[a]) : 0);
}
export const calendarPoint = (h: CalendarHit, r: Route): LngLat | null => (h.d === null ? null : r.line.at(h.d).p);
