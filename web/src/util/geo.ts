/** Geometría sobre la esfera y sobre polilíneas. Coordenadas siempre en [lng, lat]. */
export type LngLat = [number, number];
export type BBox = [number, number, number, number]; // oeste, sur, este, norte

const R = 6371008.8;
const RAD = Math.PI / 180;

export function dist(a: LngLat, b: LngLat): number {
  const dLat = (b[1] - a[1]) * RAD;
  const dLng = (b[0] - a[0]) * RAD;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export function bearing(a: LngLat, b: LngLat): number {
  const y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
  const x =
    Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) -
    Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
  return norm360(Math.atan2(y, x) / RAD);
}

export const norm360 = (d: number) => ((d % 360) + 360) % 360;

/** Diferencia con signo de a hacia b, en (-180, 180]. Positiva = a la derecha. */
export function angDiff(a: number, b: number): number {
  const d = norm360(b - a);
  return d > 180 ? d - 360 : d;
}

export function offset(p: LngLat, brg: number, metres: number): LngLat {
  const dy = (metres * Math.cos(brg * RAD)) / R / RAD;
  const dx = (metres * Math.sin(brg * RAD)) / (R * Math.cos(p[1] * RAD)) / RAD;
  return [p[0] + dx, p[1] + dy];
}

export function bboxOf(coords: LngLat[]): BBox {
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of coords) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

export const inBbox = (p: LngLat, b: BBox) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];

export function padBbox(b: BBox, metres: number): BBox {
  const dy = metres / 111320;
  const dx = metres / (111320 * Math.max(0.1, Math.cos(((b[1] + b[3]) / 2) * RAD)));
  return [b[0] - dx, b[1] - dy, b[2] + dx, b[3] + dy];
}

/** Polilínea codificada de Google. Valhalla y OSRM usan aquí precisión 6. */
export function decodePolyline(str: string, precision = 6): LngLat[] {
  const f = 10 ** precision;
  const out: LngLat[] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let shift = 0, res = 0, b: number;
      do {
        b = str.charCodeAt(i++) - 63;
        res |= (b & 31) << shift;
        shift += 5;
      } while (b >= 32);
      const d = res & 1 ? ~(res >> 1) : res >> 1;
      if (axis === 0) lat += d;
      else lng += d;
    }
    out.push([lng / f, lat / f]);
  }
  return out;
}

export function encodePolyline(coords: LngLat[], precision = 6): string {
  const f = 10 ** precision;
  let out = '', pLat = 0, pLng = 0;
  const put = (v: number) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    while (v >= 32) {
      out += String.fromCharCode((32 | (v & 31)) + 63);
      v >>= 5;
    }
    out += String.fromCharCode(v + 63);
  };
  for (const [x, y] of coords) {
    const lat = Math.round(y * f), lng = Math.round(x * f);
    put(lat - pLat);
    put(lng - pLng);
    pLat = lat;
    pLng = lng;
  }
  return out;
}

/** Douglas-Peucker con tolerancia en metros. */
export function simplify(c: LngLat[], tol: number): LngLat[] {
  if (c.length < 3) return c.slice();
  const kx = 111320 * Math.cos(c[0][1] * RAD), ky = 111320;
  const keep = new Uint8Array(c.length);
  keep[0] = keep[c.length - 1] = 1;
  const stack: [number, number][] = [[0, c.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const ax = c[a][0] * kx, ay = c[a][1] * ky, dx = c[b][0] * kx - ax, dy = c[b][1] * ky - ay;
    const l2 = dx * dx + dy * dy;
    let best = -1, bd = tol * tol;
    for (let i = a + 1; i < b; i++) {
      const px = c[i][0] * kx - ax, py = c[i][1] * ky - ay;
      const t = l2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
      const ex = px - t * dx, ey = py - t * dy, d = ex * ex + ey * ey;
      if (d > bd) {
        bd = d;
        best = i;
      }
    }
    if (best > 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return c.filter((_, i) => keep[i]);
}

export function pointInPolygon(p: LngLat, rings: LngLat[][]): boolean {
  let inside = false;
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
    }
  return inside;
}

export interface Projection {
  /** metros desde el inicio de la línea */
  d: number;
  /** separación lateral en metros */
  off: number;
  /** índice del tramo */
  i: number;
  p: LngLat;
  /** rumbo del tramo */
  brg: number;
}

const CELL = 0.005;

/** Polilínea con distancias acumuladas: puntos, proyecciones y recortes. */
export class Line {
  readonly coords: LngLat[];
  readonly cum: Float64Array;
  readonly length: number;
  private grid?: Map<string, number[]>;

  constructor(coords: LngLat[]) {
    this.coords = coords;
    this.cum = new Float64Array(coords.length);
    for (let i = 1; i < coords.length; i++) this.cum[i] = this.cum[i - 1] + dist(coords[i - 1], coords[i]);
    this.length = coords.length ? this.cum[coords.length - 1] : 0;
  }

  /** Último vértice con distancia <= d. */
  indexAt(d: number): number {
    let lo = 0, hi = this.coords.length - 2;
    if (hi < 0) return 0;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.cum[m] <= d) lo = m;
      else hi = m - 1;
    }
    return lo;
  }

  at(d: number): { p: LngLat; i: number; brg: number } {
    const n = this.coords.length;
    if (n < 2) return { p: this.coords[0] ?? [0, 0], i: 0, brg: 0 };
    const x = Math.max(0, Math.min(this.length, d));
    const i = this.indexAt(x);
    const a = this.coords[i], b = this.coords[i + 1];
    const seg = this.cum[i + 1] - this.cum[i];
    const t = seg > 0 ? (x - this.cum[i]) / seg : 0;
    return { p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], i, brg: this.segBearing(i) };
  }

  segBearing(i: number): number {
    const c = this.coords;
    let a = i, b = i + 1;
    // Los tramos de longitud casi nula no tienen rumbo fiable: se amplía la ventana
    while (b < c.length - 1 && this.cum[b] - this.cum[a] < 0.5) b++;
    while (a > 0 && this.cum[b] - this.cum[a] < 0.5) a--;
    return bearing(c[a], c[b]);
  }

  /** Rumbo suavizado mirando `span` metros hacia delante: evita tirones de cámara en curvas muy troceadas. */
  heading(d: number, span: number): number {
    const a = this.at(Math.max(0, d - span * 0.25)).p, b = this.at(Math.min(this.length, d + span)).p;
    return dist(a, b) > 1 ? bearing(a, b) : this.at(d).brg;
  }

  private segProject(p: LngLat, i: number, kx: number, ky: number): { t: number; off: number } {
    const a = this.coords[i], b = this.coords[i + 1];
    const dx = (b[0] - a[0]) * kx, dy = (b[1] - a[1]) * ky, px = (p[0] - a[0]) * kx, py = (p[1] - a[1]) * ky;
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.max(0, Math.min(1, (px * dx + py * dy) / l2)) : 0;
    return { t, off: Math.hypot(px - t * dx, py - t * dy) };
  }

  /**
   * Punto más cercano entre las distancias `from` y `to`. Si se da `brg`, los tramos que van
   * en otro sentido pierden: así una calle paralela o un cambio de sentido no engañan al ajuste.
   */
  project(p: LngLat, from = 0, to = Infinity, brg: number | null = null): Projection | null {
    const n = this.coords.length;
    if (n < 2) return null;
    const ky = 111320, kx = ky * Math.cos(p[1] * RAD);
    const i0 = from <= 0 ? 0 : this.indexAt(from), i1 = to >= this.length ? n - 2 : this.indexAt(to);
    let best = -1, bt = 0, bo = Infinity, bc = Infinity;
    for (let i = i0; i <= i1; i++) {
      const { t, off } = this.segProject(p, i, kx, ky);
      if (off >= bc) continue;
      const cost = brg === null ? off : off + Math.abs(angDiff(brg, this.segBearing(i))) * 0.25;
      if (cost < bc) {
        bc = cost;
        bo = off;
        bt = t;
        best = i;
      }
    }
    if (best < 0) return null;
    const a = this.coords[best], b = this.coords[best + 1];
    return {
      d: this.cum[best] + (this.cum[best + 1] - this.cum[best]) * bt,
      off: bo,
      i: best,
      p: [a[0] + (b[0] - a[0]) * bt, a[1] + (b[1] - a[1]) * bt],
      brg: this.segBearing(best),
    };
  }

  private buildGrid(): Map<string, number[]> {
    const g = new Map<string, number[]>();
    for (let i = 0; i < this.coords.length - 1; i++) {
      const a = this.coords[i], b = this.coords[i + 1];
      const x0 = Math.floor(Math.min(a[0], b[0]) / CELL), x1 = Math.floor(Math.max(a[0], b[0]) / CELL);
      const y0 = Math.floor(Math.min(a[1], b[1]) / CELL), y1 = Math.floor(Math.max(a[1], b[1]) / CELL);
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          const k = x + ':' + y;
          const l = g.get(k);
          if (l) l.push(i);
          else g.set(k, [i]);
        }
    }
    return g;
  }

  /** Todas las pasadas de la línea a menos de `max` metros de p (una por cada vez que pasa por allí). */
  passes(p: LngLat, max: number): Projection[] {
    this.grid ??= this.buildGrid();
    const ky = 111320, kx = ky * Math.cos(p[1] * RAD);
    const cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
    const segs = new Set<number>();
    for (let x = cx - 1; x <= cx + 1; x++)
      for (let y = cy - 1; y <= cy + 1; y++) for (const i of this.grid.get(x + ':' + y) ?? []) segs.add(i);
    const hits: Projection[] = [];
    for (const i of [...segs].sort((a, b) => a - b)) {
      const { t, off } = this.segProject(p, i, kx, ky);
      if (off > max) continue;
      const d = this.cum[i] + (this.cum[i + 1] - this.cum[i]) * t;
      const last = hits[hits.length - 1];
      if (last && d - last.d < 300) {
        if (off < last.off) hits[hits.length - 1] = this.mk(i, t, off, d);
      } else hits.push(this.mk(i, t, off, d));
    }
    return hits;
  }

  private mk(i: number, t: number, off: number, d: number): Projection {
    const a = this.coords[i], b = this.coords[i + 1];
    return { d, off, i, p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], brg: this.segBearing(i) };
  }

  slice(from: number, to: number): LngLat[] {
    const a = Math.max(0, from), b = Math.min(this.length, to);
    if (b <= a) return [this.at(a).p];
    const p = this.at(a), q = this.at(b);
    const out: LngLat[] = [p.p];
    for (let i = p.i + 1; i <= q.i; i++) if (this.cum[i] > a + 0.05 && this.cum[i] < b - 0.05) out.push(this.coords[i]);
    out.push(q.p);
    return out;
  }
}
