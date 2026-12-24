/**
 * Qué municipio le toca a cada punto, en cualquier país. Overture da contornos por niveles (region, county, localadmin,
 * locality), pero «el municipio» no es siempre el mismo nivel: en España es locality, y entre ellos hay medio millar de
 * comarcas; en Alemania o Polonia también son locality los barrios; Viena, Praga o Zagreb son county o region. Con «el más
 * pequeño» Berlín era Mitte, y con «el último usado» Alicante era su comarca. Se decide con las poblaciones que la app ya
 * conoce (web/public/ciudades.json): el contorno que lleva el nombre de la ciudad y la contiene es la ciudad.
 */
import fs from 'node:fs';
import type { MuniRow } from '../../web/src/atlas/format.ts';
import { fold } from '../../web/src/search/text.ts';
import type { LngLat } from '../../web/src/util/geo.ts';
import { lines } from './leer.ts';

export interface Muni { id: number; name: string; alt?: string; region: string; box: [number, number, number, number]; rings: LngLat[][]; /** km², a grandes rasgos */ km2: number; level: string }
export interface Town { names: string[]; label: string; at: LngLat; pop: number }

export const inRings = (rings: LngLat[][], [x, y]: LngLat) => {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
const inside = (m: Muni, p: LngLat) => p[0] >= m.box[0] && p[0] <= m.box[2] && p[1] >= m.box[1] && p[1] <= m.box[3] && inRings(m.rings, p);

/** Agrupaciones de municipios que Overture mezcla con ellos: solo valen donde no hay otro contorno. */
const GROUP = /\b(comarca|metropolitana?|mancomunidad|mancomunitat|campina|campiña|area|agglomeration|region metropolitana)\b/;
/** Lo que se le pone delante o detrás al nombre de una ciudad en los nombres oficiales. */
const HEAD = /^(ciudad autonoma|ciudad|municipio|municipalidad|municipality|city and county|city|comuna|commune|comune|partido|distrito capital|distrito|departamento|prefectura|concelho|stadt|landeshauptstadt|hansestadt|kreisfreie stadt|grad|opstina|obcina|obec|hlavni mesto|gmina|miasto|bashkia|komuna|provincia|capital|gran)( (de la|de el|del|de|of the|of|e|i|d) | )/;
const TAIL = / (kommun|kommune|municipality|city|shi|belediyesi|ilcesi|savivaldybe|novads|valstspilseta|pilseta|kaupunki|stadt|district|kreisfreie stadt|metropolitan municipality|local municipality|municipality city|urban)$/;
export const core = (s: string) => { let t = fold(s); if (HEAD.test(t) && t.replace(HEAD, '').length > 1) t = t.replace(HEAD, ''); return t.replace(TAIL, '').trim(); };
const coresOf = (n: string) => [n, ...n.split(/\s*\/\s*|\s+-\s+/)].map(core).filter((x) => x.length > 1);

let gaz: { n: string[]; x: number[]; y: number[]; cc: string[]; p: number[] } | null = null;
/** Poblaciones conocidas de un país: las de 15.000 habitantes o más y, en España, todos los municipios. */
export function townsOf(cc: string): Town[] {
  if (!gaz) { const c = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')); gaz = { n: c.n, x: c.x, y: c.y, cc: c.c.split(' '), p: c.p }; }
  const out: Town[] = [];
  for (let i = 0; i < gaz.n.length; i++) if (gaz.cc[i] === cc) { const l = gaz.n[i].split('|'); out.push({ names: [...new Set(l.flatMap(coresOf))], label: l[0], at: [gaz.x[i] / 1000, gaz.y[i] / 1000], pop: gaz.p[i] * 1000 }); }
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
  if (cc === 'AD') return by.region;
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

/** Hasta qué tamaño se acepta como ciudad un contorno que no es del nivel municipal: Berlín tiene 891 km²; Bangkok, 1.569. */
const CITY = 1650;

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
    if (!rings.length || !r.n) continue;
    const box: Muni['box'] = [180, 90, -180, -90];
    let sum = 0;
    for (const ring of rings) { let a = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [x, y] = ring[i]; a += (ring[j][0] + x) * (ring[j][1] - y); box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); } sum += Math.abs(a / 2); }
    // «Santiago» y «Vitoria» son Santiago de Compostela y Vitoria-Gasteiz: si el oficial lo completa, el oficial
    const long = r.n0 && r.n0.length > r.n.length && r.n0.startsWith(r.n) && /^( de | del |-)/.test(r.n0.slice(r.n.length)), name: string = long ? r.n0 : r.n, alt: string = long ? r.n : r.n0;
    by[r.k].push({ id: ++id, name, alt: alt && alt !== name ? alt : undefined, region: r.r ?? '', box, rings, km2: sum * 12_365 * Math.cos((((box[1] + box[3]) / 2) * Math.PI) / 180), level: r.k });
    if (r.k === 'region') regions.set(r.r, r.n);
  }
  const base = level(cc, by), inBase = new Set(base), all = [...by.locality, ...by.localadmin, ...by.county, ...by.region];
  const counties = base.some((m) => m.level === 'county' || m.level === 'region') || by.county.length < 2 ? by.region : by.county;

  // Ciudades por su nombre
  const named = new Map<string, Muni[]>();
  for (const m of all) if (!GROUP.test(fold(m.name))) for (const c of new Set([m.name, m.alt ?? ''].filter(Boolean).flatMap(coresOf))) (named.get(c) ?? named.set(c, []).get(c)!).push(m);
  const city = new Map<Muni, Town>();
  for (const t of [...towns].sort((a, b) => b.pop - a.pop)) {
    if (GROUP.test(fold(t.label))) continue;
    const c = [...new Set(t.names.flatMap((n) => named.get(n) ?? []))].filter((m) => (inBase.has(m) || m.km2 <= CITY) && inside(m, t.at)).sort((a, b) => a.km2 - b.km2)[0];
    if (c && !city.has(c)) city.set(c, t);
  }
  // Un distrito con nombre de población (Žižkov, Mitte) dentro de una ciudad mayor es parte de ella
  const list = [...city].sort((a, b) => b[0].km2 - a[0].km2);
  for (const [m, t] of list) if (list.some(([d, u]) => d !== m && city.has(d) && u.pop > t.pop && d.km2 > m.km2 && inside(d, t.at))) city.delete(m);
  for (const [m, t] of city) {
    const other = [m.name, m.alt].filter((x): x is string => !!x && x !== t.label && core(x) !== core(t.label));
    m.name = t.label; m.alt = other.length ? [...new Set(other)].join('|') : undefined;
  }

  const last = (m: Muni) => (GROUP.test(fold(m.name)) ? 1e7 : 0), findCity = locator([...city.keys()]);
  // Un barrio con contorno propio cuenta como su municipio donde eso es lo normal; en España, al revés, lo de fuera es una comarca
  const findBase = locator(base, (m) => last(m) + (PARTS.has(cc) && m.km2 <= CITY ? 1e6 - m.km2 : m.km2 + (PARTS.has(cc) ? 1e6 : 0)));
  const up = by.county.filter((m) => !inBase.has(m)), out = towns.filter((t) => !findCity(t.at) && !findBase(t.at)), findUp = locator(up.length ? up : by.region.filter((m) => !inBase.has(m)));
  const needUp = out.length > Math.max(2, towns.length * 0.02) && out.filter((t) => findUp(t.at)).length > out.length / 2;
  const find = (p: LngLat) => findCity(p) ?? findBase(p) ?? (needUp ? findUp(p) : null);
  return { munis: [...new Set([...city.keys(), ...base, ...(needUp ? up : [])])], regions, counties, find, cities: city.size };
}

/**
 * Pone a cada lugar su municipio y prepara la tabla del paquete. El nombre del municipio manda sobre la localidad que dice la
 * fuente, salvo en las direcciones de OpenStreetMap (`keep`).
 */
export function assigner<P extends { at: LngLat; muni?: number; town?: string }>(find: (p: LngLat) => Muni | null, counties: Muni[], keep: (p: P) => boolean) {
  const used = new Map<Muni, number>(), findCounty = locator(counties);
  const mid = (m: Muni): LngLat => { const c: LngLat = [(m.box[0] + m.box[2]) / 2, (m.box[1] + m.box[3]) / 2]; return inRings(m.rings, c) ? c : m.rings[0][0]; };
  return {
    put(places: P[]) {
      for (const p of places) {
        const m = find(p.at);
        if (!m) { p.muni = undefined; continue; }
        if (!p.town || !keep(p)) p.town = m.name;
        p.muni = m.id; used.set(m, (used.get(m) ?? 0) + 1);
      }
    },
    rows: (): MuniRow[] => [...used].sort((a, b) => a[0].id - b[0].id).map(([m, n]) => ({ id: m.id, name: m.name, region: findCounty(mid(m))?.name ?? m.region, box: m.box, n, ...(m.alt ? { alt: m.alt } : {}) })),
  };
}
