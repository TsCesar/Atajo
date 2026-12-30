/**
 * Nombres de países, idiomas, meses y días, y formas de fechas y listas, de un idioma que el navegador del teléfono puede no conocer. El de Android es
 * Chromium, que solo lleva los datos de unos sesenta: en gallego o en euskera un jueves de enero salía «M01 Thu». Node los tiene todos: build.mjs los
 * deja hechos dentro del fichero de cada idioma, y src/i18n/index.ts solo los usa si hacen falta.
 */

/** Los que trae Chromium en Android: a estos no hay que ponerles nada. */
export const SABE = /^(am|ar|bg|bn|ca|cs|da|de|el|en|es|et|fa|fi|fil|fr|gu|he|hi|hr|hu|id|it|ja|kn|ko|lt|lv|ml|mr|ms|nb|nl|pl|pt|ro|ru|sk|sl|sr|sv|sw|ta|te|th|tr|uk|ur|vi|zh)\b/;

/** Las formas de fecha que usa la aplicación: una prueba comprueba que están todas (test/unit/idiomas.test.ts). */
export const FORMAS = [
  {}, { hour: '2-digit', minute: '2-digit' }, { hour: 'numeric', minute: '2-digit' }, { weekday: 'long' }, { weekday: 'short' }, { weekday: 'narrow' }, { month: 'long' }, { month: 'short' },
  { month: 'long', year: 'numeric' }, { day: 'numeric', month: 'short' }, { day: 'numeric', month: 'long' }, { weekday: 'short', day: 'numeric', month: 'short' }, { weekday: 'long', hour: '2-digit', minute: '2-digit' },
  { weekday: 'long', day: 'numeric', month: 'long' }, { day: 'numeric', month: 'long', year: 'numeric' }, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' },
];
/** Las unidades, y cómo se piden. */
export const UNIDADES = [...'foot gigabyte hour kilobyte kilobyte-per-second kilometer kilometer-per-hour megabyte megabyte-per-second meter mile mile-per-hour minute second yard'.split(' ').map((u) => [u, 'short']), ['celsius', 'narrow'], ['fahrenheit', 'narrow'], ['liter', 'long'], ['kilometer-per-hour', 'long'], ['mile-per-hour', 'long']];
const LENGUAS = 'es en fr de it pt ca gl eu ast an oc ar he fa ur hi bn pa gu mr ta te kn ml si ne th lo my km vi id ms jv su tl fil zh zh-Hans zh-Hant ja ko mn kk ky uz tk az tr ka hy ru uk be bg mk sr hr bs sl sk cs pl hu ro sq el lt lv et fi sv nb nn no da is fo nl fy lb af ga gd cy br mt sw am so ha yo ig zu xh rw mg eo la ku ckb ps tg tt ba cv sah ht qu gn ay mi sm to haw'.split(' ');

export function propio(l) {
  const land = {}, tongue = {}, dl = new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }), dt = new Intl.DisplayNames([l], { type: 'language', fallback: 'none' });
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const a of A) for (const b of A) { const c = a + b; if (/^(EU|EZ|UN|QO|X[A-Z]|ZZ)$/.test(c) && c !== 'XK') continue; const n = dl.of(c); if (n && new Intl.Locale(`und-${c}`).region === c) land[c] = n; }
  for (const c of LENGUAS) { const n = dt.of(c); if (n) tongue[c] = n; }
  const list = (type) => { const f = new Intl.ListFormat(l, { type }), lit = (x) => f.formatToParts(x).filter((p) => p.type === 'literal').map((p) => p.value), t = lit(['a', 'b', 'c', 'd']); return [lit(['a', 'b'])[0], t[0], t[2]]; };
  // El idioma conocido que escribe igual los números, los tantos por ciento y el dinero
  const seen = (x) => [new Intl.NumberFormat(x).format(1234567.891), new Intl.NumberFormat(x, { style: 'currency', currency: 'EUR' }).format(1234.5)].join('|').replace(/\s/g, ' ');
  const num = ['es-ES', 'pt-PT', 'it-IT', 'de-DE', 'fr-FR', 'en-GB', 'pl-PL', 'de-CH', 'sv-SE'].find((x) => seen(x) === seen(l)) ?? ['es-ES', 'fr-FR', 'en-GB'].find((x) => new Intl.NumberFormat(x).format(1234567.891) === new Intl.NumberFormat(l).format(1234567.891)) ?? 'es-ES';
  const words = [], d = {};
  const table = (w) => { const k = JSON.stringify(w); let i = words.findIndex((x) => JSON.stringify(x) === k); if (i < 0) i = words.push(w) - 1; return i; };
  for (const o of FORMAS) {
    const f = new Intl.DateTimeFormat(l, { ...o, timeZone: 'UTC' }), part = (y, m, day, type) => f.formatToParts(Date.UTC(y, m, day, 9, 5)).find((p) => p.type === type)?.value;
    d[JSON.stringify(o)] = f.formatToParts(Date.UTC(2026, 0, 5, 9, 5)).map(({ type, value }) => {
      if (type === 'literal') return value;
      if (type === 'month') { const w = Array.from({ length: 12 }, (_, i) => part(2026, i, 5, 'month')); return ['M', w.every((x) => /^\d+$/.test(x)) ? (w[0].length > 1 ? -2 : -1) : table(w)]; }
      if (type === 'weekday') return ['w', table(Array.from({ length: 7 }, (_, i) => part(2026, 0, 4 + i, 'weekday')))]; // empieza en domingo, como getDay()
      return [type[0] === 'y' ? 'y' : type[0], value.length > 1 && type !== 'year' ? 2 : type === 'year' && value.length < 4 ? 2 : 1];
    });
  }
  // «# min», y lo que cambie con el número
  const rule = new Intl.PluralRules(l), shape = (f, n) => { const p = f.formatToParts(n), a = p.findIndex((x) => /^(integer|minusSign)$/.test(x.type)), z = p.findLastIndex((x) => /^(integer|fraction)$/.test(x.type)); return [...p.slice(0, a).map((x) => x.value), '#', ...p.slice(z + 1).map((x) => x.value)].join(''); }, units = {};
  for (const [u, unitDisplay] of UNIDADES) { const f = new Intl.NumberFormat(l, { style: 'unit', unit: u, unitDisplay }), o = {}; for (const n of [0, 1, 2, 3, 5, 6, 11, 20, 100, 1e6, 1.5]) o[rule.select(n)] ??= shape(f, n); const v = [...new Set(Object.values(o))]; units[`${u} ${unitDisplay}`] = v.length > 1 ? o : v[0]; }
  return { units, pct: shape(new Intl.NumberFormat(l, { style: 'percent' }), 0.5), num, land, tongue, and: list('conjunction'), or: list('disjunction'), words, d };
}
/** El nombre de cada idioma escrito en él: para elegirlo en Ajustes. */
export const suyo = (l) => { const n = new Intl.DisplayNames([l], { type: 'language', languageDisplay: 'standard' }).of(l) ?? l, c = String.fromCodePoint(n.codePointAt(0)); return c.toLocaleUpperCase(l) + n.slice(c.length); };
