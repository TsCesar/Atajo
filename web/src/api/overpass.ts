import type { Place } from '../types.ts';
import { dist, simplify, type BBox, type LngLat, type Line } from '../util/geo.ts';
import { HttpError, isAbort, request } from './http.ts';
import { describe } from './kinds.ts';

const SERVERS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

export interface OsmElement {
  id: number;
  type: 'node' | 'way' | 'relation';
  at: LngLat;
  tags: Record<string, string>;
}

/** Consulta a OpenStreetMap en vivo. Si un servidor está saturado se pasa al siguiente. */
export async function overpass(q: string, signal?: AbortSignal): Promise<OsmElement[]> {
  let last: unknown;
  for (const url of SERVERS) {
    try {
      const r = await request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(q),
        timeout: 22000,
        signal,
      });
      const j = await r.json();
      return (j.elements ?? []).flatMap((e: any) => {
        const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
        return lat === undefined ? [] : [{ id: e.id, type: e.type, at: [lon, lat] as LngLat, tags: e.tags ?? {} }];
      });
    } catch (e) {
      if (isAbort(e)) throw e;
      last = e;
      if (e instanceof HttpError && e.kind === 'offline') break;
    }
  }
  throw last;
}

export interface Category {
  id: string;
  label: string;
  icon: string;
  filter: string[];
  /** radio de búsqueda inicial en metros */
  near: number;
}

export const CATEGORIES: Category[] = [
  { id: 'fuel', label: 'Gasolineras', icon: 'fuel', filter: ['[amenity=fuel]'], near: 4000 },
  { id: 'parking', label: 'Parking', icon: 'parking', filter: ['[amenity=parking][access!~"private|no|customers"][parking!~"street_side|lane"]'], near: 1200 },
  { id: 'food', label: 'Restaurantes', icon: 'restaurant', filter: ['[amenity~"^(restaurant|fast_food)$"][name]'], near: 900 },
  { id: 'cafe', label: 'Cafeterías', icon: 'cafe', filter: ['[amenity=cafe][name]'], near: 1000 },
  { id: 'market', label: 'Supermercados', icon: 'grocery', filter: ['[shop~"^(supermarket|convenience)$"][name]'], near: 1500 },
  { id: 'charge', label: 'Cargadores', icon: 'charging-station', filter: ['[amenity=charging_station]'], near: 4000 },
  { id: 'pharmacy', label: 'Farmacias', icon: 'pharmacy', filter: ['[amenity=pharmacy]'], near: 1500 },
  { id: 'hospital', label: 'Hospitales', icon: 'hospital', filter: ['[amenity=hospital]'], near: 8000 },
  { id: 'atm', label: 'Cajeros', icon: 'bank', filter: ['[amenity=atm]', '[amenity=bank][atm=yes]'], near: 1000 },
  { id: 'hotel', label: 'Hoteles', icon: 'lodging', filter: ['[tourism~"^(hotel|hostel|guest_house|motel)$"][name]'], near: 2000 },
  { id: 'wc', label: 'Aseos', icon: 'toilet', filter: ['[amenity=toilets][access!~"private|no"]'], near: 1500 },
  { id: 'sights', label: 'Qué ver', icon: 'attraction', filter: ['[tourism~"^(museum|attraction|viewpoint|gallery|zoo|theme_park)$"][name]', '[historic~"^(castle|monument|archaeological_site)$"][name]'], near: 3000 },
];

export const toPlace = (e: OsmElement): Place => ({ id: `osm:${e.type[0]}${e.id}`, osm: `${e.type[0]}${e.id}`, at: e.at, ...describe(e.tags) });

/** Sitios de una categoría cerca de un punto: si hay pocos, se amplía el radio. */
export async function nearby(c: Category, at: LngLat, signal?: AbortSignal): Promise<Place[]> {
  const ask = (r: number) =>
    overpass(`[out:json][timeout:20];(${c.filter.map((f) => `nwr(around:${r},${at[1]},${at[0]})${f};`).join('')});out center tags 80;`, signal);
  let els = await ask(c.near);
  if (els.length < 4) els = await ask(c.near * 5);
  return els.map(toPlace).sort((a, b) => dist(at, a.at) - dist(at, b.at));
}

export async function within(c: Category, b: BBox, signal?: AbortSignal): Promise<Place[]> {
  const box = `(${b[1].toFixed(5)},${b[0].toFixed(5)},${b[3].toFixed(5)},${b[2].toFixed(5)})`;
  const els = await overpass(`[out:json][timeout:20];(${c.filter.map((f) => `nwr${f}${box};`).join('')});out center tags 120;`, signal);
  return els.map(toPlace);
}

/** Sitios a pie de ruta, ordenados según aparecen en el camino. */
export async function alongRoute(c: Category, line: Line, from: number, signal?: AbortSignal): Promise<(Place & { ahead: number })[]> {
  const to = Math.min(line.length, from + 120000);
  const pts = simplify(line.slice(from, to), 60).slice(0, 160);
  const around = pts.map((p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(',');
  const els = await overpass(`[out:json][timeout:25];(${c.filter.map((f) => `nwr(around:450,${around})${f};`).join('')});out center tags 150;`, signal);
  return els
    .map((e) => ({ ...toPlace(e), ahead: (line.project(e.at, from, to)?.d ?? from) - from }))
    .sort((a, b) => a.ahead - b.ahead);
}

/** Ficha completa del sitio que se ha tocado en el mapa. */
export async function detailsAt(name: string, at: LngLat, signal?: AbortSignal): Promise<Place | null> {
  const n = name.replace(/["\\]/g, '.');
  const els = await overpass(`[out:json][timeout:12];nwr(around:80,${at[1]},${at[0]})[name="${n}"];out center tags 6;`, signal);
  const best = els.sort((a, b) => Object.keys(b.tags).length - Object.keys(a.tags).length)[0];
  return best ? { ...toPlace(best), at } : null;
}
