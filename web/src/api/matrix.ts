/** Tiempos y distancias reales entre varios puntos: del servidor de rutas o, sin conexión, del mapa descargado. */
import { getJson } from './http.ts';
import { straight, type Matrix, type TripMode } from '../explore/planner.ts';
import { conn } from '../state/net.ts';
import type { Truck } from '../truck/rules.ts';
import type { LngLat } from '../util/geo.ts';

const SERVER = 'https://valhalla1.openstreetmap.de/sources_to_targets';
const COSTING: Record<string, string> = { foot: 'pedestrian', bike: 'bicycle', car: 'auto', moto: 'motorcycle', truck: 'truck' };
const memo = new Map<string, Matrix>();
/** Matriz del servidor. Los pares sin camino quedan como infinito. */
export async function serverMatrix(pts: LngLat[], mode: string, signal?: AbortSignal, truck?: Truck): Promise<Matrix> {
  const key = `${mode}|${truck?.id ?? ''}|${pts.map((p) => p.map((x) => x.toFixed(4)).join()).join(';')}`, hit = memo.get(key);
  if (hit) return hit;
  const l = pts.map(([lon, lat]) => ({ lat: +lat.toFixed(6), lon: +lon.toFixed(6) })), c = COSTING[mode];
  const opts = truck ? { costing_options: { truck: { height: truck.height, width: truck.width, length: truck.length, weight: truck.weight, axle_load: truck.axle, axle_count: truck.axles, hazmat: truck.adr.on, top_speed: 90 } } } : {};
  const j = await getJson(`${SERVER}?json=${encodeURIComponent(JSON.stringify({ sources: l, targets: l, costing: c, units: 'kilometers', ...opts }))}`, { signal, timeout: 25000 });
  const rows: any[][] = j?.sources_to_targets;
  if (!Array.isArray(rows) || rows.length !== pts.length) throw new Error('matriz');
  const get = (f: (x: any) => number | null) => rows.map((r) => r.map((x) => { const v = f(x); return typeof v === 'number' ? v : Infinity; }));
  const m: Matrix = { min: get((x) => (x.time === null ? null : x.time / 60)), m: get((x) => (x.distance === null ? null : x.distance * 1000)), real: true };
  if (memo.size > 12) memo.delete(memo.keys().next().value!);
  memo.set(key, m);
  return m;
}
/** La mejor que se pueda conseguir ahora; `real` dice si es por calles o una estimación en línea recta. */
export async function matrixFor(pts: LngLat[], mode: TripMode, signal?: AbortSignal): Promise<Matrix> {
  if (conn.value !== 'offline') try { return await serverMatrix(pts, mode, signal); } catch (e) { if (signal?.aborted) throw e; }
  const { offlineMatrix } = await import('../offline/regions.ts');
  return (await offlineMatrix(pts, mode).catch(() => null)) ?? straight(pts, mode);
}
/** Lo mismo para el camión que se está usando, con sus medidas. Sin servidor no hay matriz de camión: antes null que la de un coche. */
export async function matrixOf(pts: LngLat[], mode: string, truck: Truck | null, signal?: AbortSignal): Promise<Matrix | null> {
  if (mode === 'truck') return truck && conn.value !== 'offline' ? serverMatrix(pts, 'truck', signal, truck).catch((e) => { if (signal?.aborted) throw e; return null; }) : null;
  return matrixFor(pts, mode as TripMode, signal);
}
