// Qué municipio le toca a cada punto (tools/atlas/municipios.ts), con contornos inventados y los fallos que se vieron con los reales
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ashore, assigner, cityOfFamous, core, joinTwins, nameByTown, plainName, readMunis, townNear, townsOf, type Town } from '../../../tools/atlas/municipios.ts';
import type { LngLat } from '../../src/util/geo.ts';

/** Cuadrado de `km` de lado alrededor de un punto. */
const sq = ([x, y]: LngLat, km: number) => { const dy = km / 2 / 110.57, dx = dy / Math.cos((y * Math.PI) / 180); return { type: 'Polygon', coordinates: [[[x - dx, y - dy], [x + dx, y - dy], [x + dx, y + dy], [x - dx, y + dy], [x - dx, y - dy]]] }; };
let k = 0;
const row = (level: string, n: string, at: LngLat, km: number, n0 = n) => ({ cc: 'XX', k: level, id: `id${String(++k).padStart(4, '0')}`, n, n0, r: 'XX-1', g: JSON.stringify(sq(at, km)) });
const town = (label: string, at: LngLat, pop: number, links = 50, names = [label]): Town => ({ label, names: names.map(core), at, pop, links });
async function prepare(rows: object[], towns: Town[], cc = 'XX') { const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mun-')), 'm.ndjson'); fs.writeFileSync(f, rows.map((r) => JSON.stringify(r)).join('\n')); return readMunis(f, cc, towns); }

test('municipio: el contorno más pequeño, vengan los puntos en el orden que vengan', async () => {
  // Alicante salía en su comarca: tras un punto que solo estaba en ella, los siguientes se quedaban allí
  const A: LngLat = [-0.48, 38.35], B: LngLat = [-0.52, 38.4], { find } = await prepare([row('region', 'Provincia', A, 200), row('locality', "L'Alacantí", A, 60), row('locality', 'Alicante', A, 8), row('locality', 'San Vicente', B, 3), ...Array.from({ length: 40 }, (_, i) => row('locality', `Pueblo ${i}`, [-0.9 + (i % 8) * 0.12, 38.0 + Math.floor(i / 8) * 0.12], 11))], [town('Alicante', A, 337000)]);
  for (const order of [[[-0.3, 38.2], A, B, A], [A, B, A, [-0.3, 38.2]]] as LngLat[][]) assert.deepEqual(order.map((p) => find(p)?.name).filter((x) => x === 'Alicante' || x === 'San Vicente').length >= 3, true);
  assert.equal(find(A)!.name, 'Alicante'); assert.equal(find(B)!.name, 'San Vicente');
});

test('municipio: lo que cae en el agua por poco es del más cercano; lo de alta mar, de ninguno', async () => {
  const A: LngLat = [73.5, 4.17], { find } = await prepare([row('locality', 'Malé', A, 2)], []), near = ashore(find);
  assert.equal(find([73.5 + 2 / 111, 4.17]), null); assert.equal(near([73.5 + 2 / 111, 4.17])?.name, 'Malé', 'a un kilómetro de la orilla');
  assert.equal(near([73.5 + 6 / 111, 4.17]), null, 'a cinco kilómetros');
});
test('municipio: una ciudad se reconoce por su nombre aunque sea de otro nivel, y sus distritos son parte de ella', async () => {
  const C: LngLat = [13.4, 52.52], rows = [row('region', 'Berlin', C, 30), row('locality', 'Mitte', C, 6), row('locality', 'Pankow', [13.42, 52.6], 6), ...Array.from({ length: 30 }, (_, i) => row('locality', `Ort ${i}`, [14 + (i % 6) * 0.2, 52 + Math.floor(i / 6) * 0.12], 12))];
  const { find } = await prepare(rows, [town('Berlín', C, 3700000, 280, ['Berlín', 'Berlin']), town('Mitte', C, 380000, 40), town('Pankow', [13.42, 52.6], 400000, 40)]);
  assert.deepEqual([find(C)!.name, find([13.42, 52.6])!.name, find([14.01, 52.01])!.name], ['Berlín', 'Berlín', 'Ort 0']);
  assert.equal(core('Ciudad Autónoma de Buenos Aires'), 'buenos aires'); assert.equal(core('Municipio de Copenhague'), core('Copenhague')); assert.equal(core('Falu kommun'), 'falu');
});

test('municipio: una gran ciudad sin contorno junta sus municipios; una conurbación con otra ciudad más conocida dentro, no', async () => {
  const L: LngLat = [-0.12, 51.5], rows = [row('region', 'Inglaterra', L, 400), row('locality', 'City of Westminster', L, 5), row('locality', 'Camden', [-0.14, 51.55], 5), row('locality', 'Lejos', [0.9, 51.5], 5), ...Array.from({ length: 30 }, (_, i) => row('locality', `Town ${i}`, [-3 + (i % 6) * 0.2, 52.5 + Math.floor(i / 6) * 0.12], 14))];
  const a = await prepare(rows, [town('Londres', L, 8800000, 300, ['Londres', 'London']), town('Camden', [-0.14, 51.55], 200000, 40)]);
  assert.deepEqual([a.find(L)!.name, a.find([-0.14, 51.55])!.name, a.find([0.9, 51.5])!.name], ['Londres', 'Londres', 'Lejos']);
  const b = await prepare(rows, [town('Gran Conurbación', L, 8800000, 20), town('Camden', [-0.14, 51.55], 200000, 40)]);
  assert.deepEqual([b.find(L)!.name, b.find([-0.14, 51.55])!.name], ['City of Westminster', 'Camden']);
});

test('municipio: los lugares llevan el nombre bueno y la dirección que escribió alguien se respeta', async () => {
  const S: LngLat = [-8.54, 42.88], { find, counties } = await prepare([row('region', 'Galicia', S, 200), ...Array.from({ length: 16 }, (_, i) => row('county', i ? `Provincia ${i}` : 'La Coruña', i ? [-7 + (i % 4) * 0.3, 41 + Math.floor(i / 4) * 0.3] : S, i ? 20 : 90)), row('locality', 'Santiago', S, 14, 'Santiago de Compostela'), row('locality', 'Ames', [-8.7, 42.9], 9)], [town('Santiago de Compostela', S, 98000, 120)]);
  const l = [{ at: S, town: 'Santiago', src: 2 }, { at: S, town: 'Sar', src: 1 }, { at: [10, 10] as LngLat, town: 'Nada', src: 2, muni: 7 }] as { at: LngLat; town?: string; src: number; muni?: number }[];
  const m = assigner(find, counties, (p: (typeof l)[number]) => p.src === 1); m.put(l);
  const r = m.rows();
  assert.deepEqual([l[0].town, l[1].town, l[2].muni], ['Santiago de Compostela', 'Sar', undefined]);
  assert.deepEqual([r.length, r[0].name, r[0].alt, r[0].region, r[0].n], [1, 'Santiago de Compostela', 'Santiago', 'La Coruña', 2]);
});

test('provincia: la dicen los sitios del municipio, no el centro de su contorno', async () => {
  // El contorno de Almería llega a la isla de Alborán y su centro cae en el mar: se quedaba en «ES-AN», ella sola
  const P: LngLat = [-2.46, 36.84], { find, counties, regions } = await prepare([{ ...row('region', 'Andalucía', P, 200), r: 'ES-AN' }, ...Array.from({ length: 16 }, (_, i) => row('county', i ? `Provincia ${i}` : 'Almería', i ? [-7 + (i % 4) * 0.3, 41 + Math.floor(i / 4) * 0.3] : P, i ? 20 : 60)),
    { ...row('locality', 'Almería', P, 10), r: 'ES-AN', g: JSON.stringify({ type: 'MultiPolygon', coordinates: [sq([-3.03, 35.94], 1).coordinates, sq(P, 10).coordinates] }) }, { ...row('locality', 'Ceuta', [-5.32, 35.89], 5), r: 'ES-CE' }, { ...row('region', 'Ceuta', [-5.32, 35.89], 5), r: 'ES-CE' }], []);
  const m = assigner(find, counties, () => false, regions); m.put([{ at: P }, { at: [-2.45, 36.85] as LngLat }, { at: [-5.32, 35.89] as LngLat }]);
  assert.deepEqual(m.rows().map((r) => [r.name, r.region]).sort(), [['Almería', 'Almería'], ['Ceuta', 'Ceuta']]);
});

test('nomenclátor: los municipios de España están, y lo conocido del mundo sabe en qué ciudad está', () => {
  assert.ok(townsOf('ES').length > 8000);
  const famous = [{ at: [2.2945, 48.8584] as LngLat, town: 'Francia' }, { at: [139.7798, 35.5494] as LngLat, town: 'Tokyo, Japón' }, { at: [-72.545, -13.1631] as LngLat, town: 'Perú' }];
  assert.equal(cityOfFamous(famous), 1); assert.deepEqual(famous.map((p) => p.town), ['París, Francia', 'Tokyo, Japón', 'Perú']);
  const near = townNear();
  assert.deepEqual([near([2.2945, 48.8584]), near([-0.1269, 51.5194]), near([-74.0445, 40.6892]), near([-72.545, -13.1631])], ['París', 'Londres', 'Nueva York', undefined]);
});

test('municipio: se llama como lo llama la gente, no como lo registra el ayuntamiento', () => {
  assert.deepEqual(['Municipio de Sintra', 'Municipio del Funchal', 'Municipio de La Unión', 'Municipio de los Remedios', 'Municipio Kalampaka', 'Communauté rurale de Fimela', 'Municipio Metropolitano de la Ciudad de Johannesburgo'].map((x) => plainName(x)), ['Sintra', 'Funchal', 'La Unión', 'Los Remedios', 'Kalampaka', 'Fimela', 'Johannesburgo']);
  // En Venezuela se dice «el municipio Libertador»; «Town of Islip» y el pueblo de Islip son dos; «City of London» es un barrio de Londres
  assert.deepEqual([plainName('Municipio Libertador', 'VE'), plainName('Town of Islip', 'US'), plainName('City of London', 'GB'), plainName('City of Fremantle', 'AU'), plainName('Ville de Dieppe', 'CA'), plainName("Ville d'Anaunia", 'IT')], ['Municipio Libertador', 'Town of Islip', 'City of London', 'Fremantle', 'Dieppe', "Ville d'Anaunia"]);
});

test('municipio: con el nombre en otro alfabeto, se llama como su población principal; un número no es un nombre', async () => {
  const R: LngLat = [28.1, 36.2], far = (i: number): LngLat => [22 + (i % 6) * 0.3, 39 + Math.floor(i / 6) * 0.3];
  const rows = [row('region', 'Νότιο Αιγαίο', R, 300), row('county', 'Δήμος Ρόδου', R, 36), row('county', '55', [28.6, 36.2], 6), ...Array.from({ length: 30 }, (_, i) => row('county', `Dimos ${i}`, far(i), 12))];
  const { munis, find } = await prepare(rows, [], 'GR'), places = [
    { at: R, name: 'Rodas', cat: 'place:city', alt: 'Ρόδος', tags: { population: '49541' } }, { at: [28.12, 36.25] as LngLat, name: 'Lindos', cat: 'place:village' }, { at: [28.09, 36.19] as LngLat, name: 'Hotel Atlantis', cat: 'tourism:hotel' }];
  assert.equal(nameByTown(munis, places), 1); assert.deepEqual([find(R)!.name, find(R)!.alt, find([28.6, 36.2])?.name], ['Rodas', 'Δήμος Ρόδου', undefined]);
  // El que lleva su nombre antes que el más grande, y los sectores de una ciudad cuentan con ella
  const H: LngLat = [25.4, 35.3], h = await prepare([row('county', 'Δήμος Χερσονήσου', H, 20), ...Array.from({ length: 30 }, (_, i) => row('county', `Dimos ${i}`, far(i), 12))], [], 'GR');
  nameByTown(h.munis, [{ at: H, name: 'Malia', cat: 'place:town', alt: 'Μάλια' }, { at: [25.38, 35.31], name: 'Hersonissos', cat: 'place:village', alt: 'Χερσόνησος' }]);
  assert.equal(h.find(H)!.name, 'Hersonissos');
  const N: LngLat = [10.73, 36.45], n = await prepare([row('county', 'المدينة', N, 3), row('county', 'نيابوليس', [10.77, 36.45], 3), ...Array.from({ length: 30 }, (_, i) => row('county', `Dimos ${i}`, far(i), 12))], [], 'TH'), l = [{ at: N }, { at: [10.77, 36.45] as LngLat }] as { at: LngLat; muni?: number; town?: string }[];
  nameByTown(n.munis, [{ at: N, name: 'Nabeul', cat: 'place:city' }, { at: [10.771, 36.451], name: 'Nabeul', cat: 'place:village' }]);
  const m = assigner(n.find, n.counties, () => false); m.put(l);
  assert.deepEqual([l[0].town, l[1].town, l[0].muni === l[1].muni, m.rows().length], ['Nabeul', 'Nabeul', true, 1]);
});

test('municipio: la ciudad y el concejo que se llaman igual son uno; dos pueblos tocayos y lejanos, dos', async () => {
  const G: LngLat = [-7.27, 40.54], rows = [row('region', 'Distrito', G, 300), row('county', 'Municipio de Guarda', G, 30, 'Guarda'), row('locality', 'Guarda', G, 6), row('county', 'Lagoa', [-8.45, 37.13], 10), row('county', 'Lagoa', [-25.57, 37.75], 10), ...Array.from({ length: 30 }, (_, i) => row('county', `Concelho ${i}`, [-8 + (i % 6) * 0.3, 41 + Math.floor(i / 6) * 0.3], 12))];
  const { munis, find, counties } = await prepare(rows, [town('Guarda', G, 26000)], 'PT'), l = [{ at: G }, { at: [-7.15, 40.6] as LngLat }, { at: [-8.45, 37.13] as LngLat }, { at: [-25.57, 37.75] as LngLat }] as { at: LngLat; muni?: number; town?: string }[];
  assert.equal(joinTwins(munis), 1);
  const m = assigner(find, counties, () => false); m.put(l);
  assert.deepEqual([l.map((p) => p.town), l[0].muni === l[1].muni, l[2].muni === l[3].muni, m.rows().find((r) => r.name === 'Guarda')!.n], [['Guarda', 'Guarda', 'Lagoa', 'Lagoa'], true, false, 2]);
});

