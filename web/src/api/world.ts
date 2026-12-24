/** En qué país está un punto, sin red (contornos simplificados de Natural Earth, unos 2 km de margen). */
import { decodePolyline, pointInPolygon, type BBox, type LngLat } from '../util/geo.ts';
import { ARCS, BOXES, COUNTRIES } from './world.gen.ts';

/** Tramos ya descodificados. Son 80.000 puntos en todo el mundo: solo se preparan los de los países que se miran. */
const arcs: LngLat[][] = [], arc = (i: number) => (arcs[i] ??= decodePolyline(ARCS[i], 2));
class Part {
  box: BBox;
  private ids: number[];
  private pts?: LngLat[];
  constructor(ids: number[], k: number) { this.ids = ids; this.box = [BOXES[k * 4] / 100, BOXES[k * 4 + 1] / 100, BOXES[k * 4 + 2] / 100, BOXES[k * 4 + 3] / 100]; }
  get ring(): LngLat[] { return (this.pts ??= this.ids.flatMap((i) => (i < 0 ? arc(~i).slice().reverse() : arc(i)))); }
}
interface Country { cc: string; name: string; parts: Part[] }
let list: Country[] | null = null;
function load(): Country[] {
  let k = 0;
  return (list ??= COUNTRIES.map(([cc, name, rs]) => ({ cc, name, parts: rs.map((r) => new Part(r, k++)) })));
}
const names = new Map(COUNTRIES.map(([cc, n]) => [cc, n]));
export const countryName = (cc: string) => names.get(cc) ?? cc;
const hit = (a: BBox, b: BBox) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];

/** País que contiene el punto, o null (en el mar). */
export function countryAt(p: LngLat): string | null {
  for (const c of load()) for (const x of c.parts) if (p[0] >= x.box[0] && p[0] <= x.box[2] && p[1] >= x.box[1] && p[1] <= x.box[3]) {
    // Un anillo dentro de otro (Lesoto en Sudáfrica) es un hueco: se cuentan todos los del país
    if (pointInPolygon(p, c.parts.filter((y) => hit(y.box, x.box)).map((y) => y.ring))) return c.cc;
    break;
  }
  return null;
}
const cells = new Map<string, string | null>();
/** País y posición de un sitio, para leer su horario (festivos, salida del sol). Se recuerda por zonas de unos 5 km. */
export function whereOf(at: LngLat): { cc?: string; at: LngLat } {
  const k = `${Math.round(at[0] * 20)},${Math.round(at[1] * 20)}`;
  let cc = cells.get(k);
  if (cc === undefined) { cc = countryAt(at); if (cells.size > 2000) cells.clear(); cells.set(k, cc); }
  return { ...(cc ? { cc } : {}), at };
}
/**
 * Países que pueden tener algo a `radius` metros de un punto: primero el que lo contiene y después, los
 * vecinos cuyo borde pasa cerca (de más a menos cercano).
 */
export function countriesNear(p: LngLat, radius: number, max = 3): string[] {
  const k = Math.max(0.05, Math.cos((p[1] * Math.PI) / 180)), r = radius + 4000, dy = r / 111320, dx = dy / k, box: BBox = [p[0] - dx, p[1] - dy, p[0] + dx, p[1] + dy];
  const own = countryAt(p), out: { cc: string; d: number }[] = own ? [{ cc: own, d: -1 }] : [];
  for (const c of load()) {
    if (c.cc === own) continue;
    let best = Infinity;
    for (const x of c.parts) {
      if (!hit(x.box, box)) continue;
      for (let i = 1; i < x.ring.length; i++) {
        // Distancia al tramo, en metros aproximados
        const ax = (x.ring[i - 1][0] - p[0]) * k, ay = x.ring[i - 1][1] - p[1], bx = (x.ring[i][0] - p[0]) * k, by = x.ring[i][1] - p[1], vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / l)) : 0;
        best = Math.min(best, Math.hypot(ax + t * vx, ay + t * vy) * 111320);
      }
    }
    if (best <= r) out.push({ cc: c.cc, d: best });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, max).map((x) => x.cc);
}
/** Recuadro de un país. */
export function countryBox(cc: string): BBox | null {
  const c = load().find((x) => x.cc === cc);
  return c ? c.parts.reduce<BBox>((b, p) => [Math.min(b[0], p.box[0]), Math.min(b[1], p.box[1]), Math.max(b[2], p.box[2]), Math.max(b[3], p.box[3])], [180, 90, -180, -90]) : null;
}
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
let byName: Map<string, string> | null = null;
/** «Portugal», «Reino Unido», «EE. UU.» → código. */
export function countryNamed(name: string): string | null {
  byName ??= new Map([...COUNTRIES.map(([cc, n]) => [fold(n), cc] as [string, string]), ['eeuu', 'US'], ['ee uu', 'US'], ['usa', 'US'], ['inglaterra', 'GB'], ['gran bretana', 'GB'], ['escocia', 'GB'], ['holanda', 'NL'], ['republica checa', 'CZ'], ['emiratos arabes', 'AE'], ['corea', 'KR'], ['turquia', 'TR'], ['costa de marfil', 'CI']]);
  return byName.get(fold(name).replace(/ñ/g, 'n')) ?? byName.get(fold(name)) ?? null;
}
