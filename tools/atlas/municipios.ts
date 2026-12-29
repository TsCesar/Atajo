/**
 * Qué municipio le toca a cada punto, en cualquier país. Overture da contornos por niveles (region, county, localadmin,
 * locality), pero «el municipio» no es siempre el mismo nivel: en España es locality, y entre ellos hay medio millar de
 * comarcas; en Alemania o Polonia también son locality los barrios; Viena, Praga o Zagreb son county o region. Con «el más
 * pequeño» Berlín era Mitte, y con «el último usado» Alicante era su comarca. Se decide con las poblaciones que la app ya
 * conoce (web/public/ciudades.json): el contorno que lleva el nombre de la ciudad y la contiene es la ciudad.
 */
import fs from 'node:fs';
import type { MuniRow } from '../../web/src/atlas/format.ts';
import { legible, unreadable } from '../../web/src/atlas/names.ts';
import { fold } from '../../web/src/search/text.ts';
import type { LngLat } from '../../web/src/util/geo.ts';
import { meters } from './fusion.ts';
import { lines } from './leer.ts';

export interface Muni { id: number; name: string; alt?: string; /** es una parte de este otro, que lleva su nombre */ as?: Muni; region: string; box: [number, number, number, number]; rings: LngLat[][]; /** km², a grandes rasgos */ km2: number; level: string; /** punto de referencia, si no hay contorno propio */ at?: LngLat; /** habitantes de la ciudad que le da nombre */ pop?: number }
export interface Town { names: string[]; label: string; at: LngLat; pop: number; /** en cuántas Wikipedias está */ links: number }

export const inRings = (rings: LngLat[][], [x, y]: LngLat) => {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
const inside = (m: Muni, p: LngLat) => p[0] >= m.box[0] && p[0] <= m.box[2] && p[1] >= m.box[1] && p[1] <= m.box[3] && inRings(m.rings, p);

/** Agrupaciones de municipios que Overture mezcla con ellos: solo valen donde no hay otro contorno. */
const GROUP = /\b(comarca|metropolitana?|metropoli|metropole|mancomunidad|mancomunitat|campina|campiña|area|agglomeration|aglomeracion|conurbacion|region)\b/;
/** Divisiones mayores que toman el nombre de su capital sin ser ella. */
const WIDE = /^(provincia|departamento|distrito|condado|prefectura|region|canton)\b/;
/** Lo que se le pone delante o detrás al nombre de una ciudad en los nombres oficiales. */
const HEAD = /^(municipio metropolitano de la ciudad|municipio metropolitano|ciudad autonoma|ciudad|municipio|municipalidad|municipality|city and county|city|comuna|commune|comune|partido|distrito capital|distrito|departamento|prefectura|concelho|stadt|landeshauptstadt|hansestadt|kreisfreie stadt|grad|opstina|obcina|obec|hlavni mesto|gmina|miasto|bashkia|komuna|dimos|majlis bandaraya|majlis perbandaran|majlis daerah|kabupaten|kab|kota|mueang|provincia|capital|gran)( (de la|de el|del|de|of the|of|e|i|d) | )/;
const TAIL = / (kommun|kommune|municipality|city|shi|belediyesi|ilcesi|savivaldybe|novads|valstspilseta|pilseta|kaupunki|stadt|district|kreisfreie stadt|metropolitan municipality|local municipality|municipality city|urban|linn|council|ward|sub district|merkez)$/;
export const core = (s: string) => { let t = fold(s); if (HEAD.test(t) && t.replace(HEAD, '').length > 1) t = t.replace(HEAD, ''); return t.replace(TAIL, '').trim(); };
/** Lo que un traductor le puso delante al nombre de siempre: «Municipio de Sintra» es Sintra; «Communauté rurale de Fimela», Fimela. */
const LEGAL = /^(?:Municipalidad (?:del |de )(?=\p{Lu})|Municipio Metropolitano de (?:la Ciudad de )?|Municipio (?:del |de )(?=[\p{Lu}\d]|l[ao]s? \p{Lu})|Municipio (?:de |del )?(?=\p{Lu})|Communauté rurale (?:de |d['’]|du )|Commune (?:de |d['’]|du ))/u;
/** En Canadá y Australia, el nombre registrado de cada ayuntamiento. En Estados Unidos no se toca: «Town of Islip» y el pueblo de Islip son dos. */
const REGISTERED = /^(?:(?:Town|Village|City|Shire|Municipality|Hamlet|District|County|Township) of (?:the )?|(?:Paroisse|Ville) (?:de |d['’]))(?=\p{Lu})/u;
export const plainName = (s: string, cc = '') => { const t = s.replace(/(?<=\p{L}{3}) (?:Local |Metropolitan |Rural )?Municipality$/u, '').replace(cc === 'VE' ? /^Municipio (?:de |del )(?=\p{Lu})/u : LEGAL, '').replace(cc === 'CA' || cc === 'AU' ? REGISTERED : /^$/, ''); return t.length > 1 ? t[0].toUpperCase() + t.slice(1) : s; };
const coresOf = (n: string) => [n, ...n.split(/\s*\/\s*|\s+-\s+/)].map(core).filter((x) => x.length > 1);

let gaz: { n: string[]; x: number[]; y: number[]; cc: string[]; p: number[]; l: number[] } | null = null;
/** Territorios diminutos sin paquete propio: sus sitios vienen en el del vecino, con su nombre (Gibraltar no es La Línea). */
const TINY: Record<string, string[]> = { ES: ['GI'], FR: ['MC'], IT: ['SM', 'VA'], CH: ['LI'] };
/** Poblaciones conocidas de un país: las de 15.000 habitantes o más y, en España, todos los municipios. */
export function townsOf(cc: string): Town[] {
  if (!gaz) { const c = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')); gaz = { n: c.n, x: c.x, y: c.y, cc: c.c.split(' '), p: c.p, l: c.l }; }
  const out: Town[] = [], here = new Set([cc, ...(TINY[cc] ?? [])]);
  for (let i = 0; i < gaz.n.length; i++) if (here.has(gaz.cc[i])) { const l = gaz.n[i].split('|'); out.push({ names: [...new Set(l.flatMap(coresOf))], label: l[0], at: [gaz.x[i] / 1000, gaz.y[i] / 1000], pop: gaz.p[i] * 1000, links: gaz.l[i] }); }
  return out;
}

/**
 * Qué nivel de Overture es «el municipio» en cada país: en España, Francia o Italia es locality; en
 * Portugal (concelhos), Países Bajos, Grecia o México, county; en Suiza o Chequia, localadmin.
 */
const COUNTY = new Set(['PT', 'NL', 'GR', 'MX', 'CO', 'JP', 'TR', 'SE', 'DK', 'NO', 'HR', 'EC', 'BO', 'PY', 'CR', 'PA', 'GT', 'HN', 'SV', 'NI', 'DO', 'CU', 'IS', 'RS', 'BG', 'AL', 'MK', 'LT', 'LV', 'EE', 'TH', 'ID', 'PH', 'VN', 'KR', 'IN', 'VE']);
/** Donde un contorno de este nivel dentro de otro es un barrio o una pedanía, no un municipio de una comarca. */
const PARTS = new Set(['DE', 'PL', 'FI', 'AR', 'MD', 'RO', 'BA', 'ME', 'XK']);
/**
 * Municipios de un país: el nivel más fino que lo cubre casi entero. Donde los contornos finos son solo ciudades
 * (Estados Unidos, Eslovenia) se añaden los condados o concejos: un punto cae en la ciudad y, si no, en su concejo.
 */
function level(cc: string, by: Record<string, Muni[]>): Muni[] {
  // En Malta lo que Overture llama localidad son las seis regiones, y sus pueblos son «regiones»
  if (cc === 'AD' || cc === 'MT') return by.region;
  if (COUNTY.has(cc) && by.county.length >= 15) return by.county;
  const km = (l: Muni[]) => l.reduce((s, m) => s + m.km2, 0), a = { localadmin: km(by.localadmin), locality: km(by.locality), county: km(by.county), region: km(by.region) }, all = Math.max(...Object.values(a));
  if (a.localadmin > all * 0.75 && by.localadmin.length > by.locality.length * 0.3) return by.localadmin;
  if (a.locality > all * 0.75) return by.locality;
  if (a.localadmin > all * 0.75) return by.localadmin;
  return a.county > all * 0.5 ? [...by.locality, ...by.county] : by.locality.length ? by.locality : by.region;
}

/** Contornos en una rejilla de 0,1°, de menor a mayor: el primero que contiene el punto es el más pequeño. */
export function locator(ms: Muni[], order = (m: Muni) => m.km2): (p: LngLat) => Muni | null {
  const g = new Map<string, Muni[]>();
  for (const m of [...ms].sort((a, b) => order(a) - order(b))) for (let x = Math.floor(m.box[0] * 10); x <= Math.floor(m.box[2] * 10); x++) for (let y = Math.floor(m.box[1] * 10); y <= Math.floor(m.box[3] * 10); y++) { const k = `${x},${y}`; (g.get(k) ?? g.set(k, []).get(k)!).push(m); }
  return (p) => { for (const m of g.get(`${Math.floor(p[0] * 10)},${Math.floor(p[1] * 10)}`) ?? []) if (inside(m, p)) return m; return null; };
}

/**
 * Lo que cae fuera de todo contorno por poco: un puerto, una playa o una isla que el contorno no dibuja (en las Maldivas, casi todo).
 * Es del municipio que haya más cerca, hasta a tres kilómetros.
 */
export const ashore = (find: (p: LngLat) => Muni | null) => (p: LngLat): Muni | null => {
  const m = find(p);
  if (m) return m;
  for (const r of [0.6, 1.4, 3]) for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6, x = find([p[0] + (r * Math.cos(a)) / (111.32 * Math.max(0.05, Math.cos((p[1] * Math.PI) / 180))), p[1] + (r * Math.sin(a)) / 110.57]); if (x) return x; }
  return null;
};

/** Nombres del nomenclátor que no son una población: provincias, comunidades urbanas, conurbaciones con todos sus nombres. */
const NOTOWN = /^(provincia|departamento|municipio|municipalidad|comunidad|territorio|prefectura|distrito|greater|gran|mexiquense)\b|\b(prefecture|province|municipality|county|district|sector|community|new town)\b|\//;
/** Hasta qué tamaño se acepta como ciudad un contorno que no es del nivel municipal: Berlín tiene 891 km²; Bangkok, 1.569; Tokio, 2.194. */
const CITY = 1650, cityMax = (t: Town) => Math.max(CITY, t.pop / 1800);
/** «Ouled Teima ⴰⵡⵍⴰⴷ ⵜⴰⵢⵎⴰ أولاد تايمة»: si el nombre trae varias escrituras, la nuestra. */
const latin = (s: string) => { const t = s.replace(/[^\p{Script=Latin}\p{Script=Common}\p{M}]+/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s\-/]+|[\s\-/]+$/g, ''); return /\p{Script=Latin}{3}/u.test(t) ? t : s; };
const steps = (a: string, b: string) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
/** «Numadu» y «Numazu», «Isna» y «Esna»: el mismo nombre pasado a nuestro alfabeto de otra manera. */
const alike = (a: string, b: string) => Math.min(a.length, b.length) >= 4 && steps(a, b) <= (Math.min(a.length, b.length) >= 7 ? 2 : 1);
const km = (a: LngLat, b: LngLat) => Math.hypot((b[0] - a[0]) * 111.32 * Math.cos((a[1] * Math.PI) / 180), (b[1] - a[1]) * 110.57);
/** El punto de una población de costa cae a veces en el agua: se prueba también a kilómetro y medio alrededor. */
const holds = (m: Muni, p: LngLat) => { if (inside(m, p)) return true; const dy = 0.0135, dx = dy / Math.cos((p[1] * Math.PI) / 180); for (let i = 0; i < 8; i++) if (inside(m, [p[0] + dx * Math.cos((i * Math.PI) / 4), p[1] + dy * Math.sin((i * Math.PI) / 4)])) return true; return false; };

/** Puntos repartidos por dentro de un contorno, para saber si dos son el mismo. */
const inner = (m: Muni): LngLat[] => { const out: LngLat[] = [], [a, b, c, d] = m.box; for (let n = 6; out.length < 12 && n < 40; n += 6) { out.length = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const p: LngLat = [a + ((c - a) * (i + 0.5)) / n, b + ((d - b) * (j + 0.5)) / n]; if (inRings(m.rings, p)) out.push(p); } } return out; };
/**
 * España: Overture se queda a veces con la comarca y pierde el municipio que se llama igual (Santiago, Vigo, Ourense, Tarragona,
 * Ibiza…) y mezcla con los municipios medio millar de comarcas y pedanías. El mapa municipal del IGN (paquete es-atlas) dice
 * cuáles son municipios y pone los que faltan.
 */
function official(base: Muni[], id: () => number): Muni[] {
  const f = new URL('../../web/node_modules/es-atlas/es/municipalities.json', import.meta.url);
  if (!fs.existsSync(f)) { console.warn('Sin el mapa municipal de España: se usan los contornos de Overture tal cual'); return base; }
  const t = JSON.parse(fs.readFileSync(f, 'utf8')), { scale: [sx, sy], translate: [tx, ty] } = t.transform;
  const arcs: LngLat[][] = t.arcs.map((a: number[][]) => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty] as LngLat; }); });
  const ring = (r: number[]): LngLat[] => r.flatMap((i, k) => (i >= 0 ? arcs[i] : [...arcs[~i]].reverse()).slice(k ? 1 : 0));
  const grid = new Map<string, Muni[]>(), cell = (x: number, y: number) => `${Math.floor(x * 5)},${Math.floor(y * 5)}`;
  for (const m of base) for (let x = Math.floor(m.box[0] * 5); x <= Math.floor(m.box[2] * 5); x++) for (let y = Math.floor(m.box[1] * 5); y <= Math.floor(m.box[3] * 5); y++) { const k = `${x},${y}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(m); }
  const keep = new Set<Muni>(), extra: Muni[] = [];
  for (const g of t.objects.municipalities.geometries) {
    const polys: number[][][] = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [], rings = polys.flat().map(ring).filter((r) => r.length > 3), code = String(g.id), name = String(g.properties?.name ?? '').split('/').pop()!;
    if (!rings.length || code.startsWith('53') || code.startsWith('54') || !name) continue; // 53 y 54: territorios comunes de varios municipios
    const m = shapeOf(id(), name, '', rings, 'locality'), pts = inner(m), near = new Set(pts.length ? pts.flatMap((p) => grid.get(cell(p[0], p[1])) ?? []) : grid.get(cell((m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2)) ?? []);
    let best: Muni | null = null, score = 0;
    for (const c of near) {
      const q = c.km2 > m.km2 * 2.5 && m.km2 > 4 ? [] : inner(c), both = q.length && pts.length ? (pts.filter((p) => inside(c, p)).length / pts.length) * (q.filter((p) => inRings(m.rings, p)).length / q.length) : 0;
      // El mapa del IGN va redondeado a unos 200 m: en los municipios diminutos manda el nombre
      const same = [c.name, c.alt ?? ''].flatMap(coresOf).some((x) => coresOf(name).includes(x)) && c.km2 < Math.max(6, m.km2 * 2.2) && c.km2 > m.km2 / 2.5 - 1;
      const v = both + (same ? 0.4 : 0);
      if (v > score) { score = v; best = c; }
    }
    if (best && score >= 0.4) keep.add(best); else extra.push(m);
  }
  console.log(`Municipios de España: ${keep.size} de Overture y ${extra.length} del IGN que allí faltan (${extra.slice(0, 40).map((m) => m.name).join(', ')}…); ${base.length - keep.size} contornos no son un municipio`);
  return [...keep, ...extra];
}
/** Contorno con su recuadro y su superficie. */
function shapeOf(id: number, name: string, region: string, rings: LngLat[][], level: string, alt?: string): Muni {
  const box: Muni['box'] = [180, 90, -180, -90];
  let sum = 0;
  for (const ring of rings) { let a = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [x, y] = ring[i]; a += (ring[j][0] + x) * (ring[j][1] - y); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); } sum += Math.abs(a / 2); }
  return { id, name, alt, region, box, rings, km2: sum * 12_365 * Math.cos((((box[1] + box[3]) / 2) * Math.PI) / 180), level };
}

/**
 * Lee los contornos de un país (overture.py) y prepara el buscador de municipio: primero la ciudad por su nombre; luego, el
 * contorno del nivel municipal; y, si por ahí no hay ninguno, el del nivel de encima (las ciudades con estatuto de Austria).
 */
export async function readMunis(file: string, cc = '', towns = townsOf(cc)): Promise<{ munis: Muni[]; regions: Map<string, string>; counties: Muni[]; find: (p: LngLat) => Muni | null; cities: number }> {
  const by: Record<string, Muni[]> = { localadmin: [], locality: [], county: [], region: [] }, regions = new Map<string, string>(), rows: any[] = [];
  for await (const l of lines(file)) { const r = JSON.parse(l); if (by[r.k]) rows.push(r); }
  rows.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  let id = 0;
  for (const r of rows) {
    const g = typeof r.g === 'string' ? JSON.parse(r.g) : r.g, rings: LngLat[][] = (g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : []).flat();
    // En Catar las zonas llevan un número: eso no es un nombre
    if (!rings.length || !/\p{L}/u.test(r.n ?? '')) continue;
    // «Santiago» y «Vitoria» son Santiago de Compostela y Vitoria-Gasteiz: si el oficial lo completa, el oficial
    const long = r.n0 && r.n0.length > r.n.length && r.n0.startsWith(r.n) && /^( de | del |-)/.test(r.n0.slice(r.n.length)), shown = unreadable(r.n) && r.n0 && !unreadable(r.n0) ? r.n0 : r.n, whole = latin(long ? r.n0 : shown), alt = plainName(latin(long ? r.n : r.n0), cc), short = plainName(whole, cc);
    // «Municipio de las Velas», en las Azores, es Velas a secas
    const name = short !== whole && alt && !unreadable(alt) && fold(short).endsWith(fold(alt)) ? alt : short;
    by[r.k].push(shapeOf(++id, name, r.r ?? '', rings, r.k, alt && alt !== name ? alt : undefined));
    if (r.k === 'region') regions.set(r.r, r.n);
  }
  const base = cc === 'ES' ? official(level(cc, by), () => ++id) : level(cc, by), inBase = new Set(base), all = [...new Set([...base, ...(cc === 'ES' ? [] : by.locality), ...by.localadmin, ...by.county, ...by.region])];
  const counties = base.some((m) => m.level === 'county' || m.level === 'region') || by.county.length < 2 ? by.region : by.county;

  // Ciudades por su nombre
  const named = new Map<string, Muni[]>();
  for (const m of all) if (!GROUP.test(fold(m.name))) for (const c of new Set([m.name, m.alt ?? ''].filter(Boolean).flatMap(coresOf))) (named.get(c) ?? named.set(c, []).get(c)!).push(m);
  const city = new Map<Muni, Town>(), lost: Town[] = [], first = locator(base);
  for (const t of [...towns].sort((a, b) => b.pop - a.pop)) {
    if (GROUP.test(fold(t.label))) continue;
    let c: Muni | null = [...new Set(t.names.flatMap((n) => named.get(n) ?? []))].filter((m) => (inBase.has(m) || m.km2 <= cityMax(t)) && m.km2 > t.pop / 60_000 && holds(m, t.at)).sort((a, b) => a.km2 - b.km2)[0] ?? null;
    if (!c) { const b = first(t.at); if (b && !city.has(b) && [b.name, b.alt ?? ''].filter(Boolean).flatMap(coresOf).some((x) => t.names.some((n) => alike(n, x)))) c = b; }
    if (c && !city.has(c)) city.set(c, t);
    if (!c) lost.push(t);
  }
  // Un distrito con nombre de población (Žižkov, Mitte) dentro de una ciudad mayor es parte de ella
  const list = [...city].sort((a, b) => b[0].km2 - a[0].km2);
  for (const [m, t] of list) if (list.some(([d, u]) => d !== m && city.has(d) && u.pop > t.pop && d.km2 > m.km2 && inside(d, t.at))) city.delete(m);
  for (const [m, t] of city) {
    const other = [m.name, m.alt].filter((x): x is string => !!x && x !== t.label && core(x) !== core(t.label));
    m.name = t.label; m.pop = t.pop; m.alt = other.length ? [...new Set(other)].join('|') : undefined;
  }

  const last = (m: Muni) => (GROUP.test(fold(m.name)) ? 1e7 : 0), findCity = locator([...city.keys()]);
  // Un barrio con contorno propio cuenta como su municipio donde eso es lo normal; en España, al revés, lo de fuera es una comarca
  const findBase = locator(base, (m) => last(m) + (PARTS.has(cc) && m.km2 <= CITY ? 1e6 - m.km2 : m.km2 + (PARTS.has(cc) ? 1e6 : 0)));
  // Ciudades grandes sin contorno propio (Londres, Ankara, Durban): sus municipios o distritos, juntos
  const joint = new Map<Muni, Muni>(), mid = (m: Muni): LngLat => [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2], own: Muni[] = [];
  const plain = lost.filter((t) => !NOTOWN.test(fold(t.label)) && !t.label.includes('/'));
  for (const t of plain) {
    // También cuando su punto cae en un distrito que ya tiene nombre de población (Çankaya, en Ankara) o en un barrio diminuto (Derry)
    const c = findCity(t.at), b = c && (c.pop ?? 0) >= t.pop ? null : c ?? findBase(t.at);
    if (!b || joint.has(b) || b.km2 > cityMax(t) * 4 || !(t.pop >= 300_000 || b.km2 < t.pop / 5000)) continue;
    const rad = Math.sqrt(t.pop / 4500 / Math.PI);
    // «Rin-Ruhr» o «Triciudad» no son una ciudad: dentro tienen otra más conocida
    if (towns.some((u) => u !== t && u.links > t.links && km(u.at, t.at) < Math.max(3, rad))) continue;
    const l = [b, ...base.filter((m) => m !== b && !joint.has(m) && m.level === b.level && m.km2 <= CITY && (m.pop ?? 0) < t.pop && km(mid(m), t.at) < rad)];
    const g: Muni = { id: ++id, name: t.label, pop: t.pop, alt: core(b.name) !== core(t.label) ? b.name : undefined, region: b.region, rings: [], km2: l.reduce((s, m) => s + m.km2, 0), level: 'ciudad', at: t.at, box: l.reduce<Muni['box']>((x, m) => [Math.min(x[0], m.box[0]), Math.min(x[1], m.box[1]), Math.max(x[2], m.box[2]), Math.max(x[3], m.box[3])], [180, 90, -180, -90]) };
    for (const m of l) joint.set(m, g);
    own.push(g);
  }
  // Y las que solo tienen por encima un condado o un distrito enorme (Norwich, Exeter, Pucallpa), o nada: lo que las rodea
  const alone = plain.filter((t) => t.pop > 0 && !findCity(t.at) && !own.some((g) => g.name === t.label)).map((t) => ({ t, b: findBase(t.at), rad: 1.5 + Math.sqrt(t.pop / 2500 / Math.PI) })).filter((x) => !x.b || (x.b.km2 > CITY && !joint.has(x.b)))
    .map((x) => { const dy = x.rad / 110.57, dx = dy / Math.cos((x.t.at[1] * Math.PI) / 180), g: Muni = { id: ++id, name: x.t.label, pop: x.t.pop, region: x.b?.region ?? '', rings: [], km2: Math.PI * x.rad ** 2, level: 'ciudad', at: x.t.at, box: [x.t.at[0] - dx, x.t.at[1] - dy, x.t.at[0] + dx, x.t.at[1] + dy] }; own.push(g); return { ...x, g }; });
  const around = (p: LngLat, b: Muni | null) => { let best: Muni | null = null, d = Infinity; for (const x of alone) if (x.b === b && p[0] >= x.g.box[0] && p[0] <= x.g.box[2] && p[1] >= x.g.box[1] && p[1] <= x.g.box[3]) { const k = km(p, x.t.at); if (k <= x.rad && k < d) { d = k; best = x.g; } } return best; };
  const council = by.county.filter((m) => !inBase.has(m)), up = council.length ? council : by.region.filter((m) => !inBase.has(m)), out = towns.filter((t) => !findCity(t.at) && !findBase(t.at)), findUp = locator(up);
  const needUp = out.length > Math.max(2, towns.length * 0.02) && out.filter((t) => findUp(t.at)).length > out.length / 2;
  // «City of Belgrade», de 3.200 km², es más que la ciudad, pero se llama Belgrado; «Distrito de Braga» no es Braga
  if (needUp) for (const m of up) { const t = WIDE.test(fold(m.name)) ? undefined : towns.find((x) => x.label !== m.name && x.names.includes(core(m.name)) && holds(m, x.at)); if (t) { m.alt = [...new Set([m.name, ...(m.alt ?? '').split('|')])].filter((x) => x && x !== t.label).join('|') || undefined; m.name = t.label; } }
  const find = (p: LngLat) => { const c = findCity(p); if (c) return joint.get(c) ?? c; const b = findBase(p); return (b && joint.get(b)) || ((!b || b.km2 > CITY) && around(p, b)) || b || (needUp ? findUp(p) : null); };
  return { munis: [...new Set([...city.keys(), ...base, ...own, ...(needUp ? up : [])])], regions, counties, find, cities: city.size };
}

/**
 * Pone a cada lugar su municipio y prepara la tabla del paquete. El nombre del municipio manda sobre la localidad que dice la
 * fuente, salvo en las direcciones de OpenStreetMap (`keep`).
 */
export function assigner<P extends { at: LngLat; muni?: number; town?: string }>(find: (p: LngLat) => Muni | null, counties: Muni[], keep: (p: P) => boolean, regions = new Map<string, string>()) {
  const used = new Map<Muni, number>(), findCounty = locator(counties), votes = new Map<Muni, Map<string, number>>();
  const mid = (m: Muni): LngLat => { if (m.at) return m.at; const c: LngLat = [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2]; return inRings(m.rings, c) ? c : m.rings[0][0]; };
  // La provincia la dicen sus sitios. El centro del contorno no vale: el de Almería cae en el mar, por la isla de Alborán, y se quedaba en «ES-AN»
  const province = (m: Muni) => [...(votes.get(m) ?? [])].sort((a, b) => b[1] - a[1])[0]?.[0] ?? findCounty(mid(m))?.name ?? regions.get(m.region) ?? m.region;
  return {
    put(places: P[]) {
      for (const p of places) {
        let m = find(p.at);
        while (m?.as) m = m.as;
        if (!m) { p.muni = undefined; continue; }
        if (!p.town || !keep(p)) p.town = m.name;
        const n = used.get(m) ?? 0; p.muni = m.id; used.set(m, n + 1);
        if (n < 15) { const c = findCounty(p.at)?.name; if (c) { const v = votes.get(m) ?? votes.set(m, new Map()).get(m)!; v.set(c, (v.get(c) ?? 0) + 1); } }
      }
    },
    rows: (): MuniRow[] => [...used].sort((a, b) => a[0].id - b[0].id).map(([m, n]) => ({ id: m.id, name: m.name, region: province(m), box: m.box, n, ...(m.alt ? { alt: m.alt } : {}) })),
  };
}

/**
 * Los municipios de dos generaciones de un país. `to`: el número que tiene en la de antes cada uno de los de ahora; los que no estaban van
 * detrás, en `fresh`. Es el mismo si se llama igual y cae en el mismo sitio.
 */
export function sameMunis(was: MuniRow[], now: MuniRow[]): { to: Map<number, number>; fresh: MuniRow[] } {
  const by = new Map<string, MuniRow[]>(), used = new Set<number>(), to = new Map<number, number>(), fresh: MuniRow[] = [], mid = (m: MuniRow): LngLat => [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2];
  const wide = (m: MuniRow) => meters([m.box[0], m.box[1]], [m.box[2], m.box[3]]);
  for (const m of was) put(by, fold(m.name), m);
  // Los que más se parecen, primero: hay dos «Villanueva» en la misma provincia
  const pairs = now.flatMap((m) => (by.get(fold(m.name)) ?? []).map((b) => ({ m, b, d: meters(mid(m), mid(b)) + (m.region === b.region ? 0 : 2000) }))).filter((x) => x.d < Math.max(5000, wide(x.b) / 2)).sort((x, y) => x.d - y.d);
  for (const { m, b } of pairs) if (!to.has(m.id) && !used.has(b.id)) { to.set(m.id, b.id); used.add(b.id); }
  let next = was.reduce((a, m) => Math.max(a, m.id), 0);
  for (const m of now) if (!to.has(m.id)) { to.set(m.id, ++next); fresh.push({ ...m, id: next }); }
  return { to, fresh };
}

const put = <K, V>(m: Map<K, V[]>, k: K, v: V) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
/** Las poblaciones, de más a menos. */
const RANK: Record<string, number> = { 'place:city': 4, 'place:town': 3, 'place:village': 2, 'place:hamlet': 1 };
/**
 * «Δήμος Ρόδου» o «الخليج التجاري» no le dicen nada a quien viaja. Un municipio con el nombre en un alfabeto que no es el nuestro se
 * llama como la población más importante que tiene dentro, si esa sí se puede leer; si no hay ninguna, como la ciudad de la que forma
 * parte (el barrio de Business Bay es Dubái), y entonces cuentan juntos. El suyo queda como otro nombre. Devuelve cuántos ha cambiado.
 */
export function nameByTown(munis: Muni[], places: { at: LngLat; name: string; cat: string; alt?: string; imp?: number; tags?: Record<string, string> }[]): number {
  const blind = munis.filter((m) => unreadable(m.name));
  if (!blind.length) return 0;
  const find = locator(blind.filter((m) => m.rings.length)), best = new Map<Muni, { s: number; n: string }>(), near = townNear(), cores = new Map(blind.map((m) => [m, [m.name, ...(m.alt ?? '').split('|')].filter(Boolean).flatMap(coresOf)]));
  for (const p of places) {
    const k = RANK[p.cat];
    if (!k) continue;
    const m = find(p.at), n = m && legible(p.name, p.alt, p.tags?.wikipedia).name;
    if (!m || !n || unreadable(n)) continue;
    // La que se llama como él («Χερσόνησος» en el Δήμος Χερσονήσου) antes que la más grande
    const own = [p.name, ...(p.alt ?? '').split('|')].filter(Boolean).flatMap(coresOf).some((x) => cores.get(m)!.some((y) => x === y || alike(x, y)));
    const s = (own ? 5 : 0) + k + (p.imp ?? 0) + Math.min(0.9, (Number(p.tags?.population?.replace(/\D/g, '')) || 0) / 1e6), b = best.get(m);
    if (!b || s > b.s) best.set(m, { s, n });
  }
  const mid = (m: Muni): LngLat => m.at ?? [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2], known = new Map<string, Muni[]>();
  for (const m of munis) if (!unreadable(m.name)) put(known, core(m.name), m);
  let c = 0;
  // Primero los que tienen la población dentro: a ellos se suman los demás
  for (const m of [...blind].sort((a, b) => Number(best.has(b)) - Number(best.has(a)) || (best.get(b)?.s ?? 0) - (best.get(a)?.s ?? 0) || b.km2 - a.km2)) {
    const n = best.get(m)?.n ?? (m.km2 <= CITY ? near(mid(m)) : undefined);
    if (!n || unreadable(n)) continue;
    m.alt = [...new Set([m.name, ...(m.alt ?? '').split('|')])].filter((x) => x && x !== n).join('|'); m.name = n; c++;
    const k = core(n), whole = (known.get(k) ?? []).find((o) => km(mid(o), mid(m)) < 25);
    if (whole) { m.as = whole; whole.box = [Math.min(whole.box[0], m.box[0]), Math.min(whole.box[1], m.box[1]), Math.max(whole.box[2], m.box[2]), Math.max(whole.box[3], m.box[3])]; } else put(known, k, m);
  }
  return c;
}

/**
 * Guarda, en Portugal, tiene su contorno y, alrededor, el de su concejo, que se llama igual: con dos fichas, «farmacias en Guarda»
 * daba las de una sola. Mismo nombre (o el de allí: Matosiños es Matosinhos), misma región y uno dentro del recuadro del otro: es el
 * mismo municipio. Devuelve cuántos sobran.
 * `upper`: las divisiones mayores, si es ahí donde cae lo que queda fuera de los municipios (el emirato de Dubái); solo con el nombre
 * igual del todo, que el condado de Orange no es la ciudad de Orange. Ni la provincia de Tata, con 26.000 km², es Tata.
 */
export function joinTwins(munis: Muni[], upper: Muni[] = []): number {
  const by = new Map<string, Muni[]>();
  // La ciudad, si la hay, da el nombre y el punto; si no, el más grande
  const big = new Set(upper.filter((m) => !munis.includes(m))), vast = (a: Muni, b: Muni) => Math.max(a.km2, b.km2) > 8000 && Math.min(a.km2, b.km2) < Math.max(a.km2, b.km2) / 20;
  for (const m of [...munis, ...big].sort((a, b) => (b.pop ?? 0) - (a.pop ?? 0) || b.km2 - a.km2)) if (!m.as) for (const k of new Set([m.name, ...(m.alt ?? '').split('|')].filter(Boolean).map(core))) put(by, k, m);
  let n = 0;
  const centre = (m: Muni): LngLat => m.at ?? [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2], has = (b: Muni['box'], p: LngLat) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
  for (const l of by.values()) for (let i = 1; i < l.length; i++) {
    const m = l[i], whole = l.slice(0, i).find((o) => !o.as && (o.region === m.region || !o.region || !m.region) && km(centre(o), centre(m)) < 60 && ((!big.has(o) && !big.has(m) && !WIDE.test(fold(o.name)) && !WIDE.test(fold(m.name))) || fold(o.name) === fold(m.name)) && !vast(o, m) && (has(o.box, centre(m)) || has(m.box, centre(o))));
    if (m.as || !whole) continue;
    m.as = whole; n++;
    whole.box = [Math.min(whole.box[0], m.box[0]), Math.min(whole.box[1], m.box[1]), Math.max(whole.box[2], m.box[2]), Math.max(whole.box[3], m.box[3])];
  }
  return n;
}

/** Lo más conocido del mundo solo trae el país: «París, Francia» dice más que «Francia». Devuelve cuántos han cambiado. */
export function cityOfFamous(places: { at: LngLat; town?: string }[]): number {
  const near = townNear();
  let n = 0;
  for (const p of places) { if (p.town?.includes(',')) continue; const t = near(p.at); if (t && t !== p.town) { p.town = p.town ? `${t}, ${p.town}` : t; n++; } }
  return n;
}
/** La población conocida de al lado de un punto, en cualquier país. */
export function townNear(): (p: LngLat) => string | undefined {
  townsOf('ES');
  const g = new Map<string, number[]>(), { n, x, y, p: pop, l } = gaz!;
  for (let i = 0; i < n.length; i++) if (!GROUP.test(fold(n[i].split('|')[0])) && !NOTOWN.test(fold(n[i].split('|')[0]))) { const k = `${Math.floor(x[i] / 250)},${Math.floor(y[i] / 250)}`; (g.get(k) ?? g.set(k, []).get(k)!).push(i); }
  return (at) => {
    let best = -1, score = 0;
    const X = Math.floor(at[0] * 4), Y = Math.floor(at[1] * 4);
    for (let a = X - 2; a <= X + 2; a++) for (let b = Y - 1; b <= Y + 1; b++) for (const i of g.get(`${a},${b}`) ?? []) {
      const d = km(at, [x[i] / 1000, y[i] / 1000]), size = 3 + Math.sqrt((pop[i] * 1000) / 3000 / Math.PI);
      // Dentro de lo que ocupa una ciudad manda la más conocida (el Louvre está en París, no en Levallois)
      if (d > size) continue;
      const s = (1 + l[i]) / (1 + d / size);
      if (s > score) { score = s; best = i; }
    }
    return best < 0 ? undefined : n[best].split('|')[0];
  };
}
