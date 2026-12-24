/**
 * Completa el nomenclátor de la app (web/public/ciudades.json, de ciudades.py) con las poblaciones de los paquetes publicados.
 *
 * La consulta a Wikidata pide «asentamientos humanos», y allí ni los municipios franceses, italianos, portugueses o brasileños ni
 * ninguno neerlandés lo son: faltaban Bolonia, Nantes, Coímbra, Managua o Ámsterdam. OpenStreetMap sí las tiene, con sus habitantes.
 *
 *   ciudades_osm.ts lista <ids.txt>                  → escribe los códigos de Wikidata de las que faltan
 *   ciudades_osm.ts pon <enlaces.tsv> [paquete.atl…] → las añade; enlaces.tsv: código y número de Wikipedias en que está
 *
 * Se puede repetir: lo que ya está no se duplica. De paso corrige el país de lo que Wikidata apunta a uno que ya no existe (Leópolis,
 * en la Unión Soviética) o a otro (San Juan de Puerto Rico), y quita las «áreas urbanas» que repiten una ciudad.
 */
import fs from 'node:fs';
import { AtlasFile, type ByteSource } from '../../web/src/atlas/reader.ts';
import { legible, unreadable } from '../../web/src/atlas/names.ts';
import { COUNTRIES } from '../../web/src/api/world.gen.ts';
import { countriesNear, countryAt } from '../../web/src/api/world.ts';
import { fold } from '../../web/src/search/text.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import { core, plainName } from '../atlas/municipios.ts';

const MIN = 15000, BASE = 'https://github.com/TsCesar/Atajo/releases/download/lugares/', FILE = new URL('../../web/public/ciudades.json', import.meta.url).pathname;
const [mode, file, ...packs] = process.argv.slice(2);
interface Row { n: string[]; at: LngLat; cc: string; pop: number; links: number; q?: string; /** punto puesto a mano en el mapa, no el centro de un contorno */ node?: boolean }
const raw = JSON.parse(fs.readFileSync(FILE, 'utf8')), codes = String(raw.c).split(' ');
let rows: Row[] = codes.map((cc, i) => ({ n: raw.n[i].split('|'), at: [raw.x[i] / 1000, raw.y[i] / 1000], cc, pop: raw.p[i] * 1000, links: raw.l[i] }));

// --- lo que ya había ---------------------------------------------------------------------------------------------------
const known = new Set(COUNTRIES.map(([cc]) => cc)), APART: Record<string, string[]> = { US: ['PR', 'GU', 'MP', 'VI', 'AS'], RS: ['XK'], FR: ['PF', 'NC'] };
// Gibraltar es Gibraltar, aunque en el mapa simplificado su punto caiga al otro lado de la verja
const self = new Map(COUNTRIES.map(([cc, name]) => [fold(name), cc]));
let moved = 0;
for (const r of rows) {
  const own = self.get(fold(r.n[0]));
  if (own && own !== r.cc && countriesNear(r.at, 5000, 6).includes(own)) { r.cc = own; moved++; continue; }
  const k = countryAt(r.at);
  if (k && k !== r.cc && (!known.has(r.cc) || APART[r.cc]?.includes(k) || (r.cc !== 'UA' && !countriesNear(r.at, 400000, 12).includes(r.cc)))) { r.cc = k; moved++; }
}
const grid = new Map<string, Row[]>(), key = (x: number, y: number) => `${Math.floor(x * 4)},${Math.floor(y * 4)}`;
const around = (at: LngLat, m: number) => { const out: Row[] = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of grid.get(key(at[0] + a / 4, at[1] + b / 4)) ?? []) if (dist(r.at, at) < m) out.push(r); return out; };
const put = (r: Row) => { const k = key(...r.at); (grid.get(k) ?? grid.set(k, []).get(k)!).push(r); };
rows.forEach(put);
// «San Juan urban area», «Área metropolitana de Madrid»: no son poblaciones, sino la suma de varias
const AREA = /^(?:Greater |Metro |Municipio (?:Roma )?(?:[IVX]+|\d+)\b|Zone \d+ of |[aá]rea (?:metropolitana|urbana) de |ciudad metropolitana de |regi[oó]n metropolitana (?:de )?|aglomeraci[oó]n (?:urbana )?de |metropolitan (?:city|area) of )|(?: (?:urban|metropolitan|micropolitan|statistical) area| metropolit(?:an|ion) region| city region| urban agglomeration| area urbana| metroplex)$/i;
console.error(`${moved} cambian de país`);

// --- lo que falta ------------------------------------------------------------------------------------------------------
const pointer = packs.length ? {} : (await (await fetch(`${BASE}lugares.json?x=${Date.now()}`)).json()).paises as Record<string, { f: string }>, signed = new Map<string, string>();
const remote = (cc: string): ByteSource => ({
  read: async (off, len) => {
    for (let k = 0; ; k++) {
      let u = signed.get(cc);
      if (!u) { const r = await fetch(BASE + pointer[cc].f, { headers: { Range: 'bytes=0-0' } }).catch(() => null); if (r?.ok) { await r.arrayBuffer(); u = r.url; signed.set(cc, u); } }
      const r = u && (await fetch(u, { headers: { Range: `bytes=${off}-${off + len - 1}` } }).catch(() => null));
      if (r && r.status === 206) return new Uint8Array(await r.arrayBuffer());
      signed.delete(cc);
      if (k > 4) throw new Error(`No se puede leer ${cc}`);
      await new Promise((ok) => setTimeout(ok, 800 * (k + 1)));
    }
  },
});
const local = (f: string): ByteSource => { const fd = fs.openSync(f, 'r'); return { read: async (off, len) => { const b = Buffer.alloc(len), n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); } }; };
/** «109.435», «2 911 330»… Una cifra imposible es que hay dos seguidas. */
const people = (s = '') => { const n = Number((/^\s*(\d{1,3}(?:[ .,]\d{3})+|\d+)/.exec(s)?.[1] ?? '0').replace(/\D/g, '')); return n > 4e7 ? 0 : n; };
const fresh: Row[] = [], jobs: [string, ByteSource][] = packs.length ? packs.map((f) => [/lugares-(..)-/.exec(f)![1].toUpperCase(), local(f)]) : Object.keys(pointer).filter((c) => c !== 'ZZ').map((c) => [c, remote(c)]);
await Promise.all([0, 1, 2, 3].map(async () => {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const f = new AtlasFile(j[1]), d = await f.dir(), l = d.layers.poblaciones;
    for (let c = 0; l && c < l.id.length; c += 12) for (const p of await f.cells('poblaciones', l.id.slice(c, c + 12).map((_, k) => c + k))) {
      const pop = people(p.tags?.population);
      if (!/^place:(city|town|village)$/.test(p.cat) || pop < MIN) continue;
      const own = legible(p.name, p.alt, p.tags?.wikipedia), n = [own.name, ...(own.local ? [own.local] : []), p.name, ...(p.alt ?? '').split('|')].map((x) => x.replace(/\s*\(.*\)$/, '').trim()).filter(Boolean), seen = new Set<string>();
      // El que se enseña y hasta tres más que se escriban de otra manera; «Amsterdam Holanda» no es otro nombre, sino el mismo con algo detrás
      const words = (x: string) => fold(x).split(' '), names: string[] = [];
      // Ni «Power Plate Center Fürstenwalde», que es un gimnasio de Fürstenwalde
      const head = words(own.name).find((z) => z.length > 3) ?? fold(own.name);
      for (const x of n) { const k = fold(x), w = words(x); if (k.length < 2 || (names.length && w.length > 1 && w.includes(head)) || seen.has(k) || names.length > 3 || (names.length && unreadable(x) && x !== own.local) || names.some((y) => words(y).every((z) => w.includes(z)))) continue; seen.add(k); names.push(x); }
      if (names.length) fresh.push({ n: names, at: p.at, cc: j[0], pop, links: -1, q: p.wd, node: p.id[0] === 'n' });
    }
  }
}));
let added: Row[] = [];
const placed = new Map<Row, number>();
for (const r of fresh.sort((a, b) => b.pop - a.pop || a.cc.localeCompare(b.cc))) {
  const mine = new Set(r.n.map(fold)), was = around(r.at, 30000).filter((o) => (r.q && o.q === r.q) || o.n.some((n) => mine.has(fold(n)))).sort((a, b) => b.links - a.links)[0];
  if (was) {
    // El punto de Wikidata es a veces el centro del término: el de Ciudad de México cae a nueve kilómetros del Zócalo
    const d = dist(was.at, r.at);
    if (r.node && was.cc === r.cc && !placed.has(was) && was.q === undefined && d > 400 && r.pop > was.pop / 4) { placed.set(was, d); was.at = r.at; }
    continue;
  }
  put(r); added.push(r);
}
console.error(`${fresh.length} poblaciones de ${MIN} habitantes o más en los paquetes; faltaban ${added.length}; ${placed.size} con el punto en su centro (${[...placed].sort((a, b) => b[0].links - a[0].links).slice(0, 25).map(([r, d]) => `${r.n[0]} ${(d / 1000).toFixed(1)} km`).join(', ')})`);
if (mode === 'lista') { fs.writeFileSync(file, [...new Set(added.flatMap((r) => r.q ?? []))].join('\n') + '\n'); process.exit(); }

const links = new Map(fs.readFileSync(file, 'utf8').split('\n').map((l) => l.split('\t')).filter((x) => /^Q\d+$/.test(x[0])).map(([q, n]) => [q, Number(n)]));
// Si no se sabe en cuántas Wikipedias está, lo que tienen las de su tamaño: solo sirve para ordenar
const size = (p: number) => Math.round(Math.log10(p) * 4), by = new Map<number, number[]>();
for (const r of rows) if (r.pop >= MIN && r.links > 0) (by.get(size(r.pop)) ?? by.set(size(r.pop), []).get(size(r.pop))!).push(r.links);
const usual = (p: number) => { for (let k = size(p); k > 10; k--) { const l = by.get(k); if (l && l.length > 20) return l.sort((a, b) => a - b)[l.length >> 1]; } return 10; };
let guess = 0;
// Una ciudad de un millón en una sola Wikipedia es que el mapa apunta a otra ficha: tampoco se sabe
for (const r of added) { const n = r.q ? links.get(r.q) : undefined, ok = n !== undefined && (n >= 10 || r.pop < 60000); r.links = Math.min(400, ok ? n : usual(r.pop)); if (!ok) guess++; }
rows = [...rows, ...added];
const before = rows.length;
// Tampoco los «townships» de Illinois o Misuri, que son cuadrículas del catastro: nadie dice que vive en «North» o en «Blue»
rows = rows.filter((r) => !AREA.test(r.n[0]) && !(r.n[1] && AREA.test(r.n[1]) && r.links < 60) && !(r.cc === 'US' && r.links < 20 && r.n.some((x) => / Township$/.test(x))));

// --- cada población, una vez y con su nombre de siempre -------------------------------------------------------------------
/** Sin nombre en nuestras letras ni en Wikidata ni en OpenStreetMap: como los escribe el Atlas de la ONU o la prensa en español. */
const BY_HAND: Record<string, string> = { 'רמת גן': 'Ramat Gan', Хмельницький: 'Jmelnitski|Khmelnytskyi', الابراهيمية: 'Ibrahimiya', البرلس: 'Burullus', 'হোসেনপুর': 'Hossainpur', 'Haj قمحانة': 'Qamhana' };
for (const r of rows) {
  const l = BY_HAND[r.n[0]]?.split('|') ?? r.n;
  // «Cuartu Sant'Aleni/Quartu Sant'Elena»: el nombre italiano, que es por el que se conoce, va detrás
  const it = r.cc === 'IT' && l[0].includes('/') ? l[0].split('/').pop()! : '', ok = l.findIndex((x) => /\p{Script=Latin}/u.test(x) && !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(x) && !x.includes('ـ'));
  const first = it || plainName(ok > 0 ? l[ok] : l[0], r.cc);
  r.n = [...new Set([first, ...l.filter((x) => x !== l[0] || it || unreadable(x))])].filter((x) => x === first || fold(x) !== fold(first));
}
const DECO = /^(?:City of|Gran|Greater|Metro|Ciudad|Municipio|Comuna|Distrito|Provincia|Departamento|ciudad|municipio)\b|\b(?:Township|City|city|County|Province|Municipality|Commune|Microdistrict)$/, nameKey = (r: Row) => core(r.n[0].replace(/(?<=[a-z]{3})\/.*/i, '')), lookup = new Map<string, Row[]>();
for (const r of rows) for (const k of new Set([nameKey(r), ...r.n.map(fold)])) (lookup.get(r.cc + k) ?? lookup.set(r.cc + k, []).get(r.cc + k)!).push(r);
const gone = new Set<Row>(), close = (k: string, r: Row, m: number) => (lookup.get(r.cc + k) ?? []).filter((o) => o !== r && !gone.has(o) && dist(o.at, r.at) < m);
for (const r of [...rows].sort((a, b) => a.links - b.links || a.pop - b.pop)) {
  // «Stavanger/Sandnes» son dos ciudades, y ya están las dos
  const parts = r.n[0].split('/').map((x) => fold(x)).filter((x) => x.length > 2);
  if (parts.length > 1 && parts.every((x) => close(x, r, 60000).length)) { gone.add(r); continue; }
  // «Gran Londres», «Ciudad de Cádiz» o «Springfield Township», al lado de Londres, Cádiz y Springfield
  const k = nameKey(r), deco = r.n.some((x) => DECO.test(x)), twin = close(k, r, r.pop > 1e6 ? 60000 : 15000).filter((o) => { const same = nameKey(o) === k, d = dist(o.at, r.at); return (d < 15000 && ((same && o.n.some((x) => DECO.test(x))) || deco || d < 3000)) || (r.pop > 1e6 && o.pop > 1e6); }).sort((a, b) => b.links - a.links || b.pop - a.pop)[0];
  if (!twin || (twin.links < r.links)) continue;
  gone.add(r);
  for (const x of r.n) if (twin.n.length < 5 && !DECO.test(x) && !twin.n.some((y) => { const w = fold(x).split(' '); return fold(y).split(' ').every((z) => w.includes(z)); })) twin.n.push(x);
}
rows = rows.filter((r) => !gone.has(r));
rows.sort((a, b) => b.links - a.links || b.pop - a.pop || a.n[0].localeCompare(b.n[0]));
const o = { n: rows.map((r) => r.n.join('|')), x: rows.map((r) => Math.round(r.at[0] * 1000)), y: rows.map((r) => Math.round(r.at[1] * 1000)), c: rows.map((r) => r.cc).join(' '), p: rows.map((r) => Math.round(r.pop / 1000)), l: rows.map((r) => r.links) };
fs.writeFileSync(FILE, JSON.stringify(o));
console.error(`fuera ${before - rows.length - gone.size} áreas de varias ciudades y ${gone.size} repetidas; ${rows.length} poblaciones, ${added.length} nuevas (${guess} con la fama estimada por su tamaño), ${fs.statSync(FILE).size} bytes`);
