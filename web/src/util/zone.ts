/**
 * Qué hora es en un sitio, sin red. Un horario dice la hora de allí: leído con la del teléfono, desde León una farmacia de Lisboa salía cerrada una hora
 * antes de cerrar y un restaurante de Nueva York, abierto a las tantas de la madrugada.
 *
 * El huso lo da el país. Donde hay varios (España, Portugal, Estados Unidos…) lo dice una tabla del mundo (tz-lookup, CC0) que falla en unos kilómetros
 * junto a los límites: por eso manda el país, y de la tabla solo vale lo que sea suyo.
 */
import { msg, when } from '../i18n/index.ts';
import tz from '@photostructure/tz-lookup';
import { whereOf } from '../api/world.ts';
import type { LngLat } from './geo.ts';
import { openState, type OpenState, type Where } from './hours.ts';
import { ZONES } from './zonas.gen.ts';

let table: Map<string, string[]> | null = null;
const zonesOf = (cc: string) => (table ??= new Map(ZONES.split(';').map((l) => { const [k, ...z] = l.split(' '); return [k, z]; }))).get(cc);
const look = (x: number, y: number) => { try { return tz(Math.max(-89.9, Math.min(89.9, y)), ((((x + 180) % 360) + 360) % 360) - 180); } catch { return ''; } };
/** Nombre del huso («Europe/Lisbon»). En el mar, el del país más cercano; en alta mar, el que toque por longitud. */
export function zoneOf(at: LngLat): string {
  const own = zonesOf(whereOf(at).cc ?? '');
  if (own?.length === 1) return own[0];
  const z = look(at[0], at[1]);
  if (!own || own.includes(z)) return z;
  // Junto al límite la tabla da el del país de al lado: el más cercano de los propios
  for (const d of [0.15, 0.4, 1, 2.5]) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const q = look(at[0] + i * d, at[1] + j * d); if (own.includes(q)) return q; }
  return own[0];
}

/** Nombres que han cambiado hace poco: un teléfono sin poner al día solo conoce el de antes. */
const OLD: Record<string, string> = { 'Europe/Kyiv': 'Europe/Kiev', 'America/Nuuk': 'America/Godthab', 'America/Coyhaique': 'America/Punta_Arenas', 'America/Ciudad_Juarez': 'America/Ojinaga', 'Pacific/Kanton': 'Pacific/Enderbury', 'Asia/Qostanay': 'Asia/Almaty', 'Africa/Juba': 'Africa/Khartoum' };
const clocks = new Map<string, Intl.DateTimeFormat | null>();
function clock(z: string): Intl.DateTimeFormat | null {
  let c = clocks.get(z);
  if (c === undefined) {
    const make = (n?: string) => { try { return n ? new Intl.DateTimeFormat('en-US', { timeZone: n, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }) : null; } catch { return null; } };
    clocks.set(z, (c = make(z) ?? make(OLD[z])));
  }
  return c;
}
const known = new Map<string, number | null>();
/** Minutos que va por delante de la hora universal ese día y a esa hora, con el horario de verano. null si no se sabe. */
export const offsetAt = (at: LngLat, t = Date.now()): number | null => offsetOf(zoneOf(at), t);
function offsetOf(z: string, t: number): number | null {
  const k = `${z}|${Math.floor(t / 9e5)}`;
  let o = known.get(k);
  if (o === undefined) {
    const c = z ? clock(z) : null, p: Record<string, number> = {};
    for (const x of c?.formatToParts(t) ?? []) p[x.type] = +x.value;
    o = c ? Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t) / 9e5) * 15 : null;
    if (known.size > 500) known.clear();
    known.set(k, o);
  }
  return o;
}
const here = (t: number) => -new Date(t).getTimezoneOffset();
/** ¿Marcan lo mismo el reloj de allí y el del teléfono? */
export const sameClock = (at: LngLat, t = Date.now()) => { const o = offsetAt(at, t); return o === null || o === here(t); };
/** Minutos que se adelanta el reloj al ir de un sitio a otro: de Badajoz a Lisboa, -60. 0 si no se sabe. */
export const clockShift = (from: LngLat, to: LngLat, t = Date.now()) => { const a = offsetAt(from, t), b = offsetAt(to, t); return a === null || b === null ? 0 : b - a; };
/** El reloj de allí: una fecha cuyas horas y días, leídos en el teléfono, son los del sitio. */
export const thereAt = (at: LngLat, t = Date.now()): Date => shifted(offsetAt(at, t), t);
/** Lo mismo para un país entero, el de la mayoría de sus poblaciones: para normas que valen en todo él. */
export const thereIn = (cc: string, t: number): Date => shifted(offsetOf(zonesOf(cc)?.[0] ?? '', t), t);
/** El momento de una fecha escrita en un país sin decir el huso («2026-12-23T10:17»): es la hora de allí. */
export function momentIn(cc: string, s: string): number {
  const t = Date.parse(s);
  return Number.isNaN(t) || /(Z|[+-]\d\d:?\d\d)$/.test(s.trim()) ? t : 2 * t - thereIn(cc, t).getTime();
}
function shifted(o: number | null, t: number): Date {
  if (o === null) return new Date(t);
  const h = here(t), d = new Date(t + (o - h) * 6e4), k = here(d.getTime());
  return k === h ? d : new Date(t + (o - k) * 6e4);
}
/** País, punto y huso de un sitio, para leer su horario a una hora que ya es la de allí (la de un viaje). */
export const whereAt = (at: LngLat, t: number): Where => { const off = offsetAt(at, t); return { ...whereOf(at), ...(off === null ? {} : { off }) }; };
/** «, las 14:40 allí»: la llegada en el reloj del destino, si no es el del teléfono. */
export const alsoThere = (at: LngLat, t: number) => (sameClock(at, t) ? '' : `, ${msg('horas.las_alli', { hora: when(thereAt(at, t), { hour: '2-digit', minute: '2-digit' }) })}`);
/** ¿Está abierto a esa hora (por defecto, ahora) según el reloj de allí? Si no es el del teléfono, lo dice. */
export function openAt(oh: string, at: LngLat, t = Date.now()): OpenState | null {
  const s = openState(oh, thereAt(at, t), whereAt(at, t));
  return s && !sameClock(at, t) && /\d:\d\d/.test(s.text) ? { ...s, text: msg('horas.hora_alli', { texto: s.text }) } : s;
}
