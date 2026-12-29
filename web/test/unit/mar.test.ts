/** Sin conexión, de una orilla a otra: dos zonas inventadas (tools/mundo/fixture_mar.py) con su línea de transbordador entera en las dos. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { beforeEach, test } from 'node:test';
import zlib from 'node:zlib';
import { encodePolyline } from '../../src/util/geo.ts';

const bin = (n: string) => zlib.gunzipSync(fs.readFileSync(new URL(`../fixtures/mar/${n}.bin.gz`, import.meta.url)));
const files: Record<string, Buffer> = { costa: bin('costa'), isla: bin('isla'), red: bin('costa'), rodeo: bin('rodeo') };
(globalThis as any).fetch = async (u: string) => { const f = files[/regiones\/([^/]+)\/routing/.exec(String(u))?.[1] ?? '']; return f ? new Response(new Uint8Array(f)) : new Response('no', { status: 404 }); };
const R = await import('../../src/offline/regions.ts');
type P = [number, number];
const ring = (w: number, s: number, e: number, n: number) => encodePolyline([[w, s], [e, s], [e, n], [w, n], [w, s]] as P[], 2);
const region = (id: string, cc: string, bbox: [number, number, number, number], outline: string[], more: object = {}): any => ({ format: 1, id, name: id, kind: 'zona', cc, version: '1', bbox, outline, modes: ['car', 'moto', 'bike', 'foot', 'truck'], counts: {}, files: { 'routing.bin.gz': { size: 1, sha256: '' } }, attribution: '', ...more });
const costa = (cc = 'ES') => region('costa', cc, [-0.09, 39.97, 0.03, 40.04], [ring(-0.09, 39.97, 0.03, 40.04)]), isla = (cc = 'MA') => region('isla', cc, [0.37, 39.77, 0.49, 39.84], [ring(0.37, 39.77, 0.49, 39.84)]);
const red = () => region('red', 'ES', [-1, 39, 1, 41], [], { kind: 'red', outline: undefined });
const avoid = { tolls: false, motorways: false, ferries: false, unpaved: false }, town: P = [-0.055, 40.0], far: P = [0.445, 39.8];
const ask = (stops: P[], more: object = {}): Promise<any> => R.offlineRoute({ stops, mode: 'car', avoid, ...more } as any);
const setUp = (l: any[]) => { R.unload(); R.setWebRegions(l); };
beforeEach(() => R.unload());

test('entre dos países que ninguna carretera une: hasta el muelle, en transbordador y hasta el destino, en una sola ruta', async () => {
  setUp([costa(), isla()]);
  const r = (await ask([town, far])).routes[0], steps = r.legs[0].steps;
  assert.equal(r.legs.length, 1); assert.deepEqual(steps.map((s: any) => s.mode === 'ferry' ? 'ferry' : s.name || s.maneuver.type), ['Calle Mayor', 'Carretera del Puerto', 'ferry', 'Carretera del Muelle', 'Carretera del Muelle'], JSON.stringify(steps.map((s: any) => [s.maneuver.type, s.name, s.mode, s.distance])));
  const ferry = steps.filter((s: any) => s.mode === 'ferry'); assert.equal(ferry.length, 1, 'el transbordador, una sola vez'); assert.ok(Math.abs(ferry[0].duration - 3600) < 60, `la hora que dura: ${ferry[0].duration}`);
  assert.ok(!steps.slice(0, -1).some((s: any) => s.distance < 1), 'ninguna etapa de cero metros'); assert.ok(r.distance > 49000 && r.distance < 51000, String(r.distance));
});

test('en el mismo país, también cuando la red de carreteras no llega a la isla', async () => {
  setUp([costa('ES'), isla('ES'), red()]);
  const r = (await ask([far, town])).routes[0]; assert.equal(r.legs[0].steps.filter((s: any) => s.mode === 'ferry').length, 1); assert.ok(r.duration > 3600);
});

test('si por tierra hay que dar un rodeo enorme y el transbordador tarda menos, en transbordador', async () => {
  const l = () => [costa(), isla(), region('rodeo', '', [-3, 39, 4, 43], [], { kind: 'red', outline: undefined, cc: undefined, ccs: ['ES', 'MA'] })];
  setUp(l()); const r = (await ask([town, far])).routes[0]; assert.ok(r.distance < 51000, `${Math.round(r.distance / 1000)} km`); assert.ok(r.legs[0].steps.some((s: any) => s.mode === 'ferry'));
  // Sin ferris, el rodeo
  setUp(l()); const t = (await ask([town, far], { avoid: { ...avoid, ferries: true } })).routes[0]; assert.ok(t.distance > 9e5, `${Math.round(t.distance / 1000)} km`); assert.ok(!t.legs[0].steps.some((s: any) => s.mode === 'ferry'));
});

test('sin ferris si se han evitado, y sin inventar: lo dice', async () => {
  setUp([costa(), isla()]);
  await assert.rejects(ask([town, far], { avoid: { ...avoid, ferries: true } }), /has pedido evitar los ferris/);
  // Con una sola orilla descargada, lo que falta
  setUp([costa()]); await assert.rejects(ask([town, far]), /falta descargar/);
});

test('un islote que el contorno a grandes rasgos no recoge está en su zona si hay una calle al lado', async () => {
  setUp([{ ...costa(), outline: [ring(-0.01, 39.99, 0.02, 40.02)] }]);
  const r = (await ask([town, [0.0005, 40.001]])).routes[0]; assert.ok(r.distance > 4000 && r.distance < 6000, String(r.distance));
  // En el mar, dentro del recuadro y sin ninguna calle: no se lo inventa
  await assert.rejects(ask([[-0.085, 39.975], [0.0005, 40.001]]), /falta descargar/);
});
