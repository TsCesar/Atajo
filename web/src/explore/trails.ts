/**
 * Rutas a pie señalizadas. El paquete de lugares trae cada una con su trazado aligerado (capa «senderos», tools/atlas/senderos.cpp): vale
 * para verla en el mapa, también sin conexión. Para seguirla andando hace falta el trazado exacto, que se pide a OpenStreetMap en el
 * momento; con el aligerado no se guía a nadie, porque ataja las curvas.
 */
import type { Sight } from '../api/explore.ts';
import { walkTime } from '../api/explore.ts';
import { overpassRaw } from '../api/overpass.ts';
import { atlas } from '../atlas/live.ts';
import type { Maneuver, Route } from '../types.ts';
import { decodePolyline, dist, Line, type LngLat } from '../util/geo.ts';

/** Tramos del trazado que trae el paquete, o [] si no está. */
export async function roughLine(s: Sight, signal?: AbortSignal): Promise<LngLat[][]> {
  const cc = s.live?.cc;
  if (!cc || !s.trail) return [];
  const { packs: [k] } = await atlas.packs([cc], signal);
  if (!k) return [];
  const e = 0.0005, ids = (await k.file.cellsIn('senderos', [s.at[0] - e, s.at[1] - e, s.at[0] + e, s.at[1] + e], signal)).map((c) => c.i), id = s.id.replace(/^osm:/, '');
  const p = (await k.file.cells('senderos', ids, signal)).find((x) => x.id === id);
  return (p?.tags?.linea ?? '').split(' ').filter(Boolean).map((l) => decodePolyline(l, 5)).filter((l) => l.length > 1);
}

const SKIP = /altern|excurs|approach|connect|variant|side|link/i;
/** Encadena los caminos de una relación en su orden, dando la vuelta al que haga falta. Un hueco de más de 60 m empieza otro tramo. */
export function chain(ways: LngLat[][]): LngLat[][] {
  const out: LngLat[][] = [], same = (a: LngLat, b: LngLat) => dist(a, b) < 1;
  ways.forEach((w0, i) => {
    let w = w0;
    if (w.length < 2) return;
    const cur = out[out.length - 1];
    if (!cur) {
      const n = ways[i + 1];
      if (n?.length && (same(w[0], n[0]) || same(w[0], n[n.length - 1])) && !same(w[w.length - 1], n[0]) && !same(w[w.length - 1], n[n.length - 1])) w = [...w].reverse();
      return void out.push([...w]);
    }
    const end = cur[cur.length - 1];
    if (!same(w[0], end) && dist(w[w.length - 1], end) < dist(w[0], end) && dist(w[w.length - 1], end) < 60) w = [...w].reverse();
    if (dist(w[0], end) < 60) cur.push(...(same(w[0], end) ? w.slice(1) : w)); else out.push([...w]);
  });
  return out;
}

/** Trazado exacto, de una pieza. null si no se ha podido leer o al mapa le faltan trozos: entonces no se guía. */
export async function exactLine(s: Sight, signal?: AbortSignal): Promise<LngLat[] | null> {
  const id = /^osm:r(\d+)$/.exec(s.id)?.[1];
  if (!id) return null;
  const els = await overpassRaw(`[out:json][timeout:25];rel(${id})->.r;.r out body;way(r.r);out geom;`, signal);
  const rel = els.find((e) => e.type === 'relation'), geo = new Map<number, LngLat[]>(els.filter((e) => e.type === 'way').map((e) => [e.id, (e.geometry ?? []).flatMap((p: any): LngLat[] => (p ? [[p.lon, p.lat]] : []))]));
  if (!rel) return null;
  const parts = chain((rel.members ?? []).filter((m: any) => m.type === 'way' && !SKIP.test(m.role ?? '')).map((m: any) => geo.get(m.ref) ?? []).filter((l: LngLat[]) => l.length > 1));
  return parts.length === 1 && parts[0].length > 1 ? parts[0] : null;
}

/** Una ruta a pie por ese trazado. No se recalcula: quien se sale tiene que volver al sendero, no ir por la carretera. */
export function trailRoute(s: Sight, coords: LngLat[]): Route {
  const line = new Line(coords), min = walkTime({ km: line.length / 1000, up: s.trail?.up }), per = (min * 60) / Math.max(1, line.length), name = s.trail?.ref ? `${s.trail.ref} · ${s.name}` : s.name;
  const steps: Maneuver[] = [{ type: 'depart', d: 0, name: s.name, refs: [], motorway: false }, { type: 'arrive', d: line.length, name: s.name, refs: [], motorway: false }];
  return {
    id: `sendero-${s.id}`, mode: 'foot', line, distance: line.length, duration: min * 60, live: false, delay: 0, steps, roads: [{ d: 0, name, refs: [], motorway: false }], limits: new Int16Array(coords.length), times: Float64Array.from(line.cum, (m) => m * per),
    laneHints: [], tunnels: [], tolls: [], ferry: false, motorwayShare: 0, stops: [line.length], summary: name, source: 'sendero',
  };
}
/** Varios tramos en una sola línea para dibujarlos. */
export const joined = (l: LngLat[][]): LngLat[] => l.flat();
