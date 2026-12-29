/** Lectura de las fuentes de Live Places: OpenStreetMap (osm.sh), Overture y municipios (overture.py). */
import fs from 'node:fs';
import readline from 'node:readline';
import zlib from 'node:zlib';
import { SRC, type AtlasPlace } from '../../web/src/atlas/format.ts';
import type { LngLat } from '../../web/src/util/geo.ts';
import type { Elsewhere } from './fusion.ts';
import { cut } from './limpieza.ts';

export async function* lines(file: string): AsyncGenerator<string> {
  if (!fs.existsSync(file)) return;
  for await (const l of readline.createInterface({ input: fs.createReadStream(file, { highWaterMark: 1 << 20 }), crlfDelay: Infinity })) if (l) yield l;
}
/** Lo que no está en la Tierra: va en la primera línea de la consulta mundial de Wikidata (wd-zz.ndjson.gz). */
export const elsewhere = (file: string): Elsewhere[] => (file && fs.existsSync(file) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n', 1)[0]).fuera ?? [] : []);
type Tags = Record<string, string>;
const clip = (s: string | undefined, n: number) => (s ? s.trim().slice(0, n) || undefined : undefined);

/** Orden en que se decide qué es un objeto con varias etiquetas (un hotel con restaurante es un hotel). */
const KEYS = ['tourism', 'amenity', 'shop', 'healthcare', 'leisure', 'historic', 'aeroway', 'railway', 'public_transport', 'natural', 'waterway', 'man_made', 'craft', 'office', 'highway', 'emergency', 'place', 'landuse', 'industrial', 'sport', 'building', 'geological'];
/** Mobiliario y detalles que no son un sitio al que ir. */
const SKIP = new Set(['amenity:bench', 'amenity:waste_basket', 'amenity:waste_disposal', 'amenity:parking_space', 'amenity:parking_entrance', 'amenity:vending_machine', 'amenity:telephone', 'amenity:grit_bin', 'amenity:hunting_stand', 'amenity:post_box', 'amenity:bicycle_parking', 'amenity:motorcycle_parking', 'amenity:watering_place', 'amenity:letter_box', 'amenity:loading_dock', 'amenity:lounger', 'amenity:bbq', 'amenity:water_point', 'amenity:shelter', 'amenity:smoking_area', 'amenity:table', 'amenity:lavoir', 'amenity:grave_yard', 'amenity:device_charging_station', 'amenity:bicycle_repair_station', 'amenity:compressed_air', 'amenity:ticket_validator', 'amenity:feeding_place', 'amenity:dog_toilet', 'tourism:yes', 'tourism:camp_pitch', 'historic:yes', 'historic:boundary_stone', 'historic:charcoal_pile', 'amenity:yes', 'shop:vacant', 'shop:no', 'office:vacant', 'building:yes', 'man_made:pier', 'highway:yes', 'leisure:track', 'natural:cliff', 'natural:rock', 'natural:bay', 'natural:cape', 'sport:motor']);
/** Se guardan sin nombre: se buscan por tipo («aseos», «cajeros», «cargadores»). */
const NAMELESS = /^(amenity:(fuel|charging_station|parking|pharmacy|hospital|clinic|doctors|dentist|police|fire_station|atm|bank|toilets|post_office|drinking_water|shower|weighbridge|sanitary_dump_station|car_wash|townhall|bus_station|vehicle_inspection|taxi|car_rental|marketplace|place_of_worship)|highway:(services|rest_area)|tourism:(viewpoint|caravan_site|camp_site|information|picnic_site)|leisure:(playground|pitch|dog_park)|amenity:recycling|shop:(supermarket|bakery|car_repair|tyres|truck_repair|laundry|convenience)|natural:(beach|cave_entrance|hot_spring)|waterway:waterfall)$/;
/** Etiquetas que se conservan: las que usan las fichas, los filtros y los demás módulos. */
const KEEP = new Set(['access', 'fee', 'charge', 'parking', 'capacity', 'capacity:disabled', 'capacity:hgv', 'capacity:charging', 'supervised', 'maxstay', 'maxheight', 'hgv', 'surface', 'covered', 'lit', 'surveillance', 'operator', 'network', 'ref', 'iata', 'station', 'cuisine', 'diet:vegetarian', 'diet:vegan', 'diet:gluten_free', 'diet:halal', 'diet:kosher', 'takeaway', 'delivery', 'outdoor_seating', 'reservation', 'internet_access', 'wheelchair', 'toilets:wheelchair', 'changing_table', 'toilets', 'shower', 'drinking_water', 'stars', 'rooms', 'beds', 'emergency', 'atm', 'dispensing', 'healthcare', 'healthcare:speciality', 'religion', 'denomination', 'heritage', 'heritage:operator', 'ref:bic', 'whc:criteria', 'start_date', 'architect', 'artist_name', 'artwork_type', 'castle_type', 'museum', 'historic', 'building', 'ele', 'sport', 'leisure', 'natural', 'amenity', 'shop', 'tourism', 'office', 'craft', 'industrial', 'product', 'description', 'description:es', 'image', 'wikimedia_commons', 'wikipedia', 'population', 'payment:cash', 'payment:cards', 'payment:credit_cards', 'payment:contactless', 'self_service', 'automated', 'compressed_air', 'fuel:diesel', 'fuel:octane_95', 'fuel:octane_98', 'fuel:lpg', 'fuel:cng', 'fuel:lng', 'fuel:adblue', 'fuel:HGV_diesel', 'service:vehicle:truck_repair', 'service:vehicle:tyres', 'opening_hours:covid19', 'email', 'contact:email', 'contact:instagram', 'contact:facebook', 'level', 'motorhome', 'power_supply', 'sanitary_dump_station', 'water_point', 'maxlength', 'motorcar', 'bicycle', 'motorcycle', 'charging_station:output', 'tents', 'caravans', 'dog', 'recycling_type', 'social_facility', 'microbrewery', 'indoor', 'information', 'club', 'min_age', 'female', 'male', 'unisex', 'smoking', 'highway', 'truck']);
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
    if (k === 'leisure' && v === 'pitch' && (!/(^|;)(tennis|padel|soccer|basketball|climbing|skateboard)(;|$)/.test(t.sport ?? '') || /^(private|no)$/.test(t.access ?? ''))) continue;
    if (k === 'highway' && !/^(services|rest_area)$/.test(v)) continue;
    cat = `${k}:${v.split(';')[0].trim()}`;
    break;
  }
  // Rutas a pie señalizadas (senderos.cpp): el punto es su inicio
  if (t['atajo:linea']) cat = 'route:hiking';
  // Karting: en OpenStreetMap suele ser una pista (leisure=track + sport=karting)
  if (/(^|;)karting(;|$)/.test(t.sport ?? '')) cat = 'sport:karting';
  // Un contenedor de vidrio no es un punto limpio; un campo sin deporte apuntado no dice de qué es
  if (cat === 'amenity:recycling' && t.recycling_type !== 'centre') return null;
  if (cat === 'leisure:playground' && /^(private|no|customers)$/.test(t.access ?? '')) return null;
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
  for (const k in t) if ((KEEP.has(k) || SOCKET.test(k)) && t[k] && `${k}:${t[k]}` !== cat) tags[k] = cut(String(t[k]), 240);
  if (cat === 'route:hiking') {
    for (const k of ['ascent', 'sac_scale', 'from', 'to']) if (t[k]) tags[k] = cut(String(t[k]), 80);
    for (const k of ['km', 'circular', 'cortes', 'linea']) if (t[`atajo:${k}`]) tags[k] = t[`atajo:${k}`];
  }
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

