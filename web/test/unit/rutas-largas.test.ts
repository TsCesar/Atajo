// En un viaje largo, lejos de la salida y de la llegada solo se miran carreteras. Tiene que salir lo mismo que mirándolo todo, y si por carreteras
// no se llega, hay que mirarlo todo. La red es inventada: una cuadrícula de 60 × 36 km con carreteras cada 6 km y calles entre medias.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OfflineRouteError, routeOffline, shortest, snap } from '../../src/offline/router.ts';
import type { Graph } from '../../src/offline/graph.ts';
import { rpc, type Port } from '../../src/util/rpc.ts';

const CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'track'];
type Edge = { a: number; b: number; cls: string };
function network(W: number, H: number, cls: (x0: number, y0: number, x1: number, y1: number) => string | null): Graph {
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
const main = (a: number) => a % 8 === 0;
const roads = network(80, 48, (x, y, X, Y) => (y === Y ? main(y) : main(x)) ? ((y === Y ? y : x) % 16 === 0 ? 'primary' : 'secondary') : (x + y) % 7 === 0 ? 'residential' : (x * 5 + y * 3) % 11 === 0 ? null : 'unclassified');
const avoid = { tolls: false, highways: false, ferries: false, unpaved: false } as never;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const weight = (g: Graph, a: [number, number], b: [number, number], whole: boolean) => shortest(g, snap(g, a, 'car', 1500), snap(g, b, 'car', 1500), 'car', { avoid, whole })?.weight;

test('un viaje largo sale igual mirando solo carreteras por el medio que mirándolo todo', () => {
  let n = 0;
  while (n < 40) {
    const a: [number, number] = [-5 + rnd() * 0.7, 42 + rnd() * 0.31], b: [number, number] = [-5 + rnd() * 0.7, 42 + rnd() * 0.31];
    if (Math.hypot((a[0] - b[0]) * 82500, (a[1] - b[1]) * 111195) < 32000) continue;
    n++;
    const all = weight(roads, a, b, true)!, fast = weight(roads, a, b, false)!;
    assert.ok(fast >= all - 1e-6 && fast <= all * 1.03, `${a} → ${b}: ${fast} frente a ${all}`);
  }
});

test('si por carreteras no se llega, se mira todo: la única salida puede ser una calle', () => {
  // Dos mitades con carreteras que solo se unen por una calle, en medio de la nada
  const cut = network(80, 48, (x, y, X, Y) => (x === 39 && X === 40 ? (y === 13 ? 'residential' : null) : (y === Y ? main(y) : main(x)) ? 'primary' : 'residential'));
  const a: [number, number] = [-4.98, 42.02], b: [number, number] = [-4.32, 42.28];
  assert.equal(weight(cut, a, b, false), weight(cut, a, b, true));
  const j = routeOffline(cut, { stops: [a, b], mode: 'car', avoid }) as any;
  assert.ok(j.routes[0].distance > 55000);
});

test('lo que se pide a otro hilo vuelve igual, también los errores, y si se cae se sabe', async () => {
  const pair = () => { const a: Port = { postMessage: (m) => queueMicrotask(() => b.onmessage?.({ data: structuredClone(m) })), onmessage: null }, b: Port = { postMessage: (m) => queueMicrotask(() => a.onmessage?.({ data: structuredClone(m) })), onmessage: null }; return [a, b] as const; };
  const [a, b] = pair(), here = rpc(a, { file: async (n: string) => new TextEncoder().encode(n).buffer }, [OfflineRouteError]);
  const there = rpc(b, { sum: (x: number, y: number) => x + y, fail: () => { throw new OfflineRouteError('Falta descargar León'); }, len: async (n: string) => (await there.ask<ArrayBuffer>('file', n)).byteLength, never: () => new Promise(() => {}) });
  assert.equal(await here.ask('sum', 2, 3), 5);
  assert.equal(await here.ask('len', 'calles'), 6);
  await assert.rejects(here.ask('fail'), (e: Error) => e instanceof OfflineRouteError && e.message === 'Falta descargar León');
  const w = here.ask('never'); here.close('parado');
  await assert.rejects(w, /parado/);
});
