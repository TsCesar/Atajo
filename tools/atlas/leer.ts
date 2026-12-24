/** Lectura de las fuentes de Live Places: OpenStreetMap (osm.sh), Overture y municipios (overture.py). */
import fs from 'node:fs';
import readline from 'node:readline';
import { SRC, type AtlasPlace } from '../../web/src/atlas/format.ts';
import type { LngLat } from '../../web/src/util/geo.ts';

export async function* lines(file: string): AsyncGenerator<string> {
  if (!fs.existsSync(file)) return;
  for await (const l of readline.createInterface({ input: fs.createReadStream(file, { highWaterMark: 1 << 20 }), crlfDelay: Infinity })) if (l) yield l;
}
type Tags = Record<string, string>;
const clip = (s: string | undefined, n: number) => (s ? s.trim().slice(0, n) || undefined : undefined);

/** Orden en que se decide qué es un objeto con varias etiquetas (un hotel con restaurante es un hotel). */
const KEYS = ['tourism', 'amenity', 'shop', 'healthcare', 'leisure', 'historic', 'aeroway', 'railway', 'public_transport', 'natural', 'waterway', 'man_made', 'craft', 'office', 'highway', 'emergency', 'place', 'landuse', 'industrial', 'sport', 'building', 'geological'];
/** Mobiliario y detalles que no son un sitio al que ir. */
const SKIP = new Set(['amenity:bench', 'amenity:waste_basket', 'amenity:waste_disposal', 'amenity:recycling', 'amenity:parking_space', 'amenity:parking_entrance', 'amenity:vending_machine', 'amenity:telephone', 'amenity:grit_bin', 'amenity:hunting_stand', 'amenity:post_box', 'amenity:bicycle_parking', 'amenity:motorcycle_parking', 'amenity:watering_place', 'amenity:letter_box', 'amenity:loading_dock', 'amenity:lounger', 'amenity:bbq', 'amenity:water_point', 'amenity:shelter', 'amenity:smoking_area', 'amenity:table', 'amenity:lavoir', 'amenity:grave_yard', 'amenity:device_charging_station', 'amenity:bicycle_repair_station', 'amenity:compressed_air', 'amenity:ticket_validator', 'amenity:feeding_place', 'amenity:dog_toilet', 'tourism:yes', 'tourism:camp_pitch', 'tourism:picnic_site', 'historic:yes', 'historic:boundary_stone', 'historic:charcoal_pile', 'amenity:yes', 'shop:vacant', 'shop:no', 'office:vacant', 'building:yes', 'man_made:pier', 'highway:yes', 'leisure:pitch', 'leisure:track', 'leisure:playground', 'natural:cliff', 'natural:rock', 'natural:bay', 'natural:cape', 'sport:motor']);
/** Se guardan sin nombre: se buscan por tipo («aseos», «cajeros», «cargadores»). */
const NAMELESS = /^(amenity:(fuel|charging_station|parking|pharmacy|hospital|clinic|doctors|dentist|police|fire_station|atm|bank|toilets|post_office|drinking_water|shower|weighbridge|sanitary_dump_station|car_wash|townhall|bus_station|vehicle_inspection|taxi|car_rental|marketplace|place_of_worship)|highway:(services|rest_area)|tourism:(viewpoint|caravan_site|camp_site|information)|shop:(supermarket|bakery|car_repair|tyres|truck_repair|laundry|convenience)|natural:(beach|cave_entrance|hot_spring)|waterway:waterfall)$/;
/** Etiquetas que se conservan: las que usan las fichas, los filtros y los demás módulos. */
const KEEP = new Set(['access', 'fee', 'charge', 'parking', 'capacity', 'capacity:disabled', 'capacity:hgv', 'capacity:charging', 'supervised', 'maxstay', 'maxheight', 'hgv', 'surface', 'covered', 'lit', 'surveillance', 'operator', 'network', 'ref', 'iata', 'station', 'cuisine', 'diet:vegetarian', 'diet:vegan', 'diet:gluten_free', 'diet:halal', 'diet:kosher', 'takeaway', 'delivery', 'outdoor_seating', 'reservation', 'internet_access', 'wheelchair', 'toilets:wheelchair', 'changing_table', 'toilets', 'shower', 'drinking_water', 'stars', 'rooms', 'beds', 'emergency', 'atm', 'dispensing', 'healthcare', 'healthcare:speciality', 'religion', 'denomination', 'heritage', 'heritage:operator', 'ref:bic', 'whc:criteria', 'start_date', 'architect', 'artist_name', 'artwork_type', 'castle_type', 'museum', 'historic', 'building', 'ele', 'sport', 'leisure', 'natural', 'amenity', 'shop', 'tourism', 'office', 'craft', 'industrial', 'product', 'description', 'description:es', 'image', 'wikimedia_commons', 'wikipedia', 'population', 'payment:cash', 'payment:cards', 'payment:credit_cards', 'payment:contactless', 'self_service', 'automated', 'compressed_air', 'fuel:diesel', 'fuel:octane_95', 'fuel:octane_98', 'fuel:lpg', 'fuel:cng', 'fuel:lng', 'fuel:adblue', 'fuel:HGV_diesel', 'service:vehicle:truck_repair', 'service:vehicle:tyres', 'opening_hours:covid19', 'email', 'contact:email', 'contact:instagram', 'contact:facebook', 'level', 'motorhome', 'power_supply', 'tents', 'caravans', 'dog', 'min_age', 'female', 'male', 'unisex', 'smoking', 'highway', 'truck']);
const SOCKET = /^(socket:|service:vehicle:|fuel:)/;
const PLACE_RANK: Record<string, number> = { city: 0.7, town: 0.5, village: 0.3, borough: 0.3, suburb: 0.25, island: 0.3, hamlet: 0.12, quarter: 0.15, neighbourhood: 0.1, isolated_dwelling: 0.03, locality: 0.02, square: 0.1, islet: 0.05 };

function center(g: any): LngLat | null {
  if (!g) return null;
  if (g.type === 'Point') return g.coordinates;
  const ring = g.type === 'Polygon' ? g.coordinates[0] : g.type === 'MultiPolygon' ? g.coordinates.map((p: any) => p[0]).sort((a: any, b: any) => b.length - a.length)[0] : null;
  if (!ring?.length) return null;
  // Centroide del contorno; si cae fuera del recuadro (formas raras), el centro del recuadro
  let A = 0, X = 0, Y = 0, x0 = 180, y0 = 90, x1 = -180, y1 = -90;
  const [ox, oy] = ring[0];
  for (let i = 0; i < ring.length - 1; i++) {
    const ax = ring[i][0] - ox, ay = ring[i][1] - oy, bx = ring[i + 1][0] - ox, by = ring[i + 1][1] - oy, c = ax * by - bx * ay;
    A += c; X += (ax + bx) * c; Y += (ay + by) * c;
    x0 = Math.min(x0, ring[i][0]); x1 = Math.max(x1, ring[i][0]); y0 = Math.min(y0, ring[i][1]); y1 = Math.max(y1, ring[i][1]);
  }
  const p: LngLat = A ? [ox + X / (3 * A), oy + Y / (3 * A)] : [(x0 + x1) / 2, (y0 + y1) / 2];
  return p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 ? p : [(x0 + x1) / 2, (y0 + y1) / 2];
}
export const osmId = (id: string) => { if (id[0] !== 'a') return id; const n = Number(id.slice(1)); return n % 2 ? `r${(n - 1) / 2}` : `w${n / 2}`; };
export const ym = (t: unknown): number => {
  const d = typeof t === 'number' ? new Date(t * (t > 1e11 ? 1 : 1000)) : new Date(String(t));
  // Una fecha que aún no ha llegado («check_date=2071-03-02») es una errata: no puede ganar a las demás
  return Number.isNaN(+d) || +d > Date.now() + 86400e3 ? 0 : d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;
};

/** Prueba de que un sitio cerró: OpenStreetMap conserva lo que había («disused:shop», «was:amenity»). */
export interface Ghost { name: string; at: LngLat; date: number; key: string }

/** Un objeto de OpenStreetMap como lugar del paquete, o null si no es un sitio. */
export function fromOsmFeature(f: any, ghosts?: Ghost[]): AtlasPlace | null {
  const t: Tags = f?.properties ?? {}, at = center(f?.geometry);
  if (!at) return null;
  const date = ym((t as any)['@timestamp'] ?? (t as any).timestamp);
  const old = Object.keys(t).find((k) => /^(disused|was|abandoned|removed|demolished):(amenity|shop|tourism|office|craft)$/.test(k));
  let cat = '';
  for (const k of KEYS) {
    const v = t[k];
    if (!v || v === 'no' || SKIP.has(`${k}:${v}`)) continue;
    if (k === 'tourism' && v === 'information' && !/^(office|visitor_centre)$/.test(t.information ?? '')) continue;
    if (k === 'building' && !/^(church|cathedral|chapel|mosque|temple|synagogue|monastery|castle|palace|stadium|train_station)$/.test(v)) continue;
    if ((k === 'landuse' && !/^(industrial|commercial|retail|cemetery|port|winter_sports)$/.test(v)) || (k === 'sport' && v !== 'karting')) continue;
    if (k === 'highway' && !/^(services|rest_area)$/.test(v)) continue;
    cat = `${k}:${v.split(';')[0].trim()}`;
    break;
  }
  // Karting: en OpenStreetMap suele ser una pista (leisure=track + sport=karting)
  if (/(^|;)karting(;|$)/.test(t.sport ?? '')) cat = 'sport:karting';
  const name = clip(t['name:es'] ?? t.name ?? t.brand ?? t.operator, 120) ?? '';
  if (!cat) {
    if (old && (t.name || t[`old_name`]) && ghosts) ghosts.push({ name: t.name ?? t.old_name, at, date, key: t[old] });
    if (t.wikidata && name && t.heritage) cat = 'historic:heritage';
    else return null;
  }
  if (/^landuse:(commercial|retail|cemetery|port)$/.test(cat) && !name) return null;
  if (!name && !NAMELESS.test(cat)) return null;
  if (cat === 'landuse:industrial' && !name) return null;
  const tags: Tags = {};
  for (const k in t) if ((KEEP.has(k) || SOCKET.test(k)) && t[k] && `${k}:${t[k]}` !== cat) tags[k] = String(t[k]).slice(0, 240);
  const street = t['addr:street'] ?? t['addr:place'], num = t['addr:housenumber'];
  const alts = ['name', 'name:en', 'official_name', 'alt_name', 'short_name', 'old_name', 'int_name', 'loc_name', 'name:ca', 'name:eu', 'name:gl', 'name:ast', 'name:pt', 'name:fr', 'name:de', 'name:it'].map((k) => t[k]).filter((x): x is string => !!x && x !== name);
  const web = t.website ?? t['contact:website'] ?? t.url;
  return {
    id: osmId(String(f.id)), name, at: [Math.round(at[0] * 1e5) / 1e5, Math.round(at[1] * 1e5) / 1e5], cat, q: 0, state: 'unico', date: Math.max(date, ym(t.check_date ?? t['check_date:opening_hours'] ?? 0)), src: SRC.osm,
    addr: street ? clip(num ? `${street}, ${num}` : street, 100) : undefined, town: clip(t['addr:city'], 60), pc: clip(t['addr:postcode'], 12),
    phone: clip((t.phone ?? t['contact:phone'] ?? t['contact:mobile'])?.split(';')[0], 24), web: clip(web?.replace(/^https?:\/\//i, '').replace(/\/$/, ''), 120), hours: clip(t.opening_hours, 320),
    brand: clip(t.brand, 60), alt: clip([...new Set(alts.flatMap((x) => x.split(';')).map((x) => x.trim()))].filter((x) => x && x !== name).slice(0, 5).join('|'), 200),
    wd: /^Q\d+$/.test(t.wikidata ?? '') ? t.wikidata : undefined, imp: cat.startsWith('place:') ? PLACE_RANK[cat.slice(6)] || undefined : undefined, tags,
  };
}

const OV_SRC: Record<string, number> = { meta: SRC.meta, msft: SRC.microsoft, microsoft: SRC.microsoft, foursquare: SRC.foursquare, alltheplaces: SRC.alltheplaces, brightquery: SRC.brightquery };
/** Categorías que se ven equivocadas por el propio nombre: un cargador o una distribuidora de butano no son una gasolinera. */
export function sane(cat: string, name: string): string {
  if (/gas_station|fuel_station/.test(cat)) {
    if (/recarg|cargador|charging|electrolinera|\bev\b|ladestation|borne de/i.test(name)) return 'ev_charging_station';
    if (/\b(butano|propano|gas natural|servicios? de gas|gas ciudad|instalaci[oó]n(es)? de gas|calderas?)\b/i.test(name)) return 'gas_company';
  }
  return cat;
}

/** Huella corta y estable del identificador de Overture (GERS): 48 bits en base64. */
export const gers = (id: string) => 'g' + Buffer.from(id.replace(/-/g, '').slice(-12), 'hex').toString('base64url');

export function fromOverture(r: any): (AtlasPlace & { conf: number; closed?: 'cerrado' | 'temporal'; weak?: boolean }) | null {
  if (!r?.n || typeof r.x !== 'number') return null;
  const src = (r.f ?? []).reduce((s: number, d: string) => s | (OV_SRC[String(d).toLowerCase().split(/[_ ]/)[0]] ?? SRC.otras), 0);
  const st = String(r.s ?? '').toLowerCase();
  return {
    id: gers(r.id), name: clip(r.n, 120)!, at: [r.x, r.y], cat: sane(r.c || '', r.n), q: 0, state: 'unico', date: r.d ? Number(String(r.d).replace('-', '')) || 0 : 0, src, conf: r.q ?? 0.5,
    addr: clip(r.a, 100), town: clip(r.l, 60), pc: clip(r.pc, 12), phone: clip(r.p, 24), web: clip(r.w?.replace(/^https?:\/\//i, '').replace(/\/$/, ''), 120), brand: clip(r.b, 60),
    // Un registro mercantil sabe si la empresa se disolvió, no si el local está abierto: es un indicio, no una prueba
    weak: /^brightquery$/i.test(r.sd ?? '') || undefined,
    closed: st === 'permanently_closed' || st === 'closed' ? 'cerrado' : st === 'temporarily_closed' ? 'temporal' : undefined,
  };
}

// --- municipios -------------------------------------------------------------------------------------------

export interface Muni { id: number; name: string; alt?: string; region: string; county?: string; box: [number, number, number, number]; rings: LngLat[][]; area: number }
/**
 * Qué nivel de Overture es «el municipio» en cada país: en España, Francia o Italia es locality; en
 * Portugal (concelhos), Países Bajos, Grecia o México, county; en Suiza o Chequia, localadmin.
 */
const COUNTY = new Set(['PT', 'NL', 'GR', 'MX', 'CO', 'JP', 'TR', 'SE', 'DK', 'NO', 'HR', 'EC', 'BO', 'PY', 'CR', 'PA', 'GT', 'HN', 'SV', 'NI', 'DO', 'CU', 'IS', 'RS', 'BG', 'AL', 'MK', 'LT', 'LV', 'EE', 'TH', 'ID', 'PH', 'VN', 'KR', 'IN']);
/** Superficie aproximada (grados cuadrados corregidos) de los contornos de un nivel. */
function areaOf(l: any[]): number {
  let sum = 0;
  for (const r of l) {
    const g = typeof r.g === 'string' ? JSON.parse(r.g) : r.g, polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    for (const p of polys) (p as LngLat[][]).forEach((ring, i) => {
      let a = 0;
      for (let k = 0, j = ring.length - 1; k < ring.length; j = k++) a += (ring[j][0] + ring[k][0]) * (ring[j][1] - ring[k][1]);
      sum += (i ? -1 : 1) * Math.abs(a / 2) * Math.cos((ring[0][1] * Math.PI) / 180);
    });
  }
  return sum;
}
/**
 * Municipios de un país: el nivel más fino que lo cubre casi entero. Donde los contornos finos son solo ciudades
 * (Estados Unidos, Eslovenia) se añaden los condados o concejos: un punto cae en la ciudad y, si no, en su concejo.
 */
function level(cc: string, by: Record<string, any[]>): any[] {
  if (cc === 'AD') return by.region;
  if (COUNTY.has(cc) && by.county.length >= 15) return by.county;
  const a = { localadmin: areaOf(by.localadmin), locality: areaOf(by.locality), county: areaOf(by.county), region: areaOf(by.region) }, all = Math.max(...Object.values(a));
  if (a.localadmin > all * 0.75 && by.localadmin.length > by.locality.length * 0.3) return by.localadmin;
  if (a.locality > all * 0.75) return by.locality;
  if (a.localadmin > all * 0.75) return by.localadmin;
  return a.county > all * 0.5 ? [...by.locality, ...by.county] : by.locality.length ? by.locality : by.region;
}
export async function readMunis(file: string, cc = ''): Promise<{ munis: Muni[]; regions: Map<string, string>; counties: Muni[] }> {
  const by: Record<string, any[]> = { localadmin: [], locality: [], county: [], region: [] };
  for await (const l of lines(file)) { const r = JSON.parse(l); by[r.k]?.push(r); }
  const toMuni = (r: any, id: number): Muni | null => {
    const g = typeof r.g === 'string' ? JSON.parse(r.g) : r.g;
    const polys = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : [];
    const rings: LngLat[][] = polys.flat();
    if (!rings.length) return null;
    const box: Muni['box'] = [180, 90, -180, -90];
    for (const ring of rings) for (const [x, y] of ring) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
    // «Santiago» y «Vitoria» son Santiago de Compostela y Vitoria-Gasteiz: si el oficial lo completa, el oficial
    const long = r.n0 && r.n0.length > r.n.length && r.n0.startsWith(r.n) && /^( de | del |-)/.test(r.n0.slice(r.n.length)), name = long ? r.n0 : r.n, alt = long ? r.n : r.n0;
    return { id, name, alt: alt !== name ? alt : undefined, region: r.r ?? '', box, rings, area: (box[2] - box[0]) * (box[3] - box[1]) };
  };
  const pick = level(cc, by);
  pick.sort((a, b) => String(a.id).localeCompare(String(b.id)));
  const munis = pick.map((r, i) => toMuni(r, i + 1)).filter((x): x is Muni => !!x);
  const up = pick.some((r) => r.k === 'county' || r.k === 'region') || by.county.length < 2 ? by.region : by.county;
  const counties = up.map((r, i) => toMuni(r, i + 1)).filter((x): x is Muni => !!x);
  return { munis, regions: new Map(by.region.map((r) => [r.r, r.n])), counties };
}
export const inRings = (rings: LngLat[][], [x, y]: LngLat) => {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};
/** Superficie real de un contorno (grados cuadrados): su recuadro engaña si es alargado o tiene islas. */
const sizeOf = (rings: LngLat[][]) => rings.reduce((t, r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return t + Math.abs(a / 2); }, 0);
/** Agrupaciones de municipios que Overture mezcla con ellos: solo valen donde no hay otro contorno. */
const GROUP = /\b(comarca|metropolitana?|mancomunidad|mancomunitat|campina|campiña|area)\b/i;
/**
 * Localizador de punto en municipio con rejilla de 0,1°: **el contorno más pequeño** que lo contiene. Entre los de España
 * hay medio millar de comarcas; quedarse con el último contorno usado, por ir más deprisa, metía Alicante, Murcia o Málaga
 * en la suya y «todo el municipio» enseñaba media provincia.
 */
export function locator(ms: Muni[]): (p: LngLat) => Muni | null {
  const g = new Map<string, Muni[]>(), size = new Map(ms.map((m) => [m, sizeOf(m.rings) * (GROUP.test(m.name) ? 1.05 : 1)]));
  for (const m of [...ms].sort((a, b) => size.get(a)! - size.get(b)!)) for (let x = Math.floor(m.box[0] * 10); x <= Math.floor(m.box[2] * 10); x++) for (let y = Math.floor(m.box[1] * 10); y <= Math.floor(m.box[3] * 10); y++) { const k = `${x},${y}`; (g.get(k) ?? g.set(k, []).get(k)!).push(m); }
  return (p) => {
    for (const m of g.get(`${Math.floor(p[0] * 10)},${Math.floor(p[1] * 10)}`) ?? []) if (p[0] >= m.box[0] && p[0] <= m.box[2] && p[1] >= m.box[1] && p[1] <= m.box[3] && inRings(m.rings, p)) return m;
    return null;
  };
}
