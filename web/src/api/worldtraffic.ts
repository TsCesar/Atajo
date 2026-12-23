/**
 * Incidencias de tráfico fuera de la red de la DGT, de las autoridades de carreteras que las publican como datos
 * abiertos: Euskadi, la ciudad de Madrid, Francia (red nacional), Países Bajos, Alemania (autopistas de la ruta),
 * Finlandia y Londres. Donde no hay fuente abierta no se enseña nada ni se da a entender que no pase nada.
 */
import type { Hazard, HazardKind } from '../types.ts';
import { cached } from '../offline/db.ts';
import type { LngLat } from '../util/geo.ts';
import { parseXml } from './feeds.ts';
import { getJson, request } from './http.ts';

type Box = [number, number, number, number];
interface Source { id: string; box: Box; ttl: number; get: () => Promise<Hazard[]> }
const MIN = 60e3, inBox = (p: LngLat, b: Box) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3];
const mk = (id: string, kind: HazardKind, at: LngLat, label: string, o: Partial<Hazard> = {}): Hazard => ({ id, kind, at, label, src: 'oficial', ...o });
const gunzip = async (r: Response) => new Response(new Blob([await r.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).text();

const EUS: [RegExp, HazardKind, string][] = [[/accidente/i, 'accident', 'Accidente'], [/retenci|caravana|congesti/i, 'jam', 'Retención'], [/obra|mantenimiento/i, 'works', 'Obras'], [/objeto|obst[aá]culo|vertido/i, 'object', 'Obstáculo en la calzada'], [/aver[ií]a|veh[ií]culo/i, 'stopped', 'Vehículo detenido'], [/nieve|hielo|niebla|viento|meteor/i, 'weather', 'Mal tiempo'], [/cort|cerrad/i, 'closed', 'Carretera cortada']];
/** Incidencias de Euskadi: las de hoy que siguen abiertas, los puertos con restricciones y las obras urbanas en curso. */
export const euskadi = (j: any, now = Date.now()): Hazard[] => (j?.incidences ?? []).flatMap((x: any) => {
  const at: LngLat = [+x.longitude, +x.latitude], t = Date.parse(x.startDate), end = x.endDate ? Date.parse(x.endDate) : NaN;
  if (!at[0] || !at[1] || !(t <= now)) return [];
  const pass = /puerto/i.test(x.incidenceType ?? ''), level = String(x.incidenceLevel ?? '');
  // Sin hora de fin, lo de hace más de ocho horas no se da por vigente (los puertos se publican una vez al día)
  if (Number.isFinite(end) ? end < now : now - t > (pass ? 24 : 8) * 3600e3) return [];
  const km = parseFloat(x.pkStart), o = { road: x.road?.replace(/\s+/g, ''), km: Number.isFinite(km) && km > 0 && km < 900 ? km : undefined, detail: x.direction && x.road ? `sentido ${x.direction}` : undefined, since: t };
  if (pass) {
    const car = /T: *([^:]+?)(?= [A-Z]:|$)/.exec(level)?.[1] ?? level;
    return /cerrad/i.test(car) ? [mk(`eus:${x.incidenceId}`, 'closed', at, 'Puerto cerrado', o)] : /cadena/i.test(car) ? [mk(`eus:${x.incidenceId}`, 'weather', at, 'Cadenas obligatorias', o)] : /precauci/i.test(car) ? [mk(`eus:${x.incidenceId}`, 'weather', at, 'Puerto con precaución', o)] : [];
  }
  const txt = `${x.incidenceType} ${x.cause ?? ''}`, k = EUS.find(([re]) => re.test(txt));
  return [mk(`eus:${x.incidenceId}`, k?.[1] ?? 'other', at, k?.[2] ?? 'Incidencia', o)];
});
const val = (b: string, t: string) => new RegExp(`<${t}>([^<]*)</${t}>`).exec(b)?.[1]?.trim() ?? '';
/** Incidencias de la ciudad de Madrid en curso. */
export const madrid = (xml: string, now = Date.now()): Hazard[] => (xml.match(/<Incidencia>[\s\S]*?<\/Incidencia>/g) ?? []).flatMap((b) => {
  const at: LngLat = [+val(b, 'longitud'), +val(b, 'latitud')], a = Date.parse(val(b, 'fh_inicio').slice(0, 19)), z = Date.parse(val(b, 'fh_final').slice(0, 19)), text = val(b, 'descripcion');
  if (!at[0] || !at[1] || now < a || (z > a && now > z)) return [];
  const works = val(b, 'es_obras') === 'S', crash = val(b, 'es_accidente') === 'S', closed = /corte total|cortad[ao]/i.test(text) && !/carril/i.test(text);
  return [mk(`mad:${val(b, 'id_incidencia')}`, closed ? 'closed' : crash ? 'accident' : works ? 'works' : 'other', at, closed ? 'Calle cortada' : crash ? 'Accidente' : works ? 'Obras' : 'Incidencia', { detail: text.slice(0, 220) || undefined, since: a || undefined })];
});
/** Autopistas alemanas: avisos y cortes de las que usa la ruta. */
export const autobahn = (j: any, road: string, now = Date.now()): Hazard[] => (j?.closure ?? j?.warning ?? j?.roadworks ?? []).flatMap((x: any) => {
  const at: LngLat = [+x.coordinate?.long, +x.coordinate?.lat], ext = String(x.extent ?? '').split(',').map(Number), t = x.startTimestamp ? Date.parse(x.startTimestamp) : undefined;
  if (!at[0] || x.future || (t && t > now + 1800e3)) return [];
  const closed = x.display_type === 'CLOSURE' || x.isBlocked === 'true', entry = /ENTRY_EXIT/.test(x.display_type ?? ''), text = `${x.title} ${(x.description ?? []).join(' ')}`;
  if (entry) return [];
  const kind: HazardKind = closed ? 'closed' : /unfall/i.test(text) ? 'accident' : /stau|stockend/i.test(text) ? 'jam' : x.display_type === 'ROADWORKS' ? 'works' : /gegenst|hindernis/i.test(text) ? 'object' : 'other';
  const label = { closed: 'Autopista cortada', accident: 'Accidente', jam: 'Retención', works: 'Obras', object: 'Obstáculo en la calzada', other: 'Aviso' }[kind as 'closed'] ?? 'Aviso';
  return [mk(`de:${x.identifier}`, kind, at, label, { road, since: t, ...(ext.length === 4 && ext.every(Number.isFinite) ? { at: [ext[1], ext[0]] as LngLat, to: [ext[3], ext[2]] as LngLat } : {}), detail: x.subtitle ? `sentido ${String(x.subtitle).split('->').pop()!.trim()}` : undefined })];
});
export const finland = (j: any): Hazard[] => (j?.features ?? []).flatMap((f: any) => {
  const p = f.properties ?? {}, c = JSON.stringify(f.geometry ?? '').match(/\[(-?[\d.]+),(-?[\d.]+)/), a = p.announcements?.[0];
  if (!c || !a || p.trafficAnnouncementType === 'ENDED') return [];
  const acc = /ACCIDENT/.test(p.trafficAnnouncementType ?? ''), closed = (a.features ?? []).some((x: any) => /suljettu|closed/i.test(x.name ?? x));
  return [mk(`fi:${p.situationId}`, closed ? 'closed' : acc ? 'accident' : 'other', [+c[1], +c[2]], closed ? 'Carretera cortada' : acc ? 'Accidente' : 'Incidencia', { road: a.locationDetails?.roadAddressLocation?.primaryPoint?.roadAddress?.road ? String(a.locationDetails.roadAddressLocation.primaryPoint.roadAddress.road) : undefined, since: Date.parse(p.releaseTime) || undefined })];
});
export const london = (j: any): Hazard[] => (Array.isArray(j) ? j : []).flatMap((x: any) => {
  const c = /\[(-?[\d.]+),(-?[\d.]+)\]/.exec(x.point ?? '');
  if (!c || !/^Active/.test(x.status ?? '')) return [];
  const kind: HazardKind = x.hasClosures ? 'closed' : /collision/i.test(x.category) ? 'accident' : /works/i.test(x.category) ? 'works' : 'other';
  return [mk(`tfl:${x.id}`, kind, [+c[1], +c[2]], { closed: 'Vía cortada', accident: 'Accidente', works: 'Obras' }[kind as 'closed'] ?? 'Incidencia', { road: x.corridorIds?.[0]?.toUpperCase(), since: Date.parse(x.startDateTime) || undefined })];
});

const day = () => new Date().toLocaleDateString('sv-SE').split('-').map(Number).join('/');
const SOURCES: Source[] = [
  { id: 'eus', box: [-3.5, 42.4, -1.6, 43.5], ttl: 5 * MIN, get: async () => (await Promise.all([1, 2, 3].map((p) => getJson(`https://api.euskadi.eus/traffic/v1.0/incidences/byDate/${day()}?_page=${p}`, { timeout: 12000 }).catch(() => null)))).flatMap((j) => euskadi(j)) },
  { id: 'mad', box: [-3.9, 40.3, -3.5, 40.65], ttl: 5 * MIN, get: async () => madrid(await (await request('https://informo.madrid.es/informo/tmadrid/incid_aytomadrid.xml', { timeout: 15000 })).text()) },
  { id: 'fr', box: [-5.2, 42.2, 8.3, 51.2], ttl: 6 * MIN, get: async () => parseXml('parseIncidentsX', await (await request('https://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml', { timeout: 30000 })).text()) },
  { id: 'nl', box: [3.3, 50.7, 7.3, 53.6], ttl: 5 * MIN, get: async () => parseXml('parseIncidentsX', await gunzip(await request('https://opendata.ndw.nu/actueel_beeld.xml.gz', { timeout: 30000 }))) },
  { id: 'fi', box: [19, 59.7, 31.6, 70.1], ttl: 5 * MIN, get: async () => finland(await getJson('https://tie.digitraffic.fi/api/traffic-message/v1/messages?inactiveHours=0&includeAreaGeometry=false&situationType=TRAFFIC_ANNOUNCEMENT', { timeout: 15000, headers: { 'Digitraffic-User': 'Atajo' } })) },
  { id: 'tfl', box: [-0.55, 51.28, 0.35, 51.7], ttl: 5 * MIN, get: async () => london(await getJson('https://api.tfl.gov.uk/Road/all/Disruption', { timeout: 15000 })) },
];
export const coveredBy = (p: LngLat) => SOURCES.filter((s) => inBox(p, s.box)).map((s) => s.id);

/** Incidencias abiertas cerca de unos puntos. `refs`: números de carretera de la ruta, para las autopistas alemanas. */
export async function worldIncidents(around: LngLat[], refs: string[] = []): Promise<{ list: Hazard[]; asked: number; ok: number }> {
  const src = SOURCES.filter((s) => around.some((p) => inBox(p, s.box)));
  const de = around.some((p) => inBox(p, [5.8, 47.2, 15.1, 55.1])) ? [...new Set(refs.map((r) => r.replace(/\s+/g, '').toUpperCase()).filter((r) => /^A\d{1,3}$/.test(r)))].slice(0, 6) : [];
  // Una incidencia de hace más de una hora ya no se enseña como actual
  const fresh = (r: { v: Hazard[]; t: number }) => (Date.now() - r.t < 60 * MIN ? r.v : []);
  const jobs = [
    ...src.map((s) => cached<Hazard[]>(`trafico:${s.id}`, s.ttl, s.get).then(fresh)),
    ...de.flatMap((road) => (['closure', 'warning'] as const).map((k) => cached<Hazard[]>(`trafico:de:${road}:${k}`, 5 * MIN, async () => autobahn(await getJson(`https://verkehr.autobahn.de/o/autobahn/${road}/services/${k}`, { timeout: 12000 }), road)).then(fresh))),
  ];
  const got = await Promise.allSettled(jobs);
  return { list: got.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])), asked: jobs.length, ok: got.filter((r) => r.status === 'fulfilled').length };
}
