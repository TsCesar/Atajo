import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { dist } from '../util/geo.ts';
import { appCategoryOfPlace } from './categories.ts';
import { parseIntent, type Intent } from './intent.ts';
import { OpenIndex, toPlace as openToPlace } from './openindex.ts';
import { describe } from '../api/kinds.ts';
import { fromCartoCiudad, fromNominatim, fromPhoton, parseCoords } from './parse.ts';
import { fold, match, sound, tokens, variants, type Tokens } from './text.ts';

/**
 * Universal Search: varias fuentes a la vez, sin depender de ninguna.
 *
 * - OpenStreetMap por Photon (nombres, calles, sitios) y Nominatim (respaldo, 1 petición/s).
 * - CartoCiudad (IGN): callejero oficial, portales, códigos postales y núcleos rurales.
 * - Índice abierto de Overture (Meta, Microsoft, Foursquare…): comercios que no están en OSM.
 * - Overpass: nombres que contienen una palabra, cerca, como último recurso.
 * - Regiones descargadas, sin conexión.
 *
 * Lo que llega se une, se quitan duplicados (sin juntar sucursales distintas) y se ordena por cómo
 * encaja con lo escrito, la cercanía y la fiabilidad de la fuente. Nada se presenta como exacto si no
 * lo es: cada resultado lleva `quality` (exact, complete, partial).
 *
 * No depende del teléfono: la red se inyecta (Env) y así lo usa también el banco de pruebas.
 */

export interface GetOpts {
  signal?: AbortSignal;
  timeout?: number;
  headers?: Record<string, string>;
}
export interface Env {
  get(url: string, o?: GetOpts): Promise<any>;
  online(): boolean;
  offline?: { search(q: string, near: LngLat | null): Promise<Place[]> } | null;
  index?: OpenIndex | null;
  /** provincia en un punto (para afinar CartoCiudad) */
  provinceAt?: (at: LngLat) => { name: string } | null;
  /** espera para respetar 1 petición/s en Nominatim */
  nominatimTurn?: (signal?: AbortSignal) => Promise<void>;
  /** consulta a Overpass (con sus servidores de respaldo) */
  overpass?: (q: string, signal?: AbortSignal) => Promise<{ id: number; type: string; at: LngLat; tags: Record<string, string> }[]>;
  /** se llama al terminar cada consulta (métricas del banco de pruebas y de la pantalla de servicios) */
  log?: (provider: string, ms: number, n: number, error?: string) => void;
}

export interface SearchOpts {
  /** dónde está el usuario o el centro del mapa */
  near: LngLat | null;
  signal?: AbortSignal;
  /** búsqueda a fondo (al pulsar Buscar o tras una pausa): añade Nominatim, CartoCiudad y Overpass */
  deep?: boolean;
}

export interface Progress {
  intent: Intent;
  hits: Place[];
  /** fuentes que aún no han contestado */
  pending: string[];
  /** fuentes que han fallado */
  failed: string[];
  /** sitio de la coletilla («de León») si se ha confirmado */
  place?: { name: string; at: LngLat; town?: boolean };
  done: boolean;
}

export const PHOTON = 'https://photon.komoot.io';
export const CARTO = 'https://www.cartociudad.es/geocoder/api/geocoder';
export const NOMINATIM = 'https://nominatim.openstreetmap.org';

const PLACE_KINDS = new Set(['Ciudad', 'Municipio', 'Pueblo', 'Aldea', 'Distrito', 'Barrio', 'Provincia', 'Comunidad autónoma']);
const TOWNS = new Set(['Ciudad', 'Municipio']);
const ADDRESS_KINDS = new Set(['Dirección', 'Calle', 'Código postal']);

/** Une dos sitios que son el mismo: el de OSM manda y se completa con lo que traiga el otro. */
function merge(a: Place, b: Place): Place {
  const first = a.src?.includes('osm') || !b.src?.includes('osm') ? a : b, other = first === a ? b : a;
  return {
    ...first,
    address: first.address || other.address,
    tags: { ...(other.tags ?? {}), ...(first.tags ?? {}) },
    src: [...new Set([...(first.src ?? []), ...(other.src ?? [])])],
    conf: first.conf ?? other.conf,
    imp: Math.max(first.imp ?? 0, other.imp ?? 0) || undefined,
  };
}

/** Calle y número iguales («C/ Cardenal Landázuri, 2» y «Calle Cardenal Landazuri 2»). */
const sameAddress = (a?: string, b?: string) => {
  if (!a || !b) return false;
  const k = (s: string) => tokens(s.split(',').slice(0, 2).join(' ')).key.filter((w) => !['calle', 'avenida', 'plaza', 'paseo', 'carretera'].includes(w)).join(' ');
  const x = k(a), y = k(b);
  return x.length >= 4 && x === y;
};

const sameName = (a: string, b: string) => {
  const x = fold(a), y = fold(b);
  return x === y || (x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x)));
};

interface Scored {
  p: Place;
  s: number;
}

/**
 * Puntúa y ordena. `q` son las palabras buscadas; `tail` el sitio de la coletilla («de León»): lo que
 * está cerca de él da por buenas esas palabras aunque no estén en el nombre.
 */
export function rankAll(q: Tokens, raw: string, lists: Place[][], near: LngLat | null, tail?: { name: string; at: LngLat; town?: boolean }, addressLike = false): Place[] {
  const tailWords = tail ? new Set(tokens(tail.name).key) : null;
  const tailFree = tailWords ? { ...q, key: q.key.filter((w) => !tailWords.has(w)) } : null;
  const full = fold(raw), nums = q.nums;
  const scored: Scored[] = [];
  for (const l of lists)
    l.forEach((p, i) => {
      const extra = [p.address ?? '', p.kind ?? '', p.tags?.brand ?? ''].join(' ');
      let m = match(q, p.name, extra);
      // Cerca del sitio de la coletilla, basta con que encaje el resto
      const nearTail = tail ? dist(tail.at, p.at) < 30000 : false;
      if (tailFree?.key.length && nearTail) {
        const m2 = match(tailFree, p.name, extra);
        if (m2.complete && (!m.complete || m2.score > m.score)) m = { ...m2, exact: m.exact, score: Math.max(m.score, m2.score * 0.97) };
      }
      if (m.score < 0.45 || (!m.complete && m.score < 0.55)) return;
      let s = m.score * 4 + (m.exact ? 1.6 : m.complete ? 0.9 : 0);
      if (fold(p.name) === full) s += 0.6;
      // Palabras de más en el nombre («Hostal Alhambra Suites» para «Alhambra») restan un poco
      const more = Math.max(0, tokens(p.name).key.length - q.key.length);
      if (!m.exact) s -= Math.min(0.5, more * 0.12);
      if (near) {
        // Por nombre, la cercanía ayuda a desempatar pero no gana a un nombre exacto lejano
        const d = dist(near, p.at);
        s += 0.9 / (1 + d / 15000) + 0.4 / (1 + d / 150000);
      }
      // Lo conocido (Wikipedia, según Nominatim) desempata nombres iguales: la Alhambra de Granada antes
      // que un bar «Alhambra» a dos calles. Con coletilla («Mezquita de Córdoba») solo cuenta cerca del
      // sitio nombrado; en direcciones no cuenta.
      if (p.imp && !addressLike && (!tail || nearTail)) s += Math.min(1.6, p.imp * 2.4);
      // «… de Córdoba»: lejos de Córdoba casi no vale aunque el nombre encaje. Si el nombre completo es
      // exactamente lo escrito («Casa de Campo»), la coletilla era parte del nombre y no resta.
      if (tail) s += nearTail ? 0.7 : m.exact ? 0 : tail.town ? -2 : -0.6;
      if (PLACE_KINDS.has(p.kind ?? '') && m.exact) s += 0.8;
      if (m.exact && p.src?.includes('osm')) s += 0.3;
      // El número de portal solo cuenta en direcciones (no en «Expendeduría número 1»)
      if (nums.length && ADDRESS_KINDS.has(p.kind ?? '') && new RegExp(`(^|\\D)${nums[nums.length - 1]}(\\D|$)`).test(p.name)) s += 1.2;
      if (addressLike && p.kind === 'Dirección') s += 0.8;
      // La fuente: el orden que da cada buscador y, en el índice abierto, su confianza
      s += 0.5 * (1 - i / Math.max(8, l.length));
      if (p.src?.includes('overture')) s += ((p.conf ?? 0.5) - 0.65) * 1.2;
      if (m.fuzzy) s -= 0.25;
      scored.push({ p: { ...p, quality: m.exact ? 'exact' : m.complete ? 'complete' : 'partial' }, s });
    });
  scored.sort((a, b) => b.s - a.s);
  // Duplicados: mismo nombre a menos de 150 m (dos sucursales separadas siguen siendo dos)
  const out: Scored[] = [];
  for (const x of scored) {
    const twin = out.findIndex((o) => {
      const d = dist(o.p.at, x.p.at);
      return sameName(o.p.name, x.p.name) && (d < 150 || (d < 600 && sameAddress(o.p.address, x.p.address)));
    });
    if (twin >= 0) out[twin] = { p: { ...merge(out[twin].p, x.p), quality: out[twin].p.quality }, s: out[twin].s };
    else out.push(x);
  }
  // Primero lo que encaja del todo; lo parcial, después y marcado
  const good = out.filter((x) => x.p.quality !== 'partial'), part = out.filter((x) => x.p.quality === 'partial');
  return [...good.slice(0, 15), ...part.slice(0, 6)].map((x) => x.p);
}

// --- fuentes -----------------------------------------------------------------------------------------------

function photon(env: Env, text: string, bias: LngLat | null, scale: number, signal?: AbortSignal, extra = '') {
  const b = bias ? `&lat=${bias[1].toFixed(3)}&lon=${bias[0].toFixed(3)}&location_bias_scale=${scale}` : '';
  return env.get(`${PHOTON}/api/?q=${encodeURIComponent(text)}&limit=10${b}${extra}`, { signal, timeout: 7000 }).then(fromPhoton);
}

function carto(env: Env, text: string, near: LngLat | null, signal?: AbortSignal): Promise<Place[]> {
  const u = `${CARTO}/candidates?q=${encodeURIComponent(text)}&limit=6`;
  const prov = near && env.provinceAt ? env.provinceAt(near) : null;
  const asks = [env.get(u, { signal, timeout: 7000 }).then(fromCartoCiudad)];
  if (prov) asks.push(env.get(`${u}&provincia_filter=${encodeURIComponent(prov.name)}`, { signal, timeout: 7000 }).then(fromCartoCiudad));
  return Promise.all(asks.map((a) => a.catch(() => [] as Place[]))).then((l) => l.flat());
}

async function nominatim(env: Env, text: string, near: LngLat | null, signal?: AbortSignal, limit = 8): Promise<Place[]> {
  await env.nominatimTurn?.(signal);
  const box = near ? `&viewbox=${near[0] - 0.6},${near[1] + 0.5},${near[0] + 0.6},${near[1] - 0.5}` : '';
  return fromNominatim(await env.get(`${NOMINATIM}/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=${limit}&addressdetails=1&extratags=1&accept-language=es&countrycodes=es,pt,fr,ad,ma,gi${box}`, { signal, timeout: 10000 }));
}

/** Expresión de Overpass que acepta la palabra con o sin tildes (ya en minúsculas y sin ellas). */
export function accentless(w: string): string {
  const C: Record<string, string> = { a: '[aáàä]', e: '[eéèë]', i: '[iíìï]', o: '[oóòö]', u: '[uúùü]', n: '[nñ]' };
  return [...w.replace(/[^a-z0-9ñ]/g, '')].map((c) => C[c] ?? c).join('');
}

async function overpassName(env: Env, q: Tokens, at: LngLat, signal?: AbortSignal): Promise<Place[]> {
  const words = q.key.filter((w) => w.length >= 4 && !/^\d+$/.test(w)).sort((a, b) => b.length - a.length);
  if (!words.length || !env.overpass) return [];
  const body = `[out:json][timeout:15];nwr(around:20000,${at[1].toFixed(5)},${at[0].toFixed(5)})["name"~"${accentless(words[0])}",i];out center tags 40;`;
  const els = await env.overpass(body, signal);
  return els.filter((e) => e.tags?.name).map((e) => ({ id: `osm:${e.type[0]}${e.id}`, osm: `${e.type[0]}${e.id}`, at: e.at, ...describe(e.tags), src: ['osm'] }) as Place);
}

/** Lugares del índice abierto alrededor de un punto que encajan con lo buscado. */
async function openIndex(env: Env, q: Tokens, at: LngLat, radius: number, category: string | undefined, signal?: AbortSignal): Promise<Place[]> {
  if (!env.index) return [];
  const all = await env.index.around(at, radius, signal);
  const out: Place[] = [];
  const first = new Set(q.key.filter((w) => w.length >= 3).map((w) => sound(w)[0]));
  for (const o of all) {
    const nt = (o.t ??= tokens(o.name).all);
    // Descarte rápido: ninguna palabra del nombre empieza (al oído) como alguna de las buscadas
    const cat = category && appCategoryOfPlace(o.cat, o.name) === category;
    if (!cat && first.size && !nt.some((t) => first.has(sound(t)[0]))) continue;
    const m = match(q, nt, () => tokens(`${o.town ?? ''} ${o.brand ?? ''}`).all);
    // Por nombre; o, si la palabra buscada es una categoría («karting»), los de esa categoría
    if (m.score >= 0.45 || cat) out.push(openToPlace(o));
  }
  return out;
}

/** «León», «Ponferrada»: ¿es un sitio? Se comprueba con Photon y, si falla, con CartoCiudad. */
export async function placeNamed(env: Env, name: string, near: LngLat | null, signal?: AbortSignal, townsOnly = false): Promise<{ name: string; at: LngLat; town?: boolean } | null> {
  const want = fold(name).replace(/^(la|el|los|las) /, '');
  const ok = (p: Place) => (townsOnly ? TOWNS : PLACE_KINDS).has(p.kind ?? '') && fold(p.name).replace(/^(la|el|los|las) /, '') === want;
  try {
    const l = await photon(env, name, near, 0.2, signal, '&osm_tag=place');
    const p = l.find(ok);
    if (p) return { name: p.name, at: p.at, town: TOWNS.has(p.kind ?? '') };
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  try {
    const l = await carto(env, name, null, signal);
    const p = l.find(ok);
    if (p) return { name: p.name, at: p.at, town: TOWNS.has(p.kind ?? '') };
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  return null;
}

// --- búsqueda ----------------------------------------------------------------------------------------------

/**
 * Busca y va avisando con lo que hay (`onProgress`) según contestan las fuentes. Devuelve el último estado.
 * Cancela con `opts.signal`.
 */
export async function runSearch(env: Env, text: string, opts: SearchOpts, onProgress?: (p: Progress) => void): Promise<Progress> {
  const { signal, near } = opts;
  const at0 = parseCoords(text);
  if (at0) {
    const p: Progress = { intent: { raw: text, kind: 'name', text }, hits: [{ id: `pt:${at0.join()}`, name: `${at0[1].toFixed(5)}, ${at0[0].toFixed(5)}`, kind: 'Coordenadas', icon: 'marker', at: at0, quality: 'exact' }], pending: [], failed: [], done: true };
    onProgress?.(p);
    return p;
  }
  const intent = parseIntent(text);
  const q = tokens(intent.kind === 'name' ? intent.text : text);
  const lists: Place[][] = [];
  const pending = new Set<string>(), failed: string[] = [];
  let tail: { name: string; at: LngLat; town?: boolean } | undefined;
  const addressLike = /\d/.test(text) || q.key.some((w) => ['calle', 'avenida', 'plaza', 'paseo', 'carretera', 'camino', 'ronda', 'travesia', 'glorieta'].includes(w));
  const state = (done: boolean): Progress => ({ intent, hits: rankAll(q, intent.text, lists, near, tail, addressLike), pending: [...pending], failed, place: tail, done });
  const emit = () => !signal?.aborted && onProgress?.(state(false));

  const ask = (id: string, run: () => Promise<Place[]>): Promise<Place[]> => {
    pending.add(id);
    const t0 = Date.now();
    return run()
      .then((l) => {
        env.log?.(id, Date.now() - t0, l.length);
        lists.push(l);
        return l;
      })
      .catch((e) => {
        if (signal?.aborted) throw e;
        env.log?.(id, Date.now() - t0, 0, String(e?.kind ?? e?.message ?? e));
        failed.push(id);
        return [] as Place[];
      })
      .finally(() => {
        pending.delete(id);
        emit();
      });
  };

  const hasComplete = () => rankAll(q, intent.text, lists, near, tail, addressLike).some((p) => p.quality !== 'partial');

  if (!env.online()) {
    if (env.offline) await ask('offline', () => env.offline!.search(intent.text, near));
    if (!lists.flat().length) failed.push('red');
    return state(true);
  }

  // 1. Rápido y en paralelo
  const first: Promise<unknown>[] = [ask('osm', () => photon(env, intent.text, near, 0.3, signal))];
  if (env.offline) first.push(ask('offline', () => env.offline!.search(intent.text, near)));
  if (addressLike || intent.kind === 'postcode') first.push(ask('cartociudad', () => carto(env, intent.text, near, signal)));
  if (near && env.index) first.push(ask('overture', () => openIndex(env, q, near, 30000, intent.category, signal)));
  // La coletilla («de León») o, sin preposición, una ciudad al final («… Bilbao»)
  const candidates = intent.tail ? [{ ...intent.tail, towns: false }] : (intent.bare ?? []).map((b) => ({ ...b, towns: true }));
  if (candidates.length) {
    first.push(
      (async () => {
        for (const c of candidates) {
          const p = await placeNamed(env, c.name, near, signal, c.towns);
          if (!p) continue;
          tail = p;
          emit();
          await Promise.all([
            ask('osm', () => photon(env, c.head, p.at, 0.6, signal)),
            env.index ? ask('overture', () => openIndex(env, tokens(c.head), p.at, 25000, intent.category, signal)) : null,
            // El callejero oficial también tiene lugares con nombre: «Karting Gp León (Villaturiel)», que no
            // está en OpenStreetMap, sale de CartoCiudad (IGN) con el nombre completo
            !addressLike && intent.kind === 'name' ? ask('cartociudad', () => carto(env, `${c.head} ${p.name}`, p.at, signal)) : null,
          ]);
          return;
        }
      })(),
    );
  }
  await Promise.all(first.map((p) => p.catch(() => {})));
  if (signal?.aborted) return state(true);

  // 2. Si nada encaja del todo, o Photon no ha contestado: variantes, más radio, el callejero oficial
  // y Nominatim (que tiene lo de OpenStreetMap aunque Photon esté caído)
  const photonDown = failed.includes('osm');
  if (!hasComplete() || photonDown) {
    const second: Promise<unknown>[] = [];
    const head = tail ? (intent.tail?.head ?? intent.bare?.find((b) => fold(tail!.name).includes(b.name))?.head ?? intent.text) : intent.text;
    if (!photonDown) for (const v of variants(head).slice(1)) second.push(ask('osm', () => photon(env, v, tail?.at ?? near, 0.4, signal)));
    const at = tail?.at ?? near;
    if (at && env.index && !hasComplete()) second.push(ask('overture', () => openIndex(env, q, at, 80000, undefined, signal)));
    if (opts.deep || photonDown) {
      if (!addressLike) second.push(ask('cartociudad', () => carto(env, head, at, signal)));
      second.push(ask('nominatim', () => nominatim(env, tail ? `${head} ${tail.name}` : intent.text, at, signal)));
      // Un nombre suelto («Alhambra», «Albarracín») puede ser algo conocido lejos de aquí: además de lo
      // cercano, lo más conocido de toda España (Nominatim lo ordena por importancia). Va después, en su turno.
      if (!tail && !addressLike && intent.kind === 'name' && q.key.length <= 3) second.push(ask('nominatim', () => nominatim(env, intent.text, null, signal, 5)));
    }
    await Promise.all(second);
    if (signal?.aborted) return state(true);
  }

  // 3. Último recurso, solo a fondo y con un sitio de referencia: nombres que contienen la palabra
  const at = tail?.at ?? near;
  if (opts.deep && at && !hasComplete()) await ask('overpass', () => overpassName(env, q, at, signal));

  return state(true);
}
