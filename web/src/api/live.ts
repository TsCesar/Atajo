import { motorized } from '../types.ts';
import type { Route } from '../types.ts';
import { simplify, type LngLat } from '../util/geo.ts';
import { getJson, request } from './http.ts';

/**
 * Tiempo con tráfico en directo para una ruta ya trazada (TomTom Routing, con la clave del usuario).
 * Se mandan puntos de apoyo para que TomTom valore esa misma ruta y no otra.
 */
export async function withTraffic(r: Route, key: string): Promise<Route> {
  if (!key || !motorized(r.mode)) return r;
  let pts = simplify(r.line.coords, 12);
  for (let tol = 30; pts.length > 400; tol *= 2) pts = simplify(r.line.coords, tol);
  const a = pts[0], b = pts[pts.length - 1], f = (p: LngLat) => `${p[1].toFixed(6)},${p[0].toFixed(6)}`;
  const j = await (
    await request(`https://api.tomtom.com/routing/1/calculateRoute/${f(a)}:${f(b)}/json?key=${encodeURIComponent(key)}&traffic=true&travelMode=car&computeTravelTimeFor=all`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supportingPoints: pts.map(([longitude, latitude]) => ({ latitude, longitude })) }),
      timeout: 12000,
    })
  ).json();
  const s = j?.routes?.[0]?.summary;
  if (!s?.travelTimeInSeconds || Math.abs(s.lengthInMeters - r.distance) > r.distance * 0.25) return r;
  return { ...r, duration: s.travelTimeInSeconds, delay: s.trafficDelayInSeconds ?? 0, live: true };
}

export interface RoadHere {
  name: string;
  limit: number;
  /** autopista o autovía */
  fast?: boolean;
}

/** Calle y límite donde estamos, para conducir sin destino. */
export async function roadAt(at: LngLat, brg: number): Promise<RoadHere | null> {
  const q = { locations: [{ lat: +at[1].toFixed(6), lon: +at[0].toFixed(6), heading: Math.round(brg), heading_tolerance: 45 }], costing: 'auto', verbose: true };
  const j = await getJson(`https://valhalla1.openstreetmap.de/locate?json=${encodeURIComponent(JSON.stringify(q))}`, { timeout: 8000 });
  const e = (j?.[0]?.edges ?? []).filter((x: any) => Math.abs(((x.heading - brg + 540) % 360) - 180) < 60).sort((x: any, y: any) => x.distance - y.distance)[0];
  if (!e || e.distance > 30) return null;
  const names: string[] = e.edge_info?.names ?? [];
  const ref = names.find((n) => /^[A-Z]{1,3}-?\d/.test(n));
  return { name: ref ?? names[0] ?? '', limit: typeof e.edge_info?.speed_limit === 'number' ? e.edge_info.speed_limit : 0, fast: e.edge?.classification?.classification === 'motorway' };
}
