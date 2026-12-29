import type { Place } from '../types.ts';
import { dist, simplify, type BBox, type LngLat, type Line } from '../util/geo.ts';
import { health, HttpError, isAbort, request } from './http.ts';
import { describe } from './kinds.ts';
import type { Category } from '../search/catalog.ts';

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

export { CATEGORIES, groupOf, type Category } from '../search/catalog.ts';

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

const roads = new Map<string, Promise<LngLat[][]>>();
/** Por dónde va una carretera («A-66») en 60 km a la redonda, a trozos. Se recuerda mientras la app esté abierta: las carreteras no se mueven. */
export function roadLines(ref: string, at: LngLat, signal?: AbortSignal): Promise<LngLat[][]> {
  const key = `${ref}:${at[0].toFixed(1)}:${at[1].toFixed(1)}`, had = roads.get(key);
  if (had) return had;
  // En los mapas, unas veces «A-66», otras «A 66» o «A66»
  const [a, b] = ref.split('-'), q = `[out:json][timeout:20];way[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified)$"][ref~"(^|;) ?${a}[- ]?${b}( ?;|$)",i](around:60000,${at[1].toFixed(4)},${at[0].toFixed(4)});out geom qt 4000;`;
  const p = overpassRaw(q, signal).then((l) => l.map((e) => (e.geometry ?? []).filter(Boolean).map((g: { lon: number; lat: number }) => [g.lon, g.lat] as LngLat)).filter((l) => l.length > 1));
  roads.set(key, p);
  p.catch(() => roads.delete(key));
  return p;
}
