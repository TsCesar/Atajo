/**
 * En qué país está un punto, sin red (contornos simplificados de Natural Earth, unos 2 km de margen). Lo que esos contornos no
 * traen, islas pequeñas y territorios rodeados por otro país, sale de los límites municipales (islands.gen.ts).
 */
import { landsHere, lang } from '../i18n/index.ts';
import { decodePolyline, pointInPolygon, type BBox, type LngLat } from '../util/geo.ts';
import { ISLES, PLOTS } from './islands.gen.ts';
import { ARCS, BOXES, COUNTRIES } from './world.gen.ts';

/** Tramos ya descodificados. Son 80.000 puntos en todo el mundo: solo se preparan los de los países que se miran. */
const arcs: LngLat[][] = [], arc = (i: number) => (arcs[i] ??= decodePolyline(ARCS[i], 2));
class Part {
  box: BBox;
  private ids: number[];
  private pts?: LngLat[];
  constructor(ids: number[], k: number) { this.ids = ids; this.box = [BOXES[k * 4] / 100, BOXES[k * 4 + 1] / 100, BOXES[k * 4 + 2] / 100, BOXES[k * 4 + 3] / 100]; }
  get ring(): LngLat[] {
    if (this.pts) return this.pts;
    const l = this.ids.flatMap((i) => (i < 0 ? arc(~i).slice().reverse() : arc(i)));
    // Chukotka y Fiyi llegan al antimeridiano y traen su borde escrito como -180: sin esto, Rusia pasaba por Noruega y Fiyi por Australia
    return (this.pts = this.box[0] > 0 && this.box[2] === 180 ? l.map(([x, y]) => [x < 0 ? x + 360 : x, y] as LngLat) : l);
  }
}
interface Country { cc: string; name: string; parts: Part[] }
let list: Country[] | null = null;
/**
 * Los departamentos franceses de ultramar vienen en los contornos como un trozo más de Francia, pero tienen sus mapas y sus lugares
 * aparte: en Guadalupe se buscaba en la Francia de Europa y no salía nada de allí.
 */
/** Territorios que en los contornos van dentro de su país: Francia si no se dice otro. */
const OVERSEAS: [string, string, BBox, string?][] = [['GP', 'Guadalupe', [-62, 15.7, -60.9, 16.7]], ['MQ', 'Martinica', [-61.4, 14.3, -60.7, 15]], ['GF', 'Guayana Francesa', [-55, 2, -51, 6]], ['RE', 'Reunión', [55, -21.5, 56, -20.7]], ['YT', 'Mayotte', [44.9, -13.2, 45.4, -12.5]], ['BQ', 'Caribe Neerlandés', [-68.5, 11.95, -68.1, 12.4], 'NL'], ['BQ', 'Caribe Neerlandés', [-63.35, 17.4, -62.85, 17.75], 'NL']];
function load(): Country[] {
  if (list) return list;
  let k = 0;
  const l = COUNTRIES.map(([cc, name, rs]) => ({ cc, name, parts: rs.map((r) => new Part(r, k++)) }));
  for (const [cc, name, b, of = 'FR'] of OVERSEAS) {
    const own = l.find((c) => c.cc === cc), from = l.find((c) => c.cc === of)!, parts = from.parts.filter((p) => hit(p.box, b));
    if (!parts.length || (own && !OVERSEAS.some(([x, , , o]) => x === cc && o))) continue;
    if (own) own.parts.push(...parts); else l.push({ cc, name, parts });
    from.parts = from.parts.filter((p) => !parts.includes(p));
  }
  return (list = l);
}
// Tokelau son tres atolones que no están en los contornos: su recuadro sale de la lista de islas
let nameOf: Map<string, string> | null = null;
const names = () => (nameOf ??= new Map([...COUNTRIES.map(([cc, n]) => [cc, n] as [string, string]), ...OVERSEAS.map(([cc, n]) => [cc, n] as [string, string]), ['TK', 'Tokelau'], ['HK', 'Hong Kong'], ['MO', 'Macao']]));
let mine: Intl.DisplayNames | null | undefined;
/** El nombre de un país por su código, en el idioma de la interfaz. En español manda la lista de la aplicación («Birmania», no «Myanmar (Birmania)»). */
export function countryName(cc: string): string {
  if (lang !== 'es' && /^[A-Z]{2}$/.test(cc) && cc !== 'ZZ') {
    const own = landsHere(); if (own) return own[cc] ?? names().get(cc) ?? cc;
    if (mine === undefined) try { mine = new Intl.DisplayNames([lang], { type: 'region', fallback: 'none' }); } catch { mine = null; }
    try { const n = mine?.of(cc); if (n) return n; } catch { /* sin nombre */ }
  }
  return names().get(cc) ?? cc;
}
/** Códigos de todos los países y territorios que se conocen por su contorno. */
export const countryCodes = () => [...names().keys()];
const hit = (a: BBox, b: BBox) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/** Ceuta, Melilla, Llívia y Büsingen: pegados a otro país, van por su contorno y antes que nada. */
let cutOut: { cc: string; ring: LngLat[]; box: BBox }[] | null = null;
const plots = () => (cutOut ??= PLOTS.map(([cc, , v]) => { const ring: LngLat[] = []; for (let i = 0; i < v.length; i += 2) ring.push([v[i] / 1000, v[i + 1] / 1000]); const x = ring.map((p) => p[0]), y = ring.map((p) => p[1]); return { cc, ring, box: [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] as BBox }; }));
let isles: { cc: string; box: BBox }[] | null = null;
/** Islas con municipio propio (Capri, Sérifos, Cayo Hueso), por su recuadro; Saba y San Eustaquio no están en ninguna de las dos listas. */
const islands = () => (isles ??= [...ISLES.flatMap(([cc, l]) => l.split(',').map((b) => { const [w, s, dx, dy] = b.split(' ').map((v) => parseInt(v, 36)); return { cc, box: [w / 100, s / 100, (w + dx) / 100, (s + dy) / 100] as BBox }; })), { cc: 'BQ', box: [-63.27, 17.6, -63.2, 17.66] as BBox }, { cc: 'BQ', box: [-63.01, 17.46, -62.93, 17.53] as BBox }]);
const holds = (b: BBox, p: LngLat) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];

/** País que contiene el punto, o null (en el mar). */
export function countryAt(p: LngLat): string | null {
  const plot = plots().find((x) => holds(x.box, p) && pointInPolygon(p, [x.ring]));
  if (plot) return plot.cc;
  for (const c of load()) for (const x of c.parts) if (p[0] >= x.box[0] && p[0] <= x.box[2] && p[1] >= x.box[1] && p[1] <= x.box[3]) {
    // Un anillo dentro de otro (Lesoto en Sudáfrica) es un hueco: se cuentan todos los del país
    if (pointInPolygon(p, c.parts.filter((y) => hit(y.box, x.box)).map((y) => y.ring))) return c.cc;
    break;
  }
  return islands().find((x) => holds(x.box, p))?.cc ?? null;
}
/** Países con tierra en un recuadro, mirando puntos repartidos por él (`n` partes por lado). */
export function countriesIn(b: BBox, n: number): string[] {
  const own = plots().filter((x) => hit(x.box, b)), out = new Set<string>(islands().filter((x) => hit(x.box, b)).map((x) => x.cc)), pts: LngLat[] = [];
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const p: LngLat = [b[0] + ((b[2] - b[0]) * i) / n, b[1] + ((b[3] - b[1]) * j) / n], plot = own.find((x) => holds(x.box, p) && pointInPolygon(p, [x.ring]));
    if (plot) out.add(plot.cc); else pts.push(p);
  }
  for (const c of load()) { const rings = c.parts.filter((x) => hit(x.box, b)).map((x) => x.ring); if (rings.length && !out.has(c.cc) && pts.some((p) => pointInPolygon(p, rings))) out.add(c.cc); }
  return [...out];
}
const cells = new Map<string, string | null>();
/** País y posición de un sitio, para leer su horario (festivos, salida del sol). Se recuerda por zonas de unos 5 km. */
export function whereOf(at: LngLat): { cc?: string; at: LngLat } {
  const k = `${Math.round(at[0] * 20)},${Math.round(at[1] * 20)}`;
  let cc = cells.get(k);
  // En una isla que nadie trae o a pie de playa vale el país más cercano
  if (cc === undefined) { cc = countryAt(at) ?? countriesNear(at, 60000, 1)[0] ?? null; if (cells.size > 2000) cells.clear(); cells.set(k, cc); }
  return { ...(cc ? { cc } : {}), at };
}
/**
 * Países que pueden tener algo a `radius` metros de un punto: primero el que lo contiene y después, los
 * vecinos cuyo borde pasa cerca (de más a menos cercano).
 */
export function countriesNear(p: LngLat, radius: number, max = 3): string[] {
  const k = Math.max(0.05, Math.cos((p[1] * Math.PI) / 180)), r = radius + 4000, dy = r / 111320, dx = dy / k, box: BBox = [p[0] - dx, p[1] - dy, p[0] + dx, p[1] + dy];
  const own = countryAt(p), out: { cc: string; d: number }[] = own ? [{ cc: own, d: -1 }] : [];
  for (const c of load()) {
    if (c.cc === own) continue;
    let best = Infinity;
    for (const x of c.parts) {
      if (!hit(x.box, box)) continue;
      for (let i = 1; i < x.ring.length; i++) {
        // Distancia al tramo, en metros aproximados
        const ax = (x.ring[i - 1][0] - p[0]) * k, ay = x.ring[i - 1][1] - p[1], bx = (x.ring[i][0] - p[0]) * k, by = x.ring[i][1] - p[1], vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / l)) : 0;
        best = Math.min(best, Math.hypot(ax + t * vx, ay + t * vy) * 111320);
      }
    }
    if (best <= r) out.push({ cc: c.cc, d: best });
  }
  for (const x of [...plots(), ...islands()]) {
    if (x.cc === own || !hit(x.box, box)) continue;
    const d = Math.hypot(Math.max(x.box[0] - p[0], 0, p[0] - x.box[2]) * k, Math.max(x.box[1] - p[1], 0, p[1] - x.box[3])) * 111320, had = out.find((o) => o.cc === x.cc);
    if (d > r) continue;
    if (had) had.d = Math.min(had.d, d); else out.push({ cc: x.cc, d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, max).map((x) => x.cc);
}
/** Igual, pero en el mar o en una isla que nadie trae (Donoúsa, Tabarca) dice los más cercanos. */
export function countriesAround(p: LngLat, radius: number, max = 3): string[] {
  for (const r of [radius, 60000, 300000]) { const l = countriesNear(p, r, max); if (l.length) return l; }
  return [];
}
/** Recuadro de un país. */
export function countryBox(cc: string): BBox | null {
  const l = load().find((x) => x.cc === cc)?.parts ?? islands().filter((x) => x.cc === cc);
  return l.length ? l.reduce<BBox>((b, p) => [Math.min(b[0], p.box[0]), Math.min(b[1], p.box[1]), Math.max(b[2], p.box[2]), Math.max(b[3], p.box[3])], [180, 90, -180, -90]) : null;
}
/** Con cualquier alfabeto, no solo el nuestro. */
const wide = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim();
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
let byName: Map<string, string> | null = null;
/** «Portugal», «Reino Unido», «EE. UU.» → código. */
export function countryNamed(name: string): string | null {
  byName ??= new Map([...COUNTRIES.map(([cc, n]) => [fold(n), cc] as [string, string]), ...OVERSEAS.map(([cc, n]) => [fold(n), cc] as [string, string]), ['eeuu', 'US'], ['ee uu', 'US'], ['usa', 'US'], ['inglaterra', 'GB'], ['gran bretana', 'GB'], ['escocia', 'GB'], ['holanda', 'NL'], ['republica checa', 'CZ'], ['emiratos arabes', 'AE'], ['corea', 'KR'], ['turquia', 'TR'], ['costa de marfil', 'CI'], ['birmania', 'MM'], ['myanmar', 'MM'], ['hong kong', 'HK'], ['macao', 'MO'], ['macau', 'MO'], ['guernsey', 'GG'], ['guernesey', 'GG'], ['palestina', 'PS'], ['tokelau', 'TK']]);
  return byName.get(fold(name).replace(/ñ/g, 'n')) ?? byName.get(fold(name)) ?? (lang === 'es' ? null : (own ??= inLanguage(lang)).get(wide(name)) ?? null);
}
let own: Map<string, string> | null = null, abroad: Map<string, string> | null = null;
const tongue = new Map<string, Map<string, string>>();
/** Los nombres de todos los países en un idioma → su código. */
function inLanguage(l: string): Map<string, string> {
  const m = new Map<string, string>(), own = l === lang ? landsHere() : null;
  if (own) { for (const cc of names().keys()) if (own[cc] && !m.has(wide(own[cc]))) m.set(wide(own[cc]), cc); return m; }
  try { const d = new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }); for (const cc of names().keys()) { const n = d.of(cc); if (n && !m.has(wide(n))) m.set(wide(n), cc); } } catch { /* ese idioma no lo tiene el teléfono */ }
  return m;
}
/**
 * Lo mismo dicho en otra lengua: «Germany», «Deutschland», «Ελλάδα». Solo cuando se sabe que es un sitio («restaurants in Germany»): sueltas, muchas son
 * otra cosa (Jordan, Turkey, Chad). En inglés, en los idiomas del teléfono, con el nombre de allí y en la lengua de lo escrito, si se sabe cuál es.
 * «Niemczech», «Испании», «Německu»: donde los nombres se declinan, el que solo cambia al final.
 */
export function countryAbroad(name: string, l?: string, bends = false): string | null {
  if (!abroad) {
    const phone = (globalThis as { __idiomas?: string[] }).__idiomas ?? [];
    abroad = new Map(ALIASES.flatMap(([cc, l]) => l.split('|').map((n): [string, string] => [wide(n), cc])));
    for (const l of new Set(['en', ...phone])) for (const [n, cc] of inLanguage(l)) if (!abroad.has(n)) abroad.set(n, cc);
    for (const cc of names().keys()) try { const l = new Intl.Locale(`und-${cc}`).maximize().language, n = new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }).of(cc); if (n && !abroad.has(wide(n))) abroad.set(wide(n), cc); } catch { /* sin él */ }
  }
  const cc = countryNamed(name) ?? abroad.get(wide(name)); if (cc || !l) return cc ?? null;
  let m = tongue.get(l); if (!m) tongue.set(l, (m = inLanguage(l)));
  const n = wide(name), hit = m.get(n); if (hit || !bends) return hit ?? null;
  let best = 0, at: string | null = null;
  for (const [k, c] of m) { let i = 0; while (i < k.length && k[i] === n[i]) i++; if (i > best && i >= 4 && k.length - i <= 2 && n.length - i <= (i > 4 ? 4 : 2)) { best = i; at = c; } }
  return at;
}
/** Como los llama la gente en otros idiomas y no la lista oficial. */
const ALIASES: [string, string][] = [['GB', 'England|Scotland|Wales|Great Britain|UK|Northern Ireland|Angleterre|Écosse|Pays de Galles|Grande-Bretagne|Schottland|Großbritannien|Inghilterra|Scozia|Gran Bretagna|Inglaterra|Escócia'], ['US', 'USA|America|United States of America|the States|Amerika|États-Unis|Etats Unis'], ['NL', 'Holland|Hollande|Olanda|Holanda'], ['CZ', 'Czech Republic|République tchèque|Tschechische Republik|Repubblica Ceca|República Checa'], ['MM', 'Burma|Birmanie|Birma'], ['AE', 'Emirates|UAE|Dubai|Abu Dhabi'], ['KR', 'Korea|Corée|Corea'], ['CI', 'Ivory Coast|Elfenbeinküste'], ['TR', 'Turkey|Türkiye'], ['MK', 'Macedonia'], ['IE', 'Republic of Ireland'], ['VA', 'Vatican'], ['PS', 'Palestine|Palästina'], ['CV', 'Cape Verde']];
