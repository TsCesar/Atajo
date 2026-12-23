/**
 * Incidencias de tráfico fuera de la red de la DGT, de las autoridades de carreteras que las publican como datos
 * abiertos: Euskadi, la ciudad de Madrid, Francia (red nacional), Países Bajos, Alemania (autopistas de la ruta),
 * Finlandia y Londres. Donde no hay fuente abierta no se enseña nada ni se da a entender que no pase nada.
 */
import type { Hazard } from '../types.ts';
import { cached } from '../offline/db.ts';
import type { LngLat } from '../util/geo.ts';
import { parseXml } from './feeds.ts';
import { autobahn, euskadi, finland, london, madrid } from './incidents.ts';
import { getJson, request } from './http.ts';

type Box = [number, number, number, number];
interface Source { id: string; box: Box; ttl: number; get: () => Promise<Hazard[]> }
const MIN = 60e3, inBox = (p: LngLat, b: Box) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3];
const gunzip = async (r: Response) => new Response(new Blob([await r.arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).text();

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
