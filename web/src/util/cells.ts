import type { LngLat } from './geo.ts';

/** Celdas de un grado que toca una lista de puntos. */
export function cellsOf(coords: LngLat[]): [number, number][] {
  const s = new Map<string, [number, number]>();
  for (const [x, y] of coords) {
    const c: [number, number] = [Math.floor(x), Math.floor(y)];
    s.set(c.join(), c);
  }
  return [...s.values()];
}
