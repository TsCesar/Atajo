import { bboxOf, decodePolyline, inBbox, pointInPolygon, type BBox, type LngLat } from '../util/geo.ts';
import { ARCS, PROVINCES } from './spain.gen.ts';

interface Province {
  id: string;
  name: string;
  box: BBox;
  rings: LngLat[][];
}

let provinces: Province[] | null = null;

function load(): Province[] {
  if (provinces) return provinces;
  const arcs = ARCS.map((a) => decodePolyline(a, 3));
  provinces = PROVINCES.filter(([id]) => id !== '54').map(([id, name, rs]) => {
    const rings = rs.map((r) => r.flatMap((i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i])));
    return { id, name: name.split('/')[0], box: bboxOf(rings.flat()), rings };
  });
  return provinces;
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
