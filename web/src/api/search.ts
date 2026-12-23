import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { getJson, HttpError, isAbort } from './http.ts';
import { describe } from './kinds.ts';
import { overpass } from './overpass.ts';
import { provinceAt } from './spain.ts';
import { conn } from '../state/net.ts';
import { NOMINATIM, PHOTON, placeNamed, rankAll, runSearch, type Env, type Progress } from '../search/engine.ts';
import { tokens } from '../search/text.ts';
import { OpenIndex } from '../search/openindex.ts';
import { fromNominatim, fromPhoton } from '../search/parse.ts';

/** Búsqueda en las regiones descargadas (offline/regions.ts) */
interface OfflineSearch { search(q: string, near: LngLat | null): Promise<Place[]>; reverse(at: LngLat): Promise<Place | null> }
let offline: OfflineSearch | null = null;
export const setOfflineSearch = (o: OfflineSearch | null) => {
  offline = o;
};

export const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Los lectores de cada servicio están en search/parse.ts (sin dependencias del teléfono)
export { fromCartoCiudad, fromNominatim, fromPhoton } from '../search/parse.ts';
/** Ordena listas de resultados de varios buscadores (lo usan las pruebas y la Navigation API). */
export const rank = (q: string, lists: Place[][], near: LngLat | null) => rankAll(tokens(q), q, lists, near);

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

// --- Universal Search -----------------------------------------------------------------------------------

/**
 * Nominatim pide como mucho una petición por segundo sumando todos los usuarios de la app. Desde
 * cada teléfono se deja al menos 1,1 s entre peticiones y solo se usa cuando lo demás no basta.
 */
let lastNominatim = 0;
async function nominatimTurn(signal?: AbortSignal) {
  const wait = lastNominatim + 1100 - Date.now();
  lastNominatim = Math.max(Date.now(), lastNominatim + 1100);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (signal?.aborted) throw new HttpError('abort');
}
async function nominatim(url: string, signal?: AbortSignal) {
  await nominatimTurn(signal);
  return getJson(url, { signal, timeout: 10000 });
}

export const openIndex = new OpenIndex((url, o) => getJson(url, o));

const env: Env = {
  get: (url, o) => getJson(url, o),
  online: () => conn.value !== 'offline',
  get offline() {
    return offline;
  },
  index: openIndex,
  provinceAt,
  nominatimTurn,
  overpass: (q, signal) => overpass(q, signal),
};

/** «León», «Ponferrada»: el sitio con ese nombre más a mano (o null). */
export const findPlace = (name: string, near: LngLat | null, signal?: AbortSignal) => placeNamed(env, name, near, signal);

const memo = new Map<string, Progress>();

/**
 * Busca mientras se escribe y va avisando con lo que llega. `deep` añade las fuentes lentas o con
 * límites (al pulsar Buscar o tras una pausa).
 */
export async function searchLive(text: string, near: LngLat | null, deep: boolean, signal: AbortSignal, onProgress: (p: Progress) => void): Promise<Progress> {
  const at = parseCoords(text);
  if (at) {
    const p: Progress = { intent: { raw: text, kind: 'name', text }, hits: [{ id: `pt:${at.join()}`, name: `${at[1].toFixed(5)}, ${at[0].toFixed(5)}`, kind: 'Coordenadas', icon: 'marker', at, quality: 'exact' }], pending: [], failed: [], done: true };
    onProgress(p);
    return p;
  }
  const key = `${text.trim().toLowerCase()}|${near ? near.map((x) => x.toFixed(2)).join() : ''}|${deep}`;
  const hit = memo.get(key);
  if (hit) {
    onProgress(hit);
    return hit;
  }
  const r = await runSearch(env, text.trim(), { near, signal, deep }, onProgress);
  if (!signal.aborted) {
    if (r.hits.length && env.online()) memo.set(key, r);
    if (memo.size > 60) memo.delete(memo.keys().next().value!);
    onProgress(r);
  }
  return r;
}

/** Búsqueda completa de una vez (enlaces de otras apps, Navigation API). */
export async function search(q: string, near: LngLat | null, signal?: AbortSignal): Promise<Place[]> {
  const text = q.trim();
  if (text.length < 2 && !parseCoords(text)) return [];
  const ctl = new AbortController();
  signal?.addEventListener('abort', () => ctl.abort());
  const r = await searchLive(text, near, true, ctl.signal, () => {});
  if (signal?.aborted) throw new HttpError('abort');
  if (!r.hits.length && r.failed.includes('red')) throw new HttpError('offline');
  if (!r.hits.length && r.failed.includes('osm') && !r.pending.length) throw new HttpError('timeout');
  return r.hits;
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
