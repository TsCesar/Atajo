import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGpx, stopsFromGpx, toGpx } from '../../src/api/gpx.ts';
import { lineMeters, orderStops } from '../../src/util/order.ts';

test('GPX: exportar y volver a leer (nombres escapados, puntos y trazado)', () => {
  const x = toGpx('Casa & "trabajo" <1>', [{ name: 'Salida', at: [-3.7038, 40.4168] }, { name: 'Bar <Pepe> & Co', at: [-3.69, 40.42] }], [[-3.7038, 40.4168], [-3.7, 40.418], [-3.69, 40.42]], new Date('2026-12-22T10:00:00Z'));
  assert.match(x, /<name>Casa &amp; &quot;trabajo&quot; &lt;1&gt;<\/name>/);
  assert.match(x, /<time>2026-12-22T10:00:00.000Z<\/time>/);
  const g = parseGpx(x)!;
  assert.equal(g.name, 'Casa & "trabajo" <1>');
  assert.deepEqual(g.points.map((p) => p.name), ['Salida', 'Bar <Pepe> & Co']);
  assert.deepEqual(g.points[1].at, [-3.69, 40.42]);
  assert.equal(g.track.length, 3);
});

test('GPX: waypoints si no hay ruta, track repartido, y se rechaza lo que no cuadra', () => {
  const w = parseGpx('<gpx><wpt lat="40.1" lon="-3.1"><name><![CDATA[Fuente]]></name></wpt><wpt lat="40.2" lon="-3.2"/></gpx>')!;
  assert.deepEqual(w.points.map((p) => p.name), ['Fuente', undefined]);
  assert.deepEqual(stopsFromGpx(w).map((s) => s.name), ['Fuente', 'Final de la ruta']);
  const pts = Array.from({ length: 500 }, (_, i) => `<trkpt lat="${40 + i / 1000}" lon="${-3 - i / 1000}"/>`).join('');
  const t = parseGpx(`<gpx version="1.1"><trk><name>Vuelta</name><trkseg>${pts}</trkseg></trk></gpx>`)!;
  const s = stopsFromGpx(t);
  assert.equal(s.length, 9, 'como mucho 9 paradas');
  assert.deepEqual(s[0].at, [-3, 40]);
  assert.deepEqual(s[8].at, t.track[499]);
  assert.equal(parseGpx('<kml></kml>'), null);
  assert.equal(parseGpx('<gpx><wpt lat="95" lon="0"/><wpt lat="0" lon="0"/></gpx>'), null, 'coordenadas imposibles o 0,0');
  assert.equal(parseGpx('<gpx>' + 'x'.repeat(9 * 1024 * 1024) + '</gpx>'), null, 'demasiado grande');
  const many = parseGpx('<gpx>' + Array.from({ length: 900 }, (_, i) => `<rtept lat="40.${i}" lon="-3.5"/>`).join('') + '</gpx>')!;
  assert.equal(many.points.length, 200, 'límite de puntos');
  assert.equal(stopsFromGpx(many).length, 9);
});

test('ordenar paradas: menos recorrido, y el destino se queda al final', () => {
  const S: [number, number] = [0, 0], P = (x: number, y: number, name: string) => ({ name, at: [x / 100, y / 100] as [number, number] });
  // Ir y volver en zigzag, con el destino lejos
  const l = [P(3, 0, 'c'), P(1, 0, 'a'), P(4, 0, 'd'), P(2, 0, 'b'), P(10, 0, 'destino')];
  const o = orderStops(S, l, true);
  assert.deepEqual(o.map((x) => x.name), ['a', 'b', 'c', 'd', 'destino']);
  assert.ok(lineMeters(S, o) < lineMeters(S, l));
  assert.deepEqual(orderStops(S, [P(5, 0, 'x'), P(1, 0, 'dest')], true).map((x) => x.name), ['x', 'dest'], 'con una parada y el destino no hay nada que cambiar');
});
