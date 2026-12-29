import { msg } from '../i18n/index.ts';
import type { Hazard, HazardKind, Route } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';

/** Un aviso colocado sobre la ruta. */
export interface RouteHazard {
  h: Hazard;
  /** metros desde el inicio de la ruta */
  d: number;
  /** fin del tramo, si lo tiene */
  end?: number;
}

/** Punto con kilómetro conocido: sirve para saber en qué sentido crecen los kilómetros. */
export interface KmRef {
  road: string;
  km: number;
  at: LngLat;
}

const norm = (r?: string) => (r ?? '').toUpperCase().replace(/[\s-]/g, '');
const TOL: Partial<Record<HazardKind, number>> = { radar: 28, tramo: 45, closed: 25 };

function roadMatch(route: Route, d: number, road: string | undefined): 'yes' | 'no' | 'unknown' {
  const want = norm(road);
  if (!want) return 'unknown';
  let seen = false;
  for (let i = 0; i < route.roads.length; i++) {
    const a = route.roads[i].d, b = route.roads[i + 1]?.d ?? route.line.length;
    if (b < d - 120 || a > d + 120) continue;
    for (const r of route.roads[i].refs) {
      seen = true;
      if (norm(r) === want) return 'yes';
    }
  }
  return seen ? 'no' : 'unknown';
}

/**
 * Coloca los avisos sobre la ruta y descarta los que no afectan: los de otra carretera que cruza
 * por encima o por debajo y los del sentido contrario. El sentido se deduce comparando cómo
 * cambian los puntos kilométricos conocidos a lo largo de la ruta.
 */
export function hazardsOnRoute(route: Route, hazards: Hazard[], refs: KmRef[] = []): RouteHazard[] {
  const { line } = route;
  const marks = new Map<string, { d: number; km: number }[]>();
  const addMark = (road: string | undefined, km: number | undefined, at: LngLat) => {
    if (!road || km === undefined) return;
    for (const p of line.passes(at, 60)) {
      const k = norm(road), l = marks.get(k);
      if (l) l.push({ d: p.d, km });
      else marks.set(k, [{ d: p.d, km }]);
    }
  };
  for (const r of refs) addMark(r.road, r.km, r.at);
  for (const h of hazards) {
    addMark(h.road, h.km, h.at);
    if (h.to) addMark(h.road, h.kmTo, h.to);
  }
  const trend = (road: string | undefined, d: number): number => {
    const l = marks.get(norm(road));
    if (!l) return 0;
    let s = 0;
    const near = l.filter((m) => Math.abs(m.d - d) < 40000).sort((a, b) => Math.abs(a.d - d) - Math.abs(b.d - d)).slice(0, 6);
    for (let i = 0; i < near.length; i++)
      for (let j = i + 1; j < near.length; j++) {
        const dd = near[j].d - near[i].d, dk = near[j].km - near[i].km;
        // El kilometraje debe cuadrar con lo recorrido; si no, son tramos distintos con el mismo nombre
        if (Math.abs(dd) > 300 && Math.abs(Math.abs(dk) * 1000 - Math.abs(dd)) < Math.abs(dd) * 0.35) s += Math.sign(dd * dk);
      }
    return Math.sign(s);
  };

  const out: RouteHazard[] = [];
  for (const h of hazards) {
    const tol = TOL[h.kind] ?? 45;
    const starts = line.passes(h.at, tol);
    if (h.kind === 'tramo' && h.to) {
      const ends = line.passes(h.to, tol), direct = dist(h.at, h.to);
      for (const a of starts) {
        const b = ends.find((e) => e.d > a.d && e.d - a.d > direct * 0.85 && e.d - a.d < direct * 1.6 + 300);
        if (b) out.push({ h, d: a.d, end: b.d });
      }
      continue;
    }
    if (h.to) {
      const ends = line.passes(h.to, tol), direct = dist(h.at, h.to);
      const pair = starts
        .flatMap((a) => ends.map((b) => [a, b] as const))
        .find(([a, b]) => Math.abs(b.d - a.d) >= direct * 0.8 && Math.abs(b.d - a.d) <= direct * 1.8 + 200);
      if (pair) {
        const [a, b] = pair, d = Math.min(a.d, b.d);
        if (roadMatch(route, (a.d + b.d) / 2, h.road) !== 'no' && sameWay(h, trend(h.road, d))) out.push({ h, d, end: Math.max(a.d, b.d) });
      } else if (h.kind !== 'closed') {
        // Solo se toca uno de los extremos: interesa si la ruta va de verdad por esa carretera
        const p = starts[0] ?? ends[0];
        if (p && roadMatch(route, p.d, h.road) === 'yes' && sameWay(h, trend(h.road, p.d))) out.push({ h, d: p.d });
      }
      continue;
    }
    for (const p of starts) {
      const road = roadMatch(route, p.d, h.road);
      if (road === 'no') continue;
      if (road === 'unknown' && h.road && p.off > 18) continue;
      if (!sameWay(h, trend(h.road, p.d))) continue;
      out.push({ h, d: p.d });
    }
  }
  return dedupe(out.sort((a, b) => a.d - b.d));
}

const sameWay = (h: Hazard, trend: number) => !h.dir || h.dir === 'both' || !trend || (h.dir === 'up') === trend > 0;

/** El mismo radar suele venir de la DGT y de OpenStreetMap: se queda uno, con el límite si alguno lo trae. */
function dedupe(l: RouteHazard[]): RouteHazard[] {
  const out: RouteHazard[] = [];
  for (const x of l) {
    const twin = out.find((y) => y.h.kind === x.h.kind && x.d - y.d < (x.h.kind === 'radar' ? 250 : 120) && y.end === undefined && x.end === undefined);
    if (twin) {
      if (!twin.h.limit && x.h.limit) twin.h = { ...twin.h, limit: x.h.limit };
      continue;
    }
    // Un radar suelto al principio o al final de un tramo controlado es el propio tramo
    if (x.h.kind === 'radar' && out.some((y) => y.h.kind === 'tramo' && (Math.abs(y.d - x.d) < 300 || Math.abs((y.end ?? 0) - x.d) < 300))) continue;
    out.push(x);
  }
  return out;
}

/** Metros de antelación con los que se avisa. */
export function leadDistance(kind: HazardKind, v: number): number {
  const t = kind === 'radar' || kind === 'tramo' ? 22 : 30;
  return Math.max(kind === 'radar' || kind === 'tramo' ? 300 : 350, Math.min(kind === 'radar' ? 900 : 1600, v * t));
}

const NAMES: Record<HazardKind, string> = {
  radar: msg('avisos.radar'), tramo: msg('avisos.radar_de_tramo'), police: msg('comun.control_policial'), accident: msg('avisos.accidente'), jam: msg('avisos.retencion'),
  stopped: msg('comun.vehiculo_detenido'), works: msg('avisos.obras'), closed: msg('comun.carretera_cortada'), lane: msg('avisos.carril_cortado'),
  object: msg('comun.obstaculo_en_la_calzada'), weather: msg('avisos.mal_tiempo'), animal: msg('comun.animales_en_la_calzada'), event: msg('avisos.evento'), truck: msg('avisos.restriccion_para_camiones'), zone: msg('comun.zona_de_bajas_emisiones'), other: msg('avisos.incidencia'),
};
export const hazardName = (k: HazardKind) => NAMES[k];
