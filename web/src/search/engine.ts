import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { dist } from '../util/geo.ts';
import { appCategoryOfPlace } from './categories.ts';
import { parseIntent, settle, type Geo, type Intent } from './intent.ts';
import { inRegion, regionNamed } from './regions.ts';
import { OpenIndex, toPlace as openToPlace } from './openindex.ts';
import { describe } from '../api/kinds.ts';
import { fromCartoCiudad, fromNominatim, fromPhoton, parseCoords } from './parse.ts';
import { fold, match, sound, tokens, variants, type Match, type Tokens, typedAs } from './text.ts';
import type { AtlasSet } from '../atlas/set.ts';
import type { WorldWords } from '../atlas/worldwords.ts';
import type { Gazetteer, Tail, Town } from './gazetteer.ts';
import { countriesAround, countryAt, countryName, countryNamed } from '../api/world.ts';
import { officialGeocoder } from './official.ts';
import { discover } from './discover.ts';

/**
 * Universal Search: varias fuentes a la vez, sin depender de ninguna.
 *
 * - Live Places: paquetes de lugares por país (OpenStreetMap, Overture, registros oficiales y Wikidata ya
 *   fundidos y comprobados), leídos por trozos o del teléfono. Es la primera respuesta y no depende de
 *   servidores de terceros.
 * - Photon (nombres, calles y sitios de todo el mundo) y Nominatim (respaldo, 1 petición/s).
 * - Geocodificadores oficiales para direcciones: CartoCiudad en España y los de Francia, Países Bajos, Suiza,
 *   Noruega y Estados Unidos (official.ts).
 * - Regiones descargadas, sin conexión. Overpass, solo donde no hay paquete.
 *
 * Lo que llega se une, se quitan duplicados (sin juntar sucursales distintas) y se ordena por cómo encaja
 * con lo escrito, la cercanía y la fiabilidad. Coincidir en el nombre no es coincidir en el sitio: si se ha
 * escrito una población y el resultado está lejos de ella, nunca se presenta como exacto (`away`).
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
  /** índice antiguo de España: solo se usa si no se puede leer el paquete de lugares */
  index?: OpenIndex | null;
  /** paquetes de lugares por país (Live Places) */
  atlas?: Pick<AtlasSet, 'byName' | 'full'> | null;
  /** en qué países hay sitios con cada palabra: para encontrar uno de cualquier parte del mundo */
  words?: () => Promise<Pick<WorldWords, 'countries'> | null>;
  /** sitios recuperados en búsquedas anteriores, que no están en ningún paquete (state/found.ts) */
  known?: (q: Tokens) => Promise<Place[]>;
  /** se acaban de recuperar estos: para guardarlos con su origen, o dejarlos por confirmar */
  found?: (l: Place[]) => unknown;
  /** nomenclátor de la app: reconoce poblaciones sin red */
  towns?: () => Promise<Gazetteer | null>;
  /** provincia en un punto (para afinar CartoCiudad) */
  provinceAt?: (at: LngLat) => { name: string } | null;
  /** ¿se está dejando descansar ese servidor porque no contesta? Entonces ni se le pregunta ni se le espera */
  resting?: (host: string) => boolean;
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
  place?: TailPlace;
  done: boolean;
  /**
   * El primero es lo que se ha pedido, sin duda razonable. Si no, `why` dice por qué, y se enseña así: coincidir en el nombre no
   * es ser el sitio que se busca.
   */
  sure: boolean;
  why?: Doubt;
}
/** Por qué no se da por seguro el primero: hay varios que se llaman así, solo se parece, no consta ese portal o está lejos de lo que se ha dicho. */
export type Doubt = 'varios' | 'parecido' | 'portal' | 'lejos';
/** Población (o sitio) que acompaña a lo buscado. */
export interface TailPlace {
  name: string;
  at: LngLat;
  town?: boolean;
  cc?: string;
  /** se ha escrito esa población con seguridad (es grande o conocida, o se ha puesto el país) */
  strong?: boolean;
  /** cómo se ha escrito, si es de otra manera: «London» para Londres */
  said?: string[];
  /** hasta dónde llega, en metros: un pueblo, 5 km; Madrid, 16; Londres, 27 */
  r?: number;
  /** «Valsalobre, Cuenca»: la población da también nombre a la provincia, y lo buscado puede estar en cualquier sitio de ella */
  inside?: (at: LngLat) => boolean;
  /** es una región o un país entero, no una población: cuenta estar dentro, y no a cuánto queda de su centro */
  wide?: boolean;
}

export const PHOTON = 'https://photon.komoot.io';
export const CARTO = 'https://www.cartociudad.es/geocoder/api/geocoder';
export const NOMINATIM = 'https://nominatim.openstreetmap.org';

const reachOf = (pop: number) => Math.min(30000, Math.max(5000, 9000 * Math.sqrt(pop / 1e6)));
const PLACE_KINDS = new Set(['Ciudad', 'Municipio', 'Pueblo', 'Aldea', 'Distrito', 'Barrio', 'Provincia', 'Comunidad autónoma']);
const TOWNS = new Set(['Ciudad', 'Municipio']);
const ADDRESS_KINDS = new Set(['Dirección', 'Calle', 'Código postal']);

/** De dos direcciones del mismo sitio, la que lleva número: «Pl. de San Marcelo, 5» sirve para llegar; «calle de los Museos», no tanto. */
const hasDoor = (a?: string) => !!a && /[\s,]\d{1,4}\s?[a-z]?(?=[\s,/-]|$)/i.test(a.replace(/\b[A-Z]{1,3}[-\s]?\d+\b|\bkm\.?\s*[\d.,]+|\b\d{5}\b/gi, ''));
export const betterAddress = (a?: string, b?: string) => (a && b && !hasDoor(a) && hasDoor(b) ? b : a || b);
/** Une dos sitios que son el mismo: el de OSM manda y se completa con lo que traiga el otro. */
function merge(a: Place, b: Place): Place {
  const first = a.src?.includes('osm') || !b.src?.includes('osm') ? a : b, other = first === a ? b : a;
  return {
    ...first,
    address: betterAddress(first.address, other.address),
    tags: { ...(other.tags ?? {}), ...(first.tags ?? {}) },
    src: [...new Set([...(first.src ?? []), ...(other.src ?? [])])],
    conf: first.conf ?? other.conf,
    imp: Math.max(first.imp ?? 0, other.imp ?? 0) || undefined,
    ...(first.live ?? other.live ? { live: first.live ?? other.live } : {}),
  };
}
/** Palabras que dicen qué es y no cuál: «Iglesia de San Sebastián» no es «algo conocido» de San Sebastián. */
const COMMON = new Set(['iglesia', 'parroquia', 'ermita', 'capilla', 'bar', 'cafe', 'cafeteria', 'restaurante', 'hotel', 'hostal', 'pension', 'farmacia', 'tienda', 'parque', 'jardin', 'plaza', 'calle', 'avenida', 'estacion', 'mercado', 'colegio', 'instituto', 'hospital', 'clinica', 'taller', 'supermercado', 'casa', 'edificio', 'centro', 'puente', 'fuente', 'monumento', 'museo', 'teatro', 'pizzeria', 'cerveceria', 'panaderia', 'peluqueria', 'libreria', 'optica', 'banco']);
/** Las de arriba y las que dicen qué monumento es: si es lo único que sobra, el nombre es ese («Santiago Bernabéu» y su estadio). */
const WHAT = new Set([...COMMON, 'estadio', 'convento', 'monasterio', 'basilica', 'catedral', 'palacio', 'castillo', 'torre', 'santuario', 'colegiata', 'alcazar', 'real', 'antiguo', 'antigua', 'aeropuerto', 'universidad', 'playa', 'auditorio', 'biblioteca', 'parador', 'mirador', 'faro', 'muralla', 'murallas', 'muelle', 'puerto', 'galeria', 'hacienda', 'conjunto', 'yacimiento']);
/** Portal de una dirección: el primer número que va detrás de la calle («C/ Gran Vía, 40, 6º1» es el 40). */
const doorOf = (a: string) => fold(a).match(/(?:^| )(\d+)(?= |$|[a-z])/)?.[1];
/** Otros nombres del mismo sitio («Mezquita-Catedral de Córdoba» también es «Mezquita de Córdoba»). */
const namesOf = (p: Place) => [p.name, ...(p.tags?.alt_name ? p.tags.alt_name.split('|') : [])];

/** Calle y número iguales («C/ Cardenal Landázuri, 2» y «Calle Cardenal Landazuri 2»). */
const sameAddress = (a?: string, b?: string) => {
  if (!a || !b) return false;
  const k = (s: string) => tokens(s.split(',').slice(0, 2).join(' ')).key.filter((w) => !['calle', 'avenida', 'plaza', 'paseo', 'carretera'].includes(w)).join(' ');
  const x = k(a), y = k(b);
  return x.length >= 4 && x === y;
};

/** Un bar que se llama como la plaza en la que está no es la plaza, ni la estación de metro es el estadio. */
const TRADE = /^(restaurant|fast-food|cafe|bar|ice-cream|beer|bakery|shop|grocery|convenience|clothing-store|hairdresser|bank|pharmacy|commercial|car-repair|jewelry-store|shoe|furniture|alcohol-shop)$/;
const SIGHT = /^(Plaza|Atracción|Monumento|Edificio histórico|Patrimonio protegido|Lugar histórico|Castillo|Palacio|Catedral|Basílica|Iglesia|Lugar de culto|Estadio|Parque|Jardín|Mirador|Calle|Museo|Puente|Torre)$/;
const groupOf = (p: Place) => (TRADE.test(p.icon ?? '') ? 1 : /^(rail|bus)/.test(p.icon ?? '') ? 2 : SIGHT.test(p.kind ?? '') ? 3 : 0);

/** Fuentes que ponen el nombre pero no dicen qué es ni afinan el punto. */
const vague = (p: Place) => p.kind === 'Lugar' || p.id.startsWith('cc:');

/**
 * ¿Son la misma ficha dos resultados cercanos? Una ciudad no es la catedral que lleva su nombre, ni el bar que se llama
 * como ella; y que un nombre contenga a otro solo vale si el corto dice bastante («Casa Botines») o son del mismo tipo.
 */
function sameThing(a: Place, b: Place, d: number): boolean {
  // En otro alfabeto un sitio lleva dos nombres: el que se lee y el del cartel. Basta con que coincida uno
  if (a.local || b.local) return [a.name, a.local].some((n) => n && [b.name, b.local].some((m) => m && sameThing({ ...a, name: n, local: undefined }, { ...b, name: m, local: undefined }, d)));
  const x = fold(a.name) || a.name, y = fold(b.name) || b.name;
  if (PLACE_KINDS.has(a.kind ?? '') !== PLACE_KINDS.has(b.kind ?? '')) return false;
  const ga = groupOf(a), gb = groupOf(b);
  if (ga && gb && ga !== gb) return false;
  // Un aeropuerto ocupa kilómetros y cada fuente pone su punto donde quiere
  if (a.kind === 'Aeropuerto' && b.kind === 'Aeropuerto') return d < 4000;
  if (x === y && PLACE_KINDS.has(a.kind ?? '')) return d < 8000;
  if (x === y) return d < 150 || (d < 600 && sameAddress(a.address, b.address)) || (d < 400 && (vague(a) || vague(b)) && tokens(a.name).key.length > 1);
  const [s, l] = x.length < y.length ? [x, y] : [y, x];
  return d < 600 && s.length >= 4 && l.includes(s) && (a.kind === b.kind || tokens(s).key.length > 1) && (d < 150 || sameAddress(a.address, b.address));
}

/** Cómo encaja un sitio con lo escrito. */
interface Fit {
  p: Place; i: number; n: number; m: Match; more: number; here: boolean; inTown: boolean; dMe: number; dTail: number; named: boolean; almost: boolean; typed: boolean; alias?: string;
  /** palabras enteras: «Playarent» no es una playa */
  solid: boolean;
  /** la dirección es la del portal que se ha escrito */
  door?: boolean;
}
interface Scored {
  p: Place;
  s: number;
  f: Fit;
}
export interface Ranked { hits: Place[]; sure: boolean; why?: Doubt }

/**
 * Puntúa y ordena. `q` son las palabras buscadas; `tail` el sitio de la coletilla («de León»): lo que
 * está cerca de él da por buenas esas palabras aunque no estén en el nombre.
 */
export const rankAll = (q: Tokens, raw: string, lists: Place[][], near: LngLat | null, tails?: TailPlace | TailPlace[], addressLike = false): Place[] => ranked(q, raw, lists, near, tails, addressLike).hits;
/** Lo mismo, y además si el primero es de verdad lo que se ha pedido. */
export function ranked(q: Tokens, raw: string, lists: Place[][], near: LngLat | null, tails?: TailPlace | TailPlace[], addressLike = false): Ranked {
  const options = Array.isArray(tails) ? tails : tails ? [tails] : [];
  let tail: TailPlace | undefined = options[0];
  const tailWords = tail ? new Set([...tokens(tail.name).key, ...(tail.said ?? [])]) : null;
  const tailFree = tailWords ? { ...q, key: q.key.filter((w) => !tailWords.has(w)) } : null;
  const full = fold(raw), nums = q.nums, numbered = addressLike && nums.length > 0;
  // 1. Cómo encaja cada uno, y si está donde se ha dicho
  const fits: Fit[] = [];
  const raws = lists.flatMap((l) => l.map((p, i) => {
    const extra = [p.address ?? '', p.kind ?? '', p.tags?.brand ?? ''].join(' '), all = namesOf(p);
    const bestOf = (t: Tokens) => all.map((n) => match(t, n, extra)).reduce((a, b) => (b.score > a.score + 1e-6 || (b.exact && !a.exact) ? b : a));
    return { p, i, n: l.length, all, m: bestOf(q), m2: tailFree?.key.length ? bestOf(tailFree) : null };
  }));
  // Un aeropuerto o un parque natural son «de» una ciudad aunque estén a una hora
  const span = (t: TailPlace, p: Place) => Math.max(t.r ?? 6000, p.kind === 'Aeropuerto' ? 70000 : p.kind === 'Espacio natural' ? 40000 : 0);
  const isHere = (t: TailPlace, p: Place, d: number) => (t.wide ? !!t.inside?.(p.at) : d < Math.max(30000, span(t, p)) || !!t.inside?.(p.at));
  // «Plaza Mayor Salamanca»: ¿la ciudad o el distrito de Madrid? La que de verdad tiene una Plaza Mayor
  if (options.length > 1 && tailFree?.key.length) {
    const worth = (t: TailPlace) => Math.max(0, ...raws.map((x) => { const d = dist(t.at, x.p.at); return x.m2?.complete && isHere(t, x.p, d) ? (x.m2.exact ? 1 : 0.6) + 0.6 / (1 + d / (t.r ?? 6000)) + 0.5 * (x.p.imp ?? 0) : 0; }));
    const w = options.map((t, k) => worth(t) - k * 0.08);
    tail = options[w.indexOf(Math.max(...w))];
  }
  for (const { p, i, n, all, m: whole, m2 } of raws) {
    const dTail = tail ? dist(tail.at, p.at) : Infinity, here = !!tail && isHere(tail, p, dTail);
    let m = whole, inTown = true;
    const named = all.some((x) => fold(x) === full);
    // Cerca del sitio de la coletilla, basta con que encaje el resto
    if (m2 && here && m2.complete && (!m.complete || m2.score > m.score)) {
      // …pero «Moda Peña» en San Fernando de Henares no está «en Madrid»: se enseña diciendo a qué distancia queda
      // (si la dirección nombra otro municipio, tiene que estar bien dentro para darlo por bueno)
      if (!m.complete) inTown = tail!.wide || (!!tail!.inside?.(p.at) && PLACE_KINDS.has(p.kind ?? '')) || fold(p.address ?? '').endsWith(fold(tail!.name)) || dTail < span(tail!, p) * (p.address ? 0.7 : 1.1);
      m = { ...m2, exact: m.exact || (!!tail?.town && inTown && m2.exact), score: Math.max(m.score, m2.score * 0.97) };
    }
    if (m.score < 0.45 || (!m.complete && m.score < 0.55)) continue;
    // «Santiago Bernabéu» para el Estadio Santiago Bernabéu: lo único que sobra es la palabra que dice qué es
    const typed = m.complete && !m.exact && all.some((x) => typedAs(q, x, p.kind ?? '') || (!!tailFree && here && typedAs(tailFree, x, p.kind ?? '')));
    if (typed) m = { ...m, score: Math.max(m.score, 0.97) };
    // Solo encaja por otro de sus nombres (una sucursal «Mezquita-Córdoba» de «Sabor a España»): se dice cuál, o no se entiende por qué sale
    const w2 = m2 && here && m2.complete ? tailFree! : q, alias = all.length > 1 && m.complete && !match(w2, p.name, `${p.address ?? ''} ${p.kind ?? ''}`).complete ? all.slice(1).find((x) => match(w2, x).complete) : undefined;
    const almost = m.complete && !m.exact && all.some((x) => { const t = tokens(x).key; return t.length > q.key.length && q.key.every((w) => t.includes(w)) && t.every((w) => q.key.includes(w) || WHAT.has(w)); });
    fits.push({ p, i, n, m, here, inTown, almost, typed, alias, solid: (m2 && here ? m2 : m).score >= 0.97, dTail, dMe: near ? dist(near, p.at) : Infinity, named, more: Math.max(0, Math.min(...all.map((x) => tokens(x).key.length)) - q.key.length) });
  }
  // 2. «Mezquita de Córdoba»: ¿hay algo así en Córdoba?, ¿y es algo conocido? Si no lo es y aquí al lado hay un sitio que
  // se llama exactamente como se ha escrito («Cafetería Múnich», «Iglesia de San Sebastián»), la coletilla era su nombre
  const found = fits.some((x) => x.here && x.m.complete), generic = !!tailFree && tailFree.key.every((w) => COMMON.has(w));
  const famous = fits.some((x) => x.here && x.m.complete && (x.p.imp ?? 0) >= (generic ? 0.7 : 0.4));
  const local = !!tail && !!near && !tail.inside?.(near) && dist(tail.at, near) > 80000 && !famous;
  // «Playa de Bolonia», desde España, es la de Tarifa: en la Bolonia de Italia no hay ninguna playa. Solo con una población de otro país,
  // y si nada de lo que se llama así es famoso: la «Estatua de la Libertad» es la de Nueva York, no la de Pontevedra
  const star = fits.some((x) => x.m.exact && (x.p.imp ?? 0) >= 0.5), home = near && tail?.cc ? countryAt(near) : null, abroad = !star && !!home && home !== tail!.cc && !fits.some((x) => x.here && x.m.complete && x.solid);
  // «Karting GP de León»: si falta una sigla y solo hay un sitio que lleve las demás palabras en el nombre, es ese; con cien
  // peluquerías («M and P Peluqueros») no se sabe
  const like = fits.filter((x) => x.m.complete && x.m.missing.length < 2 && (x.here || x.dMe < 100000)), most = Math.max(0, ...like.map((x) => x.m.inName)), top = like.filter((x) => x.m.inName === most);
  const alone = top.length > 0 && top.every((x) => dist(x.p.at, top[0].p.at) < 500);
  const scored: (Scored & { near: boolean; own: boolean })[] = [];
  for (const fit of fits) {
      const { p, i, n, m, more, here, inTown, dMe, dTail, named, almost, typed, alias } = fit;
      const street = numbered ? { ...(tailFree?.key.length ? tailFree : q), key: (tailFree?.key.length ? tailFree : q).key.filter((w) => !/^\d+$/.test(w)) } : null;
      const atDoor = !!street?.key.length && !!p.address && doorOf(p.address) === nums[0] && match(street, p.address).complete;
      fit.door = atDoor || (numbered && ADDRESS_KINDS.has(p.kind ?? '') && [doorOf(p.name), doorOf(p.address ?? '')].includes(nums[0]) && !m.fuzzy);
      let s = m.score * 4 + (m.exact || typed ? 1.6 : almost && (p.imp ?? 0) >= 0.35 ? 1.9 : m.complete ? 0.9 : 0);
      if (named) s += 0.6;
      // Palabras de más en el nombre («Hostal Alhambra Suites» para «Alhambra») restan un poco
      if (!m.exact && !almost && !typed) s -= Math.min(0.5, more * 0.12);
      if (alias && alias !== p.local && (p.imp ?? 0) < 0.35) s -= 0.5;
      if (near) {
        // Por nombre, la cercanía ayuda a desempatar pero no gana a un nombre exacto lejano
        s += 0.9 / (1 + dMe / 15000) + 0.4 / (1 + dMe / 150000);
      }
      // Lo conocido (Wikipedia, según Nominatim o Wikidata) desempata nombres iguales: la Alhambra de Granada
      // antes que un bar «Alhambra» a dos calles. Con coletilla («Mezquita de Córdoba») solo cuenta cerca del
      // sitio nombrado; en direcciones no cuenta.
      // Casi cualquier pueblo está en cincuenta Wikipedias: eso no lo hace más conocido que la Alhambra
      // (ni a una estación de metro, más que el estadio que le da nombre)
      const fame = (p.imp ?? 0) * (typed ? 1 : p.kind === 'Ciudad' ? 0.9 : PLACE_KINDS.has(p.kind ?? '') ? 0.45 : /^(rail|bus)/.test(p.icon ?? '') ? 0.6 : 1);
      if (fame && !numbered && (!tail || here)) s += Math.min(1.6, fame * 2.4);
      // «… de Córdoba»: lejos de Córdoba casi no vale aunque el nombre encaje. Si el nombre completo es
      // exactamente lo escrito («Casa de Campo»), la coletilla era parte del nombre y no resta… salvo que lo
      // escrito sea una población de verdad: «Mezquita de Córdoba» no es un restaurante de Madrid.
      const own = m.exact && ((p.imp ?? 0) >= 0.35 || (local && named && dMe < 40000) || (abroad && named && (p.live?.cc ?? countryAt(p.at)) === home) || (!tail?.strong && !found));
      if (tail) {
        if (here) s += (inTown ? 0.7 : 0.3) + (tail.wide ? 0.4 : 0.8 / (1 + dTail / Math.max(5000, tail.r ?? 0)));
        else if (own) s += local && dMe < 40000 ? 1.4 : (p.imp ?? 0) >= 0.35 && tail.strong ? -0.4 : 0;
        else s += (tail.town ? (tail.strong || found ? -3 : -2.6) : -1.2) + 2.4 / (1 + dTail / 40000);
      }
      // Una población que se llama así, si es de por aquí o muy conocida: la Alhambra de California puede esperar
      if (PLACE_KINDS.has(p.kind ?? '') && (m.exact || (m.complete && m.fuzzy && !more))) s += dMe < 60000 || tail || (p.imp ?? 0) >= 0.85 ? 0.8 : p.kind === 'Ciudad' && dMe < 1.2e6 ? 0.6 : dMe < 1.2e6 ? 0.4 : -1;
      if (m.exact && p.src?.includes('osm')) s += 0.3;
      // El número de portal solo cuenta en direcciones (no en «Expendeduría número 1»)
      if (nums.length && ADDRESS_KINDS.has(p.kind ?? '') && new RegExp(`(^|\\D)${nums[nums.length - 1]}(\\D|$)`).test(p.name)) s += 1.2;
      if (addressLike && p.kind === 'Dirección') s += 0.8;
      else if (atDoor) s += 1.4;
      // Sin callejero a mano, lo que mejor sitúa el portal es lo que hay en esa misma calle con el número más parecido
      else if (street?.key.length && p.address && match(street, p.address).complete) s += 0.4 + 1 / (1 + Math.abs(+(doorOf(p.address) ?? 999) - +nums[0]) / 6);
      // La fuente: el orden que da cada buscador y, en los datos abiertos, su confianza
      s += 0.5 * (1 - i / Math.max(8, n));
      if (p.src?.includes('overture')) s += ((p.conf ?? 0.5) - 0.65) * 1.2;
      else if (p.live) s += ((p.conf ?? 0.5) - 0.6) * 0.9;
      // Lo que ha cerrado se enseña, porque es lo que se ha buscado, pero detrás de lo abierto
      if (p.live?.state === 'cerrado') s -= 1.6;
      if (m.fuzzy) s -= 0.25;
      // Lo que se presenta como «es esto»: están todas las palabras (también las siglas) y, si ha habido que adivinar
      // una o corregir erratas, es de por aquí o conocido. Lo demás se enseña como parecido.
      const known = (p.imp ?? 0) >= 0.35 || here || dMe < 100000;
      const missed = m.missing.length > 0 && !(alone && known && m.missing.length < 2 && m.inName === most);
      // «Gran Vía 1»: un hotel en otra calle con un 1 no es esa dirección; el que está justo en ese portal, sí
      const what = tailFree?.key.length ? tailFree : q, door = !numbered || ADDRESS_KINDS.has(p.kind ?? '') || atDoor || match(what, p.name).missing.length === 0;
      const sure = (m.complete || atDoor) && door && !missed && (known || !(m.fuzzy || m.guess));
      scored.push({ p: { ...p, ...(alias && alias !== p.local ? { as: alias } : {}), quality: p.found && !p.found.ok ? 'partial' : m.exact ? 'exact' : sure ? 'complete' : 'partial' }, s: sure || m.exact ? s : s - 0.4, near: here && inTown, own, f: fit });
  }
  // Coincidencia geográfica: con una población escrita, lo que está lejos de ella no es «exacto»
  if (tail?.town)
    for (const x of scored)
      if (!x.near && !x.own && (tail.strong || found) && !PLACE_KINDS.has(x.p.kind ?? '')) x.p = { ...x.p, quality: 'partial', away: { town: tail.name, km: tail.wide ? 0 : Math.round(dist(tail.at, x.p.at) / 1000) } };
  scored.sort((a, b) => b.s - a.s);
  // Duplicados: el mismo objeto, o el mismo nombre a menos de 150 m (dos sucursales separadas siguen siendo dos)
  const out: Scored[] = [];
  for (const x of scored) {
    const twin = out.findIndex((o) => {
      if (o.p.id === x.p.id || (o.p.osm && o.p.osm === x.p.osm)) return true;
      const d = dist(o.p.at, x.p.at);
      return d < 8000 && sameThing(o.p, x.p, d);
    });
    if (twin >= 0) out[twin] = { p: { ...merge(out[twin].p, x.p), quality: out[twin].p.quality, away: out[twin].p.away }, s: out[twin].s, f: out[twin].f };
    else out.push(x);
  }
  // Primero lo que encaja del todo; lo parcial, después y marcado
  const good = out.filter((x) => x.p.quality !== 'partial'), part = out.filter((x) => x.p.quality === 'partial');
  return { hits: [...good.slice(0, 20), ...part.slice(0, good.length ? 6 : 12)].map((x) => x.p), ...verdict(good, part, tail, numbered, found) };
}

/** A más de esto, dos fichas con el mismo nombre son dos sitios; las de un parque o un aeropuerto, no. */
const apartFrom = (p: Place) => (/^(Parque|Espacio natural|Aeropuerto|Reserva|Isla|Lago|Playa|Yacimiento|Sierra|Bosque)/.test(p.kind ?? '') ? 6000 : PLACE_KINDS.has(p.kind ?? '') ? 5000 : 350);
/**
 * ¿Es el primero lo que se ha pedido? Hace falta que encaje entero, sin adivinar ni corregir, que esté donde toca y que no haya otro
 * igual de bueno en otra parte. Con dos «Arlequino» en la misma ciudad no se sabe cuál es, y se dice.
 */
function verdict(good: Scored[], part: Scored[], tail: TailPlace | undefined, numbered: boolean, found: boolean): { sure: boolean; why?: Doubt } {
  const a = good[0];
  if (!a) return part[0] ? { sure: false, why: part[0].p.away ? 'lejos' : numbered && ADDRESS_KINDS.has(part[0].p.kind ?? '') ? 'portal' : 'parecido' } : { sure: false };
  if (a.p.away) return { sure: false, why: 'lejos' };
  const no = (why: Doubt) => ({ sure: false, why }), fame = (x: Scored) => x.p.imp ?? 0, whole = (x: Scored) => (x.f.m.exact || x.f.typed) && !x.f.m.guess && !x.f.m.fuzzy;
  const placed = tail ? a.f.here && a.f.inTown : true, close = a.f.dMe < 60000;
  if (numbered && !a.f.door) return no('portal');
  // Un nombre con palabras de más, o que solo encaja contando la dirección, vale si es de aquí o conocido y no se ha corregido nada
  const m = a.f.m, slip = m.fuzzy && !m.guess && m.score > 0.9 && (fame(a) >= 0.35 || (close && a.f.more === 0));
  if (!whole(a) && !a.f.door && ((m.fuzzy && !slip) || m.guess || m.missing.length > 0 || !(fame(a) >= 0.35 || (tail ? placed : close)))) return no('parecido');
  // «Brauhaus Sion» está en Colonia: si en Sion no hay nada así, la población era parte del nombre
  if (tail?.strong && !placed && fame(a) < 0.35 && !(a.f.named && !found)) return no('lejos');
  const gap = apartFrom(a.p), rival = good.slice(1).find((b) => {
    if (b.p.away || dist(a.p.at, b.p.at) < Math.max(gap, apartFrom(b.p))) return false;
    // Tiene que encajar tan bien como el primero
    if (numbered ? !b.f.door : whole(a) ? !whole(b) : b.f.m.fuzzy || b.f.m.guess || b.f.m.missing.length > 0) return false;
    if (tail && placed && !(b.f.here && b.f.inTown)) return false;
    // El conocido, o el que está al lado cuando el otro queda muy lejos
    if (fame(a) >= 0.35 && fame(a) - fame(b) >= 0.2) return false;
    if (!tail && close && b.f.dMe > 4 * Math.max(a.f.dMe, 8000)) return false;
    // Se llama así, y el otro solo es conocido también por ese nombre
    return !(whole(a) && !a.f.alias && b.f.alias);
  });
  return rival ? no('varios') : { sure: true };
}

const townPlace = (t: Town): Place => ({ id: `town:${t.cc}:${Math.round(t.at[0] * 1000)}:${Math.round(t.at[1] * 1000)}`, name: t.name, kind: t.pop >= 50000 ? 'Ciudad' : 'Municipio', icon: t.pop >= 50000 ? 'city' : 'town', at: t.at, address: t.cc === 'ES' ? undefined : countryName(t.cc), ...(t.alt ? { tags: { alt_name: t.alt.join('|') } } : {}), src: ['atlas'], imp: Math.min(1, Math.log10(1 + t.links) / 2.1) });

// --- fuentes -----------------------------------------------------------------------------------------------

/** Lo que se espera a Photon cuando los demás ya han contestado, ms: en las pruebas, 95 de cada 100 respuestas suyas llegan antes. */
const PATIENCE = 2500;
/** Pide algo a un servidor, salvo que lleve un rato sin contestar: esperar siete segundos a quien no va a responder no ayuda a nadie. */
const from = (env: Env): Env['get'] => (url, o) => (env.resting?.(new URL(url).hostname) ? Promise.reject(Object.assign(new Error('descansando'), { kind: 'resting' })) : env.get(url, o));
/** Espera a `p`, pero no más de `ms`. */
const within = (p: Promise<unknown>, ms: number) => new Promise<void>((ok) => { const t = setTimeout(ok, Math.max(0, ms)); void p.finally(() => { clearTimeout(t); ok(); }); });

function photon(env: Env, text: string, bias: LngLat | null, scale: number, signal?: AbortSignal, extra = '') {
  const b = bias ? `&lat=${bias[1].toFixed(3)}&lon=${bias[0].toFixed(3)}&location_bias_scale=${scale}` : '';
  return from(env)(`${PHOTON}/api/?q=${encodeURIComponent(text)}&limit=10${b}${extra}`, { signal, timeout: 7000 }).then(fromPhoton);
}

function carto(env: Env, text: string, near: LngLat | null, signal?: AbortSignal): Promise<Place[]> {
  const u = `${CARTO}/candidates?q=${encodeURIComponent(text)}&limit=6`;
  const prov = near && env.provinceAt ? env.provinceAt(near) : null;
  const get = from(env), asks = [get(u, { signal, timeout: 7000 }).then(fromCartoCiudad)];
  if (prov) asks.push(get(`${u}&provincia_filter=${encodeURIComponent(prov.name)}`, { signal, timeout: 7000 }).then(fromCartoCiudad));
  return Promise.all(asks.map((a) => a.catch(() => [] as Place[]))).then((l) => l.flat());
}

async function nominatim(env: Env, text: string, near: LngLat | null, signal?: AbortSignal, limit = 8, ccs: string[] = []): Promise<Place[]> {
  await env.nominatimTurn?.(signal);
  const box = near ? `&viewbox=${near[0] - 0.6},${near[1] + 0.5},${near[0] + 0.6},${near[1] - 0.5}` : '';
  return fromNominatim(await from(env)(`${NOMINATIM}/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=${limit}&addressdetails=1&extratags=1&accept-language=es${ccs.length ? `&countrycodes=${ccs.join(',').toLowerCase()}` : ''}${box}`, { signal, timeout: 10000 }));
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

/** Lo que se sabe sin red de poblaciones, regiones y países. */
export const geoOf = (towns: Gazetteer | null): Geo => ({ towns, country: countryNamed, countryName, region: (n) => regionNamed(n) ?? towns?.regions?.named(n)[0] ?? null });
/** Lo escrito, ya entendido: un tipo de sitio (y dónde), una dirección o un nombre. Lo mismo para el buscador, la voz y los enlaces. */
export async function understand(text: string, near: LngLat | null, load: () => Promise<Gazetteer | null>): Promise<Intent> {
  const home = near ? countriesAround(near, 3000, 1)[0] ?? 'ES' : 'ES';
  return settle(parseIntent(text), near, home, geoOf(await load().catch(() => null)));
}

const STREET = ['calle', 'avenida', 'plaza', 'paseo', 'carretera', 'camino', 'ronda', 'travesia', 'glorieta', 'rue', 'rua', 'via', 'street', 'road', 'avenue', 'boulevard', 'strasse', 'straße', 'poligono', 'urbanizacion'];

/**
 * Busca y va avisando con lo que hay (`onProgress`) según contestan las fuentes. Devuelve el último estado.
 * Cancela con `opts.signal`.
 */
export async function runSearch(env: Env, text: string, opts: SearchOpts, onProgress?: (p: Progress) => void): Promise<Progress> {
  const { signal, near } = opts;
  const at0 = parseCoords(text);
  if (at0) {
    const p: Progress = { intent: { raw: text, kind: 'name', text }, hits: [{ id: `pt:${at0.join()}`, name: `${at0[1].toFixed(5)}, ${at0[0].toFixed(5)}`, kind: 'Coordenadas', icon: 'marker', at: at0, quality: 'exact' }], pending: [], failed: [], done: true, sure: true };
    onProgress?.(p);
    return p;
  }
  const here = near ? countriesAround(near, 3000, 2) : [], home = here[0] ?? 'ES';
  // El nomenclátor de la app sabe sin preguntar a nadie si se ha escrito una población
  const towns = env.towns ? await env.towns().catch(() => null) : null;
  // «Farmacias León» son las de León, «Farmacia Gran» es una farmacia y «cargadores en Francia», todo un país
  const intent = settle(parseIntent(text), near, home, geoOf(towns));
  const q = tokens(intent.kind === 'name' ? intent.text : text);
  const lists: Place[][] = [];
  const pending = new Set<string>(), failed: string[] = [], filled = new Map<string, Place>();
  const online = env.online();
  const addressLike = /\d/.test(text) || q.key.some((w) => STREET.includes(w));
  // «Plaza Mayor Salamanca» puede ser una calle o un sitio con ese nombre: se busca de las dos maneras
  const named = !/\d/.test(text);

  const last = towns && intent.kind !== 'postcode' ? towns.tail(intent.text, near, home) : null;
  // «Calle Toledo», «Plaza de Salamanca»: la ciudad es el nombre de la calle, no dónde está
  const whole = last && !tokens(last.head).key.every((w) => STREET.includes(w)) ? last : null;
  const written: Tail | null = whole ?? (towns && intent.kind === 'name' && !addressLike ? towns.unfinished(intent.text, near) : null);
  let tail: TailPlace | undefined = written ? { name: written.town.name, at: written.town.at, cc: written.town.cc, town: true, strong: !!whole && (!!written.country || written.town.pop >= 5000 || written.town.links >= 80) } : undefined;
  const area = written?.town.whole;
  if (tail && area) {
    tail.wide = true;
    // El recuadro de una región coge un trozo del país de al lado
    tail.inside = (at) => inRegion(area, at) && (countryAt(at) ?? area.cc) === area.cc;
  } else if (tail?.cc === 'ES' && env.provinceAt) {
    const pr = env.provinceAt(tail.at);
    if (pr && fold(pr.name).split(' ').includes(fold(tail.name).split(' ')[0])) tail.inside = (at) => env.provinceAt!(at)?.name === pr.name;
  }

  if (tail && written) { const h = new Set(tokens(written.head).key); tail.r = area ? 0 : reachOf(written.town.pop); tail.said = q.key.filter((w) => !h.has(w)); }
  // Dos poblaciones con ese nombre (la ciudad y un distrito, Córdoba de aquí y la argentina): se miran las dos
  const second = tail && whole && !whole.country && !area ? towns!.other(whole.town, near, home) : null;
  const twin: TailPlace | undefined = second ? { said: tail!.said, name: second.name, at: second.at, cc: second.cc, town: true, strong: tail!.strong, r: reachOf(second.pop) } : undefined;
  const tails = () => (tail && twin && tail.cc && fold(twin.name) === fold(tail.name) ? [tail, twin] : tail);

  // Al terminar, quien sigue sin contestar cuenta como que ha fallado (si contesta más tarde, lo suyo se añade)
  const t0 = Date.now();
  let over = false;
  const state = (done: boolean): Progress => {
    const r = ranked(q, intent.text, lists, near, tails(), addressLike);
    return {
      intent, pending: done ? [] : [...pending], failed: [...new Set(done ? [...failed, ...pending] : failed)], place: tail, done, sure: r.sure, ...(r.why ? { why: r.why } : {}),
      hits: r.hits.map((p) => { const f = filled.get(p.id); return f ? { ...p, address: betterAddress(f.address, p.address), tags: { ...(f.tags ?? {}), ...(p.tags ?? {}) }, osm: f.osm ?? p.osm, live: { ...f.live!, ...(p.live ?? {}), date: f.live!.date } } : p; }),
    };
  };
  const emit = () => !signal?.aborted && onProgress?.(state(over));
  const finish = () => { over = true; return state(true); };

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
  // Poblaciones que se llaman como lo escrito («Valsalobre, Cuenca»), sin preguntar a nadie
  const townHits = (l: Town[]) => { if (l.length) lists.push(l.slice(0, 4).map(townPlace)); };
  if (towns && intent.kind === 'name' && !addressLike)
    townHits(tail && written ? towns.named(written.head).filter((t) => (tail!.inside ? tail!.inside(t.at) : dist(t.at, tail!.at) < 60000)) : towns.named(intent.text).sort((a, b) => b.pop + b.links * 3000 - a.pop - a.links * 3000));
  /** Paquetes de lugares. Si falta el de un país, se dice en `noPack` y se tira de las demás fuentes. */
  const noPack = new Set<string>();
  const packs = (t: Tokens, ccs: string[], at: LngLat | null, radius?: number) =>
    ask('lugares', async () => {
      const r = await env.atlas!.byName(t, { ccs, at, radius, signal });
      for (const c of r.missing) noPack.add(c);
      return r.places;
    });
  /**
   * Lo más conocido del mundo y los aeropuertos: «Parque nacional Sangay» o «SVG» desde cualquier sitio, aunque no haya
   * paquete de ese país. Solo lo que encaja del todo, para no llenar de catedrales lejanas la búsqueda de una de aquí.
   */
  const odd = q.key.filter((w) => !COMMON.has(w) && w.length >= 3);
  const fits = (t: Tokens, p: Place) => { const l = namesOf(p).map((n) => match(t, n)); return l.some((m) => m.exact) || ((t.key.length > 1 || odd[0]?.length >= 5) && l.some((m) => m.complete)); };
  const world = () => ask('lugares', async () => {
    const own = new Set([...here, tail?.cc, home]);
    const [a, b] = await Promise.all([
      odd.length ? env.atlas!.byName(q, { ccs: ['ZZ'], at: near, signal, limit: 30 }) : null,
      // «aeropuerto de Londres»: los datos dicen «London», pero se sabe dónde está
      tail && written ? env.atlas!.byName(tokens(written.head), { ccs: ['ZZ'], at: tail.at, radius: 70000, signal, limit: 30 }) : null,
    ]);
    const l = (a?.places ?? []).filter((p) => fits(q, p)), far = (b?.places ?? []).filter((p) => dist(p.at, tail!.at) < 70000 && namesOf(p).some((n) => match(tokens(written!.head), n).complete)).sort((x, y) => (y.imp ?? 0) - (x.imp ?? 0));
    return [...l.slice(0, 10), ...far.filter((p) => !l.some((x) => x.id === p.id)).slice(0, 10)].filter((p) => { const c = countryAt(p.at); return !c || !own.has(c) || noPack.has(c) || p.kind === 'Aeropuerto'; });
  });
  /**
   * Un sitio de cualquier parte del mundo: se mira en qué países hay sitios con todas esas palabras en el nombre y se abren los
   * paquetes de los más probables. Así «Lion Crep» o «Kinderdijk» salen desde España sin depender de ningún buscador ajeno.
   */
  let likely: string[] = [];
  const abroad = async () => {
    const w = await env.words!().catch(() => null);
    if (!w || signal?.aborted) return;
    const l = await w.countries(q.key, new Set([...here, home, 'ZZ', ...(tail?.cc ? [tail.cc] : [])]), signal).catch(() => []);
    const best = l.filter((c) => c.hits === l[0].hits).slice(0, 5);
    likely = best.map((c) => c.cc);
    await Promise.all(best.map((c) => ask('mundo', async () => (await env.atlas!.byName(q, { ccs: [c.cc], at: null, signal, limit: 30 })).places.filter((p) => fits(q, p)).slice(0, 10))));
  };
  /** Dirección, teléfono y horario de los primeros resultados: el índice de nombres solo trae lo justo. */
  const fill = async () => {
    if (!env.atlas) return;
    const l = state(false).hits.filter((p) => p.live?.ref && !p.tags?.['atajo:cat'] && !filled.has(p.id) && (p.id.startsWith('lp:') || !hasDoor(p.address))).slice(0, 8);
    await Promise.all(l.map(async (p) => { const f = await env.atlas!.full(p, signal).catch(() => null); if (f) filled.set(p.id, f); }));
    if (l.length) emit();
  };
  const hasComplete = () => rankAll(q, intent.text, lists, near, tails(), addressLike).some((p) => p.quality !== 'partial');

  if (!online) {
    const l: Promise<unknown>[] = [];
    if (env.offline) l.push(ask('offline', () => env.offline!.search(intent.text, near)));
    if (env.atlas) { if (tail) l.push(packs(tokens(written!.head), [tail.cc!], tail.at)); l.push(packs(q, here.length ? here : [home], near)); }
    if (env.known) l.push(ask('propios', () => env.known!(q)));
    await Promise.all(l);
    if (!lists.flat().length) failed.push('red');
    else await fill();
    return state(true);
  }

  // 1. En paralelo: lo que se sabe del sitio y los buscadores
  const inSpain = home === 'ES' || tail?.cc === 'ES';
  const first: Promise<unknown>[] = [];
  /** Photon va aparte: es de otros, y hay días en que no contesta */
  const slow: Promise<unknown>[] = [ask('osm', () => photon(env, intent.text, near ?? tail?.at ?? null, 0.3, signal))];
  if (env.offline) first.push(ask('offline', () => env.offline!.search(intent.text, near)));
  if (env.known && intent.kind === 'name') first.push(ask('propios', () => env.known!(q)));
  if ((addressLike || intent.kind === 'postcode') && inSpain) first.push(ask('cartociudad', () => carto(env, intent.text, near, signal)));
  if (addressLike) for (const cc of new Set([tail?.cc, home])) { const g = cc ? officialGeocoder(cc) : null; if (g) first.push(ask('oficial', () => g(from(env), intent.text, tail?.at ?? near, signal))); }
  if (env.atlas && intent.kind !== 'postcode') {
    first.push(packs(q, [...new Set([...here, tail?.cc, home].filter((x): x is string => !!x))].slice(0, 3), near ?? tail?.at ?? null));
    if (tail && written && named) for (const t of twin ? [tail, twin] : [tail]) first.push(packs(tokens(written.head), [t.cc!], t.at, 15000));
  } else if (near && env.index) first.push(ask('overture', () => openIndex(env, q, near, 30000, intent.category, signal)));
  if (env.atlas && intent.kind === 'name' && !addressLike) first.push(world());
  if (tail && named) {
    for (const t of twin ? [tail, twin] : [tail]) slow.push(ask('osm', () => photon(env, written!.head, t.at, 0.6, signal)));
    // El callejero oficial también tiene lugares con nombre: «Karting Gp León (Villaturiel)»
    if (tail.cc === 'ES' && intent.kind === 'name') first.push(ask('cartociudad', () => carto(env, `${written!.head} ${tail!.name}`, tail!.at, signal)));
  }
  // La coletilla que no está en el nomenclátor (una aldea, un barrio): se pregunta
  const candidates = tail ? [] : intent.tail ? [{ ...intent.tail, towns: false }] : towns ? [] : (intent.bare ?? []).map((b) => ({ ...b, towns: true }));
  if (candidates.length) {
    slow.push(
      (async () => {
        for (const c of candidates) {
          const p = await placeNamed(env, c.name, near, signal, c.towns);
          if (!p) continue;
          tail = p;
          emit();
          await Promise.all([
            ask('osm', () => photon(env, c.head, p.at, 0.6, signal)),
            env.atlas ? packs(tokens(c.head), countriesAround(p.at, 3000, 1), p.at, 15000) : env.index ? ask('overture', () => openIndex(env, tokens(c.head), p.at, 25000, intent.category, signal)) : null,
            !addressLike && intent.kind === 'name' && inSpain ? ask('cartociudad', () => carto(env, `${c.head} ${p.name}`, p.at, signal)) : null,
          ]);
          return;
        }
      })(),
    );
  }
  // Los detalles de lo primero que haya, sin esperar a los demás
  const early = Promise.race([...first, ...slow].map((p) => p.then(() => (hasComplete() ? fill() : undefined), () => {}))).catch(() => {});
  const late = Promise.all(slow.map((p) => p.catch(() => {})));
  await Promise.all(first.map((p) => p.catch(() => {})));
  await within(late, PATIENCE - (Date.now() - t0));
  await early;
  if (signal?.aborted) return state(true);

  // Una errata en el nombre del pueblo («Borx, Toledo»)
  if (towns && intent.kind === 'name' && !addressLike && !state(false).hits.some((p) => p.quality === 'exact')) townHits(tail && written ? towns.like(written.head, tail.cc!, (at) => (tail!.inside ? tail!.inside(at) : dist(at, tail!.at) < 60000)) : near ? towns.like(intent.text, home, (at) => dist(at, near) < 250000) : []);

  // 2. Si nada encaja del todo, o Photon no ha contestado: variantes, más radio, el callejero oficial
  // y Nominatim (que tiene lo de OpenStreetMap aunque Photon esté caído)
  const photonDown = failed.includes('osm') || pending.has('osm');
  const far = opts.deep && env.atlas && env.words && intent.kind === 'name' && !addressLike && !written?.country && !state(false).sure ? abroad().catch((e) => { if (signal?.aborted) throw e; }) : null;
  if (!hasComplete() || (photonDown && !(env.atlas && !noPack.size && !addressLike))) {
    const second: Promise<unknown>[] = [];
    const head = tail ? (written?.head ?? intent.tail?.head ?? intent.bare?.find((b) => fold(tail!.name).includes(b.name))?.head ?? intent.text) : intent.text;
    if (!photonDown) for (const v of variants(head).slice(1)) second.push(ask('osm', () => photon(env, v, tail?.at ?? near, 0.4, signal)));
    const at = tail?.at ?? near;
    if (at && env.index && !hasComplete() && (!env.atlas || noPack.has('ES')) && inSpain) second.push(ask('overture', () => openIndex(env, q, at, 80000, undefined, signal)));
    if (opts.deep || photonDown) {
      if (!addressLike && inSpain) second.push(ask('cartociudad', () => carto(env, head, at, signal)));
      const ccs = [...new Set([tail?.cc, ...here].filter((x): x is string => !!x))];
      second.push(ask('nominatim', () => nominatim(env, tail ? `${head} ${tail.name}` : intent.text, at, signal, 8, tail ? ccs.slice(0, 1) : ccs)));
      // Un nombre suelto («Alhambra», «Torre Eiffel») puede ser algo conocido lejos de aquí: además de lo
      // cercano, lo más conocido del mundo (Nominatim lo ordena por importancia). Va después, en su turno.
      if (!tail && !addressLike && intent.kind === 'name' && q.key.length <= 4) second.push(ask('nominatim', () => nominatim(env, intent.text, null, signal, 5)));
    }
    await Promise.all(second);
    if (signal?.aborted) return state(true);
  }
  if (far) { await far; if (signal?.aborted) return state(true); }

  // Ni en los paquetes ni en los buscadores: se pregunta a otras fuentes que lo permiten, y solo se da por bueno lo comprobado
  const sofar = state(false);
  if (opts.deep && intent.kind === 'name' && !addressLike && !sofar.sure && sofar.why !== 'varios') {
    const l = await ask('descubrir', () => discover(env, tail && written ? written.head : intent.text, { near, tail, ccs: [...here, ...likely.slice(0, 3)], signal }));
    if (signal?.aborted) return state(true);
    if (l.length) env.found?.(l);
  }

  // 3. Último recurso, solo a fondo y donde no hay paquete de lugares: nombres que contienen la palabra
  const at = tail?.at ?? near;
  if (opts.deep && at && !hasComplete() && (!env.atlas || noPack.size)) await ask('overpass', () => overpassName(env, q, at, signal));
  // Con algo que encaja, ya está; sin nada, sí merece la pena esperar a quien falte
  if (!hasComplete()) await late;
  await fill().catch(() => {});
  return finish();
}
