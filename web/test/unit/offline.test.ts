// Motor sin conexión sobre la red de PRUEBA de tools/regiones/fixture.py (inventada, un caso por regla)
// y, si están los datos, sobre un extracto real de OpenStreetMap (Leipzig, 689 giros prohibidos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { edgePoints, nameOf, parseGraph, type Graph } from '../../src/offline/graph.ts';
import { approach, meters, routeOffline, shortest, snap, violations, OfflineRouteError } from '../../src/offline/router.ts';
import { parseIndex, reverseOffline, searchOffline } from '../../src/offline/geocoder.ts';

const DIR = path.join(import.meta.dirname, '../fixtures/region-mini');
const gun = (f: string) => { const b = zlib.gunzipSync(fs.readFileSync(f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const g = parseGraph(gun(path.join(DIR, 'routing.bin.gz')));
const ix = parseIndex(JSON.parse(new TextDecoder().decode(gun(path.join(DIR, 'search.json.gz')))));
const avoid = { tolls: false, motorways: false, ferries: false, unpaved: true };
type P = [number, number];
const X0 = -3.7, Y0 = 40.41, D = 0.001;
const N = (r: number, c: number): P => [X0 + c * D, Y0 + r * D];
const mid = (a: P, b: P, t = 0.5): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const at = (e: number, end: 'from' | 'to') => { const pts = edgePoints(g, e); return end === 'from' ? pts[0] : pts[pts.length - 1]; };
const near = (p: P, q: P) => meters(p, q) < 3;

function path0(a: P, b: P, mode: 'car' | 'bike' | 'foot', brg?: number) {
  const A = snap(g, a, mode, 600, brg), B = snap(g, b, mode);
  const sp = brg == null ? undefined : A.map((s) => { const pts = edgePoints(g, s.e); const d = Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) * 180 / Math.PI; return Math.abs(((d - brg + 540) % 360) - 180) > 100 ? 1e4 : 0; });
  const r = shortest(g, A, B, mode, { avoid, startPenalty: sp });
  assert.ok(r, 'sin ruta');
  assert.deepEqual(violations(g, r.path, mode), []);
  return r.path;
}
/** ¿Pasa la ruta del tramo que termina en `via` viniendo de `p` al que sale hacia `q`? */
const turns = (path: number[], p: P, via: P, q: P) => path.some((e, i) => i > 0 && near(at(path[i - 1], 'from'), p) && near(at(path[i - 1], 'to'), via) && near(at(e, 'from'), via) && near(at(e, 'to'), q));
const len = (path: number[]) => path.reduce((s, e) => s + g.edgeLen[e], 0);

test('lee la región: nodos, tramos, giros prohibidos y restricción con vía intermedia', () => {
  assert.equal(g.nodes, 24);
  assert.equal(g.banFrom.length, 4);
  assert.equal(g.complex.length, 1);
  assert.equal(g.junction.size, 1);
});

test('sentido único: en coche da la vuelta; a pie va directo', () => {
  const a = mid(N(1, 2), N(1, 3)), b = mid(N(1, 0), N(1, 1));
  const car = path0(a, b, 'car'), foot = path0(a, b, 'foot');
  assert.ok(len(car) > len(foot) + 300, `coche ${len(car)} m, a pie ${len(foot)} m`);
  assert.ok(!car.some((e) => nameOf(g, e) === 'Calle Fila 1' && at(e, 'to')[0] < at(e, 'from')[0]), 'no va hacia el oeste por la calle de sentido único');
});

test('giro prohibido a la izquierda: el coche no lo hace, el peatón sí', () => {
  const a = mid(N(1, 1), N(2, 1), 0.3), b = mid(N(2, 0), N(2, 1));
  const car = path0(a, b, 'car', 0), foot = path0(a, b, 'foot');
  assert.ok(!turns(car, N(1, 1), N(2, 1), N(2, 0)), 'el coche gira a la izquierda donde está prohibido');
  assert.ok(turns(foot, N(1, 1), N(2, 1), N(2, 0)), 'a pie es el camino directo');
});

test('solo recto: en el cruce 122 no se puede girar', () => {
  const a = mid(N(2, 1), N(2, 2), 0.5), b = mid(N(1, 2), N(2, 2), 0.5);
  const car = path0(a, b, 'car', 90);
  assert.ok(!turns(car, N(2, 1), N(2, 2), N(1, 2)), 'gira a la derecha en un cruce de solo recto');
});

test('restricción con vía intermedia: no se sigue recto de 100 a 103', () => {
  const a = mid(N(0, 0), N(0, 1), 0.3), b = mid(N(0, 2), N(0, 3), 0.6);
  const car = path0(a, b, 'car', 90);
  const straight = car.some((e, i) => i > 1 && near(at(car[i - 2], 'to'), N(0, 1)) && near(at(car[i - 1], 'from'), N(0, 1)) && near(at(car[i - 1], 'to'), N(0, 2)) && near(at(e, 'to'), N(0, 3)));
  assert.ok(!straight, 'sigue recto por la vía intermedia');
});

test('calle privada y pivote: el coche no pasa; la bici sí cruza el pivote', () => {
  const car = path0(mid(N(2, 0), N(2, 1), 0.2), mid(N(3, 2), N(3, 3), 0.8), 'car');
  assert.ok(!car.some((e) => nameOf(g, e) === 'Calle Privada'));
  const a = mid(N(1, 0), N(1.5, 0)), b = mid(N(1.5, 0), N(2, 0));
  const carB = path0(a, b, 'car'), bike = path0(a, b, 'bike');
  assert.ok(!carB.some((e, i) => i > 0 && near(at(carB[i - 1], 'to'), N(1.5, 0))), 'el coche atraviesa el pivote');
  assert.ok(len(bike) < 200, `la bici da un rodeo: ${len(bike)} m`);
});

test('respuesta OSRM: salida 12 de la autovía, rotonda (segunda salida), límites y voz', () => {
  const j: any = routeOffline(g, { stops: [mid([-3.701, 40.415], [-3.699, 40.415], 0.3), mid(N(3, 2), [-3.698, 40.4137], 0.5)], mode: 'car', avoid, brg: 90 });
  const steps = j.routes[0].legs[0].steps, types = steps.map((s: any) => s.maneuver.type);
  assert.equal(types[0], 'depart');
  assert.equal(types.at(-1), 'arrive');
  const off = steps.find((s: any) => s.maneuver.type === 'off ramp');
  assert.ok(off, types.join(','));
  assert.equal(off.exits, '12');
  const rb = steps.find((s: any) => s.maneuver.type === 'roundabout');
  assert.equal(rb.maneuver.exit, 2);
  assert.equal(rb.name, 'Avenida Columna 2');
  assert.ok(j.routes[0].legs[0].annotation.maxspeed.some((m: any) => m.speed === 120), 'el límite de la autovía llega a la ruta');
  assert.ok(j.routes[0].duration > 0 && j.routes[0].distance > 300);
});

test('camión: no pasa por un gálibo menor que su altura, y se le lleva al punto apto más cercano', () => {
  // La misma red, con un paso de 3,5 m en toda la calle del destino
  const way = new Uint32Array(Math.max(...g.edgeWay) + 1), row = [...Array(g.edges).keys()].filter((e) => nameOf(g, e) === 'Calle Fila 2');
  assert.ok(row.length, 'la red de prueba tiene esa calle');
  for (const e of row) way[g.edgeWay[e]] = 1;
  const G = { ...g, truck: { way, node: new Map(), rules: [{}, { h: 3.5 }] } } as unknown as Graph;
  const truck = (height: number) => ({ t: { id: 't', name: 't', kind: 'rigido', height, width: 2.5, length: 9, weight: 12, mma: 18, axle: 11, axles: 2, trailer: false, adr: { on: false, code: '', water: false } } as never, when: new Date('2026-12-23T10:00') });
  const a = mid(N(1, 2), N(1, 3)), b = mid(N(2, 1), N(2, 2));
  assert.ok(routeOffline(G, { stops: [a, b], mode: 'truck', avoid, truck: truck(3.2) }).routes.length, 'el que cabe llega');
  assert.throws(() => routeOffline(G, { stops: [a, b], mode: 'truck', avoid, truck: truck(4) }), OfflineRouteError, 'el que no cabe no recibe una ruta');
  assert.throws(() => routeOffline(g, { stops: [a, b], mode: 'truck', avoid, truck: truck(3.2) }), /restricciones/, 'sin datos de restricciones no hay ruta de camión');
  const x = approach(G, b, { avoid, truck: truck(4) }, [a])!;
  assert.ok(x && x.d > 5 && x.d < 160, `punto apto a ${x?.d} m`);
  const r = routeOffline(G, { stops: [a, x.q], mode: 'truck', avoid, truck: truck(4) }).routes[0];
  assert.ok(!r.legs[0].steps.some((s: any) => s.name === 'Calle Fila 2'), 'no pisa la calle del gálibo');
});

test('fuera de la región o sin calles cerca: un error que se puede explicar', () => {
  assert.equal(snap(g, [-3.5, 40.5], 'car').length, 0);
  assert.throws(() => routeOffline(g, { stops: [N(0, 0), [-3.5, 40.5]], mode: 'car', avoid }), OfflineRouteError);
});

test('buscar sin conexión: portal, establecimiento, lugar y qué hay aquí', () => {
  const r = searchOffline(ix, 'calle mayor 5', null, 'mini');
  assert.equal(r[0].kind, 'Dirección');
  assert.equal(r[0].name, 'Calle Mayor, 5');
  assert.equal(searchOffline(ix, 'Gasolinera prueba', null, 'mini')[0].kind, 'Gasolinera');
  assert.equal(searchOffline(ix, 'cafe', null, 'mini')[0].name, 'Café Central');
  assert.equal(searchOffline(ix, 'c/ mayor', null, 'mini')[0].name, 'Calle Mayor');
  assert.equal(searchOffline(ix, 'pueblo de prueba', null, 'mini')[0].kind, 'Pueblo');
  assert.equal(reverseOffline(ix, g, [-3.69851, 40.41311], 'mini')?.name, 'Calle Mayor, 5');
  assert.equal(reverseOffline(ix, g, mid(N(0, 2), N(0, 3)), 'mini')?.name, 'Calle Fila 0');
});

// --- datos reales ------------------------------------------------------------------------------------
const REAL = process.env.ATAJO_REGION_TEST ?? '/home/claude/regiones/leipzig';
test('extracto real (Leipzig): 200 rutas al azar sin incumplir ningún giro prohibido', { skip: !fs.existsSync(path.join(REAL, 'routing.bin.gz')) && 'sin datos reales' }, () => {
  const G: Graph = parseGraph(gun(path.join(REAL, 'routing.bin.gz')));
  const reg = JSON.parse(fs.readFileSync(path.join(REAL, 'region.json'), 'utf8'));
  const [w, s, e, n] = reg.bbox;
  let seed = 11, ok = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pt = (): P => [w + (e - w) * (0.2 + 0.6 * rnd()), s + (n - s) * (0.2 + 0.6 * rnd())];
  for (let i = 0; i < 200; i++) {
    const mode = i % 5 === 0 ? 'bike' : 'car';
    const A = snap(G, pt(), mode), B = snap(G, pt(), mode);
    if (!A.length || !B.length) continue;
    const r = shortest(G, A, B, mode, { avoid });
    if (!r) continue;
    ok++;
    assert.deepEqual(violations(G, r.path, mode), []);
  }
  assert.ok(ok > 180, `${ok} rutas`);
});

test('ruta entre regiones: las etapas se unen en una sola, sin llegadas intermedias', async () => {
  const { joinRoutes } = await import('../../src/offline/regions.ts');
  const a = mid([-3.701, 40.415], [-3.699, 40.415], 0.3), x = N(1, 1), b = mid(N(3, 2), [-3.698, 40.4137], 0.5);
  const p1: any = routeOffline(g, { stops: [a, x], mode: 'car', avoid, brg: 90 }), p2: any = routeOffline(g, { stops: [x, b], mode: 'car', avoid });
  const j = joinRoutes([p1, p2]);
  const leg = j.routes[0].legs[0], types = leg.steps.map((s: any) => s.maneuver.type);
  assert.equal(j.routes[0].legs.length, 1);
  assert.equal(types[0], 'depart');
  assert.equal(types.at(-1), 'arrive');
  assert.equal(types.filter((t: string) => t === 'arrive').length, 1);
  assert.equal(types.filter((t: string) => t === 'depart').length, 1);
  assert.equal(j.routes[0].distance, +(p1.routes[0].distance + p2.routes[0].distance).toFixed(1));
  assert.equal(leg.annotation.distance.length, p1.routes[0].legs[0].annotation.distance.length + p2.routes[0].legs[0].annotation.distance.length);
  assert.deepEqual(j.waypoints[0], p1.waypoints[0]);
  assert.deepEqual(j.waypoints[1], p2.waypoints[1]);
});

test('calles sin conexión con letras de otros países', () => {
  const names = ['Łódź', 'ulica Łódzka', 'Αθήνα', 'Οδός Ερμού', "Carrer de l'Hospital", 'Vestergade på Ærø', 'Calle Muñoz'];
  const ix = parseIndex({ v: 1, names, places: [[0, 0, 1945500, 5177000, 680000], [2, 0, 2372700, 3797500, 650000]], streets: [[1, 1945600, 5177100, 0], [3, 2372800, 3797600, 2], [4, 216900, 4138000, 0], [5, 1040000, 5489000, 0], [6, -556000, 4260000, 0]], addresses: [], pois: [] });
  const first = (q: string) => searchOffline(ix, q, null, 'x')[0]?.name;
  assert.equal(first('Lodz'), 'Łódź'); assert.equal(first('ul Lodzka') ?? first('Lodzka'), 'ulica Łódzka'); assert.equal(first('Ερμου'), 'Οδός Ερμού'); assert.equal(first('Ermou'), 'Οδός Ερμού');
  assert.equal(first('carrer hospital'), "Carrer de l'Hospital"); assert.equal(first("l'hospital"), "Carrer de l'Hospital"); assert.equal(first('vestergade aero'), 'Vestergade på Ærø'); assert.equal(first('munoz'), 'Calle Muñoz'); assert.equal(first('Muñoz'), 'Calle Muñoz');
});
