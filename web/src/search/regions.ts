/** Comunidades, provincias e islas de España por su nombre, para buscar «gasolineras en Asturias» o «playas en Mallorca». */
import type { BBox } from '../util/geo.ts';
import { fold } from './text.ts';

export interface Region { name: string; cc: string; /** nombres de las provincias en los paquetes de lugares */ parts?: string[]; /** una isla: su recuadro */ box?: BBox }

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
/** La comunidad, la provincia o la isla con ese nombre. */
export const regionNamed = (name: string): Region | null => all().get(fold(name).replace(/^(la |el |las |los )?(provincia|comunidad autonoma|comunidad|isla|principado) (de |del )?(la |el )?/, '')) ?? all().get(fold(name)) ?? null;
