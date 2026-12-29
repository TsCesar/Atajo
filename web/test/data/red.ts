/** Una red de calles inventada, en cuadrícula, en la forma en que la lee el motor sin conexión. Para las pruebas de rutas. */
import type { Graph } from '../../src/offline/graph.ts';

const CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'track'];
type Edge = { a: number; b: number; cls: string };
/** Cuadrícula de `W` por `H` cruces a unos 740 m; `cls` dice qué carretera hay entre dos (null: ninguna). */
export function network(W: number, H: number, cls: (x0: number, y0: number, x1: number, y1: number) => string | null): Graph {
  const step = 0.009, id = (x: number, y: number) => y * W + x, lon = (x: number) => -5 + x * step, lat = (y: number) => 42 + y * step * 0.75;
  const l: Edge[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [X, Y] of [[x + 1, y], [x, y + 1]]) { if (X >= W || Y >= H) continue; const c = cls(x, y, X, Y); if (c) l.push({ a: id(x, y), b: id(X, Y), cls: c }); }
  const es = l.flatMap((e, w) => [{ f: e.a, t: e.b, w }, { f: e.b, t: e.a, w }]).sort((p, q) => p.f - q.f || p.t - q.t), n = W * H, E = es.length;
  const firstOut = new Uint32Array(n + 1); for (const e of es) firstOut[e.f + 1]++; for (let i = 0; i < n; i++) firstOut[i + 1] += firstOut[i];
  const at = new Map(es.map((e, i) => [`${e.f}-${e.t}`, i])), P = (i: number): [number, number] => [lon(i % W), lat(Math.floor(i / W))];
  const len = (e: { f: number; t: number }) => { const a = P(e.f), b = P(e.t); return Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111195; };
  const cell = 20000, x0 = Math.floor(lon(0) * 1e6) - cell, y0 = Math.floor(lat(0) * 1e6) - cell, w = Math.ceil((lon(W) * 1e6 - x0) / cell) + 2, h = Math.ceil((lat(H) * 1e6 - y0) / cell) + 2, cells: Set<number>[] = Array.from({ length: w * h }, () => new Set());
  es.forEach((e, i) => { const a = P(e.f), b = P(e.t); for (let k = 0; k <= 8; k++) cells[Math.floor((((a[1] + ((b[1] - a[1]) * k) / 8) * 1e6) - y0) / cell) * w + Math.floor((((a[0] + ((b[0] - a[0]) * k) / 8) * 1e6) - x0) / cell)].add(i); });
  const cellStart = new Uint32Array(w * h + 1); cells.forEach((c, i) => (cellStart[i + 1] = cellStart[i] + c.size));
  const zero = (k: number) => new Uint32Array(k);
  return {
    nodes: n, edges: E, ways: l.length, classes: CLASSES, nodeLon: Int32Array.from({ length: n }, (_, i) => Math.round(P(i)[0] * 1e6)), nodeLat: Int32Array.from({ length: n }, (_, i) => Math.round(P(i)[1] * 1e6)), nodeFlags: new Uint8Array(n), firstOut,
    edgeTo: Uint32Array.from(es, (e) => e.t), edgeFrom: Uint32Array.from(es, (e) => e.f), edgeLen: Float32Array.from(es, len), edgeWay: Uint32Array.from(es, (e) => e.w), edgeAcc: new Uint8Array(E).fill(0xf), edgeTwin: Uint32Array.from(es, (e) => at.get(`${e.t}-${e.f}`)!),
    shapeStart: zero(E + 1), shapeLon: new Int32Array(0), shapeLat: new Int32Array(0), wayName: zero(l.length), wayRef: zero(l.length), wayDest: zero(l.length), wayDestB: zero(l.length), wayLanesF: zero(l.length), wayLanesB: zero(l.length),
    wayCls: Uint8Array.from(l, (e) => CLASSES.indexOf(e.cls)), wayMaxF: new Uint8Array(l.length), wayMaxB: new Uint8Array(l.length), wayFlags: new Uint16Array(l.length), wayFerryMin: new Uint16Array(l.length), junction: new Map(), banFrom: zero(0), banTo: zero(0), banModes: new Uint8Array(0), complex: [], complexFrom: new Map(),
    grid: { x0, y0, cell, w, h }, cellStart, cellEdges: Uint32Array.from(cells.flatMap((c) => [...c])), strings: [''], truck: null,
  };
}
