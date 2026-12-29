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
const rows: Record<'c' | 'r', Map<number, Row>> = { c: new Map(), r: new Map() };
for (const l of zlib.gunzipSync(fs.readFileSync(src)).toString('utf8').split('\n')) {
  const [k, i, lang, v] = l.split('\t');
  if ((k !== 'c' && k !== 'r') || !v) continue;
  let e = rows[k].get(+i);
  if (!e) rows[k].set(+i, (e = { i: +i, own: '', n: new Map() }));
  if (lang) e.n.set(lang, v); else e.own = v;
}
/** «Region of Tuscany», «Provincia di Lucca»: se busca por el nombre suelto. */
const TYPE = /^(?:region|regione|regiao|région|provincia|provincie|provinz|province|província|state|estado|stato|état|staat|land|autonomous community|comunidad autonoma|comunitat autonoma|comunidade autónoma|department|departement|departamento|dipartimento|prefecture|county|canton|kanton|oblast|voivodeship|governorate|municipality|metropolitan city|citta metropolitana)(?: autonoma)?(?: (?:of|de|di|von|del|della|do|da|du|des|d|van|la))* (?=\S{3})/;
const bases = { c: C.n as string[], r: R.n as string[] }, known = (i: number) => C.p[i] >= 300 || C.l[i] >= 90;
const pack = (k: 'c' | 'r') => {
  const ids: number[] = [], n: string[] = []; let last = 0, names = 0;
  for (const e of [...rows[k].values()].sort((a, b) => a.i - b.i)) {
    if (k === 'c' && !known(e.i)) continue;
    const have = new Set(bases[k][e.i].split('|').map(fold)), add = new Set<string>();
    for (const v of [e.own, ...e.n.values()]) for (const f of k === 'r' ? [fold(v), fold(v).replace(TYPE, '')] : [fold(v)]) if (f.length > 1 && f.length < 48 && !have.has(f)) add.add(f);
    if (!add.size) continue;
    ids.push(e.i - last); last = e.i; n.push([...add].join('|')); names += add.size;
  }
  console.error(`${k}: ${ids.length} con ${names} nombres`);
  return { i: ids.join(' '), n: n.join('\n') };
};
fs.writeFileSync(`${out}/nombres.json`, JSON.stringify({ v: 1, para: [C.n.length, R.n.length], c: pack('c'), r: pack('r') }));
for (const L of langs.split(',').filter(Boolean)) {
  const show = (k: 'c' | 'r') => { const o: Record<string, string> = {}; for (const e of rows[k].values()) { const v = (e.n.get(L) ?? (L === 'nb' ? e.n.get('no') : undefined))?.replace(/\s*\([^)]*\)$/, ''); if (v && v !== bases[k][e.i].split('|')[0]) o[e.i] = v; } return o; };
  fs.mkdirSync(`${out}/sitios`, { recursive: true });
  const j = { c: show('c'), r: show('r') }; fs.writeFileSync(`${out}/sitios/${L}.json`, JSON.stringify(j));
  console.error(`${L}: ${Object.keys(j.c).length} ciudades y ${Object.keys(j.r).length} regiones`);
}
