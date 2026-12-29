/**
 * Zonas de bajas emisiones: cuáles cruza una ruta, si el vehículo puede entrar y cómo se dice.
 *
 * Los límites y las normas llegan en un fichero de datos (tools/camion/zonas.ts). Solo se afirma que un vehículo puede o no puede
 * entrar cuando la norma de la zona y los datos del vehículo lo dejan claro; si falta algo, se dice qué falta. Las equivalencias
 * entre la norma Euro y cada distintivo son las oficiales (docs/camiones-normativa.md): DGT, Crit'Air y pegatina alemana.
 *
 * Se avisa, no se desvía: muchas zonas tienen excepciones (residentes, reparto, permisos) que el teléfono no puede conocer.
 */
import { msg } from '../i18n/index.ts';
import { getJson } from '../api/http.ts';
import { fromOrigin } from '../api/origin.ts';
import { cached } from '../offline/db.ts';
import { WORLD_BASE } from '../offline/world.ts';
import type { Route } from '../types.ts';
import { bboxOf, decodePolyline, simplify, type BBox, type LngLat } from '../util/geo.ts';
import { openState, prettyHours } from '../util/hours.ts';

export interface LezRule {
  who: 'all' | 'car' | 'van' | 'truck' | 'bus' | 'moto';
  /** distintivos de la DGT que pueden entrar */
  dgt?: string[];
  /** Crit'Air a partir del cual no se puede entrar (EL, V1…V5, NC) */
  crit?: string;
  /** pegatina alemana necesaria (4 = verde) */
  de?: number;
  /** norma Euro mínima, para un combustible o para todos */
  euro?: number;
  fuel?: 'diesel' | 'petrol';
  /** horario en que rige, como en OpenStreetMap; sin él, siempre */
  when?: string;
}
export interface LezZone { id: string; n: string; cc: string; src: 'fr' | 'osm' | 'dgt'; /** anillos, como polilíneas */ p: string[]; r?: LezRule[]; web?: string; /** aún no rige / deja de regir */ from?: string; to?: string }
export interface LezFile { v: 1; fecha: string; fuentes: Record<string, { fecha: string; n: number }>; zonas: LezZone[] }

export type Power = 'gasolina' | 'diesel' | 'gas' | 'hibrido' | 'enchufable' | 'electrico';
export interface Emitter { who: 'car' | 'van' | 'truck' | 'moto'; power: Power; /** norma Euro; null = no se sabe */ euro: number | null }

/** Distintivo de la DGT (RD 2822/1998, anexo II.E): '' si no le toca ninguno; null si no se sabe. */
export function dgtLabel(e: Emitter): '0' | 'ECO' | 'C' | 'B' | '' | null {
  if (e.power === 'electrico') return '0';
  if (e.euro === null) return null;
  // Motos: las normas Euro de la categoría L van por su cuenta
  if (e.who === 'moto') return e.euro >= 3 ? 'C' : e.euro === 2 ? 'B' : '';
  const heavy = e.who === 'truck', diesel = e.power === 'diesel', c = heavy ? e.euro >= 6 : diesel ? e.euro >= 6 : e.euro >= 4;
  // Un híbrido enchufable es 0 con 40 km o más de autonomía y ECO con menos: donde entra uno entra el otro
  if (e.power === 'enchufable' || e.power === 'hibrido' || e.power === 'gas') return c ? 'ECO' : e.euro >= 3 ? 'B' : '';
  return c ? 'C' : (heavy || diesel ? e.euro >= 4 : e.euro >= 3) ? 'B' : '';
}
const CRIT = ['EL', 'V1', 'V2', 'V3', 'V4', 'V5', 'NC'];
/** Clase Crit'Air (arrêté du 21 juin 2016); null si no se sabe. */
export function critair(e: Emitter): string | null {
  if (e.power === 'electrico') return 'EL';
  if (e.power === 'gas' || e.power === 'enchufable') return 'V1';
  if (e.euro === null) return null;
  const n = e.euro, heavy = e.who === 'truck';
  if (e.who === 'moto') return n >= 4 ? 'V1' : n === 3 ? 'V2' : n === 2 ? 'V3' : 'V4';
  if (e.power === 'diesel') return heavy ? (n >= 6 ? 'V2' : n === 5 ? 'V3' : n === 4 ? 'V4' : n === 3 ? 'V5' : 'NC') : n >= 5 ? 'V2' : n === 4 ? 'V3' : n === 3 ? 'V4' : n === 2 ? 'V5' : 'NC';
  return heavy ? (n >= 6 ? 'V1' : n === 5 ? 'V2' : n >= 3 ? 'V3' : 'NC') : n >= 5 ? 'V1' : n === 4 ? 'V2' : n >= 2 ? 'V3' : 'NC';
}
/** Pegatina alemana (35. BImSchV): 4 = verde. Un diésel Euro 3 con filtro también la tiene, pero eso no se sabe. */
export function plakette(e: Emitter): number | null {
  if (e.power === 'electrico') return 4;
  if (e.euro === null) return null;
  return e.power === 'diesel' ? (e.euro >= 4 ? 4 : e.euro === 3 ? 3 : e.euro === 2 ? 2 : 1) : e.euro >= 1 ? 4 : 1;
}

export interface Verdict {
  /** no = no puede entrar; si = puede; duda = falta un dato del vehículo; norma = no se conoce la norma de la zona */
  can: 'no' | 'si' | 'duda' | 'norma';
  /** por qué, en una frase corta */
  why: string;
}
const LABEL: Record<string, string> = { 0: 'etiqueta 0', ECO: msg('zonas.etiqueta_eco'), C: 'etiqueta C', B: 'etiqueta B', '': msg('zonas.sin_etiqueta_ambiental') };
const critName = (c: string) => (c === 'EL' ? msg('zonas.crit_air_e') : c === 'NC' ? msg('zonas.sin_crit_air') : msg('zonas.crit_air', { c: c.slice(1) }));
/** La norma de la zona y el vehículo; si solo se cruza por vías rápidas, no se afirma que esté prohibido. */
export function judge(h: LezHit, e: Emitter, at: Date): Verdict {
  const v = verdict(h.z, e, at);
  return v.can === 'no' && h.slow < 60 ? { can: 'norma', why: msg('zonas.la_cruzas_por_vias_rapidas_que_suelen') } : v;
}
const span = (h: string) => prettyHours(h).join('; ').replace(/cerrado/g, 'no');
export function verdict(z: LezZone, e: Emitter, at: Date): Verdict {
  const all = z.r ?? [];
  if (!all.length) return { can: 'norma', why: '' };
  const mine = all.filter((r) => r.who === 'all' || r.who === e.who);
  if (!mine.length) return { can: 'si', why: all.every((r) => r.who === 'truck' || r.who === 'van') ? msg('zonas.solo_limita_a_los_vehiculos_de') : msg('zonas.su_norma_no_limita_a_este_tipo_de') };
  let doubt = false, off = '', ok = '';
  for (const r of mine) {
    let bad: boolean | null = null, why = '';
    if (r.dgt) { const l = dgtLabel(e); bad = l === null ? null : !r.dgt.includes(l); why = l === null ? '' : LABEL[l]; }
    else if (r.crit) { const c = critair(e); bad = c === null ? null : CRIT.indexOf(c) >= CRIT.indexOf(r.crit); why = c === null ? '' : critName(c); if (bad === false) why = msg('zonas.le_corresponde_la_vineta_que_hay_que', { motivo: why }); }
    // Las motos no necesitan pegatina en Alemania (35. BImSchV, anexo 3)
    else if (r.de && e.who === 'moto') bad = false;
    else if (r.de) { const p = plakette(e); bad = p === null ? null : p < r.de; why = p === null ? '' : p >= 4 ? msg('zonas.con_la_pegatina_verde_alemana_puesta') : msg('zonas.sin_pegatina_verde'); }
    else if (r.euro !== undefined) {
      const fuel = e.power === 'diesel' ? 'diesel' : 'petrol';
      if (e.power === 'electrico' || (r.fuel && r.fuel !== fuel)) bad = false;
      else { bad = e.euro === null ? null : e.euro < r.euro; why = e.euro === null ? '' : msg('zonas.euro', { n: e.euro }); }
    } else continue;
    if (bad === null) { doubt = true; continue; }
    ok ||= why;
    if (!bad) continue;
    const o = r.when ? openState(r.when, at, { cc: z.cc }) : { open: true };
    if (o && !o.open) { off = r.when!; continue; }
    return { can: o ? 'no' : 'duda', why: r.when ? msg('zonas.rige', { motivo: why, horario: span(r.when) }) : why };
  }
  if (doubt) return { can: 'duda', why: '' };
  return { can: 'si', why: off ? msg('zonas.a_esa_hora_no_rige', { horario: span(off) }) : ok };
}

/** Zonas que cruza una ruta, con el punto de entrada. */
export interface LezHit { z: LezZone; /** metros desde la salida */ d: number; /** metros dentro, sin contar autopistas */ m: number; /** de ellos, por calles: rondas y vías rápidas suelen quedar fuera de la norma */ slow: number }
/** Metros que hay que estar metido para contar: los límites van por el eje de calles y rondas que suelen quedar fuera. */
const DEEP = 30;
/** km/h a partir de los que una vía dentro de una ciudad es una ronda o una autovía urbana. */
const FAST = 70;
const box = new WeakMap<LezZone, { rings: LngLat[][]; boxes: BBox[] }>();
const shape = (z: LezZone) => { let s = box.get(z); if (!s) { const rings = z.p.map((x) => decodePolyline(x, 5)); box.set(z, (s = { rings, boxes: rings.map((r) => bboxOf(r)) })); } return s; };
/** ¿Está el punto dentro del anillo y a más de DEEP metros del borde? */
function deep(p: LngLat, r: LngLat[]): boolean {
  let inside = false, near = false;
  const kx = Math.cos((p[1] * Math.PI) / 180) * 111320, ky = 111320;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
    const ax = (xi - p[0]) * kx, ay = (yi - p[1]) * ky, vx = (xj - xi) * kx, vy = (yj - yi) * ky, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / l)) : 0;
    if (Math.hypot(ax + t * vx, ay + t * vy) < DEEP) near = true;
  }
  return inside && !near;
}
export function crossed(route: Pick<Route, 'line' | 'roads' | 'limits'>, zones: LezZone[], when: Date): LezHit[] {
  const { line, roads } = route, rb = bboxOf(line.coords), day = when.toLocaleDateString('sv-SE'), out: LezHit[] = [];
  const fast = (d: number) => { let on = false; for (const x of roads) { if (x.d > d) break; on = x.motorway; } return on; };
  for (const z of zones) {
    if ((z.from && z.from > day) || (z.to && z.to < day)) continue;
    const { rings, boxes } = shape(z);
    let d0 = -1, s0 = -1, m = 0, slow = 0;
    rings.forEach((r, k) => {
      const b = boxes[k];
      if (b[0] > rb[2] || b[2] < rb[0] || b[1] > rb[3] || b[3] < rb[1]) return;
      for (let i = 1; i < line.coords.length; i++) {
        const a = line.coords[i - 1], c = line.coords[i], len = line.cum[i] - line.cum[i - 1];
        if (Math.max(a[0], c[0]) < b[0] || Math.min(a[0], c[0]) > b[2] || Math.max(a[1], c[1]) < b[1] || Math.min(a[1], c[1]) > b[3]) continue;
        const n = Math.max(1, Math.ceil(len / 40));
        for (let q = 0; q < n; q++) {
          const t = (q + 0.5) / n, d = line.cum[i - 1] + t * len;
          // Las autopistas que cruzan la ciudad no suelen ser vías urbanas: la zona no las incluye
          if (!deep([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t], r) || fast(d)) continue;
          const at = Math.max(0, d - len / n / 2);
          if (d0 < 0 || d < d0) d0 = at;
          m += len / n;
          if ((route.limits[i - 1] ?? 0) < FAST) { slow += len / n; if (s0 < 0 || d < s0) s0 = at; }
        }
      }
    });
    if (m >= 60) out.push({ z, d: slow >= 60 ? s0 : d0, m, slow });
  }
  // Una zona dentro de otra del mismo sitio (el centro de Madrid, los dos anillos de Atenas): van las dos, por orden de entrada
  return out.sort((a, b) => a.d - b.d);
}

/**
 * Anillos para pedir una ruta que no entre: metidos 30 m hacia dentro, porque el límite va por el eje de las calles y rondas por
 * las que sí se puede pasar, y con menos detalle.
 */
export function ringsOf(z: LezZone): LngLat[][] {
  return shape(z).rings.map((r) => {
    const kx = Math.cos((r[0][1] * Math.PI) / 180) * 111320, ky = 111320, n = r.length - 1;
    let a = 0;
    for (let i = 0; i < n; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1];
    const side = a > 0 ? 1 : -1, unit = (p: LngLat, q: LngLat): [number, number] => { const x = (q[0] - p[0]) * kx, y = (q[1] - p[1]) * ky, l = Math.hypot(x, y) || 1; return [(-y / l) * side, (x / l) * side]; };
    const out = r.slice(0, n).map((p, i): LngLat => { const u = unit(r[(i - 1 + n) % n], p), v = unit(p, r[i + 1]), x = u[0] + v[0], y = u[1] + v[1], l = Math.max(0.5, Math.hypot(x, y) / 2); return [p[0] + ((x / 2 / l) * DEEP) / kx, p[1] + ((y / 2 / l) * DEEP) / ky]; });
    const s = simplify([...out, out[0]], 20);
    return s.length > 3 ? s : [...out, out[0]];
  });
}

export const zoneName = (z: LezZone): string => {
  const n = z.n.replace(/\s+/g, ' ').trim();
  if (!n) return msg('zonas.una_zona_de_bajas_emisiones');
  return /emision|emission|emissie|umweltzone|milj|milieu|zfe|zone |ztl|zona|low|clean air|strefa|ultra/i.test(n) ? n : msg('zonas.la_zona_de_bajas_emisiones', { n });
};

const TTL = 7 * 864e5;
let mem: Promise<LezFile | null> | null = null;
/** El fichero de zonas; sin conexión vale el último que se leyó. */
export const loadZones = (): Promise<LezFile | null> =>
  (mem ??= cached<LezFile>('zonas:emisiones', TTL, () => fromOrigin(`${WORLD_BASE}zonas-emisiones.json`, (u) => getJson(u, { timeout: 20000 }))).then((r) => (Array.isArray(r.v?.zonas) ? r.v : null)).catch(() => { mem = null; return null; }));
export const setZones = (f: LezFile | null) => { mem = Promise.resolve(f); };
