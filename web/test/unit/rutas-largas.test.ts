// En un viaje largo, lejos de la salida y de la llegada solo se miran carreteras. Tiene que salir lo mismo que mirándolo todo, y si por carreteras
// no se llega, hay que mirarlo todo. La red es inventada: una cuadrícula de 60 × 36 km con carreteras cada 6 km y calles entre medias.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OfflineRouteError, routeOffline, shortest, snap } from '../../src/offline/router.ts';
import type { Graph } from '../../src/offline/graph.ts';
import { rpc, type Port } from '../../src/util/rpc.ts';
import { network } from '../data/red.ts';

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
