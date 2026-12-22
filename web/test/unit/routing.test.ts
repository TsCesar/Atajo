import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoutes, splitRefs, timeAt, valhallaUrl, osrmUrl } from '../../src/api/routing.ts';
import { Line, angDiff, bearing, decodePolyline, dist, encodePolyline, offset, simplify, type LngLat } from '../../src/util/geo.ts';
import { real } from './valhalla.fixture.ts';

test('geometría: distancias, rumbos y polilíneas', () => {
  const sol: LngLat = [-3.7038, 40.4168], bcn: LngLat = [2.1734, 41.3851];
  assert.ok(Math.abs(dist(sol, bcn) - 505_000) < 2500);
  assert.equal(angDiff(350, 10), 20);
  assert.equal(angDiff(10, 350), -20);
  const p = offset(sol, 90, 1000);
  assert.ok(Math.abs(dist(sol, p) - 1000) < 2);
  assert.ok(Math.abs(bearing(sol, p) - 90) < 0.5);
  const c: LngLat[] = [[-3.7038, 40.4168], [-3.70251, 40.41733], [2.1, 41.3]];
  assert.deepEqual(decodePolyline(encodePolyline(c)), c);
  const line = new Line([sol, p, offset(p, 0, 500)]);
  const q = line.project(offset(offset(sol, 90, 400), 0, 12))!;
  assert.ok(Math.abs(q.d - 400) < 3 && Math.abs(q.off - 12) < 1);
  assert.equal(simplify([sol, offset(sol, 90, 500), p], 5).length, 2);
});

test('una ida y vuelta por la misma calle se distingue por el rumbo', () => {
  const a: LngLat = [-3.7, 40.4], b = offset(a, 90, 800);
  const line = new Line([a, b, offset(b, 0, 8), offset(offset(a, 0, 8), 90, 1)]);
  const here = offset(offset(a, 90, 300), 0, 4);
  assert.ok(line.project(here, 0, Infinity, 90)!.d < 310);
  assert.ok(line.project(here, 0, Infinity, 270)!.d > 1200);
  assert.equal(line.passes(here, 20).length, 2);
});

test('la respuesta real de Valhalla se interpreta entera', () => {
  const [r] = parseRoutes(real, 'car', 'valhalla');
  // Cada paso empieza donde acaba el anterior y los índices de Valhalla cuadran con la geometría
  assert.equal(r.line.coords.length, 223);
  assert.equal(r.limits.length, 222);
  real.routes[0].legs[0].steps.forEach((s) => {
    const x = s.intersections[0], c = r.line.coords[x.geometry_index];
    assert.ok(dist(c, x.location as LngLat) < 0.5, s.name);
  });
  assert.ok(Math.abs(r.line.length - r.distance) < 25);
  assert.ok(Math.abs(r.times[222] - real.routes[0].duration) < 1);
  assert.equal(r.limits[6], 20);
  assert.equal(r.limits[0], 0);
  assert.equal(r.limits[120], 50);
  assert.deepEqual(r.steps.map((s) => s.type), ['depart', 'turn', 'turn', 'turn', 'turn', 'turn', 'roundabout', 'exitroundabout', 'fork', 'turn', 'turn', 'arrive']);
  const rb = r.steps[6];
  assert.equal(rb.exit, 1);
  assert.equal(rb.name, 'Paseo de la Castellana');
  assert.ok(rb.angle! < -40 && rb.angle! > -60);
  assert.deepEqual(r.steps[8].lanes!.map((l) => l.ok), [false, true, true, true]);
  assert.equal(r.laneHints.length, 1);
  assert.equal(r.steps.at(-1)!.mod, 'left');
  assert.equal(r.summary, 'Plaza de la Cibeles y Paseo de la Castellana');
  assert.ok(timeAt(r, r.line.length) > timeAt(r, 1000));
});

test('peticiones: evitar peajes, rumbo al recalcular y cortes excluidos', () => {
  const avoid = { tolls: true, motorways: false, ferries: false, unpaved: true };
  const u = new URL(valhallaUrl({ stops: [[-3.7, 40.4], [-3.6, 40.5]], mode: 'car', avoid, brg: 91.4, alternatives: true, exclude: [[-3.65, 40.45]] }));
  const q = JSON.parse(u.searchParams.get('json')!);
  assert.equal(q.costing_options.auto.use_tolls, 0);
  assert.equal(q.costing_options.auto.exclude_unpaved, true);
  assert.equal(q.locations[0].heading, 91);
  assert.equal(q.locations[1].heading, undefined);
  assert.deepEqual(q.exclude_locations, [{ lat: 40.45, lon: -3.65 }]);
  assert.match(osrmUrl({ stops: [[-3.7, 40.4], [-3.6, 40.5]], mode: 'bike', avoid, brg: 10 }), /routed-bike.*bearings=10,50;$/);
});

test('referencias: la nacional va delante de la europea', () => {
  assert.deepEqual(splitRefs('E-15;A-7; AP-7'), ['A-7', 'AP-7', 'E-15']);
});

test('los errores del servidor no pasan por rutas válidas', () => {
  assert.throws(() => parseRoutes({ code: 'NoRoute', message: 'x' }, 'car', 'osrm'));
  assert.deepEqual(parseRoutes({ routes: [] }, 'car', 'osrm'), []);
});

/**
 * Respuesta REAL de Valhalla FOSSGIS (formato OSRM con los mismos parámetros que la app), capturada el
 * 22/12/2026 en Madrid (calle de la Reina → calle del Barquillo). Datos © colaboradores de
 * OpenStreetMap (ODbL). Si el servicio cambia su formato, esta prueba lo detecta.
 */
test('contrato con Valhalla real: pasos, límites desconocidos y acceso restringido', async () => {
  const fs = await import('node:fs');
  const j = JSON.parse(fs.readFileSync(new URL('./fixtures/valhalla-osrm-real.json', import.meta.url), 'utf8'));
  const [r] = parseRoutes(j, 'car', 'valhalla');
  assert.ok(Math.abs(r.distance - 682) < 15, `${r.distance} m`);
  assert.equal(Math.round(r.duration), 180);
  assert.deepEqual(r.steps.map((m) => m.type), ['depart', 'endofroad', 'turn', 'turn', 'turn', 'endofroad', 'arrive']);
  assert.equal(r.steps[1].mod, 'left');
  assert.deepEqual(r.steps.slice(2, 5).map((m) => m.mod), ['left', 'right', 'right']);
  assert.ok(r.limits.includes(50), 'límites de 50 km/h');
  assert.ok(r.limits.includes(0), 'los tramos {unknown: true} quedan como desconocidos (0), no inventados');
  assert.equal(r.restricted?.length, 1, 'la calle del Barquillo es de acceso restringido');
  const [a, b] = r.restricted![0];
  assert.ok(b - a > 120 && b - a < 200, `tramo restringido de ${Math.round(b - a)} m`);
});
