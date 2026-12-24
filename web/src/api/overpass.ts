import type { Place } from '../types.ts';
import { dist, simplify, type BBox, type LngLat, type Line } from '../util/geo.ts';
import { health, HttpError, isAbort, request } from './http.ts';
import { describe } from './kinds.ts';

// Dos instancias públicas, las dos en la Unión Europea (reciben la zona que se mira). Solo respaldo: las búsquedas salen de los
// paquetes de lugares
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
/** Si el primero no contesta en este tiempo se pregunta también al segundo, y vale la primera respuesta buena. */
const HEDGE = 3500;

export interface OsmElement {
  id: number;
  /** identificador propio, cuando no viene de una consulta en vivo */
  key?: string;
  type: 'node' | 'way' | 'relation';
  at: LngLat;
  tags: Record<string, string>;
}

/** Consulta a OpenStreetMap en vivo. Si un servidor está saturado se pasa al siguiente. */
export async function overpass(q: string, signal?: AbortSignal): Promise<OsmElement[]> {
  const els = await overpassRaw(q, signal);
  return els.flatMap((e: any) => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    return lat === undefined ? [] : [{ id: e.id, type: e.type, at: [lon, lat] as LngLat, tags: e.tags ?? {} }];
  });
}

/** Lo mismo, con los elementos tal cual (áreas, recuadros). */
export async function overpassRaw(q: string, signal?: AbortSignal): Promise<any[]> {
  // Un servidor que acaba de fallar tres veces seguidas descansa un minuto: se prueba antes el otro
  const order = [...SERVERS].sort((a, b) => Number(health.resting(new URL(a).hostname)) - Number(health.resting(new URL(b).hostname)));
  const ctl = new AbortController(), stop = () => ctl.abort();
  signal?.addEventListener('abort', stop);
  const ask = async (url: string) => {
    const r = await request(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q), timeout: 14000, signal: ctl.signal });
    // Saturado, a veces contesta 200 con una página o con un aviso y sin datos: eso no es «no hay nada»
    const j = await r.json().catch(() => { throw new HttpError('http', 502); });
    if (!Array.isArray(j.elements) || (!j.elements.length && /error|timed out|memory/i.test(j.remark ?? ''))) throw new HttpError('http', 503);
    return j.elements as any[];
  };
  try {
    return await new Promise<any[]>((ok, no) => {
      let left = order.length, started = 0, last: unknown;
      const next = () => {
        if (started >= order.length) return;
        ask(order[started++]).then(ok, (e) => { if (!isAbort(e) || signal?.aborted) last = e; if (--left === 0) no(last ?? e); else next(); });
      };
      next();
      setTimeout(next, HEDGE);
    });
  } finally {
    signal?.removeEventListener('abort', stop);
    // La que quede en marcha ya no hace falta: no ocupa ni la red ni el servidor
    ctl.abort();
  }
}

export interface Category {
  id: string;
  label: string;
  icon: string;
  filter: string[];
  /** radio de búsqueda inicial en metros */
  near: number;
  /** grupo en la lista completa de categorías */
  group?: string;
}

export const CATEGORIES: Category[] = [
  { id: 'fuel', label: 'Gasolineras', icon: 'fuel', filter: ['[amenity=fuel][access!~"private|no"]'], near: 4000 },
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
  { id: 'sights', label: 'Qué ver cerca', icon: 'attraction', filter: ['[tourism~"^(museum|attraction|viewpoint|gallery|zoo|theme_park)$"][name]', '[historic~"^(castle|monument|archaeological_site)$"][name]'], near: 3000 },
  // Lista completa (Atajo 2.0). Las farmacias de guardia no se incluyen: no hay datos abiertos fiables y actualizados.
  { id: 'services', label: 'Áreas de servicio y descanso', icon: 'fuel', filter: ['[highway~"^(services|rest_area)$"]'], near: 15000, group: 'Transporte' },
  { id: 'parking-free', label: 'Aparcamiento gratis', icon: 'parking', filter: ['[amenity=parking][fee=no][access!~"private|no|customers"]'], near: 1500, group: 'Transporte' },
  { id: 'parking-private', label: 'Parking de pago', icon: 'parking-paid', filter: ['[amenity=parking][fee=yes]', '[amenity=parking][parking=multi-storey]', '[amenity=parking][parking=underground]'], near: 1500, group: 'Transporte' },
  { id: 'motorhome', label: 'Áreas de autocaravanas', icon: 'campsite', filter: ['[tourism=caravan_site]', '[amenity=sanitary_dump_station]'], near: 15000, group: 'Transporte' },
  { id: 'repair', label: 'Talleres', icon: 'car-repair', filter: ['[shop~"^(car_repair|tyres)$"]'], near: 4000, group: 'Transporte' },
  { id: 'carwash', label: 'Lavado de coches', icon: 'car', filter: ['[amenity=car_wash]'], near: 4000, group: 'Transporte' },
  { id: 'rental', label: 'Alquiler de coches', icon: 'car-rental', filter: ['[amenity=car_rental]'], near: 5000, group: 'Transporte' },
  { id: 'airport', label: 'Aeropuertos', icon: 'airport', filter: ['[aeroway=aerodrome][iata]'], near: 60000, group: 'Transporte' },
  { id: 'train', label: 'Estaciones de tren', icon: 'rail', filter: ['[railway=station][station!~"subway|light_rail"][name]'], near: 8000, group: 'Transporte' },
  { id: 'bus', label: 'Estaciones de autobús', icon: 'bus', filter: ['[amenity=bus_station][name]'], near: 8000, group: 'Transporte' },
  { id: 'fastfood', label: 'Comida rápida', icon: 'fast-food', filter: ['[amenity=fast_food][name]'], near: 1500, group: 'Comida' },
  { id: 'bar', label: 'Bares', icon: 'bar', filter: ['[amenity~"^(bar|pub)$"][name]'], near: 900, group: 'Comida' },
  { id: 'bakery', label: 'Panaderías', icon: 'bakery', filter: ['[shop=bakery]'], near: 1200, group: 'Compras' },
  { id: 'mall', label: 'Centros comerciales', icon: 'shop', filter: ['[shop=mall][name]'], near: 10000, group: 'Compras' },
  { id: 'clinic', label: 'Centros de salud', icon: 'doctor', filter: ['[amenity~"^(clinic|doctors)$"]', '[healthcare=centre]'], near: 3000, group: 'Salud y emergencias' },
  { id: 'er', label: 'Urgencias', icon: 'hospital', filter: ['[amenity=hospital][emergency=yes]', '[healthcare=hospital][emergency=yes]'], near: 15000, group: 'Salud y emergencias' },
  { id: 'police', label: 'Policía y Guardia Civil', icon: 'police', filter: ['[amenity=police]'], near: 5000, group: 'Salud y emergencias' },
  { id: 'fire', label: 'Bomberos', icon: 'fire-station', filter: ['[amenity=fire_station]'], near: 8000, group: 'Salud y emergencias' },
  { id: 'post', label: 'Correos', icon: 'post', filter: ['[amenity=post_office]'], near: 3000, group: 'Servicios' },
  { id: 'townhall', label: 'Ayuntamientos', icon: 'town-hall', filter: ['[amenity=townhall]'], near: 8000, group: 'Servicios' },
  { id: 'laundry', label: 'Lavanderías', icon: 'laundry', filter: ['[shop~"^(laundry|dry_cleaning)$"]'], near: 2000, group: 'Servicios' },
  { id: 'camping', label: 'Campings', icon: 'campsite', filter: ['[tourism=camp_site][name]'], near: 15000, group: 'Alojamiento' },
  { id: 'industrial', label: 'Polígonos industriales', icon: 'industry', filter: ['[landuse=industrial][name]'], near: 15000, group: 'Servicios' },
  // Atajo Truck: salen de la capa «camion» de los paquetes de lugares
  { id: 'truck-parking', label: 'Aparcar el camión', icon: 'parking', filter: ['[amenity=parking][hgv~"^(yes|designated|official|only)$"][access!~"private|no"]', '[amenity=parking][parking=truck]', '[amenity=truck_stop]', '[highway=services][hgv!=no]', '[highway=rest_area][hgv!=no]'], near: 30000, group: 'Camión' },
  { id: 'truck-secure', label: 'Aparcamiento vigilado para camiones', icon: 'parking', filter: ['[amenity=parking][hgv~"^(yes|designated|official|only)$"][supervised~"^(yes|interval)$"]', '[amenity=parking][hgv~"^(yes|designated|official|only)$"][surveillance]'], near: 60000, group: 'Camión' },
  { id: 'truck-fuel', label: 'Gasóleo para camiones', icon: 'fuel', filter: ['[amenity=fuel][hgv~"^(yes|designated|only)$"]', '[amenity=fuel]["fuel:HGV_diesel"=yes]'], near: 25000, group: 'Camión' },
  { id: 'truck-adblue', label: 'AdBlue', icon: 'fuel', filter: ['[amenity=fuel]["fuel:adblue"=yes]'], near: 25000, group: 'Camión' },
  { id: 'truck-shower', label: 'Duchas', icon: 'toilet', filter: ['[amenity=shower]', '[highway~"^(services|rest_area)$"][shower~"^(yes|hot)$"]', '[amenity~"^(fuel|parking)$"][shower~"^(yes|hot)$"]'], near: 40000, group: 'Camión' },
  { id: 'truck-food', label: 'Restaurantes con sitio para camiones', icon: 'restaurant', filter: ['[amenity~"^(restaurant|fast_food)$"][hgv~"^(yes|designated)$"]'], near: 40000, group: 'Camión' },
  { id: 'truck-repair', label: 'Talleres de camiones', icon: 'car-repair', filter: ['[shop=truck_repair]', '["service:vehicle:truck_repair"=yes]', '[shop~"^(car_repair|tyres)$"][hgv~"^(yes|designated|only)$"]', '[shop~"^(car_repair|tyres)$"][name~"camion|truck|industriales",i]'], near: 40000, group: 'Camión' },
  { id: 'truck-wash', label: 'Lavadero de camiones', icon: 'car', filter: ['[amenity=car_wash][hgv~"^(yes|designated|only)$"]', '[amenity=car_wash][name~"camion|truck|industrial",i]'], near: 60000, group: 'Camión' },
  { id: 'truck-scale', label: 'Básculas', icon: 'industry', filter: ['[amenity=weighbridge]'], near: 60000, group: 'Camión' },
  { id: 'truck-logistics', label: 'Centros logísticos', icon: 'industry', filter: ['[industrial~"^(warehouse|logistics|distribution|port|depot|freight)$"]', '[office=logistics]'], near: 40000, group: 'Camión' },
  { id: 'museum', label: 'Museos', icon: 'museum', filter: ['[tourism=museum][name]'], near: 5000, group: 'Turismo y ocio' },
  { id: 'viewpoint', label: 'Miradores', icon: 'viewpoint', filter: ['[tourism=viewpoint]'], near: 8000, group: 'Turismo y ocio' },
  { id: 'park', label: 'Parques', icon: 'park', filter: ['[leisure~"^(park|nature_reserve)$"][name]'], near: 3000, group: 'Turismo y ocio' },
  { id: 'beach', label: 'Playas', icon: 'beach', filter: ['[natural=beach][name]'], near: 20000, group: 'Turismo y ocio' },
  { id: 'bank', label: 'Bancos', icon: 'bank', filter: ['[amenity=bank]'], near: 1500, group: 'Servicios' },
  { id: 'sport', label: 'Deporte', icon: 'pitch', filter: ['[leisure~"^(sports_centre|fitness_centre|sports_hall|stadium|swimming_pool)$"][name]'], near: 3000, group: 'Turismo y ocio' },
  { id: 'karting', label: 'Kartings', icon: 'flag-checkered', filter: ['[sport=karting]', '[leisure=track][sport=motor][name~"kart",i]'], near: 30000, group: 'Turismo y ocio' },
  { id: 'school', label: 'Colegios', icon: 'school', filter: ['[amenity~"^(school|college|university)$"][name]'], near: 2000, group: 'Servicios' },
];

/** Grupo de las categorías principales, para la lista completa. */
const BASE_GROUP: Record<string, string> = { fuel: 'Transporte', parking: 'Transporte', charge: 'Transporte', food: 'Comida', cafe: 'Comida', market: 'Compras', pharmacy: 'Salud y emergencias', hospital: 'Salud y emergencias', atm: 'Servicios', wc: 'Servicios', hotel: 'Alojamiento', sights: 'Turismo y ocio' };
export const groupOf = (c: Category) => c.group ?? BASE_GROUP[c.id] ?? 'Otros';

export const toPlace = (e: OsmElement): Place => ({ id: `osm:${e.type[0]}${e.id}`, osm: `${e.type[0]}${e.id}`, at: e.at, ...describe(e.tags) });

/** Sitios de una categoría cerca de un punto: si hay pocos, se amplía el radio. */
export async function nearby(c: Category, at: LngLat, signal?: AbortSignal): Promise<Place[]> {
  const ask = (r: number) =>
    overpass(`[out:json][timeout:20];(${c.filter.map((f) => `nwr(around:${r},${at[1]},${at[0]})${f};`).join('')});out center tags 80;`, signal);
  let els = await ask(c.near);
  if (els.length < 4) els = await ask(c.near * 5);
  return els.map(toPlace).sort((a, b) => dist(at, a.at) - dist(at, b.at));
}

/** Todos los sitios de una categoría dentro de un área de OpenStreetMap (un municipio), sin tope. */
export async function inArea(c: Category, area: number, signal?: AbortSignal): Promise<Place[]> {
  const els = await overpass(`[out:json][timeout:40];area(id:${area})->.m;(${c.filter.map((f) => `nwr(area.m)${f};`).join('')});out center tags;`, signal);
  return els.map(toPlace);
}

/** Sitios de una categoría alrededor de un punto en un radio dado (metros), hasta `max`. */
export async function around(c: Category, at: LngLat, r: number, signal?: AbortSignal, max = 300): Promise<Place[]> {
  const els = await overpass(`[out:json][timeout:25];(${c.filter.map((f) => `nwr(around:${Math.round(r)},${at[1]},${at[0]})${f};`).join('')});out center tags ${max};`, signal);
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
