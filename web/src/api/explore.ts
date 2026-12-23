import { dist, type LngLat } from '../util/geo.ts';
import { openState } from '../util/hours.ts';
import { orderStops } from '../util/order.ts';
import { getJson } from './http.ts';
import { overpass, type OsmElement } from './overpass.ts';

/**
 * Atajo Explore: qué ver cerca. Une los artículos geolocalizados de Wikipedia (texto e imagen con
 * licencia libre) con los lugares turísticos de OpenStreetMap (horario, precio, accesibilidad).
 * No se inventa nada: si un dato no existe en ninguna de las dos fuentes, no se muestra.
 */
export type SightKind = 'historia' | 'cultura' | 'religioso' | 'naturaleza' | 'mirador' | 'ocio' | 'gastronomia' | 'otro';
export const KIND_NAMES: Record<SightKind, string> = {
  historia: 'Historia', cultura: 'Cultura', religioso: 'Religioso', naturaleza: 'Naturaleza', mirador: 'Mirador', ocio: 'Ocio', gastronomia: 'Gastronomía', otro: 'Otros',
};

/** Qué te interesa: cada perfil son tipos de sitio (los mismos datos, otra selección). */
export const INTERESTS: { id: string; label: string; kinds: SightKind[] }[] = [
  { id: 'cultura', label: 'Cultura', kinds: ['cultura', 'historia', 'religioso'] },
  { id: 'monumentos', label: 'Monumentos', kinds: ['historia', 'religioso'] },
  { id: 'naturaleza', label: 'Naturaleza', kinds: ['naturaleza', 'mirador'] },
  { id: 'familia', label: 'En familia', kinds: ['ocio', 'naturaleza', 'mirador', 'cultura'] },
  { id: 'gastronomia', label: 'Gastronomía', kinds: ['gastronomia'] },
];

export interface Sight {
  id: string;
  name: string;
  at: LngLat;
  kind: SightKind;
  /** Primeras frases del artículo de Wikipedia (CC BY-SA 4.0) */
  summary?: string;
  /** Descripción corta (Wikidata) */
  description?: string;
  /** Miniatura y archivo de Wikimedia Commons, para atribuir autor y licencia */
  image?: { url: string; file?: string };
  url?: string;
  /** 0-1: lo conocido que es (tamaño del artículo, enlace a Wikipedia) */
  importance: number;
  hours?: string;
  fee?: 'gratis' | 'de pago';
  wheelchair?: 'sí' | 'en parte' | 'no';
  website?: string;
  /** precio de la entrada en euros, si OpenStreetMap lo dice («charge») */
  price?: number;
  /** protección patrimonial según OpenStreetMap: Patrimonio Mundial, Bien de Interés Cultural… */
  heritage?: string;
  /** tamaño del artículo de Wikipedia (bytes), para explicar por qué es conocido */
  bytes?: number;
  sources: ('Wikipedia' | 'OpenStreetMap' | 'datos')[];
  phone?: string;
  town?: string;
  address?: string;
  /** artículo de Wikipedia, «es:Catedral de León» */
  article?: string;
  wd?: string;
  alt?: string;
  /** época y arquitecto, si constan */
  period?: string;
  architect?: string;
  live?: import('../types.ts').LiveInfo;
}

/**
 * Secciones de «Qué ver cerca». Se calculan con lo que dicen las fuentes, nunca con suposiciones:
 * «gratis» solo si OpenStreetMap lo dice (fee=no o precio 0); un precio desconocido no es gratis.
 */
export const SECTIONS: { id: string; label: string; about: string; test: (s: Sight, all: Sight[]) => boolean }[] = [
  { id: 'imprescindibles', label: 'Imprescindibles', about: 'Los más conocidos de la zona', test: (s, all) => [...all].sort((a, b) => b.importance - a.importance).slice(0, 6).includes(s) },
  { id: 'gratis', label: 'Planes gratuitos', about: 'Entrada libre según OpenStreetMap', test: (s) => s.fee === 'gratis' || s.price === 0 },
  { id: 'familia', label: 'En familia', about: 'Ocio, naturaleza, miradores y museos para ir con niños', test: (s) => s.kind === 'ocio' || s.kind === 'naturaleza' || s.kind === 'mirador' || (s.kind === 'cultura' && /\b(museo|ciencia|zool|acuario|planetario|tren|juguete)/i.test(s.name)) },
  { id: 'joyas', label: 'Joyas ocultas', about: 'Menos conocidos, pero protegidos o con foto y descripción', test: (s) => s.importance < 0.4 && (!!s.heritage || (!!s.image && !!(s.summary || s.description))) },
];

const RULES: [SightKind, RegExp][] = [
  ['religioso', /\b(iglesia|catedral|ermita|bas[ií]lica|monasterio|convento|santuario|capilla|colegiata|mezquita|sinagoga|abad[ií]a|cartuja)\b/i],
  ['mirador', /\bmirador\b/i],
  ['naturaleza', /\b(parque natural|parque nacional|reserva natural|paraje|cascada|cueva|gruta|playa|cala|pico|monte|sierra|laguna|lago|embalse|desfiladero|hoces?|ca[ñn]ón|bosque|jard[ií]n bot[aá]nico)\b/i],
  ['cultura', /\b(museo|teatro|galer[ií]a de arte|pinacoteca|biblioteca hist|centro de arte|auditorio|escultura)\b/i],
  ['historia', /\b(castillo|fortaleza|muralla|palacio|alc[aá]zar|alcazaba|torre|puente romano|acueducto|yacimiento|ruinas|monumento|arco de|puerta de|casa museo|conjunto hist|villa romana|dolmen|teatro romano|anfiteatro|calzada romana|plaza mayor)\b/i],
  ['ocio', /\b(parque de atracciones|parque tem[aá]tico|zool[oó]gico|acuario|parque zool)\b/i],
];
/** Artículos geolocalizados que no son para visitar. */
const NOT_A_SIGHT = /\b(municipio|localidad|barrio|distrito|pedan[ií]a|estaci[oó]n de|l[ií]nea \d|colegio|instituto|universidad|hospital|empresa|club|equipo|centro comercial|edificio de oficinas|urbanizaci[oó]n|pol[ií]gono|aeropuerto|autov[ií]a|carretera)\b/i;

const OSM_KIND: Record<string, SightKind> = {
  'tourism=museum': 'cultura', 'tourism=gallery': 'cultura', 'tourism=artwork': 'cultura', 'tourism=viewpoint': 'mirador',
  'tourism=attraction': 'otro', 'tourism=zoo': 'ocio', 'tourism=theme_park': 'ocio', 'tourism=aquarium': 'ocio',
  'historic=castle': 'historia', 'historic=monument': 'historia', 'historic=archaeological_site': 'historia', 'historic=ruins': 'historia',
  'historic=fort': 'historia', 'historic=tower': 'historia', 'historic=city_gate': 'historia', 'historic=church': 'religioso', 'historic=monastery': 'religioso',
  'natural=peak': 'naturaleza', 'natural=waterfall': 'naturaleza', 'natural=cave_entrance': 'naturaleza', 'natural=beach': 'naturaleza', 'leisure=nature_reserve': 'naturaleza',
  'amenity=marketplace': 'gastronomia', 'amenity=restaurant': 'gastronomia',
};

/** «12 EUR», «5 €», «€ 3,50», «0» → euros (la primera tarifa, la general); null si no se entiende. */
export function parseCharge(v?: string): number | null {
  if (!v) return null;
  const x = v.trim();
  if (/^0([.,]0+)?\s*(€|eur)?$/i.test(x)) return 0;
  if (!/(€|eur)/i.test(x)) return null;
  const m = /(\d+(?:[.,]\d{1,2})?)/.exec(x);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

/** Protección patrimonial dicha en claro (solo lo que está etiquetado en OpenStreetMap). */
export function heritageOf(t: Record<string, string>): string | undefined {
  if (t['heritage:operator'] === 'whc' || t.heritage === '1') return 'Patrimonio Mundial (UNESCO)';
  if (t['ref:bic'] || (t.heritage === '2' && (!t['heritage:operator'] || /^(mecd|mcu|mcd)$/i.test(t['heritage:operator'])))) return 'Bien de Interés Cultural';
  return undefined;
}

/** Qué tipo de sitio es, por su descripción, su texto y sus etiquetas de OpenStreetMap. */
export function classify(text: string, tags: Record<string, string> = {}): SightKind {
  for (const [k, re] of RULES) if (re.test(text)) return k;
  for (const key of ['tourism', 'historic', 'natural', 'leisure']) {
    const k = OSM_KIND[`${key}=${tags[key]}`];
    if (k) return k;
  }
  return 'otro';
}

/** Lo conocido que es un sitio según el tamaño de su artículo (1.000 bytes ≈ 0,1; 100.000 ≈ 1). */
export const importanceOf = (bytes: number) => Math.min(1, Math.max(0.1, (Math.log10(Math.max(1, bytes)) - 2.8) / 2.2));

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function fromWikipedia(j: any): Sight[] {
  const pages: any[] = j?.query?.pages ?? [];
  const out: Sight[] = [];
  for (const p of pages) {
    const c = p.coordinates?.[0];
    if (!c || typeof p.title !== 'string') continue;
    const text = `${p.description ?? ''}. ${(p.extract ?? '').split('. ')[0]}`;
    if (NOT_A_SIGHT.test(p.description ?? '')) continue;
    const kind = classify(`${p.title}. ${text}`);
    const importance = importanceOf(p.length ?? 0), bytes = p.length ?? undefined;
    // Lo que no se sabe clasificar solo entra si es muy conocido
    if (kind === 'otro' && importance < 0.6) continue;
    out.push({
      id: `wp:${p.pageid}`, name: p.title, at: [c.lon, c.lat], kind, importance,
      summary: p.extract || undefined, description: p.description || undefined,
      image: p.thumbnail?.source ? { url: p.thumbnail.source, file: p.pageimage } : undefined,
      url: `https://es.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, bytes,
      sources: ['Wikipedia'],
    });
  }
  return out;
}

export function fromOsm(els: OsmElement[]): Sight[] {
  return els
    .filter((e) => e.tags.name)
    .map((e) => {
      const t = e.tags, kind = t.amenity === 'marketplace' || t.amenity === 'restaurant' ? 'gastronomia' : classify(`${t.name} ${t.description ?? ''}`, t);
      const price = t.fee === 'no' ? 0 : parseCharge(t.charge) ?? undefined, heritage = heritageOf(t);
      return {
        id: `osm:${e.type[0]}${e.id}`, name: t['name:es'] ?? t.name, at: e.at, kind,
        importance: (t.wikipedia || t.wikidata ? 0.5 : 0.25) + (heritage ? 0.15 : 0), price, heritage,
        hours: t.opening_hours, fee: t.fee === 'no' || price === 0 ? 'gratis' : t.fee === 'yes' || t.charge ? 'de pago' : undefined,
        wheelchair: t.wheelchair === 'yes' ? 'sí' : t.wheelchair === 'limited' ? 'en parte' : t.wheelchair === 'no' ? 'no' : undefined,
        website: t.website ?? t['contact:website'], wikipedia: t.wikipedia,
        sources: ['OpenStreetMap'],
      } as Sight & { wikipedia?: string };
    });
}

/**
 * Une las dos fuentes: un lugar de OpenStreetMap con enlace a un artículo, o con el mismo nombre a
 * menos de 300 m, es el mismo sitio. Gana el texto de Wikipedia y los datos prácticos de OSM.
 */
export function mergeSights(wp: Sight[], osm: (Sight & { wikipedia?: string })[]): Sight[] {
  const out = wp.map((s) => ({ ...s, sources: [...s.sources] }));
  for (const o of osm) {
    const title = /^es:(.+)$/.exec(o.wikipedia ?? '')?.[1];
    const twin = out.find((s) => s.id.startsWith('wp:') && ((title && norm(title) === norm(s.name)) || (norm(o.name) === norm(s.name) && dist(o.at, s.at) < 300)));
    if (twin) {
      Object.assign(twin, { hours: twin.hours ?? o.hours, fee: twin.fee ?? o.fee, wheelchair: twin.wheelchair ?? o.wheelchair, website: twin.website ?? o.website, price: twin.price ?? o.price, heritage: twin.heritage ?? o.heritage });
      if (twin.kind === 'otro') twin.kind = o.kind;
      if (!twin.sources.includes('OpenStreetMap')) twin.sources.push('OpenStreetMap');
    } else if (o.kind !== 'otro' || o.importance >= 0.5) {
      const { wikipedia: _, ...rest } = o;
      out.push(rest);
    }
  }
  return out;
}

const WP = 'https://es.wikipedia.org/w/api.php';

/** Sitios que ver en un radio (m, hasta 10 km), de más a menos conocidos. */
export async function sightsNear(at: LngLat, radius = 8000, signal?: AbortSignal): Promise<Sight[]> {
  const r = Math.min(10000, Math.max(500, Math.round(radius)));
  const wpUrl = `${WP}?action=query&format=json&formatversion=2&origin=*&generator=geosearch&ggscoord=${at[1].toFixed(5)}|${at[0].toFixed(5)}&ggsradius=${r}&ggslimit=50` +
    '&prop=coordinates|pageimages|description|extracts|info&colimit=max&pilimit=max&exintro=1&explaintext=1&exsentences=4&exlimit=20&piprop=thumbnail|name&pithumbsize=480';
  const q = `[out:json][timeout:20];(` +
    `nwr(around:${r},${at[1]},${at[0]})[tourism~"^(museum|gallery|viewpoint|attraction|zoo|theme_park|aquarium)$"][name];` +
    `nwr(around:${r},${at[1]},${at[0]})[historic~"^(castle|monument|archaeological_site|ruins|fort|tower|city_gate|church|monastery)$"][name];` +
    `nwr(around:${r},${at[1]},${at[0]})[natural~"^(waterfall|cave_entrance|beach)$"][name];` +
    `nwr(around:${Math.min(r, 3000)},${at[1]},${at[0]})[amenity=marketplace][name];` +
    `nwr(around:${Math.min(r, 3000)},${at[1]},${at[0]})[amenity=restaurant][name][cuisine~"regional|spanish|tapas|basque|galician|catalan|andalusian|asturian"];` +
    `);out center tags 150;`;
  const [wp, osm] = await Promise.allSettled([getJson(wpUrl, { signal, timeout: 12000 }), overpass(q, signal)]);
  if (wp.status === 'rejected' && osm.status === 'rejected') throw wp.reason;
  const list = mergeSights(wp.status === 'fulfilled' ? fromWikipedia(wp.value) : [], osm.status === 'fulfilled' ? (fromOsm(osm.value) as any) : []);
  return list.sort((a, b) => b.importance - a.importance || dist(at, a.at) - dist(at, b.at));
}

/** Autor y licencia de una imagen de Wikimedia Commons, para atribuirla como pide su licencia. */
export async function imageCredit(file: string, signal?: AbortSignal): Promise<{ author: string; license: string; page: string } | null> {
  const j = await getJson(`https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&prop=imageinfo&iiprop=extmetadata&titles=${encodeURIComponent('File:' + file)}`, { signal, timeout: 10000 });
  const m = j?.query?.pages?.[0]?.imageinfo?.[0]?.extmetadata;
  if (!m) return null;
  const strip = (s: string) => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  return { author: strip(m.Artist?.value ?? 'Autor desconocido').slice(0, 80), license: strip(m.LicenseShortName?.value ?? '').slice(0, 40), page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file)}` };
}

// --- itinerarios ------------------------------------------------------------------------------------

/** Minutos de visita supuestos por tipo de sitio: una estimación, y así se presenta. */
export const STAY: Record<SightKind, number> = { cultura: 60, historia: 30, religioso: 20, naturaleza: 45, mirador: 15, ocio: 120, gastronomia: 60, otro: 20 };
/** Velocidad media supuesta entre sitios (km/h, sobre la distancia en línea recta × 1,3). */
const PACE = { car: 30, bike: 13, foot: 4.5 } as const;

export interface ItineraryOpts {
  /** minutos por día */
  minutes: number;
  mode: keyof typeof PACE;
  /** distancia máxima desde la salida, km */
  maxKm: number;
  kinds?: SightKind[];
  freeOnly?: boolean;
  /** euros por persona como mucho en entradas (sin precio conocido no entra); undefined = sin límite */
  budget?: number;
  /** hora de salida de cada día (ms del primer día): con ella se comprueban los horarios */
  startAt?: number;
  /** días (varios días: cada uno sale y vuelve al punto de partida) */
  days?: number;
  /** ritmo: tranquilo (visitas más largas y un respiro entre sitios), normal o intenso */
  pace?: 'tranquilo' | 'normal' | 'intenso';
  /** con hora de salida: reservar hora y cuarto para comer si el día pasa por las 14:00 */
  meals?: boolean;
}

/** Duración de la visita según el ritmo, y respiro entre un sitio y el siguiente (minutos). */
const PACE_STAY = { tranquilo: 1.3, normal: 1, intenso: 0.8 } as const;
const PACE_REST = { tranquilo: 15, normal: 0, intenso: 0 } as const;
export const stayOf = (s: Sight, pace: keyof typeof PACE_STAY = 'normal') => Math.round(STAY[s.kind] * PACE_STAY[pace]);
const LUNCH_FROM = 13 * 60 + 45, LUNCH_MIN = 75;
export type Visit = Sight & { stay: number; travel: number; arrive?: number; hoursUnknown?: boolean };
export interface Itinerary {
  stops: Visit[];
  /** pausas para comer reservadas: día (0…), hora (ms) y minutos */
  breaks?: { day: number; at: number; minutes: number }[];
  minutes: number;
  km: number;
  /** con varios días: las visitas de cada día */
  byDay?: Visit[][];
  /** euros en entradas conocidas */
  cost?: number;
}

/** ¿Abierto toda la visita? true, false o null si no hay horario. */
function openDuring(s: Sight, from: number, minutes: number): boolean | null {
  if (!s.hours) return null;
  const a = openState(s.hours, new Date(from)), b = openState(s.hours, new Date(from + Math.max(0, minutes - 1) * 60e3));
  if (!a || !b) return null;
  return a.open && b.open;
}

/**
 * Elige y ordena sitios para el tiempo disponible: cada vez el que más compensa (lo conocido que es
 * frente a lo que cuesta llegar y verlo), sin pasarse del tiempo ni de la distancia. Con "solo
 * gratis", únicamente los que OpenStreetMap marca como gratuitos: si no se sabe, no se promete.
 */
export function buildItinerary(all: Sight[], start: LngLat, o: ItineraryOpts): Itinerary {
  let pool = all.filter((s) => dist(start, s.at) <= o.maxKm * 1000 && (!o.kinds?.length || o.kinds.includes(s.kind)) && (!o.freeOnly || s.fee === 'gratis') && (o.budget === undefined || (s.price !== undefined && s.price <= o.budget)));
  const days = Math.max(1, Math.min(7, o.days ?? 1)), byDay: Visit[][] = [], pace = o.pace ?? 'normal', breaks: NonNullable<Itinerary['breaks']> = [];
  let total = 0, km = 0;
  const minuteOfDay = (t: number) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
  const travel = (a: LngLat, b: LngLat) => ((dist(a, b) * 1.3) / 1000 / PACE[o.mode]) * 60;
  for (let d = 0; d < days && pool.length; d++) {
    const day: Visit[] = [], t0 = o.startAt !== undefined ? o.startAt + d * 86400e3 : undefined;
    let at = start, used = 0, ate = false;
    while (pool.length) {
      // La comida: si ya es la hora, se reserva antes de seguir (y no se cuenta como visita)
      if (t0 !== undefined && o.meals !== false && !ate && minuteOfDay(t0 + used * 60e3) >= LUNCH_FROM && minuteOfDay(t0) < LUNCH_FROM && used + LUNCH_MIN < o.minutes) {
        breaks.push({ day: d, at: t0 + used * 60e3, minutes: LUNCH_MIN });
        used += LUNCH_MIN;
        ate = true;
      }
      let best: Sight | null = null, bestV = -1, bestT = 0;
      for (const s of pool) {
        const t = travel(at, s.at) + (day.length ? PACE_REST[pace] : 0), cost = t + stayOf(s, pace);
        // Con varios días hay que volver al punto de partida (el alojamiento)
        const back = days > 1 ? travel(s.at, start) : 0;
        if (used + cost + back > o.minutes) continue;
        // Con hora de salida: cerrado a la hora de llegar (según su horario) no entra
        if (t0 !== undefined && openDuring(s, t0 + (used + t) * 60e3, stayOf(s, pace)) === false) continue;
        const v = (0.2 + s.importance) / cost;
        if (v > bestV) [best, bestV, bestT] = [s, v, t];
      }
      if (!best) break;
      const arrive = t0 !== undefined ? t0 + (used + bestT) * 60e3 : undefined;
      day.push({ ...best, stay: stayOf(best, pace), travel: Math.round(bestT), arrive, hoursUnknown: t0 !== undefined && !best.hours ? true : undefined });
      used += bestT + stayOf(best, pace);
      km += (dist(at, best.at) * 1.3) / 1000;
      at = best.at;
      pool = pool.filter((s) => s !== best);
    }
    if (days > 1 && day.length) km += (dist(at, start) * 1.3) / 1000;
    if (day.length) byDay.push(day);
    total += used;
  }
  const stops = byDay.flat();
  const cost = stops.reduce((c, s) => c + (s.price ?? 0), 0);
  return { stops, minutes: Math.round(total), km: Math.round(km * 10) / 10, byDay: days > 1 ? byDay : undefined, cost: stops.some((s) => s.price !== undefined) ? cost : undefined, breaks: breaks.length ? breaks : undefined };
}

/** Orden de visita para una selección libre (sin vuelta al inicio): ver orderStops. */
export const orderVisits = <T extends { at: LngLat }>(list: T[], start: LngLat): T[] => orderStops(start, list, false);

/** Recorrido total en línea recta (km) de una lista de visitas. */
export const pathKm = (list: { at: LngLat }[], start: LngLat) => list.reduce((s, x, i) => s + dist(i ? list[i - 1].at : start, x.at), 0) / 1000;

/**
 * Por qué se recomienda: solo hechos comprobables de las fuentes (protección patrimonial, artículo
 * de Wikipedia, entrada, horario, accesibilidad, distancia). Nada de valoraciones inventadas.
 */
export function whyVisit(s: Sight, ctx: { from?: LngLat; now?: number } = {}): string[] {
  const out: string[] = [];
  if (s.heritage) out.push(s.heritage);
  if (s.bytes && s.bytes >= 20000) out.push(`Artículo extenso en Wikipedia (${Math.round(s.bytes / 1000)} kB)`);
  else if (s.sources.includes('Wikipedia')) out.push('Tiene artículo en Wikipedia');
  if (s.price === 0 || s.fee === 'gratis') out.push('Entrada gratuita según OpenStreetMap');
  else if (s.price !== undefined) out.push(`Entrada: ${String(s.price).replace('.', ',')} € según OpenStreetMap`);
  if (s.hours) {
    const o = openState(s.hours, ctx.now !== undefined ? new Date(ctx.now) : undefined);
    if (o) out.push(o.text);
  }
  if (s.wheelchair === 'sí') out.push('Accesible en silla de ruedas');
  if (ctx.from) {
    const d = dist(ctx.from, s.at);
    if (d < 1000) out.push(`A ${Math.round(d / 10) * 10} m`);
  }
  return out;
}
