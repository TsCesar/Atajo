/**
 * Buscar qué ver en cualquier sitio del mundo, se esté donde se esté: «Torre Eiffel» desde León es la de París. Usa el buscador de siempre y se queda
 * con lo que se visita; lo reparte en lo de cerca, lo de otras ciudades y lo de otros países, y pone aparte las ciudades y regiones con ese
 * nombre, que tienen su propia guía.
 */
import { msg } from '../i18n/index.ts';
import { landName, territoriesCalled } from '../api/territories.ts';
import { countryAbroad, countryAt, countryName } from '../api/world.ts';
import { searchLive } from '../api/search.ts';
import type { Intent, Where } from '../search/intent.ts';
import { gazetteer } from '../search/gazetteer.ts';
import type { Region } from '../search/regions.ts';
import { sitesCalled } from '../search/names.ts';
import { fold } from '../search/text.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { TYPES } from './sections.ts';

export type Dest = { k: 'town'; name: string; at: LngLat; cc: string; sub: string } | { k: 'region'; region: Region; name: string; cc: string; sub: string } | { k: 'country'; name: string; cc: string; sub: string };
export interface Finds {
  /** lo que se pide es un tipo de sitio de un lugar: «castillos de Escocia» */
  kind?: { type: string; label: string; where: Where | null };
  dests: Dest[];
  /** el que conoce todo el mundo, si lo hay y está lejos: «Torre Eiffel» es la de París antes que las copias de por aquí */
  known: Place | null;
  near: Place[]; home: Place[]; abroad: Place[];
  done: boolean; failed: boolean;
}
const SIGHT = /^(?:tourism:(?!hotel|hostel|guest_house|apartment|motel|information|camp|caravan|chalet|alpine|wilderness)|historic:|natural:|waterway:waterfall|geological|leisure:(?:park|garden|nature_reserve|water_park|stadium)|building:(?:cathedral|basilica|church|chapel|mosque|synagogue|temple|monastery|castle|palace)|amenity:(?:place_of_worship|theatre|arts_centre|planetarium|fountain|monastery)|man_made:(?:lighthouse|tower|bridge|windmill|watermill|obelisk|observatory)|place:(?:square|island|archipelago)|boundary:(?:national_park|protected)|heritage|bridge)/;
const ICON = /^(?:castle|monument|museum|attraction|viewpoint|religious|place-of-worship|park|garden|natural|mountain|volcano|waterfall|beach|cave|theatre|art-gallery|amusement-park|zoo|aquarium|lighthouse|bridge|landmark|historic|ruins|globe)/;
const TRADE = /restaurante|bar$|cafeter|comida|tienda|ropa|ferreter|papeler|hotel|hostal|alojamiento|aparcamiento|empresa|centro de formaci|academia|farmacia|parada|estaci[oó]n|calle|direcci[oó]n|municipio|ciudad|barrio|distrito|agencia|venta de entradas|taxi|peluquer|gimnasio|polideportivo|cl[ií]nica|dentista|banco$/i;
/** País de un sitio. Lo más conocido del mundo viene en un paquete común («ZZ»): ese se mira por el punto. */
export const landOf = (p: Pick<Place, 'at' | 'live' | 'address'>) => (p.live?.cc && p.live.cc !== 'ZZ' ? p.live.cc : countryAt(p.at) ?? countryAbroad(p.address?.split(', ').pop() ?? '') ?? '');
/** ¿Es algo que se visita? El bar «Alhambra» y la ferretería «Torre Eiffel» no. */
export function visitable(p: Place): boolean {
  const c = p.tags?.['atajo:cat'] ?? '';
  if (TRADE.test(p.kind ?? '') || (/^(Servicio|Lugar)$/.test(p.kind ?? '') && (p.imp ?? 0) < 0.3)) return false;
  if (c) return SIGHT.test(c) || (!!p.tags?.wikipedia && !/^(?:shop|office|craft|healthcare|highway|railway|public_transport|place):/.test(c));
  return /^(turismo|senderos)$/.test(String(p.live?.ref?.[0] ?? '')) || ICON.test(p.icon ?? '');
}
/** Tipo de guía al que corresponde un tipo de sitio del buscador. */
const TYPE: Record<string, string> = { castle: 't-castillos', cathedral: 't-iglesias', church: 't-iglesias', monastery: 't-monasterios', museum: 't-museos', gallery: 't-museos', palace: 't-palacios', ruins: 't-yacimientos', archaeology: 't-yacimientos', beach: 't-playas', waterfall: 't-naturales', cave: 't-naturales', peak: 't-naturales', nature: 't-naturales', gardens: 't-parques', park: 't-parques', viewpoint: 't-miradores', monument: 'monumentos', themepark: 't-ocio', zoo: 't-ocio', aquarium: 't-ocio', trail: 'senderos' };

/** Ciudades, regiones y países que se llaman así (o empiezan así). */
async function destinations(text: string, near: LngLat | null, home: string): Promise<Dest[]> {
  const g = await gazetteer(), f = fold(text), out: Dest[] = [], cc = countryAbroad(text) ?? (await territoriesCalled(text).then((l) => l[0] && fold(landName(l[0])) === f ? l[0] : null).catch(() => null));
  if (!g) return out;
  if (cc) out.push({ k: 'country', cc, name: countryName(cc), sub: msg('guias.pais') });
  const { towns, regions: regs } = await sitesCalled(g, text, home, near, 5);
  // Lo que se llama justo así, delante; «León» es antes la ciudad que la provincia, y «Toscana» solo es la región
  for (const t of towns) out.push({ k: 'town', name: t.name, at: t.at, cc: t.cc, sub: countryName(t.cc) });
  for (const r of regs) out.push({ k: 'region', region: r, name: r.name, cc: r.cc, sub: msg('guias.region_de', { pais: countryName(r.cc) }) });
  const w = (d: Dest) => (fold(d.name) === f ? 0 : 1);
  return out.map((d, i) => ({ d, i })).sort((a, b) => w(a.d) - w(b.d) || a.i - b.i).map((x) => x.d).filter((d, i, l) => l.findIndex((o) => o.k === d.k && o.name === d.name && o.cc === d.cc && (o.k !== 'town' || dist(o.at, (d as typeof o).at) < 30000)) === i).slice(0, 5);
}

/** Avisa según llega: primero ciudades y regiones, que están en el teléfono, y después los monumentos. */
export async function findWorld(text: string, near: LngLat | null, signal: AbortSignal, put: (f: Finds) => void): Promise<void> {
  const home = (near && countryAt(near)) ?? 'ES', f: Finds = { dests: [], known: null, near: [], home: [], abroad: [], done: false, failed: false };
  const send = (p: Partial<Finds>) => { if (!signal.aborted) put(Object.assign(f, p) && { ...f }); };
  void destinations(text, near, home).then((dests) => send({ dests })).catch(() => {});
  const sort = (hits: Place[]) => {
    const l = hits.filter(visitable), a: Place[] = [], b: Place[] = [], c: Place[] = [];
    for (const p of l) { const cc = landOf(p); (near && dist(near, p.at) < 60000 ? a : !cc || cc === home ? b : c).push(p); }
    // En otra ciudad o en otro país, antes lo conocido en el mundo que lo que solo se llama igual; y a igualdad, como lo ha puesto el buscador
    const at = new Map(l.map((p, i) => [p, i])), worth = (p: Place) => ((p.imp ?? 0) >= 0.35 ? p.imp! : 0) + (p.quality === 'exact' ? 0.15 : p.quality === 'partial' ? -0.5 : 0) - at.get(p)! * 0.01, fame = (x: Place[]) => [...x].sort((p, q) => worth(q) - worth(p));
    const [k, k2] = fame(l), known = k && (k.imp ?? 0) >= 0.35 && k.quality !== 'partial' && l.length > 1 && worth(k) > (k2 ? worth(k2) : 0) + 0.04 && !a.includes(k) ? k : null, rest = (x: Place[]) => x.filter((p) => p !== known);
    return { known, near: a.slice(0, 8), home: rest(fame(b)).slice(0, 12), abroad: rest(fame(c)).slice(0, 14) };
  };
  try {
    const r = await searchLive(text, near, true, signal, (p) => send({ ...sort(p.hits), kind: asked(p.intent) }));
    send({ ...sort(r.hits), kind: asked(r.intent), done: true, failed: !r.hits.length && r.failed.includes('red') });
  } catch (e) { if (!signal.aborted) send({ done: true, failed: true }); void e; }
}
/** «Castillos de Escocia», «museos en Londres»: un tipo de los de la guía, de un lugar concreto. */
function asked(i: Intent): Finds['kind'] {
  const a = i.kind === 'category' ? i : i.also, type = a?.category && TYPE[a.category], t = type && TYPES.find((x) => x.id === type);
  return a?.where && t ? { type, label: t.label, where: a.where } : undefined;
}
