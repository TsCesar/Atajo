/** La forma de las zonas descargadas: si un punto cae dentro y a cuánto queda. */
import { decodePolyline, pointInPolygon, type BBox, type LngLat } from '../util/geo.ts';

/** Contorno aproximado (1 km) de una zona. */
const cache = new Map<string, LngLat[][]>();
const ringsOf = (z: { p?: string[] }) => { const k = z.p![0]; let r = cache.get(k); if (!r) { r = z.p!.map((s) => decodePolyline(s, 2)); if (cache.size > 400) cache.clear(); cache.set(k, r); } return r; };
export function zoneHas(z: { p?: string[]; b: BBox }, at: LngLat): boolean {
  if (at[0] < z.b[0] || at[0] > z.b[2] || at[1] < z.b[1] || at[1] > z.b[3]) return false;
  return !z.p?.length || pointInPolygon(at, ringsOf(z));
}
/** Metros hasta la zona (0 si está dentro). Las vecinas comparten un margen de unos 3 km. */
export function zoneGap(z: { p?: string[]; b: BBox }, at: LngLat): number {
  if (zoneHas(z, at)) return 0;
  const k = Math.cos((at[1] * Math.PI) / 180) * 111320, box: LngLat[] = [[z.b[0], z.b[1]], [z.b[2], z.b[1]], [z.b[2], z.b[3]], [z.b[0], z.b[3]], [z.b[0], z.b[1]]];
  let best = Infinity;
  for (const r of z.p?.length ? ringsOf(z) : [box]) for (let i = 1; i < r.length; i++) {
    const ax = (r[i - 1][0] - at[0]) * k, ay = (r[i - 1][1] - at[1]) * 111320, vx = (r[i][0] - r[i - 1][0]) * k, vy = (r[i][1] - r[i - 1][1]) * 111320, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / l)) : 0;
    best = Math.min(best, Math.hypot(ax + t * vx, ay + t * vy));
  }
  return best;
}
