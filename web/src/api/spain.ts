import { decodePolyline, inBbox, pointInPolygon, type BBox, type LngLat } from '../util/geo.ts';
import { ARCS, BOXES, PROVINCES } from './spain.gen.ts';

interface Province {
  id: string;
  name: string;
  box: BBox;
  readonly rings: LngLat[][];
}

let provinces: Province[] | null = null;
const arcs: LngLat[][] = [], arc = (i: number) => (arcs[i] ??= decodePolyline(ARCS[i], 3));

/** Las provincias, con el contorno de cada una sin preparar hasta que se mira. */
function load(): Province[] {
  return (provinces ??= PROVINCES.map(([id, name, rs], k) => {
    let rings: LngLat[][] | undefined;
    return { id, name: name.split('/')[0], box: [0, 1, 2, 3].map((n) => BOXES[k * 4 + n] / 1000) as BBox, get rings() { return (rings ??= rs.map((r) => r.flatMap((i) => (i < 0 ? arc(~i).slice().reverse() : arc(i))))); } };
  }).filter((x) => x.id !== '54'));
}

/** Provincia española que contiene el punto (contorno simplificado: ~1 km de margen). */
export function provinceAt(p: LngLat): { id: string; name: string } | null {
  return load().find((x) => inBbox(p, x.box) && pointInPolygon(p, x.rings)) ?? null;
}

export const inSpain = (p: LngLat) =>
  p[0] > -18.4 && p[0] < 4.6 && p[1] > 27.4 && p[1] < 43.9 && provinceAt(p) !== null;

/** Provincias que atraviesa una línea. */
export function provincesAlong(coords: LngLat[], stepPts = 1): string[] {
  const out = new Set<string>();
  for (let i = 0; i < coords.length; i += stepPts) {
    const p = provinceAt(coords[i]);
    if (p) out.add(p.id);
  }
  const last = provinceAt(coords[coords.length - 1]);
  if (last) out.add(last.id);
  return [...out];
}
