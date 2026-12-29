/**
 * Búsqueda sin conexión en una región descargada: calles, portales, lugares y establecimientos
 * (search.json, generado por tools/regiones/build_region.py). Sin red, sin servicios externos.
 */
import type { Place } from '../types.ts';
import { meters, snap } from './router.ts';
import type { Graph } from './graph.ts';
import { nameOf } from './graph.ts';
import { fold } from '../search/text.ts';
import { own } from '../util/own.ts';

type P = [number, number];
export interface OfflineIndex {
  names: string[];
  places: [number, number, number, number, number][];
  streets: [number, number, number, number][];
  addresses: [number, string, number, number, number][];
  pois: [number, string, number, number, Record<string, string>, string][];
  tokens: (string[] | undefined)[];
  byStreet: Map<number, number[]>;
}

const STOP = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'en', 'a', 'al', 'd', 'l']);
const ABBR: Record<string, string> = {
  c: 'calle', cl: 'calle', cll: 'calle', av: 'avenida', avd: 'avenida', avda: 'avenida', pza: 'plaza', pl: 'plaza', plz: 'plaza',
  ctra: 'carretera', cra: 'carretera', po: 'paseo', pso: 'paseo', ps: 'paseo', glta: 'glorieta', trav: 'travesia', cmno: 'camino', str: 'strasse',
};

/** Palabras sin tildes ni signos, en minúsculas: «Avda. de la Constitución» → ['avenida', 'constitucion']; «ulica Łódzka», 'lodzka'. */
export function words(s: string): string[] {
  return fold(s.replace(/['’´`]/g, ' '))
    .replace(/ñ/g, 'n')
    .split(' ')
    .filter(Boolean)
    .map((w) => own(ABBR, w) ?? w)
    .filter((w) => !STOP.has(w));
}

export function parseIndex(j: any): OfflineIndex {
  if (!j || j.v !== 1 || !Array.isArray(j.names)) throw new Error('Índice de búsqueda no válido');
  const byStreet = new Map<number, number[]>();
  (j.addresses as OfflineIndex['addresses']).forEach((a, i) => { const l = byStreet.get(a[0]); if (l) l.push(i); else byStreet.set(a[0], [i]); });
  return { names: j.names, places: j.places, streets: j.streets, addresses: j.addresses, pois: j.pois, tokens: [], byStreet };
}

const tok = (ix: OfflineIndex, i: number) => (ix.tokens[i] ??= words(ix.names[i]));
/** Parte ya en palabras todos los nombres: así la primera búsqueda no paga por las demás. */
export function warmIndex(ix: OfflineIndex): void { for (let i = 0; i < ix.names.length; i++) tok(ix, i); }

/** Todas las palabras buscadas son el principio de alguna palabra del nombre. Devuelve la calidad (0: no). */
function matches(q: string[], t: string[], extra?: string[]): number {
  if (!q.length) return 0;
  let s = 0;
  for (const w of q) {
    let best = 0;
    for (const x of t) if (x === w) { best = 3; break; } else if (x.startsWith(w)) best = Math.max(best, 2);
    if (!best && extra) for (const x of extra) if (x.startsWith(w)) best = 1;
    if (!best) return 0;
    s += best;
  }
  return s / q.length;
}

const PLACE_KIND = ['Ciudad', 'Ciudad', 'Pueblo', 'Barrio', 'Barrio', 'Aldea', 'Paraje'];
const PLACE_ICON = ['city', 'town', 'village', 'residential-community', 'residential-community', 'village', 'marker'];
const PLACE_BOOST = [60, 45, 35, 25, 20, 15, 10];
export const POI_LABEL: Record<string, [string, string]> = {
  fuel: ['Gasolinera', 'fuel'], charge: ['Punto de recarga', 'charging-station'], parking: ['Aparcamiento', 'parking'],
  restaurant: ['Restaurante', 'restaurant'], fastfood: ['Comida rápida', 'fast-food'], cafe: ['Cafetería', 'cafe'], bar: ['Bar', 'bar'],
  pharmacy: ['Farmacia', 'pharmacy'], er: ['Hospital', 'hospital'], clinic: ['Centro de salud', 'doctor'], police: ['Policía', 'police'],
  fire: ['Bomberos', 'fire-station'], post: ['Correos', 'post'], atm: ['Cajero', 'bank'], wc: ['Aseos', 'toilet'],
  supermarket: ['Supermercado', 'grocery'], bakery: ['Panadería', 'bakery'], mall: ['Centro comercial', 'shop'], repair: ['Taller', 'car-repair'],
  carwash: ['Lavado de coches', 'car'], hotel: ['Alojamiento', 'lodging'], camping: ['Camping', 'campsite'], museum: ['Museo', 'museum'],
  viewpoint: ['Mirador', 'viewpoint'], sight: ['Lugar de interés', 'attraction'], park: ['Parque', 'park'], train: ['Estación de tren', 'rail'],
  bus: ['Estación de autobús', 'bus'], airport: ['Aeropuerto', 'airport'], services: ['Área de servicio', 'highway-rest-area'],
};

const at = (lon: number, lat: number): P => [lon / 1e5, lat / 1e5];

function poiPlace(ix: OfflineIndex, i: number, region: string): Place {
  const [n, cat, lon, lat, info, oid] = ix.pois[i], [label, icon] = POI_LABEL[cat] ?? ['Lugar', 'marker'];
  const street = info['addr:street'] ? `${info['addr:street']}${info['addr:housenumber'] ? ' ' + info['addr:housenumber'] : ''}` : undefined;
  const tags: Record<string, string> = {};
  for (const [k, v] of Object.entries(info)) tags[k.replace(/^contact:/, '')] = v;
  return { id: `off:${region}:${oid}`, name: ix.names[n] || label, kind: label, icon, address: street, at: at(lon, lat), tags, osm: oid.replace(/^n/, 'node/').replace(/^w/, 'way/') };
}

/** Busca un texto. `near` ordena por cercanía cuando la calidad es parecida. */
export function searchOffline(ix: OfflineIndex, text: string, near: P | null, region: string, limit = 10): Place[] {
  const all = words(text), num = all.find((w) => /^\d+[a-z]?$/.test(w)), q = all.filter((w) => w !== num);
  if (!q.length) return [];
  const out: { p: Place; s: number }[] = [];
  const dpen = (p: P) => (near ? Math.log10(meters(near, p) / 1000 + 1) * 8 : 0);

  ix.places.forEach(([n, k, lon, lat, pop], i) => {
    const m = matches(q, tok(ix, n));
    if (!m) return;
    const p = at(lon, lat);
    out.push({ p: { id: `off:${region}:pl${i}`, name: ix.names[n], kind: PLACE_KIND[k] ?? 'Lugar', icon: PLACE_ICON[k] ?? 'marker', at: p }, s: m * 20 + PLACE_BOOST[k] + Math.log10(pop + 1) * 3 - dpen(p) });
  });
  const streetHits: [number, number][] = [];
  ix.streets.forEach(([n, lon, lat, pl], i) => {
    const m = matches(q, tok(ix, n), pl ? tok(ix, pl) : undefined);
    if (!m) return;
    streetHits.push([i, m]);
    const p = at(lon, lat);
    out.push({ p: { id: `off:${region}:st${i}`, name: ix.names[n], kind: 'Calle', icon: 'marker', address: ix.names[pl] || undefined, at: p }, s: m * 20 + 30 - dpen(p) });
  });
  // Con número: el portal de esa calle
  if (num) {
    for (const [i, m] of streetHits) {
      const [n, lon, lat] = ix.streets[i];
      let best = -1, bd = Infinity;
      for (const a of ix.byStreet.get(n) ?? []) {
        if (ix.addresses[a][1].toLowerCase().replace(/\s+/g, '') !== num) continue;
        const d = meters(at(lon, lat), at(ix.addresses[a][2], ix.addresses[a][3]));
        if (d < bd) { bd = d; best = a; }
      }
      if (best < 0 || bd > 3000) continue;
      const [sn, hn, alon, alat, city] = ix.addresses[best], p = at(alon, alat);
      // Por encima de la calle: con número se busca el portal
      out.push({ p: { id: `off:${region}:ad${best}`, name: `${ix.names[sn]}, ${hn}`, kind: 'Dirección', icon: 'home', address: ix.names[city] || undefined, at: p }, s: m * 20 + 45 - dpen(p) });
    }
  }
  ix.pois.forEach((r, i) => {
    const m = matches(q, tok(ix, r[0]), POI_LABEL[r[1]] ? words(POI_LABEL[r[1]][0]) : undefined);
    if (!m) return;
    const p = at(r[2], r[3]);
    out.push({ p: poiPlace(ix, i, region), s: m * 20 + 18 - dpen(p) * 1.5 });
  });
  out.sort((a, b) => b.s - a.s);
  // Una calle larga puede salir varias veces: se dejan las de sitios distintos
  const seen: Place[] = [];
  for (const { p } of out) {
    if (seen.some((x) => x.name === p.name && x.kind === p.kind && meters(x.at, p.at) < 400)) continue;
    seen.push(p);
    if (seen.length >= limit) break;
  }
  return seen;
}

/** Establecimientos de una categoría alrededor de un punto. */
export function poisNear(ix: OfflineIndex, cats: string[], p: P, radius: number, region: string): Place[] {
  const out: { pl: Place; d: number }[] = [];
  ix.pois.forEach((r, i) => {
    if (!cats.includes(r[1])) return;
    const d = meters(p, at(r[2], r[3]));
    if (d <= radius) out.push({ pl: poiPlace(ix, i, region), d });
  });
  return out.sort((a, b) => a.d - b.d).map((x) => x.pl);
}

/** Qué hay en un punto: el portal más cercano, o la calle, o el pueblo. */
export function reverseOffline(ix: OfflineIndex, g: Graph | null, p: P, region: string): Place | null {
  let best = -1, bd = 45;
  ix.addresses.forEach((a, i) => {
    const d = meters(p, at(a[2], a[3]));
    if (d < bd) { bd = d; best = i; }
  });
  if (best >= 0) {
    const [sn, hn, , , city] = ix.addresses[best];
    return { id: `off:${region}:ad${best}`, name: `${ix.names[sn]}, ${hn}`, kind: 'Dirección', icon: 'home', address: ix.names[city] || undefined, at: p };
  }
  if (g) {
    const s = snap(g, p, null, 80)[0];
    const name = s && nameOf(g, s.e);
    if (name) return { id: `off:${region}:pt${p.join()}`, name, kind: 'Calle', icon: 'marker', address: nearPlace(ix, p) || undefined, at: p };
  }
  const pl = nearPlace(ix, p);
  return pl ? { id: `off:${region}:pt${p.join()}`, name: pl, kind: 'Lugar', icon: 'marker', at: p } : null;
}

function nearPlace(ix: OfflineIndex, p: P): string {
  let best = '', bd = 5000;
  for (const [n, k, lon, lat] of ix.places) {
    if (k > 4) continue;
    const d = meters(p, at(lon, lat));
    if (d < bd) { bd = d; best = ix.names[n]; }
  }
  return best;
}
