/**
 * Regiones por su nombre, para buscar «gasolineras en Asturias», «playas en Mallorca», «restaurantes en Toscana» o «Springfield,
 * Illinois». Las comunidades, provincias e islas de España van aquí; las del resto del mundo, en public/regiones.json.
 */
import { compare } from '../i18n/index.ts';
import { provinceAt } from '../api/spain.ts';
import type { BBox, LngLat } from '../util/geo.ts';
import { fold } from './text.ts';

export interface Region { name: string; /** su nombre en español, si la interfaz va en otro idioma */ was?: string; cc: string; /** nombres de las provincias en los paquetes de lugares */ parts?: string[]; /** una isla o una región de otro país: su recuadro */ box?: BBox }

/** Comunidades de varias provincias. Las de una sola van con las provincias. */
const COMMUNITIES: [string, string][] = [
  ['Andalucía', 'Almería|Cádiz|Córdoba|Granada|Huelva|Jaén|Málaga|Sevilla'], ['Aragón', 'Huesca|Teruel|Zaragoza'], ['Canarias', 'Las Palmas|Santa Cruz de Tenerife'], ['Castilla-La Mancha', 'Albacete|Ciudad Real|Cuenca|Guadalajara|Toledo'],
  ['Castilla y León', 'Ávila|Burgos|León|Palencia|Salamanca|Segovia|Soria|Valladolid|Zamora'], ['Cataluña', 'Barcelona|Gerona|Lérida|Tarragona'], ['Extremadura', 'Badajoz|Cáceres'], ['Galicia', 'La Coruña|Lugo|Ourense|Pontevedra'],
  ['País Vasco', 'Álava|Guipúzcoa|Vizcaya'], ['Comunidad Valenciana', 'Alicante|Castellón|Valencia'],
];
/** Provincias con su nombre en los paquetes y los otros con los que se piden. Las que se llaman como su capital («León») ganan solo si se dice «provincia de». */
const PROVINCES: [string, string?][] = [
  ['Almería'], ['Cádiz'], ['Córdoba'], ['Granada'], ['Huelva'], ['Jaén'], ['Málaga'], ['Sevilla'], ['Huesca'], ['Teruel'], ['Zaragoza'], ['Asturias', 'principado de asturias|asturies'], ['Islas Baleares', 'baleares|illes balears|islas baleares'],
  ['Las Palmas'], ['Santa Cruz de Tenerife'], ['Cantabria'], ['Ávila'], ['Burgos'], ['León'], ['Palencia'], ['Salamanca'], ['Segovia'], ['Soria'], ['Valladolid'], ['Zamora'], ['Albacete'], ['Ciudad Real'], ['Cuenca'], ['Guadalajara'], ['Toledo'],
  ['Barcelona'], ['Gerona', 'girona'], ['Lérida', 'lleida'], ['Tarragona'], ['Badajoz'], ['Cáceres'], ['La Coruña', 'a coruna|coruna'], ['Lugo'], ['Ourense', 'orense'], ['Pontevedra'], ['Comunidad de Madrid', 'madrid'], ['Región de Murcia', 'murcia'],
  ['Navarra', 'nafarroa|comunidad foral de navarra'], ['Álava', 'araba|alava'], ['Guipúzcoa', 'gipuzkoa'], ['Vizcaya', 'bizkaia'], ['La Rioja', 'rioja'], ['Alicante', 'alacant'], ['Castellón', 'castello|castellon de la plana'], ['Valencia'], ['Ceuta'], ['Melilla'],
];
const ALIASES: Record<string, string> = { euskadi: 'pais vasco', catalunya: 'cataluna', galiza: 'galicia', 'castilla leon': 'castilla y leon', 'castilla la mancha': 'castilla la mancha', 'islas canarias': 'canarias', 'comunitat valenciana': 'comunidad valenciana', 'pais valenciano': 'comunidad valenciana', andalusia: 'andalucia' };
const ISLANDS: [string, BBox][] = [
  ['Mallorca', [2.3, 39.25, 3.5, 39.98]], ['Menorca', [3.78, 39.79, 4.34, 40.1]], ['Ibiza', [1.15, 38.82, 1.67, 39.13]], ['Formentera', [1.36, 38.63, 1.6, 38.82]], ['Tenerife', [-16.95, 27.98, -16.1, 28.61]], ['Gran Canaria', [-15.85, 27.72, -15.34, 28.2]],
  ['Lanzarote', [-13.9, 28.83, -13.4, 29.27]], ['Fuerteventura', [-14.53, 28.03, -13.8, 28.78]], ['La Palma', [-18.03, 28.44, -17.7, 28.87]], ['La Gomera', [-17.37, 28.0, -17.08, 28.23]], ['El Hierro', [-18.18, 27.62, -17.86, 27.87]],
];
let map: Map<string, Region> | null = null;
const all = () => {
  if (map) return map;
  const m = (map = new Map<string, Region>());
  for (const [name, parts] of COMMUNITIES) m.set(fold(name), { name, cc: 'ES', parts: parts.split('|') });
  for (const [name, more] of PROVINCES) for (const k of [fold(name), ...(more?.split('|') ?? [])]) if (!m.has(k)) m.set(k, { name, cc: 'ES', parts: [name] });
  for (const [name, box] of ISLANDS) if (!m.has(fold(name))) m.set(fold(name), { name, cc: 'ES', box });
  for (const [a, b] of Object.entries(ALIASES)) { const r = m.get(fold(b)); if (r) m.set(a, r); }
  return m;
};
/** Les pone el nombre que tienen en el idioma de la interfaz (gazetteer.ts); el español y los demás siguen valiendo para pedirlas. */
export function callRegions(label: (name: string, keys: string[]) => string | null | undefined): void {
  const m = all(), keys = new Map<Region, string[]>();
  for (const [k, r] of m) keys.get(r)?.push(k) ?? keys.set(r, [k]);
  for (const [r, l] of keys) { const n = label(r.name, l); if (!n || n === r.name) continue; r.was ??= r.name; r.name = n; if (!m.has(fold(n))) m.set(fold(n), r); }
}
/** La comunidad, la provincia o la isla con ese nombre. */
export const regionNamed = (name: string): Region | null => all().get(fold(name).replace(/^(la |el |las |los )?(provincia|comunidad autonoma|comunidad|isla|principado) (de |del )?(la |el )?/, '')) ?? all().get(fold(name)) ?? null;

/** Cómo se llama a las regiones en cada país: «Distrito de Braga» se busca como «Braga», y «Kyoto Prefecture», como «Kyoto». */
const RANK = /^(la |el )?(provincia|distrito|prefectura|region|comunidad|condado|departamento|estado|canton|isla|principado|gobernacion|voivodato|oblast|raion|landkreis|kreis|state|province|region|district|county|prefecture)( autonoma| autonomo| metropolitana)? (de |del |della |dell |of |do |da )?(la |el |las |los )?| (prefecture|province|region|district|state|county|governorate|oblast|voivodeship|department)$/g;
export const plainRegion = (s: string) => { const f = fold(s), p = f.replace(RANK, '').trim(); return p || f; };

export interface RawRegions { c: string; n: string[]; b: number[] }
/** Regiones de todo el mundo: comunidades, provincias, estados… del primer nivel de cada país (tools/mundo/regiones_mundo.py). */
export class WorldRegions {
  private r: RawRegions;
  private cc: string[];
  private by: Map<string, number[]> | null = null;
  constructor(r: RawRegions) { this.r = r; this.cc = r.c.split(' '); }
  private get index() {
    if (this.by) return this.by;
    const m = (this.by = new Map<string, number[]>());
    this.r.n.forEach((x, i) => { for (const k of new Set(x.split('|').flatMap((n) => [fold(n), plainRegion(n)]))) { const l = m.get(k); if (l) l.push(i); else m.set(k, [i]); } });
    return m;
  }
  /** La que va en esa posición del fichero. */
  at(i: number): Region { const n = this.r.n[i].split('|'); return { name: n[0], cc: this.cc[i], parts: n, box: this.r.b.slice(i * 4, i * 4 + 4).map((v) => v / 100) as BBox }; }
  /** Las que empiezan como lo escrito, o lo llevan: para elegirlas de una lista. */
  suggest(text: string, home: string | null, max = 5): Region[] {
    const f = fold(text), hit = new Map<number, number>();
    if (f.length < 3) return [];
    for (const [k, l] of this.index) { const w = k === f ? 0 : k.startsWith(f) ? 1 : k.includes(' ' + f) ? 2 : 9; if (w < 9) for (const i of l) hit.set(i, Math.min(w, hit.get(i) ?? 9)); }
    return [...hit].map(([i, w]) => ({ r: this.at(i), w })).sort((a, b) => a.w - b.w || +(b.r.cc === home) - +(a.r.cc === home) || compare(a.r.name, b.r.name)).slice(0, max).map((x) => x.r);
  }
  /** Las que se llaman así, primero las de un país y después las más grandes («Amazonas», la de Brasil). */
  named(name: string, home?: string | null, cc?: string | null): Region[] {
    const area = (r: Region) => (r.box![2] - r.box![0]) * (r.box![3] - r.box![1]);
    return (this.index.get(fold(name)) ?? this.index.get(plainRegion(name)) ?? []).map((i) => this.at(i)).filter((r) => !cc || r.cc === cc).sort((a, b) => +(b.cc === home) - +(a.cc === home) || area(b) - area(a));
  }
}
/** ¿Cae ahí un punto? Las provincias de España, por su contorno; lo demás, por su recuadro. */
export function inRegion(r: Region, p: LngLat): boolean {
  if (r.box) return p[0] >= r.box[0] && p[0] <= r.box[2] && p[1] >= r.box[1] && p[1] <= r.box[3];
  // El contorno va simplificado: el centro de una ciudad con playa puede caer en el agua
  let pr = provinceAt(p);
  for (const [dx, dy] of [[0, -0.02], [0, 0.02], [-0.025, 0], [0.025, 0]]) pr ??= provinceAt([p[0] + dx, p[1] + dy]);
  const own = pr && regionNamed(pr.name)?.parts?.[0];
  return !!own && (r.parts ?? [r.name]).includes(own);
}
