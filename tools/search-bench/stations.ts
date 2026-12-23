/**
 * Lector de la respuesta del Ministerio (copia de web/src/api/fuel.ts, que depende del teléfono para
 * la red). Si cambia allí, cambiarlo aquí.
 */
import type { FuelStation, FuelType } from '../../web/src/types.ts';
import type { LngLat } from '../../web/src/util/geo.ts';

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
    out.push({ id: `mitma:${e['ideess']}`, name: title(e['rotulo'] || 'Gasolinera'), at, address: title(e['direccion'] ?? ''), town: e['municipio'] ?? e['localidad'] ?? '', hours: e['horario'] ?? '', updated, prices });
  }
  return out;
}

const SMALL = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'con', 'a']);
/** "AVENIDA DE LA PAZ, 3" -> "Avenida de la Paz, 3" */
export const title = (s: string) =>
  s.toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
    .map((w, i) => (/\d/.test(w) && /^[a-z]{1,3}-?\d/.test(w) ? w.toUpperCase() : i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
