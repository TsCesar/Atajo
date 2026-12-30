import type { Place } from '../types.ts';
import { READS_IN } from '../i18n/index.ts';
import { otherNames, type OtherNames } from './names.ts';
import { FOREIGN, type Context } from './tongues.ts';
import type { LngLat } from '../util/geo.ts';
import { dist } from '../util/geo.ts';
import { appCategoryOfPlace } from './categories.ts';
import { typeOf } from './words.ts';
import { kindAlone, parseIntent, settle, type Geo, type Intent, type Where } from './intent.ts';
import { withHamlet } from './hamlet.ts';
import { inRegion, regionNamed } from './regions.ts';
import { OpenIndex, toPlace as openToPlace } from './openindex.ts';
import { describe } from '../api/kinds.ts';
import { fromCartoCiudad, fromNominatim, fromPhoton, parseCoords } from './parse.ts';
import { edits, fold, isNature, isTypeWord, match, minor, sameKind, sound, STOP, tokens, variants, wordScore, type Match, type Tokens, typedAs } from './text.ts';
import type { AtlasMuni, AtlasSet } from '../atlas/set.ts';
import type { WorldWords } from '../atlas/worldwords.ts';
import type { Gazetteer, Tail, Town } from './gazetteer.ts';
import { countriesAround, countryAbroad, countryAt, countryName, countryNamed } from '../api/world.ts';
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
  atlas?: (Pick<AtlasSet, 'byName' | 'full'> & Partial<Pick<AtlasSet, 'munis' | 'like'>>) | null;
  /** en qué países hay sitios con cada palabra: para encontrar uno de cualquier parte del mundo */
  words?: () => Promise<(Pick<WorldWords, 'countries'> & Partial<Pick<WorldWords, 'weights'>>) | null>;
  /** sitios recuperados en búsquedas anteriores, que no están en ningún paquete (state/found.ts) */
  known?: (q: Tokens) => Promise<Place[]>;
  /** se acaban de recuperar estos: para guardarlos con su origen, o dejarlos por confirmar */
  found?: (l: Place[]) => unknown;
  /** nomenclátor de la app: reconoce poblaciones sin red */
  towns?: () => Promise<Gazetteer | null>;
  /** cómo se llaman las ciudades y las regiones en los demás idiomas */
  names?: () => Promise<OtherNames | null>;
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
export type Doubt = 'varios' | 'parecido' | 'portal' | 'lejos' | 'fuera';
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
  /** la población se ha supuesto: se ha terminado de escribir («Gran» → Granollers) o corregido («Brastegi» → Berástegui) */
  guess?: boolean;
  /** se ha dicho la población y además su país («León, México») */
  land?: boolean;
  /** solo se ha dicho la primera parte de su nombre («Pozuelo»): puede no ser ella */
  short?: boolean;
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
    // En otro alfabeto, el nombre que se puede leer, lo traiga quien lo traiga
    ...(!first.local && other.local ? { name: other.name, local: other.local } : {}),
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
/** Las de las que hay varias en cualquier pueblo: con el tipo y la población no se sabe cuál. */
const MANY = new Set('iglesia parroquia ermita capilla bar cafe cafeteria restaurante hotel hostal pension farmacia tienda parque jardin calle avenida colegio instituto clinica taller supermercado casa edificio puente fuente monumento pizzeria cerveceria panaderia peluqueria libreria optica banco'.split(' '));
/** Enlaces de otras lenguas y adjetivos que casi cualquier nombre puede llevar o no: «Biblioteca (Pública) Municipal». */
const LINK = new Set('le im am an bei zu zum zur von vom di da do dos das della delle dei degli in on at by upon sous sur aux au il lo gli het een op te ten ter den og sobre bajo junto municipal publico publica nacional internacional national international provincial comarcal regional privado privada family familiar grupo group club shop store'.split(' '));
/** El nombre del país donde está: «Biblioteca Nacional de España», en España, es la Biblioteca Nacional. */
function landOf(p: Place): Set<string> {
  const cc = p.live?.cc && p.live.cc !== 'ZZ' ? p.live.cc : countryAt(p.at);
  return new Set(cc ? tokens(countryName(cc)).all : []);
}
/** ¿Dice esa palabra qué es (monumento, tipo de local o de oficio), y no cuál? */
const kinds = new Map<string, boolean>();
function kindWord(w: string): boolean {
  let k = kinds.get(w);
  if (k === undefined) { k = WHAT.has(w) || (isTypeWord(w) && !isNature(w)) || !!typeOf(w); if (kinds.size > 20000) kinds.clear(); kinds.set(w, k); }
  return k;
}
/** Fichas que no dicen a qué se dedican. */
const PLAIN_KIND = /^(Lugar|Oficina|Empresa|Empresa y servicios|Servicio|Tienda|Edificio)$/;
/**
 * Lo que el nombre dice y nadie ha pedido, quitando lo que no lo hace otro sitio: qué es («Hotel», «Clínica dental»), en qué
 * población está («Karting GP León (Villaturiel)») y los enlaces.
 */
function extraWords(m: Match, name: string, p: Place, kind: Set<string>): string[] {
  if (!m.spare.length) return [];
  const parts = (p.address ?? '').split(','), town = new Set<string>();
  // …salvo que de la población se haya dicho solo un trozo: «gare de Sous le Bois» no es la de Les Pavillons-sous-Bois
  for (const x of [p.town ?? '', ...(parts.length > 1 ? parts.slice(1) : /\d/.test(parts[0]) ? [] : parts)]) { const t = tokens(x).all; if (t.every((w) => m.spare.includes(w) || STOP.has(w) || LINK.has(w))) for (const w of t) town.add(w); }
  // Lo que va entre paréntesis explica el nombre: «Centro de Atención a las Adicciones (CAD) de Latina»
  const aside = /\(/.test(name) ? new Set([...name.matchAll(/\(([^)]*)\)?/g)].flatMap((x) => tokens(x[1]).all)) : null;
  const left = m.spare.filter((w) => !kindWord(w) && !(isNature(w) && sameKind(w, p.kind ?? '')) && !LINK.has(w) && !kind.has(w) && !town.has(w) && !aside?.has(w));
  if (!left.length) return left;
  const land = landOf(p);
  return left.filter((w) => !land.has(w));
}
/** Portal de una dirección: el primer número que va detrás de la calle («C/ Gran Vía, 40, 6º1» es el 40). */
const doorOf = (a: string) => fold(a).match(/(?:^| )(\d+)(?= |$|[a-z])/)?.[1];
/** Otros nombres del mismo sitio («Mezquita-Catedral de Córdoba» también es «Mezquita de Córdoba»). */
const namesOf = (p: Place) => [p.name, ...(p.tags?.alt_name ? p.tags.alt_name.split('|') : [])];

/** Calle y número iguales («C/ Cardenal Landázuri, 2» y «Calle Cardenal Landazuri 2»). */
const sameAddress = (a?: string, b?: string) => {
  // Con solo el pueblo no hay dirección que comparar: la hípica y el castillo de Loarre están los dos en «Loarre»
  if (!a || !b || !/[\d,]/.test(a) || !/[\d,]/.test(b)) return false;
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

/** El portal, delante o detrás: «calle general alvarez de castro 1» → 1; «16bis rue d etigny» → 16; «calle 8 de marzo», ninguno. */
const portalOf = (s: string) => s.match(/^(\d+) ?(?:bis|ter|quater|[a-z])? /)?.[1] ?? s.match(/ (\d+)(?: ?(?:bis|ter|dup|acc ?[a-z]?|[a-z]))?$/)?.[1];
/**
 * ¿Son la misma ficha dos resultados cercanos? Una ciudad no es la catedral que lleva su nombre, ni el bar que se llama
 * como ella; y que un nombre contenga a otro solo vale si el corto dice bastante («Casa Botines») o son del mismo tipo.
 */
function sameThing(a: Place, b: Place, d: number): boolean {
  // En otro alfabeto un sitio lleva dos nombres: el que se lee y el del cartel. Basta con que coincida uno
  if (a.local || b.local) return [a.name, a.local].some((n) => n && [b.name, b.local].some((m) => m && sameThing({ ...a, name: n, local: undefined }, { ...b, name: m, local: undefined }, d)));
  const x = fold(a.name) || a.name, y = fold(b.name) || b.name;
  if (PLACE_KINDS.has(a.kind ?? '') !== PLACE_KINDS.has(b.kind ?? '')) return false;
  // El portal 1 no es la calle entera, ni el 3: al juntarlos se perdía dónde está la puerta
  if (ADDRESS_KINDS.has(a.kind ?? '') && ADDRESS_KINDS.has(b.kind ?? '') && portalOf(x) !== portalOf(y)) return false;
  const ga = groupOf(a), gb = groupOf(b);
  if (ga && gb && ga !== gb) return false;
  // Un aeropuerto ocupa kilómetros y cada fuente pone su punto donde quiere
  if (a.kind === 'Aeropuerto' && b.kind === 'Aeropuerto') return d < 4000;
  if (x === y && PLACE_KINDS.has(a.kind ?? '')) return d < 8000;
  if (x === y) return d < 150 || (d < 600 && sameAddress(a.address, b.address)) || (d < 400 && (vague(a) || vague(b)) && tokens(a.name).key.length > 1);
  const [s, l] = x.length < y.length ? [x, y] : [y, x], [ps, pl] = s === x ? [a, b] : [b, a];
  // «Museo de la Catedral» y «Hípica Castillo de Loarre» dicen lo que son, y no es lo que es el del nombre corto
  if (!vague(ps) && ps.kind !== pl.kind && tokens(l).all.some((w) => !tokens(s).all.includes(w) && kindWord(w) && sameKind(w, pl.kind ?? '') && !sameKind(w, ps.kind ?? ''))) return false;
  return d < 600 && s.length >= 4 && l.includes(s) && (a.kind === b.kind || tokens(s).key.length > 1) && (d < 150 || sameAddress(a.address, b.address));
}

/** Cómo encaja un sitio con lo escrito. */
interface Fit {
  /** no están todas las palabras pedidas, pero todas las suyas sí se han pedido */
  part: boolean;
  p: Place; i: number; n: number; m: Match; more: number; here: boolean; inTown: boolean; dMe: number; dTail: number; named: boolean; almost: boolean; typed: boolean; alias?: string;
  /** palabras enteras: «Playarent» no es una playa */
  solid: boolean;
  /** la dirección es la del portal que se ha escrito */
  door?: boolean;
  /** palabras del nombre que nadie ha pedido y que pueden hacerlo otro sitio */
  extra: string[];
  /** cuántas de las pedidas que distinguen (ni qué es ni enlaces) lleva en el nombre */
  tells: number;
  /** encaja contando con que está en la población escrita, y no por el nombre entero */
  byTown: boolean;
  /** se ha dicho qué es («estación de…») y no lo es */
  other: boolean;
  /** solo se ha dicho qué es, y es de lo que hay varios en cualquier pueblo */
  vague: boolean;
  /** el nombre es justo lo escrito, quitando la población */
  free: boolean;
  /** cuánto de lo que dicen las palabras pedidas lleva en el nombre, 0-1 */
  says?: number;
  /** está en otro país que quien busca */
  foreign?: boolean;
  /** todos sus nombres */
  all: string[];
  /** se ha escrito con tildes u otros signos, y los lleva igual */
  marks?: boolean;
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
/** `weights`: si nada encaja entero, cuánto dice cada palabra (más, cuantos menos sitios la llevan): un «Museo Plantin» se parece más a lo pedido que cien casas y museos. */
export function ranked(q: Tokens, raw: string, lists: Place[][], near: LngLat | null, tails?: TailPlace | TailPlace[], addressLike = false, weights?: Map<string, number>): Ranked {
  const options = Array.isArray(tails) ? tails : tails ? [tails] : [];
  let tail: TailPlace | undefined = options[0];
  const tailWords = tail ? new Set([...tokens(tail.name).key, ...(tail.said ?? [])]) : null;
  const tailFree = tailWords ? { ...q, key: q.key.filter((w) => !tailWords.has(w)) } : null;
  const full = fold(raw), nums = q.nums, numbered = addressLike && nums.length > 0;
  /** «23 Rue la Fontaine 21000 Dijon»: el código postal ya está en la dirección, no es parte del nombre de la calle */
  const post = numbered && nums.length > 1 ? nums.filter((w, i) => i > 0 && /^\d{4,5}$/.test(w)) : [];
  // 1. Cómo encaja cada uno, y si está donde se ha dicho
  const fits: Fit[] = [];
  const raws = lists.flatMap((l) => l.map((p, i) => {
    const extra = [p.address ?? '', p.kind ?? '', p.tags?.brand ?? ''].join(' '), all = namesOf(p);
    // «aeropuerto de Ixt»: sin mayúsculas, el código de tres letras de un aeropuerto que casi nadie conoce es otra palabra a medias
    const loose = (m: Match, n: string): Match => { const code = p.kind === 'Aeropuerto' && (p.imp ?? 0) < 0.75 ? /(?:^| )([A-Z]{3})(?= |$)/.exec(n)?.[1] : undefined; return code && !raw.includes(code) && m.hit.includes(code.toLowerCase()) ? { ...m, exact: false, guess: true, score: m.score * 0.8 } : m; };
    // A igualdad, el nombre que menos palabras añade a las pedidas
    const bestOf = (t: Tokens) => all.map((n) => ({ ...loose(match(t, n, extra), n), by: n })).reduce((a, b) => (b.score > a.score + 1e-6 || (b.exact && !a.exact) || (!a.exact && b.score > a.score - 1e-6 && b.spare.length < a.spare.length) ? b : a));
    const inPost = post.length > 0 && post.every((w) => (p.address ?? '').includes(w)), t2 = tailFree && inPost ? { ...tailFree, key: tailFree.key.filter((w) => !post.includes(w)) } : tailFree;
    return { p, i, n: l.length, all, m: bestOf(inPost ? { ...q, key: q.key.filter((w) => !post.includes(w)) } : q), m2: t2?.key.length ? bestOf(t2) : null };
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
  /** Lo escrito que dice cuál, y no qué es ni dónde */
  const clues = q.key.filter((w) => !kindWord(w) && !LINK.has(w) && !minor(w) && !tailWords?.has(w)), bare = !!tail?.guess && !clues.length;
  for (const { p, i, n, all, m: whole, m2 } of raws) {
    const dTail = tail ? dist(tail.at, p.at) : Infinity, here = !!tail && isHere(tail, p, dTail);
    let m: Match & { by: string } = whole, inTown = true, byTown = false;
    const named = all.some((x) => fold(x) === full);
    // Cerca del sitio de la coletilla, basta con que encaje el resto
    // (o encaja mejor así: con el nombre a secas, y no con otro más largo que también dice la población)
    if (m2 && here && m2.complete && (!m.complete || m2.score > m.score || (!m.exact && m2.spare.length < m.spare.length && m2.score > m.score - 0.1))) {
      // …pero «Moda Peña» en San Fernando de Henares no está «en Madrid»: se enseña diciendo a qué distancia queda
      // (si la dirección nombra otro municipio, tiene que estar bien dentro para darlo por bueno)
      // (que la dirección diga «Comunitat Valenciana» no la pone en Valencia)
      if (!m.complete || !all.some((x) => tokens(x).all.some((w) => tailWords!.has(w)))) inTown = tail!.wide || (!!tail!.inside?.(p.at) && PLACE_KINDS.has(p.kind ?? '')) || ` ${fold(p.address ?? '')} `.includes(` ${fold(tail!.name)} `) || dTail < span(tail!, p) * (p.address ? 0.7 : 1.1);
      byTown = !m.exact;
      m = { ...m2, exact: m.exact || (!!tail?.town && inTown && m2.exact && !bare), score: Math.max(m.score, m2.score * 0.97) };
    }
    const kindWords = new Set(tokens(p.kind ?? '').all), wordsOut = extraWords(m, m.by, p, kindWords), tells = m.hit.filter((w) => clues.includes(w)).length, there = here && m.hit.some((w) => !tailWords!.has(w));
    // «Monasterio de Geghard y valle alto del Azat»: ninguno se llama así, pero todo lo que dice este nombre se ha pedido
    // De algo muy conocido vale con la mitad de su nombre
    // («Conjunto del bazar histórico de Tabriz»: en Tabriz, «bazar» ya dice bastante)
    const part = !m.complete && (tells > 0 || there) && !m.guess && (!wordsOut.length || ((p.imp ?? 0) >= 0.35 && wordsOut.length <= Math.max(1, tells)));
    // «Casa, talleres y museo Plantin»: el museo-taller de otro no se parece en nada de lo que importa
    if (!m.complete && !numbered && !there && clues.length && clues.every((w) => m.lost.includes(w))) continue;
    // «Cuatrecasas Abogados»: solo falta a qué se dedica, y la ficha no lo dice
    if (!m.complete && tells > 0 && !wordsOut.length && !m.fuzzy && PLAIN_KIND.test(p.kind ?? '') && m.missing.every(kindWord)) m = { ...m, complete: true, score: Math.max(m.score, 0.8) };
    if ((m.score < 0.45 || (!m.complete && m.score < 0.55)) && !part) continue;
    // «Santiago Bernabéu» para el Estadio Santiago Bernabéu: lo único que sobra es la palabra que dice qué es
    const typed = m.complete && !m.exact && all.some((x) => typedAs(q, x, p.kind ?? '') || (!!tailFree && here && typedAs(tailFree, x, p.kind ?? '')));
    if (typed) m = { ...m, score: Math.max(m.score, 0.97) };
    // Solo encaja por otro de sus nombres (una sucursal «Mezquita-Córdoba» de «Sabor a España»): se dice cuál, o no se entiende por qué sale
    const w2 = m2 && here && m2.complete ? tailFree! : q, alias = all.length > 1 && m.complete && !match(w2, p.name, `${p.address ?? ''} ${p.kind ?? ''}`).complete ? all.slice(1).find((x) => match(w2, x).complete) : undefined;
    const land = m.complete && !m.exact && (p.imp ?? 0) >= 0.35 ? landOf(p) : null;
    const almost = m.complete && !m.exact && all.some((x) => { const t = tokens(x).key; return t.length > q.key.length && q.key.every((w) => t.includes(w)) && t.every((w) => q.key.includes(w) || WHAT.has(w) || !!land?.has(w)); });
    // «Estación de Campillo» no es una ruta a pie, aunque otro de sus nombres hable de la estación
    const said = tokens(p.name).all, types = q.key.filter((w) => isTypeWord(w) && !isNature(w) && !tailWords?.has(w)), other = types.length > 0 && !types.some((w) => sameKind(w, p.kind ?? '') || said.some((x) => x === w || (isTypeWord(x) && sameKind(w, x)))) && !said.some((x) => WHAT.has(x) && q.key.includes(x));
    fits.push({ all, free: !!m2?.exact && here, part, extra: wordsOut, tells, byTown, other, vague: byTown && !!tailFree && tailFree.key.every((w) => MANY.has(w)), p, i, n, m, here, inTown, almost, typed, alias, solid: (m2 && here ? m2 : m).score >= 0.97, dTail, dMe: near ? dist(near, p.at) : Infinity, named, more: Math.max(0, Math.min(...all.map((x) => tokens(x).key.length)) - q.key.length) });
  }
  if (weights) {
    const all = q.key.reduce((a, w) => a + (weights.get(w) ?? 0), 0) || 1;
    // Una palabra que nadie lleva pesa mucho, y no puede contar igual lo que solo se le parece: «El Poal, Llieda» no es el aeropuerto de Yeda
    for (const x of fits) x.says = x.m.hit.reduce((a, w) => a + (weights.get(w) ?? 0) * (x.m.soft.includes(w) ? 0.5 : 1), 0) / all;
    // Con menos de un tercio de lo que dice la búsqueda no hay parecido: mejor decir que no se ha encontrado. Y cuanto más lejos, más tiene
    // que parecerse: desde Nigeria, «Gobo Health Clinic» no es un centro de salud de Las Vegas. Salvo si su nombre entero está en lo escrito
    const most = 0.6 * Math.max(0, ...fits.map((x) => x.says!)), least = (x: Fit) => Math.max(most, x.here || x.dMe < 50000 || (!x.extra.length && x.tells > 1) ? 0.33 : (x.p.imp ?? 0) >= 0.5 ? 0.5 : x.dMe < 500000 ? 0.45 : 0.6);
    for (let k = fits.length - 1; k >= 0; k--) if (!fits[k].m.complete && !fits[k].here && fits[k].says! < least(fits[k])) fits.splice(k, 1);
  }
  // Los que solo llevan una parte de lo pedido sobran en cuanto hay alguno que encaja mejor
  const most0 = weights ? 0 : fits.some((x) => !x.part) ? 0.55 : 0.7 * Math.max(0, ...fits.map((x) => x.m.score));
  for (let k = fits.length - 1; k >= 0; k--) if (fits[k].part && fits[k].m.score < most0 && !(most0 === 0.55 && fits[k].m.score >= 0.45 && (fits[k].here || fits[k].dMe < 30000))) fits.splice(k, 1);
  // 2. «Mezquita de Córdoba»: ¿hay algo así en Córdoba?, ¿y es algo conocido? Si no lo es y aquí al lado hay un sitio que
  // se llama exactamente como se ha escrito («Cafetería Múnich», «Iglesia de San Sebastián»), la coletilla era su nombre
  const found = fits.some((x) => x.here && x.m.complete), generic = !!tailFree && tailFree.key.every((w) => COMMON.has(w));
  const famous = fits.some((x) => x.here && x.m.complete && (x.p.imp ?? 0) >= (generic ? 0.7 : 0.4));
  // «Criuelos del Pinar» no está en el Pinar del Rey, un barrio de Madrid: se había supuesto la población por media palabra, allí no hay nada así
  // y en otra parte hay algo que lleva las dos en su nombre (esa, tal cual: el Castell de Torreblanca no es «Trreblanca, Castelló»)
  if (tail?.short && !fits.some((x) => x.here && x.m.complete && !x.m.fuzzy && !x.m.guess && (x.tells || !clues.length)) && fits.some((x) => x.dTail > 60000 && x.m.complete && !x.byTown && x.all.some((n) => { const t = tokens(n).all; return q.key.every((w) => !tailWords!.has(w) || t.includes(w)); }))) return ranked(q, raw, lists, near, undefined, addressLike, weights);
  // «Estación de tren de Santa Lucía», «estación Osorno»: en el país Santa Lucía no hay ninguna, y la Osorno de Chile queda a diez mil
  // kilómetros. Si por aquí hay una que se llama justo así y es lo que se pide, la coletilla era su nombre
  if (tail && near && !tail.guess && !tail.land && !famous) {
    const mine = countryAt(near), away = !!tail.cc && tail.cc !== mine;
    if (mine && (!found || (away && !fits.some((x) => x.here && x.byTown && x.m.exact && !x.typed))) && fits.some((x) => (x.typed || (away && x.m.exact && !x.other)) && !x.here && !x.alias && !x.m.fuzzy && !x.m.guess && countryAt(x.p.at) === mine)) return ranked(q, raw, lists, near, undefined, addressLike, weights);
  }
  const local = !!tail && !!near && !tail.inside?.(near) && dist(tail.at, near) > 80000 && !famous;
  // «Playa de Bolonia», desde España, es la de Tarifa: en la Bolonia de Italia no hay ninguna playa. Solo con una población de otro país,
  // y si nada de lo que se llama así es famoso: la «Estatua de la Libertad» es la de Nueva York, no la de Pontevedra
  const star = fits.some((x) => x.m.exact && (x.p.imp ?? 0) >= 0.5), home = near && tail?.cc ? countryAt(near) : null, abroad = !star && !!home && home !== tail!.cc && !fits.some((x) => x.here && x.m.complete && x.solid);
  // «Karting GP de León»: si falta una sigla y solo hay un sitio que lleve las demás palabras en el nombre, es ese; con cien
  // peluquerías («M and P Peluqueros») no se sabe
  const like = fits.filter((x) => x.m.complete && x.m.missing.length < 2 && (x.here || x.dMe < 100000)), most = Math.max(0, ...like.map((x) => x.m.inName)), top = like.filter((x) => x.m.inName === most);
  const alone = top.length > 0 && top.every((x) => dist(x.p.at, top[0].p.at) < 500);
  const scored: (Scored & { near: boolean; own: boolean })[] = [], home0 = near && !tail ? countryAt(near) : null;
  /**
   * Una errata con contexto: «perfumeria villalun» es la Perfumería Villalón de esta calle, y no un pueblo de Georgia que se parece. Vale para lo
   * que está al lado (o en la población dicha), si no sobra ni falta ninguna palabra y no hay aquí, ni es conocido, algo que se llame justo así.
   */
  const by = (x: Fit) => (x.here || (!tail && x.dMe < 15000)) && !x.m.lost.length && !x.extra.length && !x.other, slipped = (x: Fit) => by(x) && !x.m.exact && (x.m.fuzzy || x.m.missing.length > 0) && x.m.score >= 0.6;
  /** Con pocas letras, una errata no dice nada de lo conocido que queda lejos: «coreo» no es el Titanic. Si lo conoce todo el mundo basta alguna menos: «Brailia» */
  const letters = q.key.join('').length, longFor = (p: Place) => letters >= ((p.imp ?? 0) >= 0.85 ? 7 : 8);
  const rightHere = fits.some((x) => x.m.exact && !x.m.fuzzy && (x.here || x.dMe < 30000 || (x.p.imp ?? 0) >= 0.35)) || numbered
    // Aquí hay uno que suena igual («caffetin» y «Cafetín») o que empieza justo por lo escrito («el barbap», El Barbapedana): entonces no es una errata
    || fits.some((x) => by(x) && x.m.complete && !x.m.fuzzy && !x.m.missing.length)
    // «Alhanbra» o «Sagrada Famila» son las conocidas, aunque aquí haya un bar que se llame igual
    || fits.some((x) => (x.p.imp ?? 0) >= 0.6 && longFor(x.p) && x.m.complete && !x.m.guess && !x.m.lost.length && x.m.score >= 0.75 && (!x.extra.length || x.typed || x.almost)), anySlip = !rightHere && fits.some(slipped);
  const cleanHome = !home0 || fits.some((x) => x.m.exact && !x.m.fuzzy && (x.p.live?.cc && x.p.live.cc !== 'ZZ' ? x.p.live.cc : countryAt(x.p.at) ?? home0) === home0);
  /** Hay sitios que se llaman justo así: los que solo se parecen, por conocidos que sean, van detrás. «Porto Fino» no es Porto Alegre-Salgado Filho */
  const just = fits.filter((x) => (x.m.exact || x.typed) && !x.m.fuzzy && !x.m.guess), clean = just.some((x) => (x.here || !near || x.dMe < 1.5e6 || (x.p.imp ?? 0) >= 0.35));
  /** «estación de Pozuelo»: hay una que se llama así. Las demás que hay por allí también son estaciones, y Atocha es muy conocida, pero no es esa */
  const told = fits.some((x) => x.here && (x.m.exact || x.typed) && !x.byTown && !x.m.fuzzy && !x.m.guess);
  /** «Monte Pan de Azúcar»: aquí al lado hay uno que se llama así, entero. El de Río solo es «Pan de Azúcar» */
  const beside = fits.some((x) => x.m.exact && x.named && !x.other && !x.alias && x.dMe < 150000);
  /** «Vășad» no es «Vasad»: si se ha escrito con sus signos y alguno los lleva, los de otro país que se llaman igual sin ellos van detrás */
  const written = raw.trim().toLocaleLowerCase().normalize('NFC');
  if (/[\u00c0-\u024f\u1e00-\u1eff]/.test(written)) for (const x of fits) x.marks = x.m.exact && x.all.some((n) => n.toLocaleLowerCase().normalize('NFC') === written);
  const signed = fits.some((x) => x.marks);
  for (const fit of fits) {
      const { p, i, n, m, more, here, inTown, dMe, dTail, named, almost, typed, alias, byTown } = fit;
      const street = numbered ? { ...(tailFree?.key.length ? tailFree : q), key: (tailFree?.key.length ? tailFree : q).key.filter((w) => !/^\d+$/.test(w)) } : null;
      const atDoor = !!street?.key.length && !!p.address && doorOf(p.address) === nums[0] && match(street, p.address).complete;
      fit.door = atDoor || (numbered && ADDRESS_KINDS.has(p.kind ?? '') && [doorOf(p.name), doorOf(p.address ?? '')].includes(nums[0]) && !m.fuzzy);
      let s = m.score * 4 + (m.exact || typed ? 1.6 : almost && (p.imp ?? 0) >= 0.35 ? 1.9 : m.complete ? 0.9 : 0);
      if (named) s += 0.6;
      if (told && byTown && !fit.tells && fit.extra.length) s -= 1.5;
      if (beside && typed && !here && dMe > 1e6 && m.inName < clues.length + 1) s -= 0.8;
      if (fit.says && !m.complete) s += fit.says * 2;
      const slip = !rightHere && slipped(fit);
      if (slip) s += 1.4;
      // Palabras de más en el nombre («Hostal Alhambra Suites» para «Alhambra») restan un poco
      if (!m.exact && !almost && !typed) s -= Math.min(0.5, more * 0.12);
      if (alias && alias !== p.local && (p.imp ?? 0) < 0.35) s -= 0.5;
      // Se ha dicho qué es, y esto es otra cosa
      if (fit.other && !m.exact) s -= 0.8;
      // (salvo que sea de aquí al lado y el que se llama justo así, de otro país)
      if ((m.fuzzy || m.guess) && !m.exact && !((slip || (m.fuzzy && (p.imp ?? 0) >= 0.6 && longFor(p))) && !cleanHome) && (clean || (just.length && (m.guess || dMe > 100000)))) s -= 1.6;
      if (near) {
        // Por nombre, la cercanía ayuda a desempatar pero no gana a un nombre exacto lejano
        s += 0.9 / (1 + dMe / 15000) + 0.4 / (1 + dMe / 150000);
        // Entre los que solo se parecen, lo de por aquí
        if (!m.complete && !tail) s += 0.8 / (1 + dMe / 60000) - ((p.imp ?? 0) < 0.6 && dMe > 1e6 ? 0.6 : 0);
      }
      // Un negocio o un paraje que casi nadie conoce, en otro país o a cientos de kilómetros, no es lo que se busca habiendo algo parecido al lado
      fit.foreign = !!home0 && (p.live?.cc && p.live.cc !== 'ZZ' ? p.live.cc : countryAt(p.at) ?? home0) !== home0;
      // (aquí no: a muchas fichas les faltan las tildes)
      if (signed && named && !fit.marks && fit.foreign) s -= 0.5;
      if (home0 && !numbered && (p.imp ?? 0) < 0.35 && !PLACE_KINDS.has(p.kind ?? '')) s -= fit.foreign ? (dMe > 300000 ? 1.1 : dMe > 100000 ? 0.5 : 0) : dMe > 100000 ? 0.25 : 0;
      // Lo conocido (Wikipedia, según Nominatim o Wikidata) desempata nombres iguales: la Alhambra de Granada
      // antes que un bar «Alhambra» a dos calles. Con coletilla («Mezquita de Córdoba») solo cuenta cerca del
      // sitio nombrado; en direcciones no cuenta.
      // Casi cualquier pueblo está en cincuenta Wikipedias: eso no lo hace más conocido que la Alhambra
      // (ni a una estación de metro, más que el estadio que le da nombre)
      const fame = (p.imp ?? 0) * (typed ? 1 : p.kind === 'Ciudad' ? 0.9 : PLACE_KINDS.has(p.kind ?? '') ? 0.45 : /^(rail|bus)/.test(p.icon ?? '') ? 0.6 : 1);
      if (fame && !numbered && (!tail || here)) s += Math.min(1.6, fame * 2.4);
      // «Biblioteca Nacional» es la de aquí, y no la de Río: entre lo conocido, una preferencia por el país de quien busca
      if (home0 && !tail && (p.imp ?? 0) >= 0.35 && (p.live?.cc && p.live.cc !== 'ZZ' ? p.live.cc : countryAt(p.at)) === home0) s += 0.35;
      // «… de Córdoba»: lejos de Córdoba casi no vale aunque el nombre encaje. Si el nombre completo es
      // exactamente lo escrito («Casa de Campo»), la coletilla era parte del nombre y no resta… salvo que lo
      // escrito sea una población de verdad: «Mezquita de Córdoba» no es un restaurante de Madrid.
      const own = m.exact && ((p.imp ?? 0) >= 0.35 || (local && named && dMe < 40000) || (abroad && named && (p.live?.cc ?? countryAt(p.at)) === home) || (!tail?.strong && !found));
      if (tail) {
        if (here) s += (inTown ? 0.7 : 0.3) + (tail.wide ? 0.4 : 0.8 / (1 + dTail / Math.max(5000, tail.r ?? 0)));
        else if (own) s += local && dMe < 40000 ? 1.4 : (p.imp ?? 0) >= 0.35 && tail.strong ? -0.4 : 0;
        // …y si la población se ha supuesto, a quien lleva todo lo escrito en el nombre no se le resta. Tampoco si está aquí al lado y la
        // población es un pueblo: el «Palau del Marqués de Castellfort» está en Valencia, y no en Castellfort
        else if (!((tail.guess || (!tail.strong && dMe < 40000)) && m.complete && !byTown && m.hit.length >= clues.length + (tail.said?.length ?? 0))) s += (tail.town ? (tail.strong || found ? -3 : -2.6) : -1.2) + 2.4 / (1 + dTail / 40000);
      }
      // Una población que se llama así, si es de por aquí o muy conocida: la Alhambra de California puede esperar
      if (PLACE_KINDS.has(p.kind ?? '') && (m.exact || (m.complete && m.fuzzy && !more))) s += dMe < 60000 || tail || (p.imp ?? 0) >= 0.85 ? 0.8 : p.kind === 'Ciudad' && dMe < 1.2e6 ? 0.6 : dMe < 1.2e6 ? 0.4 : -1;
      if (m.exact && p.src?.includes('osm')) s += 0.3;
      // El número de portal solo cuenta en direcciones (no en «Expendeduría número 1»)
      if (nums.length && ADDRESS_KINDS.has(p.kind ?? '') && new RegExp(`(^|\\D)${nums[nums.length - 1]}(\\D|$)`).test(p.name)) s += 1.2;
      // «23 Rue la Fontaine 21000 Dijon» es esa calle de Dijon, y no la de Fontaine-lès-Dijon
      if (numbered && fit.free) s += 0.4;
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
      // (de lo conocido que queda lejos, una palabra corta con una errata no dice nada: «coreo» no es el Titanic)
      const vagueSlip = (m.fuzzy || (m.guess && anySlip)) && !here && dMe > 100000 && !longFor(p);
      if (vagueSlip) s -= 1;
      const known = ((p.imp ?? 0) >= 0.35 && !vagueSlip) || here || dMe < 100000;
      const missed = m.missing.length > 0 && !slip && !(alone && known && m.missing.length < 2 && m.inName === most);
      // «Gran Vía 1»: un hotel en otra calle con un 1 no es esa dirección; el que está justo en ese portal, sí
      const what = tailFree?.key.length ? tailFree : q, door = !numbered || ADDRESS_KINDS.has(p.kind ?? '') || atDoor || match(what, p.name).missing.length === 0;
      const sure = (m.complete || atDoor) && door && !missed && (known || !(m.fuzzy || m.guess));
      scored.push({ p: { ...p, ...(alias && alias !== p.local ? { as: alias } : {}), quality: p.found && !p.found.ok ? 'partial' : m.exact ? 'exact' : sure ? 'complete' : 'partial' }, s: sure || m.exact ? s : s - 0.4, near: here && inTown, own, f: fit });
  }
  // «Lion Crep»: hay sitios que se llaman justo así. La Rue du Lion de Crépy-en-Valois, a mil kilómetros, solo se parece
  if (scored.some((x) => x.f.m.exact && !x.f.m.fuzzy)) for (const x of scored) if (x.f.m.half && x.p.quality !== 'partial' && !x.f.here && x.f.dMe > 100000 && (x.p.imp ?? 0) < 0.35) { x.p = { ...x.p, quality: 'partial' }; x.s -= 0.4; }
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
  return { hits: [...good.slice(0, 20), ...part.slice(0, good.length ? 6 : 12)].map((x) => x.p), ...verdict(good, part, tail, numbered, found, /^(the|el|la|los|las|le|les|il|der|die|das) (?=\S)/.exec(full)?.[1]) };
}

/** A más de esto, dos fichas con el mismo nombre son dos sitios; las de un parque o un aeropuerto, no. Un casco histórico o un paisaje del Patrimonio Mundial puede tener el punto en cualquier parte. */
const apartFrom = (p: Place) => (/^Patrimonio/.test(p.kind ?? '') ? 30000 : /^(Parque|Espacio natural|Aeropuerto|Reserva|Isla|Lago|Playa|Yacimiento|Sierra|Bosque)/.test(p.kind ?? '') ? 6000 : PLACE_KINDS.has(p.kind ?? '') ? 5000 : 350);
/**
 * ¿Es el primero lo que se ha pedido? Hace falta que encaje entero, sin adivinar ni corregir, que esté donde toca y que no haya otro
 * igual de bueno en otra parte. Con dos «Arlequino» en la misma ciudad no se sabe cuál es, y se dice.
 */
function verdict(good: Scored[], part: Scored[], tail: TailPlace | undefined, numbered: boolean, found: boolean, article?: string): { sure: boolean; why?: Doubt } {
  const a = good[0];
  if (!a) return part[0] ? { sure: false, why: part[0].p.away ? 'lejos' : numbered && ADDRESS_KINDS.has(part[0].p.kind ?? '') ? 'portal' : 'parecido' } : { sure: false };
  if (a.p.away) return { sure: false, why: 'lejos' };
  const no = (why: Doubt) => ({ sure: false, why }), fame = (x: Scored) => x.p.imp ?? 0, whole = (x: Scored) => (x.f.m.exact || x.f.typed) && !x.f.m.guess && !x.f.m.fuzzy;
  const placed = tail ? a.f.here && a.f.inTown : true, close = a.f.dMe < 60000, known = fame(a) >= 0.35;
  if (numbered && !a.f.door) return no('portal');
  // Se ha supuesto la población («Gran» → Granollers): lo demás tiene que ser el nombre, y no solo qué es
  if (a.f.byTown && tail?.guess && (!a.f.tells || a.f.m.missing.length || (!a.f.m.exact && (a.f.m.fuzzy || a.f.extra.length)))) return no('parecido');
  // Se ha dicho qué es, y es otra cosa
  if (a.f.other && !(known && whole(a))) return no('parecido');
  // «Farmacia de Granollers»: hay veinte, y que una no tenga más nombre no la hace la pedida
  if (a.f.vague && !known) return no('varios');
  // «The Franklin» no es la ciudad de Franklin, y «El Palacio» no tiene por qué ser el estadio al que llaman así
  if (article && PLACE_KINDS.has(a.p.kind ?? '') && !a.f.all.some((n) => fold(n).split(/[^\p{L}\p{N}]+/u).includes(article))) return no('parecido');
  if (a.f.alias && !a.f.tells && !tail) return no('parecido');
  // «Shushi» es otro nombre de Şuşa, en Azerbaiyán, y también sushi con una letra de más: una palabra corta por la que casi nadie conoce un sitio de fuera
  if (a.f.alias && !tail && a.f.foreign && fame(a) < 0.87 && /^[\x00-\u024f]{1,7}$/.test(a.f.m.hit.join(''))) return no('fuera');
  const m = a.f.m, slip = m.fuzzy && !m.guess && m.score > 0.9 && (known || (close && !a.f.extra.length));
  if (!whole(a) && !a.f.door) {
    // Un nombre que solo encaja contando la dirección vale si es de aquí o conocido, y no se ha adivinado nada
    if ((m.fuzzy && !slip) || m.guess || m.missing.length > 0 || !(known || (tail ? placed : close))) return no('parecido');
    // Con palabras que nadie ha pedido puede ser otro sitio: «The Summit» no es «Summit One Vanderbilt». En uno conocido basta la
    // mitad: «Bernabéu» es el Estadio Santiago Bernabéu
    // («aeropuerto de Copenhague» solo dice qué es y dónde: el conocido de allí)
    if (a.f.extra.length && !(known && (a.f.tells >= a.f.extra.length || (a.f.byTown && !a.f.tells)))) return no('parecido');
    // Solo encaja por otro de sus nombres, y ni entero
    if (a.f.alias && !known) return no('parecido');
  }
  // «Brauhaus Sion» está en Colonia: si en Sion no hay nada así, la población era parte del nombre
  if (tail?.strong && !placed && fame(a) < 0.35 && !(a.f.named && !found)) return no('lejos');
  // «Hornby España», en Alcalá, lleva el nombre pedido, pero hay un pueblo que se llama Hornby y nada más. Y «Avenidas» no tiene por qué ser la
  // estación de Parque de las Avenidas
  if (!whole(a) && !a.f.door && fame(a) < 0.6 && good.slice(1).some((b) => whole(b) && !b.p.away && dist(a.p.at, b.p.at) > Math.max(apartFrom(a.p), apartFrom(b.p)))) return no('varios');
  const gap = apartFrom(a.p), rival = good.slice(1).find((b) => {
    if (b.p.away || dist(a.p.at, b.p.at) < Math.max(gap, apartFrom(b.p))) return false;
    // Desde la Patagonia, «Pan de Azúcar» puede ser cualquiera de los cerros de allí que se llaman así, y no el de Río de Janeiro
    if (a.f.foreign && fame(a) < 0.87 && a.p.kind === b.p.kind && tokens(a.p.kind ?? '').key.some(isNature) && a.f.dMe > 1e6 && b.f.dMe < a.f.dMe / 3 && b.f.m.complete && !b.f.m.fuzzy && !b.f.m.guess && b.f.extra.every((w) => sameKind(w, b.p.kind ?? ''))) return true;
    // Tiene que encajar tan bien como el primero. Si al primero se le ha corregido una errata, a los demás también se les perdona
    if (numbered ? !b.f.door : whole(a) ? !whole(b) : (b.f.m.fuzzy && !slip) || b.f.m.guess || b.f.m.missing.length > 0) return false;
    if (tail && placed && !(b.f.here && b.f.inTown)) return false;
    if (a.f.marks && b.f.named && !b.f.marks && b.f.foreign) return false;
    // El conocido, o el que está al lado cuando el otro queda muy lejos
    if (known && fame(a) - fame(b) >= 0.2) return false;
    if (!tail && (close || (!a.f.foreign && b.f.foreign)) && b.f.dMe > 4 * Math.max(a.f.dMe, 8000)) return false;
    // Se llama así, y el otro solo es conocido también por ese nombre
    return !(whole(a) && !a.f.alias && b.f.alias);
  });
  if (rival) return no('varios');
  // Se llama así, pero está en otro país o a cientos de kilómetros, y no se ha dicho dónde: puede ser, y no se da por hecho
  // (una estación no se repite por el país como un bar, ni un nombre con cuatro palabras que lo distinguen)
  const place = PLACE_KINDS.has(a.p.kind ?? '') || /^(rail|bus|airport)/.test(a.p.icon ?? '') || a.f.tells > 3, far = a.f.foreign ? (place ? 300000 : 100000) : place ? Infinity : 100000;
  // (un código postal británico o una dirección de un callejero oficial son lo que son, estén donde estén)
  return !tail && !numbered && !a.p.src?.includes('oficial') && fame(a) < (whole(a) ? 0.35 : 0.6) && a.f.dMe < Infinity && a.f.dMe > far ? no('fuera') : { sure: true };
}

export interface MuniTail { muni: AtlasMuni; head: string; guess: boolean }
/**
 * ¿Acaba lo escrito en el nombre de un municipio de la lista oficial? Con cualquiera de sus nombres; si no, con una errata; y si
 * no, a medio escribir, cuando no está lejos. De más a menos probables; `head` es lo demás.
 */
export function muniTails(text: string, l: AtlasMuni[], near: LngLat | null): MuniTail[] {
  const words = text.trim().split(/[\s,;()]+/).filter(Boolean), strip = (s: string) => fold(s).replace(/^(el|la|los|las|l|els|les|o|a|os|as) /, '');
  const d = l.map((m) => (near ? dist(near, [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2]) : 0));
  const names = l.map((m) => [...new Set([m.name, m.alt ?? ''].flatMap((n) => (n ? [n, ...n.split(/\s*[/|]\s*|\s*-\s*/)] : [])).map(strip))].filter(Boolean));
  const same: [number, string][] = [], like: [number, string][] = [], open: [number, string][] = [];
  for (let n = Math.min(4, words.length - 1); n >= 1; n--) {
    const head = words.slice(0, -n).join(' ').replace(/[,;]+$/, '').replace(/\s+(de|en|del)$/i, ''), w = strip(words.slice(-n).join(' ')), sw = sound(w);
    if (w.length < 3 || !tokens(head).key.some((x) => x.length >= 3)) continue;
    for (let i = 0; i < l.length; i++) for (const x of names[i]) {
      if (x === w) same.push([i, head]);
      else if (w.length >= 6 && x[0] === w[0] && Math.abs(x.length - w.length) <= 1 && d[i] < 300000 && (sound(x) === sw || edits(x, w, 1) <= 1)) like.push([i, head]);
      else if (w.length >= 4 && x.length > w.length && d[i] < 150000 && x.startsWith(w)) open.push([i, head]);
      else continue;
      break;
    }
    if (same.length) break;
  }
  const sorted = (x: [number, string][]) => x.sort((a, b) => d[a[0]] - d[b[0]]), to = (x: [number, string][], guess: boolean) => x.map(([i, head]) => ({ muni: l[i], head, guess }));
  return same.length ? to(sorted(same), false) : [...to(sorted(like), true), ...to(sorted(open), true)];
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
  return fromNominatim(await from(env)(`${NOMINATIM}/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=${limit}&addressdetails=1&extratags=1&accept-language=${READS_IN}${ccs.length ? `&countrycodes=${ccs.join(',').toLowerCase()}` : ''}${box}`, { signal, timeout: 10000 }));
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
export const geoOf = (towns: Gazetteer | null, other: OtherNames | null = null): Geo => ({ ...(other && towns && other.for[0] === towns.size ? { called: (n) => calledSo(towns, other, n) } : {}), towns, country: countryNamed, countryAbroad, countryName, region: (n) => regionNamed(n) ?? towns?.regions?.named(n)[0] ?? null });
function bentAbroad(o: OtherNames | null, towns: Gazetteer, f: string, cut: number): Town | null {
  if (!o || f.length - cut < 4) return null;
  // Con pocas letras seguras, el nombre entero y una terminación («Rzymie», Rzym); con más, puede cambiar el final («Barceloně»)
  const head = f.slice(0, f.length - cut), l = o.cities(head, true, 60, head.length < 5 ? 0 : head.length < 7 ? 2 : 3).map((i) => towns.town(i)).filter((x) => x.pop >= 100000 || x.links >= 80); return l.sort((a, b) => b.links - a.links)[0] ?? null;
}
/** Para lo que se escribe en otros idiomas (tongues.ts): si algo es una población, una región o un país, y con qué nombre buscarlo. */
export const placesIn = (towns: Gazetteer | null, home: string, g: Geo, other: OtherNames | null = null): Context => ({
  home,
  country: (n, l, bends) => { const cc = g.countryAbroad?.(n, l, bends); return cc ? g.countryName(cc) : null; },
  place: (n, { bends, sure, ends, land, size, in: cc }) => {
    if (!towns) return sure ? n : null;
    if (cc) { const c = g.country(n) ?? g.countryAbroad?.(n) ?? (g.region?.(n) as { cc?: string } | null)?.cc; return c === cc || towns.named(n).some((t) => t.cc === cc) || (other && other.for[0] === towns.size && cityIds(other, n).some((i) => towns.town(i).cc === cc)) ? n : null; }
    if (g.country(n) || (sure && (g.countryAbroad?.(n) || g.region?.(n)))) return n;
    const known = (t: Town) => t.links >= 80 || (t.pop >= 100000 && (size !== 2 || t.cc === home)) || (size !== 2 && ((sure && !size) || (t.cc === home && t.pop >= 5000) || (ends !== undefined && (t.cc === (land ?? home) || t.pop >= 50000 || t.links > 40)))), big = (l: Town[]) => l.sort((a, b) => b.links - a.links)[0];
    if (towns.named(n).some(known)) return n;
    // Como se llama en las demás lenguas: «Siviglia», «서울»
    const o = other && other.for[0] === towns.size ? other : null, there = o && big(cityIds(o, n).map((i) => towns.town(i)).filter(known));
    if (there) return there.name;
    // De una región de fuera no se sabe si es conocida: «Albergo al Lago» no está en la de Lac, en el Chad
    if (o && sure && towns.regions) { const r = o.regions(n).map((i) => towns.regions!.at(i)).find((x) => !size || x.cc === home); if (r) return r.name; }
    // «Krakowie», «Барселоне»: la que cambia menos letras al final, en cualquiera de sus nombres
    if (bends || ends !== undefined) { const f = fold(n), short = ends !== undefined; for (const own of [true, false]) for (let cut = short ? 0 : 1; cut <= (bends ? 5 : ends!); cut++) { const t = towns.bent(f, cut, land ?? home, own ? 0 : short ? 5 : 4) ?? (own || (short && f.length - cut < 5) ? null : bentAbroad(o, towns, f, cut)); if (t) return t.name; } }
    return null;
  },
});
/** En chino, japonés y coreano se escribe la ciudad sin su «ciudad»: 大阪 es 大阪市 y 부산, 부산광역시. Y en cualquiera, sin su segundo nombre: תל אביב, sin «Yafo». */
const ADMIN = ['市', '府', '都', '县', '縣', '県', '区', '區', '町', '村', '시', '특별시', '광역시', '특별자치시', '군', '구'];
const cityIds = (o: OtherNames, n: string) => { const l = o.cities(n); return l.length || n.length < 2 ? l : /[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(n) ? ADMIN.flatMap((x) => o.cities(n + x)) : FOREIGN.test(n) ? o.wider(n) : []; };
/** Una ciudad o una región por el nombre que tiene en otra lengua. */
function calledSo(towns: Gazetteer, o: OtherNames, n: string): Where | null {
  const c = cityIds(o, n).map((i) => towns.town(i)).sort((a, b) => b.links - a.links)[0]; if (c) return { kind: 'place', name: c.name, cc: c.cc, at: c.at };
  const r = towns.regions && o.regions(n).map((i) => towns.regions!.at(i))[0]; return r ? { kind: 'region', name: r.name, cc: r.cc } : null;
}
/**
 * Lo escrito, interpretado con lo que se sabe sin red. Los nombres de las ciudades en los demás idiomas son cien mil y solo se leen cuando hacen falta:
 * si lo escrito va en otro alfabeto o dice un sitio que no se conoce («farmacie a Siviglia»).
 */
async function read(text: string, near: LngLat | null, home: string, towns: Gazetteer | null, names?: () => Promise<OtherNames | null>): Promise<Intent> {
  // «Copas», «correr en kart», «tienda china»: dicho en español entero no se lee a trozos en otras lenguas
  const now = kindAlone(text, home); if (now) return now;
  const go = (o: OtherNames | null) => { const g = geoOf(towns, o); return settle(parseIntent(text, placesIn(towns, home, g, o)), near, home, g); }, i = go(null);
  if (!towns || !names || !(FOREIGN.test(text) || (i.where?.kind === 'place' && !i.where.at) || i.strange)) return i;
  const o = await names().catch(() => null); return o ? go(o) : i;
}
/** El país en el que se busca. */
const homeOf = (near: LngLat | null): string => (near && countriesAround(near, 3000, 1)[0]) || 'ES';
/** Un tipo de sitio y nada más («farmacias»): se sabe sin cargar nada. Null si hay que entenderlo entero. */
export const atOnce = (text: string, near: LngLat | null): Intent | null => kindAlone(text, homeOf(near));
/** Lo escrito, ya entendido: un tipo de sitio (y dónde), una dirección o un nombre. Lo mismo para el buscador, la voz y los enlaces. */
export async function understand(text: string, near: LngLat | null, load: () => Promise<Gazetteer | null>, atlas?: Pick<AtlasSet, 'byName'> | null, signal?: AbortSignal, names: () => Promise<OtherNames | null> = otherNames): Promise<Intent> {
  const home = homeOf(near), towns = await load().catch(() => null);
  return withHamlet(await read(text, near, home, towns, names), near, home, atlas, signal);
}

/** «avenida», «avnida», «plaza»: una palabra de vía, aunque esté mal escrita. */
const streetish = (w = '') => STREET.includes(w) || (w.length >= 5 && STREET.some((x) => x.length >= 5 && wordScore(w, x, false) >= 0.75));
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
  const intent = await read(text, near, home, towns, env.names);
  const q = tokens(intent.kind === 'name' ? intent.text : text);
  /** Lo mismo, sabiendo además si lo que se ha escrito es una aldea: se averigua a la vez que se busca por nombre. */
  let shown = intent;
  const lists: Place[][] = [];
  const pending = new Set<string>(), failed: string[] = [], filled = new Map<string, Place>();
  const online = env.online();
  const addressLike = /\d/.test(text) || q.key.some((w) => STREET.includes(w));
  // «Plaza Mayor Salamanca» puede ser una calle o un sitio con ese nombre: se busca de las dos maneras
  const named = !/\d/.test(text);

  const last = towns && intent.kind !== 'postcode' ? towns.tail(intent.text, near, home) : null;
  // «Calle Toledo», «Plaza de Salamanca»: la ciudad es el nombre de la calle, no dónde está
  // («Centro de Salud Avenida de Aragón» tampoco está en Aragón: es lo que va detrás de «avenida de», aunque lleve una errata)
  const before = last ? tokens(last.head).key : [];
  const whole = last && !before.every((w) => STREET.includes(w)) && !(streetish(before[before.length - 1]) && /^del?$/i.test(intent.text.trim().split(/[\s,;()]+/)[last.head.trim().split(/\s+/).length] ?? '')) ? last : null;
  // «El Poal, Llieda»: detrás de la coma va una población, aunque lleve una errata
  const after = !whole && towns && intent.kind === 'name' && !addressLike ? /^(.{2,}?)\s*,\s*([^,\d]{4,})$/.exec(intent.text.trim()) : null, slip = after && !towns!.named(after[2]).length ? towns!.like(after[2], home)[0] : undefined;
  const written: Tail | null = whole ?? (slip ? { town: slip, head: after![1], prep: false } : towns && intent.kind === 'name' && !addressLike ? towns.unfinished(intent.text, near) : null);
  let tail: TailPlace | undefined = written ? { name: written.town.name, at: written.town.at, cc: written.town.cc, town: true, ...(whole ? {} : { guess: true }), strong: !!whole && (!!written.country || written.town.pop >= 5000 || written.town.links >= 80), ...(written.country && !written.town.whole ? { land: true } : {}), ...(written.town.short ? { short: true } : {}) } : undefined;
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
  let over = false, weights: Map<string, number> | undefined;
  const state = (done: boolean): Progress => {
    const r = ranked(q, intent.text, lists, near, tails(), addressLike, weights), first = r.hits[0];
    // «Shushi» es una ciudad de Azerbaiyán, y también «sushi» mal escrito: si lo que se llama así queda lejos y no lo conoce todo el mundo, no es seguro
    const slip = r.sure && !!shown.also?.guess && !!near && dist(first.at, near) > 60000 && (first.imp ?? 0) < 0.87, sure = r.sure && !slip, why = slip ? 'fuera' as const : r.why;
    return {
      intent: shown, pending: done ? [] : [...pending], failed: [...new Set(done ? [...failed, ...pending] : failed)], place: tail, done, sure, ...(why ? { why } : {}),
      hits: r.hits.map((p) => { const f = filled.get(p.id); return f ? { ...p, address: betterAddress(f.address, p.address), tags: { ...(f.tags ?? {}), ...(p.tags ?? {}) }, osm: f.osm ?? p.osm, live: { ...f.live!, ...(p.live ?? {}), date: f.live!.date } } : p; }),
    };
  };
  const emit = () => !signal?.aborted && onProgress?.(state(over));
  const finish = async () => { await small; over = true; return state(true); };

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
  const small = withHamlet(intent, near, home, env.atlas, signal).then((i) => { if (i !== intent) { shown = i; emit(); } }, () => {});
  /** Paquetes de lugares. Si falta el de un país, se dice en `noPack` y se tira de las demás fuentes. */
  const noPack = new Set<string>();
  const packs = (t: Tokens, ccs: string[], at: LngLat | null, radius?: number, loose = false) =>
    ask('lugares', async () => {
      const r = await env.atlas!.byName(t, { ccs, at, radius, signal, loose });
      for (const c of r.missing) noPack.add(c);
      return r.places;
    });
  /**
   * Lo más conocido del mundo y los aeropuertos: «Parque nacional Sangay» o «SVG» desde cualquier sitio, aunque no haya
   * paquete de ese país. Solo lo que encaja del todo, para no llenar de catedrales lejanas la búsqueda de una de aquí.
   */
  const odd = q.key.filter((w) => !COMMON.has(w) && w.length >= 3);
  const fits = (t: Tokens, p: Place) => { const l = namesOf(p).map((n) => match(t, n)); return l.some((m) => m.exact) || ((t.key.length > 1 || odd[0]?.length >= 5) && l.some((m) => m.complete)); };
  const world = (loose = false) => ask('lugares', async () => {
    const own = new Set([...here, tail?.cc, home]);
    const [a, b] = await Promise.all([
      odd.length ? env.atlas!.byName(q, { ccs: ['ZZ'], at: near, signal, limit: 30, loose }) : null,
      // «aeropuerto de Londres»: los datos dicen «London», pero se sabe dónde está
      tail && written ? env.atlas!.byName(tokens(written.head), { ccs: ['ZZ'], at: tail.at, radius: 70000, signal, limit: 30 }) : null,
    ]);
    const l = (a?.places ?? []).filter((p) => loose || fits(q, p)), far = (b?.places ?? []).filter((p) => dist(p.at, tail!.at) < 70000 && namesOf(p).some((n) => match(tokens(written!.head), n).complete)).sort((x, y) => (y.imp ?? 0) - (x.imp ?? 0));
    return [...l.slice(0, 10), ...far.filter((p) => !l.some((x) => x.id === p.id)).slice(0, 10)].filter((p) => { const c = countryAt(p.at); return !c || !own.has(c) || noPack.has(c) || p.kind === 'Aeropuerto'; });
  });
  /**
   * Un sitio de cualquier parte del mundo: se mira en qué países hay sitios con todas esas palabras en el nombre y se abren los
   * paquetes de los más probables. Así «Lion Crep» o «Kinderdijk» salen desde España sin depender de ningún buscador ajeno.
   */
  let likely: string[] = [], asked: Promise<{ cc: string; hits: number }[]> | null = null;
  /** Se pregunta ya mientras se mira lo de aquí: leer el índice son dos viajes. */
  const lands = () => (asked ??= env.words!().then((w) => (w && !signal?.aborted ? w.countries(q.key, new Set([...here, home, 'ZZ', ...(tail?.cc ? [tail.cc] : [])]), signal) : [])).catch(() => []));
  const abroad = async (loose = false) => {
    const l = await lands();
    if (!l.length || signal?.aborted) return;
    const best = l.filter((c) => c.hits === l[0].hits).slice(0, 5);
    likely = best.map((c) => c.cc);
    await Promise.all(best.map((c) => ask('mundo', async () => (await env.atlas!.byName(q, { ccs: [c.cc], at: null, signal, limit: 30, loose })).places.filter((p) => loose || fits(q, p)).slice(0, 10))));
  };
  /**
   * El nomenclátor de la app no trae los municipios pequeños ni todos sus nombres: «Elizetxe Errigoiti» es el de Rigoitia, y
   * «Arregi Brastegi», el de Berástegui. Se mira en la lista oficial del país, y solo se da por bueno si allí hay algo que encaje.
   */
  const village = async () => {
    if (!env.atlas?.munis || addressLike || intent.kind !== 'name' || (tail && !tail.guess)) return;
    const l = await env.atlas.munis(home, signal).catch(() => [] as AtlasMuni[]), old = tail;
    for (const m of muniTails(intent.text, l, near).slice(0, 3)) {
      const at: LngLat = [(m.muni.box[0] + m.muni.box[2]) / 2, (m.muni.box[1] + m.muni.box[3]) / 2], [w, s, e, n] = m.muni.box, t = tokens(m.head), head = new Set(t.key);
      await packs(t, [home], at, 15000);
      if (signal?.aborted) return;
      tail = { name: m.muni.name, at, cc: home, town: true, guess: m.guess, said: [...q.key.filter((x) => !head.has(x)), ...tokens(m.muni.alt ?? '').key], r: Math.max(3000, dist(at, [e, n])), inside: (p) => p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n };
      if (rankAll(q, intent.text, lists, near, tail, addressLike).some((p) => p.quality !== 'partial' && dist(p.at, at) < tail!.r! + 3000)) return emit();
      tail = old;
    }
  };
  /** «Steak House New Orlens»: la ciudad, con una errata y sin coma. Solo una grande (de otro país, muy grande) o de por aquí, y solo si allí hay algo que encaje. */
  const mistyped = async () => {
    if (!towns || !env.atlas || addressLike || intent.kind !== 'name' || tail) return;
    const words = intent.text.trim().split(/[\s,;()]+/).filter(Boolean);
    for (let n = Math.min(3, words.length - 1); n >= 1; n--) {
      const w = words.slice(-n).join(' '), head = words.slice(0, -n).join(' ').replace(/\s+(de|en|del|in)$/i, ''), h = tokens(head);
      if (fold(w).length < 6 || /\d/.test(w) || towns.named(w).length || !h.key.some((x) => x.length >= 3)) continue;
      const t = towns.like(w, home, undefined, 300000).find((x) => x.pop >= 50000 || (near && dist(x.at, near) < 100000));
      if (!t) continue;
      const r = reachOf(t.pop), seen = new Set(h.key);
      await packs(h, [t.cc], t.at, r + 5000);
      if (signal?.aborted) return;
      tail = { name: t.name, at: t.at, cc: t.cc, town: true, guess: true, r, said: q.key.filter((x) => !seen.has(x)) };
      if (rankAll(q, intent.text, lists, near, tail, addressLike).some((p) => p.quality !== 'partial' && dist(p.at, t.at) < r + 5000)) return emit();
      tail = undefined;
    }
  };
  /** Una dirección con la ciudad mal escrita («Sant Fructuós 5, Brcelona»): ningún callejero la encuentra. Se corrige y se vuelve a preguntar. */
  const fixTown = async () => {
    if (!addressLike || tail || !towns || intent.kind !== 'name') return;
    const words = intent.text.trim().split(/[\s,;()]+/).filter(Boolean);
    for (let n = Math.min(3, words.length - 1); n >= 1; n--) {
      const w = fold(words.slice(-n).join(' ')), t = w.length >= 6 && !/\d/.test(w) && !towns.named(w).length ? towns.like(w, home, (at) => !near || dist(at, near) < 300000)[0] : undefined;
      if (!t || (t.pop < 20000 && !(near && dist(t.at, near) < 60000))) continue;
      const head = words.slice(0, -n).join(' ').replace(/[,;]+$/, '').replace(/\s+(de|en|del)$/i, ''), text2 = `${head}, ${t.name}`, g = officialGeocoder(home), h = new Set(tokens(head).key);
      tail = { name: t.name, at: t.at, cc: t.cc, town: true, guess: true, strong: true, r: reachOf(t.pop), said: q.key.filter((x) => !h.has(x)) };
      await Promise.all([home === 'ES' ? ask('cartociudad', () => carto(env, text2, t.at, signal)) : null, g ? ask('oficial', () => g(from(env), text2, t.at, signal)) : null, ask('osm', () => photon(env, text2, t.at, 0.6, signal)), env.atlas ? packs(tokens(head), [home], t.at, 15000) : null]);
      return;
    }
  };
  /** Nada lleva todas las palabras: lo que lleve las que más distinguen y nada que no se haya pedido, en el país, entre lo más conocido del mundo y donde haya algo con esas palabras. */
  const rescue = async () => {
    if (!env.atlas || addressLike || intent.kind !== 'name' || q.key.length < 2 || hasComplete()) return;
    weights = online && env.words ? await env.words().then((w) => w?.weights?.(q.key, signal)).catch(() => undefined) : undefined;
    if (signal?.aborted) return;
    // Cada país por su lado: cuarenta conjuntos históricos de aquí no dejaban sitio al bazar de Tabriz
    const ccs = [...new Set([tail?.cc, ...here, home].filter((x): x is string => !!x))].slice(0, 3);
    await Promise.all([...ccs.map((cc) => packs(q, [cc], cc === tail?.cc ? tail.at : near, undefined, true)), world(true), weights ? abroad(true) : null]);
  };
  /** Dirección, teléfono y horario de los primeros resultados: el índice de nombres solo trae lo justo. */
  const fill = async () => {
    if (!env.atlas) return;
    const l = state(false).hits.filter((p) => p.live?.ref && !p.tags?.['atajo:cat'] && !filled.has(p.id) && (p.id.startsWith('lp:') || !hasDoor(p.address))).slice(0, 8);
    await Promise.all(l.map(async (p) => { const f = await env.atlas!.full(p, signal).catch(() => null); if (f) filled.set(p.id, f); }));
    if (l.length) emit();
  };
  /** Con una errata, lo primero es lo de aquí al lado (o lo de la población que se ha dicho) que se llama casi así. */
  const alike = async () => {
    const spot = tail && !tail.guess && !tail.wide ? tail.at : near;
    if (!env.atlas?.like || !spot || addressLike || intent.kind !== 'name') return;
    const now = state(false);
    if (now.sure || now.hits.some((p) => p.quality === 'exact' && (dist(p.at, spot) < 30000 || (p.imp ?? 0) >= 0.35))) return;
    await ask('lugares', () => env.atlas!.like!(spot === near ? q : tokens(written?.head ?? intent.tail?.head ?? intent.text), spot, { signal, ...(online ? {} : { cells: 60 }) }));
  };
  /**
   * «Alhanbra»: alguna tienda lo escribe así, y casi seguro que se busca la Alhambra. Entre lo más conocido del mundo, lo que se llama casi igual;
   * de un país con paquete se trae su ficha de allí, que es más completa.
   */
  const famous = async (after?: Promise<unknown>) => {
    // (un pueblo está en cincuenta Wikipedias, y no por eso es más conocido que la Alhambra: el Alhambra de Ciudad Real no basta)
    const fame = (p: Place) => (p.imp ?? 0) * (PLACE_KINDS.has(p.kind ?? '') && p.kind !== 'Ciudad' ? 0.45 : 1);
    const enough = () => state(false).hits.some((p) => p.quality !== 'partial' && (fame(p) >= 0.5 || (p.quality === 'exact' && near && dist(p.at, near) < 30000)));
    if (!env.atlas || addressLike || intent.kind !== 'name' || signal?.aborted || enough()) return;
    await ask('lugares', async () => {
      const l = (await env.atlas!.byName(q, { ccs: ['ZZ'], at: null, signal, limit: 12, slip: true })).places.filter((p) => (p.imp ?? 0) >= 0.5 && namesOf(p).some((n) => match(q, n).complete)).slice(0, 3);
      // Con lo de aquí al lado ya puede haber bastado
      if (after) { await after; if (enough()) return []; }
      return Promise.all(l.map(async (p) => {
        const cc = countryAt(p.at), own = cc ? await env.atlas!.byName(tokens(p.name), { ccs: [cc], at: p.at, radius: 2000, signal, limit: 4 }).catch(() => null) : null;
        return own?.places.find((x) => dist(x.at, p.at) < 1500 && (x.imp ?? 0) >= 0.35) ?? p;
      }));
    });
  };
  const hasComplete = () => rankAll(q, intent.text, lists, near, tails(), addressLike).some((p) => p.quality !== 'partial');

  if (!online) {
    const l: Promise<unknown>[] = [];
    if (env.offline) l.push(ask('offline', () => env.offline!.search(intent.text, near)));
    if (env.atlas) { if (tail) l.push(packs(tokens(written!.head), [tail.cc!], tail.at)); l.push(packs(q, here.length ? here : [home], near)); }
    if (env.known) l.push(ask('propios', () => env.known!(q)));
    await Promise.all(l);
    if (opts.deep) { await alike(); await famous(); if (!hasComplete()) await village(); if (!hasComplete()) await mistyped(); await rescue(); }
    if (!lists.flat().length) failed.push('red');
    else await fill();
    await small;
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

  if (opts.deep) {
    if (env.atlas && env.words && intent.kind === 'name' && !addressLike && !written?.country && !state(false).sure) void lands();
    const close = alike();
    await Promise.all([close, famous(close)]);
    if (signal?.aborted) return state(true);
  }

  // 2. Si nada encaja del todo, o Photon no ha contestado: variantes, más radio, el callejero oficial
  // y Nominatim (que tiene lo de OpenStreetMap aunque Photon esté caído)
  const photonDown = failed.includes('osm') || pending.has('osm');
  // (también si lo de aquí lleva algo más que lo escrito: puede haber en otra parte uno que se llame justo así)
  const now = state(false), settled = now.sure && (now.hits[0]?.quality === 'exact' || (now.hits[0]?.imp ?? 0) >= 0.35 || !!tail);
  const far = opts.deep && env.atlas && env.words && intent.kind === 'name' && !addressLike && !written?.country && !settled ? abroad().catch((e) => { if (signal?.aborted) throw e; }) : null;
  if (!hasComplete() || (photonDown && !(env.atlas && !noPack.size && !addressLike))) {
    if (opts.deep && !hasComplete()) await (addressLike ? fixTown() : village());
    if (signal?.aborted) return state(true);
    if (opts.deep && !hasComplete()) await mistyped();
    if (signal?.aborted) return state(true);
    // Lo que se parece sale ya de los datos propios, sin esperar a que contesten los servicios de fuera
    const second: Promise<unknown>[] = opts.deep ? [rescue()] : [];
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
  if (opts.deep && !weights) { await rescue(); if (signal?.aborted) return state(true); }
  await fill().catch(() => {});
  return finish();
}
