import { fmtDist } from '../nav/phrases.ts';
import { cap, money, msg } from '../i18n/index.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { openNow } from '../util/hours.ts';
import { openAt } from '../util/zone.ts';
import { fold } from '../search/text.ts';
import { getJson } from './http.ts';
import { overpass, type OsmElement } from './overpass.ts';

/**
 * Atajo Explore: qué ver cerca. Une los artículos geolocalizados de Wikipedia (texto e imagen con
 * licencia libre) con los lugares turísticos de OpenStreetMap (horario, precio, accesibilidad).
 * No se inventa nada: si un dato no existe en ninguna de las dos fuentes, no se muestra.
 */
export type SightKind = 'historia' | 'cultura' | 'religioso' | 'naturaleza' | 'mirador' | 'ocio' | 'gastronomia' | 'sendero' | 'otro';
export const KIND_NAMES: Record<SightKind, string> = {
  historia: msg('guias.historia'), cultura: msg('guias.cultura'), religioso: msg('guias.religioso'), naturaleza: msg('guias.naturaleza'), mirador: msg('guias.mirador'), ocio: msg('guias.ocio'), gastronomia: msg('guias.gastronomia'), sendero: msg('guias.ruta_a_pie'), otro: msg('guias.otros'),
};

/** Qué te interesa: cada perfil son tipos de sitio (los mismos datos, otra selección). */
export const INTERESTS: { id: string; label: string; kinds: SightKind[] }[] = [
  { id: 'cultura', label: msg('guias.cultura'), kinds: ['cultura', 'historia', 'religioso'] },
  { id: 'monumentos', label: msg('guias.monumentos'), kinds: ['historia', 'religioso'] },
  { id: 'naturaleza', label: msg('guias.naturaleza'), kinds: ['naturaleza', 'mirador'] },
  { id: 'familia', label: msg('guias.en_familia'), kinds: ['ocio', 'naturaleza', 'mirador', 'cultura'] },
  { id: 'gastronomia', label: msg('guias.gastronomia'), kinds: ['gastronomia'] },
  { id: 'senderos', label: msg('guias.rutas_a_pie'), kinds: ['sendero'] },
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
  /** como lo pone el cartel, si es en otro alfabeto */
  local?: string;
  /** época y arquitecto, si constan */
  period?: string;
  architect?: string;
  live?: import('../types.ts').LiveInfo;
  /** ruta a pie señalizada: el punto es su inicio */
  trail?: { km: number; ring?: boolean; /** metros de subida, si constan */ up?: number; ref?: string; /** alcance de la red: internacional, nacional, regional o local */ net?: string; from?: string; to?: string; hard?: string; /** al trazado del mapa le faltan trozos */ gaps?: boolean };
  /** categoría de los datos («building:cathedral»), para calcular lo que se tarda en verlo */
  cat?: string;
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
  if (t['heritage:operator'] === 'whc' || t.heritage === '1') return msg('comun.patrimonio_mundial_unesco');
  if (t['ref:bic'] || (t.heritage === '2' && (!t['heritage:operator'] || /^(mecd|mcu|mcd)$/i.test(t['heritage:operator'])))) return msg('comun.bien_de_interes_cultural');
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

const norm = (s: string) => fold(s).replace(/ñ/g, 'n');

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

/** Lo que se tarda en andar una ruta: 4 km por hora y, si se sabe la subida, una hora más por cada 600 metros (regla de Naismith, sin paradas). */
export const walkTime = (t: { km: number; up?: number }) => Math.round((t.km / 4 + (t.up ?? 0) / 600) * 12) * 5;
/** Dificultad de montaña según la escala del Club Alpino Suizo, en palabras. */
export const HARD: Record<string, string> = { hiking: msg('guias.camino_facil'), mountain_hiking: msg('guias.sendero_de_montana'), demanding_mountain_hiking: msg('guias.sendero_de_montana_exigente'), alpine_hiking: msg('guias.terreno_alpino'), demanding_alpine_hiking: msg('guias.terreno_alpino_exigente'), difficult_alpine_hiking: msg('guias.terreno_alpino_dificil') };

/** Minutos de visita supuestos por tipo de sitio: una estimación, y así se presenta. */
export const STAY: Record<SightKind, number> = { cultura: 60, historia: 30, religioso: 20, naturaleza: 45, mirador: 15, ocio: 120, gastronomia: 60, sendero: 120, otro: 20 };
/** Lo que se tarda en ver cada cosa por dentro, en minutos: es una estimación por lo que es, no un dato del sitio. */
const STAYS: [RegExp, number][] = [
  [/\b(parque (tem[aá]tico|de atracciones|acu[aá]tico)|zool[oó]gico|acuario|zoo|theme_park|aquarium)\b/, 180], [/\b(parque (natural|nacional|regional)|cascada|waterfall|desfiladero|playa|beach|v[ií]a ferrata)\b/, 90],
  [/\b(museo|museum|pinacoteca|centro de arte)\b/, 70], [/\b(catedral|cathedral|bas[ií]lica|mezquita)\b/, 45], [/\b(monasterio|monastery|abad[ií]a|cartuja|convento)\b/, 45],
  [/\b(alc[aá]zar|alcazaba|castillo|castle|fortaleza|ciudadela)\b/, 60], [/\b(yacimiento|archaeological|termas|teatro romano|villa romana|cueva|gruta)\b/, 50], [/\b(palacio|palace|casa se[nñ]orial|manor|casa museo)\b/, 35],
  [/\b(muralla|murallas|citywalls|acueducto|puente|bridge|torre|arco|puerta|city_gate|plaza|square|faro)\b/, 15], [/\b(fuente|fountain|estatua|statue|escultura|memorial|monumento a|busto|crucero|cruz)\b/, 10], [/\b(mirador|viewpoint)\b/, 15],
  [/\b(jard[ií]n|jardines|garden|parque|park)\b/, 35], [/\b(iglesia|parroquia|ermita|capilla|church|chapel)\b/, 20], [/\b(archivo|biblioteca|teatro|auditorio|universidad|instituto|estaci[oó]n|mercado)\b/, 15],
];
export function stayOf(s: Pick<Sight, 'name' | 'kind' | 'importance' | 'trail'> & { cat?: string }): number {
  if (s.trail) return walkTime(s.trail);
  const t = `${s.name} ${(s.cat ?? '').replace(/:/g, ' ')}`.toLowerCase(), base = STAYS.find(([re]) => re.test(t))?.[1] ?? STAY[s.kind];
  // Lo muy conocido se ve con más calma
  return Math.max(5, Math.round((base * (s.importance > 0.9 ? 1.6 : s.importance > 0.75 ? 1.3 : s.importance < 0.25 ? 0.8 : 1)) / 5) * 5);
}
/**
 * Por qué se recomienda: solo hechos comprobables de las fuentes (protección patrimonial, artículo
 * de Wikipedia, entrada, horario, accesibilidad, distancia). Nada de valoraciones inventadas.
 */
export function whyVisit(s: Sight, ctx: { from?: LngLat; now?: number } = {}): string[] {
  const out: string[] = [];
  if (s.heritage) out.push(s.heritage);
  if (s.importance >= 0.7) out.push(msg('guias.entre_lo_mas_conocido_de_la_zona'));
  else if ((s.bytes ?? 0) >= 20000) out.push(msg('guias.muy_documentado'));
  if (s.price === 0 || s.fee === 'gratis') out.push(msg('guias.entrada_gratuita'));
  else if (s.price !== undefined) out.push(msg('guias.entrada', { precio: money(s.price) }));
  if (s.hours) {
    const o = openAt(s.hours, s.at, ctx.now);
    if (o && openNow(o)) out.push(o.text);
  }
  if (s.wheelchair === 'sí') out.push(msg('comun.accesible_en_silla_de_ruedas'));
  // Estar cerca no es un motivo por sí solo: solo se añade a los que haya
  if (ctx.from && out.length) {
    const d = dist(ctx.from, s.at);
    if (d >= 50 && d < 1000) out.push(cap(msg('donde.a_distancia', { dist: fmtDist(d) })));
  }
  return out;
}
