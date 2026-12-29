/**
 * Agenda: qué hay estos días cerca de un sitio. Solo agendas públicas y abiertas que se pueden reutilizar, y
 * solo donde existen: Castilla y León, Euskadi, Cataluña, la ciudad de Madrid y Francia. En los demás sitios
 * la app no enseña agenda (no hay datos abiertos equivalentes); no se rellena con nada.
 */
import { msg } from '../i18n/index.ts';
import { getJson } from './http.ts';
import { cached } from '../offline/db.ts';
import { dist, type LngLat } from '../util/geo.ts';

export interface Happening {
  id: string; title: string; at: LngLat;
  place?: string; town?: string;
  /** AAAA-MM-DD */
  from: string; to: string;
  time?: string; price?: string; free?: boolean; kind?: string; url?: string;
}
type Src = { id: string; credit: string; box: [number, number, number, number]; get: (at: LngLat, km: number, a: string, b: string, signal?: AbortSignal) => Promise<Happening[]> };

const day = (t: number) => new Date(t).toLocaleDateString('sv-SE');
const clean = (s?: string | null) => (s ? s.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : '');
const FREE = /grat[iu]|entrada libre|lliure|acceso libre|doan/i;
const boxAt = (at: LngLat, km: number) => { const dy = km / 111, dx = dy / Math.cos((at[1] * Math.PI) / 180); return [at[0] - dx, at[1] - dy, at[0] + dx, at[1] + dy].map((x) => +x.toFixed(4)); };
const q = (o: Record<string, string>) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');

export const jcyl = (j: any): Happening[] => (j?.results ?? []).map((x: any) => ({
  id: `jcyl:${x.enlace_contenido?.match(/(\d{8,})\/Comunicacion/)?.[1] ?? x.titulo + x.fecha_inicio}`, title: clean(x.titulo), at: [x.longitud, x.latitud], place: clean(x.lugar_celebracion) || undefined, town: x.nombre_localidad ?? undefined,
  from: x.fecha_inicio, to: x.fecha_fin ?? x.fecha_inicio, time: clean(x.hora_inicio) || undefined, price: clean(x.precio) || undefined, free: x.precio ? FREE.test(x.precio) : undefined, kind: x.categoria ?? undefined, url: x.enlace_contenido ?? undefined,
}));
export const euskadi = (j: any): Happening[] => (j?.items ?? []).flatMap((x: any) => {
  const at: LngLat = [+x.municipalityLongitude, +x.municipalityLatitude];
  return at[0] && at[1] ? [{ id: `eus:${x.id}`, title: clean(x.nameEs || x.nameEu), at, place: clean(x.placeEs) || undefined, town: x.municipalityEs, from: x.startDate.slice(0, 10), to: (x.endDate ?? x.startDate).slice(0, 10), time: clean(x.openingHoursEs) || undefined, price: clean(x.priceEs) || undefined, free: x.priceEs ? FREE.test(x.priceEs) : undefined, kind: x.typeEs, url: x.sourceUrlEs || x.urlEventEs || undefined }] : [];
});
const CAT: Record<string, string> = { teatre: msg('agenda.teatro'), concerts: msg('agenda.conciertos'), exposicions: msg('agenda.exposiciones'), infantil: msg('agenda.infantil'), nadal: msg('agenda.navidad'), 'fires-i-mercats': msg('agenda.ferias_y_mercados'), festes: msg('agenda.fiestas'), dansa: msg('agenda.danza'), cinema: msg('agenda.cine'), conferencies: msg('agenda.conferencias'), 'rutes-i-visites': msg('agenda.rutas_y_visitas'), gastronomia: msg('agenda.gastronomia') };
export const cataluna = (j: any): Happening[] => (Array.isArray(j) ? j : []).flatMap((x: any) => {
  const c = String(x.tags_categor_es ?? '').split(',').map((s) => s.split('/').pop()!).find((s) => CAT[s]);
  return x.latitud ? [{ id: `cat:${x.codi}`, title: clean(x.denominaci), at: [+x.longitud, +x.latitud] as LngLat, place: clean(x.espai) || undefined, from: x.data_inici.slice(0, 10), to: (x.data_fi ?? x.data_inici).slice(0, 10), time: clean(x.horari) || undefined, price: x.gratuita === 'Sí' ? msg('agenda.gratis') : clean(x.entrades) || undefined, free: x.gratuita === 'Sí' ? true : x.gratuita === 'No' ? false : undefined, kind: c ? CAT[c] : undefined, url: x.enlla_os ? String(x.enlla_os).split(',')[0] : undefined }] : [];
});
export const madrid = (j: any): Happening[] => (j?.['@graph'] ?? []).flatMap((x: any) => (x.location?.latitude ? [{ id: `mad:${x.id}`, title: clean(x.title), at: [x.location.longitude, x.location.latitude] as LngLat, place: clean(x['event-location']) || undefined, town: 'Madrid', from: x.dtstart.slice(0, 10), to: x.dtend.slice(0, 10), time: x.time || undefined, price: x.free ? msg('agenda.gratis') : clean(x.price) || undefined, free: !!x.free, url: x.link }] : []));
export const francia = (j: any): Happening[] => (j?.results ?? []).map((x: any) => ({ id: `fr:${x.uid}`, title: clean(x.title_fr), at: [x.location_coordinates.lon, x.location_coordinates.lat], place: x.location_name ?? undefined, town: x.location_city ?? undefined, from: x.firstdate_begin.slice(0, 10), to: x.lastdate_end.slice(0, 10), time: x.daterange_fr ?? undefined, price: clean(x.conditions_fr).slice(0, 90) || undefined, free: x.conditions_fr && FREE.test(x.conditions_fr) ? true : undefined, url: x.canonicalurl }));

const SOURCES: Src[] = [
  { id: 'jcyl', credit: 'Junta de Castilla y León (CC BY 4.0)', box: [-7.1, 40.0, -1.7, 43.3], get: async (at, km, a, b, signal) => { const x = boxAt(at, km); return jcyl(await getJson(`https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets/eventos-de-la-agenda-cultural-categorizados-y-geolocalizados/records?${q({ select: 'titulo,fecha_inicio,fecha_fin,hora_inicio,precio,categoria,lugar_celebracion,latitud,longitud,nombre_localidad,enlace_contenido', where: `latitud>${x[1]} and latitud<${x[3]} and longitud>${x[0]} and longitud<${x[2]} and fecha_inicio<=date'${b}' and (fecha_inicio>=date'${a}' or fecha_fin>=date'${a}')`, order_by: 'fecha_inicio desc', limit: '100' })}`, { signal, timeout: 12000 })); } },
  // La API de Euskadi no filtra por distancia: se leen los próximos y se eligen aquí
  { id: 'eus', credit: 'Open Data Euskadi, Kulturklik (CC BY 4.0)', box: [-3.5, 42.4, -1.6, 43.5], get: async () => (await cached('agenda:eus', 6 * 3600e3, async () => (await Promise.all([1, 2, 3, 4].map((p) => getJson(`https://api.euskadi.eus/culture/events/v1.0/events/upcoming?_elements=100&_page=${p}`, { timeout: 15000 })))).flatMap(euskadi))).v },
  { id: 'cat', credit: 'Generalitat de Catalunya, Agenda cultural', box: [0.1, 40.4, 3.4, 42.9], get: async (at, km, a, b, signal) => { const x = boxAt(at, km); return cataluna(await getJson(`https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json?${q({ $limit: '120', $order: 'data_inici DESC', $select: 'codi,denominaci,data_inici,data_fi,horari,gratuita,entrades,espai,latitud,longitud,tags_categor_es,enlla_os', $where: `data_fi>='${a}' AND data_inici<='${b}' AND latitud::number>${x[1]} AND latitud::number<${x[3]} AND longitud::number>${x[0]} AND longitud::number<${x[2]}` })}`, { signal, timeout: 15000 })); } },
  { id: 'mad', credit: 'Ayuntamiento de Madrid', box: [-3.9, 40.3, -3.5, 40.65], get: async () => (await cached('agenda:mad', 12 * 3600e3, async () => madrid(await getJson('https://datos.madrid.es/egob/catalogo/206974-0-agenda-eventos-culturales-100.json', { timeout: 25000 })))).v },
  { id: 'fr', credit: 'OpenAgenda (Licence Ouverte)', box: [-5.2, 41.3, 9.7, 51.2], get: async (at, km, a, b, signal) => francia(await getJson(`https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records?${q({ select: 'uid,title_fr,daterange_fr,firstdate_begin,lastdate_end,conditions_fr,location_name,location_city,location_coordinates,canonicalurl', where: `within_distance(location_coordinates,geom'POINT(${at[0].toFixed(4)} ${at[1].toFixed(4)})',${Math.min(15, km)}km) and firstdate_begin<=date'${b}' and lastdate_end>=date'${a}'`, order_by: 'firstdate_begin desc', limit: '80' })}`, { signal, timeout: 15000 })) },
];

/** Actos de los próximos días cerca de un punto, los que duran poco y empiezan antes, primero. null si allí no hay agenda abierta. */
export async function eventsNear(at: LngLat, o: { km?: number; days?: number; now?: number; signal?: AbortSignal } = {}): Promise<{ list: Happening[]; credit: string } | null> {
  const km = o.km ?? 20, now = o.now ?? Date.now(), a = day(now), b = day(now + (o.days ?? 10) * 86400e3);
  const srcs = SOURCES.filter((s) => at[0] > s.box[0] && at[0] < s.box[2] && at[1] > s.box[1] && at[1] < s.box[3]);
  if (!srcs.length) return null;
  const got = await Promise.allSettled(srcs.map((s) => s.get(at, km, a, b, o.signal)));
  if (o.signal?.aborted) throw new DOMException('', 'AbortError');
  const used: string[] = [], list: Happening[] = [];
  got.forEach((r, i) => {
    if (r.status !== 'fulfilled') return;
    const l = r.value.filter((x) => x.title && x.to >= a && x.from <= b && dist(x.at, at) < km * 1000);
    if (l.length) { used.push(srcs[i].credit); list.push(...l); }
  });
  if (got.every((r) => r.status === 'rejected')) throw new Error('agenda');
  const span = (x: Happening) => (Date.parse(x.to) - Date.parse(x.from)) / 86400e3;
  const seen = new Set<string>();
  return { list: list.filter((x) => { const k = `${x.title.toLowerCase()}|${x.place ?? ''}`; return !seen.has(k) && !!seen.add(k); }).sort((x, y) => Number(span(x) > 21) - Number(span(y) > 21) || (x.from < a ? a : x.from).localeCompare(y.from < a ? a : y.from) || dist(x.at, at) - dist(y.at, at)), credit: used.join(' · ') };
}
