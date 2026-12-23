/**
 * Live Places, fusión y fiabilidad. Junta el mismo sitio visto por varias fuentes, decide si está abierto,
 * cerrado o en duda, y calcula una fiabilidad 0-100. Reglas en docs/live-places.md.
 */
import { SRC, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { layersOf, tagsOf } from '../../web/src/atlas/kinds.ts';
import { appCategoryOfPlace } from '../../web/src/search/categories.ts';
import { match, sound, tokens, STOP, type Tokens } from '../../web/src/search/text.ts';
import type { LngLat } from '../../web/src/util/geo.ts';
import type { Ghost } from './leer.ts';

const R = Math.PI / 180;
export const meters = (a: LngLat, b: LngLat) => Math.hypot((b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * R), b[1] - a[1]) * 111320;

export class Grid<T extends { at: LngLat }> {
  private m = new Map<number, T[]>();
  private s = 0.0025; // unos 280 m de alto
  private k = (x: number, y: number) => x * 200003 + y;
  add(p: T) { const k = this.k(Math.floor(p.at[0] / this.s), Math.floor(p.at[1] / this.s)); const l = this.m.get(k); if (l) l.push(p); else this.m.set(k, [p]); }
  *near(at: LngLat, r: number): Generator<[T, number]> {
    const ny = Math.ceil(r / (this.s * 111320)), nx = Math.ceil(r / (this.s * 111320 * Math.max(0.2, Math.cos(at[1] * R)))), x = Math.floor(at[0] / this.s), y = Math.floor(at[1] / this.s);
    for (let i = -nx; i <= nx; i++) for (let j = -ny; j <= ny; j++) for (const p of this.m.get(this.k(x + i, y + j)) ?? []) { const d = meters(at, p.at); if (d <= r) yield [p, d]; }
  }
}

/** Palabras que no distinguen a un negocio de otro («Farmacia», «Bar», «S.L.»). */
const GENERIC = new Set(['farmacia', 'bar', 'restaurante', 'cafeteria', 'cafe', 'hotel', 'hostal', 'tienda', 'taller', 'talleres', 'clinica', 'dental', 'centro', 'supermercado', 'panaderia', 'peluqueria', 'estanco', 'banco', 'cajero', 'gasolinera', 'estacion', 'servicio', 'parking', 'iglesia', 'parroquia', 'colegio', 'ceip', 'ies', 'sl', 'sa', 'slu', 'sll', 'cb', 'scoop', 'the', 'casa', 'grupo', 'pizzeria', 'cerveceria', 'meson', 'restaurant', 'shop', 'store', 'pharmacie', 'pharmacy', 'eglise', 'hotel']);
interface W extends AtlasPlace { tk?: Tokens; pre?: string[]; app?: string; ids?: string[]; conf?: number; closed?: 'cerrado' | 'temporal'; weak?: boolean; groups?: Set<string>; ghost?: number; ovDate?: number; osmDate?: number }
export type Work = W;
const tk = (p: W) => (p.tk ??= tokens(p.name.replace(/[,;(].*$/, '')));
/** ¿Se llaman igual? 0-1. Una sola palabra genérica en común no basta. */
export function sameName(a: W, b: W): number {
  if (!a.name || !b.name) return 0;
  const A = tk(a), B = tk(b);
  // Descarte rápido: del nombre más corto tienen que sonar igual al principio más de la mitad de las palabras
  const pa = (a.pre ??= A.key.map((w) => sound(w).slice(0, 2))), pb = (b.pre ??= B.key.map((w) => sound(w).slice(0, 2))), [S, L] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
  let hit = 0;
  for (const x of S) if (L.includes(x)) hit++;
  if (hit < S.length * 0.5) return 0;
  if (a.name === b.name) return A.key.every((w) => GENERIC.has(w)) && A.key.length < 2 ? 0.6 : 1;
  const m1 = match({ ...A, open: undefined }, B.all), m2 = match({ ...B, open: undefined }, A.all);
  const s = Math.max(m1.complete ? m1.score : m1.score * 0.7, m2.complete ? m2.score : m2.score * 0.7);
  const common = A.key.filter((w) => B.key.includes(w));
  if (common.length && common.every((w) => GENERIC.has(w)) && (A.key.length > common.length || B.key.length > common.length)) return Math.min(s, 0.5);
  return s;
}
const digits = (s?: string) => (s ? s.replace(/\D/g, '').slice(-9) : '');
const domain = (s?: string) => (s ? s.toLowerCase().replace(/^www\./, '').split('/')[0] : '');
const SHARED = /facebook|instagram|google|booking|tripadvisor|wikipedia|twitter|youtube|linktr|yelp|just-eat|glovo/;
const UNIQUE = new Set(['pharmacy', 'fuel', 'hospital', 'charge', 'police', 'fire', 'post', 'train', 'bus', 'airport', 'museum', 'market']);
export const appOf = (p: W): string => (p.app ??= p.cat.includes(':') ? osmApp(p) : appCategoryOfPlace(p.cat, p.name) ?? '');
function osmApp(p: AtlasPlace): string {
  const t = tagsOf(p);
  const a = t.amenity, s = t.shop, u = t.tourism;
  return a === 'pharmacy' ? 'pharmacy' : a === 'fuel' ? 'fuel' : a === 'hospital' ? 'hospital' : a === 'clinic' || a === 'doctors' ? 'clinic' : a === 'charging_station' ? 'charge' : a === 'restaurant' ? 'food' : a === 'fast_food' ? 'fastfood' : a === 'cafe' ? 'cafe' : a === 'bar' || a === 'pub' ? 'bar' : a === 'bank' ? 'bank' : a === 'atm' ? 'atm' : a === 'parking' ? 'parking' : a === 'police' ? 'police' : a === 'fire_station' ? 'fire' : a === 'post_office' ? 'post' : a === 'school' || a === 'university' || a === 'college' ? 'school' : a === 'townhall' ? 'townhall' : a === 'car_wash' ? 'carwash' : a === 'car_rental' ? 'rental'
    : s === 'supermarket' || s === 'convenience' ? 'market' : s === 'bakery' ? 'bakery' : s === 'mall' ? 'mall' : s === 'car_repair' || s === 'tyres' ? 'repair' : s === 'laundry' || s === 'dry_cleaning' ? 'laundry'
    : u && /^(hotel|hostel|guest_house|motel|apartment|chalet)$/.test(u) ? 'hotel' : u === 'camp_site' || u === 'caravan_site' ? 'camping' : u === 'museum' ? 'museum' : u === 'viewpoint' ? 'viewpoint' : p.cat === 'railway:station' ? 'train' : a === 'bus_station' ? 'bus' : p.cat === 'aeroway:aerodrome' ? 'airport' : p.cat === 'sport:karting' ? 'karting' : t.leisure && /sports|fitness|stadium|swimming/.test(t.leisure) ? 'sport' : t.historic ? 'sights' : '';
}

/** ¿Es el mismo sitio? */
function same(a: W, b: W, d: number): boolean {
  const n = sameName(a, b), A = appOf(a), B = appOf(b), cat = !!A && A === B;
  if (n >= 0.85 && d <= 150) return true;
  if (n >= 0.6 && d <= (cat ? 90 : 45)) return true;
  if (cat && UNIQUE.has(A) && d <= 35) return true;
  const ph = digits(a.phone), w = domain(a.web);
  if (ph.length >= 8 && ph === digits(b.phone) && d <= 300 && n >= 0.35) return true;
  return !!w && !SHARED.test(w) && w === domain(b.web) && d <= 120 && n >= 0.35;
}

/**
 * Índice para encontrar con quién comparar un sitio sin mirar a todos los vecinos: en el centro de una ciudad
 * hay miles a 300 metros. Solo pueden ser el mismo los que comparten el principio (al oído) de una palabra que
 * distinga, el teléfono, la web o, si es de los que no hay dos juntos (una farmacia), el tipo.
 */
class Index {
  // Repartido en varios Map: uno solo no admite más de 16,7 millones de claves, y Francia las pasa
  private ms = Array.from({ length: 16 }, () => new Map<string, W[]>());
  private s = 0.0025;
  private at(k: string) { return this.ms[(k.charCodeAt(k.length >> 1) * 7 + k.charCodeAt((k.length >> 1) - 1)) & 15]; }
  private get(k: string) { return this.at(k).get(k); }
  private put(k: string, p: W) { const m = this.at(k), l = m.get(k); if (l) l.push(p); else m.set(k, [p]); }
  private words(p: W): string[] {
    const k = tk(p).key.filter((w) => w.length > 1), good = k.filter((w) => !GENERIC.has(w));
    return [...new Set((good.length ? good : k).map((w) => (good.length ? '' : '*') + sound(w).slice(0, 3)))];
  }
  add(p: W) {
    const x = Math.floor(p.at[0] / this.s), y = Math.floor(p.at[1] / this.s), c = `${x},${y}`;
    if (p.name) for (const w of this.words(p)) this.put(`${c}n${w}`, p);
    const a = appOf(p), ph = digits(p.phone), d = domain(p.web);
    if (a && UNIQUE.has(a)) this.put(`${c}c${a}`, p);
    if (ph.length >= 8) this.put('t' + ph, p);
    if (d && !SHARED.test(d)) this.put(`${c}w${d}`, p);
  }
  near(p: W): Map<W, number> {
    const out = new Map<W, number>(), x = Math.floor(p.at[0] / this.s), y = Math.floor(p.at[1] / this.s), nx = Math.ceil(150 / (this.s * 111320 * Math.max(0.2, Math.cos(p.at[1] * R))));
    const ws = p.name ? this.words(p) : [], a = appOf(p), u = a && UNIQUE.has(a) ? a : '', ph = digits(p.phone), d = domain(p.web), dom = d && !SHARED.test(d) ? d : '';
    const take = (l: W[] | undefined, max: number) => { if (l) for (const o of l) if (!out.has(o)) { const q = meters(p.at, o.at); if (q <= max) out.set(o, q); } };
    for (let i = -nx; i <= nx; i++) for (let j = -1; j <= 1; j++) {
      const c = `${x + i},${y + j}`;
      for (const w of ws) take(this.get(`${c}n${w}`), 150);
      if (u) take(this.get(`${c}c${u}`), 35);
      if (dom) take(this.get(`${c}w${dom}`), 120);
    }
    if (ph.length >= 8) take(this.get('t' + ph), 300);
    return out;
  }
}

/** Junta `b` en `a` (a manda): se completan los huecos y se suman las fuentes. */
function absorb(a: W, b: W) {
  a.ids = [...(a.ids ?? [a.id]), ...(b.ids ?? [b.id])];
  a.groups = new Set([...(a.groups ?? []), ...(b.groups ?? [])]);
  a.src |= b.src;
  a.conf = Math.max(a.conf ?? 0, b.conf ?? 0) || undefined;
  if (b.closed && (!a.closed || (a.weak && !b.weak)) && (b.ovDate ?? 0) >= (a.ovDate ?? 0)) { a.closed = b.closed; a.weak = b.weak; }
  a.ovDate = Math.max(a.ovDate ?? 0, b.ovDate ?? 0);
  a.osmDate = Math.max(a.osmDate ?? 0, b.osmDate ?? 0);
  a.date = Math.max(a.date, b.date);
  for (const k of ['addr', 'pc', 'town', 'phone', 'web', 'brand', 'hours', 'wd'] as const) if (!a[k] && b[k]) (a as any)[k] = b[k];
  // El otro nombre también se busca, si aporta alguna palabra
  if (b.name && b.name !== a.name && tk(b).key.some((w) => !tk(a).all.includes(w))) a.alt = [a.alt, b.name].filter(Boolean).join('|').slice(0, 200);
  if (!a.name && b.name) { a.name = b.name; a.tk = undefined; a.pre = undefined; }
}

export interface FusionStats { osm: number; overture: number; unidos: number; repetidos: number; cerradosOsm: number; reaperturas: number }
/** Une OpenStreetMap, Overture y las fuentes oficiales. `now`: AAAAMM de la generación. */
export function fuse(osm: W[], over: W[], official: W[], ghosts: Ghost[], now: number): { places: W[]; stats: FusionStats } {
  const stats: FusionStats = { osm: osm.length, overture: over.length, unidos: 0, repetidos: 0, cerradosOsm: 0, reaperturas: 0 };
  const ix = new Index(), out: W[] = [];
  for (const p of osm) { p.groups = new Set(['osm']); p.osmDate = p.date; ix.add(p); out.push(p); }
  const sources: [W[], string][] = [[official, 'oficial'], [over.sort((a, b) => (b.conf ?? 0) - (a.conf ?? 0)), 'overture']];
  for (const [list, group] of sources)
    for (const p of list) {
      p.groups = new Set([group]);
      if (group === 'overture') p.ovDate = p.date;
      let best: W | null = null, bd = 1e9;
      for (const [o, d] of ix.near(p)) if (d < bd && same(p, o, d)) { best = o; bd = d; }
      if (best) {
        stats[best.groups!.has(group) ? 'repetidos' : 'unidos']++;
        absorb(best, p);
      } else { ix.add(p); out.push(p); }
    }
  // Lo que OpenStreetMap dice que cerró
  const g = new Grid<W>();
  if (ghosts.length) for (const p of out) if (!p.groups!.has('osm')) g.add(p);
  for (const gh of ghosts)
    for (const [o, d] of g.near(gh.at, 60)) {
      if (o.groups!.has('osm') || sameName(o, { name: gh.name } as W) < 0.8) continue;
      // Las fechas de Overture son las de la remesa de cada proveedor, no las de una visita: si alguien ha
      // pasado por allí y ha apuntado en OpenStreetMap que cerró en los últimos tres años, eso pesa más
      if (months(gh.date, now) <= 36) { o.closed = 'cerrado'; o.weak = false; stats.cerradosOsm++; }
      o.ghost = gh.date;
      void d;
    }
  for (const p of out) score(p, now);
  return { places: out, stats };
}

const SETS = new Map<string, Set<string>>();
/** Un lugar ya fundido, sin lo que solo servía para compararlo: en un país grande son varios gigas. */
export function slim(p: W) {
  p.tk = p.pre = undefined;
  const k = [...p.groups!].sort().join();
  let s = SETS.get(k);
  if (!s) SETS.set(k, (s = new Set(p.groups)));
  p.groups = s;
}

/** Meses entre dos AAAAMM. */
export const months = (a: number, b: number) => (Math.floor(b / 100) - Math.floor(a / 100)) * 12 + (b % 100) - (a % 100);
/** Negocios que abren y cierran; lo demás (monumentos, pueblos, hospitales) apenas cambia. */
const STABLE = /^(place|natural|historic|waterway|geological|building|landuse|aeroway|railway|man_made):|amenity:(place_of_worship|townhall|hospital|police|fire_station|school|university|library|theatre)|tourism:(museum|attraction|viewpoint|artwork)/;

/**
 * Fiabilidad: probabilidad de que el sitio exista tal como se describe, juntando pruebas independientes
 * (1 − Π(1 − w)). OpenStreetMap pesa según lo reciente de su última edición; Overture, según su propia
 * confianza; un registro oficial, 0,85.
 */
export function score(p: W, now: number) {
  const G = p.groups!, stable = STABLE.test(p.cat);
  let miss = 1;
  if (G.has('osm')) {
    const m = p.osmDate ? months(p.osmDate, now) : 60;
    miss *= 1 - (stable ? 0.85 : m <= 12 ? 0.75 : m <= 36 ? 0.68 : m <= 72 ? 0.55 : 0.42);
  }
  // Un registro mercantil (BrightQuery) da el domicilio de la empresa, que muchas veces no es un local abierto
  const legal = !(p.src & ~(SRC.brightquery | SRC.osm | SRC.oficial | SRC.wikidata));
  if (G.has('overture')) miss *= 1 - Math.min(0.9, (p.conf ?? 0.5) * (p.src & SRC.alltheplaces ? 0.9 : legal ? 0.45 : 0.72));
  if (G.has('oficial')) miss *= 1 - 0.85;
  let q = 1 - miss;
  const active = G.has('osm') || G.has('oficial'), groups = G.size;
  const age = p.date ? months(p.date, now) : 99;
  if (p.closed === 'cerrado') {
    // OpenStreetMap o un registro lo dan por abierto con datos más recientes: hay contradicción
    const fresher = active && Math.max(p.osmDate ?? 0, G.has('oficial') ? now : 0) > (p.ovDate ?? 0);
    if (active && (p.weak || fresher || months(p.osmDate ?? 0, now) <= 12)) { p.state = 'contradictorio'; q *= p.weak ? 0.8 : 0.55; }
    else { p.state = 'cerrado'; q *= 0.5; }
  } else if (p.closed === 'temporal') { p.state = 'temporal'; q *= 0.7; }
  else if (p.ghost && !active) { p.state = 'contradictorio'; q *= 0.6; }
  else if (G.has('oficial') || (groups >= 2 && (stable || age <= 36))) p.state = 'confirmado';
  else if (!stable && !G.has('overture') && age > 60) { p.state = 'antiguo'; q *= 0.8; }
  else p.state = stable && G.has('osm') ? 'confirmado' : 'unico';
  p.q = Math.max(1, Math.min(99, Math.round(q * 100)));
}
export { STOP };
export const layersFor = (p: AtlasPlace) => layersOf(p.cat, p.name, p.tags ?? {});

/**
 * Registros oficiales sin coordenadas: confirman un sitio ya conocido del mismo municipio (mismo teléfono, o
 * el mismo nombre y tipo). Lo que no se encuentra se cuenta, pero no se le inventa una posición.
 */
export function confirmOfficial(places: W[], official: W[], now: number): { confirmados: number; sinSitio: number; porTipo: Record<string, [number, number]> } {
  const fold = (s?: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const phone = new Map<string, W[]>(), town = new Map<string, W[]>(), towns = new Set(official.map((p) => fold(p.town)));
  for (const p of places) {
    const t = fold(p.town);
    if (!towns.has(t)) continue;
    const ph = digits(p.phone);
    if (ph.length === 9) (phone.get(ph) ?? phone.set(ph, []).get(ph)!).push(p);
    for (const w of new Set(tk(p).key)) { const k = t + '|' + w; (town.get(k) ?? town.set(k, []).get(k)!).push(p); }
  }
  const porTipo: Record<string, [number, number]> = {};
  let ok = 0;
  for (const o of official) {
    const t = fold(o.town), A = appOf(o), s = (porTipo[o.cat] ??= [0, 0]);
    s[1]++;
    let hit = digits(o.phone).length === 9 ? phone.get(digits(o.phone))?.find((p) => sameName(o, p) >= 0.35) : undefined;
    if (!hit) {
      const ks = [...new Set(tk(o).key)].map((w) => town.get(t + '|' + w) ?? []).filter((l) => l.length).sort((a, b) => a.length - b.length);
      const c = (ks[0] ?? []).slice(0, 400).map((p) => [p, sameName(o, p)] as const).filter(([, n]) => n >= 0.85).sort((a, b) => b[1] - a[1] || Number(appOf(b[0]) === A) - Number(appOf(a[0]) === A));
      // Dos sitios distintos con el mismo nombre en el municipio: no se sabe cuál es
      const best = c.filter(([, n]) => n === c[0][1]);
      if (best.length === 1 || best.some(([p]) => appOf(p) === A)) hit = (best.find(([p]) => appOf(p) === A) ?? best[0])?.[0];
    }
    if (!hit) continue;
    s[0]++; ok++;
    const { at: _a, ...rest } = o;
    void _a;
    hit.groups = new Set([...(hit.groups ?? []), 'oficial']);
    hit.src |= SRC.oficial;
    for (const k of ['addr', 'pc', 'phone', 'web'] as const) if (!hit[k] && rest[k]) (hit as any)[k] = rest[k];
    if (rest.tags) hit.tags = { ...rest.tags, ...(hit.tags ?? {}) };
    score(hit, now);
  }
  return { confirmados: ok, sinSitio: official.length - ok, porTipo };
}

export interface WdRow { q: string; l: number; x: number; y: number; n: string; alt?: string[]; d?: string; w?: string; a?: string; k: string; c: string; h?: string[]; img?: string }
export const impOf = (links: number) => Math.min(1, Math.log10(1 + links) / 2.1);
/** Wikidata: completa lo que ya hay (importancia, foto, descripción, protección) y añade lo que falta. */
export function addWikidata(places: W[], rows: WdRow[]): { completados: number; nuevos: number } {
  const byId = new Map<string, W[]>(), g = new Grid<W>();
  for (const p of places) {
    if (p.wd) (byId.get(p.wd) ?? byId.set(p.wd, []).get(p.wd)!).push(p);
    if (TOURISTIC.test(p.cat) || layersFor(p).includes('turismo')) g.add(p);
  }
  let done = 0, added = 0;
  const put = (p: W, r: WdRow) => {
    p.imp = Math.max(p.imp ?? 0, impOf(r.l), r.h ? 0.12 : 0, r.img ? 0.05 : 0);
    p.wd = r.q; p.src |= SRC.wikidata;
    const t: Record<string, string> = { ...(p.tags ?? {}) };
    if (r.img && !t.image) t.image = r.img;
    if (r.a && !t.wikipedia) t.wikipedia = r.a;
    if (r.d && !t.description) t.description = r.d;
    if (r.h && !t.heritage) t.heritage = r.h.includes('Q23712') ? 'bic' : r.h.includes('Q9259') ? 'unesco' : 'si';
    t.visita = r.k;
    p.tags = t;
    if (r.w && !p.web) p.web = r.w.replace(/^https?:\/\//i, '').replace(/\/$/, '');
    const more = (r.alt ?? []).concat(r.n).filter((x) => x !== p.name && !(p.alt ?? '').includes(x));
    if (more.length) p.alt = [p.alt, ...more].filter(Boolean).join('|').slice(0, 200);
  };
  for (const r of rows) {
    const mine = byId.get(r.q);
    if (mine) {
      // Varias partes del mismo monumento llevan su Wikidata: se queda con la que se llama igual
      const best = mine.length === 1 ? mine[0] : mine.sort((a, b) => sameName(b, { name: r.n } as W) - sameName(a, { name: r.n } as W))[0];
      put(best, r); done++; continue;
    }
    let hit: W | null = null, bd = 1e9;
    for (const [p, d] of g.near([r.x, r.y], 250)) if (d < bd && !p.wd && Math.max(sameName(p, { name: r.n } as W), ...(r.alt ?? []).map((x) => sameName(p, { name: x } as W))) >= 0.85) { hit = p; bd = d; }
    if (hit) { put(hit, r); done++; continue; }
    // Edificios y estructuras sin más clase: ni carreteras, ni estadios, ni presas, ni oficinas
    if (r.k === 'otro' && (PLAIN.test(`${r.n} ${r.d ?? ''}`) || !(r.h || r.img))) continue;
    const p: W = { id: 'q' + r.q.slice(1), name: r.n, at: [r.x, r.y], cat: r.c, q: 60 + Math.min(30, r.l), state: 'confirmado', date: 0, src: SRC.wikidata, groups: new Set(['wikidata']) };
    put(p, r); places.push(p); added++;
  }
  return { completados: done, nuevos: added };
}
const PLAIN = /\b(ruta europea|autopista|autov[ií]a|carretera|highway|motorway|autobahn|autostrada|route|road|stade|stadium|stadion|estadio|estadi|[eé]cluse|barrage|staustufe|presa|embalse|dam|power (station|plant)|central (nuclear|t[eé]rmica|hidro)|hospital|universi|colegio|school|instituto|estaci[oó]n|station|gare|bahnhof|aeropuerto|airport|centro comercial|oficinas|office|empresa|company|t[uú]nel|tunnel|metro)\b/i;
const TOURISTIC = /^(tourism|historic|natural|leisure|waterway|geological|building|man_made|place|landuse|railway|craft):|amenity:(place_of_worship|theatre|library|arts_centre|marketplace|fountain|monastery)/;
