import test from 'node:test';
import assert from 'node:assert/strict';
import { legOf } from '../../src/nav/leg.ts';
import { parseRoutes } from '../../src/api/routing.ts';
import { NavEngine } from '../../src/nav/engine.ts';
import { routeOffline } from '../../src/offline/router.ts';
import { network } from '../data/red.ts';

const g = network(20, 20, () => 'residential'), P: [number, number][] = [[-4.99, 42.005], [-4.965, 42.02], [-4.93, 42.012]];
const r = parseRoutes(routeOffline(g, { stops: P, mode: 'foot', avoid: { tolls: false, motorways: false, ferries: false, unpaved: false } as never }), 'foot', 'offline')[0];

test('un tramo de una ruta con paradas es una ruta entera: sus maniobras, sus tiempos y su llegada', () => {
  assert.equal(r.stops.length, 2);
  const a = legOf(r, 0)!, b = legOf(r, 1)!;
  assert.ok(Math.abs(a.distance + b.distance - r.distance) < 2, `${a.distance} + ${b.distance} frente a ${r.distance}`); assert.ok(Math.abs(a.duration + b.duration - r.times[r.times.length - 1]) < 2);
  for (const x of [a, b]) {
    assert.equal(x.steps[0].type, 'depart'); assert.equal(x.steps[0].d, 0); assert.equal(x.steps.at(-1)!.type, 'arrive'); assert.ok(Math.abs(x.steps.at(-1)!.d - x.line.length) < 1); assert.deepEqual(x.stops.map(Math.round), [Math.round(x.distance)]);
    assert.ok(!x.steps.some((m) => m.type === 'waypoint'), 'queda una parada de en medio'); assert.ok(x.steps.every((m, i) => !i || m.d >= x.steps[i - 1].d)); assert.equal(x.times.length, x.line.coords.length); assert.equal(x.times[0], 0); assert.equal(x.limits.length, x.line.coords.length - 1); assert.ok([...x.times].every((t, i) => !i || t >= x.times[i - 1]));
  }
  // El segundo empieza donde acaba el primero
  const e = a.line.coords.at(-1)!, s = b.line.coords[0]; assert.ok(Math.hypot(e[0] - s[0], e[1] - s[1]) < 1e-6); assert.equal(legOf(r, 2), null);
});

test('por un tramo suelto se guía hasta el final y se avisa al llegar', () => {
  const b = legOf(r, 1)!; let ok = 0; const said: string[] = [], n = new NavEngine(b, { say: (u: { text: string }) => said.push(u.text), onArrive: () => ok++ } as never);
  let t = 1e12; for (let d = 0; d <= b.distance; d += 1.4) { const q = b.line.at(d); n.update({ lng: q.p[0], lat: q.p[1], acc: 5, speed: 1.4, brg: q.brg, t: (t += 1000) }); }
  for (let i = 0; i < 4; i++) { const q = b.line.coords.at(-1)!; n.update({ lng: q[0], lat: q[1], acc: 5, speed: 0, brg: null, t: (t += 1000) }); }
  assert.equal(ok, 1); assert.match(said.join(' / '), /Has llegado/);
});
