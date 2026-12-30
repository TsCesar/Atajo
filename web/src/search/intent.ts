import type { LngLat } from '../util/geo.ts';
import { lang } from '../i18n/index.ts';
import { CATEGORIES } from './catalog.ts';
import { centreOf, isSide } from './centre.ts';
import { fold } from './text.ts';
import { NOT_A_SLIP, roadIn, saidAt, sensesOf, typeLike, type Sense } from './sense.ts';
import { inSpanish, localWord, wholeIn, type Context } from './tongues.ts';
import { cuisineBefore, cuisineIn, typeAt, typeOf, type Found } from './words.ts';

/**
 * Qué quiere decir lo escrito: coordenadas, código postal, una categoría («gasolineras cerca de mí»,
 * «restaurante italiano abierto») o un nombre («Karting GP de León»), con dónde buscar y matices
 * (abierto, barato, cocina, marca, con niños). Sin red y sin dependencias: se prueba aparte.
 */

export type Where =
  | { kind: 'me' }
  /** la zona que se ve en el mapa */
  | { kind: 'view' }
  /** el municipio entero donde se está */
  | { kind: 'muni' }
  /** una provincia o región: sin nombre, la de aquí */
  | { kind: 'region'; name?: string; cc?: string }
  | { kind: 'country'; cc: string; name: string }
  /** `small`: una aldea o un barrio, que no es un municipio: se busca alrededor de ella */
  | { kind: 'place'; name: string; cc?: string; at?: LngLat; small?: boolean }
  | { kind: 'landmark'; name: string }
  /** a pie de una carretera: «A-66», «N-630» */
  | { kind: 'road'; ref: string }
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
  /** «24 horas» */
  allday?: boolean;
  /** «de guardia»: no hay datos abiertos que lo digan, y se avisa */
  guard?: boolean;
  /** «los mejores»: no hay valoraciones fiables, y se avisa */
  best?: boolean;
  /** «para llevar», «accesibles», «con terraza» */
  needs?: Need[];
  /** «a menos de 5 km» */
  maxKm?: number;
  /** cocina (ver CUISINES en words.ts) */
  cuisine?: string;
  /** marca u operador («Mercadona», «BMW», «Repsol») */
  brand?: string;
  /** «qué visitar/ver/hacer»: es una pregunta para Qué ver cerca */
  visit?: boolean;
  family?: boolean;
  /**
   * Empieza por un tipo de sitio y sigue con algo que puede ser una población («farmacias Astorga», «veterinario de Mansilla») o
   * parte de un nombre («Farmacia Gran»). Lo decide el nomenclátor: ver settle().
   */
  typed?: { category: string; cuisine?: string; plural: boolean; prep: '' | 'en' | 'de'; weak?: boolean; words: string; rest: string; named: boolean };
  /** tipo de sitio en singular y una población («hotel Madrid»): se busca como nombre, y si nada se llama así, los de allí */
  also?: Intent;
  /** de `also`: hay palabras que no se han entendido («Karting GP León», «Bar Casa Pepe»): puede ser un nombre que no consta */
  loose?: boolean;
  /** se ha corregido una errata del tipo de sitio: lo que se ha entendido («sushi») */
  guess?: string;
  /** lo escrito puede querer decir también esto otro («chinos»: restaurantes o bazares) */
  others?: Sense[];
  /** está en otro idioma, y el sitio que dice no se ha reconocido */
  strange?: boolean;
  /** lo escrito sin lo que ya se ha entendido (dónde, abierto, barato…), en minúsculas */
  core?: string;
}
export type Need = 'wheelchair' | 'takeaway' | 'delivery' | 'terrace' | 'wifi' | 'dogs' | 'parking' | /** que atiendan urgencias */ 'urgent' | /** cargadores de 50 kW o más */ 'fast' | /** alojamientos sencillos */ 'simple';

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
  [/\b(?:el )?corte ingles\b/, 'El Corte Inglés', 'mall'], [/\bparador\b/, 'Parador', 'hotel'], [/\bnh\b/, 'NH', 'hotel'],
];

/** Dónde buscar: «… cerca de mí», «… de camino a Madrid», «… en todo el municipio». Van al final. */
const WHERE: [RegExp, (m: RegExpExecArray) => Where][] = [
  [/\s*\b(?:en|de|por) (?:(?:toda )?la |mi |esta )?provincia de(?:l| la)? (.+)$/, (m) => ({ kind: 'region', name: m[1].trim() })],
  [/\s*\b(?:en|de|por) (?:la |mi |esta )?(?:comunidad(?: autonoma)?|region|comarca) de(?:l| la)? (.+)$/, (m) => ({ kind: 'region', name: m[1].trim() })],
  [/\s*\b(?:en|por) (?:toda (?:la |mi )?|mi |la |esta )provincia\s*$/, () => ({ kind: 'region' })],
  [/\s*\b(?:en|por|de) (?:todo (?:el |mi )|mi |este |el )(?:municipio|pueblo|ayuntamiento)\s*$|\s*\b(?:en|por|de) (?:toda (?:la |mi )|mi |esta |la )(?:ciudad|localidad|villa)\s*$/, () => ({ kind: 'muni' })],
  [/\s+del (?:pueblo|municipio)\s*$/, () => ({ kind: 'muni' })],
  [/\s+(?:del|de mi|en mi|en el|por el|por mi) barrio\s*$|\s*\b(?:por |en )?donde (?:estoy|me encuentro|estamos)\s*$|\s*\ben (?:mi posicion|mi ubicacion|las inmediaciones|las cercanias)\s*$/, () => ({ kind: 'me' })],
  [/\s*\b(?:en|por) (?:la |esta |el )(?:zona|area) (?:visible|del mapa)\s*$|\s*\ben (?:el mapa|esta zona)\s*$/, () => ({ kind: 'view' })],
  [/\s*\b(?:lo |los |las |el |la )?(?:mas )?(?:cerca de (?:mi|aqui|nosotros)|por aqui(?: cerca)?|aqui(?: cerca| al lado| mismo)?|cerca|cercan[oa]s?|proxim[oa]s?|alrededor|a mi alrededor|en los alrededores|por la zona|por mi zona|en mi zona|near me|nearby)\s*$/, () => ({ kind: 'me' })],
  [/\s*\b(de camino a|(?<!el )camino de|camino a|en (la )?ruta (a|hacia)|yendo a|hacia)\s+(.+)$/, (m) => ({ kind: 'along', to: m[4].trim() })],
  [/\s*\b(?:en mi ruta|en la ruta|por el camino|de camino|en el camino|en ruta|durante el viaje|en mi viaje)\s*$/, () => ({ kind: 'route' })],
  [/\s*\b(?:en el destino|cerca del destino|al llegar|en destino)\s*$/, () => ({ kind: 'dest' })],
  [/\s*\b(?:(?:muy |mas |que este |que esten )?(?:cerca|cercan[oa]s?|proxim[oa]s?|al lado|junto|alrededor|en los alrededores|en las inmediaciones|en las cercanias|pegad[oa]s?|frente|enfrente|en frente|detras|delante|a la vera|a un paso|a dos pasos|a la altura|next|close)) ?(?:del|de|a|al|to)?\s+((?:la |el |los |las |the )?[\p{L}\p{N}][\p{L}\p{N} ]{1,})$/u, (m) => ({ kind: 'landmark', name: /^(?:el )?(?:mar|agua|oceano)$/.test(m[1].trim()) ? 'playa' : m[1].trim() })],
];

/** Matices de lo que se pide. El segundo dato dice qué se apunta. */
const QUALIFIERS: [RegExp, (o: Intent, m: RegExpExecArray) => void][] = [
  [/\b(?:abiert[oa]s? )?(?:las )?(?:24 ?h(?:oras|rs)?|veinticuatro horas|24 7)\b|\babiert[oa]s? toda la noche\b|\btoda la noche\b/, (o) => { o.allday = true; }],
  [/\b(?:que (?:este|esten) )?abiert[oa]s?\b(?: (?:ahora(?: mismo)?|hoy|ya|a esta hora|todavia))?|\bopen now\b/, (o) => { o.open = true; }],
  [/\bde (?:guardia|turno)\b/, (o) => { o.guard = true; }],
  [/(?<=\S )(?:de |con |para |que atiendan? )?(?:urgencias?|emergencias?)(?: veterinarias?| dentales?)?$|\b(?:de |con )(?:urgencias?|emergencias?)\b/, (o) => { (o.needs ??= []).push('urgent'); }],
  [/\b(?:l[oa]s? )?(?:mas )?(?:barat[oa]s?|economic[oa]s?)\b|\blow cost\b|\b(?:a |con )?buen precio\b|\bcheap(?:est)?\b/, (o) => { o.cheap = true; }],
  [/^(?:l[oa]s? |el )?mejor(?:es)?\s+(?=\S)|\b(?:mejor |bien )valorad[oa]s?\b|\bcon buenas (?:opiniones|resenas|valoraciones)\b|^best (?=\S)/, (o) => { o.best = true; }],
  [/\baccesibles?(?: (?:en|para) sillas? de ruedas)?\b|\bcon acceso (?:para|en) sillas? de ruedas\b|\badaptad[oa]s? (?:a|para) (?:sillas? de ruedas|discapacitados|minusvalidos)\b/, (o) => { (o.needs ??= []).push('wheelchair'); }],
  [/\bpara llevar\b|\btake ?away\b|\bto go\b/, (o) => { (o.needs ??= []).push('takeaway'); }],
  [/\b(?:con (?:envio|reparto) )?a domicilio\b/, (o) => { (o.needs ??= []).push('delivery'); }],
  [/\bcon terraza\b/, (o) => { (o.needs ??= []).push('terrace'); }],
  [/\bcon wifi\b/, (o) => { (o.needs ??= []).push('wifi'); }],
  [/\b(?:que admit[ae]n?|donde admiten|aptos? para|con) (?:perros?|mascotas?)\b|\bpet friendly\b|\bdog friendly\b/, (o) => { (o.needs ??= []).push('dogs'); }],
  [/\bcon (?:parking|aparcamiento)(?: propio)?\b/, (o) => { (o.needs ??= []).push('parking'); }],
  [/\ba (?:menos de |unos )?(\d{1,3}) ?(?:km|kilometros)(?: a la redonda| de (?:aqui|mi))?\b/, (o, m) => { o.maxKm = +m[1]; o.where ??= { kind: 'me' }; }],
];

const FILLER = /\b(busca(r|me)?|quiero|necesito|donde (hay|esta|puedo|encontrar|comprar)|dime|alg[uú]n[oa]?s?|que este|que esten|ahora mismo|ahora|por favor|un sitio (?:para|donde)|sitios donde|hay)\b/g;
/** «Qué ver en Roma», «sitios que visitar», «turismo en Astorga», «things to do in Paris»: lo contesta la guía. */
const VISIT = /\b(?:que|q) (?:se puede |hay (?:que|para) |puedo |podemos )?(?:visitar|ver|hacer)\b|\b(?:sitios|lugares|cosas|rincones) (?:para|que|a) (?:visitar|ver|hacer)\b|\b(?:sitios|lugares|puntos) (?:de interes(?: turistico)?|turisticos)\b|\batracciones turisticas\b|\bguia (?:turistica|de viaje)\b|^turismo\b|^agenda cultural\b|^(?:planes|excursiones|escapadas)(?= (?:en|por|desde|cerca|con)\b)|\b(?:things to (?:do|see)|what to (?:see|do|visit)|places to (?:visit|see)|tourist attractions|points of interest|sightseeing)\b|\b(?:que|quoi) (?:faire|voir|visiter)\b|\bsehenswurdigkeiten\b|\bcosa (?:vedere|fare|visitare)\b|\bo que (?:fazer|visitar)\b/;
const FAMILY = /\b(?:con (?:los |mis )?(?:niños|ninos|crios|peques|hijos|familia)|en familia|para (?:los )?(?:niños|ninos)|infantil(?:es)?)\b/;
const ARTICLE = /^(?:el|la|los|las|un|una|unos|unas|otro|otra|otros|otras|the|some|any)\s+(?=\S)/;

/** Órdenes al principio, sobre todo al dictar: «busca…», «llévame a…». */
const LEAD = /^\s*(?:por favor,? )?(?:b[uú]sca(?:r|me|nos)?|busco|encuentra(?:me)?|ll[eé]va(?:me|nos) (?:a|hasta|hacia)(?:l)?|ir (?:a|hasta)(?:l)?|navega(?:r)? (?:a|hasta|hacia)(?:l)?|quiero (?:ir|llegar) (?:a|hasta)(?:l)?|vamos (?:a|hasta)(?:l)?|(?:d[oó]nde|por d[oó]nde) (?:est[aá]n?|queda|cae|anda)|c[oó]mo (?:llego|llegar|ir|voy|se va|se llega) (?:a|hasta)(?:l)?|(?:indicaciones|ruta|direcci[oó]n) (?:a|para|hasta|hacia)(?:l)?|ens[eé][nñ]ame|mu[eé]strame)\s+/i;

/** Las últimas `n` palabras de lo escrito, fuera, con la preposición que las une. */
const cutTail = (clean: string, rest: string) => clean.replace(new RegExp(`[\\s,;]+(?:(?:en|de|del|in|a|à)\\s+)?${rest.split(' ').map(() => '\\S+').join('\\s+')}\\s*$`, 'i'), '').trim();
const typedOf = (f: Found, named = f.cat.named ?? false): NonNullable<Intent['typed']> => ({ category: f.cat.id, ...(f.cuisine ? { cuisine: f.cuisine } : {}), plural: f.plural, prep: f.prep, ...(f.weak ? { weak: true } : {}), words: f.words, rest: f.rest, named });

/**
 * Si lo escrito está en otro idioma, dicho en español. Con la interfaz en español, lo que ya empieza por un tipo de sitio en español se queda como está,
 * salvo que lleve un matiz de otra lengua («farmacias near me»); con la interfaz en otro idioma, manda ese.
 */
function translated(said: string, x?: Context): { text: string; unsure?: boolean; name?: string; /** lo escrito, si solo se ha cambiado cómo se llama aquí el tipo de sitio */ said?: string } {
  if (lang === 'es') {
    if (typeOf(said)) return { text: said };
    if (VISIT.test(fold(said))) { const v = inSpanish(said, x); return v && /^qué ver/.test(v.text) && v.own ? v : { text: said }; }
    const all = wholeIn(said, x?.home); if (all) return { text: all, said };
    const f = typeAt(fold(said).replace(ARTICLE, ''));
    if (f) { const s = f.rest ? inSpanish(said, x) : null; return s?.own && (s.mods >= 2 || (s.mods > 0 && !s.unsure && s.lang !== 'en')) && !/^los mejores/.test(s.text) ? s : { text: said }; }
  }
  return inSpanish(said, x) ?? { text: said };
}
export function parseIntent(raw: string, x?: Context): Intent {
  const bare0 = raw.trim().replace(/^[¿¡\s]+|[?!\s]+$/g, '');
  // «Ruta a casa» es una orden; «ruta a pie», un tipo de sitio
  const said0 = (typeAt(fold(bare0)) ? bare0 : bare0.replace(LEAD, '')).trim() || raw.trim(), told = translated(said0, x), clean = told.text;
  let s = fold(clean);
  const out: Intent = { raw, kind: 'name', text: clean, ...(told.unsure ? { strange: true } : {}) };
  // Código postal español (01000-52999), solo o con «CP»
  const cp = /^(?:cp\s*)?((?:0[1-9]|[1-4]\d|5[0-2])\d{3})$/.exec(s);
  if (cp) return { ...out, kind: 'postcode', postcode: cp[1], text: cp[1] };

  // Explore: «qué visitar/ver/hacer (con niños) (cerca de mí | en Roma)»
  if (VISIT.test(s) && !typeAt(s)) {
    out.visit = true;
    out.family = FAMILY.test(s);
    s = s.replace(FAMILY, ' ').replace(/\s+/g, ' ').trim();
  }
  /** Hasta dónde llega el tipo de sitio al principio: «centro de día» o «ayuda a domicilio» no llevan matices dentro. */
  const typeEnd = () => { const f = typeAt(s.replace(ARTICLE, '')); return f ? s.indexOf(f.words) + f.words.length : 0; };
  const take = (m: RegExpExecArray) => { s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(); };
  for (const [re, note] of QUALIFIERS) { const m = re.exec(s); if (m && m[0].trim() && m.index + m[0].length > typeEnd()) { note(out, m); if (m[0].trim() !== s) take(m); } }
  if (!out.where || out.maxKm) for (const [re, f] of WHERE) {
    const m = re.exec(s);
    // «Cerca» o «Alrededor» sueltos no son una coletilla de nada
    if (m && m.index > 0 && m.index + m[0].length > typeEnd()) { out.where = f(m); s = s.slice(0, m.index).trim(); break; }
  }
  if (out.visit) {
    const rest = s.replace(VISIT, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:en|de|del|por|desde|para|a|al|in|around|near|em|dans|nel|nella)\s+/, '');
    if (!out.where && rest.length > 1) out.where = { kind: 'place', name: rest.replace(ARTICLE, (x) => (rest.length - x.length > 3 ? '' : x)) };
    return { ...out, kind: 'category', text: clean };
  }
  // «Gasolineras en la A-66», «hotel N-630»: a pie de esa carretera, si delante va un tipo de sitio
  const road = out.where ? null : roadIn(s);
  if (road && wholeType(road.before)) { out.where = { kind: 'road', ref: road.ref }; s = road.before; }
  const words = s.replace(FILLER, ' ').replace(/\s+/g, ' ').trim().replace(ARTICLE, '');
  out.core = words;
  // Una cocina: «restaurante italiano», «comida china», «Italian food»
  const c = cuisineIn(words) ?? cuisineBefore(words);
  // «Burger King» empieza por «burger», pero es una marca
  let f = !c && BRANDS.some(([re]) => re.exec(words)?.index === 0) ? null : typeAt(c ? c.rest : words);
  if (c && f) f = { ...f, cuisine: c.id };
  // Una marca sola o con su tipo delante: «Mercadona», «Taller BMW», «gasolineras Repsol en León»
  const zone = f ? f.rest : words;
  for (const [re, name, cat] of BRANDS) {
    const m = re.exec(zone);
    if (!m || (f && f.prep)) continue;
    out.brand = name;
    const tail = `${zone.slice(0, m.index)} ${zone.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(), k = typeAt(tail), prep = /^(en|de|del)\s+/.exec(k && !f ? k.rest : tail);
    const left = (k && !f ? k.rest : tail).replace(/^(en|de|del)\s+/, ''), cats = f?.cat ?? k?.cat ?? typeAt(CAT_WORD[cat])!.cat;
    // «Bar Día de fiesta» o «Repsol Butano S.A.» son nombres; la marca con algo más detrás solo cuenta si eso es una población
    f = { cat: cats, plural: true, words: f?.words ?? k?.words ?? fold(name), rest: left, prep: prep ? (prep[1] === 'en' ? 'en' : 'de') : (k && !f ? k.prep : '') };
    break;
  }
  // Lo que no es el nombre de un tipo de sitio: «una caña», «cortarme el pelo», «chinos», «italianos en Astorga»
  // (con su artículo, si lo lleva: «una caña»)
  const said = f && (!f.rest || f.prep || f.cuisine) ? null : saidAt(s.replace(FILLER, ' ').replace(/\s+/g, ' ').trim()) ?? saidAt(words);
  if (said) f = said;
  const others = said?.others ?? (f && (!f.rest || f.prep) && !f.cuisine ? sensesOf(f.words)?.filter((x) => x.category !== f!.cat.id) : undefined);
  if (others?.length) out.others = others;
  // «Cargadores rápidos» son los de 50 kW o más; «hoteles baratos», los sencillos: no hay precios abiertos con los que ordenarlos
  if (f?.cat.id === 'charge' && /\b(?:rapid[oa]s?|ultra ?rapid[oa]s?|fast|rapid|super ?car|super ?char)/.test(s)) { (out.needs ??= []).push('fast'); if (/^(?:ultra ?)?(?:rapid[oa]s?|fast)\b/.test(f.rest)) f = { ...f, rest: f.rest.replace(/^(?:ultra ?)?(?:rapid[oa]s?|fast)\s*/, '') }; }
  if (f?.cat.id === 'hotel' && out.cheap) (out.needs ??= []).push('simple');
  if (f) {
    out.category = f.cat.id;
    if (f.cuisine) out.cuisine = f.cuisine;
    if (!f.rest) out.kind = 'category';
    else {
      out.typed = typedOf(f);
      if (f.prep && !out.where) {
        out.tail = { name: f.rest, head: cutTail(clean, f.rest) || f.words };
        // Con «en», o en plural con «de», es un sitio donde buscar; en singular con «de», en los oficios («farmacia de León») y no en
        // los edificios con nombre propio («Hospital de Órbigo», «Museo del Prado»)
        if (f.prep === 'en' || f.plural || !f.cat.named || PLAIN.test(f.words)) { out.kind = 'category'; out.where = { kind: 'place', name: f.rest }; }
      } else if (f.prep === 'en') out.kind = 'category';
    }
  }
  if (out.kind === 'name' && !out.where && !out.tail) {
    // «… en Ponferrada» / «… de León» al final (una a tres palabras): posible sitio donde buscar
    const m = /^(.+?)\s(en|de|del)\s+((?:la |el |los |las )?[a-zñ][a-zñ]+(?: (?:de |del |la |el )?[a-zñ]+){0,2})$/.exec(words);
    if (m && m[1].length >= 2) out.tail = { name: m[3], head: cutTail(clean, m[3]) || m[1] };
  }
  if (!out.tail && !out.where && out.kind !== 'postcode') {
    const w = clean.split(/\s+/);
    const l: { name: string; head: string }[] = [];
    for (const n of [2, 1]) if (w.length > n && w.slice(0, -n).join(' ').length >= 3) l.push({ name: fold(w.slice(-n).join(' ')), head: w.slice(0, -n).join(' ').replace(/[,;]+$/, '') });
    if (l.length && !/\d/.test(clean)) out.bare = l;
  }
  // «Botica San Juan» es como se llama una farmacia del Perú: el nombre se busca con su «botica»
  out.text = out.kind === 'name' ? (told.said ?? clean).replace(/\s+(cerca de m[ií]|cerca de aqu[ií]|por aqu[ií]|abiert[oa]s?( ahora)?)$/i, '') : f?.words ?? words;
  // «Lleida airport» se busca por su nombre tal como se ha escrito, y si no lo hay, el tipo de sitio en esa población
  if (told.name) return { ...out, kind: 'name', where: undefined, text: told.name, ...(out.typed ? { typed: { ...out.typed, plural: false, prep: '' } } : {}) };
  return out;
}

/**
 * «Farmacias», «bares abiertos ahora», «Apotheken» con la aplicación en alemán: un tipo de sitio y sus matices, sin nombrar ningún lugar. Para eso no hacen
 * falta las poblaciones ni las demás lenguas, que tardan en cargarse la primera vez: se sabe en el acto. Null si hay algo más, que hay que entender entero,
 * o si en ese país la palabra es otra cosa («droguería», en Colombia).
 */
export function kindAlone(raw: string, home: string): Intent | null {
  if (localWord(raw.trim().replace(LEAD, '').replace(ARTICLE, ''), home)) return null;
  const i = parseIntent(raw), w = i.where?.kind;
  return i.kind === 'category' && !i.visit && !i.strange && !i.brand && !i.typed && (!w || w === 'me' || w === 'view' || w === 'muni' || w === 'route' || w === 'dest') && wholeType(i.core ?? '') ? i : null;
}

/** ¿Es, entero, una forma de pedir un tipo de sitio? */
const wholeType = (x: string) => { const w = x.replace(FILLER, ' ').replace(/\s+/g, ' ').trim().replace(ARTICLE, ''), c = cuisineIn(w), f = typeAt(c ? c.rest : w); return (!!f && !f.rest) || !!saidAt(w); };
/** En singular y con «de» detrás ya se tomaban por un tipo de sitio: «hotel de León», «bar de Astorga». */
export const PLAIN = /^(hotel|hostal|alojamiento|bar|cafeteria|cafe|camping|polideportivo|centro de salud|area de (servicio|descanso)|poligono industrial|polideportivo)$/;
/** Una palabra de cada categoría de las marcas, para sacar el tipo de sitio. */
const CAT_WORD: Record<string, string> = { market: 'supermercados', fuel: 'gasolineras', repair: 'talleres', charge: 'cargadores', fastfood: 'comida rapida', cafe: 'cafeterias', mall: 'centros comerciales', hotel: 'hoteles' };

const catOf = (id: string) => CATEGORIES.find((c) => c.id === id);
/** Sitios que se llaman «Cuevas de…», «Murallas de…», «Jardines de…». */
const LANDMARK = (id: string) => { const c = catOf(id); return (!!c?.named && c.group === 'Turismo y ocio') || id === 'spa' || id === 'winery'; };
/** Negocios que se llaman por su género y un apellido o un lugar: «Muebles León», «Talleres Astorga». */
const FIRM_NAME = (id: string) => { const c = catOf(id); return /^(repair|winery|carparts|cardealer|motorbike|tyres|haulage|courier)$/.test(id) || (!!c && /^(Compras|Profesionales y oficios)$/.test(c.group ?? '') && !/^(market|bakery|mall|marketplace)$/.test(id)); };

/** Lo que hace falta del nomenclátor para saber si algo es una población (search/gazetteer.ts). */
interface Towns {
  named(name: string): { cc: string; pop: number }[];
  best(name: string, near: LngLat | null, cc?: string | null): { name: string; at: LngLat; cc: string; pop: number; links: number } | null;
  tail(text: string, near: LngLat | null, nearCc?: string | null): { town: { name: string; at: LngLat; cc: string; whole?: { name: string } }; head: string; country?: string } | null;
  /** la población en la que se está */ mine?(p: LngLat): { name: string; at: LngLat; cc: string } | null;
}
export interface Geo { towns: Towns | null; country(name: string): string | null; /** en cualquier idioma: solo si se sabe que es un sitio */ countryAbroad?(name: string, lang?: string, bends?: boolean): string | null; /** una ciudad o una región, por su nombre en otra lengua */ called?(name: string): Where | null; countryName(cc: string): string; /** provincia o comunidad de aquí con ese nombre */ region?(name: string): { name: string; cc: string } | null }

/** Grados entre dos puntos, los de latitud: medio son unos 55 km. */
const far = (a: LngLat, b: LngLat) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]);
/** Un sitio donde buscar, por su nombre: una población («Roma», «León, México»), una región o un país. */
export function placeWhere(name: string, near: LngLat | null, home: string, g: Geo, sure = true): Where | null {
  // «En el centro», «por el casco antiguo de León»: la población, que se busca desde su centro. Sin decir cuál, la de aquí
  const core = centreOf(name);
  if (core?.of) { const w = placeWhere(core.of, near, home, g, sure); if (w) return w; }
  else if (core) { const t = near && g.towns?.mine?.(near); return t ? { kind: 'place', name: t.name, cc: t.cc, at: t.at } : null; }
  const cc = g.country(name) ?? (sure ? g.countryAbroad?.(name) ?? null : null), own = cc && cc !== home ? g.towns?.best(name, near, home) : null;
  // «Castillos de Escocia» no son los de todo el Reino Unido: lo que además de decirse por el país es una región suya, es la región
  const part = cc ? g.region?.(name) : null;
  if (part && part.cc === cc && fold(part.name) === fold(name) && fold(g.countryName(cc!)) !== fold(name)) return { kind: 'region', name: part.name, cc: part.cc };
  // «Restaurantes en México» es el país; «bares en Granada», desde España, la ciudad y no la isla del Caribe
  if (cc && !(own && own.pop >= 20000)) return { kind: 'country', cc, name: g.countryName(cc) };
  // «Hotel Sur», «Aldi Süd», «Farmacia Central»: ninguno está en la Provincia del Sur de Zambia. Solo vale si es de por aquí
  if (isSide(name)) { const r = g.region?.(name), t = g.towns?.best(name, near, home); return r?.cc === home ? { kind: 'region', name: r.name, cc: r.cc } : t && near && far(near, t.at) < 0.5 ? { kind: 'place', name: t.name, cc: t.cc, at: t.at } : null; }
  const town = g.towns?.best(name, near, home) ?? null, any = g.towns?.best(name, near) ?? null, found = g.region?.(name) ?? null;
  // «Toscana» o «Florida» son esas regiones; «Victoria», antes que un estado de Australia, una población de aquí o una ciudad grande
  const reg = found && found.cc !== home && ((town && fold(town.name) === fold(name)) || (any && any.pop >= 100000)) ? null : found;
  // «Asturias» o «Bizkaia» no son poblaciones; «León» o «Madrid» son, antes que nada, la ciudad
  // (y Jerusalén, la ciudad y no su distrito, sea del país que sea la ficha)
  const twin = reg?.cc === home && !town && any && any.pop >= 100000 && near && far(near, any.at) < 2 ? any : null, city = reg && (reg.cc === home ? town ?? twin : g.towns?.best(name, near, reg.cc));
  if (reg && !(city && city.pop >= 20000)) return { kind: 'region', name: reg.name, cc: reg.cc };
  // La de aquí manda, salvo que sea una aldea y fuera haya una ciudad de verdad («Roma» no es la pedanía de al lado)
  const best = town && any && any !== town && any.pop > 200000 && town.pop < 5000 && town.links < 60 ? any : town ?? any;
  if (best) return { kind: 'place', name: best.name, cc: best.cc, at: best.at };
  const abroad = sure ? g.called?.(name) : null; if (abroad) return abroad;
  // «León, México», «Roma Italia»
  const t = g.towns?.tail(`sitio ${name}`, near, home);
  if (t?.head !== 'sitio') return null;
  return t.town.whole ? { kind: 'region', name: t.town.whole.name, cc: t.town.cc } : { kind: 'place', name: t.town.name, cc: t.town.cc, at: t.town.at };
}

/**
 * Termina de entender lo escrito con el nomenclátor de la app: «farmacias Astorga» son las de Astorga, «Farmacia Gran» es una
 * farmacia, «cargadores en Francia» es todo un país y «Bar de Pepe» no es un bar en un sitio llamado Pepe.
 */
export function settle(i: Intent, near: LngLat | null, home: string, g: Geo): Intent {
  const r = settled(i, near, home, g);
  if (r.kind !== 'name' || r.visit || r.also || !g.towns) return r;
  const also = guessed(r, near, home, g);
  return also ? { ...r, also } : r;
}

/**
 * «Taller de Paco» no son los talleres de Paco, un distrito de Manila: con «de», una población de otro país tiene que ser conocida o
 * estar cerca. En plural («hoteles de Coimbra») basta con que sea una ciudad.
 */
function stray(w: Where | null, t: NonNullable<Intent['typed']>, near: LngLat | null, home: string, g: Geo): boolean {
  if (w?.kind !== 'place' || !w.cc || w.cc === home || t.prep !== 'de') return false;
  if (near && w.at && far(near, w.at) < 1.5) return false;
  return (g.towns!.best(w.name, near, w.cc)?.pop ?? 0) < (t.plural ? 20000 : 200000);
}

/**
 * Para un nombre: qué tipo de sitio se pide, por si nada se llama así. «Karting GP León» son kartings en León; «shushi», sushi con una
 * errata; «indoor karting de la Virgen», kartings. Lo que no se ha entendido se dice (`loose`), y nunca se presenta como lo pedido.
 */
function guessed(i: Intent, near: LngLat | null, home: string, g: Geo): Intent | null {
  const core = i.core ?? '', t = i.typed, rest0 = { raw: i.raw, text: i.raw, kind: 'category' as const, open: i.open, cheap: i.cheap, allday: i.allday, guard: i.guard, best: i.best, needs: i.needs, maxKm: i.maxKm, brand: i.brand };
  /** La población con la que acaba lo que queda sin entender, y si sobra algo. */
  const placed = (rest: string): { where?: Where; loose: boolean } => {
    if (i.where) return { where: i.where, loose: !!rest };
    if (!rest) return { loose: false };
    const w = placeWhere(rest, near, home, g, false);
    if (w && !(t && stray(w, t, near, home, g))) return { where: w, loose: false };
    const k = g.towns!.tail(`sitio ${rest}`, near, home);
    return k && k.head !== 'sitio' && !k.town.whole ? { where: { kind: 'place', name: k.town.name, cc: k.town.cc, at: k.town.at }, loose: true } : { loose: true };
  };
  if (t) { const p = placed(t.rest); return { ...rest0, category: t.category, ...(t.cuisine ? { cuisine: t.cuisine } : {}), ...p }; }
  if (!core || /\d/.test(core)) return null;
  // El tipo de sitio, dentro: «indoor karting León», «la mejor pizzería italiana de Astorga»
  const w = core.split(' ');
  for (let k = 1; k < w.length; k++) {
    const f = typeAt(w.slice(k).join(' '));
    if (!f || f.words.length < 5) continue;
    const p = placed(f.rest);
    return { ...rest0, category: f.cat.id, ...(f.cuisine ? { cuisine: f.cuisine } : {}), ...p, loose: true };
  }
  // Una errata. Si es el nombre de una población, no lo es
  if (g.towns!.named(core).length || g.country(core) || w.every((x) => NOT_A_SLIP.has(x))) return null;
  const like = typeLike(core);
  if (!like) return null;
  const rest = w.slice(like.words).join(' '), fixed = settled(parseIntent(`${like.phrase}${rest ? ` ${rest}` : ''}`), near, home, g);
  if (fixed.kind !== 'category' || !fixed.category) return null;
  return { ...rest0, category: fixed.category, ...(fixed.cuisine ? { cuisine: fixed.cuisine } : {}), ...(i.where ?? fixed.where ? { where: i.where ?? fixed.where } : {}), ...(fixed.others ? { others: fixed.others } : {}), guess: like.phrase };
}

function settled(i: Intent, near: LngLat | null, home: string, g: Geo): Intent {
  if (i.kind === 'postcode') return i;
  if (i.visit) {
    const w = i.where;
    if (w?.kind === 'region' && w.name && !w.cc) { const r = g.region?.(w.name); return { ...i, where: r ? { kind: 'region', ...r } : { kind: 'place', name: w.name } }; }
    if (w?.kind !== 'place' || w.at || !g.towns) return i;
    const at = placeWhere(w.name, near, home, g);
    // «Turismo Rural Los Arcos» no pregunta qué ver en ningún sitio: es un nombre
    return at ? { ...i, where: at } : /^\s*turismo\b/i.test(i.raw) ? { ...i, visit: undefined, family: undefined, kind: 'name', where: undefined, text: i.raw.trim() } : i;
  }
  const t = i.typed;
  // «Bares cerca del centro», «parking junto al centro de Burgos»
  if (i.where?.kind === 'landmark' && centreOf(i.where.name) && !typeAt(fold(i.where.name).replace(ARTICLE, ''))) { const w = placeWhere(i.where.name, near, home, g); if (w) return settled({ ...i, where: w }, near, home, g); }
  // «El Barco de Ávila», «Baños de Montemayor»: todo lo escrito es el nombre de una población, y no un tipo de sitio en otra
  if (i.kind === 'category' && t?.rest && !i.brand && g.towns) {
    const said = i.raw.trim().replace(/^[¿¡\s]+|[?!\s]+$/g, '').replace(LEAD, '').trim();
    if (g.towns.named(said).some((x) => x.cc === home || x.pop >= 20000)) return { raw: i.raw, kind: 'name', text: said };
  }
  if (i.kind === 'category') {
    if (i.where?.kind === 'region' && i.where.name && !i.where.cc) { const r = g.region?.(i.where.name); return r ? { ...i, where: { kind: 'region', ...r } } : { ...i, where: { kind: 'place', name: i.where.name } }; }
    if (i.where?.kind !== 'place' || i.where.at) return i;
    const w0 = placeWhere(i.where.name, near, home, g), w = t && stray(w0, t, near, home, g) ? null : w0;
    // «Cuevas de Altamira», «Murallas de Ávila»: con «de», el sitio con ese nombre; si no lo hay, las de allí
    if (w && t?.prep === 'de' && LANDMARK(t.category)) return { ...i, kind: 'name', where: undefined, text: i.raw.trim(), ...(w.kind === 'place' && w.cc !== home ? {} : { also: { ...i, where: w } }) };
    if (w) return { ...i, where: w };
    // Con «de» y sin que nada se llame así es un nombre propio; con «en», un barrio o una aldea que habrá que buscar
    // (y «gasolineras en el norte» no dice de dónde: se enseñan las de aquí, diciendo que eso no se ha entendido)
    return (t?.prep === 'de' || t?.weak || (t && isSide(i.where.name))) && g.towns ? { ...i, kind: 'name', where: undefined, text: i.raw.trim() } : i;
  }
  if (!t || i.where || !g.towns) return i;
  // Sin preposición solo cuenta una población conocida o de cerca: «Bodegas Torres» no son las de un pueblo llamado Torres
  const known = g.towns.tail(`sitio ${t.rest}`, near, home), core = centreOf(t.rest), whole = known?.head === 'sitio' || !!core || !!g.country(t.rest) || !!g.region?.(t.rest);
  const w = t.prep || whole ? placeWhere(t.rest, near, home, g, !!t.prep) : null;
  if (!w) return i;
  // «Hospital de León», «Teatro de la Ópera»: con «de», un edificio con nombre
  if (t.prep === 'de' && !t.plural && t.named) return i;
  const ask: Intent = { ...i, kind: 'category', category: t.category, ...(t.cuisine ? { cuisine: t.cuisine } : {}), where: w, text: t.words };
  // «Recambios Astorga» o «Viajes Toledo» suelen ser el nombre del negocio; «farmacias Astorga», no
  if (t.prep || (t.plural && (core || !FIRM_NAME(t.category))) || (core && /^(?:por|en) /.test(t.rest))) return ask;
  // En singular y sin preposición puede ser su nombre: «Hotel Madrid», «Bar León»
  return { ...i, also: ask };
}
