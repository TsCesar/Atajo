/**
 * Comprobación de una ruta de camión, calcule quien la calcule: se leen las restricciones registradas a lo
 * largo del recorrido y se cruzan una a una con el vehículo. Sirve para tres cosas: descartar una ruta que el
 * servidor haya dado por buena y no lo sea, avisar de lo que viene justo o tiene horario, y decir con honradez
 * cuántas restricciones se han podido comprobar. No sustituye a la señalización.
 */
import { listAnd, low, msg } from '../i18n/index.ts';
import { countriesNear } from '../api/world.ts';
import { loadWorld, WORLD_BASE } from '../offline/world.ts';
import { remoteSource } from '../atlas/live.ts';
import { AtlasFile, boxAround } from '../atlas/reader.ts';
import type { Route } from '../types.ts';
import { bearing, decodePolyline, dist, type Line, type LngLat } from '../util/geo.ts';
import { evaluate, type Issue, type Rule, type Truck } from './rules.ts';
import { thereAt } from '../util/zone.ts';

export interface Limit { line: LngLat[]; rule: Rule; name: string; id: string }
export interface TruckWarning { /** metros desde la salida */ d: number; at: LngLat; road: string; issues: Issue[] }
export interface TruckReport {
  /** restricciones registradas que caen en la ruta y se han cruzado con el vehículo */
  checked: number;
  /** impiden el paso: la ruta no vale */
  blocks: TruckWarning[];
  warnings: TruckWarning[];
  /** de dónde salen y de qué fecha son; vacío si no se han podido leer */
  data: string;
  /** países de la ruta sin datos de restricciones */
  missing: string[];
  /** hay tan pocas restricciones registradas que la comprobación dice poco */
  sparse: boolean;
}

const files = new Map<string, AtlasFile>();
/** Restricciones de los países que cruza la línea, solo las celdas del recorrido. */
export async function limitsAlong(line: Line, signal?: AbortSignal): Promise<{ list: Limit[]; missing: string[]; date: string }> {
  const { world } = await loadWorld(), ccs = new Set<string>();
  for (let d = 0; d <= line.length; d += 15000) for (const c of countriesNear(line.at(d).p, 300, 2)) ccs.add(c);
  const list: Limit[] = [], missing: string[] = [];
  let date = '';
  await Promise.all([...ccs].map(async (cc) => {
    const c = world?.paises.find((p) => p.cc === cc)?.camion;
    if (!c) return void missing.push(cc);
    try {
      let f = files.get(c.f);
      if (!f) { f = new AtlasFile(remoteSource(c.f, WORLD_BASE)); files.set(c.f, f); }
      const dir = (await f.dir(signal)) as unknown as { rules: Rule[]; data: { osm?: string } }, ids = new Set<number>();
      for (let d = 0; d <= line.length + 5000; d += 5000) for (const x of await f.cellsIn('limites' as never, boxAround(line.at(Math.min(d, line.length)).p, 3600), signal)) ids.add(x.i);
      for (const j of await f.raw('limites', [...ids], signal)) (j.g as string[]).forEach((g, i) => list.push({ line: decodePolyline(g, 5), rule: dir.rules[j.r[i]], name: j.S[j.n[i]] ?? '', id: j.o[i] }));
      if (dir.data.osm && (!date || dir.data.osm < date)) date = dir.data.osm;
    } catch (e) {
      if (signal?.aborted) throw e;
      files.delete(c.f);
      missing.push(cc);
    }
  }));
  return { list, missing, date };
}

/** Tramos de la ruta en una rejilla, para buscar deprisa qué restricciones caen encima. */
class SegmentGrid {
  private m = new Map<number, number[]>();
  private line: Line;
  private s = 0.002;
  constructor(line: Line) {
    this.line = line;
    const c = line.coords;
    for (let i = 1; i < c.length; i++) {
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(c[i][0] - c[i - 1][0]), Math.abs(c[i][1] - c[i - 1][1])) / this.s));
      for (let k = 0; k <= n; k++) { const key = this.key(c[i - 1][0] + ((c[i][0] - c[i - 1][0]) * k) / n, c[i - 1][1] + ((c[i][1] - c[i - 1][1]) * k) / n), l = this.m.get(key); if (!l) this.m.set(key, [i]); else if (l[l.length - 1] !== i) l.push(i); }
    }
  }
  private key(x: number, y: number) { return Math.floor(x / this.s) * 1e6 + Math.floor(y / this.s); }
  /** Punto de la ruta más cercano a menos de `max` metros: distancia, avance y rumbo de la ruta allí. */
  near(p: LngLat, max: number): { off: number; d: number; brg: number } | null {
    const kx = Math.cos((p[1] * Math.PI) / 180) * 111320, ky = 111320, c = this.line.coords;
    let best: { off: number; d: number; brg: number } | null = null;
    const seen = new Set<number>();
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const i of this.m.get(this.key(p[0] + dx * this.s, p[1] + dy * this.s)) ?? []) {
      if (seen.has(i)) continue;
      seen.add(i);
      const a = c[i - 1], b = c[i], ax = (a[0] - p[0]) * kx, ay = (a[1] - p[1]) * ky, vx = (b[0] - a[0]) * kx, vy = (b[1] - a[1]) * ky, l = vx * vx + vy * vy, t = l ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / l)) : 0, off = Math.hypot(ax + t * vx, ay + t * vy);
      if (off <= max && (!best || off < best.off)) best = { off, d: this.line.cum[i - 1] + t * (this.line.cum[i] - this.line.cum[i - 1]), brg: bearing(a, b) };
    }
    return best;
  }
}
const turn = (a: number, b: number) => Math.abs(((b - a + 540) % 360) - 180);

/**
 * Separación, en metros, hasta la que una restricción es de la propia vía. El trazado del servidor y el de las
 * restricciones salen de los mismos puntos de OpenStreetMap y casi coinciden; un carril de peaje para turismos, una vía de
 * servicio o una señal puesta en la cuneta quedan a más.
 */
export const SAME = 2.2;
export interface Hit { limit: Limit; d: number; /** metros de ruta por esa vía */ m: number; dir: 1 | -1; /** metros entre la restricción y la ruta; hasta SAME, es la propia vía */ off: number }
/** Restricciones que caen sobre la ruta o pegadas a ella, y en qué sentido se recorren. */
export function onLine(list: Limit[], line: Line): Hit[] {
  const g = new SegmentGrid(line), out: Hit[] = [];
  for (const l of list) {
    if (l.line.length === 1) { const n = g.near(l.line[0], 7); if (n) out.push({ limit: l, d: n.d, m: 0, dir: 1, off: n.off }); continue; }
    // Puntos repartidos por la vía: tiene que ir por encima de la ruta y en su misma dirección, no solo cruzarla
    let hits = 0, tot = 0, first = Infinity, along = 0, metersOn = 0, off = 0, same = 0, sameM = 0;
    for (let i = 1; i < l.line.length; i++) {
      const a = l.line[i - 1], b = l.line[i], len = dist(a, b), n = Math.max(1, Math.min(12, Math.round(len / 25))), brg = bearing(a, b);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, p: LngLat = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], x = g.near(p, 9);
        tot++;
        if (!x) continue;
        const da = turn(brg, x.brg);
        if (da > 35 && da < 145) continue;
        hits++; off += x.off; metersOn += len / n; if (x.off <= SAME) { same++; sameM += len / n; } first = Math.min(first, x.d); along += da < 90 ? 1 : -1;
      }
    }
    if (hits && (hits / tot >= 0.6 || metersOn >= 40)) {
      // Quien va por una vía la recorre entera (o empieza o acaba en ella): la rampa de un aparcamiento que pasa por debajo solo coincide a ratos
      const whole = same / tot >= 0.9 || (sameM >= 40 && (first < 60 || line.length - first < 60 + sameM));
      out.push({ limit: l, d: first, m: metersOn, dir: along >= 0 ? 1 : -1, off: whole ? Math.min(off / hits, SAME) : Math.max(off / hits, SAME + 0.1) });
    }
  }
  return out.sort((a, b) => a.d - b.d);
}

export function reportOf(hits: { rule: Rule; name: string; d: number; dir: 1 | -1; off?: number }[], line: Line, t: Truck, when: Date, meta: { date: string; missing: string[] }): TruckReport {
  const blocks: TruckWarning[] = [], warnings: TruckWarning[] = [], own = hits.filter((h) => (h.off ?? 0) <= SAME);
  for (const h of hits) {
    // Una señal con horario se lee con el reloj de donde está
    let issues = evaluate(h.rule, h.dir, t, h.rule.c?.length ? thereAt(line.at(h.d).p, when.getTime()) : when);
    if (!issues.length) continue;
    // De la vía de al lado solo interesa lo que impediría el paso, y como aviso: puede ser otro carril o una señal en la cuneta.
    // Si allí mismo consta el límite del carril por el que se va, ni eso
    if ((h.off ?? 0) > SAME) {
      const l = issues.filter((i) => i.hard);
      issues = l.length ? [{ ...l[0], hard: false, text: msg('camion.junto_ruta', { que: listAnd(l.map((i) => low(i.text))) }) }] : [];
      const known = (k: 'h' | 't' | 'w' | 'l') => h.rule[k] !== undefined && own.some((o) => o.rule[k] !== undefined && Math.abs(o.d - h.d) < 150);
      if (!issues.length || known('h') || known('t') || known('w') || known('l')) continue;
    }
    const w: TruckWarning = { d: h.d, at: line.at(h.d).p, road: h.name, issues }, to = issues.some((x) => x.hard) ? blocks : warnings, last = to[to.length - 1];
    // La misma señal partida en varios tramos seguidos es un aviso, no cinco
    if (last && w.d - last.d < 1500 && last.issues.map((x) => x.text).join() === issues.map((x) => x.text).join()) continue;
    to.push(w);
  }
  return { checked: own.length, blocks, warnings, data: meta.date, missing: meta.missing, sparse: meta.missing.length > 0 || own.length < line.length / 40000 };
}
/** Velocidad máxima para camiones señalizada en la propia vía (bajadas peligrosas, túneles): baja el límite de ese trecho. */
export function slowAt(r: Pick<Route, 'line' | 'limits' | 'ownLimit'>, hits: Hit[]) {
  for (const h of hits) {
    const v = h.limit.rule.v;
    if (!v || h.off > SAME || h.m < 20) continue;
    for (let i = r.line.indexAt(h.d); i < r.limits.length && r.line.cum[i] < h.d + h.m; i++) if (!r.limits[i] || r.limits[i] > v) { r.limits[i] = v; (r.ownLimit ??= new Uint8Array(r.limits.length))[i] = 1; }
  }
}
/** Comprueba una ruta en línea con las restricciones publicadas. */
export async function checkRoute(r: Route, t: Truck, when: Date, signal?: AbortSignal): Promise<TruckReport> {
  const { list, missing, date } = await limitsAlong(r.line, signal), hits = onLine(list, r.line);
  slowAt(r, hits);
  return reportOf(hits.map((h) => ({ rule: h.limit.rule, name: h.limit.name, d: h.d, dir: h.dir, off: h.off })), r.line, t, when, { date, missing });
}
/** Lo que ya ha comprobado el motor sin conexión tramo a tramo. */
export function reportOffline(r: Route, date: string): TruckReport {
  const raw = r.truckRaw ?? [], blocks: TruckWarning[] = [], warnings: TruckWarning[] = [];
  for (const x of raw) { if (!x.issues.length) continue; const p = r.line.project(x.at, 0, r.line.length); (x.issues.some((i) => i.hard) ? blocks : warnings).push({ d: p?.d ?? 0, at: x.at, road: x.road, issues: x.issues }); }
  return { checked: raw.length, blocks, warnings: warnings.sort((a, b) => a.d - b.d), data: date, missing: [], sparse: raw.length < r.line.length / 40000 };
}
