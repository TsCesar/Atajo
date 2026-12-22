import { dist, type LngLat } from './geo.ts';

/**
 * Orden de paradas que recorre menos (en línea recta): el más cercano cada vez y luego mejoras 2-opt.
 * Con `keepLast`, la última sigue siendo la última (el destino). Es una ayuda para ordenar: la ruta
 * real la calcula después el servidor de rutas con ese orden.
 */
export function orderStops<T extends { at: LngLat }>(start: LngLat, list: T[], keepLast = false): T[] {
  const end = keepLast && list.length ? list[list.length - 1] : null;
  const mid = end ? list.slice(0, -1) : [...list];
  if (mid.length < 2) return [...mid, ...(end ? [end] : [])].sort((a, b) => (a === end ? 1 : b === end ? -1 : dist(start, a.at) - dist(start, b.at)));
  const left = [...mid], out: T[] = [];
  let at = start;
  while (left.length) {
    let k = 0;
    for (let i = 1; i < left.length; i++) if (dist(at, left[i].at) < dist(at, left[k].at)) k = i;
    at = left[k].at;
    out.push(...left.splice(k, 1));
  }
  // 2-opt sobre [salida, ...out, (destino)]: se invierte un tramo si así se acorta
  const pts = [start, ...out.map((x) => x.at), ...(end ? [end.at] : [])], n = out.length;
  const d = (a: number, b: number) => dist(pts[a], pts[b]);
  for (let pass = 0, better = true; better && pass < 20; pass++) {
    better = false;
    for (let i = 1; i < n; i++)
      for (let j = i + 1; j <= n; j++) {
        const nx = j + 1 < pts.length;
        const before = d(i - 1, i) + (nx ? d(j, j + 1) : 0), after = d(i - 1, j) + (nx ? d(i, j + 1) : 0);
        if (after < before - 1) {
          pts.splice(i, j - i + 1, ...pts.slice(i, j + 1).reverse());
          out.splice(i - 1, j - i + 1, ...out.slice(i - 1, j).reverse());
          better = true;
        }
      }
  }
  return end ? [...out, end] : out;
}

/** Metros en línea recta del recorrido salida → paradas. */
export const lineMeters = (start: LngLat, list: { at: LngLat }[]) => list.reduce((s, x, i) => s + dist(i ? list[i - 1].at : start, x.at), 0);
