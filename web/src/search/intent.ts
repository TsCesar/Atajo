import { abroad } from './abroad.ts';
import { fold } from './text.ts';

/**
 * Qué quiere decir lo escrito: coordenadas, código postal, una categoría («gasolineras cerca de mí»,
 * «restaurante italiano abierto») o un nombre («Karting GP de León»), con dónde buscar y matices
 * (abierto, barato, cocina, marca, con niños). Sin red y sin dependencias: se prueba aparte.
 */

export type Where =
  | { kind: 'me' }
  | { kind: 'place'; name: string }
  | { kind: 'landmark'; name: string }
  | { kind: 'along'; to: string }
  | { kind: 'route' }
  | { kind: 'dest' };

export interface Intent {
  raw: string;
  kind: 'postcode' | 'category' | 'name';
  /** lo que queda para buscar por nombre, sin «cerca de mí», «abierto», etc. */
  text: string;
  /**
   * «… de León», «… en Ponferrada»: quizá sea el sitio donde buscar y no parte del nombre. Se comprueba
   * con un buscador antes de usarlo (ver engine.ts); `head` es lo buscado sin esa coletilla.
   */
  tail?: { name: string; head: string };
  /**
   * Sin preposición («Museo Guggenheim Bilbao», «Burger King Astorga»): las últimas palabras pueden ser
   * una ciudad. Solo se acepta si es una ciudad o un municipio (no una aldea con ese nombre).
   */
  bare?: { name: string; head: string }[];
  postcode?: string;
  /** categoría de la app (ver CATEGORIES) */
  category?: string;
  where?: Where;
  open?: boolean;
  cheap?: boolean;
  /** valor de cuisine en OpenStreetMap */
  cuisine?: string;
  /** marca u operador («Mercadona», «BMW», «Repsol») */
  brand?: string;
  /** «qué visitar/ver/hacer»: es una pregunta para Qué ver cerca */
  visit?: boolean;
  family?: boolean;
}

/** Palabras de categoría (ya sin tildes) → categoría. Se mira primero lo más largo. */
const CATEGORY_WORDS: [RegExp, string][] = [
  [/\b(area|areas) de (servicio|descanso)\b/, 'services'],
  [/\b(estacion|estaciones) de servicio\b|\b(gasolinera|gasolineras|surtidor|repostar|gasolina barata|gasoil|gasoleo)\b/, 'fuel'],
  [/\b(punto|puntos) de (carga|recarga)\b|\b(cargador|cargadores|electrolinera|electrolineras|recargar)\b/, 'charge'],
  [/\b(centro|centros) (comercial|comerciales)\b/, 'mall'],
  [/\b(centro|centros) de salud\b|\b(ambulatorio|ambulatorios|consultorio|consultorios|centro medico|centros medicos)\b/, 'clinic'],
  [/\burgencias\b/, 'er'],
  [/\b(hospital|hospitales)\b/, 'hospital'],
  [/\b(farmacia|farmacias)\b/, 'pharmacy'],
  [/\b(cajero|cajeros)\b/, 'atm'],
  [/\b(banco|bancos|sucursal bancaria)\b/, 'bank'],
  [/\b(aparcamiento|aparcamientos|parking|parkings|aparcar|estacionar)\b/, 'parking'],
  [/\b(supermercado|supermercados|super|hipermercado|alimentacion)\b/, 'market'],
  [/\b(taller|talleres|mecanico|neumaticos)\b/, 'repair'],
  [/\b(lavado de coches|lavadero|autolavado)\b/, 'carwash'],
  [/\b(hotel|hoteles|hostal|hostales|alojamiento|alojamientos|dormir|pension)\b/, 'hotel'],
  [/\b(camping|campings)\b/, 'camping'],
  [/\b(aseo|aseos|bano|banos|servicios publicos|wc)\b/, 'wc'],
  [/\b(cafeteria|cafeterias|cafe|cafes|desayunar|merendar)\b/, 'cafe'],
  [/\b(bar|bares|pub|pubs|tapas|tomar algo)\b/, 'bar'],
  [/\b(comida rapida|hamburgueseria|hamburguesa)\b/, 'fastfood'],
  [/\b(restaurante|restaurantes|comer|cenar|almorzar|pizzeria|marisqueria|asador|sidreria)\b/, 'food'],
  [/\b(panaderia|panaderias)\b/, 'bakery'],
  [/\b(estacion|estaciones) de (tren|ferrocarril|renfe)\b/, 'train'],
  [/\b(estacion|estaciones) de autobus(es)?\b/, 'bus'],
  [/\b(aeropuerto|aeropuertos)\b/, 'airport'],
  [/\b(policia|guardia civil|comisaria)\b/, 'police'],
  [/\b(correos|oficina de correos)\b/, 'post'],
  [/\b(lavanderia|lavanderias|tintoreria|tintorerias)\b/, 'laundry'],
  [/\b(alquiler|alquilar) (de )?(coche|coches|vehiculos|furgonetas?)\b|\brent a car\b/, 'rental'],
  [/\b(museo|museos)\b/, 'museum'],
  [/\b(mirador|miradores)\b/, 'viewpoint'],
  [/\bbomberos\b/, 'fire'],
  [/\b(parque|parques)\b/, 'park'],
  [/\b(playa|playas)\b/, 'beach'],
  [/\b(polideportivo|polideportivos|gimnasio|gimnasios|piscina|piscinas|instalaciones deportivas|campo de futbol|pabellon)\b/, 'sport'],
  [/\b(karting|kartings|circuito de karts)\b/, 'karting'],
  [/\b(colegio|colegios|instituto|institutos|escuela|escuelas|universidad)\b/, 'school'],
  [/\b(ayuntamiento|ayuntamientos|casa consistorial)\b/, 'townhall'],
  [/\b(poligono|poligonos) industrial(es)?\b/, 'industrial'],
  [/\b(autocaravana|autocaravanas)\b/, 'motorhome'],
  [/\b(aparcar|aparcamientos?|parking) (el |para |de )?(camion|camiones|trailers?)\b/, 'truck-parking'],
  [/\badblue\b/, 'truck-adblue'],
  [/\bbasculas?\b/, 'truck-scale'],
  [/\btaller(es)? (de |para )?camion(es)?\b/, 'truck-repair'],
];

/** Categorías que, escritas solas, son una búsqueda de sitios de ese tipo y no de un nombre. */
const PLURAL_OR_GENERIC = /^(gasolineras?|estaciones? de servicio|restaurantes?|cafeterias?|bares|bar|farmacias?|hospitales|cajeros?|bancos|aparcamientos?|parkings?|supermercados?|super|talleres?|hoteles?|hostales?|alojamientos?|aseos?|banos?|cargadores?|puntos? de (re)?carga|electrolineras?|centros comerciales|centros? de salud|panaderias?|museos|miradores|parques|playas|polideportivos?|gimnasios?|piscinas?|kartings?|colegios|institutos|campings?|areas? de (servicio|descanso)|comida rapida|lavaderos?|policia|correos|urgencias|poligonos? industriales?|adblue|basculas?|aeropuertos|estaciones de (tren|ferrocarril|autobus|autobuses)|ayuntamientos|(area|areas) (de|para) autocaravanas|(parques de )?bomberos|lavanderias?|tintorerias?|alquiler (de )?(coches|vehiculos|furgonetas)|rent a car)$/;

/** Estas, en singular, solo si van solas o con «en»: «hospital en León» es un tipo de sitio; «Museo del Prado» y «Aeropuerto de León», nombres. */
const SINGLE = /^(hospital|museo|mirador|parque|playa|colegio|instituto|centro comercial|poligono industrial|aeropuerto|ayuntamiento|parque de bomberos|estacion de (tren|ferrocarril|autobus|autobuses))$/;
/** Tipos de sitio de varias palabras: su «de» no es el de un lugar («centros de salud en León»). */
const COMPOUND = /^((?:centros?|estacion(?:es)?|puntos?|areas?|parques?|poligonos?|alquiler) (?:(?:de|para) )?(?:salud|servicio|descanso|autocaravanas|tren|ferrocarril|autobus(?:es)?|(?:re)?carga|bomberos|coches|vehiculos|furgonetas|industrial(?:es)?|comercial(?:es)?))\s(en|de|del)\s+((?:la |el |los |las )?[a-zñ][a-zñ]+(?: (?:de |del |la |el )?[a-zñ]+){0,2})$/;
const generic = (s: string, alone: boolean) => PLURAL_OR_GENERIC.test(s) || (alone && SINGLE.test(s));
/** Tipo de sitio escrito en plural («farmacias»): con un pueblo detrás, aunque falte «en», es la lista de ese pueblo. */
export const isPluralKind = (s: string) => { const f = fold(s); return /s$/.test(f) && !SINGLE.test(f) && PLURAL_OR_GENERIC.test(f); };

const CUISINE: [RegExp, string][] = [
  [/\b(italian[oa]s?|pizza|pizzeria|pasta)\b/, 'italian'],
  [/\b(chin[oa]s?)\b/, 'chinese'],
  [/\b(japones[ae]?s?|sushi)\b/, 'japanese'],
  [/\b(mexican[oa]s?|tacos)\b/, 'mexican'],
  [/\b(indi[oa]s?|hindu)\b/, 'indian'],
  [/\b(kebab|turc[oa]s?)\b/, 'kebab'],
  [/\b(hamburgues[ae]s?|burger)\b/, 'burger'],
  [/\b(vegetarian[oa]s?|vegan[oa]s?)\b/, 'vegetarian'],
  [/\b(marisco|marisqueria)\b/, 'seafood'],
  [/\b(asador|parrilla|brasa)\b/, 'grill'],
  [/\b(tapas)\b/, 'tapas'],
  [/\b(gallego|asturian[oa]|vasc[oa]|leones[ae]?|castellan[oa]|tradicional|regional|casera?)\b/, 'regional'],
];

/** Marcas frecuentes en España y su categoría (para «Mercadona cerca de mí» o «Taller BMW»). */
const BRANDS: [RegExp, string, string][] = [
  [/\bmercadona\b/, 'Mercadona', 'market'], [/\blidl\b/, 'Lidl', 'market'], [/\bcarrefour\b/, 'Carrefour', 'market'], [/\bdia\b/, 'Dia', 'market'],
  [/\balcampo\b/, 'Alcampo', 'market'], [/\beroski\b/, 'Eroski', 'market'], [/\baldi\b/, 'Aldi', 'market'], [/\bgadis\b/, 'Gadis', 'market'],
  [/\bfroiz\b/, 'Froiz', 'market'], [/\bconsum\b/, 'Consum', 'market'], [/\bbm\b/, 'BM', 'market'], [/\bahorramas\b/, 'Ahorramas', 'market'],
  [/\brepsol\b/, 'Repsol', 'fuel'], [/\bcepsa\b/, 'Cepsa', 'fuel'], [/\bmoeve\b/, 'Moeve', 'fuel'], [/\bgalp\b/, 'Galp', 'fuel'], [/\bshell\b/, 'Shell', 'fuel'],
  [/\bbp\b/, 'BP', 'fuel'], [/\bballenoil\b/, 'Ballenoil', 'fuel'], [/\bplenoil\b/, 'Plenoil', 'fuel'], [/\bpetronor\b/, 'Petronor', 'fuel'],
  [/\bbmw\b/, 'BMW', 'repair'], [/\bmercedes\b/, 'Mercedes', 'repair'], [/\baudi\b/, 'Audi', 'repair'], [/\bseat\b/, 'Seat', 'repair'],
  [/\brenault\b/, 'Renault', 'repair'], [/\btoyota\b/, 'Toyota', 'repair'], [/\bford\b/, 'Ford', 'repair'], [/\bvolkswagen|\bvw\b/, 'Volkswagen', 'repair'],
  [/\bcitroen\b/, 'Citroën', 'repair'], [/\bpeugeot\b/, 'Peugeot', 'repair'], [/\bkia\b/, 'Kia', 'repair'], [/\bhyundai\b/, 'Hyundai', 'repair'],
  [/\bopel\b/, 'Opel', 'repair'], [/\bnissan\b/, 'Nissan', 'repair'], [/\bdacia\b/, 'Dacia', 'repair'], [/\bnorauto\b/, 'Norauto', 'repair'], [/\bmidas\b/, 'Midas', 'repair'],
  [/\btesla\b/, 'Tesla', 'charge'], [/\biberdrola\b/, 'Iberdrola', 'charge'], [/\bzunder\b/, 'Zunder', 'charge'], [/\bionity\b/, 'Ionity', 'charge'],
  [/\bmcdonalds?\b/, "McDonald's", 'fastfood'], [/\bburger king\b/, 'Burger King', 'fastfood'], [/\btelepizza\b/, 'Telepizza', 'fastfood'], [/\bkfc\b/, 'KFC', 'fastfood'],
  [/\bstarbucks\b/, 'Starbucks', 'cafe'], [/\bikea\b/, 'IKEA', 'mall'], [/\bleroy merlin\b/, 'Leroy Merlin', 'mall'], [/\bdecathlon\b/, 'Decathlon', 'mall'],
  [/\bel corte ingles\b/, 'El Corte Inglés', 'mall'], [/\bparador\b/, 'Parador', 'hotel'], [/\bnh\b/, 'NH', 'hotel'],
];

/** Coletillas de lugar al final: «… cerca de mí», «… de camino a Madrid», «… en Ponferrada». */
const WHERE: [RegExp, (m: RegExpExecArray) => Where][] = [
  [/\s*\b(cerca de mi|cerca de aqui|por aqui|aqui cerca|cerca|cercan[oa]s?|cercan[oa]|mas cercan[oa]s?)\s*$/, () => ({ kind: 'me' })],
  [/\s*\b(de camino a|camino de|camino a|en (la )?ruta (a|hacia)|yendo a|hacia)\s+(.+)$/, (m) => ({ kind: 'along', to: m[4].trim() })],
  [/\s*\b(en mi ruta|en la ruta|por el camino|de camino|en el camino)\s*$/, () => ({ kind: 'route' })],
  [/\s*\b(en el destino|cerca del destino|al llegar|en destino)\s*$/, () => ({ kind: 'dest' })],
  [/\s*\b(cerca|al lado|junto a|alrededor) del?\s+((?:la |el |los |las )?[a-zñ0-9][a-zñ0-9 ]{2,})$/, (m) => ({ kind: 'landmark', name: m[2].trim() })],
];

const FILLER = /\b(busca(r|me)?|quiero|necesito|donde (hay|esta|puedo)|dime|un[ao]?s?|algun[oa]?s?|el mas|la mas|los mas|las mas|que este|que esten|ahora mismo|ahora|por favor)\b/g;

/** Órdenes al principio, sobre todo al dictar: «busca…», «llévame a…». */
const LEAD = /^\s*(?:por favor,? )?(?:b[uú]sca(?:r|me|nos)?|busco|encuentra(?:me)?|ll[eé]va(?:me|nos) (?:a|hasta|hacia)(?:l)?|ir (?:a|hasta)(?:l)?|navega(?:r)? (?:a|hasta|hacia)(?:l)?|quiero (?:ir|llegar) (?:a|hasta)(?:l)?|vamos (?:a|hasta)(?:l)?|(?:d[oó]nde|por d[oó]nde) (?:est[aá]n?|queda|cae|anda)|c[oó]mo (?:llego|llegar|ir|voy|se va|se llega) (?:a|hasta)(?:l)?|(?:indicaciones|ruta|direcci[oó]n) (?:a|para|hasta|hacia)(?:l)?|ens[eé][nñ]ame|mu[eé]strame)\s+/i;

export function parseIntent(raw: string): Intent {
  const clean = abroad(raw.trim().replace(/^[¿¡\s]+|[?!\s]+$/g, '').replace(LEAD, '').trim() || raw.trim());
  let s = fold(clean);
  const out: Intent = { raw, kind: 'name', text: clean };
  // Código postal español (01000-52999), solo o con «CP»
  const cp = /^(?:cp\s*)?((?:0[1-9]|[1-4]\d|5[0-2])\d{3})$/.exec(s);
  if (cp) return { ...out, kind: 'postcode', postcode: cp[1], text: cp[1] };

  // Explore: «qué visitar/ver/hacer (con niños) (cerca de mí)»
  if (/\b(que|q) (visitar|ver|hacer)\b|\bsitios para visitar\b|\blugares (para visitar|de interes|turisticos)\b|\bturismo\b/.test(s)) {
    out.visit = true;
    out.family = /\b(con (los )?(niños|ninos|crios|peques|familia)|en familia|para niños|infantil)\b/.test(s);
  }
  if (/\babiert[oa]s?\b(\s+ahora)?/.test(s)) {
    out.open = true;
    s = s.replace(/\babiert[oa]s?\b(\s+ahora)?/, ' ');
  }
  if (/\b(barat[oa]s?|economic[oa]s?|mas barat[oa]s?|low cost|buen precio)\b/.test(s)) {
    out.cheap = true;
    s = s.replace(/\b(mas )?(barat[oa]s?|economic[oa]s?)\b|\blow cost\b|\bbuen precio\b/, ' ');
  }
  for (const [re, f] of WHERE) {
    const m = re.exec(s);
    if (m) {
      out.where = f(m);
      s = s.slice(0, m.index);
      break;
    }
  }
  for (const [re, c] of CUISINE) {
    if (re.test(s)) {
      out.cuisine = c;
      break;
    }
  }
  for (const [re, name, cat] of BRANDS) {
    if (re.test(s)) {
      out.brand = name;
      out.category ??= cat;
      break;
    }
  }
  for (const [re, c] of CATEGORY_WORDS) {
    if (re.test(s)) {
      out.category = c === 'market' && out.brand && out.category !== 'market' ? out.category : c;
      break;
    }
  }
  const words = s.replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
  // «… en Ponferrada» / «… de León» al final (una a tres palabras): posible sitio donde buscar
  let rest = words, by = '';
  // («Centros de salud» y «estación de tren» no están «en Salud» ni «en Tren»)
  if (!out.where && !(out.category && generic(words, true))) {
    const m = COMPOUND.exec(words) ?? /^(.+?)\s(en|de|del)\s+((?:la |el |los |las )?[a-zñ][a-zñ]+(?: (?:de |del |la |el )?[a-zñ]+){0,2})$/.exec(words);
    if (m && m[1].length >= 2) {
      const head = clean.replace(new RegExp(`\\s+(en|de|del)\\s+${m[3].split(' ').map(() => '\\S+').join('\\s+')}\\s*$`, 'i'), '');
      out.tail = { name: m[3], head: head && head !== clean ? head : m[1] };
      rest = m[1]; by = m[2];
    }
  }
  rest = rest.replace(/\b(italian[oa]s?|chin[oa]s?|japones[ae]?s?|mexican[oa]s?|indi[oa]s?|vegetarian[oa]s?|vegan[oa]s?)\b/g, ' ').replace(/\s+/g, ' ').trim();
  if (out.category && (generic(rest, !out.tail || by === 'en') || !rest || (out.brand && fold(out.brand) === rest) || (out.brand && rest.split(' ').length <= 2))) out.kind = 'category';
  if (out.visit) out.kind = 'category';
  if (!out.tail && !out.where && out.kind !== 'postcode') {
    const w = clean.split(/\s+/);
    const c: { name: string; head: string }[] = [];
    for (const n of [2, 1]) if (w.length > n && w.slice(0, -n).join(' ').length >= 3) c.push({ name: fold(w.slice(-n).join(' ')), head: w.slice(0, -n).join(' ').replace(/[,;]+$/, '') });
    if (c.length && !/\d/.test(clean)) out.bare = c;
  }
  // «Gasolineras de León»: la coletilla es el sitio
  if (out.kind === 'category' && out.tail && !out.where) out.where = { kind: 'place', name: out.tail.name };
  out.text = out.kind === 'name' ? clean.replace(/\s+(cerca de m[ií]|cerca de aqu[ií]|por aqu[ií]|abiert[oa]s?( ahora)?)$/i, '') : rest;
  return out;
}
