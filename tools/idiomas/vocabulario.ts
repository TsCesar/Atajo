/**
 * Cómo se pide cada tipo de sitio en los demás idiomas: web/public/vocabulario.txt, que lee el buscador (search/tongues.ts).
 *   ATAJO_SIN_VOCABULARIO=1 node --experimental-strip-types tools/idiomas/vocabulario.ts <iD: carpeta del paquete @openstreetmap/id-tagging-schema> <categories.txt de Organic Maps>
 *
 * Fuentes: los nombres de los tipos de iD (ISC), en más de ochenta idiomas, y las palabras de búsqueda de Organic Maps (Apache 2.0), en 44. Cada tipo nuestro
 * se casa con las etiquetas de OpenStreetMap con las que se busca: aquí no se escribe a mano ninguna palabra.
 */
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES } from '../../web/src/search/catalog.ts';
import { fold } from '../../web/src/search/text.ts';
import { typeOf } from '../../web/src/search/words.ts';
import { saidAt } from '../../web/src/search/sense.ts';
import { SAID, SCRIPTS, WORDS } from './palabras.ts';

if (!process.env.ATAJO_SIN_VOCABULARIO) throw new Error('Con ATAJO_SIN_VOCABULARIO=1: si no, el que ya hay se mezcla con el nuevo');
const [idDir, omFile, out = new URL('../../web/public/vocabulario.txt', import.meta.url).pathname] = process.argv.slice(2);
/** «amenity=pharmacy» → el tipo nuestro. Solo filtros sin otras condiciones que lo cambien; si dos lo piden, el que pide menos cosas. */
const byTag = new Map<string, { id: string; n: number }>();
const EXTRA: Record<string, string> = {
  // Lo que en OpenStreetMap se dice con otra etiqueta que la del filtro, o con varias
  'amenity=doctors': 'clinic', 'amenity=pub': 'bar', 'amenity=biergarten': 'brewery', 'shop=pastry': 'pastry', 'shop=grocery': 'market', 'tourism=hostel': 'albergue', 'tourism=motel': 'hotel', 'tourism=guest_house': 'hotel',
  'tourism=chalet': 'rural', 'tourism=apartment': 'apartment', 'leisure=beach_resort': 'beach', 'amenity=ferry_terminal': 'ferry', 'highway=rest_area': 'services', 'highway=services': 'services', 'aeroway=terminal': 'airport',
  'railway=subway_entrance': 'metro', 'amenity=clinic': 'clinic', 'amenity=marketplace': 'marketplace', 'tourism=attraction': '', 'historic=monument': '', 'shop=yes': 'shop',
};
for (const c of CATEGORIES) {
  if (c.id === 'sights' || c.id.startsWith('truck-')) continue;
  const tags: string[] = [];
  for (const f of c.filter) {
    const m = /^\[\"?([a-z_:]+)\"?=([a-z_]+)\](?:\[(?:name|access!~[^\]]*|iata)\])*$/.exec(f), l = /^\[\"?([a-z_:]+)\"?~"\^\(([a-z_|]+)\)\$"\](?:\[(?:name|access!~[^\]]*)\])*$/.exec(f);
    if (m) tags.push(`${m[1]}=${m[2]}`); else if (l) for (const v of l[2].split('|')) tags.push(`${l[1]}=${v}`);
  }
  for (const t of tags) { const had = byTag.get(t); if (!had || tags.length < had.n) byTag.set(t, { id: c.id, n: tags.length }); }
}
const ids = new Set(CATEGORIES.map((c) => c.id));
for (const [t, id] of Object.entries(EXTRA)) if (!id) byTag.delete(t); else if (ids.has(id) && !byTag.has(t)) byTag.set(t, { id, n: 1 });
/** Las cocinas, por su nombre en las dos fuentes. */
const CUISINE: Record<string, string> = { pizza: 'pizza', italian: 'italian', chinese: 'chinese', sushi: 'sushi', japanese: 'japanese', mexican: 'mexican', indian: 'indian', kebab: 'kebab', burger: 'burger', vegan: 'veggie', vegetarian: 'veggie', seafood: 'seafood', steak_house: 'grill', barbecue: 'grill', chicken: 'chicken', sandwich: 'sandwich', thai: 'thai', vietnamese: 'vietnamese', asian: 'asian', greek: 'greek', american: 'american', french: 'french', turkish: 'kebab', spanish: 'spanish', korean: 'korean', noodle: 'asian', ramen: 'ramen' };
const target = (key: string, value: string, third?: string): string | undefined => (third && CUISINE[third] && /^(restaurant|fast_food)$/.test(value) ? `c:${CUISINE[third]}` : third ? undefined : byTag.get(`${key}=${value}`)?.id);

/** idioma → [posición en su lista, destino, palabra]: antes el nombre de cada cosa que sus sinónimos. */
const said = new Map<string, { k: number; to: string; w: string }[]>();
const add = (lang: string, to: string, w: string, k: number) => { const f = fold(w); if (/[\ufb50-\ufdff\ufe70-\ufefc]/.test(w)) return; if (f.length < 2 || f.length > 40 || /\d/.test(f)) return; (said.get(lang) ?? said.set(lang, []).get(lang)!).push({ k, to, w: f }); };
const CODE = (l: string) => ({ 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant', 'zh-HK': 'zh-Hant', no: 'nb', nn: 'nb', iw: 'he', tl: 'fil' } as Record<string, string>)[l] ?? l.split('-')[0];

// --- iD: el nombre de cada tipo
for (const f of fs.readdirSync(path.join(idDir, 'dist/translations'))) {
  const m = /^([a-zA-Z-]+)\.json$/.exec(f); if (!m || m[1].includes('.min')) continue;
  const j = JSON.parse(fs.readFileSync(path.join(idDir, 'dist/translations', f), 'utf8')), presets = Object.values(j)[0] as any, l = CODE(m[1]);
  for (const [id, p] of Object.entries((presets?.presets?.presets ?? {}) as Record<string, { name?: string }>)) {
    if (!p.name) continue;
    const [k, v, t] = id.split('/'), to = target(k, v, t);
    // «Aire de jeux / parc», «Magasin de vélos (réparation)»
    if (to) for (const [i, w] of p.name.replace(/\([^)]*\)/g, ' ').split(/[/,;]| - /).entries()) add(l, to, w, i ? 3 : 1);
  }
}
// --- Organic Maps: con qué se busca
const GROUP: Record<string, string> = { eat: 'food', food: 'market', fuel: 'fuel', parking: 'parking', hotel: 'hotel', atm: 'atm', bank: 'bank', rv: 'motorhome', pharmacy: 'pharmacy', hospital: 'hospital', toilet: 'wc', post: 'post', police: 'police', nightlife: 'nightclub', secondhand: 'secondhand', recycling: 'recycling', water: 'water' };
let to: string[] = [];
for (const line of fs.readFileSync(omFile, 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) { to = line.trim() ? to : []; continue; }
  const m = /^([a-z]{2,3}(?:-[A-Za-z]+)?):(.*)$/.exec(line);
  if (!m) {
    // Una clave: tipos y grupos. Los tipos con más de una etiqueta («amenity-parking-fee») no se usan: son matices
    to = [...new Set(line.split('|').flatMap((x) => { const g = /^@category_(\w+)$/.exec(x); if (g && line === x) return GROUP[g[1]] ? [GROUP[g[1]]] : []; const [k, ...v] = x.split('-'); return x.startsWith('@') ? [] : [target(k, v[0] ?? '', v[1])].filter((y): y is string => !!y); }))].slice(0, 1);
    continue;
  }
  if (to.length) for (const [i, w] of m[2].split('|').entries()) { const x = w.replace(/^\d/, '').trim(); if (x && !/\p{Extended_Pictographic}/u.test(x) && !/^U\+/.test(x)) add(CODE(m[1]), to[0], x, i ? 2 : 0); }
}
// --- Las recogidas a mano para la 2.0: con la palabra que se ve en el letrero en cada país, sin decir en qué lengua
for (const r of [WORDS, SCRIPTS, SAID]) for (const [es, l] of Object.entries(r)) { const e = typeOf(es); if (!e) throw new Error(es); for (const [i, w] of l.split('|').entries()) add('xx', e.cuisine ? `c:${e.cuisine}` : e.cat.id, w, i); }
/** Las palabras que en español ya son otra cosa: «plaza» es una playa en media Europa. Salen de todo lo que hay escrito en el proyecto. */
const LITTLE = new Set('de del la el los las en y a o por con un una sin al su'.split(' '));
const lexicon = new Set<string>(), times = new Map<string, number>(), root = new URL('../../', import.meta.url).pathname;
for (const f of fs.readdirSync(path.join(root, 'docs')).filter((x) => x.endsWith('.md'))) for (const w of fs.readFileSync(path.join(root, 'docs', f), 'utf8').matchAll(/(?<![\p{L}\d_.$'"«/-])\p{Ll}{4,}(?![\p{L}\d_('"»/=-])/gu)) times.set(fold(w[0]), (times.get(fold(w[0])) ?? 0) + 1);
// (una vez o dos puede ser un ejemplo de otra lengua)
for (const [w, n] of times) if (n > 2) lexicon.add(w);
for (const v of Object.values(JSON.parse(fs.readFileSync(path.join(root, 'web/i18n/es.json'), 'utf8')) as Record<string, string>)) for (const w of v.matchAll(/\p{L}{4,}/gu)) lexicon.add(fold(w[0]));
/** Palabras que en su idioma valen para muchas cosas: solas no piden un tipo de sitio. */
const VAGUE = new Set(['shop', 'store', 'building', 'service', 'center', 'centre', 'place', 'park and ride', 'office', 'club', 'house', 'road', 'way', 'area', 'site', 'line', 'point', 'food', 'car', 'bus', 'sport', 'sports', 'health', 'medicine', 'water', 'art', 'music']);
/** Si una palabra vale para dos tipos, el más corriente: en hebreo farmacia y droguería se dicen igual. */
const order = CATEGORIES.map((c) => c.id), rank = (to: string) => { const i = order.indexOf(to); return i < 0 ? 40 : i; };
/** Las puestas a mano ya se sabe lo que son: «hôtel de ville» no es un hotel. */
const own = new Set((said.get('xx') ?? []).map((x) => x.w));
const lines: string[] = []; let total = 0; const spanish = new Set<string>();
// --- En español manda el vocabulario de la aplicación: de aquí, solo lo que no tiene («plomero», «autopartes», «liceo»). Palabras sueltas que no sean de uso
// corriente ni el nombre de un pueblo; de varias, las que no sean un nombre propio
{
  const towns = new Set((JSON.parse(fs.readFileSync(path.join(root, 'web/public/ciudades.json'), 'utf8')).n as string[]).flatMap((n) => n.split('|')).map(fold)), had = new Set<string>(), out = new Map<string, string[]>();
  const VAGO = /^(aparcar|entrar|vino|comida|equipamiento|productos|alimentos|suministros|territorio|operadora|estudio|fuerte|castro|noche|telefonica|decoraciones interiores|lugar de eventos|suministros comerciales|centro de juegos para adultos|estacion de ejercicios|aparatos de ejercicio|aparatos de gimnasia|playa de arena|playa de grava|trabajador del metal|edificio .*|muro de la ciudad|clasificacion de .*|eliminacion de .*|recogida .*|materiales .*|reutilizacion|provision|provisiones|viveres|tienda de gasolina|maternal|cortinas|alfombras|escritorio|sanitario)$/;
  for (const { to, w } of said.get('es')!.sort((a, b) => Math.max(1, a.k) - Math.max(1, b.k) || rank(a.to) - rank(b.to))) {
    if (had.has(w) || typeOf(w) || saidAt(w) || VAGO.test(w) || towns.has(w) || (!w.includes(' ') && (w.length < 6 || lexicon.has(w)))) continue;
    had.add(w); (out.get(to) ?? out.set(to, []).get(to)!).push(w); total++;
  }
  lines.push('=es'); for (const [to, ws] of [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1))) lines.push(`${to}|${ws.join('|')}|`);
}
for (const l of [...said.keys()].sort()) {
  if (l === 'es') continue;
  const by = new Map<string, string>(), out = new Map<string, string[]>();
  for (const { to, w } of said.get(l)!.sort((a, b) => Math.max(1, a.k) - Math.max(1, b.k) || rank(a.to) - rank(b.to))) if (!by.has(w) && !(l === 'en' && VAGUE.has(w))) { by.set(w, to); if (w.split(' ').every((x) => lexicon.has(x) || LITTLE.has(x)) && !(w.includes(' ') && own.has(w))) spanish.add(w); (out.get(to) ?? out.set(to, []).get(to)!).push(w); }
  // Con cuatro palabras no se busca en un idioma: hace falta un mínimo
  if (out.size < 25 && l !== 'xx') continue;
  lines.push(`=${l}`); for (const [to, ws] of [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1))) { lines.push(`${to}|${ws.join('|')}|`); total += ws.length; }
}
lines.push('=-', `|${[...spanish].sort().join('|')}|`);
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log(`${lines.filter((x) => x[0] === '=').length} idiomas, ${total} palabras, ${(fs.statSync(out).size / 1024).toFixed(0)} KB; ${byTag.size} etiquetas; ${spanish.size} son otra cosa en español`);
