/**
 * De los nombres en otros idiomas (nombres.py) a lo que lleva la aplicación:
 *   node --experimental-strip-types empaqueta_nombres.ts <nombres.tsv.gz> <web/public> [idiomas de la interfaz: en,fr,…]
 *
 *  - nombres.json: para buscar. De cada región y de las ciudades conocidas (300.000 habitantes, o en 90 Wikipedias), cómo se llaman en los demás
 *    idiomas, ya normalizados y sin repetir los que la aplicación ya conoce ni los que solo cambian de alfabeto («Лондон» ya se lee «london»).
 *  - sitios/<idioma>.json: para enseñar. Cómo se escribe cada ciudad y cada región en ese idioma, si es distinto de como se escribe aquí.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fold } from '../../web/src/search/text.ts';

const [src, out, langs = ''] = process.argv.slice(2);
const C = JSON.parse(fs.readFileSync(`${out}/ciudades.json`, 'utf8')), R = JSON.parse(fs.readFileSync(`${out}/regiones.json`, 'utf8'));
interface Row { i: number; own: string; n: Map<string, string> }
const rows: Record<'c' | 'r' | 'w', Map<number, Row>> = { c: new Map(), r: new Map(), w: new Map() };
for (const l of zlib.gunzipSync(fs.readFileSync(src)).toString('utf8').split('\n')) {
  const [k, i, lang, v] = l.split('\t');
  if ((k !== 'c' && k !== 'r' && k !== 'w') || !v) continue;
  let e = rows[k].get(+i);
  if (!e) rows[k].set(+i, (e = { i: +i, own: '', n: new Map() }));
  if (lang) e.n.set(lang, v); else e.own = v;
}
// Lo que la fuente no trae: Jerusalén o Macao no constan en ella con el país que tienen aquí
for (const l of fs.readFileSync(new URL('nombres_a_mano.tsv', import.meta.url), 'utf8').split('\n')) {
  const [name, cc, lang, v] = l.split('\t'); if (!v || l[0] === '#') continue;
  const i = (C.n as string[]).findIndex((n, k) => n.split('|')[0] === name && (C.c as string).split(' ')[k] === cc); if (i < 0) throw new Error(`nombres_a_mano.tsv: ${name} ${cc}`);
  const e = rows.c.get(i) ?? rows.c.set(i, { i, own: '', n: new Map() }).get(i)!; if (!e.n.has(lang)) e.n.set(lang, v);
}
/** «Region of Tuscany», «Provincia di Lucca»: se busca por el nombre suelto (search/names.ts quita lo mismo de lo escrito). */
const TYPE = /^(?:periferia|periferie|perifereia|municipalidad|municipalidad ciudad|gobernacion|voivodato|krai|krai de|condado|distrito|distretto|district|atolon|region|regione|regiao|région|provincia|provincie|provinz|province|província|state|estado|stato|état|staat|land|autonomous community|comunidad autonoma|comunitat autonoma|comunidade autónoma|department|departement|departamento|dipartimento|prefecture|county|canton|kanton|oblast|voivodeship|governorate|municipality|metropolitan city|citta metropolitana)(?: autonoma)?(?: (?:of|de|di|von|del|della|do|da|du|des|d|van|la))* (?=\S{3})/;
const cc = (R.c as string).split(' '), plain = (s: string) => fold(s).replace(TYPE, '').trim();
/** «Ciudad de México» y «Estado de México» se quedan las dos con los mismos nombres si se cruzan mal: el nombre es de la que ya se llama así aquí. */
for (const k of ['r', 'w'] as const) {
  const by = new Map<string, Row[]>();
  for (const e of rows[k].values()) { const key = `${cc[e.i]}:${fold(e.n.get('es') ?? e.n.get('en') ?? e.own)}`; by.set(key, [...(by.get(key) ?? []), e]); }
  for (const l of by.values()) if (l.length > 1) { const f = l.map((e) => new Set((R.n[e.i] as string).split('|').map(fold))), say = fold(l[0].n.get('es') ?? l[0].n.get('en') ?? l[0].own), own = l.filter((_, i) => f[i].has(say)); for (const e of l) if (own.length !== 1 || e !== own[0]) rows[k].delete(e.i); }
}
// El nombre en español de las regiones que no lo traían, sin el tipo delante: «Creta», y no «Crete» ni «periferia de Creta»
let better = 0;
for (const e of rows.w.values()) {
  const es = e.n.get('es'), have = (R.n[e.i] as string).split('|');
  // (si las divisiones ya traían uno en español, ese se queda)
  if (es && es.length < 60 && !rows.r.get(e.i)?.n.has('es')) { const short = es.replace(/^(?:periferia|municipalidad|gobernaci[oó]n|voivodato|regi[oó]n|departamento|provincia|distrito|estado|condado|prefectura|cant[oó]n|atol[oó]n|unidad perif[eé]rica) (?:ciudad )?(?:de |del )?(?:la |el |las |los )?/i, '').replace(/ (?:distrito|provincia|regi[oó]n)$/i, '').trim(), all = new Set(have.flatMap((n) => [fold(n), plain(n)])); if (short.length > 2 && !all.has(fold(short)) && !all.has(plain(es))) { R.n[e.i] = [short[0].toUpperCase() + short.slice(1), ...have].join('|'); better++; } }
  // Lo demás se suma a lo que traen las divisiones, sin pisarlo
  const o = rows.r.get(e.i);
  if (o) { for (const [l, v] of e.n) if (!o.n.has(l)) o.n.set(l, v); else if (fold(o.n.get(l)!) !== fold(v)) o.n.set(`${l}+`, v); } else rows.r.set(e.i, { i: e.i, own: '', n: new Map(e.n) });
}
console.error(`regiones con nombre en español nuevo: ${better}`);
fs.writeFileSync(`${out}/regiones.json`, JSON.stringify(R));
const bases = { c: C.n as string[], r: R.n as string[] }, known = (i: number) => C.p[i] >= 300 || C.l[i] >= 90;
/** De las regiones, que son muchas y casi nadie busca desde lejos, en los idiomas más hablados. */
const WIDE = new Set(' en es fr de it pt ca gl eu nl pl ro ru uk tr sv cs hu el da nb fi ar zh ja ko'.split(' '));
const pack = (k: 'c' | 'r') => {
  const ids: number[] = [], n: string[] = []; let last = 0, names = 0;
  for (const e of [...rows[k].values()].sort((a, b) => a.i - b.i)) {
    if (k === 'c' && !known(e.i)) continue;
    const have = new Set(bases[k][e.i].split('|').flatMap((n) => [fold(n), plain(n)])), add = new Set<string>();
    for (const [l, v] of [['', e.own], ...e.n]) if (k === 'c' || WIDE.has(l.replace('+', ''))) for (const f of [k === 'r' ? plain(v) : fold(v)]) if (f.length > 1 && f.length < 48 && !have.has(f)) add.add(f);
    if (!add.size) continue;
    ids.push(e.i - last); last = e.i; n.push([...add].join('|')); names += add.size;
  }
  console.error(`${k}: ${ids.length} con ${names} nombres`);
  return { i: ids.join(' '), n: n.join('\n') };
};
fs.writeFileSync(`${out}/nombres.json`, JSON.stringify({ v: 1, para: [C.n.length, R.n.length], c: pack('c'), r: pack('r') }));
/** «District of Columbia», «Metropolitan City of Turin»: es la división y no la ciudad, que se queda con el nombre de siempre. */
const DIVISION = /^(?:[\p{L}'-]+ )?(?:district|distrito|districte|distretto|distrikt|provin\S*|region\S*|state|estado|estat|état|staat|stato|county|condado|comtat|metropolitan|municipality|municipalit\S*|municipio|gemeinde|commune|governorate|prefecture|barrutia|eskualdea|udalerria)(?= )/iu;
/** En una lengua que se escribe con nuestras letras, un nombre que lleva otras es un descuido de la fuente. */
const LATIN = { has: (l: string) => new Intl.Locale(l).maximize().script === 'Latn' }, ODD = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;
for (const L of langs.split(',').filter(Boolean)) {
  const show = (k: 'c' | 'r') => { const o: Record<string, string> = {}; for (const e of rows[k].values()) { const v = (e.n.get(L) ?? (L === 'nb' ? e.n.get('no') : undefined))?.replace(/\s*\([^)]*\)$/, '').replace(/^(.*\p{Script=Latin}.*?)\s+[-–/]\s+[^\p{Script=Latin}]+$/u, '$1').replace(L === 'gl' ? /^(.+?)(?: - .+|, (?!.* e ).+)$/ : /$^/, '$1').replace(/^\p{Ll}/u, (x) => x.toUpperCase()); if (v && v !== bases[k][e.i].split('|')[0] && !(k === 'c' && DIVISION.test(v)) && !(LATIN.has(L) && ODD.test(v))) o[e.i] = v; } return o; };
  fs.mkdirSync(`${out}/sitios`, { recursive: true });
  const j = { c: show('c'), r: show('r') }; fs.writeFileSync(`${out}/sitios/${L}.json`, JSON.stringify(j));
  console.error(`${L}: ${Object.keys(j.c).length} ciudades y ${Object.keys(j.r).length} regiones`);
}
