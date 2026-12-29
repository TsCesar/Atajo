import { money, msg } from '../i18n/index.ts';
import type { FuelStation, FuelType } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { cached } from '../offline/db.ts';
import { request } from './http.ts';

/** Precios oficiales del Ministerio (Geoportal de Gasolineras), por provincia. */
const HOSTS = ['https://sedeaplicaciones.minetur.gob.es', 'https://energia.serviciosmin.gob.es'];
const PATH = '/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/FiltroProvincia/';

export const FUELS: { id: FuelType; label: string; short: string }[] = [
  { id: 'g95', label: msg('ficha.gasolina_95'), short: '95' },
  { id: 'g98', label: msg('ficha.gasolina_98'), short: '98' },
  { id: 'diesel', label: msg('ficha.diesel'), short: msg('ficha.diesel') },
  { id: 'dieselplus', label: msg('ficha.diesel_premium'), short: msg('ficha.diesel_2') },
  { id: 'glp', label: msg('ficha.glp'), short: msg('ficha.glp') },
];

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const num = (s: unknown) => parseFloat(String(s ?? '').replace(',', '.'));

const KEYS: [RegExp, FuelType][] = [
  [/^precio gasolina 95 e5$/, 'g95'], [/^precio gasolina 98 e5$/, 'g98'], [/^precio gasoleo a$/, 'diesel'],
  [/^precio gasoleo premium$/, 'dieselplus'], [/^precio gases licuados del petroleo$/, 'glp'],
];

export function parseStations(j: any): FuelStation[] {
  const out: FuelStation[] = [];
  // Las condiciones de reutilización piden indicar la fecha de actualización de los datos
  const updated = typeof j?.Fecha === 'string' ? j.Fecha.trim().replace(/:\d\d$/, '').slice(0, 16) : undefined;
  for (const raw of j?.ListaEESSPrecio ?? []) {
    const e: Record<string, string> = {};
    for (const k in raw) e[plain(k)] = raw[k];
    const at: LngLat = [num(e['longitud (wgs84)']), num(e['latitud'])];
    // Las cooperativas de venta restringida no sirven a cualquiera
    if (!at[0] || !at[1] || e['tipo venta'] === 'R') continue;
    const prices: FuelStation['prices'] = {};
    for (const k in e) {
      const t = KEYS.find(([re]) => re.test(k));
      const v = t ? num(e[k]) : NaN;
      if (t && v > 0.2 && v < 5) prices[t[1]] = v;
    }
    if (!Object.keys(prices).length) continue;
    out.push({ id: `mitma:${e['ideess']}`, name: title(e['rotulo'] || msg('ficha.gasolinera')), at, address: title(e['direccion'] ?? ''), town: e['municipio'] ?? e['localidad'] ?? '', hours: e['horario'] ?? '', updated, prices });
  }
  return out;
}

const SMALL = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'con', 'a']);
/** "AVENIDA DE LA PAZ, 3" -> "Avenida de la Paz, 3" */
export const title = (s: string) =>
  s.toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
    .map((w, i) => (/\d/.test(w) && /^[a-z]{1,3}-?\d/.test(w) ? w.toUpperCase() : i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');

async function ask(id: string): Promise<FuelStation[]> {
  let last: unknown;
  for (const h of HOSTS) {
    try {
      const r = await request(h + PATH + id, { headers: { Accept: 'application/json' }, timeout: 20000 });
      const l = parseStations(await r.json());
      if (l.length) return l;
    } catch (e) {
      last = e;
    }
  }
  throw last ?? new Error(msg('ficha.sin_datos'));
}

export const stationsIn = (province: string) => cached(`fuel:${province}`, 3 * 3600e3, () => ask(province)).then((r) => r.v);

export async function stations(provinces: string[]): Promise<FuelStation[]> {
  const l = await Promise.allSettled(provinces.slice(0, 8).map(stationsIn));
  return l.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
}

export const fmtPrice = (p: number) => money(p, 'EUR', { min: 3, max: 3 });
