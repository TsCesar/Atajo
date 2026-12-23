/**
 * Texto para buscar: normalizar, partir en palabras, quitar las que no distinguen, desplegar
 * abreviaturas y comparar con tolerancia a erratas. Solo depende de una ayuda de util: se prueba aparte.
 */
import { own } from '../util/own.ts';

/** Minúsculas, sin tildes ni diéresis (la ñ se conserva) y sin signos. */
export function fold(s: string): string {
  return s
    .toLowerCase()
    .replace(/ñ/g, '\u0001')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, 'ñ')
    .replace(/ß/g, 'ss')
    .replace(/[’'`´]/g, '')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** Palabras que no ayudan a distinguir un sitio de otro. */
export const STOP = new Set([
  'de', 'del', 'la', 'las', 'los', 'el', 'en', 'a', 'al', 'y', 'e', 'o', 'u', 'con', 'por', 'para', 'un', 'una', 'the', 'of',
]);

/** Abreviaturas habituales → palabra completa. */
const ABBR: Record<string, string> = {
  c: 'calle', cl: 'calle', cll: 'calle', av: 'avenida', avd: 'avenida', avda: 'avenida', pza: 'plaza', pl: 'plaza', plz: 'plaza',
  ps: 'paseo', po: 'paseo', pso: 'paseo', ctra: 'carretera', crta: 'carretera', cra: 'carretera', glta: 'glorieta', trav: 'travesia',
  cmno: 'camino', pje: 'pasaje', ronda: 'ronda', urb: 'urbanizacion', pol: 'poligono', pg: 'poligono', ind: 'industrial',
  hosp: 'hospital', univ: 'universidad', est: 'estacion', aerop: 'aeropuerto', sta: 'santa', sto: 'santo', sn: 'san', ntra: 'nuestra', sra: 'senora',
  cc: 'centro comercial',
};

/** Formas de la misma palabra que se comparan como una sola («karting», «karts» → «kart»). */
const CANON: Record<string, string> = {
  karting: 'kart', kartings: 'kart', karts: 'kart', gokart: 'kart', gokarts: 'kart', cart: 'kart',
  aparcamiento: 'parking', aparcamientos: 'parking', parkings: 'parking', estacionamiento: 'parking',
  gasolineras: 'gasolinera', farmacias: 'farmacia', hospitales: 'hospital', restaurantes: 'restaurante', hoteles: 'hotel',
  supermercados: 'supermercado', cafeterias: 'cafeteria', talleres: 'taller', museos: 'museo', iglesias: 'iglesia',
};

const CANON_WORDS = new Set(Object.values(CANON));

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
  for (const w of fold(s).split(' ')) {
    if (!w) continue;
    const x = own(ABBR, w);
    if (x) all.push(...x.split(' '));
    else all.push(own(CANON, w) ?? w);
  }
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

/** Errores que se toleran en una palabra según su largo (las cortas tienen que ir bien). */
export const tolerance = (len: number) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3);

/**
 * Cuánto se parece una palabra buscada a una del sitio: 1 exacta, 0,9 como prefijo (escribiendo), 0,85
 * igual al oído, 0,6-0,8 con erratas dentro de la tolerancia, 0 si no.
 */
export function wordScore(q: string, t: string, prefix = true): number {
  if (q === t) return 1;
  // Principio de palabra: la que se está escribiendo, o una larga; nunca una forma normalizada («kart»)
  if (t.startsWith(q) && (t.length === q.length + 1 || (!CANON_WORDS.has(q) && ((prefix && q.length >= 2) || q.length >= 5)))) return q.length >= 4 ? 0.92 : 0.8;
  if (/^\d+$/.test(q) || /^\d+$/.test(t)) return 0;
  // La palabra del sitio es la raíz de la buscada («cafetería» → «Café Bar»)
  if (t.length >= 4 && q.startsWith(t) && q.length - t.length <= 4) return 0.8;
  const sq = sound(q), st = sound(t);
  if (sq === st) return 0.85;
  // Erratas: la primera letra (al oído) tiene que coincidir; «kart» no es «art»
  if (sq[0] !== st[0]) return 0;
  if (sq.length >= 4 && st.startsWith(sq) && (prefix || sq.length >= 5)) return 0.75;
  const tol = tolerance(q.length);
  if (!tol) return 0;
  const e = edits(sq, st, tol);
  if (e <= tol) return 0.8 - 0.1 * (e - 1);
  // Errata en lo que se lleva escrito de una palabra larga
  if (q.length >= 5 && t.length > q.length) {
    const e2 = edits(sq, st.slice(0, sq.length), tol);
    if (e2 <= tol) return 0.65 - 0.05 * (e2 - 1);
  }
  return 0;
}

export interface Match {
  /** 0-1: qué parte de lo buscado aparece en el nombre (y algo en la dirección) */
  score: number;
  /** están todas las palabras que distinguen (en el nombre, o alguna en la dirección), y al menos una en el nombre */
  complete: boolean;
  /** el nombre es exactamente lo buscado (sin palabras vacías) */
  exact: boolean;
  /** se ha necesitado tolerar erratas */
  fuzzy: boolean;
  /** palabras buscadas que no aparecen */
  missing: string[];
}

/** Siglas y palabras de una o dos letras («GP», «SL»): ayudan si están, pero su falta no descarta. */
export const minor = (w: string) => w.length <= 2 && !/^\d+$/.test(w);

/**
 * Compara lo buscado con un sitio: cada palabra buscada se empareja con la mejor del nombre (peso 1)
 * o, si no está, de la dirección o del tipo (peso 0,55: «Karting León» encaja con un karting en León
 * aunque «León» no esté en su nombre). Las palabras de tipo de vía pesan la mitad y las siglas cortas,
 * 0,4.
 */
export function match(q: Tokens, name: string | string[], extra: string | (() => string[]) = ''): Match {
  const nt = typeof name === 'string' ? tokens(name).all : name;
  let et: string[] | null = null;
  const side = () => (et ??= typeof extra === 'string' ? tokens(extra).all : extra());
  if (!q.key.length) return { score: 0, complete: false, exact: false, fuzzy: false, missing: [] };
  let got = 0, total = 0, inName = 0, fuzzy = false;
  const missing: string[] = [];
  for (const w of q.key) {
    const weight = STREET_WORDS.has(w) ? 0.5 : minor(w) ? 0.4 : /^\d+$/.test(w) ? 0.8 : 1;
    total += weight;
    let best = 0;
    const pre = w === q.open;
    for (const t of nt) best = Math.max(best, wordScore(w, t, pre));
    if (best >= 0.6) {
      got += weight * best;
      if (best < 0.85) fuzzy = true;
      // Una errata de dos letras («concha»/«contra») suma, pero no basta para dar el nombre por completo
      if (best >= 0.75) {
        if (!minor(w) && !STREET_WORDS.has(w)) inName++;
      } else if (!minor(w)) missing.push(w);
      continue;
    }
    let sd = 0;
    for (const t of side()) sd = Math.max(sd, wordScore(w, t, pre));
    if (sd >= 0.6) {
      got += weight * sd * 0.55;
      if (sd < 0.85) fuzzy = true;
    } else if (!minor(w)) missing.push(w);
  }
  const nk = nt.filter((w) => !STOP.has(w));
  const exact = nk.length === q.key.length && q.key.every((w, i) => nk[i] === w);
  const significant = q.key.some((w) => !minor(w) && !STREET_WORDS.has(w));
  return { score: total ? got / total : 0, complete: !missing.length && (inName > 0 || !significant), exact, fuzzy, missing };
}

/** «Karting GP de León» → variantes para preguntar a un servicio que no tolera palabras de más. */
export function variants(q: string): string[] {
  const t = tokens(q), out = new Set<string>([q.trim()]);
  if (t.key.length >= 2) out.add(t.key.join(' '));
  // Sin la palabra más corta que no sea número (siglas como GP, SL, SA…)
  const shortest = t.key.filter((w) => !/^\d+$/.test(w)).sort((a, b) => a.length - b.length)[0];
  if (t.key.length >= 3 && shortest && shortest.length <= 3) out.add(t.key.filter((w) => w !== shortest).join(' '));
  return [...out].filter(Boolean);
}
