/**
 * Live Places, fusión y fiabilidad. Junta el mismo sitio visto por varias fuentes, decide si está abierto,
 * cerrado o en duda, y calcula una fiabilidad 0-100. Reglas en docs/live-places.md.
 */
import { SRC, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { layersOf, tagsOf } from '../../web/src/atlas/kinds.ts';
import { aboutTown, unreadable } from '../../web/src/atlas/names.ts';
import { appCategoryOfPlace } from '../../web/src/search/categories.ts';
import { fold, match, sound, tokens, STOP, type Tokens } from '../../web/src/search/text.ts';
import type { LngLat } from '../../web/src/util/geo.ts';
import type { Ghost } from './leer.ts';
import { cut } from './limpieza.ts';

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
interface W extends AtlasPlace { tk?: Tokens; pre?: string[]; app?: string; ids?: string[]; conf?: number; closed?: 'cerrado' | 'temporal'; weak?: boolean; groups?: Set<string>; ghost?: number; /** cuándo dijo un registro público que ese local estaba cerrado */ shut?: number; ovDate?: number; osmDate?: number; /** lo que pesa el registro que lo da de alta, si es de los que tardan en dar de baja */ reg?: number }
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
/** Dos palabras que suenan igual o a las que les falta una letra («Father», «Fathe»). */
const alike = (a: string, b: string) => a === b || sound(a) === sound(b) || (Math.min(a.length, b.length) > 4 && Math.abs(a.length - b.length) <= 1 && (a.startsWith(b) || b.startsWith(a)));
/**
 * ¿Es este el local que un censo da por cerrado? Más exigente que `sameName`: no se da por cerrada la farmacia Lavapiés porque
 * cerrara «La Aduana de Lavapiés». Lo que le sobre a un nombre tiene que ser el oficio o la forma jurídica.
 */
export function sameShop(o: W, name: string, d: number): boolean {
  if (TOPO.test(o.cat) || /^(historic|building|heritage|bridge|man_made|amenity:place_of_worship|tourism:(artwork|attraction|museum|viewpoint))/.test(o.cat)) return false;
  const g = { name } as W, a = tk(o).key, b = tk(g).key;
  if (sameName(o, g) < 0.85) return o.name.toLowerCase() === name.toLowerCase() && d <= 15;
  if (typesClash(a, b)) return false;
  const [s, l] = a.length <= b.length ? [a, b] : [b, a], core = s.filter((w) => !GENERIC.has(w)), own = core.filter((w) => !TYPE.has(w));
  // Un nombre que solo dice el oficio («Alimentación»), o un bar que ahora es una pescadería: solo en la misma puerta
  if (d > 15 && (!own.length || (b.some((w) => TYPE.get(w) === 'comer') && groupOf(appOf(o)) !== 'comer'))) return false;
  // Puerta con puerta basta con que coincida lo que es propio del nombre; más lejos puede ser una sucursal
  if (d <= 20 && own.length > 1) return true;
  if (!o.groups?.has('osm') && (own.length > 1 || (d <= 20 && own[0]?.length >= 5))) return true;
  return core.length > 0 && l.every((x) => ADDS.has(x) || s.some((y) => alike(x, y)));
}
const digits = (s?: string) => (s ? s.replace(/\D/g, '').slice(-9) : '');
const domain = (s?: string) => (s ? s.toLowerCase().replace(/^www\./, '').split('/')[0] : '');
const SHARED = /facebook|instagram|google|booking|tripadvisor|wikipedia|twitter|youtube|linktr|yelp|just-eat|glovo/;
const UNIQUE = new Set(['pharmacy', 'fuel', 'hospital', 'charge', 'police', 'fire', 'post', 'train', 'bus', 'airport']);
export const appOf = (p: W): string => (p.app ??= p.cat.includes(':') ? osmApp(p) : appCategoryOfPlace(p.cat, p.name) ?? '');
function osmApp(p: AtlasPlace): string {
  const t = tagsOf(p);
  const a = t.amenity, s = t.shop, u = t.tourism;
  return a === 'pharmacy' ? 'pharmacy' : a === 'fuel' ? 'fuel' : a === 'hospital' ? 'hospital' : a === 'clinic' || a === 'doctors' ? 'clinic' : a === 'charging_station' ? 'charge' : a === 'restaurant' ? 'food' : a === 'fast_food' ? 'fastfood' : a === 'cafe' ? 'cafe' : a === 'bar' || a === 'pub' ? 'bar' : a === 'bank' ? 'bank' : a === 'atm' ? 'atm' : a === 'parking' ? 'parking' : a === 'police' ? 'police' : a === 'fire_station' ? 'fire' : a === 'post_office' ? 'post' : a === 'school' || a === 'university' || a === 'college' ? 'school' : a === 'townhall' ? 'townhall' : a === 'car_wash' ? 'carwash' : a === 'car_rental' ? 'rental'
    : s === 'supermarket' || s === 'convenience' ? 'market' : s === 'bakery' ? 'bakery' : s === 'mall' ? 'mall' : s === 'car_repair' || s === 'tyres' ? 'repair' : s === 'laundry' || s === 'dry_cleaning' ? 'laundry'
    : u && /^(hotel|hostel|guest_house|motel|apartment|chalet)$/.test(u) ? 'hotel' : u === 'camp_site' || u === 'caravan_site' ? 'camping' : u === 'museum' ? 'museum' : u === 'viewpoint' ? 'viewpoint' : p.cat === 'railway:station' ? 'train' : a === 'bus_station' ? 'bus' : p.cat === 'aeroway:aerodrome' ? 'airport' : p.cat === 'sport:karting' ? 'karting' : t.leisure && /sports|fitness|stadium|swimming/.test(t.leisure) ? 'sport' : t.historic ? 'sights' : '';
}

/** Un pueblo, un paraje o una estación no es el negocio que lleva su nombre («Taxi en Matallana», «Colloto Ropa»). */
const TOPO = /^(place|natural|waterway|landuse|railway|public_transport|aeroway|geological|highway):/;
const TOPO_ADDS = new Set('estacion estacio station gare bahnhof stazione estacao train tren railway ferrocarril adif renfe feve cercanias apeadero halte parada stop autobuses bus metro area servicio aeropuerto airport aerodromo playa beach pico peak monte poligono industrial parque empresarial pueblo municipio town village city barrio de la el'.split(' '));
/** Lo que una fuente añade al nombre sin que sea otro negocio: el oficio, la forma jurídica, «tienda», «oficina»… */
const ADDS = new Set([...GENERIC, ...'clinic centre center tienda local oficina office official oficial sucursal agencia comercio comercial empresa company co ltd limited gmbh spa srl sarl sas lda inc cajero atm automatico concesionario carniceria chacineria charcuteria fruteria pescaderia ferreteria libreria papeleria zapateria calzados joyeria relojeria optica opticas floristeria muebles moda ropa complementos informatica electricidad fontaneria autoescuela inmobiliaria asesoria gestoria abogados abogado seguros construcciones reformas instalaciones transportes viajes estetica belleza barberia peluqueros fisioterapia veterinaria veterinario podologia psicologia academia escuela infantil gimnasio deportes bodega bodegas vinos residencia mayores hospital neumaticos recambios auto autos coches museo galeria cathedral catedral basilica church capilla ermita santuario monasterio convento castillo palacio torre puente teatro cine biblioteca kiosko kiosco boulangerie patisserie tabac coiffure garage boutique bistro brasserie salon boucherie epicerie ristorante trattoria albergo farmacia negozio parrucchiere officina pharmacy surgery dentist takeaway pub inn cafe coffee bakery backerei metzgerei gasthof gasthaus apotheke praxis friseur'.split(' ')]);
/** Junto a un monumento solo se admite de más la palabra que dice qué es: «Tienda Librería de la Alhambra» no es la Alhambra. */
const SIGHT_ADDS = new Set('iglesia parroquia ermita capilla catedral basilica convento monasterio santuario templo mezquita museo palacio castillo alcazar alcazaba torre muralla murallas puente fuente plaza parque jardin jardines teatro monumento ruinas yacimiento edificio casa antiguo antigua real historico historica conjunto monumental oficial official church cathedral chapel castle palace museum tower bridge theatre theater park garden square eglise cathedrale chateau kirche dom schloss chiesa castello igreja castelo'.split(' '));
/** Categorías de Overture que hablan de un lugar y no de un negocio. */
const GEO = /(^|_)(city|town|village|hamlet|locality|municipality|neighbou?rhood|region|district|island|county|geographic|landmark|topic|place|public_plaza|square|area|river|lake|mountain|beach|bay|natural|valley)($|_)/;
/** Tipos que cada fuente llama a su manera y pueden ser el mismo sitio. */
const GROUP: Record<string, string> = { food: 'comer', fastfood: 'comer', cafe: 'comer', bar: 'comer', bakery: 'comer', hospital: 'salud', clinic: 'salud', er: 'salud', hotel: 'dormir', camping: 'dormir', museum: 'ver', sights: 'ver', viewpoint: 'ver', park: 'aire', beach: 'aire', sport: 'deporte', karting: 'deporte', market: 'compra', mall: 'compra', bank: 'banco', atm: 'banco', train: 'viaje', bus: 'viaje', repair: 'coche', carwash: 'coche', rental: 'coche' };
const groupOf = (a: string) => GROUP[a] ?? a;
/** La palabra que dice qué es: si las dos fichas la llevan y no es la misma, no son el mismo sitio («Fonda de San Sebastián» e «Iglesia de San Sebastián»). */
const TYPE = new Map(Object.entries({
  culto: 'iglesia parroquia ermita capilla catedral basilica convento monasterio santuario templo church chapel cathedral eglise kirche chiesa igreja', mezquita: 'mezquita mosque mosquee moschee', dormir: 'hotel hostal pension fonda albergue hostel camping apartamentos apartamento parador posada casa rural bungalows', comer: 'bar restaurante cafeteria cafe meson taberna tapas pizzeria cerveceria asador marisqueria sidreria churreria heladeria restaurant pub bistro brasserie ristorante trattoria',
  farmacia: 'farmacia pharmacy pharmacie apotheke', salud: 'clinica hospital ambulatorio consultorio dental dentista', animales: 'veterinaria veterinario', ensenar: 'colegio instituto escuela academia ceip ies guarderia universidad facultad school ecole', museo: 'museo museum musee', palacio: 'palacio palace palais', castillo: 'castillo castle chateau castell', torre: 'torre tower', muralla: 'muralla murallas', puente: 'puente bridge pont', fuente: 'fuente', plaza: 'plaza square placa praza', parque: 'parque jardin jardines park', teatro: 'teatro theatre', cine: 'cine cinema', biblioteca: 'biblioteca library', coches: 'taller talleres', aparcar: 'parking', gasolina: 'gasolinera', super: 'supermercado', pan: 'panaderia boulangerie bakery', carne: 'carniceria', fruta: 'fruteria', pescado: 'pescaderia', libros: 'libreria', papel: 'papeleria', zapatos: 'zapateria', joyas: 'joyeria', gafas: 'optica', flores: 'floristeria', pelo: 'peluqueria barberia', dinero: 'banco cajero', estanco: 'estanco', loteria: 'loteria administracion', mercado: 'mercado',
}).flatMap(([g, l]) => l.split(' ').map((w) => [w, g] as [string, string])));
function typesClash(a: string[], b: string[]): boolean {
  const x = a.flatMap((w) => TYPE.get(w) ?? []), y = b.flatMap((w) => TYPE.get(w) ?? []);
  return x.length > 0 && y.length > 0 && !x.some((g) => y.includes(g));
}

/** Un pueblo solo se junta con otra ficha del propio pueblo: ni con el negocio que se llama igual ni con la escuela que comparte la web del ayuntamiento. */
const isTown = (p: W) => p.cat.startsWith('place:') || /(^|_)(city|town|village|locality|municipality|neighbou?rhood|region)($|_)/.test(p.cat);
const isGeo = (p: W) => !p.cat || p.cat.includes(':') || GEO.test(p.cat);

/**
 * ¿Es el mismo sitio? 0 si no; si lo es, tanto mayor cuanto más se parecen y más cerca están, para quedarse con el
 * mejor de varios vecinos. Que el nombre de uno contenga el del otro no basta: «Zara» no es «Zara Home», ni «Parking
 * Mercadona» es «Mercadona», ni el pueblo de Matallana es el taxi de Matallana. Un negocio pequeño absorbido por otro
 * desaparece del buscador.
 */
export function same(a: W, b: W, d: number): number {
  const n = sameName(a, b), A = appOf(a), B = appOf(b), cat = !!A && A === B, rate = (x: number) => x + (cat ? 0.25 : 0) - d / 400 + 0.5;
  const ph = digits(a.phone), w = domain(a.web);
  if ((isTown(a) && !isGeo(b)) || (isTown(b) && !isGeo(a))) return 0;
  if (n >= 0.35 && ((ph.length >= 8 && ph === digits(b.phone) && d <= 300) || (w && !SHARED.test(w) && w === domain(b.web) && d <= 120))) return rate(n + 0.6);
  if (cat && UNIQUE.has(A) && d <= 35) return rate(Math.max(0.2, n));
  if (n >= 0.6 && d <= 150) {
    const ka = tk(a).key, kb = tk(b).key, [s, l] = ka.length <= kb.length ? [ka, kb] : [kb, ka], town = [...ka, ...kb].length ? new Set(tokens(`${a.town ?? ''} ${b.town ?? ''}`).key) : new Set<string>();
    if (typesClash(ka, kb)) return 0;
    const extra = l.filter((x) => !s.includes(x)), core = s.filter((x) => !GENERIC.has(x)), topo = TOPO.test(a.cat) || TOPO.test(b.cat);
    if (!cat) {
      if (topo && ((A || B) && groupOf(A) !== groupOf(B) || extra.some((x) => !TOPO_ADDS.has(x)))) return 0;
      if (A && B && groupOf(A) !== groupOf(B) && extra.length) return 0;
    }
    // Los apartamentos o el quiosco de la Plaza Mayor no son la Plaza Mayor
    const sight = SIGHT.test(a.cat) !== SIGHT.test(b.cat);
    if (sight && !cat && extra.some((x) => !SIGHT_ADDS.has(x) && !town.has(x))) return 0;
    // El bar «Alhambra» de la esquina no es la Alhambra
    if (sight && (groupOf(A) === 'comer' || groupOf(B) === 'comer')) return 0;
    if (core.length < 2 && extra.length) {
      // Con una sola palabra que distinga, tiene que ser la misma («Mango» no es «Pérez Manga») y lo demás, relleno
      if (core.length && !l.includes(core[0])) return 0;
      if (extra.some((x) => !ADDS.has(x) && !(topo && TOPO_ADDS.has(x)) && !town.has(x) && !(core.length && x.startsWith(core[0])))) return 0;
    }
    if (n >= 0.85 || d <= (cat ? 90 : 45)) return rate(n);
  }
  return 0;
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
  // Un pueblo o un paraje no tiene teléfono, ni horario, ni cierra
  if (/^(place|natural|waterway):/.test(a.cat)) b = { ...b, phone: undefined, addr: undefined, hours: undefined, closed: undefined, brand: undefined, web: undefined };
  a.groups = new Set([...(a.groups ?? []), ...(b.groups ?? [])]);
  a.src |= b.src;
  a.conf = Math.max(a.conf ?? 0, b.conf ?? 0) || undefined;
  if (b.closed && (!a.closed || (a.weak && !b.weak)) && (b.ovDate ?? 0) >= (a.ovDate ?? 0)) { a.closed = b.closed; a.weak = b.weak; }
  a.ovDate = Math.max(a.ovDate ?? 0, b.ovDate ?? 0);
  a.osmDate = Math.max(a.osmDate ?? 0, b.osmDate ?? 0);
  a.date = Math.max(a.date, b.date);
  for (const k of ['addr', 'pc', 'town', 'phone', 'web', 'brand', 'hours', 'wd'] as const) if (!a[k] && b[k]) (a as any)[k] = b[k];
  // Lo que sabe un registro oficial (protección, categoría, plazas) y no dice el mapa
  if (b.tags && a !== b) a.tags = { ...b.tags, ...(a.tags ?? {}) };
  // El otro nombre también se busca, si aporta alguna palabra
  if (b.name && b.name !== a.name && tk(b).key.some((w) => !tk(a).all.includes(w))) a.alt = cut([a.alt, b.name].filter(Boolean).join('|'), 200);
  if (!a.name && b.name) { a.name = b.name; a.tk = undefined; a.pre = undefined; }
}

const SIGHT = /^(tourism:(attraction|museum|artwork|viewpoint|gallery)|historic:|building:|heritage:|amenity:(place_of_worship|monastery|theatre)|man_made:(tower|bridge|lighthouse)|leisure:(park|garden))/;
/** De dos fichas del mismo monumento manda la que dice mejor qué es. */
const SIGHT_RANK = (c: string) => (/^(amenity:place_of_worship|tourism:museum|historic:|building:)/.test(c) ? 3 : /^(leisure|man_made|amenity)/.test(c) ? 2 : 1);

export interface FusionStats { osm: number; overture: number; unidos: number; repetidos: number; cerradosOsm: number; reaperturas: number }
/** Une OpenStreetMap, Overture y las fuentes oficiales. `now`: AAAAMM de la generación. */
/** `regs`: registros que tardan en dar de baja lo que cierra (Sirene, DENUE). Suman indicios, cada uno con su `conf`, pero no confirman. */
export function fuse(osm: W[], over: W[], official: W[], ghosts: Ghost[], now: number, regs: W[] = []): { places: W[]; stats: FusionStats } {
  const stats: FusionStats = { osm: osm.length, overture: over.length, unidos: 0, repetidos: 0, cerradosOsm: 0, reaperturas: 0 };
  const ix = new Index(), out: W[] = [];
  // Un monumento suele estar dos veces en OpenStreetMap (el edificio y el punto turístico): uno solo, con lo de los dos
  const seenAt = new Map<string, W[]>();
  for (const p of osm) {
    p.groups = new Set(['osm']); p.osmDate = p.date;
    if (p.name.length > 5 && SIGHT.test(p.cat)) {
      const k = p.name.toLowerCase(), l = seenAt.get(k), twin = l?.find((o) => meters(o.at, p.at) <= 90);
      if (twin) { const tags = { ...p.tags, ...twin.tags }; if (SIGHT_RANK(p.cat) > SIGHT_RANK(twin.cat)) { twin.cat = p.cat; twin.app = undefined; } absorb(twin, p); twin.tags = tags; twin.imp = Math.max(twin.imp ?? 0, p.imp ?? 0) || undefined; stats.repetidos++; continue; }
      if (l) l.push(p); else seenAt.set(k, [p]);
    }
    ix.add(p); out.push(p);
  }
  const sources: [W[], string][] = [[official, 'oficial'], [over.sort((a, b) => (b.conf ?? 0) - (a.conf ?? 0)), 'overture'], [regs, 'registro']];
  for (const [list, group] of sources)
    for (const p of list) {
      p.groups = new Set([group]);
      if (group === 'overture') p.ovDate = p.date;
      if (group === 'registro') p.reg = p.conf ?? 0.35;
      let best: W | null = null, bs = 0;
      for (const [o, d] of ix.near(p)) { const x = same(p, o, d); if (x > bs) { best = o; bs = x; } }
      if (best) {
        stats[best.groups!.has(group) ? 'repetidos' : 'unidos']++;
        absorb(best, p);
        if (p.reg) best.reg = Math.max(best.reg ?? 0, p.reg);
      } else { ix.add(p); out.push(p); }
    }
  // Lo que ha cerrado, según OpenStreetMap (que lo deja apuntado) o según un censo municipal
  const census = ghosts.some((x) => x.key === 'oficial'), g = new Grid<W>(), all = census ? new Grid<W>() : g;
  if (ghosts.length) for (const p of out) { if (!p.groups!.has('osm')) g.add(p); if (census && !p.groups!.has('oficial')) all.add(p); }
  for (const gh of ghosts) {
    // El censo es de este mes: también corrige al mapa. Lo que el propio censo tiene abierto con ese nombre no se toca: es otro local
    const now_ = gh.key === 'oficial';
    for (const [o, d] of (now_ ? all : g).near(gh.at, 60)) {
      if (now_ ? !sameShop(o, gh.name, d) : sameName(o, { name: gh.name } as W) < 0.8) continue;
      // Las fechas de Overture son las de la remesa de cada proveedor, no las de una visita: si alguien ha
      // pasado por allí y ha apuntado en OpenStreetMap que cerró en los últimos tres años, eso pesa más
      if (months(gh.date, now) <= 36) { o.closed = 'cerrado'; o.weak = false; if (now_) o.shut = gh.date; stats.cerradosOsm++; }
      o.ghost = gh.date;
    }
  }
  for (const p of out) score(p, now);
  return { places: out, stats };
}

const SIGHTY = (p: W) => SIGHT.test(p.cat) || /museum|castle|monument|historic_site|cathedral|landmark|monastery|palace|^church/.test(p.cat);
const flat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/**
 * El mismo monumento o museo con el punto en otro sitio, o con otro de sus nombres. Un registro oficial pone a veces un museo en
 * el centro del pueblo: el «Museo Casa Botines Gaudí» salía a 315 m de la Casa Botines, que también se llama así. Se juntan los
 * que comparten un nombre entero en el mismo municipio, si no hay un tercero que se llame igual y no son dos fichas distintas
 * de la misma fuente. Manda el punto del mapa; el horario, el del registro.
 */
export function uniteSights(places: W[]): number {
  const gone = new Set<W>();
  for (const l of byTown(places, (p) => !!p.name && p.state !== 'cerrado' && SIGHTY(p))) {
    const by = new Map<string, W[]>(), pairs: [number, W, W][] = [];
    for (const p of l) for (const n of new Set([p.name, ...(p.alt?.split('|') ?? [])].map(flat))) if (n.length > 7 && tokens(n).key.length > 1) put(by, n, p);
    for (const g of by.values()) if (g.length === 2) {
      const [a, b] = rank(g[0]) >= rank(g[1]) ? g : [g[1], g[0]], d = meters(a.at, b.at);
      if (a.src & b.src & SRC.osm || (a.wd && b.wd && a.wd !== b.wd) || a.src === b.src) continue;
      const official = (a.src | b.src) & SRC.oficial, museum = /museum/.test(a.cat) && /museum/.test(b.cat);
      if (d <= (official && museum ? 2500 : 400)) pairs.push([d, a, b]);
    }
    for (const [, a, b] of pairs.sort((x, y) => x[0] - y[0])) if (!gone.has(a) && !gone.has(b)) { take(a, b); gone.add(b); }
  }
  return drop(places, gone);
}

/**
 * Funchal no se llama también «Funchal Ink Tattoo Studio»: es el nombre de un negocio del centro que una generación antigua le pegó y
 * que ha ido pasando de una a otra. Si alguien de al lado se llama justo así y no es una población, ese otro nombre es suyo.
 */
export function townNames(places: W[]): number {
  const by = new Map<string, W[]>();
  for (const p of places) if (p.alt && p.cat.startsWith('place:')) for (const a of p.alt.split('|')) if (tokens(a).key.length > 1) put(by, fold(a), p);
  const drop_ = new Map<W, Set<string>>();
  for (const p of places) {
    if (!p.name || p.cat.startsWith('place:')) continue;
    const k = fold(p.name), l = by.get(k);
    for (const t of l ?? []) if (fold(t.name) !== k && meters(t.at, p.at) < 1500) (drop_.get(t) ?? drop_.set(t, new Set()).get(t)!).add(k);
  }
  let n = 0;
  for (const [t, s] of drop_) { const l = t.alt!.split('|'), keep = l.filter((a) => !s.has(fold(a))); n += l.length - keep.length; t.alt = keep.join('|') || undefined; }
  return n;
}

const rank = (p: W) => (p.src & SRC.osm ? 3 : p.src & SRC.wikidata ? 2 : p.src & SRC.oficial ? 0 : 1);
function put<K, V>(m: Map<K, V[]>, k: K, v: V) { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); }
/** Los de cada municipio, de uno en uno: comparar un país entero de golpe no cabe en memoria. */
function* byTown(places: W[], ok: (p: W) => boolean): Generator<W[]> {
  const ix = new Map<number, number[]>();
  for (let i = 0; i < places.length; i++) if (places[i].muni && ok(places[i])) put(ix, places[i].muni!, i);
  for (const l of ix.values()) if (l.length > 1) yield l.map((i) => places[i]);
}
/** `b` pasa a formar parte de `a`: huecos, otros nombres, fuentes y las pruebas de los dos. */
function take(a: W, b: W) {
  const imp = Math.max(a.imp ?? 0, b.imp ?? 0), q = Math.min(99, Math.round(100 * (1 - (1 - a.q / 100) * (1 - b.q / 100)))), two = (a.src | b.src) !== a.src;
  const state = a.state === 'confirmado' || b.state === 'confirmado' || (two && (a.state === 'unico' || b.state === 'unico')) ? 'confirmado' : a.state === 'antiguo' ? b.state : a.state;
  absorb(a, b);
  if (b.src & SRC.oficial && b.hours) a.hours = b.hours;
  if (a.alt) a.alt = [...new Set(a.alt.split('|'))].filter((x) => x !== a.name).join('|') || undefined;
  if (imp) a.imp = imp;
  a.q = q; a.state = state;
}
function drop(places: W[], gone: Set<W>): number {
  if (gone.size) { let k = 0; for (const p of places) if (!gone.has(p)) places[k++] = p; places.length = k; }
  return gone.size;
}

/** Calle (sin «calle», «avenida»…) y portal: «Avenida del Tívoli, 17 local 32» → tivoli, 17; «29 Boulevard Diderot» → diderot, 29. */
const WAYS = new Set('calle carrer rua avenida avinguda av plaza placa praca paseo passeig carretera camino cami ronda travesia via rue avenue boulevard bd place route chemin allee impasse street st road rd lane drive square strasse str weg platz allee piazza viale corso largo poligono pol ind industrial parcela nave local'.split(' '));
export function door(addr?: string): { st: string[]; n: string } | null {
  if (!addr) return null;
  const a = addr.replace(/\b\d{5}\b[^]*$/, ''), first = /^\s*(\d{1,4})\s?[a-z]?[\s,]+(?=\D)/i.exec(a), m = first ?? /[\s,]+(?:n[ºo°.]*\s*)?(\d{1,4})(?!\d)/i.exec(a);
  const st = tokens((first ? a.slice(first[0].length) : m ? a.slice(0, m.index) : a).split(',')[0]).key.filter((w) => w.length > 2 && !WAYS.has(w));
  return st.length ? { st, n: m?.[1].replace(/^0+/, '') ?? '' } : null;
}
type Door = ReturnType<typeof door>;
const sameWay = (a: Door, b: Door) => { if (!a || !b) return false; const [s, l] = a.st.length <= b.st.length ? [a.st, b.st] : [b.st, a.st]; return s.every((w) => l.includes(w)); };
const PLACEY = /^(place|natural|waterway|landuse|geological|highway|railway|public_transport|aeroway|boundary):|^amenity:(parking|atm|toilets|bench|recycling|post_box|charging_station|fuel|bicycle_parking|vending_machine)|^(atm|parking|gas_station|charging)/;
const CAMPUS = /^amenity:(school|university|college|hospital|townhall|kindergarten|library|clinic|courthouse|community_centre)/;
/**
 * El mismo negocio dos veces: se llama exactamente igual en el mismo municipio y tiene el mismo portal, o el mismo teléfono y
 * la misma calle. Cada proveedor coloca el punto con su propio callejero y quedaban a 200 o 500 metros. Dos sucursales tienen
 * otro portal, y las dos áreas de servicio de una autovía no son una.
 */
export function uniteTwins(places: W[]): number {
  const gone = new Set<W>();
  for (const l of byTown(places, (p) => !!p.name && p.state !== 'cerrado' && !PLACEY.test(p.cat))) {
    const by = new Map<string, W[]>(), tel = new Map<string, W[]>(), pairs: [number, W, W][] = [], doors = new Map<W, Door>(), at = (p: W) => { let d = doors.get(p); if (d === undefined) doors.set(p, (d = door(p.addr))); return d; };
    for (const p of l) { const n = flat(p.name); if (n.length > 4) put(by, n, p); const t = digits(p.phone); if (t.length >= 8) put(tel, t, p); }
    const look = (a: W, b: W, sameTitle: boolean) => {
      const d = meters(a.at, b.at);
      if (d > 1500) return;
      const x = at(a), y = at(b), way = sameWay(x, y), portal = way && !!x!.n && x!.n === y!.n, ph = digits(a.phone), phone = ph.length >= 8 && ph === digits(b.phone), both = !!(a.src & b.src & SRC.osm);
      const yes = sameTitle
        ? portal && (d <= 1500) && (!both || d <= 60) || (phone && (way || !x || !y) && d <= 800 && !both) || (both && a.cat === b.cat && d <= (CAMPUS.test(a.cat) ? 200 : 60)) || (!both && !x && !y && d <= 60 && groupOf(appOf(a)) === groupOf(appOf(b)))
        : phone && portal && d <= 1500 && !both && sameName(a, b) >= 0.6 && !typesClash(tk(a).key, tk(b).key);
      if (yes) pairs.push([d, a, b]);
    };
    for (const [m, title] of [[by, true], [tel, false]] as const) for (const g of m.values()) if (g.length > 1 && g.length < 12) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) if (title || flat(g[i].name) !== flat(g[j].name)) look(g[i], g[j], title);
    for (const [, x, y] of pairs.sort((p, q) => p[0] - q[0])) {
      if (gone.has(x) || gone.has(y)) continue;
      const [a, b] = rank(x) > rank(y) || (rank(x) === rank(y) && x.q >= y.q) ? [x, y] : [y, x];
      take(a, b); gone.add(b);
    }
  }
  return drop(places, gone);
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
 * Cuánto vale lo que dice cada proveedor de Overture cuando nadie más lo confirma. Medido con el censo de locales de Madrid
 * (calibrar.ts, 24/12/2026, bares y restaurantes, que siempre tienen rótulo): qué parte aparece en el censo con su nombre,
 * comparada con la de lo editado hace poco en OpenStreetMap. El número que trae Overture (`conf`) ordena bien dentro de Meta y
 * del registro mercantil, pero no es una probabilidad: con 0,6 existe uno de cada cuatro.
 */
export function overtureWeight(src: number, conf: number): number {
  let miss = 1;
  if (src & SRC.meta) miss *= 1 - (conf >= 0.97 ? 0.8 : conf >= 0.83 ? 0.6 : conf >= 0.69 ? 0.42 : 0.28);
  if (src & SRC.microsoft) miss *= 1 - (conf >= 0.97 ? 0.55 : 0.32);
  if (src & SRC.foursquare) miss *= 1 - 0.48;
  // Un registro mercantil da el domicilio de la empresa, que muchas veces no es un local abierto
  if (src & SRC.brightquery) miss *= 1 - (conf >= 0.9 ? 0.72 : 0.33);
  // Listas de tiendas que publican las propias cadenas
  if (src & SRC.alltheplaces) miss *= 1 - 0.9 * conf;
  if (src & SRC.otras) miss *= 1 - 0.72 * conf;
  return Math.min(0.95, 1 - miss);
}

/**
 * Fiabilidad: probabilidad de que el sitio exista tal como se describe, juntando pruebas independientes
 * (1 − Π(1 − w)). OpenStreetMap pesa según lo reciente de su última edición; Overture, según de quién viene; un
 * registro oficial, 0,85. Los pesos salen de medir contra un censo: ver docs/informe-live-places.md.
 */
export function score(p: W, now: number) {
  const G = p.groups!, stable = STABLE.test(p.cat);
  let miss = 1;
  if (G.has('osm')) {
    const m = p.osmDate ? months(p.osmDate, now) : 99;
    miss *= 1 - (stable ? 0.9 : m <= 36 ? 0.85 : m <= 84 ? 0.72 : 0.62);
  }
  if (G.has('overture')) miss *= 1 - overtureWeight(p.src & ~(SRC.osm | SRC.oficial | SRC.wikidata | (G.has('registro') ? SRC.otras : 0)), p.conf ?? 0.5);
  if (G.has('oficial')) miss *= 1 - 0.85;
  if (G.has('registro')) miss *= 1 - (p.reg ?? 0.35);
  let q = 1 - miss;
  // Que siga dado de alta no quiere decir que siga abierto: un registro de esos no confirma
  const active = G.has('osm') || G.has('oficial'), groups = G.size - (G.has('registro') ? 1 : 0);
  const age = p.date ? months(p.date, now) : 99;
  if (p.closed === 'cerrado') {
    // OpenStreetMap o un registro lo dan por abierto con datos más recientes: hay contradicción
    const fresher = active && Math.max(p.osmDate ?? 0, G.has('oficial') ? now : 0) > Math.max(p.ovDate ?? 0, p.shut ?? 0);
    // Lo cierra un censo y lo siguen dando dos fuentes más: puede haber cerrado
    if (active && (p.weak || fresher || (p.shut && G.size > 1) || months(p.osmDate ?? 0, now) <= (p.shut ? 24 : 12))) { p.state = 'contradictorio'; q *= p.weak ? 0.8 : 0.55; }
    else { p.state = 'cerrado'; q *= 0.5; }
  } else if (p.closed === 'temporal') { p.state = 'temporal'; q *= 0.7; }
  else if (p.ghost && !active) { p.state = 'contradictorio'; q *= 0.6; }
  else if (G.has('oficial') || (groups >= 2 && (stable || age <= 36))) p.state = 'confirmado';
  // Nadie lo ha revisado en años: en OpenStreetMap, cinco; en los demás, tres (sus fechas son las de cada ficha)
  else if (!stable && (G.has('overture') ? !G.has('osm') && p.date > 0 && age > 36 : age > 60)) { p.state = 'antiguo'; q *= 0.9; }
  else p.state = stable && G.has('osm') ? 'confirmado' : 'unico';
  p.q = Math.max(1, Math.min(99, Math.round(q * 100)));
}
/**
 * Fiabilidad de un sitio que solo dan fuentes de Overture en un paquete hecho con los pesos anteriores a medirlos: se
 * despeja la confianza que traía y se vuelve a pesar. Con OpenStreetMap o un registro oficial, se queda como estaba.
 */
export function reweigh(p: AtlasPlace, now: number) {
  const src = p.src & ~SRC.wikidata;
  if (!src || src & (SRC.osm | SRC.oficial)) return;
  const st = p.state === 'cerrado' ? 0.5 : p.state === 'temporal' ? 0.7 : p.state === 'contradictorio' ? 0.6 : 1, part = src & SRC.alltheplaces ? 0.9 : src === SRC.brightquery ? 0.45 : 0.72;
  let q = overtureWeight(src, Math.min(1, p.q / 100 / st / part)) * st;
  if (p.state === 'unico' && !STABLE.test(p.cat) && p.date > 0 && months(p.date, now) > 36) { p.state = 'antiguo'; q *= 0.9; }
  p.q = Math.max(1, Math.min(99, Math.round(q * 100)));
}
export { STOP };
export const layersFor = (p: AtlasPlace) => layersOf(p.cat, p.name, p.tags ?? {});

/**
 * Registros oficiales sin coordenadas: confirman un sitio ya conocido del mismo municipio (mismo teléfono, o
 * el mismo nombre y tipo). Lo que no se encuentra se cuenta, pero no se le inventa una posición.
 */
export function confirmOfficial(places: W[], official: W[], now: number): { confirmados: number; sinSitio: number; porTipo: Record<string, [number, number]>; sueltos: W[] } {
  const town_ = (s?: string) => fold(s ?? '');
  const phone = new Map<string, W[]>(), town = new Map<string, W[]>(), towns = new Set(official.map((p) => town_(p.town)));
  for (const p of places) {
    const t = town_(p.town);
    if (!towns.has(t)) continue;
    const ph = digits(p.phone);
    if (ph.length === 9) (phone.get(ph) ?? phone.set(ph, []).get(ph)!).push(p);
    for (const w of new Set(tk(p).key)) { const k = t + '|' + w; (town.get(k) ?? town.set(k, []).get(k)!).push(p); }
  }
  const porTipo: Record<string, [number, number]> = {}, sueltos: W[] = [];
  let ok = 0;
  for (const o of official) {
    const t = town_(o.town), A = appOf(o), s = (porTipo[o.cat] ??= [0, 0]);
    s[1]++;
    let hit = digits(o.phone).length === 9 ? phone.get(digits(o.phone))?.find((p) => sameName(o, p) >= 0.35) : undefined;
    if (!hit) {
      const ks = [...new Set(tk(o).key)].map((w) => town.get(t + '|' + w) ?? []).filter((l) => l.length).sort((a, b) => a.length - b.length);
      const c = (ks[0] ?? []).slice(0, 400).map((p) => [p, sameName(o, p)] as const).filter(([, n]) => n >= 0.85).sort((a, b) => b[1] - a[1] || Number(appOf(b[0]) === A) - Number(appOf(a[0]) === A));
      // Dos sitios distintos con el mismo nombre en el municipio: no se sabe cuál es
      const best = c.filter(([, n]) => n === c[0][1]);
      if (best.length === 1 || best.some(([p]) => appOf(p) === A)) hit = (best.find(([p]) => appOf(p) === A) ?? best[0])?.[0];
    }
    if (!hit) { sueltos.push(o); continue; }
    s[0]++; ok++;
    const { at: _a, ...rest } = o;
    void _a;
    // Un registro que tarda en dar de baja lo que cierra pesa, pero no confirma
    const loose = o.src === SRC.otras;
    hit.groups = new Set([...(hit.groups ?? []), loose ? 'registro' : 'oficial']);
    if (loose) hit.reg = Math.max(hit.reg ?? 0, o.conf ?? 0.35);
    hit.src |= loose ? SRC.otras : SRC.oficial;
    for (const k of ['addr', 'pc', 'phone', 'web'] as const) if (!hit[k] && rest[k]) (hit as any)[k] = rest[k];
    if (rest.tags) hit.tags = { ...rest.tags, ...(hit.tags ?? {}) };
    score(hit, now);
  }
  return { confirmados: ok, sinSitio: official.length - ok, porTipo, sueltos };
}

/** Lo que direcciones.py sabe de dónde está un registro sin posición, y el núcleo de población que el propio registro dice. */
export interface Loose extends W { cerca?: { at: [number, number]; p: 'portal' | 'calle' }; nuc?: string }
export interface Village { at: [number, number]; people?: number; name?: string }
const VILLAGE = /^place:(village|hamlet|town|isolated_dwelling|suburb|neighbourhood|locality)$/, RANK = ['place:town', 'place:village', 'place:hamlet', 'place:suburb'];
/**
 * El pueblo que dice un registro, entre los de su municipio. Cada registro lo escribe a su manera: «BARRILLOS» es Barrillos de Curueño y «MATA DE CURUEÑO (LA)», La Mata
 * de Curueño. Vale el que se llama igual y, si no lo hay, el único que lleva todas esas palabras (o al revés). Si puede ser más de uno, no se sabe cuál es.
 */
export function villages(places: W[]): (o: Loose) => Village | null {
  const key = (n?: string) => fold(n ?? '').replace(/^(.*) (el|la|los|las)$/, '$2 $1'), words = (n: string) => n.split(' ').filter((w) => !/^(?:de|del|la|el|los|las|y|do|da|a|o|os|as|l|d|en|i)$/.test(w));
  const by = new Map<string, { k: string; w: string[]; p: W }[]>();
  for (const p of places) if (VILLAGE.test(p.cat) && p.town) { const t = key(p.town), k = key(p.name); (by.get(t) ?? by.set(t, []).get(t)!).push({ k, w: words(k), p }); }
  const rank = (p: W) => { const i = RANK.indexOf(p.cat); return i < 0 ? RANK.length : i; };
  // El mismo pueblo apuntado dos veces es uno; dos aldeas del mismo nombre a kilómetros, no
  const only = (l: { p: W }[]) => { if (!l.length) return null; const b = l.slice().sort((x, y) => rank(x.p) - rank(y.p))[0].p; return l.every(({ p }) => meters(p.at, b.at) < 1500) ? b : null; };
  return (o) => {
    const l = by.get(key(o.town)) ?? [], k = key(o.nuc || o.town), w = words(k);
    const same = l.filter((x) => x.k === k), v = same.length ? only(same) : w.length ? only(l.filter((x) => x.w.length && (w.every((y) => x.w.includes(y)) || x.w.every((y) => w.includes(y))))) : null;
    return v ? { at: v.at, people: Number(v.tags?.population) || undefined, name: v.name } : null;
  };
}
/** Hasta cuántos habitantes, decir «en el pueblo» sirve para llegar. */
const SMALL_TOWN = 1500;
/**
 * Lo que consta en un registro y no se parece a nada de lo que se conoce: se publica donde dice su dirección, o en su pueblo si es pequeño, y
 * siempre diciendo que la ubicación es aproximada (`atajo:pos`). No se pone si en esa misma puerta ya hay otro del mismo oficio: lo más
 * probable es que sea el mismo con otro nombre, o el que había antes.
 */
export function placeLoose(places: W[], loose: Loose[], now: number, towns: (o: Loose) => Village | null): { puestos: W[]; repetidos: number; sinSitio: number; por: Record<string, number> } {
  const g = new Grid<W>(), por: Record<string, number> = { portal: 0, calle: 0, pueblo: 0 }, puestos: W[] = [];
  for (const p of places) g.add(p);
  let repetidos = 0, sinSitio = 0;
  for (const o of loose) {
    let at = o.cerca?.at, pos: string | undefined = o.cerca?.p, village = o.nuc;
    if (!at) { const t = towns(o); if (t && (t.people ?? 0) <= SMALL_TOWN) { at = t.at; pos = 'pueblo'; village = t.name ?? o.nuc; } }
    if (!at || !pos) { sinSitio++; continue; }
    const kind = groupOf(appOf(o)), wide = pos === 'portal' ? 150 : 400;
    let twin: W | null = null, door = false;
    for (const [q, d] of g.near(at, wide)) {
      const n = sameName(o, q);
      if (n >= 0.6 && (groupOf(appOf(q)) === kind || n >= 0.85)) { twin = q; break; }
      if (pos === 'portal' && d <= 18 && groupOf(appOf(q)) === kind) door = true;
    }
    if (twin) { twin.groups = new Set([...(twin.groups ?? []), 'registro']); twin.reg = Math.max(twin.reg ?? 0, 0.5); twin.src |= SRC.otras; if (!twin.phone && o.phone) twin.phone = o.phone; if (!twin.addr && o.addr) twin.addr = o.addr; score(twin, now); repetidos++; continue; }
    if (door) { repetidos++; continue; }
    const { cerca: _c, nuc: _n, ...rest } = o; void _c; void _n;
    const p: W = { ...rest, at, src: SRC.otras, groups: new Set(['registro']), reg: Math.max(0.5, o.conf ?? 0), tags: { ...(o.tags ?? {}), 'atajo:pos': pos } };
    if (pos === 'pueblo' && village && fold(village) !== fold(o.town ?? '')) p.addr = [o.addr, village].filter(Boolean).join(', ');
    score(p, now); g.add(p); puestos.push(p); por[pos]++;
  }
  return { puestos, repetidos, sinSitio, por };
}

export interface WdRow { q: string; l: number; x: number; y: number; n: string; alt?: string[]; d?: string; w?: string; a?: string; k: string; c: string; h?: string[]; img?: string; /** país, en el paquete del mundo */ t?: string; iata?: string }
export const impOf = (links: number) => Math.min(1, Math.log10(1 + links) / 2.1);
const NAMELESS = new Set('historic historical old town centre center city district downtown altstadt centro historico casco antiguo viejo ciudad zona ensanche'.split(' '));
/** Clases de negocio: pueden llamarse como un monumento, o como la calle en la que están, sin serlo. */
const BUSINESS = /^(?:shop|office|craft|healthcare):|^tourism:(?:hotel|hostel|guest_house|apartment|motel|chalet|camp_site|caravan_site|information)|^amenity:(?:restaurant|bar|cafe|pub|fast_food|bank|atm|pharmacy|parking|fuel|school|kindergarten|clinic|dentist|doctors|veterinary|car_)|(?:^|_)(?:stores?|shops?|restaurant|bar|pub|cafe|coffee|hotel|hostel|motel|inn|lodging|gym|fitness|club|league|school|preschool|agency|agent|services?|contractor|company|apartments?|condominium|rental|nursery|dealer|salon|beer_garden|playground|office|clinic|dentist|parking|supplier|manufacturer|operator|venue)(?:$|_)/;
/** Y las palabras que lo delatan en el nombre: «63 Wall Street Apartments», «Welldone Sierpes Boutique». */
const TRADE = /^(?:apartments?|apartamentos?|suites?|hotel|hostal|hostel|pension|residences?|boutique|shop|store|tienda|restaurante?|bar|cafe|cafeteria|pub|gym|fitness|club|tours?|parking|rent|rentals?|realty|inmobiliaria|clinic|clinica|dental|school|nursery|playground|gift|tickets?|souvenirs?|lounge|spa|salon|studios?|coworking|offices?|taxi)$/;
/** Lo que puede ser el propio pueblo, o lo que tiene de famoso. Lo demás que lleva su nombre detrás es suyo: su biblioteca, su plaza, su oficina de turismo. */
const ITSELF = /^(?:natural|waterway|aeroway|geological|boundary|place(?!:square)):|^historic:(?:archaeological_site|ruins|castle|fort|city|town|village|district|quarter|heritage|yes)$|^leisure:nature_reserve$|^tourism:attraction$/;
const numbers = (k: string[]) => k.filter((w) => /\d/.test(w)).sort().join();
/**
 * ¿Un artículo con estos nombres habla de este sitio? Un negocio, solo si se llama igual, quitando «museo», «iglesia» o la ciudad. Lo
 * demás, si se parece mucho y no lleva otro número ni es la tienda o los apartamentos de al lado.
 */
export function ownArticle(p: W, names: string[]): boolean {
  const x = fold(p.name), k = tk(p).key, town = new Set(tokens(p.town ?? '').key), trade = BUSINESS.test(p.cat), filler = (l: string[]) => l.every((w) => SIGHT_ADDS.has(w) || town.has(w) || (trade && GENERIC.has(w) && w !== 'estacion' && w !== 'parking'));
  if (!k.length) return names.some((n) => fold(n) === x);
  return names.some((n) => {
    if (fold(n) === x) return true;
    const t = tokens(n).key;
    if (!t.length || numbers(t) !== numbers(k)) return false;
    const more = k.filter((w) => !t.includes(w)), less = t.filter((w) => !k.includes(w));
    if (more.length < k.length && filler(more) && filler(less)) return true;
    return !trade && !more.some((w) => TRADE.test(w)) && sameName(p, { name: n } as W) >= 0.85;
  });
}
const namesOf = (r: { n: string; alt?: string[]; a?: string }) => [r.n, ...(r.alt ?? []), (r.a ?? '').replace(/^\w+:/, '').replace(/\s*\(.*\)$/, '')].filter(Boolean);
/**
 * Los artículos que una versión anterior pegó a un negocio vecino: «Wall Street» era «63 Wall Street Apartments», y salía entre lo más
 * destacado de Nueva York. El negocio se queda con lo suyo, y lo de Wikidata pasa a tener ficha propia si es algo que se visita.
 */
export function freeArticles(places: W[]): { sueltos: number; propios: number } {
  const own: W[] = [], have = new Set(places.map((p) => p.id)), uses = new Map<string, number>();
  for (const p of places) if (p.wd && (!p.cat.startsWith('place:') || p.cat === 'place:square')) uses.set(p.wd, (uses.get(p.wd) ?? 0) + 1);
  let n = 0;
  for (const p of places) {
    const t = p.tags;
    if (!p.wd || p.id[0] === 'q' || !t?.visita || (p.cat.startsWith('place:') && p.cat !== 'place:square')) continue;
    const title = (t.wikipedia ?? '').replace(/^\w+:/, '').replace(/\s*\(.*\)$/, ''), alt = (p.alt ?? '').split('|').filter(Boolean), names = [title, ...alt].filter(Boolean);
    // «Battle of Naseby» y «Batalla de Naseby» son lo mismo: solo se duda de un negocio, o de quien lleva un número o un oficio de más
    const k = tk(p).key, told = names.map((n) => tokens(n).key), city = aboutTown(t.description) && !ITSELF.test(p.cat) && !names.some((n) => fold(n) === fold(p.name)) && told.some((w) => w.length > 0 && w.length < k.length && w.every((x) => k.includes(x))), odd = BUSINESS.test(p.cat) || k.some((w) => TRADE.test(w) && !told.some((t) => t.includes(w))) || told.every((t) => numbers(t) !== numbers(k));
    // La biblioteca municipal de Cham no es Cham. En lo demás, si el código lo puso alguien en OpenStreetMap, se respeta
    if (!names.length || !(city || (odd && (!(p.src & SRC.osm) || /^(tourism:information|shop:(?!mall|department_store))/.test(p.cat)) && !ownArticle(p, names)))) continue;
    const name = title || alt[alt.length - 1], id = p.wd.toLowerCase(), links = Math.round(10 ** ((p.imp ?? 0) * 2.1) - 1);
    if (uses.get(p.wd) === 1 && !have.has(id) && !(aboutTown(t.description) && t.heritage !== 'unesco') && !(t.visita === 'otro' && (PLAIN.test(`${name} ${t.description ?? ''}`) || !(t.heritage || t.image)))) {
      const tags: Record<string, string> = {};
      for (const x of ['image', 'wikipedia', 'description', 'heritage', 'visita']) if (t[x]) tags[x] = t[x];
      have.add(id); own.push({ id, name: name[0].toUpperCase() + name.slice(1), at: p.at, cat: 'historic:heritage', q: 60 + Math.min(30, links), state: 'confirmado', date: 0, src: SRC.wikidata, imp: p.imp, wd: p.wd, tags, groups: new Set(['wikidata']), ...(p.town ? { town: p.town } : {}), ...(alt.length ? { alt: alt.filter((a) => a !== name).join('|') || undefined } : {}) });
    }
    const { image, wikipedia, description, heritage, visita, ...rest } = t;
    p.tags = Object.keys(rest).length ? rest : undefined; p.wd = undefined; p.imp = undefined; p.src &= ~SRC.wikidata;
    p.alt = alt.filter((a) => a !== title && !tokens(a).key.every((w) => k.includes(w))).join('|') || undefined;
    n++;
  }
  for (const p of own) places.push(p);
  return { sueltos: n, propios: own.length };
}
/**
 * Las líneas aéreas venden también billetes de tren, y las estaciones de Atocha, Colonia o Múnich tienen código de tres letras como los
 * aeropuertos. Siguen siendo estaciones: ni son «Aeropuerto» ni se llaman «Aeropuerto de Colonia».
 */
const RAIL = /\b(estaci[oó]n|station|gare|bahnhof|hauptbahnhof|stazione|rail terminal)\b/i, FLY = /\b(aer|air|flug|flyg|heli|hidro|seaplane|skid|naval|space|base)|aeropuerto|airport/i, COACH = /\b(bus|autobus(es)?|coach|autocares)\b/i;
export const onGround = (r: WdRow): WdRow => (!r.iata || FLY.test(r.n) || !(RAIL.test(r.n) || /^(estaci[oó]n|railway|train|bus) .*/i.test(r.d ?? '')) ? r
  : { ...r, iata: undefined, c: COACH.test(r.n) ? 'amenity:bus_station' : 'railway:station', alt: r.alt?.filter((n) => !FLY.test(n)) });
/** Un sitio de Marte, de la Luna o de otro astro, con la posición que tiene allí y sus nombres (cabecera de la consulta mundial, wikidata.py). */
export interface Elsewhere { q: string; x: number; y: number; n: string[] }
const LAND = /^(natural:|mountain$|volcano$|lake$|beach$|island$|desert$|plain$|valley$|canyon$|crater$|landmark)/;
/**
 * Lo que no está en la Tierra y se publicó como si lo estuviera: el «Mons Piton», que es de la Luna, caía en Teruel. Devuelve los que sobran:
 * los que solo vienen de Wikidata y sus copias de Overture, que llevan el mismo nombre y casi las mismas coordenadas. Un sitio de
 * OpenStreetMap que enlaza con uno de ellos (la maqueta de un sistema solar) se queda, sin su fama ni su foto.
 */
export function offEarth<T extends AtlasPlace>(places: Iterable<T>, list: Elsewhere[]): Set<T> {
  const ids = new Set(list.map((x) => x.q)), names = new Map<string, LngLat[]>(), out = new Set<T>();
  for (const x of list) for (const n of new Set(x.n.map(fold))) if (n) (names.get(n) ?? names.set(n, []).get(n)!).push([x.x, x.y]);
  for (const p of places) {
    if (p.wd && ids.has(p.wd)) {
      if (!(p.src & ~SRC.wikidata)) { out.add(p); continue; }
      p.wd = undefined; p.imp = undefined;
      if (p.tags) { const { image: _, wikipedia: __, visita: ___, ...t } = p.tags; p.tags = t; }
    }
    if (LAND.test(p.cat) && !(p.src & (SRC.osm | SRC.oficial | SRC.wikidata)) && names.get(fold(p.name))?.some((at) => meters(at, p.at) < 150000)) out.add(p);
  }
  return out;
}
/** Wikidata: completa lo que ya hay (importancia, foto, descripción, protección) y añade lo que falta. */
export function addWikidata(places: W[], rows: WdRow[]): { completados: number; nuevos: number } {
  const byId = new Map<string, W[]>(), g = new Grid<W>();
  for (const p of places) {
    if (p.wd) (byId.get(p.wd) ?? byId.set(p.wd, []).get(p.wd)!).push(p);
    if (TOURISTIC.test(p.cat) || layersFor(p).includes('turismo')) g.add(p);
  }
  let done = 0, added = 0;
  const put = (p: W, r: WdRow) => {
    // Un nombre que no dice nada («historic centre») cede ante el de Wikidata en español («centro histórico de Córdoba»)
    if (p.name && tk(p).key.every((w) => NAMELESS.has(w)) && r.n && r.n !== p.name && tokens(r.n).key.length > tk(p).key.length) { p.alt = cut([p.name, p.alt].filter(Boolean).join('|'), 200); p.name = r.n[0].toUpperCase() + r.n.slice(1); p.tk = undefined; p.pre = undefined; }
    p.imp = Math.max(p.imp ?? 0, impOf(r.l), r.h ? 0.12 : 0, r.img ? 0.05 : 0);
    // «A123» es la ficha de un aeropuerto de OurAirports, no una de Wikidata
    if (r.q[0] === 'Q') { p.wd = r.q; p.src |= SRC.wikidata; } else p.src |= SRC.otras;
    const t: Record<string, string> = { ...(p.tags ?? {}) };
    if (r.img && !t.image) t.image = r.img;
    // El artículo en español manda sobre el de allí: es el que se va a leer
    if (r.a && (!t.wikipedia || (/^es:/.test(r.a) && !/^es:/.test(t.wikipedia)))) t.wikipedia = r.a;
    if (r.d && !t.description) t.description = r.d;
    if (r.h && !t.heritage) t.heritage = r.h.includes('Q23712') ? 'bic' : r.h.includes('Q9259') ? 'unesco' : 'si';
    t.visita = r.k;
    p.tags = t;
    if (r.w && !p.web) p.web = r.w.replace(/^https?:\/\//i, '').replace(/\/$/, '');
    const more = (r.alt ?? []).concat(r.n).filter((x) => x !== p.name && !(p.alt ?? '').includes(x));
    if (more.length) p.alt = cut([p.alt, ...more].filter(Boolean).join('|'), 200);
    // «Μυκήνες» se enseña como «Micenas», su nombre en español, y no como «Mycenae» (atlas/names.ts)
    if (unreadable(p.name) && !unreadable(r.n)) p.alt = cut([r.n, ...(p.alt ?? '').split('|').filter((x) => x && x !== r.n)].join('|'), 200);
  };
  for (const row of rows) {
    const r = onGround(row);
    const mine = byId.get(r.q);
    if (mine) {
      // Varias partes del mismo monumento llevan su Wikidata: se queda con la que se llama igual. La «CN Tower» es la CN Tower, y no el
      // paseo por su cornisa; a lo demás no le toca ni su fama ni sus otros nombres
      const own = new Set(namesOf(r).map(fold)), rate = (p: W) => (own.has(fold(p.name)) ? 2 : 0) + sameName(p, { name: r.n } as W) + (p.imp ?? 0) / 10;
      const best = mine.length === 1 ? mine[0] : [...mine].sort((a, b) => rate(b) - rate(a))[0];
      for (const p of mine) if (p !== best && own.has(fold(best.name)) && !own.has(fold(p.name)) && (p.imp ?? 0) > 0.12) {
        p.imp = 0.12;
        p.alt = p.alt?.split('|').filter((x) => !own.has(fold(x))).join('|') || undefined;
        if (p.tags?.image === r.img) delete p.tags!.image;
      }
      put(best, r); done++; continue;
    }
    // Un artículo sobre una población no es de la biblioteca ni de la bodega que se llaman como ella
    const names = namesOf(r), city = aboutTown(r.d);
    let hit: W | null = null, bd = 1e9;
    for (const [p, d] of g.near([r.x, r.y], 250)) if (d < bd && !p.wd && (city ? names.some((n) => fold(n) === fold(p.name)) : ownArticle(p, names))) { hit = p; bd = d; }
    if (hit) { put(hit, r); done++; continue; }
    // Edificios y estructuras sin más clase: ni carreteras, ni estadios, ni presas, ni oficinas
    if (r.k === 'otro' && (PLAIN.test(`${r.n} ${r.d ?? ''}`) || !(r.h || r.img))) continue;
    const p: W = { id: r.q.toLowerCase(), name: r.n, at: [r.x, r.y], cat: r.c, q: 60 + Math.min(30, r.l), state: 'confirmado', date: 0, src: r.q[0] === 'Q' ? SRC.wikidata : SRC.otras, groups: new Set(['wikidata']), ...(r.t ? { town: r.t } : {}), ...(r.iata ? { tags: { iata: r.iata } } : {}) };
    put(p, r); places.push(p); added++;
  }
  return { completados: done, nuevos: added };
}
const PLAIN = /\b(ruta europea|autopista|autov[ií]a|carretera|highway|motorway|autobahn|autostrada|route|road|stade|stadium|stadion|estadio|estadi|[eé]cluse|barrage|staustufe|presa|embalse|dam|power (station|plant)|central (nuclear|t[eé]rmica|hidro)|hospital|universi|colegio|school|instituto|estaci[oó]n|station|gare|bahnhof|aeropuerto|airport|centro comercial|oficinas|office|empresa|company|t[uú]nel|tunnel|metro)\b/i;
const TOURISTIC = /^(tourism|historic|natural|leisure|waterway|geological|building|man_made|place|landuse|railway|craft):|amenity:(place_of_worship|theatre|library|arts_centre|marketplace|fountain|monastery)/;
