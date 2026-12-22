import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { getJson, HttpError, isAbort } from './http.ts';
import { describe, kindOf } from './kinds.ts';
import { provinceAt } from './spain.ts';
import { title } from './fuel.ts';
import { conn } from '../state/net.ts';

/** Búsqueda en las regiones descargadas (offline/regions.ts) */
interface OfflineSearch { search(q: string, near: LngLat | null): Promise<Place[]>; reverse(at: LngLat): Promise<Place | null> }
let offline: OfflineSearch | null = null;
export const setOfflineSearch = (o: OfflineSearch | null) => {
  offline = o;
};

export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const uniq = (a: (string | undefined)[]) => a.filter((x, i): x is string => !!x && a.indexOf(x) === i);

// --- lectores de cada servicio --------------------------------------------------------------------

export function fromPhoton(j: any): Place[] {
  return (j?.features ?? []).map((f: any) => {
    const p = f.properties ?? {}, street = p.osm_key === 'highway' || p.type === 'street';
    const k = p.housenumber && !p.name ? { kind: 'Dirección', icon: 'marker' } : street ? { kind: 'Calle', icon: 'road' } : kindOf(p.osm_key ?? '', p.osm_value ?? '');
    const line = p.street ? (p.housenumber ? `${p.street}, ${p.housenumber}` : p.street) : undefined;
    const name = p.name ?? line ?? p.city ?? 'Sin nombre';
    const town = p.city ?? p.town ?? p.village ?? p.locality;
    return {
      id: `osm:${(p.osm_type ?? 'N').toLowerCase()}${p.osm_id}`,
      osm: p.osm_id ? `${(p.osm_type ?? 'N').toLowerCase()}${p.osm_id}` : undefined,
      name,
      ...k,
      address: uniq([name === line ? undefined : line, town === name ? undefined : town, p.state !== town ? p.state : undefined, p.countrycode !== 'ES' ? p.country : undefined]).join(', '),
      at: f.geometry.coordinates as LngLat,
    };
  });
}

export function fromCartoCiudad(j: any): Place[] {
  return (Array.isArray(j) ? j : []).flatMap((c: any) => {
    if (!c.lat || !c.lng) return [];
    const portal = c.type === 'portal';
    const [via] = String(c.address ?? '').split(', ');
    const street = title(portal && c.portalNumber ? via.replace(new RegExp(`\\s${c.portalNumber}(\\s.*)?$`), '') : via);
    return [{
      id: `cc:${c.id}`,
      name: portal && c.portalNumber ? `${street}, ${c.portalNumber}${c.extension ? ` ${c.extension}` : ''}` : street,
      kind: portal ? 'Dirección' : 'Lugar',
      icon: 'marker',
      address: uniq([c.postalCode, c.poblacion ?? c.muni, c.province !== c.muni ? c.province : undefined]).join(', '),
      at: [c.lng, c.lat] as LngLat,
    }];
  });
}

export function fromNominatim(j: any): Place[] {
  return (Array.isArray(j) ? j : j?.lat ? [j] : []).map((r: any) => {
    const a = r.address ?? {}, street = a.road ?? a.pedestrian ?? a.footway ?? a.path;
    const line = street ? (a.house_number ? `${street}, ${a.house_number}` : street) : undefined;
    const town = a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet;
    const name = r.name || line || town || String(r.display_name ?? '').split(',')[0];
    return {
      id: `osm:${r.osm_type?.[0] ?? 'n'}${r.osm_id}`,
      osm: r.osm_id ? `${r.osm_type[0]}${r.osm_id}` : undefined,
      name,
      ...(r.category === 'highway' || r.category === 'building' ? { kind: 'Dirección', icon: 'marker' } : kindOf(r.category ?? '', r.type ?? '')),
      address: uniq([name === line ? undefined : line, town === name ? undefined : town, a.province ?? a.state]).join(', '),
      at: [+r.lon, +r.lat] as LngLat,
      tags: r.extratags ?? undefined,
    };
  });
}

/** "40.4168, -3.7038", "40,4168 -3,7038" o un enlace de mapa con coordenadas. */
export function parseCoords(q: string): LngLat | null {
  const s = decodeURIComponent(q.trim().replace(/%(?![0-9a-f]{2})/gi, '%25'));
  const link =
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(s) ?? /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s) ??
    /[?&](?:q|query|ll|daddr|destination|center|mlat)=(?:loc:)?(-?\d+\.\d+)(?:,\s*|.*?mlon=)(-?\d+\.\d+)/.exec(s) ??
    /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(s);
  const m = link ?? /^(-?\d{1,2}[.,]\d{2,})\s*[,;\s]\s*(-?\d{1,3}[.,]\d{2,})$/.exec(s);
  if (!m) return null;
  const lat = parseFloat(m[1].replace(',', '.')), lng = parseFloat(m[2].replace(',', '.'));
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? [lng, lat] : null;
}

// --- orden --------------------------------------------------------------------------------------

const STOP = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'en', 'a', 'y', 'calle', 'c', 'avenida', 'avda', 'plaza']);

/** Mezcla los resultados: manda que encaje lo escrito, después que esté cerca y que sea conocido. */
export function rank(q: string, lists: Place[][], near: LngLat | null): Place[] {
  const words = plain(q).split(/[\s,.;/]+/).filter(Boolean);
  const key = words.filter((w) => !STOP.has(w)), want = key.length ? key : words;
  const full = plain(q).trim(), nums = words.filter((w) => /^\d+$/.test(w));
  const all = lists.flatMap((l) =>
    l.map((p, i) => {
      const name = plain(p.name), text = name + ' ' + plain(p.address ?? '') + ' ' + plain(p.kind ?? ''), toks = text.split(/[\s,]+/);
      const hit = want.filter((w) => toks.some((t) => t.startsWith(w))).length / want.length;
      const d = near ? dist(near, p.at) : 0;
      let s = hit * 4 + (near ? 1.6 / (1 + d / 4000) + 0.6 / (1 + d / 60000) : 0) + 0.9 * (1 - i / Math.max(8, l.length));
      if (name === full) s += 1.4;
      else if (name.startsWith(full)) s += 0.6;
      if (/^(Ciudad|Municipio|Aeropuerto|Estación)/.test(p.kind ?? '') && name.startsWith(full)) s += 0.8;
      if (nums.length && new RegExp(`(^|\\D)${nums[nums.length - 1]}(\\D|$)`).test(name)) s += 1.2;
      return { p, s };
    }),
  );
  all.sort((a, b) => b.s - a.s);
  const out: Place[] = [];
  for (const { p } of all) {
    const twin = out.some((o) => dist(o.at, p.at) < 120 && (plain(o.name) === plain(p.name) || plain(o.name).includes(plain(p.name)) || plain(p.name).includes(plain(o.name))));
    if (!twin) out.push(p);
  }
  return out.slice(0, 12);
}

// --- consultas -----------------------------------------------------------------------------------

const PHOTON = 'https://photon.komoot.io';
const CARTO = 'https://www.cartociudad.es/geocoder/api/geocoder';
const NOMINATIM = 'https://nominatim.openstreetmap.org';

/**
 * Nominatim pide como mucho una petición por segundo sumando todos los usuarios de la app. Desde
 * cada teléfono se deja al menos 1,1 s entre peticiones y solo se usa cuando lo demás no basta.
 */
let lastNominatim = 0;
async function nominatim(url: string, signal?: AbortSignal) {
  const wait = lastNominatim + 1100 - Date.now();
  lastNominatim = Math.max(Date.now(), lastNominatim + 1100);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (signal?.aborted) throw new HttpError('abort');
  return getJson(url, { signal, timeout: 10000 });
}

const memo = new Map<string, Place[]>();

export async function search(q: string, near: LngLat | null, signal?: AbortSignal): Promise<Place[]> {
  const text = q.trim();
  const at = parseCoords(text);
  if (at) return [{ id: `pt:${at.join()}`, name: `${at[1].toFixed(5)}, ${at[0].toFixed(5)}`, kind: 'Coordenadas', icon: 'marker', at }];
  if (text.length < 2) return [];
  const key = text.toLowerCase() + (near ? near.map((x) => x.toFixed(1)).join() : '');
  const hit = memo.get(key);
  if (hit) return hit;
  if (conn.value === 'offline' && offline) {
    // Sin conexión: lo que haya en las regiones descargadas; si no hay nada, se explica que no hay red
    const local = await offline.search(text, near).catch(() => []);
    if (local.length) return local;
    throw new HttpError('offline');
  }
  try {
    const out = await searchOnline(text, near, signal);
    if (out.length || !offline) {
      if (out.length) memo.set(key, out);
      return out;
    }
  } catch (e) {
    if (isAbort(e) || !offline) throw e;
    const local = await offline.search(text, near).catch(() => []);
    if (local.length) return local;
    throw e;
  }
  return offline.search(text, near).catch(() => []);
}

async function searchOnline(text: string, near: LngLat | null, signal?: AbortSignal): Promise<Place[]> {

  const bias = near ? `&lat=${near[1].toFixed(3)}&lon=${near[0].toFixed(3)}&location_bias_scale=0.3` : '';
  const asks: Promise<Place[]>[] = [getJson(`${PHOTON}/api/?q=${encodeURIComponent(text)}&limit=10${bias}`, { signal, timeout: 7000 }).then(fromPhoton)];
  // Con número de portal, el callejero oficial de CartoCiudad acierta más que OpenStreetMap
  const province = near ? provinceAt(near) : null;
  if (province && /[a-zà-ü]{3,}.*\d/i.test(text)) {
    const u = `${CARTO}/candidates?q=${encodeURIComponent(text)}&limit=4`;
    asks.push(getJson(`${u}&provincia_filter=${encodeURIComponent(province.name)}`, { signal, timeout: 7000 }).then(fromCartoCiudad));
    asks.push(getJson(u, { signal, timeout: 7000 }).then(fromCartoCiudad));
  }
  const res = await Promise.allSettled(asks);
  if (signal?.aborted) throw new HttpError('abort');
  let lists = res.map((r) => (r.status === 'fulfilled' ? r.value : []));
  if (!lists.some((l) => l.length)) {
    try {
      lists = [fromNominatim(await nominatim(`${NOMINATIM}/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=8&addressdetails=1&accept-language=es${near ? `&viewbox=${near[0] - 1},${near[1] + 1},${near[0] + 1},${near[1] - 1}` : ''}`, signal))];
    } catch (e) {
      if (isAbort(e)) throw e;
      const failed = res.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
    }
  }
  return rank(text, lists, near);
}

/** Qué hay en un punto del mapa. */
export async function reverse(at: LngLat, signal?: AbortSignal): Promise<Place | null> {
  if (conn.value === 'offline' && offline) return offline.reverse(at).catch(() => null);
  const q = `lat=${at[1].toFixed(6)}&lon=${at[0].toFixed(6)}`;
  // Photon primero; Nominatim (1 petición por segundo para toda la app) solo si Photon no sabe
  for (const ask of [
    () => getJson(`${PHOTON}/reverse?${q}&limit=1`, { signal, timeout: 7000 }).then(fromPhoton),
    () => nominatim(`${NOMINATIM}/reverse?${q}&format=jsonv2&zoom=18&addressdetails=1&accept-language=es`, signal).then(fromNominatim),
  ])
    try {
      const [p] = await ask();
      if (p) return { ...p, at };
    } catch (e) {
      if (isAbort(e)) throw e;
    }
  return offline ? offline.reverse(at).catch(() => null) : null;
}

export { describe };
