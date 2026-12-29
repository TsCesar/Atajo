/**
 * Rutas sin conexión sobre el grafo de una región descargada.
 *
 * Búsqueda A* por tramos (no por nodos): así se pueden aplicar los giros prohibidos de OpenStreetMap,
 * incluidos los que pasan por una vía intermedia, y no se da media vuelta en mitad de una calle.
 * La respuesta imita el formato OSRM que ya entiende la app (api/routing.ts), así que la navegación,
 * la voz, los carriles y los límites de velocidad funcionan igual que con una ruta en línea.
 */
import type { Avoid } from '../api/routing.ts';
import { motorized, type Mode } from '../types.ts';
import { evaluate, isLight, type Issue, type Truck } from '../truck/rules.ts';
import { pointInPolygon } from '../util/geo.ts';
import {
  cls, destOf, edgePoints, F_DESTINATION, F_FERRY, F_LINK, F_MOTORROAD, F_ROUNDABOUT, F_TOLL, F_TUNNEL, F_UNPAVED,
  isNone, lanesOf, maxOf, MODE_BIT, N_BLOCK_BIKE, N_BLOCK_MOTOR, N_SIGNALS, nameOf, refOf, banned, wayFlags, type Graph,
} from './graph.ts';

export class OfflineRouteError extends Error {
  override name = 'OfflineRouteError';
}

type P = [number, number];
const RAD = Math.PI / 180;
/** Metros entre dos puntos (aproximación plana, de sobra para tramos de calle). */
export const meters = (a: P, b: P) => {
  const k = Math.cos(((a[1] + b[1]) / 2) * RAD);
  return Math.hypot((b[0] - a[0]) * k, b[1] - a[1]) * 111195;
};
export const bearing = (a: P, b: P) => (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / RAD + 360) % 360;
const ad = (a: number, b: number) => ((b - a + 540) % 360) - 180;

const CAR_KMH: Record<string, number> = {
  motorway: 110, trunk: 90, primary: 70, secondary: 60, tertiary: 50, unclassified: 40, residential: 25, living_street: 10,
  service: 15, motorway_link: 60, trunk_link: 50, primary_link: 45, secondary_link: 40, tertiary_link: 35, track: 15, road: 30, ferry: 20,
};
const VMAX: Record<Mode, number> = { car: 150 / 3.6, moto: 150 / 3.6, bike: 30 / 3.6, foot: 7 / 3.6, truck: 95 / 3.6 };

/** Velocidad prevista en km/h. Sin límite señalizado, la típica de cada clase de vía. */
export function speedKmh(g: Graph, e: number, mode: Mode): number {
  const c = cls(g, e), f = wayFlags(g, e);
  if (f & F_FERRY) {
    const min = g.wayFerryMin[g.edgeWay[e]];
    return min ? Math.max(3, g.edgeLen[e] / 1000 / (min / 60)) : 20;
  }
  if (mode === 'foot') return c === 'steps' ? 2.5 : 4.8;
  if (mode === 'bike') {
    let v = c === 'cycleway' ? 18 : c === 'steps' ? 2 : c === 'footway' || c === 'pedestrian' ? 5 : c === 'path' || c === 'track' ? 12 : 16;
    if (f & F_UNPAVED) v = Math.min(v, 11);
    return v;
  }
  const max = maxOf(g, e);
  let v = max && max < 255 ? max * (max <= 50 ? 0.8 : 0.9) : CAR_KMH[c] ?? 30;
  if (mode === 'truck') {
    // Límites genéricos de un camión (Reglamento General de Circulación, art. 48): 90 en autopista y autovía, 80
    // en convencional; el señalizado para camiones, si lo hay, manda
    const own = g.truck?.rules[g.truck.way[g.edgeWay[e]]]?.v, dual = /^(motorway|trunk)/.test(c) && (c.startsWith('motorway') || !!(f & F_MOTORROAD) || isNone(g.edgeTwin[e]));
    v = Math.min(v, (own ?? (dual ? 90 : 80)) * 0.95, dual ? 86 : 72);
    if (max <= 50 || c === 'residential' || c === 'service') v *= 0.85;
  }
  if (f & F_UNPAVED) v = Math.min(v, mode === 'truck' ? 20 : 30);
  return Math.max(5, v);
}

/** Preferencias y prudencia: encarecen un tramo sin cambiar el tiempo que se anuncia. */
function weightFactor(g: Graph, e: number, mode: Mode, avoid: Avoid): number {
  const c = cls(g, e), f = wayFlags(g, e), motor = motorized(mode);
  let k = 1;
  if (avoid.tolls && f & F_TOLL) k *= 8;
  if (avoid.motorways && (c === 'motorway' || c === 'motorway_link' || (c === 'trunk' && f & F_MOTORROAD))) k *= 6;
  if (avoid.ferries && f & F_FERRY) k *= 10;
  if (avoid.unpaved && motor && f & F_UNPAVED) k *= 10;
  if (motor && f & F_DESTINATION) k *= 4; // acceso solo para llegar: no se atraviesa si hay otra opción
  if (motor && c === 'service') k *= 1.6;
  // Un camión busca la carretera principal: las calles pequeñas, solo si hacen falta para llegar
  if (mode === 'truck' && /^(residential|living_street|unclassified|tertiary)$/.test(c)) k *= c === 'tertiary' ? 1.25 : c === 'unclassified' ? 1.7 : 2.2;
  if (mode === 'bike' && (c === 'primary' || c === 'trunk' || c === 'secondary')) k *= 1.6;
  if (mode === 'foot' && (c === 'primary' || c === 'trunk')) k *= 1.3;
  return k;
}

/** Segundos que cuesta girar: a la izquierda se cruza el tráfico contrario. */
function turnTime(a: number, mode: Mode): number {
  const x = Math.abs(a);
  if (mode === 'foot') return x > 150 ? 3 : 0;
  if (mode === 'bike') return x < 30 ? 0 : x < 120 ? 2 : 5;
  if (x < 20) return 0;
  if (x < 55) return 1.5;
  if (x < 135) return a > 0 ? 4 : 8;
  return 12;
}

const outBrg = (g: Graph, e: number): number => {
  const f = g.edgeFrom[e], s = g.shapeStart[e];
  const a: P = [g.nodeLon[f] / 1e6, g.nodeLat[f] / 1e6];
  const b: P = s < g.shapeStart[e + 1] ? [g.shapeLon[s] / 1e6, g.shapeLat[s] / 1e6] : [g.nodeLon[g.edgeTo[e]] / 1e6, g.nodeLat[g.edgeTo[e]] / 1e6];
  return bearing(a, b);
};
const inBrg = (g: Graph, e: number): number => {
  const t = g.edgeTo[e], s = g.shapeStart[e + 1] - 1;
  const a: P = s >= g.shapeStart[e] ? [g.shapeLon[s] / 1e6, g.shapeLat[s] / 1e6] : [g.nodeLon[g.edgeFrom[e]] / 1e6, g.nodeLat[g.edgeFrom[e]] / 1e6];
  return bearing(a, [g.nodeLon[t] / 1e6, g.nodeLat[t] / 1e6]);
};

// --- pesos por modo, calculados una vez -----------------------------------------------------------

// --- camiones ----------------------------------------------------------------------------------------

/** Qué supone cada regla para un camión, en los dos sentidos: 0 nada, 1 prohibido, 2 solo acceso o desaconsejado, 3 aviso. */
interface TruckTable { f: Uint8Array; b: Uint8Array }
const tableCache = new WeakMap<Graph, Map<string, TruckTable>>();
const truckKey = (t: Truck, when: Date) => `${t.height}/${t.width}/${t.length}/${t.weight}/${t.mma}/${t.axle}/${t.axles}/${+t.trailer}/${t.kind}/${+t.adr.on}${t.adr.code}${+t.adr.water}@${when.getDay()}${when.getHours()}`;
export function truckTable(g: Graph, t: Truck, when: Date): TruckTable {
  if (!g.truck) throw new OfflineRouteError('Los mapas descargados de esta zona no llevan las restricciones de altura y peso. Actualízalos para calcular estas rutas sin conexión.');
  let m = tableCache.get(g);
  if (!m) tableCache.set(g, (m = new Map()));
  const k = truckKey(t, when);
  let r = m.get(k);
  if (!r) {
    const n = g.truck.rules.length, level = (l: Issue[]) => (l.some((x) => x.hard) ? 1 : l.some((x) => x.kind === 'destino' || x.kind === 'desaconsejado') ? 2 : l.length ? 3 : 0);
    r = { f: new Uint8Array(n), b: new Uint8Array(n) };
    for (let i = 1; i < n; i++) { r.f[i] = level(evaluate(g.truck.rules[i], 1, t, when)); r.b[i] = level(evaluate(g.truck.rules[i], -1, t, when)); }
    if (m.size > 3) m.clear();
    m.set(k, r);
  }
  return r;
}
/** Restricciones que hay en un camino, con su sitio: para avisar y para explicar qué se ha comprobado. */
export function truckIssues(g: Graph, path: number[], t: Truck, when: Date): { at: P; issues: Issue[]; road: string; way: number }[] {
  if (!g.truck) return [];
  const out: { at: P; issues: Issue[]; road: string; way: number }[] = [], seen = new Set<number>();
  for (const e of path) {
    const w = g.edgeWay[e], add = (rule: number, at: P, key: number, dir: 1 | -1) => {
      if (!rule || seen.has(key)) return;
      seen.add(key);
      out.push({ at, issues: evaluate(g.truck!.rules[rule], dir, t, when), road: refOf(g, e) || nameOf(g, e), way: w });
    };
    const v = g.edgeTo[e], p: P = [g.nodeLon[g.edgeFrom[e]] / 1e6, g.nodeLat[g.edgeFrom[e]] / 1e6];
    add(g.truck.way[w], p, w, g.edgeAcc[e] & 0x80 ? 1 : -1);
    add(g.truck.node.get(v) ?? 0, [g.nodeLon[v] / 1e6, g.nodeLat[v] / 1e6], -1 - v, 1);
  }
  return out;
}

/**
 * Lo que cuesta cada tramo con un modo y unas preferencias. Se calcula la primera vez que hace falta: para cruzar la ciudad se miran unos
 * miles de tramos, y hacer antes la cuenta del millón que tiene una provincia tardaba más que buscar el camino. `w` solo vale en los tramos
 * que ya tienen `ok`.
 */
interface Costs { w: Float32Array; ok: Uint8Array; fill(e: number): void; /** metros que se hacen, como mucho, por cada segundo de coste */ top: number }
const costCache = new WeakMap<Graph, Map<string, Costs>>();
function costs(g: Graph, mode: Mode, avoid: Avoid, truck?: { t: Truck; when: Date }): Costs {
  const key = `${mode}:${+avoid.tolls}${+avoid.motorways}${+avoid.ferries}${+avoid.unpaved}${truck ? truckKey(truck.t, truck.when) : ''}`;
  let m = costCache.get(g);
  if (!m) costCache.set(g, (m = new Map()));
  let c = m.get(key);
  if (!c) {
    const w = new Float32Array(g.edges), ok = new Uint8Array(g.edges), bit = MODE_BIT[mode], tt = truck ? truckTable(g, truck.t, truck.when) : null;
    // Furgonetas y autocaravanas ruedan como un coche, con su límite (Reglamento General de Circulación, art. 48)
    const light = !!truck && isLight(truck.t), pace: Mode = light ? 'car' : mode, top = light && (truck!.t.kind === 'furgoneta' || truck!.t.mma > 3.5) ? 86 : Infinity;
    const fill = (e: number) => {
      ok[e] = 1;
      if (!(g.edgeAcc[e] & bit)) return;
      w[e] = ((g.edgeLen[e] * 3.6) / Math.min(top, speedKmh(g, e, pace))) * weightFactor(g, e, pace, avoid);
      if (tt) {
        const rule = g.truck!.way[g.edgeWay[e]], lv = rule ? (g.edgeAcc[e] & 0x80 ? tt.f : tt.b)[rule] : 0, nr = g.truck!.node.get(g.edgeTo[e]);
        // Prohibido es prohibido: no se encarece, se quita
        if (lv === 1 || (nr && tt.f[nr] === 1)) w[e] = Infinity;
        else if (lv === 2) w[e] *= 5;
      }
    };
    // Con un camión se recorre toda la red para ver a dónde llega: ahí hacen falta todos
    if (truck) for (let e = 0; e < g.edges; e++) fill(e);
    if (truck && m.size > 5) m.clear();
    m.set(key, (c = { w, ok, fill, top: Math.min(VMAX[mode], fastest(g, pace, top)) }));
  }
  return c;
}
/** Lo más deprisa que se va por alguna vía de este mapa: cuanto más justa es la cota, menos calles hay que mirar. */
function fastest(g: Graph, mode: Mode, top: number): number {
  if (mode === 'bike' || mode === 'foot') return VMAX[mode];
  let v = 30;
  for (const c of g.classes) v = Math.max(v, CAR_KMH[c] ?? 30);
  for (let i = 0; i < g.ways; i++) { if (g.wayMaxF[i] < 255 && g.wayMaxF[i] * 0.9 > v) v = g.wayMaxF[i] * 0.9; if (g.wayMaxB[i] < 255 && g.wayMaxB[i] * 0.9 > v) v = g.wayMaxB[i] * 0.9; }
  // Un transbordador anunciado como muy rápido también cuenta
  for (let e = 0; e < g.ways; e++) if (g.wayFerryMin[e]) { v = Math.max(v, 90); break; }
  return Math.min(top, v * 1.001) / 3.6;
}

// --- encontrar la calle más cercana ----------------------------------------------------------------

export interface Snap { e: number; t: number; q: P; d: number }

function project(g: Graph, e: number, p: P): { t: number; q: P; d: number } {
  const pts = edgePoints(g, e);
  let best = { t: 0, q: pts[0], d: Infinity }, run = 0;
  const k = Math.cos(p[1] * RAD);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = (b[0] - a[0]) * k, dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    const u = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * k * dx + (p[1] - a[1]) * dy) / l2)) : 0;
    const q: P = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], d = meters(p, q), seg = meters(a, b);
    if (d < best.d) best = { t: run + seg * u, q, d };
    run += seg;
  }
  // La longitud guardada es la de referencia: se reparte en proporción
  const scale = run > 0 ? g.edgeLen[e] / run : 1;
  return { ...best, t: best.t * scale };
}

/**
 * El tramo más cercano en el que se puede circular con el modo indicado (o en sentido contrario por su
 * gemelo). `radius` en metros. Devuelve las dos direcciones que se pueden usar.
 */
const ISLAND: Record<Mode, number> = { car: 0x10, moto: 0x10, bike: 0x20, foot: 0x40, truck: 0x10 };

export function snap(g: Graph, p: P, mode: Mode | null, radius = 600, heading?: number | null): Snap[] {
  // Primero sin las islas (trozos de red sin salida para ese modo); si no hay nada más, con ellas
  return snapIn(g, p, mode, radius, heading, true) ?? snapIn(g, p, mode, radius, heading, false) ?? [];
}

function snapIn(g: Graph, p: P, mode: Mode | null, radius: number, heading: number | null | undefined, skipIslands: boolean): Snap[] | null {
  const bit = mode ? MODE_BIT[mode] : 0xf, isl = mode && skipIslands ? ISLAND[mode] : 0, { x0, y0, cell, w, h } = g.grid;
  const cx = Math.floor((p[0] * 1e6 - x0) / cell), cy = Math.floor((p[1] * 1e6 - y0) / cell);
  type Cand = { e: number; t: number; q: P; d: number; score: number };
  const found: { best: Cand | null } = { best: null };
  const rings = Math.max(1, Math.ceil(radius / ((cell / 1e6) * 111195 * Math.cos(p[1] * RAD))));
  for (let r = 0; r <= rings; r++) {
    for (let y = cy - r; y <= cy + r; y++)
      for (let x = cx - r; x <= cx + r; x++) {
        if (Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== r || x < 0 || y < 0 || x >= w || y >= h) continue;
        const c = y * w + x;
        for (let i = g.cellStart[c]; i < g.cellStart[c + 1]; i++) {
          const e = g.cellEdges[i], tw = g.edgeTwin[e];
          if (!(g.edgeAcc[e] & bit && !(g.edgeAcc[e] & isl)) && (isNone(tw) || !(g.edgeAcc[tw] & bit && !(g.edgeAcc[tw] & isl)))) continue;
          const pr = project(g, e, p);
          if (pr.d > radius) continue;
          const c2 = cls(g, e), motor = !!mode && motorized(mode);
          // Mejor la calle de verdad que el aparcamiento o la pista de al lado, y el muelle que la línea del transbordador
          const score = pr.d + (motor && (c2 === 'service' || c2 === 'track') ? 15 : 0) + (motor && c2 === 'motorway' ? 10 : 0) + (wayFlags(g, e) & F_FERRY ? 60 : 0);
          if (!found.best || score < found.best.score) found.best = { e, ...pr, score };
        }
      }
    // Lo que queda más allá del anillo siguiente ya no puede estar más cerca
    if (found.best && found.best.d < (r * cell * 111195 * Math.cos(p[1] * RAD)) / 1e6) break;
  }
  const best = found.best;
  if (!best) return null;
  const out: Snap[] = [];
  if (g.edgeAcc[best.e] & bit) out.push({ e: best.e, t: best.t, q: best.q, d: best.d });
  const tw = g.edgeTwin[best.e];
  if (!isNone(tw) && g.edgeAcc[tw] & bit) out.push({ e: tw, t: g.edgeLen[tw] - best.t, q: best.q, d: best.d });
  if (heading != null && out.length === 2) out.sort((a, b) => Math.abs(ad(heading, outBrg(g, a.e))) - Math.abs(ad(heading, outBrg(g, b.e))));
  return out;
}

// --- búsqueda -------------------------------------------------------------------------------------

/** Memoria de trabajo de la búsqueda, una por mapa: pedirla cada vez costaba más que muchas rutas cortas. */
interface Scratch { dist: Float64Array; prev: Int32Array; done: Uint8Array; goal: Uint8Array; touched: Int32Array; nt: number; heap: Heap }
const scratchOf = new WeakMap<Graph, Scratch>();
/** Lo que se sabe de cada tramo y no cambia: rumbos de entrada y de salida, y si tiene giros prohibidos. Se apunta al pasar por él. */
interface Lore { out: Uint16Array; inn: Uint16Array; ban: Uint8Array; cplx: Uint8Array; small: Uint8Array; /** hay bastantes calles que dejar fuera: en las redes de carreteras principales no se gana nada */ streets: boolean }
const loreOf = new WeakMap<Graph, Lore>();
const UNSET = 65535;
function lore(g: Graph): Lore {
  let l = loreOf.get(g);
  if (!l) {
    const small = Uint8Array.from(g.classes, (c) => (/^(?:motorway|trunk|primary|secondary|tertiary|ferry)/.test(c) ? 0 : 1)); let few = 0; for (let i = 0; i < g.ways; i++) few += small[g.wayCls[i]];
    l = { out: new Uint16Array(g.edges).fill(UNSET), inn: new Uint16Array(g.edges).fill(UNSET), ban: new Uint8Array(g.edges), cplx: new Uint8Array(g.edges), small, streets: few > g.ways * 0.3 };
    for (let i = 0; i < g.banFrom.length; i++) l.ban[g.banFrom[i]] = 1;
    for (const e of g.complexFrom.keys()) l.cplx[e] = 1;
    loreOf.set(g, l);
  }
  return l;
}

/** Montículo en memoria fija, que crece si hace falta: sin crear un objeto por cada paso. */
class Heap {
  k = new Float64Array(4096);
  v = new Int32Array(4096);
  n = 0;
  push(key: number, val: number) {
    if (this.n === this.k.length) { const k = new Float64Array(this.n * 2), v = new Int32Array(this.n * 2); k.set(this.k); v.set(this.v); this.k = k; this.v = v; }
    const k = this.k, v = this.v;
    let i = this.n++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  /** Quita el menor y devuelve su valor. */
  pop(): number {
    const k = this.k, v = this.v, top = v[0], n = --this.n, lk = k[n], lv = v[n];
    let i = 0;
    for (;;) {
      const l = 2 * i + 1, r = l + 1;
      if (l >= n) break;
      const m = r < n && k[r] < k[l] ? r : l;
      if (k[m] >= lk) break;
      k[i] = k[m]; v[i] = v[m]; i = m;
    }
    k[i] = lk; v[i] = lv;
    return top;
  }
}

export interface SearchOpts { avoid: Avoid; /** tramos encarecidos, para que la alternativa vaya por otro lado: un uno en cada uno */ penalty?: Uint8Array; excluded?: Set<number>; startPenalty?: number[]; /** coste que falta después de cada llegada posible */ endPenalty?: number[]; maxSettled?: number; truck?: { t: Truck; when: Date }; /** para las pruebas: mirar todas las calles */ whole?: boolean }

/** Cuánto más cuesta, al buscar la alternativa, lo que ya usa la primera. */
const DEAR = 1.8;
/** A más de esto en línea recta, lejos de la salida y de la llegada solo se miran carreteras: nadie cruza una provincia por calles y pistas. */
const LONG = 30000;

/** Camino de menor coste entre los puntos `from` y `to` ya ajustados a la red. */
export function shortest(g: Graph, from: Snap[], to: Snap[], mode: Mode, o: SearchOpts): { path: number[]; weight: number } | null {
  if (!from.length || !to.length) return null;
  const long = !o.whole && motorized(mode) && lore(g).streets && Math.min(...from.map((a) => Math.min(...to.map((b) => meters(a.q, b.q))))) > LONG;
  return (long ? seek(g, from, to, mode, o, true) : null) ?? seek(g, from, to, mode, o, false);
}

function seek(g: Graph, from: Snap[], to: Snap[], mode: Mode, o: SearchOpts, roads: boolean): { path: number[]; weight: number } | null {
  const bit = MODE_BIT[mode], C = costs(g, mode, o.avoid, o.truck), { w, ok } = C, E = g.edges, L = lore(g), { out, inn, ban, cplx, small } = L;
  let s = scratchOf.get(g);
  if (!s) scratchOf.set(g, (s = { dist: new Float64Array(E).fill(Infinity), prev: new Int32Array(E), done: new Uint8Array(E), goal: new Uint8Array(E), touched: new Int32Array(E), nt: 0, heap: new Heap() }));
  for (let i = 0; i < s.nt; i++) { const e = s.touched[i]; s.dist[e] = Infinity; s.done[e] = 0; }
  s.nt = 0; s.heap.n = 0;
  const { dist, prev, touched, done, goal, heap } = s, { nodeLon, nodeLat, nodeFlags, firstOut, edgeTo, edgeAcc, edgeLen, edgeWay, edgeTwin, wayCls } = g;
  // Estados con una restricción de vía intermedia pendiente: pocos, en un mapa aparte
  const tagged = new Map<number, number>(), tDist: number[] = [], tPrev: number[] = [], tEdge: number[] = [], tTag: number[] = [], tDone: boolean[] = [];
  // Llegadas: coste hasta el punto de destino y estado previo (o salida directa en el mismo tramo)
  const goalCost: number[] = [], goalPrev: number[] = [], goalStart: number[] = [], goalEdge: number[] = [];
  const pen = o.penalty, ex = o.excluded?.size ? o.excluded : null, motor = motorized(mode), foot = mode === 'foot', vmax = C.top;
  // Con varias llegadas posibles, la cota es la de la más favorable
  const goals: { q: P; pen: number }[] = [];
  to.forEach((t, i) => { const pen = o.endPenalty?.[i] ?? 0, same = goals.find((x) => x.q[0] === t.q[0] && x.q[1] === t.q[1]); if (same) same.pen = Math.min(same.pen, pen); else goals.push({ q: t.q, pen }); });
  const n1 = goals.length, gx = new Float64Array(goals.map((x) => x.q[0])), gy = new Float64Array(goals.map((x) => x.q[1])), gp = new Float64Array(goals.map((x) => x.pen));
  // El coseno de la latitud media, por lo bajo y uno para toda la búsqueda: así la cota nunca se pasa
  let yTop = 0; for (const x of [...from, ...to]) yTop = Math.max(yTop, Math.abs(x.q[1])); const kx = Math.max(0.05, Math.cos((yTop + 1.5) * RAD)) * 111195 * 0.999, ky = 111195 * 0.999;
  const h = (e: number) => { const v = edgeTo[e], x = nodeLon[v] / 1e6, y = nodeLat[v] / 1e6; let b = Infinity; for (let i = 0; i < n1; i++) { const dx = (gx[i] - x) * kx, dy = (gy[i] - y) * ky, d = Math.sqrt(dx * dx + dy * dy) / vmax + gp[i]; if (d < b) b = d; } return b; };
  const W = (e: number) => { if (!ok[e]) C.fill(e); return pen && pen[e] ? w[e] * DEAR : w[e]; };
  // Lejos de los extremos, solo carreteras
  const ends = roads ? [...from, ...to].map((x) => x.q).filter((q, i, l) => l.findIndex((y) => meters(q, y) < 2000) === i) : [], far = 9000 + 0.06 * (roads ? meters(from[0].q, to[0].q) : 0), far2 = far * far;
  const away = (v: number) => { const x = nodeLon[v] / 1e6, y = nodeLat[v] / 1e6; for (const q of ends) { const dx = (q[0] - x) * kx, dy = (q[1] - y) * ky; if (dx * dx + dy * dy < far2) return false; } return true; };
  // Valores en el montículo: >= 0 tramo; de -2 hacia abajo, estado con restricción pendiente (-2 - índice);
  // desde GOAL0 hacia abajo, una llegada (GOAL0 - índice)
  const GOAL0 = -1_000_000_000;
  const setUntagged = (e: number, d: number, p: number) => {
    if (dist[e] === Infinity) touched[s!.nt++] = e;
    dist[e] = d;
    prev[e] = p;
  };

  const targetOf = new Map<number, { t: number; pen: number }>();
  to.forEach((t, j) => { const pen = o.endPenalty?.[j] ?? 0, old = targetOf.get(t.e); if (W(t.e) !== Infinity && (!old || pen < old.pen)) targetOf.set(t.e, { t: t.t, pen }); });
  for (const e of targetOf.keys()) goal[e] = 1;
  const finish = (r: { path: number[]; weight: number } | null) => { for (const e of targetOf.keys()) goal[e] = 0; return r; };

  from.forEach((st, i) => {
    if (ex?.has(st.e) || W(st.e) === Infinity) return;
    const d = (edgeLen[st.e] - st.t) * (W(st.e) / Math.max(0.01, edgeLen[st.e])) + (o.startPenalty?.[i] ?? 0);
    if (d < dist[st.e]) {
      setUntagged(st.e, d, -1);
      heap.push(d + h(st.e), st.e);
    }
    // Salida y llegada en el mismo tramo, en el sentido de la marcha
    to.forEach((t, j) => {
      if (t.e === st.e && t.t >= st.t) {
        const gc = (t.t - st.t) * (W(st.e) / Math.max(0.01, edgeLen[st.e])) + (o.startPenalty?.[i] ?? 0) + (o.endPenalty?.[j] ?? 0);
        goalCost.push(gc);
        goalPrev.push(-1);
        goalStart.push(i);
        goalEdge.push(st.e);
        heap.push(gc, GOAL0 - (goalCost.length - 1));
      }
    });
  });

  let settled = 0;
  const max = o.maxSettled ?? 3_000_000;

  while (heap.n) {
    const state = heap.pop();
    if (state <= GOAL0) {
      const gi = GOAL0 - state;
      if (goalStart[gi] >= 0) return finish({ path: [from[goalStart[gi]].e], weight: goalCost[gi] });
      // Reconstruir: el tramo de llegada y, hacia atrás, los anteriores
      const path: number[] = [goalEdge[gi]];
      let cur = goalPrev[gi];
      while (cur !== -1) {
        if (cur >= 0) { path.push(cur); cur = prev[cur]; }
        else { const ti = -2 - cur; path.push(tEdge[ti]); cur = tPrev[ti]; }
      }
      return finish({ path: path.reverse(), weight: goalCost[gi] });
    }
    // La primera vez que sale un tramo ya es por el mejor camino: las demás entradas suyas son viejas
    let e: number, tag: number, ge: number;
    if (state >= 0) {
      e = state;
      if (done[e]) continue;
      done[e] = 1; tag = 0; ge = dist[e];
    } else {
      const ti = -2 - state;
      if (tDone[ti]) continue;
      tDone[ti] = true; e = tEdge[ti]; tag = tTag[ti]; ge = tDist[ti];
    }
    if (++settled > max) return finish(null);
    const v = edgeTo[e], nf = nodeFlags[v];
    if (motor && nf & N_BLOCK_MOTOR) continue; // pivotes, puertas cerradas: no se pasa
    const tw = edgeTwin[e], a = firstOut[v], z = firstOut[v + 1];
    let inB = inn[e];
    if (inB === UNSET) inB = inn[e] = Math.round(inBrg(g, e) * 100) % 36000;
    let outs = 0;
    for (let n = a; n < z; n++) if (n !== tw && edgeAcc[n] & bit && !ex?.has(n)) outs++;
    const calm = roads && away(v);
    for (let n = a; n < z; n++) {
      if (!(edgeAcc[n] & bit)) continue;
      const g1 = goal[n];
      // (una rotonda o un enlace sin nombre de carretera pueden unir dos: solo se dejan fuera las calles que salen de una carretera)
      if (calm && !g1 && small[wayCls[edgeWay[n]]] && (outs > 1 || !small[wayCls[edgeWay[e]]])) continue;
      if (ex?.has(n) || (W(n) === Infinity && !g1)) continue;
      let extra = 0;
      if (n === tw) {
        if (outs > 0 && !foot) continue; // media vuelta solo en un callejón sin salida
        extra += foot ? 2 : 30;
      }
      if (ban[e] && banned(g, e, n, bit)) continue;
      let ntag = 0;
      if (tag) {
        const r = g.complex[tag - 1];
        if (edgeWay[n] === r.way && n !== tw) ntag = tag; // sigue por la vía intermedia
        else if (v === r.end) {
          const inTo = r.to.includes(n);
          if (r.only ? !inTo : inTo) continue;
        }
      } else if (cplx[e]) {
        const list = g.complexFrom.get(e);
        if (list) for (const k of list) if (g.complex[k].modes & bit && edgeWay[n] === g.complex[k].way) ntag = k + 1;
      }
      let ob = out[n];
      if (ob === UNSET) ob = out[n] = Math.round(outBrg(g, n) * 100) % 36000;
      extra += turnTime(((ob - inB + 54000) % 36000) / 100 - 180, mode);
      if (nf & N_SIGNALS) extra += motor ? 10 : mode === 'bike' ? 5 : 3;
      if (mode === 'bike' && nf & N_BLOCK_BIKE) extra += 30;
      const base = ge + extra;
      // ¿Es el tramo de llegada? Se llega al punto, no al final del tramo
      if (g1) {
        const t = targetOf.get(n)!, gc = base + t.t * (W(n) / Math.max(0.01, edgeLen[n])) + t.pen;
        goalCost.push(gc);
        goalPrev.push(state);
        goalStart.push(-1);
        goalEdge.push(n);
        heap.push(gc, GOAL0 - (goalCost.length - 1));
      }
      const nd = base + W(n);
      if (!ntag) {
        if (nd < dist[n]) {
          setUntagged(n, nd, state);
          heap.push(nd + h(n), n);
        }
      } else {
        const key = n * 64 + ntag;
        let ti = tagged.get(key);
        if (ti === undefined) {
          ti = tEdge.push(n) - 1;
          tTag.push(ntag); tDist.push(Infinity); tPrev.push(-1); tDone.push(false);
          tagged.set(key, ti);
        }
        if (nd < tDist[ti]) {
          tDist[ti] = nd;
          tPrev[ti] = state;
          heap.push(nd + h(n), -2 - ti);
        }
      }
    }
  }
  return finish(null);
}

// --- respuesta en formato OSRM ----------------------------------------------------------------------

const MODS = (a: number) => {
  const x = Math.abs(a), s = a > 0 ? 'right' : 'left';
  return x < 18 ? 'straight' : x < 45 ? 'slight ' + s : x < 125 ? s : x < 168 ? 'sharp ' + s : 'uturn';
};
const DIR: Record<string, string> = {
  through: 'straight', left: 'left', right: 'right', slight_left: 'slight left', slight_right: 'slight right', sharp_left: 'sharp left',
  sharp_right: 'sharp right', reverse: 'uturn', merge_to_left: 'straight', merge_to_right: 'straight', none: 'none', '': 'none',
};
function lanesFor(tl: string, mod: string) {
  if (!tl) return undefined;
  const L = tl.split('|').map((x) => x.split(';').map((d) => DIR[d.trim()] ?? 'none'));
  if (L.length < 2) return undefined;
  const fam = (m: string) => (/left|uturn/.test(m) ? 'l' : /right/.test(m) ? 'r' : 's'), want = fam(mod);
  const out = L.map((d) => {
    const u = d.find((x) => fam(x === 'none' ? 'straight' : x) === want);
    return { indications: d, valid: !!u, active: !!u, ...(u ? { valid_indication: u } : {}) };
  });
  return out.some((x) => x.valid) ? out : undefined;
}

export function encode6(cs: P[]): string {
  let o = '', pa = 0, pb = 0;
  const put = (v: number) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; }
    o += String.fromCharCode(v + 63);
  };
  for (const [lng, lat] of cs) {
    const a = Math.round(lat * 1e6), b = Math.round(lng * 1e6);
    put(a - pa); put(b - pb);
    pa = a; pb = b;
  }
  return o;
}

interface Piece { e: number; start: number; end: number }

/** Un tramo de la ruta (entre dos paradas) en formato OSRM. */
function legJson(g: Graph, path: number[], A: Snap, B: Snap, mode: Mode) {
  const bit = MODE_BIT[mode], motor = motorized(mode);
  // Salir o llegar justo en un cruce (o en un muelle) no es una etapa de cero metros
  while (path.length > 1 && g.edgeLen[path[0]] - A.t < 0.5) { path = path.slice(1); A = { ...A, e: path[0], t: 0 }; }
  while (path.length > 1 && B.t < 0.5) { path = path.slice(0, -1); const e = path[path.length - 1]; B = { ...B, e, t: g.edgeLen[e] }; }
  const coords: P[] = [];
  const an = { maxspeed: [] as object[], duration: [] as number[], distance: [] as number[] };
  const pieces: Piece[] = [];
  path.forEach((e, k) => {
    const pts = edgePoints(g, e), cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + meters(pts[i - 1], pts[i]));
    const scale = cum[cum.length - 1] > 0 ? g.edgeLen[e] / cum[cum.length - 1] : 1;
    const from = k === 0 ? A.t : 0, to = k === path.length - 1 ? B.t : g.edgeLen[e];
    let c: P[] = [];
    c.push(k === 0 ? A.q : pts[0]);
    for (let i = 1; i < pts.length - 1; i++) if (cum[i] * scale > from && cum[i] * scale < to) c.push(pts[i]);
    c.push(k === path.length - 1 ? B.q : pts[pts.length - 1]);
    if (k > 0) c = c.slice(1);
    const slow = mode === 'truck' ? g.truck?.rules[g.truck.way[g.edgeWay[e]]]?.v : 0, v = speedKmh(g, e, mode) / 3.6, sign = maxOf(g, e), max = slow ? Math.min(sign || slow, slow) : sign, start = Math.max(0, coords.length - 1);
    for (const p of c) {
      if (!coords.length) { coords.push(p); continue; }
      const d = meters(coords[coords.length - 1], p);
      coords.push(p);
      an.maxspeed.push(max && max < 255 ? { speed: max, unit: 'km/h' } : { unknown: true });
      an.distance.push(+d.toFixed(1));
      an.duration.push(+(d / v).toFixed(3));
    }
    pieces.push({ e, start, end: coords.length - 1 });
  });
  if (coords.length === 1) coords.push(coords[0]);

  type Step = { from: number; to: number; extra: number; [k: string]: unknown };
  const steps: Step[] = [];
  const st: { cur: Step | null } = { cur: null };
  const bIn = (m: Piece) => Math.round(bearing(coords[Math.max(m.start, m.end - 1)], coords[m.end]));
  const bOut = (m: Piece) => Math.round(bearing(coords[m.start], coords[Math.min(m.end, m.start + 1)]));
  const rb = (e: number) => (wayFlags(g, e) & F_ROUNDABOUT) !== 0;
  const link = (e: number) => (wayFlags(g, e) & F_LINK) !== 0;
  const fast = (e: number) => /^(motorway|trunk)$/.test(cls(g, e));
  const label = (e: number) => (rb(e) ? '' : nameOf(g, e));
  const open = (man: Record<string, unknown>, m: Piece) => {
    const c: Step = { intersections: [], maneuver: man, name: label(m.e), mode: wayFlags(g, m.e) & F_FERRY ? 'ferry' : 'driving', driving_side: 'right', from: m.start, to: m.end, extra: 0 };
    const ref = refOf(g, m.e), dest = destOf(g, m.e);
    if (ref) c.ref = ref;
    if (dest) c.destinations = dest;
    steps.push(c);
    st.cur = c;
    return c;
  };
  let rbExit = 0, rbStep: Step | null = null;
  pieces.forEach((m, k) => {
    const p = pieces[k - 1];
    let ln: ReturnType<typeof lanesFor>;
    let extra = 0;
    if (!p) open({ type: 'depart', bearing_before: 0, bearing_after: bOut(m), location: coords[0] }, m);
    else {
      const v = g.edgeTo[p.e], a = bIn(p), b = bOut(m), turn = ad(a, b), mod = MODS(turn);
      const outs: number[] = [];
      for (let n = g.firstOut[v]; n < g.firstOut[v + 1]; n++)
        if (n !== g.edgeTwin[p.e] && g.edgeAcc[n] & bit && !(motor && cls(g, n) === 'service' && n !== m.e)) outs.push(n);
      const base = { bearing_before: a, bearing_after: b, location: coords[m.start], modifier: mod };
      const nm = label(m.e), pnm = label(p.e), rf = refOf(g, m.e), prf = refOf(g, p.e);
      const same = (nm && nm === pnm) || (rf && rf === prf) || (!nm && !pnm && !rf && !prf);
      extra = turnTime(turn, mode) + (g.nodeFlags[v] & N_SIGNALS ? (motor ? 10 : 4) : 0);
      ln = lanesFor(lanesOf(g, p.e), mod);
      if (rb(m.e) && !rb(p.e)) {
        rbExit = 0;
        rbStep = open({ type: 'roundabout', ...base, exit: 1 }, m);
      } else if (rb(m.e)) {
        if (outs.some((x) => !rb(x))) rbExit++;
      } else if (rb(p.e) && rbStep) {
        (rbStep.maneuver as Record<string, unknown>).exit = rbExit + 1;
        rbStep.name = nm;
        if (rf) rbStep.ref = rf;
        open({ type: 'exit roundabout', ...base }, m);
      } else if (link(m.e) && !link(p.e) && fast(p.e)) {
        const c = open({ type: 'off ramp', ...base, modifier: /left/.test(mod) ? 'slight left' : 'slight right' }, m);
        const ex = g.junction.get(v);
        if (ex) c.exits = ex;
      } else if (link(m.e) && !link(p.e) && /^(motorway|trunk)_link$/.test(cls(g, m.e))) open({ type: 'on ramp', ...base }, m);
      else if (link(p.e) && !link(m.e) && fast(m.e)) open({ type: 'merge', ...base, modifier: turn >= 0 ? 'slight right' : 'slight left' }, m);
      else if (link(m.e) && link(p.e) && outs.length > 1 && g.edgeWay[m.e] !== g.edgeWay[p.e]) open({ type: 'fork', ...base, modifier: turn >= 0 ? 'slight right' : 'slight left' }, m);
      else if (Math.abs(turn) > 40 && outs.length > 0) {
        const straight = outs.some((x) => x !== m.e && Math.abs(ad(a, outBrg(g, x))) < 35);
        if (outs.length === 1 && same) { /* la calle tuerce: nada que decir */ }
        else open({ type: !straight && outs.length > 1 ? 'end of road' : same ? 'continue' : 'turn', ...base }, m);
      } else if (Math.abs(turn) > 16 && outs.length > 1 && !same) open({ type: 'turn', ...base }, m);
      else if (!same && (nm || rf)) open({ type: 'new name', ...base }, m);
    }
    const c = st.cur;
    if (!c) return;
    c.extra += extra;
    const fl = wayFlags(g, m.e), cl: string[] = [];
    if (/^motorway/.test(cls(g, m.e))) cl.push('motorway');
    if (fl & F_TUNNEL) cl.push('tunnel');
    if (fl & F_TOLL) cl.push('toll');
    if (fl & F_FERRY) cl.push('ferry');
    (c.intersections as object[]).push({ location: coords[m.start], bearings: [], entry: [], ...(cl.length ? { classes: cl } : {}), ...(ln ? { lanes: ln } : {}) });
    c.to = m.end;
  });
  const n = coords.length - 1, last = pieces[pieces.length - 1];
  steps.push({
    intersections: [{ location: coords[n], bearings: [], entry: [true] }],
    maneuver: { type: 'arrive', bearing_before: last ? bIn(last) : 0, bearing_after: 0, location: coords[n] },
    name: last ? label(last.e) : '', mode: 'driving', from: n, to: n, extra: 0,
  });
  let D = 0, U = 0;
  const out = steps.map((s) => {
    const { from, to, extra, ...rest } = s;
    const geometry = encode6(from === to ? [coords[from], coords[from]] : coords.slice(from, to + 1));
    const distance = an.distance.slice(from, to).reduce((x, y) => x + y, 0);
    const duration = an.duration.slice(from, to).reduce((x, y) => x + y, 0) + extra;
    D += distance;
    U += duration;
    return { ...rest, geometry, distance: +distance.toFixed(1), duration: +duration.toFixed(1), weight: +duration.toFixed(1) };
  });
  return { steps: out, annotation: an, distance: +D.toFixed(1), duration: +U.toFixed(1), weight: +U.toFixed(1), summary: '', via_waypoints: [] };
}

export interface OfflineRequest { stops: P[]; mode: Mode; avoid: Avoid; brg?: number | null; alternatives?: boolean; exclude?: P[]; /** zonas donde no se puede entrar */ areas?: P[][]; /** vehículo pesado y hora de salida (mode «truck») */ truck?: { t: Truck; when: Date } }

/** Calcula la ruta (y una alternativa si se pide) y la devuelve en formato OSRM. */
export function routeOffline(g: Graph, r: OfflineRequest) {
  if (r.stops.length < 2) throw new OfflineRouteError('Hace falta una salida y un destino');
  // Un camión nunca recibe una ruta de coche: sin restricciones en el mapa o sin perfil, no hay ruta
  if (r.mode === 'truck') { if (!r.truck) throw new OfflineRouteError('Falta el perfil del camión'); truckTable(g, r.truck.t, r.truck.when); }
  const snaps = r.stops.map((p, i) => snap(g, p, r.mode, 600, i === 0 ? r.brg : null));
  const bad = snaps.findIndex((s) => !s.length);
  if (bad >= 0) throw new OfflineRouteError(bad === 0 ? 'La salida está lejos de cualquier calle de la región descargada' : 'El destino está lejos de cualquier calle de la región descargada');
  const excluded = new Set<number>();
  for (const p of r.exclude ?? []) for (const s of snap(g, p, null, 40)) { excluded.add(s.e); const tw = g.edgeTwin[s.e]; if (!isNone(tw)) excluded.add(tw); }
  // Basta con cerrar las entradas: lo de dentro queda aislado
  for (const a of r.areas ?? []) {
    let w = 180, s = 90, e = -180, n = -90;
    for (const [x, y] of a) { w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y); }
    const inside = (v: number) => { const x = g.nodeLon[v] / 1e6, y = g.nodeLat[v] / 1e6; return x >= w && x <= e && y >= s && y <= n && pointInPolygon([x, y], [a]); };
    for (let i = 0; i < g.edges; i++) if (inside(g.edgeTo[i]) && !inside(g.edgeFrom[i])) excluded.add(i);
  }
  const opts = (penalty?: Uint8Array): SearchOpts => ({ avoid: r.avoid, excluded, penalty, truck: r.truck });
  const plan = (penalty?: Uint8Array) => {
    const legs: { path: number[]; A: Snap; B: Snap }[] = [];
    let weight = 0;
    for (let i = 1; i < snaps.length; i++) {
      const start = snaps[i - 1], end = snaps[i];
      const sp = i === 1 && r.brg != null ? start.map((s) => (Math.abs(ad(r.brg!, outBrg(g, s.e))) > 100 ? 60 : 0)) : undefined;
      const res = shortest(g, start, end, r.mode, { ...opts(penalty), startPenalty: sp });
      if (!res) return null;
      const A = start.find((s) => s.e === res.path[0]) ?? start[0];
      const B = end.find((s) => s.e === res.path[res.path.length - 1]) ?? end[0];
      legs.push({ path: res.path, A, B });
      weight += res.weight;
    }
    return { legs, weight };
  };
  const best = plan();
  if (!best) throw new OfflineRouteError(r.mode === 'truck' ? 'No hay una ruta apta para tu vehículo entre esos puntos con las restricciones registradas en el mapa' : 'No hay ruta entre esos puntos con los datos descargados y este medio de transporte');
  const routes = [best];
  if (r.alternatives && snaps.length === 2) {
    const pen = new Uint8Array(g.edges), used = new Set(best.legs.flatMap((l) => l.path));
    for (const e of used) { pen[e] = 1; const tw = g.edgeTwin[e]; if (!isNone(tw)) pen[tw] = 1; }
    const alt = plan(pen);
    if (alt) {
      const altEdges = alt.legs.flatMap((l) => l.path);
      const shared = altEdges.filter((e) => used.has(e)).reduce((s, e) => s + g.edgeLen[e], 0);
      const total = altEdges.reduce((s, e) => s + g.edgeLen[e], 0);
      if (total > 0 && shared / total < 0.75) routes.push(alt);
    }
  }
  const json = routes.map((x) => {
    const legs = x.legs.map((l) => legJson(g, l.path, l.A, l.B, r.mode));
    return { legs, distance: legs.reduce((s, l) => s + l.distance, 0), duration: legs.reduce((s, l) => s + l.duration, 0), weight: x.weight, weight_name: 'atajo', ...(r.truck ? { truck: x.legs.flatMap((l) => truckIssues(g, l.path, r.truck!.t, r.truck!.when)) } : {}) };
  });
  // La alternativa solo vale si no es mucho más lenta
  const ok = json.filter((x, i) => i === 0 || x.duration <= json[0].duration * 1.4);
  return { code: 'Ok', routes: ok, waypoints: snaps.map((s) => ({ location: s[0].q, distance: +s[0].d.toFixed(1), name: nameOf(g, s[0].e) })) };
}

/**
 * Hasta `k` enlaces posibles con esta red alrededor de un punto, separados entre sí: el más cercano, el de la
 * vía rápida más cercana y el que queda hacia el destino. Elegir entre varios evita rodeos.
 */
export function joinsNear(g: Graph, p: P, mode: Mode, radius: number, accept: (q: P, cls: string) => boolean, toward: P, k = 5): P[] {
  const { x0, y0, cell, w, h } = g.grid, bit = MODE_BIT[mode], dLat = radius / 111195, dLon = dLat / Math.max(0.1, Math.cos(p[1] * RAD));
  const cx = (v: number) => Math.floor((v * 1e6 - x0) / cell), cy = (v: number) => Math.floor((v * 1e6 - y0) / cell);
  const seen = new Set<number>(), all: { q: P; d: number; fast: boolean; s: number }[] = [];
  for (let y = Math.max(0, cy(p[1] - dLat)); y <= Math.min(h - 1, cy(p[1] + dLat)); y++) for (let x = Math.max(0, cx(p[0] - dLon)); x <= Math.min(w - 1, cx(p[0] + dLon)); x++) {
    const c = y * w + x;
    for (let i = g.cellStart[c]; i < g.cellStart[c + 1]; i++) {
      const e = g.cellEdges[i];
      if (seen.has(e)) continue;
      seen.add(e);
      const tw = g.edgeTwin[e];
      if (!((g.edgeAcc[e] & bit && !(g.edgeAcc[e] & ISLAND[mode])) || (!isNone(tw) && g.edgeAcc[tw] & bit && !(g.edgeAcc[tw] & ISLAND[mode])))) continue;
      const pr = project(g, e, p);
      if (pr.d <= radius && accept(pr.q, cls(g, e))) all.push({ q: pr.q, d: pr.d, fast: /^(motorway|trunk)/.test(cls(g, e)), s: pr.d + meters(pr.q, toward) });
    }
  }
  const out: P[] = [], far = (q: P) => out.every((o) => meters(o, q) > Math.min(2500, radius / 12));
  const take = (l: typeof all, n: number) => { for (const x of l) { if (n <= 0 || out.length >= k) break; if (far(x.q)) { out.push(x.q); n--; } } };
  take([...all].sort((a, b) => a.d - b.d), 2);
  take(all.filter((x) => x.fast).sort((a, b) => a.d - b.d), 2);
  take([...all].sort((a, b) => a.s - b.s), k);
  return out;
}
/** Un trozo de ruta por una red entre varias salidas y llegadas posibles, cada una con su coste. */
export function routeBetween(g: Graph, from: { q: P; pen: number }[], to: { q: P; pen: number }[], r: Omit<OfflineRequest, 'stops'>): { json: any; from: number; to: number } | null {
  const F: Snap[] = [], T: Snap[] = [], fi: number[] = [], ti: number[] = [], fp: number[] = [], tp: number[] = [];
  from.forEach((x, i) => { for (const s of snap(g, x.q, r.mode, 120)) { F.push(s); fi.push(i); fp.push(x.pen); } });
  to.forEach((x, i) => { for (const s of snap(g, x.q, r.mode, 120)) { T.push(s); ti.push(i); tp.push(x.pen); } });
  if (!F.length || !T.length) return null;
  const res = shortest(g, F, T, r.mode, { avoid: r.avoid, startPenalty: fp, endPenalty: tp, truck: r.truck, maxSettled: 6_000_000 });
  if (!res) return null;
  const a = F.findIndex((s) => s.e === res.path[0]), last = res.path[res.path.length - 1];
  let b = -1;
  T.forEach((s, i) => { if (s.e === last && (b < 0 || tp[i] < tp[b])) b = i; });
  const leg = legJson(g, res.path, F[a], T[b], r.mode);
  return { from: fi[a], to: ti[b], json: { code: 'Ok', routes: [{ legs: [leg], distance: leg.distance, duration: leg.duration, weight: res.weight, weight_name: 'atajo', ...(r.truck ? { truck: truckIssues(g, res.path, r.truck.t, r.truck.when) } : {}) }], waypoints: [F[a], T[b]].map((s) => ({ location: s.q, distance: +s.d.toFixed(1), name: nameOf(g, s.e) })) } };
}
/** Coste (segundos) de llegar de un punto a varios, o al revés: para elegir el enlace. Infinito si no se puede. */
export function costsTo(g: Graph, p: P, qs: P[], r: Omit<OfflineRequest, 'stops'>, back = false): number[] {
  const S = snap(g, p, r.mode, 600, back ? null : r.brg);
  return qs.map((q) => { const Q = snap(g, q, r.mode, 120); if (!S.length || !Q.length) return Infinity; return shortest(g, back ? Q : S, back ? S : Q, r.mode, { avoid: r.avoid, truck: r.truck, maxSettled: 900_000 })?.weight ?? Infinity; });
}

/** Tramos a los que se llega desde otros con esos costes; se deja de contar al pasar de `limit`. */
function reach(g: Graph, seeds: number[], w: Float32Array, bit: number, limit: number): Set<number> | Uint8Array {
  const all = limit === Infinity ? new Uint8Array(g.edges) : null, few = new Set<number>(), q: number[] = [];
  const put = (e: number) => { if (all ? all[e] : few.has(e)) return; if (all) all[e] = 1; else few.add(e); q.push(e); };
  seeds.forEach(put);
  while (q.length && few.size < limit) {
    const e = q.pop()!, v = g.edgeTo[e];
    if (g.nodeFlags[v] & N_BLOCK_MOTOR) continue;
    for (let n = g.firstOut[v]; n < g.firstOut[v + 1]; n++) if (g.edgeAcc[n] & bit && w[n] !== Infinity && n !== g.edgeTwin[e] && !banned(g, e, n, bit)) put(n);
  }
  return all ?? few;
}
/**
 * Vehículos pesados: el punto más cercano a `p` por el que pueden circular con sus medidas. Para un destino, `from` son
 * los puntos desde los que tiene que haber paso; para una salida (null) basta con que desde él se salga a la red.
 */
export function approach(g: Graph, p: P, r: Pick<OfflineRequest, 'avoid' | 'truck'>, from: P[] | null, radius = 4000): { q: P; d: number; road: string } | null {
  const bit = MODE_BIT.truck, { w } = costs(g, 'truck', r.avoid, r.truck), { x0, y0, cell, w: W, h: H } = g.grid, dLat = radius / 111195, dLon = dLat / Math.max(0.1, Math.cos(p[1] * RAD));
  const cx = (v: number) => Math.floor((v * 1e6 - x0) / cell), cy = (v: number) => Math.floor((v * 1e6 - y0) / cell), seen = new Set<number>(), all: { e: number; q: P; d: number }[] = [];
  const free = (e: number) => !isNone(e) && !!(g.edgeAcc[e] & bit) && !(g.edgeAcc[e] & ISLAND.truck) && w[e] !== Infinity;
  for (let y = Math.max(0, cy(p[1] - dLat)); y <= Math.min(H - 1, cy(p[1] + dLat)); y++) for (let x = Math.max(0, cx(p[0] - dLon)); x <= Math.min(W - 1, cx(p[0] + dLon)); x++) {
    const c = y * W + x;
    for (let i = g.cellStart[c]; i < g.cellStart[c + 1]; i++) {
      const e = g.cellEdges[i];
      if (seen.has(e) || !(free(e) || free(g.edgeTwin[e]))) continue;
      seen.add(e);
      const pr = project(g, e, p);
      if (pr.d <= radius) all.push({ e, q: pr.q, d: pr.d });
    }
  }
  all.sort((a, b) => a.d - b.d);
  const both = (e: number) => [e, g.edgeTwin[e]].filter(free), ok = from ? reach(g, from.flatMap((q) => snap(g, q, 'truck', 200).map((s) => s.e)).filter(free), w, bit, Infinity) as Uint8Array : null, shut = new Set<number>();
  for (const c of all) {
    if (ok ? !both(c.e).some((e) => ok[e]) : both(c.e).every((e) => shut.has(e))) continue;
    if (!ok) { const l = reach(g, both(c.e), w, bit, 2500) as Set<number>; if (l.size < 2500 && l.size < g.edges / 3) { l.forEach((e) => shut.add(e)); continue; } }
    return { q: c.q, d: c.d, road: refOf(g, c.e) || nameOf(g, c.e) };
  }
  return null;
}

/** Comprobación usada por las pruebas: ningún paso de la ruta incumple un giro prohibido. */
export function violations(g: Graph, path: number[], mode: Mode): string[] {
  const bit = MODE_BIT[mode], out: string[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    if (!(g.edgeAcc[b] & bit)) out.push(`tramo ${b} no permitido`);
    if (g.edgeTo[a] !== g.edgeFrom[b]) out.push(`tramos ${a}→${b} no se tocan`);
    if (banned(g, a, b, bit)) out.push(`giro prohibido ${a}→${b}`);
  }
  // Restricciones con vía intermedia
  g.complex.forEach((r) => {
    if (!(r.modes & bit)) return;
    for (let i = 0; i < path.length - 1; i++) {
      if (!r.from.includes(path[i]) || g.edgeWay[path[i + 1]] !== r.way) continue;
      let j = i + 1;
      while (j + 1 < path.length && g.edgeWay[path[j + 1]] === r.way) j++;
      if (j + 1 >= path.length || g.edgeTo[path[j]] !== r.end) continue;
      const inTo = r.to.includes(path[j + 1]);
      if (r.only ? !inTo : inTo) out.push(`restricción con vía intermedia incumplida en ${path[i]}`);
    }
  });
  return out;
}

