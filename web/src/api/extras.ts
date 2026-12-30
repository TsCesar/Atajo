import { msg } from '../i18n/index.ts';
import type { LngLat } from '../util/geo.ts';
import { articleOf, inOwn } from './article.ts';
import { getJson } from './http.ts';

// --- tiempo (Open-Meteo) --------------------------------------------------------------------------

export interface Weather {
  temp: number;
  text: string;
  icon: string;
  /** conviene avisar antes de salir */
  bad: boolean;
}

const WMO: [number[], string, string, boolean][] = [
  [[0], msg('ficha.despejado'), 'sun', false], [[1, 2], msg('ficha.nubes_y_claros'), 'cloud-sun', false], [[3], msg('ficha.nublado'), 'cloud', false], [[45, 48], msg('ficha.niebla'), 'cloud-fog', true],
  [[51, 53, 55, 61, 80], msg('ficha.lluvia_debil'), 'cloud-rain', false], [[63, 65, 81, 82], msg('ficha.lluvia'), 'cloud-rain', true], [[56, 57, 66, 67], msg('ficha.lluvia_helada'), 'cloud-snow', true],
  [[71, 73, 75, 77, 85, 86], msg('ficha.nieve'), 'cloud-snow', true], [[95, 96, 99], msg('ficha.tormenta'), 'cloud-lightning', true],
];
export function weatherOf(code: number, temp: number, day: number): Weather {
  const w = WMO.find(([c]) => c.includes(code)) ?? WMO[2];
  const icon = !day && w[2] === 'sun' ? 'moon' : !day && w[2] === 'cloud-sun' ? 'cloud-moon' : w[2];
  return { temp: Math.round(temp), text: w[1], icon, bad: w[3] };
}

const wx = new Map<string, { t: number; j: any }>();
async function forecast(at: LngLat): Promise<any> {
  const k = at.map((x) => x.toFixed(1)).join(), old = wx.get(k);
  if (old && Date.now() - old.t < 20 * 60e3) return old.j;
  const j = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${at[1].toFixed(2)}&longitude=${at[0].toFixed(2)}&current=temperature_2m,weather_code,is_day&hourly=temperature_2m,weather_code,is_day&forecast_hours=24&timeformat=unixtime`);
  wx.set(k, { t: Date.now(), j });
  return j;
}

/** Tiempo en un sitio a una hora dada (por defecto, ahora). */
export async function weather(at: LngLat, when = Date.now()): Promise<Weather> {
  const j = await forecast(at);
  if (when - Date.now() < 40 * 60e3) return weatherOf(j.current.weather_code, j.current.temperature_2m, j.current.is_day);
  const h = j.hourly, i = Math.max(0, h.time.findIndex((t: number) => t * 1000 > when) - 1);
  return weatherOf(h.weather_code[i], h.temperature_2m[i], h.is_day[i]);
}

// --- Wikipedia --------------------------------------------------------------------------------------

export interface Wiki {
  text: string;
  image?: string;
  url: string;
}

export async function wiki(tags: Record<string, string>): Promise<Wiki | null> {
  const a = articleOf(tags.wikipedia), m = a && (await inOwn(a));
  if (!m) return null;
  const j = await getJson(`https://${m.lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(m.title.replace(/ /g, '_'))}`);
  return j?.extract ? { text: j.extract, image: j.thumbnail?.source, url: j.content_urls?.mobile?.page } : null;
}

// --- altura del sol: tema claro u oscuro según sea de día donde estás --------------------------------

export function sunAltitude(at: LngLat, t = Date.now()): number {
  const R = Math.PI / 180, d = t / 864e5 - 10957.5; // días desde J2000
  const M = (357.5291 + 0.98560028 * d) * R, C = (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M)) * R;
  const L = M + C + 102.9372 * R + Math.PI, dec = Math.asin(Math.sin(L) * Math.sin(23.4397 * R));
  const ra = Math.atan2(Math.sin(L) * Math.cos(23.4397 * R), Math.cos(L));
  const H = (280.16 + 360.9856235 * d + at[0]) * R - ra, f = at[1] * R;
  return Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H)) / R;
}
