/**
 * Texto para buscar: normalizar, partir en palabras, quitar las que no distinguen, desplegar
 * abreviaturas y comparar con tolerancia a erratas. No depende de nada: se prueba aparte.
 */

// --- letras -----------------------------------------------------------------------------------------------------------
/** Letras latinas que no son otra con una tilde: quien busca «Lodz», «Tromso», «Da Nang» o «Sacre Coeur» no las tiene en el teclado. */
const LETTER: Record<string, string> = { ß: 'ss', ø: 'o', ł: 'l', đ: 'd', ð: 'd', þ: 'th', æ: 'ae', œ: 'oe', ı: 'i', ħ: 'h', ŋ: 'n', ŧ: 't', ə: 'a', ĸ: 'k', ſ: 's' };
const pairs = (from: string, to: string): Record<string, string> => { const t = to.split(' '); return Object.fromEntries([...from].map((c, i) => [c, t[i]])); };
/** Griego y cirílico se pasan a nuestras letras: «Μυκήνες» y «Mykines», «Београд» y «Beograd» son lo mismo. */
const GREEK = pairs('αβγδεζηθικλμνξοπρσςτυφχψω', 'a v g d e z i th i k l m n x o p r s s t y f ch ps o');
const CYRILLIC = pairs('абвгґдђежзѕиіјклљмнњопрстћуфхцчџшщъыьэюяє', 'a b v g g d d e zh z dz i i j k l l m n n o p r s t c u f h ts ch dzh sh sht a y  e yu ya ie');
/**
 * Qué es cada signo de lo que no es latino, por bloques de 256 y solo los que aparecen: 0 separa palabras, 1 es letra nuestra o cifra,
 * 2 letra de una escritura con espacios (árabe, hebreo, georgiano, hindi), 3 de las que van seguidas (chino, japonés, coreano, tailandés)
 * y 4 katakana. Con una tabla, porque preguntarlo con expresiones regulares tarda diez veces más.
 */
const BLOCKS: (Uint8Array | undefined)[] = [];
function block(b: number): Uint8Array {
  const t = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const c = String.fromCharCode(b * 256 + i);
    t[i] = /[a-z0-9ñ]/.test(c) || c === AMP ? 1 : /[\p{Script=Katakana}ー]/u.test(c) ? 4 : /(?=[\p{L}\p{M}])[\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}\p{Script=Thai}]/u.test(c) ? 3 : /(?![\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}])[\p{L}\p{M}]/u.test(c) ? 2 : 0;
  }
  return (BLOCKS[b] = t);
}
/** Separa las palabras: por los signos y donde cambia la escritura aunque no haya espacio («JR京都駅», «京都タワー»; un solo katakana, como en «関ヶ原», va dentro). */
function apart(s: string): string {
  let out = '', last = 0, run = 0, from = 0;
  for (let i = 0; i < s.length; i++) {
    const n = s.charCodeAt(i);
    // Los caracteres chinos poco usados van en dos mitades (D840–D88F y DC00–DFFF); los emoji, también, y esos separan
    const k = n >= 0xd840 && n <= 0xd88f ? 3 : n >= 0xdc00 && n <= 0xdfff ? (last === 3 && s.charCodeAt(i - 1) >= 0xd840 && s.charCodeAt(i - 1) <= 0xd88f ? 3 : 0) : (BLOCKS[n >> 8] ?? block(n >> 8))[n & 255];
    if (!k) { if (last) out += s.slice(from, i) + ' '; last = 0; run = 0; continue; }
    if (!last) from = i;
    else if (k !== last) {
      const two = (x: number) => { const m = s.charCodeAt(x); return !(m >= 0xd800 && m <= 0xdfff) && (BLOCKS[m >> 8] ?? block(m >> 8))[m & 255] === 4; };
      if ((last === 1 && k > 2) || (k === 1 && last > 2) || (last === 3 && k === 4 && i + 1 < s.length && two(i + 1)) || (last === 4 && k === 3 && run > 1)) { out += s.slice(from, i) + ' '; from = i; }
    }
    run = k === 4 ? (last === 4 ? run + 1 : 1) : 0;
    last = k;
  }
  return last ? out + s.slice(from) : out;
}
const DIGITS = [0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10];

/** Las letras de `s` como se comparan: minúsculas, sin tildes ni diéresis (la ñ se conserva), y los signos aún en su sitio. */
export function bare(s: string): string {
  const t = s.toLowerCase();
  if (!/[^\x00-\x7f]/.test(t)) return t.replace(/['`]/g, '');
  let u = t.replace(/ñ/g, '\u0001').normalize('NFD').replace(/[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0640\u064b-\u065f\u0670\u200b-\u200f\u2060\ufeff]/g, '');
  // Lo normal en España: quitadas las tildes, ya son nuestras letras
  if (!/[^\x00-\x7f]/.test(u)) return u.replace(/['`]/g, '').replace(/\u0001/g, 'ñ');
  u = u.replace(/\u0001/g, 'ñ').replace(/[ßøłđðþæœıħŋŧəĸſ]/g, (c) => LETTER[c]).replace(/[’'`´‘ʼʻʿʾ]/g, '');
  if (/[\u0370-\u04ff]/.test(u)) u = u.replace(/ου/g, 'ou').replace(/([αεη])υ/g, '$1v').replace(/γ(?=[γκξχ])/g, 'n').replace(/(?<!\p{L})μπ/gu, 'b').replace(/(?<!\p{L})ντ/gu, 'd').replace(/[α-ω]/g, (c) => GREEK[c] ?? c).replace(/[а-џґ]/g, (c) => CYRILLIC[c] ?? c);
  // Lo que queda con letras de otra escritura: anchura completa, cifras de cada país y variantes de la misma letra árabe
  if (/[^\x00-\u036f\u2000-\u206f]/.test(u)) u = u.normalize('NFC').replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0).toLowerCase())
    .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0e50-\u0e59\uff10-\uff19]/g, (c) => { const n = c.charCodeAt(0); return String(n - DIGITS.find((z) => n >= z && n < z + 10)!); })
    .replace(/[ىی]/g, 'ي').replace(/ک/g, 'ك').replace(/ة/g, 'ه');
  return u;
}
/** «H&M», «C & A», «H y M»: una letra, «&» y otra letra son un nombre, y no dos letras sueltas que no se buscan. Van juntas con este signo en medio. */
const AMP = '\ue000', PAIR = /(?<![\p{L}\p{N}&])([\p{L}\p{N}])(?:\s?[&+]\s?|\s[yY]\s)([\p{L}\p{N}])(?![\p{L}\p{N}&])/gu;
/** Quien busca «HM» no pone el «&». */
export const pairOf = (w: string) => (/^[a-z]{2}$/.test(w) ? w[0] + AMP + w[1] : undefined);
/** ¿Hay letras que no son de las nuestras? Ahí no se perdonan erratas: 東大寺 y 西大寺 son dos templos. */
const exotic = (w: string) => { for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i); if (!((c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 241)) return true; } return false; };

/** Minúsculas, sin tildes ni diéresis (la ñ se conserva) y sin signos. */
export function fold(s: string): string {
  const t = bare(/[&+]|\s[yY]\s/.test(s) ? s.replace(PAIR, `$1${AMP}$2`) : s);
  return /[^\x00-\u036f\u2000-\u206f]/.test(t) ? apart(t).trimEnd() : t.replace(/[^a-z0-9ñ]+/g, ' ').trim();
}

/** Palabras que no ayudan a distinguir un sitio de otro. */
export const STOP = new Set([
  'de', 'del', 'la', 'las', 'los', 'el', 'en', 'a', 'al', 'y', 'e', 'o', 'u', 'con', 'por', 'para', 'un', 'una', 'the', 'of',
  'and', 'et', 'und', 'du', 'des', 'les', 'der', 'van', 'i',
]);

/** Abreviaturas habituales → palabra completa. */
const ABBR: Record<string, string> = {
  c: 'calle', cl: 'calle', cll: 'calle', av: 'avenida', avd: 'avenida', avda: 'avenida', pza: 'plaza', pl: 'plaza', plz: 'plaza',
  ps: 'paseo', po: 'paseo', pso: 'paseo', ctra: 'carretera', crta: 'carretera', cra: 'carretera', glta: 'glorieta', trav: 'travesia',
  cmno: 'camino', pje: 'pasaje', ronda: 'ronda', urb: 'urbanizacion', pol: 'poligono', pg: 'poligono', ind: 'industrial',
  hosp: 'hospital', univ: 'universidad', est: 'estacion', aerop: 'aeropuerto', sta: 'santa', sto: 'santo', sn: 'san', ntra: 'nuestra', sra: 'senora',
  cc: 'centro comercial', cdm: 'centro deportivo municipal', pdm: 'polideportivo municipal', ceip: 'colegio', ies: 'instituto',
};

/** Formas de la misma palabra que se comparan como una sola («karting», «karts» → «kart»). */
const CANON: Record<string, string> = {
  karting: 'kart', kartings: 'kart', karts: 'kart', gokart: 'kart', gokarts: 'kart', cart: 'kart',
  aparcamiento: 'parking', aparcamientos: 'parking', parkings: 'parking', estacionamiento: 'parking',
  gasolineras: 'gasolinera', farmacias: 'farmacia', hospitales: 'hospital', restaurantes: 'restaurante', hoteles: 'hotel',
  // Tipos de vía en las otras lenguas de aquí: «Passeig de Gràcia» es el Paseo de Gracia
  carrer: 'calle', kalea: 'calle', avinguda: 'avenida', etorbidea: 'avenida', passeig: 'paseo', pasealekua: 'paseo', placa: 'plaza', praza: 'plaza', cami: 'camino', travessera: 'travesia', passatge: 'pasaje',
  supermercados: 'supermercado', cafeterias: 'cafeteria', talleres: 'taller', museos: 'museo', iglesias: 'iglesia',
};

const ABBR_OF = new Map(Object.entries(ABBR)), CANON_OF = new Map(Object.entries(CANON));
const CANON_WORDS = new Set(Object.values(CANON).filter((w) => !['calle', 'avenida', 'paseo', 'plaza', 'camino', 'travesia', 'pasaje'].includes(w)));

/** Palabras de tipo de vía: ayudan si coinciden, pero no deben pesar como un nombre. */
export const STREET_WORDS = new Set(['calle', 'avenida', 'plaza', 'paseo', 'carretera', 'glorieta', 'travesia', 'camino', 'pasaje', 'ronda', 'urbanizacion', 'poligono', 'industrial']);

export interface Tokens {
  /** palabras que distinguen (sin las vacías), ya desplegadas */
  key: string[];
  /** la última palabra si se está escribiendo (sin espacio detrás): solo ella vale como principio */
  open?: string;
  /** todas, por si la consulta era solo de palabras vacías */
  all: string[];
  /** números (portales, códigos postales) */
  nums: string[];
}

export function tokens(s: string): Tokens {
  const all: string[] = [];
  // «P. I. de Benetússer» es un polígono industrial; «P.I.» en medio de un nombre también
  const words = fold(s.includes('.') ? s.replace(/(^|[\s,(])P\.?\s?I\.(?=\s|,|\)|$)/gi, '$1poligono industrial') : s).split(' ');
  words.forEach((w, i) => {
    if (!w) return;
    // «C/ Mayor» o «C. Mayor» es una calle; la C de «A.C. Vecchietti» o de «C. C. Forum», no
    const x = w === 'c' && !(i === 0 && words.length > 1 && words[1].length > 2) && !/(?<!\p{L})c\s?\//iu.test(s) ? undefined : ABBR_OF.get(w);
    if (x) all.push(...x.split(' '));
    else all.push(CANON_OF.get(w) ?? w);
  });
  const key = all.filter((w) => !STOP.has(w));
  const open = /\S$/.test(s) ? all[all.length - 1] : undefined;
  return { key: key.length ? key : all, all, nums: all.filter((w) => /^\d+$/.test(w)), open };
}

/**
 * Pliegue fonético para erratas típicas del español: b/v, ll/y, h muda, z/ce/ci, qu/k, g/j ante e/i,
 * consonantes dobles. Solo para comparar, nunca para mostrar.
 */
const heard = new Map<string, string>();
export function sound(w: string): string {
  // Se pide millones de veces con las mismas palabras: se recuerda
  let s = heard.get(w);
  if (s === undefined) { s = hear(w); if (heard.size > 60000) heard.clear(); heard.set(w, s); }
  return s;
}
function hear(w: string): string {
  return w
    .replace(/^h/, '')
    .replace(/([^c])h/g, '$1')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/qu([ei])/g, 'k$1')
    .replace(/c([ei])/g, 'z$1')
    .replace(/g([ei])/g, 'j$1')
    .replace(/x/g, 'ks')
    .replace(/w/g, 'u')
    .replace(/([a-zñ])\1+/g, '$1');
}

/** Más manga ancha: ese, ce y zeta iguales, y ce y ka también. */
const eased = new Map<string, string>();
const loose = (heard: string) => { let s = eased.get(heard); if (s === undefined) { s = heard.replace(/z/g, 's').replace(/k|c(?!h)/g, 'k'); if (eased.size > 60000) eased.clear(); eased.set(heard, s); } return s; };
/**
 * Con qué empieza al oído, a grandes rasgos: la be y la uve, la ge y la jota, la ce, la ka, la cu, la ese, la zeta y la equis, la elle y la ye, sin contar la
 * hache. Dos palabras que no empiezan igual ni así no se parecen, y se sabe sin comparar nada más: son casi todas.
 */
const FRONT = (() => { const t = new Uint8Array(128); for (let i = 0; i < 128; i++) t[i] = i; for (const g of ['bv', 'wu', 'ckqszx', 'gj', 'ly']) for (const c of g) t[c.charCodeAt(0)] = g.charCodeAt(0); return t; })();
const front = (w: string) => { let c = w.charCodeAt(0); if (c === 104 && w.length > 1) c = w.charCodeAt(1); return c < 128 ? FRONT[c] : c; };

/** Distancia de edición con transposiciones (Damerau-Levenshtein restringida), con tope. */
export function edits(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length, m = b.length;
  let prev2 = new Array<number>(m + 1).fill(0), prev = Array.from({ length: m + 1 }, (_, j) => j), cur = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let best = cur[0];
    for (let j = 1; j <= m; j++) {
      const c = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    [prev2, prev, cur] = [prev, cur, prev2];
  }
  return prev[m];
}

/** Lo que cambia entre dos formas de una palabra: «cafetería» y «café», «hoteles» y «hotel». «Mercadona» no es una forma de «mercado». */
const ENDING = /^(s|es|n|ns|en|e|a|o|er|ers|ing|ings|l|al|als|teria|terias|erias?|rias?|eros?|eras?|istas?|it[oa]s?|ill[oa]s?)$/;
/** Errores que se toleran en una palabra según su largo (las cortas tienen que ir bien). */
export const tolerance = (len: number) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3);

/** ¿Son todo cifras? */
const digits = (w: string) => { for (let i = 0; i < w.length; i++) { const c = w.charCodeAt(i); if (c < 48 || c > 57) return false; } return w.length > 0; };
/**
 * Cuánto se parece una palabra buscada a una del sitio: 1 exacta, 0,9 como prefijo (escribiendo), 0,85
 * igual al oído, 0,6-0,8 con erratas dentro de la tolerancia, 0 si no.
 */
export function wordScore(q: string, t: string, prefix = true): number {
  if (q === t) return 1;
  // Un número es ese número: el portal 1 no es el 15
  if (digits(q) || digits(t)) return 0;
  if (t[1] === AMP && t.length === 3 && q === t[0] + t[2]) return 0.97;
  if (exotic(q) || exotic(t)) return q.length >= 2 && t.startsWith(q) ? (q.length >= 3 ? 0.92 : 0.8) : t.length >= 3 && q.startsWith(t) ? 0.8 : 0;
  // Principio de palabra: la que se está escribiendo, o una larga; nunca una forma normalizada («kart»)
  if (t.startsWith(q) && (t.length === q.length + 1 || (!CANON_WORDS.has(q) && ((prefix && q.length >= 2) || q.length >= 5)))) return q.length >= 4 ? 0.92 : 0.8;
  // La palabra del sitio es la raíz de la buscada («cafetería» → «Café Bar»)
  if (t.length >= 4 && q.startsWith(t) && ENDING.test(q.slice(t.length))) return 0.8;
  if (q.charCodeAt(0) !== t.charCodeAt(0) && front(q) !== front(t)) return 0;
  const sq = sound(q), st = sound(t);
  if (sq === st) return 0.85;
  // Quien sesea o cecea escribe «sepsa» o «perez» de las dos maneras; y la ka de «karnicería» suena igual
  const oq = loose(sq), ot = loose(st);
  if (oq === ot) return 0.8;
  // Erratas: la primera letra (al oído) tiene que coincidir; «kart» no es «art». Con dos letras cambiadas de orden puede sonar
  // a otra cosa: «Criuelos» es «Ciruelos»
  if (sq[0] !== st[0] && !(q.length >= 6 && oq[0] === ot[0])) return q[0] === t[0] && q.length >= 5 && edits(q, t, 1) <= 1 ? 0.8 : 0;
  if (sq.length >= 4 && st.startsWith(sq) && (prefix || sq.length >= 5)) return 0.75;
  const tol = tolerance(q.length);
  if (!tol) return 0;
  // (y además otra letra mal, solo en palabras largas: «kart» no es «carro»)
  let e = Math.min(edits(sq, st, tol), q.length >= 6 && /[zsck]/.test(sq + st) ? edits(oq, ot, tol) : tol + 1);
  // Lo que se junta al oído puede hacer de una errata dos: «reerva» suena «rerba», y a «reserva» solo le falta una letra
  if (e > 1 && Math.abs(q.length - t.length) <= 1 && edits(q, t, 1) <= 1) e = 1;
  if (e <= tol) return 0.8 - 0.1 * (e - 1);
  // Errata en lo que se lleva escrito de una palabra larga
  if (q.length >= 5 && t.length > q.length) {
    const e2 = edits(sq, st.slice(0, sq.length), tol);
    if (e2 <= tol) return 0.65 - 0.05 * (e2 - 1);
  }
  return 0;
}

/** Accidentes del terreno. En el nombre de un negocio son su nombre («Hotel Monte Igueldo»); en el de un monte dicen qué es. */
const NATURE = {
  monte: 'mount mont mountain cerro pico cumbre peak gipfel gora tepe tepesi dagi vrh varful varf hill puig cima montana', isla: 'island isle ile isola ilha insel eiland illa ostrov pulau nisida nisi adasi islote islet',
  lago: 'lake lac jezioro jezero loch lough laguna golu danau estany embalse pantano reservoir stausee', rio: 'river riviere fiume fluss reka nehri sungai oued wadi', cascada: 'waterfall waterfalls wasserfall cascata cachoeira catarata cataratas', cueva: 'cave caves grotte hohle grotta gruta cova', valle: 'valley vallee tal',
};
/** Qué es, dicho en otros idiomas: «gare de X», «X station» y «Bahnhof X» son la estación de X. */
const TYPES: Record<string, string> = Object.fromEntries(Object.entries({
  ...NATURE,
  estacion: 'station gare bahnhof hauptbahnhof stazione estacio estacao stasjon stacja nadrazi apeadero apeadeiro baixador halt haltepunkt', aeropuerto: 'airport aeroport flughafen aeroporto lufthavn flygplats lotnisko luchthaven', iglesia: 'church eglise kirche chiesa igreja esglesia kerk', catedral: 'cathedral cathedrale dom duomo se',
  museo: 'museum musee museu muzeum', restaurante: 'restaurant ristorante', farmacia: 'pharmacy pharmacie apotheke', hospital: 'hopital krankenhaus ospedale', colegio: 'school ecole schule scuola escola', biblioteca: 'library bibliotheque bibliothek', parque: 'park parc parco',
  playa: 'beach plage strand spiaggia platja praia', castillo: 'castle chateau schloss castello castell castelo fortaleza fortress festung burg forteresse fortezza alcazaba ciudadela citadel', puente: 'bridge pont brucke ponte', supermercado: 'supermarket supermarche supermarkt supermercat', panaderia: 'bakery boulangerie', mezquita: 'mosque mosquee moschee', teatro: 'theatre theater teatre',
  tren: 'train railway rail ferrocarril ferroviaria ferroviario ferroviaire bahn eisenbahn treno trem jernbane',
  mercado: 'market marche markt mercato mercat', plaza: 'square platz piazza praca placa', torre: 'tower tour turm', universidad: 'university universite universitat universita', estadio: 'stadium stade stadion stadio', peluqueria: 'hairdresser coiffeur friseur', palacio: 'palace palais palazzo palau',
}).flatMap(([es, l]) => [[es, es], ...l.split(' ').map((w) => [w, es])]));
const TYPE_OF = new Map(Object.entries(TYPES));

/** Formas de sociedad y rellenos: nadie echa en falta «S. L.» ni «nº» en un nombre. */
const NOISE = new Set(['sl', 'sa', 'slu', 'sll', 'cb', 'sc', 'sca', 'srl', 'sas', 'bv', 'nv', 'ag', 'kg', 'co', 'inc', 'ltd', 'llc', 'n', 'no', 'num', 's', 'd', 'l']);

export interface Match {
  /** 0-1: qué parte de lo buscado aparece en el nombre (y algo en la dirección) */
  score: number;
  /** están todas las palabras que distinguen (en el nombre, o alguna en la dirección), y al menos una en el nombre */
  complete: boolean;
  /** el nombre es exactamente lo buscado (sin palabras vacías) */
  exact: boolean;
  /** se ha necesitado tolerar erratas */
  fuzzy: boolean;
  /** palabras buscadas que no aparecen, o solo se parecen */
  missing: string[];
  /** de esas, las que no se parecen a nada suyo */
  lost: string[];
  /** cuántas de las que distinguen están en el nombre */
  inName: number;
  /** alguna palabra se ha dado por buena a medio escribir («Vals» → «Valsequillo») */
  guess: boolean;
  /** la que se está escribiendo solo encaja, a medias, con su calle o su pueblo («crep» → «Crépy-en-Valois») */
  half: boolean;
  /** las buscadas que están en el nombre */
  hit: string[];
  /** de esas, las que solo se parecen («Llieda» y «Yeda») */
  soft: string[];
  /** las del nombre que nadie ha pedido («One» y «Vanderbilt», de «Summit One Vanderbilt», al buscar «The Summit») */
  spare: string[];
}

/** Las palabras de una dirección o de un pueblo: al comparar miles de sitios seguidos se repiten mucho. */
const sides = new Map<string, string[]>();
const wordsOf = (s: string): string[] => { let l = sides.get(s); if (!l) { l = tokens(s).all; if (sides.size > 4000) sides.clear(); sides.set(s, l); } return l; };
/** Siglas y palabras de una o dos letras («GP», «SL»): ayudan si están, pero su falta no descarta. */
export const minor = (w: string) => w.length <= 2 && !/^\d+$/.test(w) && !exotic(w);

/**
 * Compara lo buscado con un sitio: cada palabra buscada se empareja con la mejor del nombre (peso 1)
 * o, si no está, de la dirección o del tipo (peso 0,55: «Karting León» encaja con un karting en León
 * aunque «León» no esté en su nombre). Las palabras de tipo de vía pesan la mitad y las siglas cortas,
 * 0,4.
 */
export function match(q: Tokens, name: string | string[], extra: string | (() => string[]) = ''): Match {
  const nt = typeof name === 'string' ? tokens(name).all : name;
  let et: string[] | null = null;
  const side = () => (et ??= typeof extra === 'string' ? wordsOf(extra) : extra());
  if (!q.key.length) return { score: 0, complete: false, exact: false, fuzzy: false, guess: false, half: false, inName: 0, missing: [], lost: [], hit: [], soft: [], spare: [] };
  const hit: string[] = [], soft: string[] = [], lost: string[] = [];
  let got = 0, total = 0, inName = 0, fuzzy = false, guess = false, half = false;
  const missing: string[] = [];
  // Cada palabra del nombre responde por una sola de las buscadas: «Artve Art Gallery» no es «Galería de Arte»
  const used = new Set<number>(), pick = new Map<string, number>();
  q.key.forEach((w, i) => { const k = nt.findIndex((t, j) => t === w && !used.has(j)); if (k >= 0) { used.add(k); pick.set(`${i}`, k); } });
  // «burgerking» y «Burger King», «Porto Fino» y «Portofino»: juntas o separadas son las mismas palabras
  let glued = false;
  if (pick.size < q.key.length) q.key.forEach((w, i) => {
    if (pick.has(`${i}`)) return;
    if (w.length >= 6) for (let j = 0; j + 1 < nt.length; j++) if (nt[j].length + nt[j + 1].length === w.length && !used.has(j) && !used.has(j + 1) && w.startsWith(nt[j]) && w.endsWith(nt[j + 1])) { used.add(j).add(j + 1); pick.set(`${i}`, j); glued = true; return; }
    const v = q.key[i + 1], j = v && v.length + w.length >= 6 && !pick.has(`${i + 1}`) ? nt.indexOf(w + v) : -1;
    if (j >= 0 && !used.has(j)) { used.add(j); pick.set(`${i}`, j).set(`${i + 1}`, j); glued = true; }
  });
  q.key.forEach((w, i) => {
    const weight = STREET_WORDS.has(w) ? 0.5 : minor(w) ? 0.4 : /^\d+$/.test(w) ? 0.8 : 1, type = TYPE_OF.get(w);
    total += weight;
    let best = pick.has(`${i}`) ? 1 : 0, at = -1;
    const pre = w === q.open;
    if (!best) for (let j = 0; j < nt.length; j++) {
      if (used.has(j)) continue;
      const x = Math.max(wordScore(w, nt[j], pre), type && TYPE_OF.get(nt[j]) === type ? 0.9 : 0);
      if (x > best) { best = x; at = j; }
    }
    if (best >= 0.6) {
      got += weight * best;
      if (at >= 0) { used.add(at); if (nt[at].length > w.length + 2 && nt[at].startsWith(w.slice(0, 3)) && pre) guess = true; }
      if (best < 0.85) fuzzy = true;
      // Una errata de dos letras («concha»/«contra») suma, pero no basta para dar el nombre por completo
      if (best >= 0.75) {
        if (!minor(w) && !STREET_WORDS.has(w)) { inName++; hit.push(w); if (best < 0.85 && !(w.length >= 8 && at >= 0 && edits(w, nt[at], 1) <= 1)) soft.push(w); }
      } else if (!minor(w)) missing.push(w);
      return;
    }
    let sd = 0, by = '';
    for (const t of side()) { const x = Math.max(wordScore(w, t, pre), type && TYPE_OF.get(t) === type ? 0.9 : 0); if (x > sd) { sd = x; by = t; } }
    if (sd >= 0.6) {
      if (pre && by !== w && by.startsWith(w)) half = true;
      got += weight * sd * 0.55;
      if (sd < 0.85) fuzzy = true;
      // Parecerse un poco a su calle o a su pueblo («Arregi» y «Araquil») suma, pero no es haberlo dicho
      if (sd < 0.75 && !minor(w)) { missing.push(w); lost.push(w); }
    } else { lost.push(w); if (!NOISE.has(w)) missing.push(w); }
  });
  // «Deutsche Bank, S. A.» es Deutsche Bank, y «Alhama de Murcia, Murcia», Alhama de Murcia: ni la forma jurídica ni una palabra dicha dos veces lo cambian
  const nk = [...new Set(nt.filter((w) => !STOP.has(w)))], qk = [...new Set(q.key)], a = qk.filter((w) => !NOISE.has(w) || nk.includes(w)), b = nk.filter((w) => !NOISE.has(w) || qk.includes(w));
  const exact = (a.length > 0 && a.length === b.length && a.every((w, i) => b[i] === w)) || (glued && a.join('') === b.join(''));
  const significant = q.key.some((w) => !minor(w) && !STREET_WORDS.has(w));
  const spare = [...new Set(nt.filter((w, j) => !used.has(j) && !STOP.has(w) && !NOISE.has(w) && !minor(w) && !STREET_WORDS.has(w)))];
  return { score: total ? got / total : 0, complete: !missing.some((w) => !minor(w)) && (inName > 0 || !significant), exact, fuzzy, guess, half, inName, missing, lost, hit, soft, spare };
}

/** «estación», «gare», «airport»: una palabra que dice qué es. */
export const isTypeWord = (w: string) => TYPE_OF.has(w);
/** «monte», «island», «lago»: también lo dice, pero solo en un monte, una isla o un lago. */
export const isNature = (w: string) => TYPE_OF.has(w) && TYPE_OF.get(w)! in NATURE;
/** ¿Dice esa palabra qué es el sitio? «station», de una estación de tren; «gare», también. */
export const sameKind = (w: string, kind: string) => { const t = TYPE_OF.get(w), l = tokens(kind).all; return (!!t || w.length > 3) && l.some((x) => x === w || (!!t && TYPE_OF.get(x) === t)); };
/** «Edgware station» es la estación que se llama Edgware: del nombre solo falta la palabra que dice qué es, y lo es. */
export const typedAs = (q: Tokens, name: string, kind: string) => { const rest = [...new Set(q.key)].filter((w) => !sameKind(w, kind)), n = [...new Set(tokens(name).key)]; return rest.length > 0 && rest.length < new Set(q.key).size && rest.length === n.length && rest.every((w) => n.includes(w)); };

/** «Karting GP de León» → variantes para preguntar a un servicio que no tolera palabras de más. */
export function variants(q: string): string[] {
  const t = tokens(q), out = new Set<string>([q.trim()]);
  if (t.key.length >= 2) out.add(t.key.join(' '));
  // Sin la palabra más corta que no sea número (siglas como GP, SL, SA…)
  const shortest = t.key.filter((w) => !/^\d+$/.test(w)).sort((a, b) => a.length - b.length)[0];
  if (t.key.length >= 3 && shortest && shortest.length <= 3) out.add(t.key.filter((w) => w !== shortest).join(' '));
  return [...out].filter(Boolean);
}
