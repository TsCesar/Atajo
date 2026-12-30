import { carry, READS_IN } from '../i18n/index.ts';
import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { getJson, health, HttpError, isAbort } from './http.ts';
import { describe } from './kinds.ts';
import { overpass } from './overpass.ts';
import { provinceAt } from './spain.ts';
import { conn } from '../state/net.ts';
import { atOnce, NOMINATIM, PHOTON, placeNamed, rankAll, runSearch, understand, type Env, type Progress } from '../search/engine.ts';
import type { Intent } from '../search/intent.ts';
import { connect, type Port, type Remote } from '../search/remote.ts';
import { tokens } from '../search/text.ts';
import { OpenIndex } from '../search/openindex.ts';
import { fromNominatim, fromPhoton } from '../search/parse.ts';
import { atlas, getPointer, locate, pointer, setOnline, sourceOf, worldWords } from '../atlas/live.ts';
import { gazetteer, LOCAL_NAMES } from '../search/gazetteer.ts';
import { otherNames } from '../search/names.ts';
import { known, remember } from '../state/found.ts';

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

export { parseCoords } from '../search/parse.ts';
import { parseCoords } from '../search/parse.ts';

// --- Universal Search -----------------------------------------------------------------------------------

/**
 * Nominatim pide como mucho una petición por segundo sumando todos los usuarios de la app. Desde
 * cada teléfono se deja al menos 1,1 s entre peticiones y solo se usa cuando lo demás no basta.
 */
let lastNominatim = 0;
export async function nominatimTurn(signal?: AbortSignal) {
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
  atlas,
  words: worldWords,
  known,
  found: remember,
  towns: gazetteer,
  names: otherNames,
  provinceAt,
  resting: (h) => health.resting(h),
  nominatimTurn,
  overpass: (q, signal) => overpass(q, signal),
};

setOnline(() => conn.value !== 'offline');

// --- aparte, sin parar la pantalla ----------------------------------------------------------------------------------------

let remote: Remote | null = null, broken = false, starting = false, busyUntil = 0, up: (v: void) => void = () => {};
/** Cuando contesta, o cuando se sabe que no va a contestar. */
const started = new Promise<void>((ok) => (up = ok));
/**
 * Pone en marcha el buscador en su propio hilo. Se llama al abrir el buscador: hasta que contesta, o si el equipo no lo
 * admite, se busca aquí como siempre.
 */
export function warmSearch(): void {
  if (starting || broken || typeof Worker === 'undefined') return;
  starting = true;
  const text = (f: string) => fetch(f).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
  // Va en su fichero (buscador.js) y se lee ahora: así no pesa en el arranque de la app
  void text('buscador.js').then((code) => {
    const w = new Worker(URL.createObjectURL(new Blob([carry(), code], { type: 'text/javascript' })));
    w.onerror = () => { const r = remote; broken = true; remote = null; w.terminate(); r?.close(); up(); };
    remote = connect(w as unknown as Port, {
      // Un servicio que lleva un rato sin contestar no se vuelve a esperar
      get: (u, o) => (health.resting(new URL(u).hostname) ? Promise.reject(Object.assign(new Error('descansando'), { kind: 'resting' })) : getJson(u, o)),
      locate, source: sourceOf,
      words: async () => (pointer.value ?? (await getPointer()))?.palabras?.f ?? null,
      towns: async () => { const [towns, regions, names, words] = await Promise.all([text('ciudades.json'), text('regiones.json'), LOCAL_NAMES ? text(LOCAL_NAMES).catch(() => '') : '', text('vocabulario.txt').catch(() => '')]); return { towns, regions, words, ...(names ? { names } : {}) }; },
      names: () => text('nombres.json').catch(() => null),
      offline: (q, near) => offline!.search(q, near),
      known, found: remember, turn: nominatimTurn, overpass: (q, signal) => overpass(q, signal),
    });
    if (busyUntil > Date.now()) remote.hush(busyUntil - Date.now());
    if (remote.ready) up(); else remote.onready = up;
    conn.subscribe((c) => remote?.online(c !== 'offline'));
  }).catch(() => { broken = true; remote = null; up(); });
}
/**
 * Recién abierto el buscador tarda un momento en ponerse en marcha: se le espera, que buscar aquí para la pantalla. El plazo es solo por si se queda
 * colgado: si no puede arrancar avisa, y en un aparato lento lo peor es hacer el mismo trabajo dos veces.
 */
const atWork = () => (remote?.ready || broken || !starting ? undefined : Promise.race([started, new Promise<void>((ok) => setTimeout(ok, 8000))]));
/** Qué se pide con lo escrito: un tipo de sitio, y dónde, o un nombre. */
export async function interpret(text: string, near: LngLat | null): Promise<Intent> {
  // «Farmacias» se sabe en el acto: en un aparato modesto, el buscador recién abierto tarda segundos en estar listo
  const now = atOnce(text, near);
  if (now) { busyUntil = Date.now() + 5000; remote?.hush(5000); return now; } // la lista necesita el procesador: lo que el buscador esté preparando puede esperar
  await atWork();
  if (remote?.ready) try { return await remote.read(text, near); } catch { /* se ha parado: aquí */ }
  return understand(text, near, gazetteer, atlas);
}
const running = async (text: string, o: { near: LngLat | null; deep: boolean; signal: AbortSignal }, onProgress: (p: Progress) => void) =>
  (await atWork(), remote?.ready)
    ? remote!.run(text, { ...o, online: env.online(), offline: !!offline }, onProgress).catch((e) => (e?.kind === 'aparte' && !o.signal.aborted ? runSearch(env, text, o, onProgress) : Promise.reject(e)))
    : runSearch(env, text, o, onProgress);

/** «León», «Ponferrada», «Lisboa»: la población con ese nombre más a mano (o null). Primero, sin red. */
export async function findPlace(name: string, near: LngLat | null, signal?: AbortSignal): Promise<{ name: string; at: LngLat; town?: boolean } | null> {
  const t = (await gazetteer())?.best(name, near);
  if (t) return { name: t.name, at: t.at, town: true };
  if (!env.online()) return null;
  return placeNamed(env, name, near, signal);
}

const memo = new Map<string, Progress>();

/**
 * Busca mientras se escribe y va avisando con lo que llega. `deep` añade las fuentes lentas o con
 * límites (al pulsar Buscar o tras una pausa).
 */
export async function searchLive(text: string, near: LngLat | null, deep: boolean, signal: AbortSignal, onProgress: (p: Progress) => void): Promise<Progress> {
  const at = parseCoords(text);
  if (at) {
    const p: Progress = { intent: { raw: text, kind: 'name', text }, hits: [{ id: `pt:${at.join()}`, name: `${at[1].toFixed(5)}, ${at[0].toFixed(5)}`, kind: 'Coordenadas', icon: 'marker', at, quality: 'exact' }], pending: [], failed: [], done: true, sure: true };
    onProgress(p);
    return p;
  }
  warmSearch();
  const key = `${text.trim().toLowerCase()}|${near ? near.map((x) => x.toFixed(2)).join() : ''}|${deep}`;
  const hit = memo.get(key);
  if (hit) {
    onProgress(hit);
    return hit;
  }
  const r = await running(text.trim(), { near, signal, deep }, (p) => {
    // Lo que llega cuando ya se había terminado también se recuerda
    if (p.done && memo.has(key)) memo.set(key, p);
    onProgress(p);
  });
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
  if (!r.hits.length && r.failed.includes('osm') && r.failed.includes('lugares')) throw new HttpError('timeout');
  return r.hits;
}

/** Qué hay en un punto del mapa. */
export async function reverse(at: LngLat, signal?: AbortSignal): Promise<Place | null> {
  if (conn.value === 'offline' && offline) return offline.reverse(at).catch(() => null);
  const q = `lat=${at[1].toFixed(6)}&lon=${at[0].toFixed(6)}`;
  // Photon primero; Nominatim (1 petición por segundo para toda la app) solo si Photon no sabe
  for (const ask of [
    () => getJson(`${PHOTON}/reverse?${q}&limit=1`, { signal, timeout: 7000 }).then(fromPhoton),
    () => nominatim(`${NOMINATIM}/reverse?${q}&format=jsonv2&zoom=18&addressdetails=1&accept-language=${READS_IN}`, signal).then(fromNominatim),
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
