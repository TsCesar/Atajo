import { dist, type LngLat } from '../util/geo.ts';
import { getJson } from './http.ts';
import { overpass, type OsmElement } from './overpass.ts';

/**
 * Atajo Explore: qué ver cerca. Une los artículos geolocalizados de Wikipedia (texto e imagen con
 * licencia libre) con los lugares turísticos de OpenStreetMap (horario, precio, accesibilidad).
 * No se inventa nada: si un dato no existe en ninguna de las dos fuentes, no se muestra.
 */
export type SightKind = 'historia' | 'cultura' | 'religioso' | 'naturaleza' | 'mirador' | 'ocio' | 'otro';
export const KIND_NAMES: Record<SightKind, string> = {
  historia: 'Historia', cultura: 'Cultura', religioso: 'Religioso', naturaleza: 'Naturaleza', mirador: 'Mirador', ocio: 'Ocio', otro: 'Otros',
};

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
  sources: ('Wikipedia' | 'OpenStreetMap')[];
}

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
};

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
    const importance = importanceOf(p.length ?? 0);
    // Lo que no se sabe clasificar solo entra si es muy conocido
    if (kind === 'otro' && importance < 0.6) continue;
    out.push({
      id: `wp:${p.pageid}`, name: p.title, at: [c.lon, c.lat], kind, importance,
      summary: p.extract || undefined, description: p.description || undefined,
      image: p.thumbnail?.source ? { url: p.thumbnail.source, file: p.pageimage } : undefined,
      url: `https://es.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`,
      sources: ['Wikipedia'],
    });
  }
  return out;
}

export function fromOsm(els: OsmElement[]): Sight[] {
  return els
    .filter((e) => e.tags.name)
    .map((e) => {
      const t = e.tags, kind = classify(`${t.name} ${t.description ?? ''}`, t);
      return {
        id: `osm:${e.type[0]}${e.id}`, name: t['name:es'] ?? t.name, at: e.at, kind,
        importance: t.wikipedia || t.wikidata ? 0.5 : 0.25,
        hours: t.opening_hours, fee: t.fee === 'no' ? 'gratis' : t.fee === 'yes' || t.charge ? 'de pago' : undefined,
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
      Object.assign(twin, { hours: twin.hours ?? o.hours, fee: twin.fee ?? o.fee, wheelchair: twin.wheelchair ?? o.wheelchair, website: twin.website ?? o.website });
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
    '&prop=coordinates|pageimages|description|extracts|info&exintro=1&explaintext=1&exsentences=4&exlimit=20&piprop=thumbnail|name&pithumbsize=480';
  const q = `[out:json][timeout:20];(` +
    `nwr(around:${r},${at[1]},${at[0]})[tourism~"^(museum|gallery|viewpoint|attraction|zoo|theme_park|aquarium)$"][name];` +
    `nwr(around:${r},${at[1]},${at[0]})[historic~"^(castle|monument|archaeological_site|ruins|fort|tower|city_gate|church|monastery)$"][name];` +
    `nwr(around:${r},${at[1]},${at[0]})[natural~"^(waterfall|cave_entrance|beach)$"][name];` +
    `);out center tags 120;`;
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
export const STAY: Record<SightKind, number> = { cultura: 60, historia: 30, religioso: 20, naturaleza: 45, mirador: 15, ocio: 120, otro: 20 };
/** Velocidad media supuesta entre sitios (km/h, sobre la distancia en línea recta × 1,3). */
const PACE = { car: 30, bike: 13, foot: 4.5 } as const;

export interface ItineraryOpts {
  minutes: number;
  mode: keyof typeof PACE;
  /** distancia máxima desde la salida, km */
  maxKm: number;
  kinds?: SightKind[];
  freeOnly?: boolean;
}
export interface Itinerary {
  stops: (Sight & { stay: number; travel: number })[];
  minutes: number;
  km: number;
}

/**
 * Elige y ordena sitios para el tiempo disponible: cada vez el que más compensa (lo conocido que es
 * frente a lo que cuesta llegar y verlo), sin pasarse del tiempo ni de la distancia. Con "solo
 * gratis", únicamente los que OpenStreetMap marca como gratuitos: si no se sabe, no se promete.
 */
export function buildItinerary(all: Sight[], start: LngLat, o: ItineraryOpts): Itinerary {
  let pool = all.filter((s) => dist(start, s.at) <= o.maxKm * 1000 && (!o.kinds?.length || o.kinds.includes(s.kind)) && (!o.freeOnly || s.fee === 'gratis'));
  const stops: Itinerary['stops'] = [];
  let at = start, used = 0, km = 0;
  const travel = (a: LngLat, b: LngLat) => ((dist(a, b) * 1.3) / 1000 / PACE[o.mode]) * 60;
  while (pool.length) {
    let best: Sight | null = null, bestV = -1, bestT = 0;
    for (const s of pool) {
      const t = travel(at, s.at), cost = t + STAY[s.kind];
      if (used + cost > o.minutes) continue;
      const v = (0.2 + s.importance) / cost;
      if (v > bestV) [best, bestV, bestT] = [s, v, t];
    }
    if (!best) break;
    stops.push({ ...best, stay: STAY[best.kind], travel: Math.round(bestT) });
    used += bestT + STAY[best.kind];
    km += (dist(at, best.at) * 1.3) / 1000;
    at = best.at;
    pool = pool.filter((s) => s !== best);
  }
  return { stops, minutes: Math.round(used), km: Math.round(km * 10) / 10 };
}
