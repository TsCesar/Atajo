/**
 * Los textos de Atajo, en el idioma elegido.
 *
 * El código no lleva frases: pide un mensaje por su clave (`msg('plan.salir_ahora')`) y las frases están en web/i18n/<idioma>.json. build.mjs prepara un
 * fichero por idioma, ya completado con su respaldo, y arranque.js carga el que toca antes que la aplicación; por eso aquí no hay que esperar a nada y
 * una constante de módulo puede llevar un texto. Cambiar de idioma es volver a cargar la página. Los otros hilos (buscador, cuentas sin conexión) reciben
 * el mismo fichero por delante de su código.
 *
 * Los mensajes siguen la sintaxis de ICU, la que entienden las herramientas de traducción: {nombre}, {n, plural, one {# sitio} other {# sitios}},
 * {n, selectordinal, …} y {x, select, true {…} other {…}}. Las formas del plural de cada idioma las pone el propio teléfono (Intl.PluralRules).
 */
import type es from '../../i18n/es.json';

export type Key = keyof typeof es;
export type Vars = Record<string, string | number | boolean | null | undefined>;
export interface Pack { lang: string; dir?: 'rtl' | 'ltr'; m: Record<string, string>; x?: Known }
/** Lo que un navegador puede no saber de un idioma, ya hecho al compilar (tools/idioma-propio.mjs). */
interface Known { num: string; pct: string; units: Record<string, string | Record<string, string>>; land: Record<string, string>; tongue: Record<string, string>; and: [string, string, string]; or: [string, string, string]; words: string[][]; d: Record<string, (string | [string, number])[]> }

declare const __NODE__: boolean | undefined;
/** En las pruebas y en las herramientas no hay arranque: se leen los textos de origen. */
function plain(): Pack {
  if (typeof __NODE__ === 'undefined' && typeof process !== 'undefined') {
    const fs = process.getBuiltinModule('fs'), lang = process.env.ATAJO_IDIOMA || 'es', read = (l: string) => JSON.parse(fs.readFileSync(new URL(`../../i18n/${l}.json`, import.meta.url), 'utf8')) as Record<string, string>;
    return { lang, m: lang === 'es' ? read('es') : { ...read('es'), ...read('en'), ...read(lang) } };
  }
  return { lang: 'es', m: {} };
}
const pack: Pack = (globalThis as { __textos?: Pack }).__textos ?? plain();

/** Los textos, para ponerlos por delante del código de otro hilo: allí no hay arranque.js que los cargue. */
export const carry = (): string => `self.__textos=${JSON.stringify(pack)};self.__idiomas=${JSON.stringify((globalThis as { __idiomas?: string[] }).__idiomas ?? null)}??undefined;\n`;

/** Idioma de la interfaz (es, en, pt, zh-Hans…). */
export const lang = pack.lang;
export const rtl = pack.dir === 'rtl';
/** El gallego, el euskera y muchos otros no están entre los datos de Chromium: ahí las fechas, las listas y los nombres de los países salen de aquí. */
const known: Known | null = (() => { try { return pack.x && !Intl.DateTimeFormat.supportedLocalesOf([lang]).length ? pack.x : null; } catch { return pack.x ?? null; } })();
/**
 * Con qué costumbres se escriben fechas, horas y números: las de la región del teléfono si habla el mismo idioma (en-US pone AM y PM, en-GB no),
 * y si no, las del propio idioma.
 */
export const locale: string = (() => {
  const own = (globalThis as { __idiomas?: string[] }).__idiomas, nav = own ?? (typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]), same = nav.find((l) => l && l.split('-')[0] === lang.split('-')[0]);
  for (const l of [same && same.split('-').length > lang.split('-').length ? same : lang, lang, 'es-ES']) try { if (l && Intl.getCanonicalLocales(l).length) return l === 'es' ? 'es-ES' : l; } catch { /* la siguiente */ }
  return 'es-ES';
})();

/** Con qué se escriben las cifras: lo mismo, o las de un idioma conocido que las ponga igual. */
export const figures: string = known ? known.num : locale;

// ---- Mensajes ----
type Part = string | { v: string } | { v: string; t: 'plural' | 'selectordinal' | 'select'; o: Record<string, Part[]> };
const cooked = new Map<string, Part[]>();
/** Trocea un mensaje. `#` es el número del plural en el que está. */
export function parse(s: string): Part[] {
  let i = 0;
  const text = (inside: string): Part[] => {
    const out: Part[] = []; let buf = '';
    const flush = () => { if (buf) out.push(buf); buf = ''; };
    while (i < s.length) {
      const c = s[i];
      if (c === '}') break;
      if (c === '#' && inside) { flush(); out.push({ v: `#${inside}` }); i++; continue; }
      if (c !== '{') { buf += c; i++; continue; }
      flush(); i++;
      const m = /^\s*([\w.]+)\s*(?:,\s*(plural|selectordinal|select)\s*,)?\s*/.exec(s.slice(i)); if (!m) throw new Error(`Mensaje mal escrito: ${s}`);
      i += m[0].length;
      if (!m[2]) { if (s[i] !== '}') throw new Error(`Mensaje mal escrito: ${s}`); i++; out.push({ v: m[1] }); continue; }
      const o: Record<string, Part[]> = {};
      while (i < s.length && s[i] !== '}') {
        const k = /^\s*(=\d+|\w+)\s*\{/.exec(s.slice(i)); if (!k) throw new Error(`Mensaje mal escrito: ${s}`);
        i += k[0].length; o[k[1]] = text(m[2] === 'select' ? inside : m[1]); i++; // la llave que cierra
        while (/\s/.test(s[i] ?? '')) i++;
      }
      i++; out.push({ v: m[1], t: m[2] as 'plural', o });
    }
    flush(); return out;
  };
  return text('');
}
let plurals: Intl.PluralRules | null = null, ordinals: Intl.PluralRules | null = null, digits: Intl.NumberFormat | null = null;
const pluralOf = (n: number, ord: boolean): string => {
  try { return (ord ? (ordinals ??= new Intl.PluralRules(lang, { type: 'ordinal' })) : (plurals ??= new Intl.PluralRules(lang))).select(n); } catch { return n === 1 ? 'one' : 'other'; }
};
/** «12.620», «12,620» o «१२,६२०», según el idioma. */
export const num = (n: number): string => (digits ??= new Intl.NumberFormat(figures)).format(n);
function run(p: Part[], v: Vars): string {
  let out = '';
  for (const x of p) {
    if (typeof x === 'string') { out += x; continue; }
    if (!('t' in x)) {
      const k = x.v[0] === '#' ? x.v.slice(1) : x.v, y = v[k], z = x.v[0] === '#' && typeof y === 'number' ? num(y) : y ?? '';
      // «Calle de Alcalá, 3» en medio de una frase en árabe: cada trozo con su sentido, sin arrastrar lo de alrededor
      out += rtl && typeof z === 'string' && z ? `\u2068${z}\u2069` : z; continue;
    }
    const y = v[x.v], n = Number(y), key = x.t === 'select' ? String(y === undefined || y === null || y === '' ? false : typeof y === 'number' && 'true' in x.o ? y !== 0 : typeof y === 'string' && 'true' in x.o && !(y in x.o) ? true : y) : x.o[`=${n}`] ? `=${n}` : pluralOf(n, x.t === 'selectordinal');
    out += run(x.o[key] ?? x.o.other ?? [], v);
  }
  return out;
}
const NONE: Vars = {};
/** El mensaje, con sus huecos rellenos. Los números van tal cual; con separadores de millares, dentro de un plural o con num(). */
export function msg(k: Key, v: Vars = NONE): string {
  const s = pack.m[k];
  if (s === undefined) return k;
  if (!s.includes('{')) return s;
  let p = cooked.get(s); if (!p) cooked.set(s, (p = parse(s)));
  return run(p, v);
}
/** El mensaje si existe: para claves que se forman con un dato (`tipo.${id}`). */
export const maybe = (k: string): string | undefined => pack.m[k];
/** Mensajes que son una lista corta separada por barras: «primera|segunda|tercera». */
export const several = (k: Key): string[] => (pack.m[k] ?? '').split('|');
/** Un mensaje con partes marcadas (`Sin <b>{nombre}</b>`): cada una, con lo que diga `tags`. */
export function rich<T>(k: Key, tags: Record<string, (text: string) => T>, v: Vars = NONE): (string | T)[] {
  const s = msg(k, v), out: (string | T)[] = []; let i = 0;
  for (const m of s.matchAll(/<(\w+)>(.*?)<\/\1>/gs)) { if (m.index > i) out.push(s.slice(i, m.index)); out.push(tags[m[1]] ? tags[m[1]](m[2]) : m[2]); i = m.index + m[0].length; }
  if (i < s.length) out.push(s.slice(i));
  return out;
}

/** Para pedir nombres a los servicios que los tienen en varios idiomas (Nominatim): el de la interfaz y, si falta, el que más se entiende. */
export const READS_IN: string = lang === 'es' ? 'es' : [...new Set([lang, lang.split('-')[0], ...(/^(ca|gl|eu|ast|an)$/.test(lang) ? ['es'] : []), 'en'])].join(',');
let lands: Intl.DisplayNames | null = null;
/** Todos los países, si el navegador no sabe decirlos en este idioma. */
export const landsHere = (): Record<string, string> | null => known?.land ?? null;
/** Nombre de un país o región administrativa por su código, en el idioma de la interfaz. */
export const landOf = (cc: string): string => { if (known) return known.land[cc] ?? cc; try { return (lands ??= new Intl.DisplayNames([lang], { type: 'region', fallback: 'code' })).of(cc) ?? cc; } catch { return cc; } };

/** El nombre de un idioma para meterlo en una frase: «francés», «French», „Französisch“. */
export const langName = (l: string): string => { if (known) return known.tongue[l] ?? known.tongue[l.split('-')[0]] ?? l; try { return new Intl.DisplayNames([lang], { type: 'language', fallback: 'code' }).of(l) ?? l; } catch { return l; } };

// ---- Listas ----
let ands: Intl.ListFormat | null = null, ors: Intl.ListFormat | null = null;
const strung = (l: string[], [two, mid, last]: [string, string, string]): string => (l.length < 3 ? l.join(two) : l.slice(0, -1).join(mid) + last + l[l.length - 1]);
/** «pan, leche y huevos» */
export const listAnd = (l: string[]): string => { if (known) return strung(l, known.and); try { return (ands ??= new Intl.ListFormat(lang === 'en' ? 'en-GB' : lang, { type: 'conjunction' })).format(l); } catch { return l.join(', '); } };
/** «lunes, martes o jueves» */
export const listOr = (l: string[]): string => { if (known) return strung(l, known.or); try { return (ors ??= new Intl.ListFormat(lang, { type: 'disjunction' })).format(l); } catch { return l.join(', '); } };
/** La primera en mayúscula; en las escrituras sin mayúsculas se queda igual. */
export const cap = (s: string, l = lang): string => { const c = s.codePointAt(0); if (c === undefined) return s; const f = String.fromCodePoint(c); return f.toLocaleUpperCase(l) + s.slice(f.length); };
/** La primera en minúscula, para meter un rótulo dentro de una frase. El alemán no: ahí los nombres van siempre en mayúscula. */
export const low = (s: string): string => (lang.startsWith('de') || /^\p{Lu}{2}/u.test(s) ? s : s.charAt(0).toLocaleLowerCase(lang) + s.slice(1));
/** Ordena como se ordena en este idioma. */
let order: Intl.Collator | null = null;
export const compare = (a: string, b: string): number => (order ??= new Intl.Collator(known ? known.num : lang)).compare(a, b);

// ---- Fechas y horas ----
const dates = new Map<string, Intl.DateTimeFormat>();
/** Fecha u hora con las opciones de Intl, sin crear el formateador cada vez: es lo más lento de todo esto. */
export function when(t: number | Date, o: Intl.DateTimeFormatOptions = {}): string {
  const k = JSON.stringify(o), own = known?.d[k];
  if (own) {
    const d = new Date(t), two = (n: number, w: number) => (w > 1 ? String(n).padStart(2, '0') : String(n));
    return own.map((p) => (typeof p === 'string' ? p : p[0] === 'M' ? (p[1] < 0 ? two(d.getMonth() + 1, -p[1]) : known!.words[p[1]][d.getMonth()]) : p[0] === 'w' ? known!.words[p[1]][d.getDay()] : p[0] === 'y' ? String(d.getFullYear()).slice(p[1] > 1 ? -2 : 0) : two(p[0] === 'd' ? d.getDate() : p[0] === 'h' ? d.getHours() : d.getMinutes(), p[1]))).join('');
  }
  let f = dates.get(k); if (!f) dates.set(k, (f = new Intl.DateTimeFormat(locale, o)));
  return f.format(t);
}
/** «18:05» o «6:05 PM» */
export const clock = (t: number | Date): string => when(t, { hour: '2-digit', minute: '2-digit' });
/** Lo mismo con los minutos desde medianoche: 510 → «8:30» */
export const clockOf = (min: number): string => (min === 1440 && !/[ap]\.?\s?m/i.test(when(0, SHORT)) ? '24:00' : when(new Date(2024, 0, 1, 0, min), SHORT));
const SHORT: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
/** Nombres de los días, empezando por el lunes. */
export const weekdays = (width: 'long' | 'short' | 'narrow' = 'long'): string[] => Array.from({ length: 7 }, (_, i) => when(new Date(2024, 0, 1 + i, 12), { weekday: width }));
export const months = (width: 'long' | 'short' = 'long'): string[] => Array.from({ length: 12 }, (_, i) => when(new Date(2024, i, 15, 12), { month: width }));
/** 7,5 · 7.5 */
export const dec = (n: number, max = 1, min = 0): string => n.toLocaleString(figures, { maximumFractionDigits: max, minimumFractionDigits: min });
/** «5 min», «% 50»: la forma de una unidad en un idioma que el navegador no conoce; nada si la conoce. */
export function shaped(n: number, what: string, max: number): string | null {
  if (!known) return null;
  const x = what === 'pct' ? known.pct : known.units[what], s = typeof x === 'object' ? x[pluralOf(n, false)] ?? x.other : x;
  return s ? s.replace('#', dec(n, max)) : null;
}
/** «12,50 €», «€12.50», «£3» */
export function money(n: number, currency = 'EUR', o: { min?: number; max?: number } = {}): string {
  const max = o.max ?? 2, round = Math.round(n * 10 ** max) / 10 ** max, cents = round % 1 !== 0;
  try { return new Intl.NumberFormat(figures, { style: 'currency', currency, minimumFractionDigits: o.min ?? (cents ? Math.min(2, max) : 0), maximumFractionDigits: max }).format(round).replace(/[\u00a0\u202f]/g, ' '); } catch { return `${dec(round, max)} ${currency}`; }
}
