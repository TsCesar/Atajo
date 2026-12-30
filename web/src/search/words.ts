/**
 * De las palabras a los tipos de sitio: «clínicas veterinarias», «taller de motos», «pizzería», «comida japonesa para llevar».
 * Se reconoce la frase más larga conocida al principio de lo escrito y se dice qué queda detrás («de Astorga», «en Madrid»).
 */
import { lang, listAnd } from '../i18n/index.ts';
import { catName, catOne, cuisineName } from '../i18n/kinds.ts';
import { CATEGORIES, type Category } from './catalog.ts';
import { fold } from './text.ts';

/** Una cocina o un tipo de comida. `adj`: cómo se dice detrás de «restaurante»; `solo`: palabras que ya lo piden por sí mismas. */
export interface Cuisine { id: string; label: string; adj?: RegExp; solo?: string; /** en las etiquetas, en la categoría o en el nombre */ test: RegExp; /** palabras que en el nombre también valen aunque no lo digan los datos */ cat?: string }
export const CUISINES: Cuisine[] = [
  { id: 'pizza', label: 'Pizzerías', solo: 'pizza|pizzas|pizzeria|pizzerias|pizzerie|pizza place|pizza places', test: /pizz/ },
  { id: 'italian', label: 'Restaurantes italianos', adj: /italian[oa]s?|italian|italienisch\w*|italien\w*/, solo: 'trattoria|trattorias|trattorie|pasta', test: /ital|trattoria|pasta|pizz|osteria/ },
  { id: 'chinese', label: 'Restaurantes chinos', adj: /chin[oa]s?|chinese|chinois\w*|chinesisch\w*|cines[ei]/, solo: 'wok|woks|dim sum', test: /chin|wok|dim.?sum|cantones/ },
  { id: 'sushi', label: 'Sushi', solo: 'sushi|sushi bar|sushis', test: /sushi|sashimi/ },
  { id: 'ramen', label: 'Ramen', solo: 'ramen|ramen bar', test: /ramen/ },
  { id: 'japanese', label: 'Restaurantes japoneses', adj: /japones[ae]?s?|japanese|japonais\w*|japanisch\w*|giapponesi?|nipon[ae]?s?/, solo: 'izakaya|izakayas|japones|japoneses', test: /japan|japon|sushi|ramen|izakaya|teppan|udon/ },
  { id: 'mexican', label: 'Restaurantes mexicanos', adj: /mexican[oa]s?|mexican|mexicain\w*|mexikanisch\w*|messican[oi]/, solo: 'tacos|taqueria|taquerias|burritos', test: /mexic|taco|taquer|burrit|cantina mex/ },
  { id: 'indian', label: 'Restaurantes indios', adj: /indi[oa]s?|hindu(es)?|indian|indien\w*|indisch\w*/, solo: 'curry|currys', test: /indian|hindu|curry|tandoor|punjab|bombay|masala|taj\b/ },
  { id: 'kebab', label: 'Kebabs', adj: /turc[oa]s?|turkish|turkisch\w*/, solo: 'kebab|kebabs|doner|doner kebab|durum|shawarma', test: /kebab|turk|turc|doner|durum|shawarma/ },
  { id: 'burger', label: 'Hamburgueserías', solo: 'hamburguesa|hamburguesas|hamburgueseria|hamburgueserias|burger|burgers|burger bar', test: /burger|hamburg/ },
  { id: 'veggie', label: 'Restaurantes vegetarianos y veganos', adj: /vegetarian[oa]s?|vegan[oa]s?|vegetarian|vegan|vegetarien\w*|vegetarisch\w*|vegetaliano/, solo: 'vegano|veganos|vegetariano|vegetarianos|comida vegana|comida vegetariana', test: /vegetar|vegan|veggie|plant.?based/ },
  { id: 'seafood', label: 'Marisquerías y pescado', adj: /de (?:marisco|mariscos|pescado)/, solo: 'marisco|mariscos|marisqueria|marisquerias|pescado|pescaito frito|freiduria|freidurias|seafood|seafood restaurant|fruits de mer|marisqueira|marisqueiras', test: /marisc|marisq|pescad|seafood|fish|freidur|marinera|fruits de mer|ostra|oyster/ },
  { id: 'grill', label: 'Asadores y parrillas', adj: /a la (?:brasa|parrilla)|de carne/, solo: 'asador|asadores|parrilla|parrillas|carne a la brasa|chuleton|chuletones|churrasco|churrascos|churrasqueria|churrasquerias|steak house|steakhouse|steakhouses|barbacoa|bbq|grill|braseria|braserias|chuleteria|chuleterias', test: /asador|parrill|brasa|brase|grill|steak|barbec|bbq|churrasc|chulet/ },
  { id: 'tapas', label: 'Bares de tapas', adj: /de (?:tapas|pinchos|pintxos)/, solo: 'tapas|tapeo|bar de tapas|bares de tapas|pinchos|pintxos|bar de pinchos|bares de pinchos|bares de pintxos|tapas bar|tapas bars|picar algo', test: /tapa|pincho|pintxo/, cat: 'bar' },
  { id: 'rice', label: 'Arrocerías', solo: 'arroceria|arrocerias|paella|paellas|arroces', test: /arroc|paella|arrosser/ },
  { id: 'crepe', label: 'Creperías', solo: 'creperia|creperias|crepe|crepes|crep|creps|creperie|creperies', test: /crep|galette/ },
  { id: 'churro', label: 'Churrerías', solo: 'churreria|churrerias|churros|chocolate con churros|porras', test: /churr|xurrer/, cat: 'cafe' },
  { id: 'chicken', label: 'Asadores de pollo', solo: 'pollo asado|pollos asados|asador de pollos|asadores de pollos|pollo frito|fried chicken|alitas', test: /pollo|chicken|rotiss|broaster|\bpolo\b|alitas/ },
  { id: 'cider', label: 'Sidrerías', solo: 'sidreria|sidrerias|sagardotegia|sagardotegiak|sidra', test: /sidrer|sagardo|cider/ },
  { id: 'sandwich', label: 'Bocaterías', solo: 'bocateria|bocaterias|bocadillo|bocadillos|bocata|bocatas|sandwich|sandwiches|sandwicheria', test: /bocat|bocadi|sandwich|montadit|\bsub\b/ },
  { id: 'peruvian', label: 'Restaurantes peruanos', adj: /peruan[oa]s?|peruvian/, solo: 'ceviche|cevicheria|cevicherias', test: /peru|cevich/ },
  { id: 'argentinian', label: 'Restaurantes argentinos', adj: /argentin[oa]s?|argentin(?:ian|e)?/, solo: 'empanadas argentinas', test: /argentin|gaucho|pampa/ },
  { id: 'latin', label: 'Restaurantes latinoamericanos', adj: /latin[oa]s?|latinoamerican[oa]s?|venezolan[oa]s?|colombian[oa]s?|cuban[oa]s?|ecuatorian[oa]s?|brasilen[oa]s?|brazilian/, solo: 'arepas|areperia|areperias', test: /latin|venezol|colombia|cuban|ecuator|brasil|brazil|arepa/ },
  { id: 'thai', label: 'Restaurantes tailandeses', adj: /tailandes[ae]?s?|thai|thailandais\w*|thailandisch\w*/, solo: 'pad thai', test: /thai|tailand/ },
  { id: 'vietnamese', label: 'Restaurantes vietnamitas', adj: /vietnamitas?|vietnamese|vietnamien\w*|vietnamesisch\w*/, solo: 'pho', test: /vietnam|\bpho\b|banh/ },
  { id: 'korean', label: 'Restaurantes coreanos', adj: /corean[oa]s?|korean|coreen\w*|koreanisch\w*/, test: /corea|korea|bibimbap/ },
  { id: 'asian', label: 'Restaurantes asiáticos', adj: /asiatic[oa]s?|asian|asiatique\w*|asiatisch\w*|oriental(?:es)?/, test: /asia|oriental|chin|japan|japon|thai|vietnam|korea|wok|sushi|ramen|noodle/ },
  { id: 'greek', label: 'Restaurantes griegos', adj: /grieg[oa]s?|greek|grec(?:que)?s?|griechisch\w*/, solo: 'gyros|souvlaki|taverna griega', test: /greek|grieg|gyro|souvlak|taverna|hellen/ },
  { id: 'arabic', label: 'Restaurantes árabes', adj: /arabes?|libanes[ae]?s?|marroqui(?:es)?|lebanese|moroccan|libanais\w*|marocain\w*|siri[oa]s?/, solo: 'falafel|cuscus|couscous', test: /arab|leban|liban|moroc|marroq|maroc|falafel|syria|siri[ao]|middle.?eastern|cuscus|couscous/ },
  { id: 'french', label: 'Restaurantes franceses', adj: /frances[ae]?s?|french|francais\w*|franzosisch\w*/, solo: 'bistro|bistros|bistrot|bistrots', test: /french|frances|bistro|brasserie/ },
  { id: 'american', label: 'Restaurantes americanos', adj: /american[oa]s?|american|estadounidenses?/, solo: 'diner|diners|hot dog|hot dogs|perritos calientes', test: /american|diner|hot.?dog|burger/ },
  { id: 'spanish', label: 'Restaurantes de cocina española y regional', adj: /espanol(?:a|es|as)?|spanish|regional(?:es)?|tradicional(?:es)?|caser[oa]s?|gallego|gallegos|gallega|asturian[oa]s?|vasc[oa]s?|leones[ae]?s?|castellan[oa]s?|andaluz(?:a|es)?|mediterrane[oa]s?|tipic[oa]s?/, test: /spanish|espan|regional|tradicional|caser[oa]|galleg|asturian|vasc|leones|castellan|andalu|mediterran|meson|taberna/ },
  { id: 'portuguese', label: 'Restaurantes portugueses', adj: /portugues[ae]?s?|portuguese/, test: /portug|tasca|bacalha/ },
  { id: 'german', label: 'Restaurantes alemanes', adj: /aleman(?:a|es|as)?|german|deutsch\w*|bavaros?/, test: /german|deutsch|aleman|bavari|brauhaus|wirtshaus/ },
  { id: 'halal', label: 'Restaurantes halal', adj: /halal/, test: /halal/ },
  { id: 'glutenfree', label: 'Restaurantes sin gluten', adj: /sin gluten|para celiacos|gluten free|celiacos/, test: /gluten.?free|sin gluten|celiac/ },
];
export const cuisineOf = (id: string) => CUISINES.find((c) => c.id === id);
/** «Restaurantes chinos e italianos»: varias cocinas van juntas, con un «+». */
export const cuisinesOf = (ids: string) => ids.split('+').map(cuisineOf).filter((c): c is Cuisine => !!c);
/** Cómo se titulan: «Sushi», «Restaurantes italianos y chinos». */
export function cuisineLabel(ids: string): string | undefined {
  const l = cuisinesOf(ids);
  if (l.length < 2) return l[0] && cuisineName(l[0]);
  return listAnd(l.map((c, k) => (k && lang === 'es' ? c.label.replace(/^Restaurantes (?=\S)/, '') : cuisineName(c))));
}

export interface Found {
  cat: Category;
  cuisine?: string;
  /** escrito en plural («veterinarios»): se quiere una lista */
  plural: boolean;
  /** la frase reconocida */
  words: string;
  /** lo que queda detrás, sin la preposición */
  rest: string;
  prep: '' | 'en' | 'de';
  /** la preposición puede ser parte del nombre («Fundación A Moverse»): solo vale si detrás hay un sitio conocido */
  weak?: boolean;
}
/** «Baño» y «bano»: en las tablas de palabras, la eñe se guarda como ene, que es como se escribe en medio mundo. */
export const plainN = (s: string) => s.replace(/ñ/g, 'n');
export interface Entry { cat: Category; cuisine?: string }
let table: Map<string, Entry> | null = null, extra: [string, string][] = [];
/** Cambia cuando se aprenden palabras: lo que se haya preparado con las de antes (sense.ts) se rehace. */
export let wordsVersion = 0;
/** Más formas de pedir un tipo de sitio en español, sobre todo de América (vocabulario.txt). Las de aquí mandan. */
export function addWords(l: [word: string, to: string][]): void { extra = l; table = null; wordsVersion++; }
let longest = 1;
const byId = (id: string) => CATEGORIES.find((c) => c.id === id)!;
function entries(): Map<string, Entry> {
  if (table) return table;
  const t = (table = new Map<string, Entry>());
  const put = (words: string, e: Entry) => { for (const x of words.split('|')) { const w = plainN(x); if (w && !t.has(w)) { t.set(w, e); longest = Math.max(longest, w.split(' ').length); } } };
  for (const c of CUISINES) if (c.solo) put(c.solo, { cat: byId(c.cat ?? 'food'), cuisine: c.id });
  for (const c of CATEGORIES) if (c.words) put(c.words, { cat: c });
  // El nombre con el que sale en el menú también se puede escribir: «peluquerías y barberías», «embajada o consulado»
  for (const c of CATEGORIES) if (c.id !== 'sights') for (const n of [c.es, c.uno ?? '', catName(c), catOne(c)]) if (n) put(fold(n), { cat: c });
  for (const [w, to] of extra) { const q = to.startsWith('c:') ? CUISINES.find((c) => c.id === to.slice(2)) : null, cat = q ? byId(q.cat ?? 'food') : byId(to); if (cat) put(w, { cat, ...(q ? { cuisine: q.id } : {}) }); }
  return t;
}
/** Todas las formas de pedir cada tipo de sitio. */
export const phrases = (): Map<string, Entry> => entries();
/** ¿Lo escrito es, entero, una forma de pedir un tipo de sitio? */
export const typeOf = (s: string): Entry | null => entries().get(plainN(fold(s))) ?? null;

const EN = /^(?:en|in|a|at|im|nel|nella|em|na|no|bei|au|aux|dans)\s+(?=\S)/, DE = /^(?:de|del|d|di|da|do|von|of)\s+(?=\S)/;
/** Singulares que acaban en «s»: no piden una lista. */
const NOT_PLURAL = /^(tenis|bus|autobus|gas|fitness|karts|correos|water|seguros|servicios)$/;

/** El tipo de sitio con el que empieza lo escrito (ya normalizado con `fold`), o null. */
export function typeAt(s: string): Found | null {
  const t = entries(), w = s.split(' ').filter(Boolean);
  for (let n = Math.min(longest, w.length); n >= 1; n--) {
    const words = w.slice(0, n).join(' '), e = t.get(plainN(words));
    if (!e) continue;
    const tail = w.slice(n).join(' '), en = EN.exec(tail), de = en ? null : DE.exec(tail);
    // «Area de servicio» no es un «área» más algo; «bar de copas» ya está en la lista: aquí solo quedan sitios u otros nombres
    return { cat: e.cat, ...(e.cuisine ? { cuisine: e.cuisine } : {}), plural: /s$/.test(w[0]) && !NOT_PLURAL.test(w[0]), words, rest: en ? tail.slice(en[0].length) : de ? tail.slice(de[0].length) : tail, prep: en ? 'en' : de ? 'de' : '', ...(en && !/^(en|in)\s/.test(en[0]) ? { weak: true } : {}) };
  }
  return null;
}

/** «restaurantes italianos», «comida china», «cocina japonesa»: la cocina, y lo escrito sin ella. */
export function cuisineIn(s: string): { id: string; rest: string } | null {
  const m = /^((?:restaurantes?|comida|cocina|gastronomia|sitios de comida|locales de comida|food|cuisine|restaurants?|ristorant[ei]|cucina))\s+(.+)$/.exec(s);
  if (!m) return null;
  for (const c of CUISINES) {
    if (!c.adj) continue;
    const x = new RegExp(`^(?:${c.adj.source})(?=\\s|$)`).exec(m[2]);
    if (!x) continue;
    // «…chinos e italianos», «…chinos o japoneses»
    let rest = m[2].slice(x[0].length), id = c.id;
    for (let y = /^ (?:y|e|o|u|and|or|ni) (\S+(?: \S+)?)/.exec(rest); y; y = /^ (?:y|e|o|u|and|or) (\S+(?: \S+)?)/.exec(rest)) {
      const said = y[1], other = CUISINES.find((o) => o.id !== c.id && o.adj && new RegExp(`^(?:${o.adj.source})(?=\\s|$)`).test(said)), z = other && new RegExp(`^(?:${other.adj!.source})(?=\\s|$)`).exec(said);
      if (!other || !z) break;
      id += `+${other.id}`; rest = rest.slice(y[0].length - said.length + z[0].length);
    }
    return { id, rest: `${/^restaurante?$/.test(m[1]) ? 'restaurante' : 'restaurantes'} ${rest}`.trim() };
  }
  // «Italian restaurants», «chinesisches Restaurant»: el adjetivo delante
  return null;
}
/** Lo mismo con el adjetivo delante, como en inglés o alemán. */
export function cuisineBefore(s: string): { id: string; rest: string } | null {
  const m = /^(\S+)\s+(restaurants?|food|cuisine|essen|kuche)(?=\s|$)(.*)$/.exec(s);
  if (!m) return null;
  const c = CUISINES.find((x) => x.adj && new RegExp(`^(?:${x.adj.source})$`).test(m[1]));
  return c ? { id: c.id, rest: `restaurantes${m[3]}` } : null;
}
