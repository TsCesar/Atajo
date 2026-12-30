/**
 * Lo que se pide en otro idioma, dicho como lo entiende el buscador: «Apotheke in Köln, jetzt geöffnet» → «farmacias abiertas ahora en Köln»,
 * «東京の薬局» → «farmacias en 東京». La interfaz puede ir en un idioma y escribirse en otro, o en varios a la vez («farmacias near me»).
 *
 * Primero se prueba con las lenguas que tienen que ver: la de la interfaz, las del teléfono, las de donde se está y el inglés. Con todas las demás, solo
 * si no hay duda: una palabra larga o de otro alfabeto que en varias quiere decir lo mismo. «Plaza» es una playa en Polonia, pero no aquí.
 *
 * Las palabras (vocabulario.txt, tools/idiomas/vocabulario.ts) son de iD (ISC) y Organic Maps (Apache 2.0); las formas de pedir, de frames.ts.
 */
import { lang } from '../i18n/index.ts';
import { catName, catOne } from '../i18n/kinds.ts';
import { CATEGORIES } from './catalog.ts';
import { FRAMES, SAME, type Frame } from './frames.ts';
import { centreOf } from './centre.ts';
import { sensesOf } from './sense.ts';
import { edits, fold } from './text.ts';
import { addWords, CUISINES, typeOf } from './words.ts';

let raw = '';
/** idioma → dónde empieza y acaba su trozo */
const parts = new Map<string, [number, number]>();
const shelves = new Map<string, Map<string, [string, string][]>>();
const books = new Map<string, Map<string, string>>();
export function learnTongues(text: string): void {
  raw = text; parts.clear(); books.clear(); shelves.clear(); far = null; avoid = null;
  let last = '';
  for (const m of text.matchAll(/^=(\S+)$/gm)) { if (last) parts.get(last)![1] = m.index; parts.set((last = m[1]), [m.index + m[0].length + 1, text.length]); }
  addWords([...bookOf('es')]);
}
export const tonguesReady = () => !!raw;
const base = (l: string) => l.split('-')[0].toLowerCase();
/** Donde se habla más de una; en los demás países, la que diga el teléfono. */
const SPOKEN: Record<string, string> = {
  ES: 'es ca gl eu', AD: 'ca es fr', CH: 'de fr it', BE: 'nl fr de', LU: 'fr de', CA: 'en fr', FI: 'fi sv', MA: 'ar fr', DZ: 'ar fr', TN: 'ar fr', LB: 'ar fr', EH: 'ar es', IL: 'he ar', CY: 'el tr', BA: 'sr', ME: 'sr', XK: 'sr', MT: 'en it', IN: 'hi en ta mr kn pa', SG: 'en zh', MY: 'ms zh en',
  HK: 'zh en', MO: 'zh pt', TW: 'zh', BY: 'be ru', KZ: 'kk ru', UA: 'uk ru', MD: 'ro ru', EE: 'et ru', LV: 'lv ru', IT: 'it de', ZA: 'en af', IE: 'en ga', GB: 'en cy', NZ: 'en mi', US: 'en es', PH: 'en', PK: 'ur en', KE: 'sw en', TZ: 'sw en', AE: 'ar en', QA: 'ar en', RW: 'en fr', CM: 'fr en', VA: 'it', SM: 'it', MC: 'fr it', LI: 'de', GI: 'en es', JE: 'en', GG: 'en', IM: 'en', FO: 'da', GL: 'da', AX: 'sv', SJ: 'nb', MK: 'mk', LK: 'ta en',
};
const localOf = (cc: string): string[] => { if (SPOKEN[cc]) return SPOKEN[cc].split(' '); try { return [new Intl.Locale(`und-${cc}`).maximize().language]; } catch { return []; } };
const lands = new Map<string, string | undefined>();
const landOf = (l: string): string | undefined => { if (!lands.has(l)) { let r: string | undefined; try { r = new Intl.Locale(l).maximize().region; } catch { /* sin él */ } lands.set(l, r); } return lands.get(l); };
/** Las lenguas que tienen que ver con quien busca, por orden. El español no: es con el que ya se entiende todo. */
export function closeBy(home?: string): string[] {
  const phone = (globalThis as { __idiomas?: string[] }).__idiomas ?? [];
  return [...new Set([lang, ...phone, ...(home ? localOf(home) : []), 'en'].map((l) => base(l)).map((l) => (l === 'no' || l === 'nn' ? 'nb' : l)))].filter((l) => l !== 'es');
}

const FAMILY: Record<string, string[]> = { zh: ['zh', 'zh-Hans', 'zh-Hant', 'yue'], sr: ['sr', 'hr', 'bs'] };
const glued = (l: string) => !!frameOf(l)?.solid;
/** Cada palabra de una lengua y lo que pide: el tipo de sitio, o «c:italian» si es una cocina. */
export function bookOf(l: string): Map<string, string> {
  let b = books.get(l);
  if (b) return b;
  books.set(l, (b = new Map()));
  // Como se llaman en la propia aplicación, si es la suya
  if (l === base(lang) && l !== 'es') for (const c of CATEGORIES) if (c.id !== 'sights') for (const n of [catName(c), catOne(c)]) { const f = fold(n); if (f && !b.has(f)) b.set(f, c.id); }
  for (const k of FAMILY[l] ?? [l]) {
    const p = parts.get(k); if (!p) continue;
    for (const line of raw.slice(p[0], p[1]).split('\n')) { const [to, ...ws] = line.split('|'); for (const w of ws) { const x = glued(l) ? w.replace(/ /g, '') : w; if (x && !b.has(x)) b.set(x, to); } }
  }
  return b;
}

// ---- Las formas de pedir ----
type Field = 'go' | 'me' | 'by' | 'at' | 'in' | 'of' | 'now' | 'all' | 'duty' | 'cheap' | 'best' | 'way' | 'see' | 'for';
interface Ready { f: Frame; solid: boolean; phrases: Map<string, { k: Field; w: string[] }[]>; post: string[]; pre: string[]; ends: Set<string>; flat: [Field, string][] }
const frames = new Map<string, Ready>();
function frameOf(l: string): Frame | undefined { return FRAMES[l] ?? FRAMES[SAME[l] ?? '']; }
const split = (s: string) => s.replace(/['’ʼ`´]/g, ' ');
function readyFrame(l: string): Ready | null {
  const had = frames.get(l); if (had) return had;
  const f = frameOf(l); if (!f) return null;
  const phrases: Ready['phrases'] = new Map(), flat: [Field, string][] = [];
  for (const k of ['me', 'by', 'at', 'see', 'all', 'duty', 'now', 'cheap', 'best', 'way', 'go', 'in', 'of', 'for'] as Field[]) for (const p of (f[k as keyof Frame] as string | undefined)?.split('|') ?? []) {
    const w = fold(split(p)).split(' ').filter(Boolean); if (!w.length) continue;
    const list = phrases.get(w[0]) ?? phrases.set(w[0], []).get(w[0])!; if (!list.some((x) => x.w.length === w.length && x.w.every((y, i) => y === w[i]))) list.push({ k, w });
    flat.push([k, w.join('')]);
  }
  for (const x of phrases.values()) x.sort((a, b) => b.w.length - a.w.length);
  const r: Ready = { f, solid: !!f.solid, phrases, post: (f.post ?? '').split('|').map((p) => fold(split(p))).filter(Boolean).sort((a, b) => b.length - a.length), pre: (f.pre ?? '').split('|').filter(Boolean), ends: new Set((f.ends ?? '').split('|').filter(Boolean)), flat: flat.sort((a, b) => b[1].length - a[1].length) };
  frames.set(l, r); return r;
}

/** Lo que se ha entendido, dicho en español. */
export interface Said { text: string; lang: string; /** cuánto se ha reconocido de esa lengua */ mods: number; /** lleva alguna palabra que no puede ser española */ own?: boolean; /** hay una palabra de esa lengua que une o matiza, y no solo una terminación */ link?: boolean; /** el sitio que se dice no consta: puede que no se haya entendido bien */ unsure?: boolean; /** puede ser el nombre de un sitio, y este es: «Lleida airport», «China Bar» */ name?: string }
export interface Context {
  home?: string;
  /**
   * ¿Es una población, una región o un país? Con qué nombre buscarlo, o null. `bends`: puede llevar otra terminación («Krakowie», «Helsingissä»);
   * `sure`: delante lleva un «en», y vale cualquiera; si no, solo si es conocida o de aquí. `size`: solo si es conocida o de aquí (1) o si la conoce cualquiera (2).
   */
  place?: (name: string, o: { bends?: boolean; sure?: boolean; size?: 1 | 2; /** solo de ese país */ in?: string; /** ya sin la terminación: cuántas letras más pueden haber cambiado */ ends?: number; /** el país donde se habla, si no es de aquí: «Helsingissä» es antes Helsinki que Helsingør */ land?: string }) => string | null;
  /** Un país con el nombre que tiene en esa lengua. */
  country?: (name: string, lang: string, bends?: boolean) => string | null;
}

const spanish = (to: string, one = false): string => { const c = to.startsWith('c:') ? null : CATEGORIES.find((x) => x.id === to); return c ? (one ? c.uno ?? c.es : c.es) : CUISINES.find((x) => x.id === to.slice(2))?.label ?? ''; };
/** Igual salvo en cómo acaba cada palabra: «italienische Restaurants» y «italienisches Restaurant», «аптеки» y «аптека». */
function sameStem(a: string, b: string, ends: Set<string>): boolean {
  const x = a.split(' '), y = b.split(' ');
  return x.length === y.length && x.every((v, i) => {
    const w = y[i]; if (v === w) return true;
    let k = 0; while (k < v.length && v[k] === w[k]) k++;
    // Una terminación puede empezar como la otra («gostinitsy», «gostinitsa»): se prueba también un poco antes
    for (let j = k; j >= Math.max(4, k - 2); j--) { const p = v.slice(j), q = w.slice(j); if ((!p || ends.has(p)) && (!q || ends.has(q))) return true; }
    return false;
  });
}
/** Las palabras de una lengua que empiezan por esa letra: mirar si otra se le parece no es recorrer mil, sino unas decenas. */
function startsWith(l: string, c: string): [string, string][] {
  let m = shelves.get(l); if (!m) { shelves.set(l, (m = new Map())); for (const e of bookOf(l)) { const k = e[0][0], g = m.get(k); if (g) g.push(e); else m.set(k, [e]); } }
  return m.get(c) ?? [];
}
/**
 * El tipo de sitio que se pide con esas palabras en esa lengua. `level` 0: tal cual; 1: con otra terminación; 2: también con una errata, que solo se
 * perdona en la lengua de la interfaz o si ya se le ha reconocido otra cosa («Mercadona» no es un mercado).
 */
function kindIn(l: string, words: string, level: 0 | 1 | 2): string | null {
  if (words.includes(' ') && isSpanish(words)) return null;
  const s = glued(l) ? words.replace(/ /g, '') : words, b = bookOf(l), hit = bookOf('xx').get(words) ?? b.get(s);
  if (hit) return hit;
  const es = typeOf(words); if (es) return es.cuisine ? `c:${es.cuisine}` : es.cat.id;
  // «Estación Aranguren» no pide un «estacionament», aunque en catalán solo cambie el final: en español ya quiere decir algo
  if (!level || s.length < 5 || (lang === 'es' && sensesOf(words))) return null;
  const ends = readyFrame(l)?.ends;
  if (ends?.size) for (const k of [l, 'xx']) for (const [w, to] of startsWith(k, s[0])) if (Math.abs(w.length - s.length) <= 4 && w.length > 3 && sameStem(s, w, ends)) return to;
  if (level < 2 || s.length < 6 || /[^a-z0-9 ñ]/.test(s)) return null;
  const max = s.length >= 9 ? 2 : 1; let best: string | null = null, d = max + 1;
  for (const [w, to] of startsWith(l, s[0])) if (w.length >= 5 && Math.abs(w.length - s.length) <= max) { const e = edits(w, s, max); if (e < d) { d = e; best = to; } }
  return best;
}

interface Found { now?: boolean; duty?: boolean; all?: boolean; cheap?: boolean; best?: boolean; me?: boolean; way?: boolean; see?: boolean }
const phrase = (to: string, m: Found, where: string, one = false) => `${m.best ? 'los mejores ' : ''}${spanish(to, one).toLowerCase()}${m.now ? ' abiertos ahora' : ''}${m.duty ? ' de guardia' : ''}${m.all ? ' 24 horas' : ''}${m.cheap ? ' baratos' : ''}${where || (m.me ? ' cerca de mí' : m.way ? ' en mi ruta' : '')}`;
/** En las lenguas que hacen el plural como la nuestra se sabe si se pide una lista («musei di Roma») o un sitio con ese nombre («museo di Roma»). */
const PLURAL: Record<string, RegExp> = { en: /s$/, fr: /[sx]$/, pt: /s$/, ca: /s$/, gl: /s$/, tr: /l[ae]ri?$/ }, LAST = /^(?:en|de|nl|sv|da|nb|no|fi|et|hu|tr|is|lv|lt)$/;
/**
 * ¿Se piden varios («Apotheken», «ristoranti») o uno? Donde no lo dice una letra, lo dice que haya otra palabra para lo mismo que solo es más corta o más
 * larga. Si no se sabe, `undefined`. De «gas stations» cuenta la última palabra, y de «salons de thé», la primera.
 */
function manyIn(l: string, words: string, to: string): boolean | undefined {
  const w = words.split(' '), es = !!typeOf(words); if (es || bookOf('en').has(words)) return /s$/.test(es ? w[0] : w[w.length - 1]);
  const key = LAST.test(l) ? w[w.length - 1] : w[0]; if (PLURAL[l]) return PLURAL[l].test(key);
  const same = [l, 'xx'].flatMap((b) => startsWith(b, key[0])).filter((e) => e[1] === to).map((e) => e[0]);
  if (l === 'it') return /i$/.test(key) || (/e$/.test(key) && same.some((x) => x === `${key.slice(0, -1)}a` || x === `${key.slice(0, -1)}ia`));
  // «Bageren», «bastun»: en danés, noruego y sueco, así acaba el artículo
  const the = /^(?:da|nb|no|sv)$/.test(l) ? /^(?:e?n|e?t)$/ : null;
  return same.some((x) => x !== key && key.startsWith(x) && key.length - x.length <= 3 && !the?.test(key.slice(x.length))) || (same.some((x) => x !== key && x.startsWith(key) && x.length - key.length <= 3) ? false : undefined);
}

/** De esto suele haber uno en cada ciudad: aunque no se sepa si va en plural, con la ciudad al lado es ese. */
const ONE_EACH = /^(?:airport|train|bus|ferry|cathedral|university|stadium|townhall)$/;

/** Donde se come o se bebe: «Pizzeria Napoli» y «Café Paris» son su nombre más veces que un tipo de sitio en esa ciudad. */
const EATS = /^(?:food|fastfood|bar|cafe|c:.+)$/;

/** Cada palabra, con su sitio en lo escrito: el nombre del lugar se devuelve como se ha puesto, con sus tildes. Lo piden todas las lenguas seguidas. */
let cutOf = '', cutAs: { w: string; a: number; z: number }[] = [];
function pieces(q: string) {
  if (q !== cutOf) { cutOf = q; cutAs = []; for (const m of q.matchAll(/[^\s,;'’ʼ`´¿?¡!。、]+/g)) for (const w of fold(m[0]).split(' ')) if (w) cutAs.push({ w, a: m.index, z: m.index + m[0].length }); }
  return cutAs;
}
/** Las palabras que unen o matizan en las lenguas de aquí: que otra de lejos también las tenga («do», en polaco) no dice que se haya escrito en ella. */
let shared = new Set<string>(), sharedFor = '';
function share(near: string[]) {
  const k = near.join(' '); if (k === sharedFor) return; sharedFor = k; shared = new Set(SPANISH);
  for (const l of near) for (const p of readyFrame(l)?.phrases.values() ?? []) for (const y of p) for (const w of y.w) shared.add(w);
}
function spaced(q: string, l: string, r: Ready, far: boolean, x: Context): Said | null {
  const u = pieces(q);
  if (!u.length || u.length > 14) return null;
  const at = (i: number, k: Field[]) => r.phrases.get(u[i]?.w)?.find((p) => k.includes(p.k) && p.w.every((w, j) => u[i + j]?.w === w)) ?? null;
  const text = (a: number, z: number) => q.slice(u[a].a, u[z - 1].z);
  // Lo que se dice delante
  let s = 0; for (;;) { const g = at(s, ['see']) ? null : at(s, ['go']); if (!g || s + g.w.length >= u.length) break; s += g.w.length; }
  const m: Found = {}; let mods = s, own = false, link = false;
  const mine = (w: string[]) => { if (far && !w.some((y) => !shared.has(y))) return; link = true; if (w.some((y) => !SPANISH.has(y))) own = true; };
  /** «Ouro Preto» y «Ribeirão Preto» son ciudades, aunque «preto» sea cerca en gallego: una palabra suelta que es parte del nombre de una población no matiza nada. */
  const inName = (i: number) => !!x.place && [[i - 1, i + 1], [i - 2, i + 1], [i, i + 2]].some(([f, t]) => f >= s && t <= u.length && x.place!(text(f, t), { sure: true }));
  // Los matices, estén donde estén
  const keep: number[] = [];
  for (let i = s; i < u.length;) {
    const p = at(i, ['me', 'by', 'see', 'all', 'duty', 'now', 'cheap', 'best', 'way']);
    if (!p || (p.w.length === 1 && inName(i))) { keep.push(i++); continue; }
    if (p.k === 'by' && i + p.w.length < u.length) for (let j = 0; j < p.w.length; j++) keep.push(i + j);
    else { if (p.k === 'me' || p.k === 'by') m.me = true; else m[p.k as 'now'] = true; mods += p.w.length; mine(p.w); }
    i += p.w.length;
  }
  // También detrás: «… nerede», «…を探して», «… bitte»
  while (keep.length > 1) { const g = r.phrases.get(u[keep[keep.length - 1]].w)?.find((p) => p.k === 'go' && p.w.length === 1); if (!g || u[keep[keep.length - 1]].w.length < 3) break; keep.pop(); mods++; }
  let unsure = false, weak = false;
  const small = (i: number) => u[i].w.length < 5 && !!r.phrases.get(u[i].w)?.some((p) => p.w.length === 1 && (p.k === 'go' || p.k === 'of' || p.k === 'in'));
  const z = keep.length; let a = 0; if (!m.see) while (a < z - 1 && small(keep[a])) a++;
  const W = (a: number, z: number) => keep.slice(a, z).map((i) => u[i].w).join(' ');
  const name = (a: number, z: number) => (keep[z - 1] - keep[a] === z - 1 - a ? text(keep[a], keep[z - 1] + 1) : keep.slice(a, z).map((i) => text(i, i + 1)).join(' '));
  const land = far ? landOf(l) : undefined;
  /** El sitio que hay entre esas dos palabras: conocido, o lo que ponga si delante lleva su «en». */
  const where = (a: number, z: number, sure: boolean): string | null => {
    const core = centreOf(name(a, z)), town = core?.of ? (x.place ? x.place(core.of, { sure, size: 1 }) : core.of) : null; if (core && (town || !core.of)) return town ? `el centro de ${town}` : 'el centro';
    const n = name(a, z), o = { bends: sure && !!r.f.bends, sure, land }, whole = x.place?.(n, o); if (whole) { weak ||= sure && !x.place!(n, { ...o, size: 1 }); return whole; }
    const last = u[keep[z - 1]].w, first = u[keep[a]].w;
    // «Berlin'de», «दिल्ली में», «budapesti», «Bilbon», «Helsingissä»: sin lo que se le pega detrás
    if (r.post.length) {
      if (z - a > 1 && r.post.includes(last)) { const k = name(a, z - 1), y = x.place?.(k, { sure: true }); if (y || !far) { mods++; unsure ||= !y; return y ?? k; } }
      for (const p of r.post) if (last.length - p.length >= 3 && last.endsWith(p)) { const k = n.slice(0, n.length - p.length), y = x.place?.(k, { sure, ends: r.f.grade ? 2 : 0, land }); if (y) { mods++; weak ||= sure && !x.place!(k, { sure, ends: r.f.grade ? 2 : 0, land, size: 1 }); return y; } }
    }
    // «בתל אביב», «بدبي»: la preposición, pegada delante
    for (const p of r.pre) if (first.length - p.length >= 2 && first.startsWith(p)) { const k = n.slice(p.length), y = x.place?.(k, { sure: true }); if (y) { mods++; weak ||= !x.place!(k, { sure: true, size: 1 }); return y; } }
    if (!sure || (far && x.place && mods < 2)) return null;
    unsure = true; return n;
  };
  /** Se busca primero por su nombre, tal como se ha escrito, y si no lo hay, el tipo de sitio allí. */
  const called = (kind: string, n: string): Said => ({ ...done(`${spanish(kind, true).toLowerCase()} ${n}`), name: text(s, u.length) });
  const lone = (l: string, words: string, kind: string) => !manyIn(l, words, kind) && !Object.values(m).some(Boolean);
  const done = (text: string): Said => ({ text, lang: l, mods, ...(unsure ? { unsure } : {}), ...(own ? { own } : {}), ...(link ? { link } : {}) });
  const inAt = (k: number) => { const p = r.phrases.get(u[keep[k]]?.w)?.find((y) => (y.k === 'in' || y.k === 'by' || y.k === 'at' || y.k === 'of' || y.k === 'for') && y.w.every((w, j) => u[keep[k + j]]?.w === w)); return p && k + p.w.length < keep.length ? p : null; };
  if (m.see) {
    if (a >= z) return done(`qué ver${m.me ? ' cerca de mí' : ''}`);
    let k = a; const p = inAt(k); if (p) k += p.w.length;
    const n = where(k, z, !!p); return n ? done(`qué ver en ${n}`) : null;
  }
  if (a >= z) return null;
  // Una errata o una terminación rara solo se perdonan en la lengua de la interfaz, o si ya se le ha reconocido otra cosa: «Mercadona» no es un mercado
  const level = () => ((far || l !== base(lang)) && !mods ? 1 : 2);
  const whole = kindIn(l, W(a, z), level());
  if (whole) return done(phrase(whole, m, ''));
  // «Apotheken in Berlin», «cafés près de la gare»
  for (let k = a + 1; k < z - 1; k++) {
    const p = inAt(k); if (!p) continue;
    // En una lengua que no se espera, una palabra aproximada solo vale si el sitio existe
    const plain = kindIn(l, W(a, k), level()), kind = plain ?? (p.k === 'in' ? kindIn(l, W(a, k), 2) : null); if (!kind) continue;
    mine(p.w);
    if (p.k === 'for') { mods += p.w.length; return done(phrase(kind, m, '')); }
    let from = k + p.w.length; while (from < z - 1 && small(keep[from])) from++;
    if (p.k === 'of') { const many = manyIn(l, W(a, k), kind); if (many === undefined) continue; if (!many) return null; const n = where(from, z, false); return n ? done(phrase(kind, m, ` de ${n}`)) : null; }
    // «Cerca de la estación»: lo que hay al lado también se dice en su lengua
    if (p.k === 'by' || p.k === 'at') { const to = kindIn(l, W(from, z), 1); if (to && (p.k === 'by' ? !to.startsWith('c:') : /^(train|bus|metro|airport|hospital|ferry|beach|university|stadium)$/.test(to))) { mods += p.w.length; return done(phrase(kind, m, ` cerca de ${spanish(to, true).toLowerCase()}`)); } if (p.k === 'at') return null; }
    mods += p.w.length; const n = where(from, z, true); if (!n || (!plain && unsure)) { mods -= p.w.length; continue; }
    // «Restaurace U komína», «Albergo al Lago», «Marché aux Poissons»: uno solo, y en un sitio que no consta o es un pueblo de otra parte del mundo, suele llamarse así
    // («Flowers by Raunstrup», aunque vaya en plural)
    if (x.place && (unsure || weak) && (lone(l, W(a, k), kind) || (unsure && p.w[0] === 'by'))) return called(kind, n);
    return done(phrase(kind, m, p.k === 'by' ? ` cerca de ${n}` : ` en ${n}`));
  }
  // «Berlin'de eczane», «budapesti gyógyszertár», «Berlin pharmacies», «pharmacy Berlin»: sin nada en medio, si lo demás es una población
  const long = (w: string) => { if (w.length >= 6 && !mods) mods = 0.5; };
  /**
   * Sin nada que los una y en singular puede ser el nombre de un sitio: «Lleida airport» y «gare Lyon» son ese aeropuerto y esa estación, «China Bar», un
   * restaurante de Melbourne, y «Hotel Roma» hay en cualquier parte. Se busca así antes que el tipo de sitio en esa población. Con «pharmacy Berlin» no hay
   * duda, porque a Berlín la conoce cualquiera y las farmacias no se llaman así; en plural o con un matiz, tampoco. Donde la palabra no dice si son varios
   * («restaurace Praha», «Caffe Casablanca»), depende de que la ciudad sea del país.
   */
  const joined = (kind: string, n: string, k: number, first: boolean): Said | null => {
    const many = manyIn(l, first ? W(k, z) : W(a, k), kind), mod = Object.values(m).some(Boolean), here = !x.place || !!x.place(n, { in: x.home }) || !!x.place(n, { in: landOf(l) }), ended = mods > Math.max(s, 0.5);
    // «Manhattan Studio» no está en danés: de una lengua de fuera hace falta que la palabra sea de las que conoce cualquiera, o que la ciudad sea de allí
    if (far && x.place && !link && !here && !ended && !bookOf('xx').has(first ? W(k, z) : W(a, k))) return null;
    // (y si dice una ciudad y a la vez «cerca», una de las dos cosas es su nombre: «Hotel Porto Preto»)
    const yes = m.me ? false : many === true || mod || (ended ? here && !weak : many === undefined ? here && !ONE_EACH.test(kind) : !first && !EATS.test(kind) && !CATEGORIES.find((c) => c.id === kind)?.named && (!x.place || !!x.place(n, { size: 2 })));
    return yes ? done(phrase(kind, m, ` en ${n}`)) : called(kind, n);
  };
  for (let k = a + 1; k < z; k++) { const kind = kindIn(l, W(k, z), 1); if (!kind) continue; let n = where(a, k, false); if (n) { long(W(k, z)); const j = joined(kind, n, k, true); if (j) return j; continue; }
    // «강남역 근처 카페»: en coreano, cerca de lo que va delante
    if (l === 'ko' && m.me) { m.me = false; n = name(a, k); unsure = true; return done(phrase(kind, m, ` cerca de ${n}`)); }
  }
  for (let k = z - 1; k > a; k--) { const kind = kindIn(l, W(a, k), 1), n = kind && where(k, z, false); if (n) { long(W(a, k)); const j = joined(kind, n, k, false); if (j) return j; continue; }
    // «пляжи Валенсии», «restaurace Prahy»: el nombre de la ciudad, en genitivo
    if (kind && r.f.bends && !r.post.length && z - k === 1) { const y = x.place?.(name(k, z), { ends: 2, land }); if (y) { long(W(a, k)); const j = joined(kind, y, k, false); if (j) return j; } }
  }
  return null;
}
/** Un nombre con un matiz: «Sixt in der Nähe» → «Sixt cerca de mí». */
function withMod(q: string, r: Ready, l: string, x: Context): Said | null {
  const w = [...q.matchAll(/\S+/g)].map((m) => ({ f: fold(split(m[0])), a: m.index }));
  for (let n = Math.min(4, w.length - 1); n >= 1; n--) {
    const tail = w.slice(-n).map((y) => y.f).join(' '), p = r.phrases.get(tail.split(' ')[0])?.find((y) => (y.k === 'me' || y.k === 'way') && y.w.join(' ') === tail);
    if (p && n === 1 && [2, 3].some((k) => k <= w.length && x.place?.(q.slice(w[w.length - k].a), { sure: true }))) continue;
    if (p && tail.length > 4) return { text: `${q.slice(0, w[w.length - n].a).trim()}${p.k === 'me' ? ' cerca de mí' : ' en mi ruta'}`, lang: l, mods: 1 };
  }
  return null;
}

/** Las que se escriben seguidas: chino, japonés y tailandés, y el coreano sin espacios. */
function run(q: string, l: string, r: Ready, x: Context): Said | null {
  let s = fold(q).replace(/ /g, ''), mods = 0; const m: Found = {}, all = s, b = bookOf(l), kind = (w: string) => b.get(w) ?? bookOf('xx').get(w);
  if (!/[^\x00-\u024f]/.test(s)) return null;
  // Si todo es ya un tipo de sitio, no se le quita nada
  if (!kind(s)) for (const [k, p] of r.flat) {
    const i = s.indexOf(p); if (i < 0 || ((k === 'in' || k === 'of' || k === 'for' || k === 'at') && i > 0) || (k === 'go' && i > 0 && i + p.length < s.length)) continue;
    if (p.length === s.length) { if (k === 'see') return { text: 'qué ver', lang: l, mods: 1 }; continue; }
    // Un trozo de dentro de la palabra que se busca no es un matiz: lo que queda tiene que seguir pidiendo algo
    const left = `${s.slice(0, i)} ${s.slice(i + p.length)}`;
    if (k !== 'see' && k !== 'go' && k !== 'in' && ![...b.keys(), ...bookOf('xx').keys()].some((w) => w.length > 1 && left.includes(w))) continue;
    s = left.replace(' ', ''); mods++;
    if (k === 'me' || k === 'by') m.me = true; else if (k !== 'go' && k !== 'in' && k !== 'of') m[k as 'now'] = true;
  }
  const named = (n: string) => (n && x.country?.(n, l)) || n;
  let linked = false;
  const strip = (n: string) => { for (const p of r.post) { const x = p.replace(/ /g, ''); if (n.endsWith(x) && n.length > x.length) { linked = true; return n.slice(0, -x.length); } } return n; };
  if (m.see) { const n = named(strip(s)); return { text: n ? `qué ver en ${n}` : `qué ver${m.me ? ' cerca de mí' : ''}`, lang: l, mods }; }
  let best: { w: string; to: string; end: boolean } | null = null;
  for (const book of [b, bookOf('xx')]) for (const [w, to] of book) if ((s.endsWith(w) || s.startsWith(w)) && (!best || w.length > best.w.length)) best = { w, to, end: s.endsWith(w) };
  if (!best || (best.w.length < 2 && s !== best.w && all.length > 6)) return null;
  let n = strip(best.end ? s.slice(0, -best.w.length) : s.slice(best.w.length)); if (!best.end) for (const [k, p] of r.flat) if (k === 'in' && n.startsWith(p) && n.length > p.length) { n = n.slice(p.length); linked = true; break; }
  // «北畑公園», «武田歯科医院»: ese parque y esa clínica se llaman así. Solo es un tipo de sitio en otro si ese otro consta, o si algo los une («新宿のカフェ»)
  const core = n ? centreOf(n) : null; if (core) return { text: phrase(best.to, m, ` en el centro${core.of ? ` de ${named(core.of)}` : ''}`), lang: l, mods: mods + 1 };
  if (n && !m.me && x.place) {
    const cc = x.country?.(n, l), town = x.place(n, { in: x.home, size: 1 }) ?? x.place(n, { sure: true, size: 2 });
    // «中国银行» es el Banco de China, y no los bancos de China
    if (!linked && (cc ? x.place(cc, { in: x.home, sure: true }) : !town)) return null;
    if (linked && !cc && !town) return { text: `${spanish(best.to, true).toLowerCase()} ${n}`, lang: l, mods, name: q.trim() };
  }
  n = named(n);
  return { text: phrase(best.to, m, n ? ` ${m.me ? 'cerca de' : 'en'} ${n}` : ''), lang: l, mods };
}

let far: Map<string, string> | null = null, avoid: Set<string> | null = null, sees: [string, string][] | null = null;
/** Palabras que en las demás lenguas no dejan duda: largas o de otro alfabeto, o que en dos de ellas quieren decir lo mismo; y que aquí no son otra cosa. */
function anywhere(w: string): { l: string; to: string } | null {
  if (!far) {
    far = new Map(); const seen = new Map<string, { to: string; l: string; n: number }>();
    for (const l of parts.keys()) if (l !== '-') for (const line of raw.slice(...parts.get(l)!).split('\n')) { const [to, ...ws] = line.split('|'); for (const x of ws) if (x) { const y = seen.get(x); if (!y) seen.set(x, { to, l, n: l === 'xx' ? 2 : 1 }); else if (y.to === to && base(y.l) !== base(l)) y.n++; else if (y.to !== to) y.n -= 0.5; } }
    for (const [x, { to, l, n }] of seen) if ((/[^a-z0-9 ñ]/.test(x) && x.length > 1) || x.length >= 9 || (n >= 2 && x.length >= 5)) far.set(x, `${l}|${to}`);
  }
  const v = isSpanish(w) ? undefined : far.get(w); if (!v) return null; const [l, to] = v.split('|'); return { l, to };
}

const SCRIPT: Record<string, RegExp> = { el: /\p{Script=Greek}/u, ru: /\p{Script=Cyrillic}/u, uk: /\p{Script=Cyrillic}/u, bg: /\p{Script=Cyrillic}/u, ar: /\p{Script=Arabic}/u, fa: /\p{Script=Arabic}/u, he: /\p{Script=Hebrew}/u, hi: /\p{Script=Devanagari}/u, th: /\p{Script=Thai}/u, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, ko: /\p{Script=Hangul}/u, zh: /\p{Script=Han}/u };
/** Las que también son españolas: no dicen que lo escrito esté en otro idioma. */
const SPANISH = new Set('a al ante con de del desde el en entre la las lo los o para por que se sin su un una unas uno unos y e u mi me si no abierto abierta abiertos abiertas ahora hoy barato barata baratos baratas economico economica economicos economicas cerca cercano cercana aqui junto mejor mejores hacer ver visitar ruta camino 24 7 h horas hotel hoteles bar bares turismo guardia noche toda busca buscar quiero necesito'.split(' '));
/** ¿Lleva letras que no son latinas? */
export const FOREIGN = /[^\x00-\u024f\u1e00-\u1eff\u2000-\u206f]/;
/** Palabras que en un país de habla hispana son una cosa y en otro, otra: en Perú un grifo es una gasolinera y en Colombia una droguería es una farmacia. */
const LOCAL: Record<string, Record<string, string>> = Object.fromEntries(([
  ['PE', { fuel: 'grifo|grifos', pharmacy: 'botica|boticas' }], ['CO', { pharmacy: 'drogueria|droguerias', bakery: 'panaderia|bizcocheria' }], ['CL', { fuel: 'servicentro|copec', liquor: 'botilleria' }], ['AR', { parking: 'playa de estacionamiento|cochera|cocheras', kiosk: 'kiosco|maxikiosco' }],
  ['UY', { market: 'almacen|almacenes', tyres: 'gomeria' }], ['CR', { fuel: 'bomba|bombas', market: 'pulperia|pulperias' }], ['DO', { fuel: 'bomba|bombas', market: 'colmado|colmados' }], ['VE', { fuel: 'bomba|bombas', market: 'abasto|abastos' }], ['HN', { market: 'pulperia|pulperias' }], ['NI', { market: 'pulperia|pulperias' }], ['CU', { fuel: 'servicentro|servicentros|cupet' }], ['EC', { pharmacy: 'botica' }], ['MX', { hardware: 'tlapaleria|tlapalerias', wc: 'sanitarios|sanitario' }], ['PR', { market: 'colmado|colmados' }],
] as [string, Record<string, string>][]).map(([cc, o]) => [cc, Object.fromEntries(Object.entries(o).flatMap(([to, l]) => l.split('|').map((w) => [w, to])))]));
/** ¿Empieza por una palabra que en ese país quiere decir otra cosa? */
export const localWord = (q: string, home?: string): boolean => { const here = LOCAL[home ?? '']; return !!here && fold(q).split(' ').some((_, k, w) => fold(w.slice(0, k + 1).join(' ')) in here); };
/** ¿Es, entero, un tipo de sitio en alguna de las lenguas que tienen que ver? «Hôtel de ville» no es un hotel. */
export function wholeIn(q: string, home?: string): string | null {
  const here = LOCAL[home ?? '']; if (here) { const w = q.trim().split(/\s+/); for (let n = Math.min(3, w.length); n; n--) { const to = here[fold(w.slice(0, n).join(' '))]; if (to) return [phrase(to, {}, ''), ...w.slice(n)].join(' '); } }
  const f = fold(split(q)); if (!raw || !f.includes(' ') || isSpanish(f)) return null;
  const to = bookOf('xx').get(f) ?? closeBy(home).map((l) => bookOf(l).get(f)).find(Boolean); return to ? phrase(to, {}, '') : null;
}
/** Lo que también se dice así en español y es otra cosa: «plaza», «casa de campo». */
const isSpanish = (f: string) => lang === 'es' && (avoid ??= new Set(raw.slice(...(parts.get('-') ?? [0, 0])).trim().split('|'))).has(f);
/** Lo escrito, en español, si se reconoce que pide un tipo de sitio o que se busca cerca. Si no, null: es un nombre, o ya está en español. */
export function inSpanish(q: string, x: Context = {}): Said | null {
  if (!raw || !q.trim() || q.length > 90) return null;
  const other = FOREIGN.test(q), near = closeBy(x.home); share(near); const memo = new Map<string, string | null>();
  const place = x.place && ((n: string, o: { bends?: boolean; sure?: boolean; ends?: number; land?: string; size?: 1 | 2; in?: string }) => { const k = `${n}|${o.bends}|${o.sure}|${o.ends}|${o.land}|${o.size}|${o.in}`; let v = memo.get(k); if (v === undefined) memo.set(k, (v = x.place!(n, o))); return v; });
  // Antes un país dicho en esa lengua que una ciudad que solo se le parece
  const c = (l: string): Context => ({ ...x, place: place && ((n, o) => { const cc = (b: boolean) => (o.sure || (!b && o.ends !== undefined) ? x.country?.(n, l, b) ?? null : null); return cc(false) ?? (o.bends ? place(n, { ...o, bends: false }) ?? cc(true) : null) ?? place(n, o); }) });
  /** Con otras letras, solo las lenguas que las usan. */
  const fits = (l: string) => (other ? !!SCRIPT[l]?.test(q) : !SCRIPT[l]);
  const one = (l: string, away: boolean): Said | null => { const r = readyFrame(l); if (!r) { const to = bookOf(l).get(fold(q)); return to ? { text: phrase(to, {}, ''), lang: l, mods: 0 } : null; } return r.solid ? (l === 'ko' && / /.test(q.trim()) ? spaced(q, l, r, false, c(l)) : run(q, l, r, x)) : spaced(q, l, r, away, c(l)); };
  /** Mejor cuanto más se le reconoce, y peor si el sitio que dice no consta. */
  const worth = (s: Said) => s.mods - (s.unsure ? 2.5 : 0); let best: Said | null = null, sure: Said | null = null;
  // «Sehenswürdigkeiten in Sevilla»: lo que se pregunta para visitar un sitio se reconoce antes que nada
  sees ??= Object.keys(FRAMES).flatMap((l) => FRAMES[l].see?.split('|').map((y): [string, string] => [l, fold(split(y))]).filter(([, y]) => y.length > 6) ?? []);
  const t = ` ${fold(split(q))} `; for (const [l, p] of sees) if (fits(l) && t.includes(` ${p} `)) { const s = one(l, !other && !near.includes(l)); if (s && /^qué ver/.test(s.text) && !s.unsure) return s; }
  for (const l of near) if (fits(l)) { const s = one(l, false); if (!s) continue; if (!s.unsure) { sure = s; break; } if (!best || worth(s) > worth(best)) best = s; }
  if (sure) return sure;
  const w = best ? null : anywhere(fold(q));
  if (w) return { text: phrase(w.to, {}, ''), lang: w.l, mods: 0 };
  // Las demás: con letras latinas, solo si se le reconoce también una forma de pedir de esa lengua o una población conocida
  const rest = Object.keys(FRAMES).filter((l) => !near.includes(l) && fits(l)); if (!/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(q)) rest.sort((a, b) => +(a === 'ja') - +(b === 'ja'));
  // «Hotel Central», «Central Park», «Gare Briançon»: la palabra ya se conoce de aquí, o no es de esa lengua. Que el estonio o el finés puedan declinar lo
  // demás («Centro» y una «l», «Briansk» sin su final) no dice nada: hace falta que esa lengua ponga algo suyo, una palabra, una preposición o un matiz
  const cut = fold(split(q)).split(' ').filter(Boolean), has = (l: string) => { const b = bookOf(l); return cut.some((_, k) => k > 0 && (b.has(cut.slice(0, k).join(' ')) || b.has(cut.slice(k).join(' ')))); };
  const ours = !other && cut.length > 1 && (near.some(has) || cut.some((_, k) => k > 0 && (!!typeOf(cut.slice(0, k).join(' ')) || !!typeOf(cut.slice(k).join(' '))))), told = !other && cut.length > 1 && (ours || has('xx'));
  for (const l of rest) { const s = one(l, !other); if (s && (other || (ours || (told && !has(l)) ? s.own || s.link : s.mods > 0)) && (!best || worth(s) > worth(best))) best = s; }
  if (best) return best;
  for (const l of near) { const r = l === 'en' ? null : readyFrame(l), s = r && !r.solid ? withMod(q, r, l, x) : null; if (s) return s; }
  return null;
}

declare const __NODE__: boolean | undefined;
// En las pruebas y en las herramientas nadie lo trae: se lee del disco
if (typeof __NODE__ === 'undefined' && typeof process !== 'undefined' && !process.env.ATAJO_SIN_VOCABULARIO) learnTongues(process.getBuiltinModule('fs').readFileSync(new URL('../../public/vocabulario.txt', import.meta.url), 'utf8'));
