/** Tiempos y distancias reales entre varios puntos: del servidor de rutas o, sin conexión, del mapa descargado. */
import { getJson } from './http.ts';
import { straight, type Matrix, type TripMode } from '../explore/planner.ts';
import { conn } from '../state/net.ts';
import type { Truck } from '../truck/rules.ts';
import type { LngLat } from '../util/geo.ts';

const SERVER = 'https://valhalla1.openstreetmap.de/sources_to_targets', TABLE = 'https://routing.openstreetmap.de';
const COSTING: Record<string, string> = { foot: 'pedestrian', bike: 'bicycle', car: 'auto', moto: 'motorcycle', truck: 'truck' };
const PROFILE: Record<string, string> = { foot: 'routed-foot/table/v1/foot', bike: 'routed-bike/table/v1/bike', car: 'routed-car/table/v1/driving', moto: 'routed-car/table/v1/driving' };
/** El servidor público de Valhalla admite cien parejas por petición: diez puntos contra diez (comprobado el 24/12/2026). */
const SIDE = 10;
const memo = new Map<string, Matrix>();
const num = (v: unknown, k: number) => (typeof v === 'number' ? v * k : Infinity);
const round = (p: LngLat) => p.map((x) => +x.toFixed(6)) as LngLat;

/** Una matriz entera de una vez: admite muchos más puntos, pero no sabe de camiones. */
async function table(pts: LngLat[], mode: string, signal?: AbortSignal): Promise<Matrix> {
  const j = await getJson(`${TABLE}/${PROFILE[mode]}/${pts.map((p) => round(p).join()).join(';')}?annotations=duration,distance`, { signal, timeout: 30000 });
  if (!Array.isArray(j?.durations) || !Array.isArray(j?.distances) || j.durations.length !== pts.length) throw new Error('matriz');
  return { min: j.durations.map((r: unknown[]) => r.map((v) => num(v, 1 / 60))), m: j.distances.map((r: unknown[]) => r.map((v) => num(v, 1))), real: true };
}
/** Por bloques de diez por diez, de uno en uno y sin prisa. */
async function blocks(pts: LngLat[], mode: string, signal?: AbortSignal, truck?: Truck): Promise<Matrix> {
  const l = pts.map(round).map(([lon, lat]) => ({ lat, lon })), n = pts.length, m: Matrix = { min: pts.map(() => new Array(n).fill(Infinity)), m: pts.map(() => new Array(n).fill(Infinity)), real: true };
  const opts = truck ? { costing_options: { truck: { height: truck.height, width: truck.width, length: truck.length, weight: truck.weight, axle_load: truck.axle, axle_count: truck.axles, hazmat: truck.adr.on, top_speed: 90 } } } : {};
  for (let a = 0; a < n; a += SIDE) for (let b = 0; b < n; b += SIDE) {
    if (a || b) await new Promise((ok) => setTimeout(ok, 1100));
    const j = await getJson(`${SERVER}?json=${encodeURIComponent(JSON.stringify({ sources: l.slice(a, a + SIDE), targets: l.slice(b, b + SIDE), costing: COSTING[mode], units: 'kilometers', ...opts }))}`, { signal, timeout: 25000 });
    const rows: any[][] = j?.sources_to_targets;
    if (!Array.isArray(rows) || rows.length !== Math.min(SIDE, n - a)) throw new Error('matriz');
    rows.forEach((r, i) => r.forEach((x, k) => { m.min[a + i][b + k] = num(x.time, 1 / 60); m.m[a + i][b + k] = num(x.distance, 1000); }));
  }
  return m;
}
/** Matriz del servidor. Los pares sin camino quedan como infinito. */
export async function serverMatrix(pts: LngLat[], mode: string, signal?: AbortSignal, truck?: Truck): Promise<Matrix> {
  const key = `${mode}|${truck?.id ?? ''}|${pts.map((p) => p.map((x) => x.toFixed(4)).join()).join(';')}`, hit = memo.get(key);
  if (hit) return hit;
  // Pocos puntos, o un camión: Valhalla. Muchos: el servicio de tablas, y si no contesta, Valhalla por bloques
  const few = () => blocks(pts, mode, signal, truck), or = (e: unknown, f: () => Promise<Matrix>) => { if (signal?.aborted) throw e; return f(); };
  const m = truck ? await few() : pts.length <= SIDE ? await few().catch((e) => or(e, () => table(pts, mode, signal))) : await table(pts, mode, signal).catch((e) => or(e, few));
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
