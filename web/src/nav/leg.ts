/** Un tramo de una ruta con paradas, como si fuera una ruta suelta: de la parada anterior (o la salida) a la siguiente. */
import type { Maneuver, Route } from '../types.ts';
import { Line } from '../util/geo.ts';

export function legOf(r: Route, n: number): Route | null {
  const a = n ? r.stops[n - 1] : 0, b = r.stops[n];
  if (!(b - a > 5)) return null;
  const line = new Line(r.line.slice(a, b)), k = line.coords.length, i0 = r.line.indexAt(a + 0.01);
  /** segundos hasta un punto de la ruta entera */
  const at = (d: number) => { const i = Math.min(r.line.indexAt(d), r.times.length - 2), c = r.line.cum, w = c[i + 1] - c[i]; return r.times[i] + (w > 0 ? ((d - c[i]) / w) * (r.times[i + 1] - r.times[i]) : 0); };
  const t0 = at(a), times = Float64Array.from({ length: k }, (_, i) => at(Math.min(b, a + line.cum[i])) - t0), seg = <T extends Int16Array | Uint8Array>(l: T): T => l.slice(i0, i0 + Math.max(1, k - 1)) as T;
  const cut = (l: [number, number][]) => l.filter(([x, y]) => y > a && x < b).map(([x, y]): [number, number] => [Math.max(0, x - a), Math.min(b, y) - a]);
  // Las maniobras de en medio, con la salida al principio y la llegada al final
  const mid = r.steps.filter((m) => m.d > a + 1 && m.d < b - 1 && m.type !== 'depart' && m.type !== 'arrive' && m.type !== 'waypoint').map((m): Maneuver => ({ ...m, d: m.d - a }));
  const go = r.steps.find((m) => m.type === 'depart' && Math.abs(m.d - a) < 30) ?? r.steps.find((m) => m.type === 'depart') ?? { type: 'depart' as const, refs: [], motorway: false, d: 0 };
  const end = r.steps.find((m) => (m.type === 'waypoint' || m.type === 'arrive') && Math.abs(m.d - b) < 30) ?? { refs: [], motorway: false };
  return {
    ...r, id: `${r.id}:t${n}`, line, distance: b - a, duration: at(b) - t0, delay: 0, times, limits: seg(r.limits), ...(r.ownLimit ? { ownLimit: seg(r.ownLimit) } : {}), stops: [b - a],
    steps: [{ ...go, d: 0 }, ...mid, { ...end, type: 'arrive', d: b - a, stop: undefined }], roads: r.roads.filter((x, i) => x.d < b && (r.roads[i + 1]?.d ?? Infinity) > a).map((x) => ({ ...x, d: Math.max(0, x.d - a) })),
    laneHints: r.laneHints.filter((x) => x.d > a && x.d <= b).map((x) => ({ ...x, d: x.d - a })), tunnels: cut(r.tunnels), tolls: cut(r.tolls), ...(r.restricted ? { restricted: cut(r.restricted) } : {}),
  };
}
