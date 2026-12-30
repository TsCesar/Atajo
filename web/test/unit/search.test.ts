import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSearch, rankAll, type Env } from '../../src/search/engine.ts';
import { parseIntent } from '../../src/search/intent.ts';
import { OpenIndex } from '../../src/search/openindex.ts';
import { sitesOfKind } from '../../src/search/official.ts';
import { fromCartoCiudad, fromPhoton } from '../../src/search/parse.ts';
import { edits, fold, match, sound, tokens, typedAs, wordScore } from '../../src/search/text.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import type { Place } from '../../src/types.ts';

// Respuestas de prueba con la forma de cada servicio. El caso del karting reproduce lo que pasa de verdad:
// el sitio no está en OpenStreetMap (comprobado con Overpass el 23/12/2026: nada con «kart» a 5 km de
// Valdesogo de Arriba), así que Photon solo devuelve la ciudad. La fila del índice abierto es inventada
// para la prueba; el dato real lo genera tools/lugares a partir de Overture.
const LEON: [number, number] = [-5.5706, 42.5987];
const photonFeature = (name: string, at: [number, number], key: string, value: string, extra: Record<string, string> = {}) => ({
  type: 'Feature', geometry: { type: 'Point', coordinates: at },
  properties: { osm_type: 'N', osm_id: Math.round(Math.abs(at[0] * 1e6)), osm_key: key, osm_value: value, name, countrycode: 'ES', state: 'Castilla y León', ...extra },
});
const CELL = {
  v: 1, id: 'p0', bbox: [-6, 42, -5, 43], cats: ['go_kart_track', 'supermarket', 'restaurant'],
  p: [
    ['Karting León', -5.5101, 42.546, 0, 0.77, 'Carretera LE-5602', 'Valdesogo de Arriba', '24226', '+34 600 000 000', 'karting.example'],
    ['Mercadona', -5.5701, 42.6001, 1, 0.95, 'Avenida Ordoño II 1', 'León'],
    ['Mercadona', -5.5801, 42.6051, 1, 0.95, 'Calle Lancia 2', 'León'],
    ['Restaurante El León de Oro', -5.567, 42.599, 2, 0.6, 'Calle Ancha 3', 'León'],
  ],
};
const INDEX = { v: 1, release: 'prueba', built: '2026-12-23', cells: [['p0', -6, 42, -5, 43, 4]] };

function fakeEnv(routes: [RegExp, any][], extra: Partial<Env> = {}): Env & { calls: string[] } {
  const calls: string[] = [];
  const get = async (url: string) => {
    calls.push(url);
    const r = routes.find(([re]) => re.test(url));
    if (!r) throw Object.assign(new Error('sin respuesta'), { kind: 'http' });
    return typeof r[1] === 'function' ? r[1](url) : r[1];
  };
  return { calls, get, online: () => true, index: new OpenIndex(get, 'https://datos.test/es/'), ...extra };
}

const photonRoutes: [RegExp, any][] = [
  [/photon.*osm_tag=place/, { features: [photonFeature('León', LEON, 'place', 'city')] }],
  [/photon/, { features: [photonFeature('León', LEON, 'place', 'city'), photonFeature('Calle León', [-3.7, 40.4], 'highway', 'residential', { city: 'Madrid' })] }],
  [/datos\.test\/es\/index\.json/, INDEX],
  [/datos\.test\/es\/c\/p0\.json/, CELL],
];

test('Karting GP de León: «de León» es el sitio, y el karting sale del índice abierto', async () => {
  const env = fakeEnv(photonRoutes);
  const r = await runSearch(env, 'Karting GP de León', { near: LEON });
  assert.equal(r.place?.name, 'León');
  assert.equal(r.hits[0].name, 'Karting León');
  assert.equal(r.hits[0].quality, 'complete');
  assert.deepEqual(r.hits[0].src, ['overture']);
  assert.equal(r.hits[0].tags?.phone, '+34 600 000 000');
  // La ciudad no se presenta como si fuera el karting
  assert.ok(!r.hits.some((p) => p.name === 'León' && p.quality !== 'partial'));
});

test('Karting GP de León sin el índice abierto (como en la RC1): no se inventa nada', async () => {
  const env = fakeEnv(photonRoutes, { index: null });
  const r = await runSearch(env, 'Karting GP de León', { near: LEON, deep: true });
  assert.ok(!r.hits.some((p) => p.quality !== 'partial'));
});

test('variantes del mismo sitio: sin tildes, con erratas, sin «GP»', async () => {
  for (const q of ['Karting Leon', 'karting leom', 'KARTING LEÓN', 'Karting GP León', 'kartin leon']) {
    const r = await runSearch(fakeEnv(photonRoutes), q, { near: LEON });
    assert.equal(r.hits[0]?.name, 'Karting León', q);
  }
});

test('sucursales distintas no se juntan; el mismo sitio de dos fuentes sí', () => {
  const osm: Place = { id: 'osm:n1', name: 'Mercadona', kind: 'Supermercado', at: [-5.57012, 42.60012], src: ['osm'], tags: { opening_hours: 'Mo-Sa 09:00-21:30' } };
  const ov: Place[] = [
    { id: 'ov:1', name: 'Mercadona', kind: 'Supermercado', at: [-5.5701, 42.6001], src: ['overture'], conf: 0.95, tags: { phone: '+34 987 000 000' } },
    { id: 'ov:2', name: 'Mercadona', kind: 'Supermercado', at: [-5.5801, 42.6051], src: ['overture'], conf: 0.95 },
  ];
  const l = rankAll(tokens('mercadona'), 'mercadona', [[osm], ov], LEON);
  assert.equal(l.length, 2);
  const a = l.find((p) => p.id === 'osm:n1')!;
  assert.deepEqual(a.src, ['osm', 'overture']);
  assert.equal(a.tags?.phone, '+34 987 000 000');
  assert.equal(a.tags?.opening_hours, 'Mo-Sa 09:00-21:30');
});

test('«casa de campo»: la coletilla no se da por buena si no encaja', async () => {
  const env = fakeEnv([
    [/photon.*osm_tag=place/, { features: [photonFeature('Campo', [0.4, 42.4], 'place', 'village')] }],
    [/photon/, (u: string) => (/q=casa(&|%20de)/.test(u) && !/q=casa&/.test(u)
      ? { features: [photonFeature('Casa de Campo', [-3.75, 40.42], 'leisure', 'park', { city: 'Madrid' })] }
      : { features: [photonFeature('Casa Pepe', [0.401, 42.401], 'amenity', 'restaurant', { city: 'Campo' })] })],
  ], { index: null });
  const r = await runSearch(env, 'casa de campo', { near: [-3.7038, 40.4168] });
  assert.equal(r.hits[0].name, 'Casa de Campo');
  assert.equal(r.hits[0].quality, 'exact');
});

test('lo que encaja solo en parte va al final y marcado', () => {
  const l = rankAll(tokens('hotel conde luna'), 'hotel conde luna', [[
    { id: 'a', name: 'Hotel Conde Luna', kind: 'Hotel', at: LEON },
    { id: 'b', name: 'Hotel Luna', kind: 'Hotel', at: [-5.57, 42.6] },
    { id: 'c', name: 'Bar Pepe', kind: 'Bar', at: [-5.57, 42.6] },
  ]], LEON);
  assert.equal(l[0].id, 'a');
  assert.equal(l[0].quality, 'exact');
  assert.equal(l.find((p) => p.id === 'b')?.quality, 'partial');
  assert.ok(!l.some((p) => p.id === 'c'));
});

test('sin conexión: solo las regiones descargadas', async () => {
  const env = fakeEnv([], { online: () => false, offline: { search: async () => [{ id: 'x', name: 'Catedral de León', kind: 'Lugar de culto', at: LEON }] } });
  const r = await runSearch(env, 'catedral leon', { near: LEON });
  assert.equal(r.hits[0].name, 'Catedral de León');
  assert.equal(env.calls.length, 0);
});

test('avisa según llegan los resultados y se puede cancelar', async () => {
  const seen: number[] = [];
  const r = await runSearch(fakeEnv(photonRoutes), 'Mercadona', { near: LEON }, (p) => seen.push(p.hits.length));
  assert.ok(seen.length >= 2);
  assert.ok(r.done);
  const ctl = new AbortController();
  const p = runSearch(fakeEnv(photonRoutes), 'Mercadona', { near: LEON, signal: ctl.signal });
  ctl.abort();
  await p.catch(() => {});
});

test('texto: tildes, erratas, sonidos y siglas', () => {
  assert.equal(edits('karting', 'kartign'), 1);
  assert.equal(sound('valladolid'), sound('balladolid'));
  assert.equal(sound('hospital'), sound('ospital'));
  assert.ok(wordScore('leom', 'leon') >= 0.6);
  assert.equal(wordScore('gp', 'gran'), 0);
  const m = match(tokens('Karting GP'), 'Karting León');
  assert.ok(m.complete);
  assert.deepEqual(m.missing, ['gp'], 'se sabe que falta la sigla');
  // Cada palabra del nombre responde por una sola de las buscadas, un número es ese número y el tipo vale en otros idiomas
  assert.ok(!match(tokens('Artve Art Gallery'), 'Marlyn Gallery · Galería de Arte').complete);
  assert.equal(wordScore('1', '15'), 0);
  assert.ok(match(tokens('Pinner station'), 'Pinner', 'Estación de tren').complete);
  assert.ok(match(tokens('gare de Gullerval'), 'Gullerval', 'Estación de tren').complete);
  assert.ok(match(tokens('Vals'), 'J Luque Peluqueros Valsequillo').guess);
  assert.ok(match(tokens('avda ordoño ii 10'), 'Avenida Ordoño II, 10').complete);
});

test('intención: categorías, marcas, sitio, abierto, de camino', () => {
  assert.equal(parseIntent('Mercadona cerca de mí').kind, 'category');
  assert.deepEqual(parseIntent('Mercadona cerca de mí').where, { kind: 'me' });
  assert.equal(parseIntent('Taller BMW').brand, 'BMW');
  assert.equal(parseIntent('Restaurante italiano abierto').cuisine, 'italian');
  assert.equal(parseIntent('Restaurante italiano abierto').open, true);
  assert.deepEqual(parseIntent('Gasolinera económica de camino a Madrid').where, { kind: 'along', to: 'madrid' });
  assert.deepEqual(parseIntent('Parking cerca de la catedral').where, { kind: 'landmark', name: 'la catedral' });
  assert.equal(parseIntent('Qué visitar con niños cerca de mí').family, true);
  assert.equal(parseIntent('24001').kind, 'postcode');
  assert.equal(parseIntent('Busca Karting GP de León').text, 'Karting GP de León');
  assert.deepEqual(parseIntent('farmacias en Ponferrada').where, { kind: 'place', name: 'ponferrada' });
  assert.equal(parseIntent('Karting Leon').kind, 'name');
});

test('los tipos de sitio, con la palabra de cada país y de cada lengua de aquí', () => {
  const near = (q: string) => { const i = parseIntent(q); return i.kind === 'category' && (!i.where || i.where.kind === 'me') ? i.category : i.kind; };
  for (const [q, c] of [['Apotheke', 'pharmacy'], ['pharmacy near me', 'pharmacy'], ['Farmàcies a prop', 'pharmacy'], ['аптека', 'pharmacy'], ['薬局', 'pharmacy'], ['Tankstelle', 'fuel'], ['gas station', 'fuel'], ['station-service', 'fuel'],
    ['benzinera', 'fuel'], ['Gasolindegia', 'fuel'], ['Bahnhof', 'train'], ['gare', 'train'], ['Hôtel de ville', 'townhall'], ['Rathaus', 'townhall'], ['ajuntament', 'townhall'], ['supermarché', 'market'], ['Bäckerei', 'bakery'], ['platges', 'beach'], ['praias', 'beach'],
    ['jatetxea', 'food'], ['EV charging', 'charge'], ['Parkhaus', 'parking'], ['مستشفى', 'hospital'], ['posto de gasolina', 'fuel'], ['airport', 'airport'], ['Flughafen', 'airport']] as const) assert.equal(near(q), c, q);
  // También los que faltaban en español
  for (const [q, c] of [['aeropuerto', 'airport'], ['estación de tren', 'train'], ['estaciones de autobús', 'bus'], ['ayuntamiento', 'townhall'], ['bomberos', 'fire'], ['parque de bomberos', 'fire'], ['lavandería', 'laundry'], ['alquiler de coches', 'rental'], ['hospital', 'hospital'], ['museo', 'museum'], ['playa', 'beach']] as const) assert.equal(near(q), c, q);
  assert.deepEqual([parseIntent('Tankstelle in Köln').category, parseIntent('Tankstelle in Köln').where], ['fuel', { kind: 'place', name: 'koln' }]);
  assert.deepEqual([parseIntent('pharmacies in New York').category, parseIntent('pharmacies in New York').where], ['pharmacy', { kind: 'place', name: 'new york' }]);
  assert.deepEqual(parseIntent('boulangerie à Lyon').where, { kind: 'place', name: 'lyon' });
  // «centros de salud», «estación de tren»: su «de» no es el de un sitio
  for (const [q, c] of [['centros de salud en León', 'clinic'], ['estación de tren en León', 'train'], ['áreas de autocaravanas en León', 'motorhome'], ['hospital en León', 'hospital'], ['puntos de carga de León', 'charge']] as const) assert.deepEqual([parseIntent(q).kind, parseIntent(q).category, parseIntent(q).where], ['category', c, { kind: 'place', name: 'leon' }], q);
  assert.deepEqual(parseIntent('Estación de tren de Oviedo').tail, { name: 'oviedo', head: 'Estación de tren' });
  // Con otra palabra al lado es un nombre, y se busca como está escrito
  for (const q of ['Apotheke am Markt', 'Gare de Lyon', 'Restaurant Botín', 'Berlin Hauptbahnhof', 'Bank of America', 'Hospital de Órbigo', 'Parque Güell', 'Museo del Prado', 'Aeropuerto de León', 'Playa de las Catedrales', 'Estación de tren de Oviedo', 'Airport Hotel']) { const i = parseIntent(q); assert.deepEqual([i.kind, i.text], ['name', q]); }
});

test('banco real: Photon caído → Nominatim; un nombre exacto lejano gana a un parecido cercano', async () => {
  const MAD: [number, number] = [-3.7038, 40.4168];
  const env = fakeEnv([
    [/photon/, () => { throw Object.assign(new Error('tiempo'), { kind: 'timeout' }); }],
    [/nominatim/, [{ osm_type: 'way', osm_id: 1, lat: '37.1761', lon: '-3.5881', name: 'Alhambra', category: 'tourism', type: 'attraction', address: { city: 'Granada', province: 'Granada' } }]],
    [/cartociudad/, []],
    [/datos\.test\/es\/index\.json/, { v: 1, cells: [['m', -4, 40, -3, 41, 1]] }],
    [/datos\.test\/es\/c\/m\.json/, { v: 1, cats: ['hotel'], p: [['Hostal Alhambra Suites', -3.70, 40.41, 0, 0.9, 'Calle Espoz y Mina 8', 'Madrid']] }],
  ]);
  const r = await runSearch(env, 'Alhambra', { near: MAD });
  assert.ok(env.calls.some((u) => /nominatim/.test(u)), 'sin Photon se pregunta a Nominatim');
  assert.equal(r.hits[0].name, 'Alhambra');
});

test('banco real: «Albarracín» no es «Alba…», el portal manda en direcciones y «… Bilbao» es la ciudad', async () => {
  assert.equal(wordScore('albarracin', 'alba'), 0);
  assert.ok(wordScore('karting', 'kart') >= 0.6);
  const LE: [number, number] = [-5.5706, 42.5987];
  const l = rankAll(tokens('Calle Ancha 1, León'), 'Calle Ancha 1, León', [[
    { id: 'a', name: 'Expendeduría Número 1 de León', kind: 'Tienda', address: 'Calle Ancha, 11, León', at: [-5.5675, 42.5985], src: ['overture'], conf: 0.9 },
    { id: 'b', name: 'Calle Ancha, 1', kind: 'Dirección', address: '24003, León', at: [-5.5676, 42.5986], src: ['cartociudad'] },
  ]], LE, undefined, true);
  assert.equal(l[0].id, 'b');
  const env = fakeEnv([
    [/photon.*osm_tag=place/, (u: string) => (/q=bilbao(&|$)/i.test(u) ? { features: [photonFeature('Bilbao', [-2.934, 43.263], 'place', 'city')] } : { features: [] })],
    [/photon/, (u: string) => (/lat=43/.test(u) ? { features: [photonFeature('Museo Guggenheim', [-2.934, 43.2687], 'tourism', 'museum', { city: 'Bilbao' })] } : { features: [photonFeature('Museo Guggenheim', [-3.70, 40.42], 'shop', 'gift', { city: 'Madrid' })] })],
  ], { index: null });
  const r = await runSearch(env, 'Museo Guggenheim Bilbao', { near: [-3.7038, 40.4168] });
  assert.equal(r.place?.name, 'Bilbao');
  assert.ok(r.hits[0].at[1] > 43, `primero ${r.hits[0].name} en ${r.hits[0].at}`);
});

test('banco real (2.ª pasada): con nombres iguales gana lo conocido, no el bar de al lado', async () => {
  const MAD: [number, number] = [-3.7038, 40.4168];
  const nom = (id: number, name: string, at: [number, number], cat: string, type: string, city: string, importance: number) =>
    ({ osm_type: 'node', osm_id: id, lat: String(at[1]), lon: String(at[0]), name, category: cat, type, importance, address: { city } });
  // Lo que devolvió Nominatim con la caja de Madrid y Photon caído (orden real: el bar primero)
  const env = fakeEnv([
    [/photon/, () => { throw Object.assign(new Error('tiempo'), { kind: 'timeout' }); }],
    [/nominatim.*q=Alhambra/, [nom(1, 'Alhambra', [-3.6969, 40.4243], 'amenity', 'bar', 'Madrid', 0.00001), nom(2, 'Alhambra', [-3.0517, 38.9020], 'boundary', 'administrative', 'Alhambra', 0.33), nom(3, 'Alhambra', [-3.5881, 37.1761], 'tourism', 'attraction', 'Granada', 0.66)]],
    [/nominatim.*q=Albarrac/, [nom(4, 'Albarracín', [-3.53, 40.43], 'highway', 'bus_stop', 'San Fernando de Henares', 0.00001), nom(5, 'Albarracín', [-1.444, 40.4078], 'place', 'town', 'Albarracín', 0.45)]],
    [/nominatim.*q=mercadona/i, [nom(6, 'Mercadona', [-3.70, 40.42], 'shop', 'supermarket', 'Madrid', 0.00001), nom(7, 'Mercadona', [-3.60, 40.38], 'shop', 'supermarket', 'Madrid', 0.00001)]],
    [/cartociudad/, []],
  ], { index: null });
  const a = await runSearch(env, 'Alhambra', { near: MAD, deep: true });
  assert.equal(a.hits[0].at[1], 37.1761, `primero ${a.hits[0].name} en ${a.hits[0].at}`);
  const b = await runSearch(env, 'Albarracín', { near: MAD, deep: true });
  assert.equal(b.hits[0].at[0], -1.444, `primero ${b.hits[0].name} en ${b.hits[0].at}`);
  // Sin datos de lo conocido (cadenas), sigue mandando la cercanía
  const c = await runSearch(env, 'Mercadona', { near: MAD, deep: true });
  assert.equal(c.hits[0].at[0], -3.70);
});

test('banco real (2.ª pasada): «Mezquita de Córdoba» es la Mezquita-Catedral, no un local que se llama igual', () => {
  const CO: [number, number] = [-4.7794, 37.8789];
  const l = rankAll(tokens('Mezquita de Córdoba'), 'Mezquita de Córdoba', [
    [{ id: 'ov', name: 'La Mezquita, Cordoba', kind: 'Restaurante', address: 'Paseo de la Rivera, Córdoba', at: [-4.7781, 37.8771], src: ['overture'], conf: 0.73 }],
    [{ id: 'osm', name: 'Mezquita-Catedral de Córdoba', kind: 'Monumento', address: 'Calle del Cardenal Herrero, 1, Córdoba', at: CO, src: ['osm'], imp: 0.62 }],
  ], [-3.7038, 40.4168], { name: 'Córdoba', at: [-4.7794, 37.8847], town: true });
  assert.equal(l[0].id, 'osm');
});

test('banco real (3.ª pasada): un nombre suelto también se busca en toda España por importancia', async () => {
  const MAD: [number, number] = [-3.7038, 40.4168];
  const nom = (id: number, name: string, at: [number, number], cat: string, type: string, city: string, importance: number) =>
    ({ osm_type: 'node', osm_id: id, lat: String(at[1]), lon: String(at[0]), name, category: cat, type, importance, address: { city } });
  // Con la caja de Madrid solo salen cosas de Madrid; sin caja, lo más conocido
  const env = fakeEnv([
    [/photon/, () => { throw Object.assign(new Error('tiempo'), { kind: 'timeout' }); }],
    [/nominatim.*q=Alhambra.*viewbox/, [nom(1, 'Alhambra', [-3.6969, 40.4243], 'amenity', 'bar', 'Madrid', 0.00001), nom(8, 'Alhambra', [-3.70, 40.41], 'highway', 'bus_stop', 'Madrid', 0.00001)]],
    [/nominatim.*q=Alhambra/, [nom(3, 'Alhambra', [-3.5881, 37.1761], 'tourism', 'attraction', 'Granada', 0.66), nom(2, 'Alhambra', [-3.0517, 38.9020], 'boundary', 'administrative', 'Alhambra', 0.33)]],
    [/cartociudad/, []],
  ], { index: null });
  const a = await runSearch(env, 'Alhambra', { near: MAD, deep: true });
  assert.ok(env.calls.some((u) => /nominatim/.test(u) && !/viewbox/.test(u) && /limit=5/.test(u)), 'sin la búsqueda en toda España');
  assert.equal(a.hits[0].at[1], 37.1761, `primero ${a.hits[0].name} en ${a.hits[0].at}`);
  // Con coletilla o dirección no se hace
  env.calls.length = 0;
  await runSearch(env, 'Calle Alhambra 3', { near: MAD, deep: true });
  assert.ok(!env.calls.some((u) => /nominatim/.test(u) && !/viewbox/.test(u)), 'una dirección no se busca en toda España');
});

test('palabras que son nombres de propiedades de JavaScript no rompen nada («constructor», «toString»)', () => {
  // Una celda real del índice abierto (Barcelona) fallaba entera con «x.split is not a function»
  for (const w of ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty']) {
    const t = tokens(`Reformas El ${w} Barcelona`);
    assert.ok(t.all.every((x) => typeof x === 'string'), w);
    assert.ok(match(tokens('el constructor'), `Bar El ${w}`).score >= 0);
  }
});

test('banco real (5.ª pasada): «Karting GP de León» también en CartoCiudad (IGN), junto a Valdesogo de Arriba', async () => {
  const VALDESOGO: [number, number] = [-5.5133, 42.5473];
  // Tal como contesta (30/12/2026): el municipio va entre paréntesis y no es parte del nombre
  const cc = [{ id: 'BTN_4742624', type: 'toponimo', address: 'Karting GP León (Villaturiel)', tip_via: 'Circuito', lat: 42.55101210192527, lng: -5.515782177253387, province: 'León', muni: 'Villaturiel', poblacion: null, postalCode: '24226' }];
  const env = fakeEnv([
    [/photon.*osm_tag=place/, { features: [photonFeature('León', LEON, 'place', 'city')] }],
    [/photon/, { features: [] }],
    [/cartociudad.*q=Karting%20GP%20Le%C3%B3n/i, cc],
    [/cartociudad/, []],
    [/datos\.test\/es\/index\.json/, INDEX],
    [/datos\.test\/es\/c\/p0\.json/, CELL],
  ]);
  const r = await runSearch(env, 'Karting GP de León', { near: LEON });
  assert.ok(env.calls.some((u) => /cartociudad.*q=Karting%20GP%20Le%C3%B3n/i.test(u)), 'no pregunta a CartoCiudad con el nombre completo');
  const d = (a: [number, number], b: [number, number]) => Math.hypot((a[0] - b[0]) * 82, (a[1] - b[1]) * 111);
  assert.ok(d(r.hits[0].at, VALDESOGO) < 1, `primero ${r.hits[0].name} en ${r.hits[0].at}`);
  assert.equal(r.hits[0].src?.[0], 'cartociudad');
  assert.deepEqual([r.hits[0].name, r.hits[0].kind, r.hits[0].icon, r.hits[0].address], ['Karting GP León', 'Karting', 'flag-checkered', '24226, Villaturiel, León']);
  assert.deepEqual([r.hits[0].quality, r.sure], ['exact', true], 'se llama justo así: no hay duda');
  // Lo que no es el municipio se queda, y las calles y los registros siguen sin gritar
  const n = (address: string, o: object = {}) => fromCartoCiudad([{ id: 'x', type: 'toponimo', address, lat: 1, lng: 1, muni: 'Ocaña', ...o }])[0].name;
  assert.deepEqual([n('Circuito Karting Ocaña (Ocaña)'), n('Karting (Pista Vieja) (Ocaña)'), n('Piscina de La Placa, La Placa (Ponferrada)'), n('CONSULTORIO DE BARJAS (Barjas)', { muni: 'Barjas' }), n('CALLE BOLERA (LA), Ocaña', { type: 'callejero' })],
    ['Circuito Karting Ocaña', 'Karting (Pista Vieja)', 'Piscina de La Placa', 'Consultorio de Barjas', 'Calle Bolera (La)']);
});

test('«karting de Valdesogo»: el callejero oficial, preguntado por el tipo, el municipio y la provincia, tiene el circuito que no está en ningún paquete', async () => {
  // Respuestas de verdad (30/12/2026). Da cuatro lugares como mucho cada vez, y por eso con «karting» en la provincia no sale
  const t = (id: string, address: string, muni: string, at: [number, number], tip_via = 'Circuito') => ({ id, type: 'toponimo', address, muni, province: 'León', postalCode: '24000', poblacion: null, tip_via, lng: at[0], lat: at[1] });
  const GP = t('BTN_4742624', 'Karting GP León (Villaturiel)', 'Villaturiel', [-5.51578, 42.55101]), CAB = t('BTN_511432', 'Karting Cabañas, Cabañas Raras', 'Cabañas Raras', [-6.60325, 42.62427]), BEN = t('BTN_511554', 'Circuito Benamariel Karting, Benamariel (Villamañán)', 'Villamañán', [-5.57053, 42.36237]);
  const asked: string[] = [], get = async (u: string) => {
    const q = new URL(u).searchParams; asked.push([...q].map(([k, v]) => `${k}=${v}`).join('&'));
    if (q.get('municipio_filter')) return [GP, { ...t('ngbe_1', 'El Karting (Paraje) (Villaturiel)', 'Villaturiel', [-5.51, 42.55]), type: 'ngbe', tip_via: null }, t('BTN_9', 'Ayuntamiento de Villaturiel', 'Villaturiel', [-5.45, 42.53], 'Ayuntamiento')];
    return q.get('q') === 'karting' ? [CAB, { ...CAB, id: 'X', type: 'callejero', address: 'CALLE KARTING', lat: 0, lng: 0 }] : [BEN, CAB, GP];
  };
  const K = { id: 'karting', icon: 'flag-checkered' }, l = await sitesOfKind(get, K, 'Villaturiel', 'León');
  assert.deepEqual(asked, ['q=karting&municipio_filter=Villaturiel&limit=15', 'q=karting&provincia_filter=León&limit=15', 'q=kart&provincia_filter=León&limit=15']);
  assert.deepEqual(l.map((p) => [p.name, p.kind, p.town, p.src?.[0]]), [['Karting GP León', 'Karting', 'Villaturiel', 'cartociudad'], ['Karting Cabañas', 'Karting', 'Cabañas Raras', 'cartociudad'], ['Circuito Benamariel Karting', 'Karting', 'Villamañán', 'cartociudad']]);
  // Lo que ese mapa no tiene (un bar) no se le pregunta, y que falle una petición no se lleva por delante a las demás
  assert.deepEqual([await sitesOfKind(get, { id: 'bar', icon: 'bar' }, 'Villaturiel', 'León'), asked.length], [[], 3]);
  assert.equal((await sitesOfKind(async (u) => { if (/provincia/.test(u)) throw new Error('caído'); return get(u); }, K, 'Villaturiel', 'León'))[0].name, 'Karting GP León');
  await assert.rejects(sitesOfKind(async () => { throw new Error('caído'); }, K, 'Villaturiel', 'León'), /caído/, 'que no conteste nadie no es que no haya ninguno');
  // Vale lo que es y no solo lo que dice el nombre: una casa que se llama como la cueva no es una cueva
  const cuevas = [t('BTN_1', 'Cueva de Aguar (Sena de Luna)', 'Sena de Luna', [-5.9, 42.9], 'Cueva natural'), t('BTN_2', 'Cortijo de la Cueva (Martos)', 'Martos', [-4, 37.7], 'Edificio'), t('BTN_3', 'Camping Las Cuevas (Valdepiélago)', 'Valdepiélago', [-5.4, 42.9], 'Camping')];
  assert.deepEqual((await sitesOfKind(async () => cuevas, { id: 'cave', icon: 'mountain' }, 'Martos', null)).map((p) => [p.name, p.kind, p.icon]), [['Cueva de Aguar', 'Cueva', 'mountain']]);
});

test('banco de 500 (2.ª pasada): el nombre repetido en la dirección y la forma jurídica no impiden que sea exacto', () => {
  // «Alhama de Murcia, Murcia»: el municipio y su provincia. «Deutsche Bank, S.A»: así la llama el registro
  assert.equal(match(tokens('Alhama de Murcia, Murcia'), 'Alhama de Murcia').exact, true);
  assert.equal(match(tokens('Deutsche Bank, S.A'), 'Deutsche Bank').exact, true);
  assert.equal(match(tokens('Deutsche Bank, S.A'), 'Deutsche Bank Park').exact, false);
});

test('banco de 500 (2.ª pasada): «Edgware station» es la estación que se llama Edgware, no «Edgware Road»', () => {
  const q = tokens('Edgware station');
  assert.equal(typedAs(q, 'Edgware', 'Estación de tren'), true);
  assert.equal(typedAs(q, 'Edgware', 'Municipio'), false, 'un pueblo no es una estación');
  assert.equal(typedAs(q, 'Edgware Road', 'Estación de tren'), false);
  assert.equal(typedAs(tokens('Edgware'), 'Edgware', 'Estación de tren'), false, 'sin decir el tipo, no aplica');
  const l = rankAll(tokens('Edgware station London'), 'Edgware station London', [[
    { id: 'a', name: 'Edgware Road Station (Bakerloo)', kind: 'Edificio', icon: 'building', address: 'Edgware Road, Londres', at: [-0.1701, 51.5203], src: ['atlas'], imp: 0.67, conf: 0.85 },
    { id: 'b', name: 'Edgware', kind: 'Estación de tren', icon: 'rail', address: 'Londres', at: [-0.2750, 51.6137], src: ['atlas'], imp: 0.64, conf: 0.85 },
  ]], [-0.1276, 51.5072], { name: 'Londres', at: [-0.1276, 51.5072], town: true, strong: true, r: 27000, said: ['london'] });
  assert.equal(l[0].id, 'b');
});

test('lo que solo encaja por otro de sus nombres lo dice y va detrás de lo que se llama así', () => {
  const l = rankAll(tokens('Mezquita de Córdoba'), 'Mezquita de Córdoba', [[
    { id: 'alias', name: 'Sabor a España', kind: 'Tienda', address: 'Calle Deanes, 2, Córdoba', at: [-4.7805, 37.8797], src: ['atlas'], conf: 0.84, tags: { alt_name: 'Mezquita-Córdoba' } },
    { id: 'm', name: 'Mezquita-Catedral de Córdoba', kind: 'Atracción', address: 'Calle del Cardenal Herrero, 1, Córdoba', at: [-4.7796, 37.8790], src: ['atlas'], imp: 0.86, conf: 0.98 },
  ]], [-3.7038, 40.4168], { name: 'Córdoba', at: [-4.7794, 37.8847], town: true, strong: true });
  assert.equal(l[0].id, 'm');
  assert.equal(l[0].as, undefined);
  assert.equal(l.find((p) => p.id === 'alias')?.as, 'Mezquita-Córdoba');
});

test('Photon colgado: no se le espera más de lo normal, y lo que trae tarde se añade', async () => {
  const waiting: ((v: unknown) => void)[] = [];
  const place = { id: 'lp:ES:0:1:1', name: 'Casa Botines', kind: 'Museo', at: [-5.5703, 42.5985], address: 'Plaza de San Marcelo, 5, León', src: ['atlas'], conf: 0.95 } as Place;
  const env = fakeEnv([[/photon/, () => new Promise((ok) => { waiting.push(ok); })]], {
    index: null, atlas: { byName: async (_q: unknown, o: { ccs: string[] }) => ({ places: o.ccs.includes('ES') ? [place] : [], missing: [] }), full: async () => null } as unknown as Env['atlas'],
  });
  const seen: { n: number; done: boolean }[] = [], t0 = Date.now();
  const r = await runSearch(env, 'Casa Botines', { near: LEON, deep: true }, (p) => seen.push({ n: p.hits.length, done: p.done }));
  const ms = Date.now() - t0;
  assert.ok(ms > 2000 && ms < 4000, `ha tardado ${ms} ms`);
  assert.equal(r.done, true);
  assert.equal(r.hits[0].name, 'Casa Botines');
  assert.deepEqual(r.pending, [], 'nada queda dando vueltas en la pantalla');
  assert.ok(r.failed.includes('osm'), 'se sabe que ha faltado uno');
  assert.ok(!env.calls.some((u) => /nominatim/.test(u)), 'con algo que encaja no se molesta a Nominatim');
  for (const answer of waiting) answer({ features: [photonFeature('Parada Casa Botines', [-5.5711, 42.5990], 'highway', 'bus_stop', { city: 'León' })] });
  await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(seen.at(-1), { n: 2, done: true }, 'lo que llega tarde se añade y la búsqueda sigue terminada');
  assert.equal(fromPhoton({ features: [photonFeature('Parada Casa Botines', [-5.5711, 42.5990], 'highway', 'bus_stop')] })[0].kind, 'Parada de autobús', 'una parada no es una calle');
});

test('Photon colgado y nada que encaje: se tira de Nominatim sin esperar a que se rinda', async () => {
  const env = fakeEnv([
    [/photon/, () => new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('tiempo'), { kind: 'timeout' })), 4000))],
    [/nominatim/, [{ osm_type: 'node', osm_id: 5, lat: '42.6', lon: '-5.57', name: 'Taller Zurbano', category: 'shop', type: 'car_repair', importance: 0.0001, address: { city: 'León' } }]],
    [/cartociudad/, []],
  ], { index: null, atlas: { byName: async () => ({ places: [], missing: [] }), full: async () => null } as unknown as Env['atlas'] });
  let first = 0;
  const t0 = Date.now(), r = await runSearch(env, 'Taller Zurbano', { near: LEON, deep: true }, (p) => { if (!first && p.hits.length) first = Date.now() - t0; });
  assert.equal(r.hits[0].name, 'Taller Zurbano');
  assert.ok(first > 0 && first < 3500, `primer resultado a los ${first} ms`);
});

test('un servidor que descansa no se pregunta ni se espera', async () => {
  const env = fakeEnv([[/photon/, () => { throw new Error('no debería preguntarse'); }], [/nominatim/, []], [/cartociudad/, []]], { index: null, resting: (h) => h === 'photon.komoot.io' });
  const t0 = Date.now(), r = await runSearch(env, 'Casa Botines', { near: LEON, deep: true });
  assert.ok(Date.now() - t0 < 1000);
  assert.ok(!env.calls.some((u) => /photon/.test(u)));
  assert.ok(r.failed.includes('osm'));
});

test('letras latinas que no están en nuestro teclado: «Lodz», «Tromso», «Da Nang», «Sacre Coeur»', () => {
  for (const [a, b] of [['Łódź', 'lodz'], ['Tromsø', 'tromso'], ['København', 'kobenhavn'], ['Đà Nẵng', 'da nang'], ['Kadıköy', 'kadikoy'], ['İstanbul', 'istanbul'], ['Sacré-Cœur', 'sacre coeur'], ['Straße', 'strasse'], ['Þingvellir', 'thingvellir'], ['Ærø', 'aero'], ['Đakovo', 'dakovo'], ['Birżebbuġa', 'birzebbuga']]) assert.equal(fold(a), b);
  assert.equal(match(tokens('Lodz'), 'Łódź').exact, true);
  // Lo de siempre no cambia
  for (const [a, b] of [['Peñíscola', 'peñiscola'], ['L’Hospitalet', 'lhospitalet'], ['C/ Gran Vía, 40, 6º1', 'c gran via 40 6 1'], ['Café ☕️ 100%', 'cafe 100'], ['A·B–C', 'a b c'], ['2ª planta', '2 planta']]) assert.equal(fold(a), b);
});

test('nombres en otros alfabetos: griego y cirílico pasan al nuestro; los demás se comparan tal cual', () => {
  for (const [a, b] of [['Μυκήνες', 'mykines'], ['Θεσσαλονίκη', 'thessaloniki'], ['Ντίνος', 'dinos'], ['Αύγουστος', 'avgoustos'], ['Београд', 'beograd'], ['Київ', 'kiiv'], ['ХОТЕЛ България', 'hotel balgariya'], ['東京 ２丁目', '東京 2丁目'.replace('2丁目', '2 丁目')], ['JR京都駅', 'jr 京都駅'], ['スターバックス コーヒー', 'スターバックス コーヒー'], ['京都タワー', '京都 タワー'], ['関ヶ原', '関ヶ原'], ['お好み焼き', 'お好み焼き'], ['جامعة القرويين', 'جامعه القرويين'], ['مَسْجِد ٣', 'مسجد 3'], ['บ้านไทย', 'บ้านไทย']]) assert.equal(fold(a), b, a);
  assert.equal(match(tokens('東大寺'), '東大寺').exact, true);
  assert.equal(match(tokens('Μυκηνες'), 'Μυκήνες').exact, true, 'sin tildes griegas');
  assert.ok(match(tokens('東大寺'), '東大寺大仏殿').complete, 'el principio de un nombre sin espacios');
  assert.equal(match(tokens('東大寺'), '西大寺').complete, false, 'una letra distinta es otro templo');
  assert.equal(match(tokens('京都'), '大阪').score, 0);
  assert.equal(match(tokens(''), '東大寺').score, 0);
});

test('un nombre en griego o en japonés no se tira si lo encuentra el buscador público, ni se junta con el de al lado', async () => {
  const NARA: [number, number] = [135.83, 34.685], a = photonFeature('東大寺', [135.8398, 34.6890], 'tourism', 'attraction', { countrycode: 'JP' }), b = photonFeature('東大寺ミュージアム', [135.8395, 34.6858], 'tourism', 'museum', { countrycode: 'JP' });
  const env = fakeEnv([[/photon/, { features: [a, b] }], [/nominatim/, []]], { index: null });
  const r = await runSearch(env, '東大寺', { near: NARA, deep: true });
  assert.equal(r.hits[0].name, '東大寺'); assert.equal(r.hits[0].quality, 'exact');
  assert.equal(r.hits.length, 2);
  const l = rankAll(tokens('καφέ'), 'καφέ', [[{ id: '1', name: 'Καφέ Αθηνά', kind: 'Cafetería', at: [23.7, 37.97], src: ['osm'] }, { id: '2', name: 'Καφέ Δελφοί', kind: 'Cafetería', at: [23.7002, 37.9701], src: ['osm'] }]], [23.7, 37.97]);
  assert.equal(l.length, 2, 'dos cafés pegados con nombres distintos son dos');
});

test('«H&M» y «C&A»: una letra, «&» y otra letra son un nombre', () => {
  for (const n of ['H&M', 'H & M', 'h&m', 'H y M']) assert.equal(match(tokens('H&M'), n).exact, true, n);
  assert.equal(match(tokens('C&A'), 'C&A').exact, true); assert.ok(match(tokens('hm'), 'H&M').complete, 'sin el «&»');
  assert.equal(match(tokens('H&M'), 'H&N').complete, false); assert.equal(match(tokens('Calle'), 'C&A').complete, false, 'C&A no es una calle'); assert.equal(match(tokens('C&A'), 'Calle de Alcalá').complete, false);
  assert.ok(match(tokens('B&B Hotel'), 'B&B HOTEL Madrid Centro').complete); assert.equal(match(tokens('Marks & Spencer'), 'Marks & Spencer').exact, true); assert.equal(match(tokens('Bar Pepe y Ana'), 'Bar Pepe & Ana').exact, true);
  // «C/ Mayor» sigue siendo la calle Mayor
  for (const a of ['C/ Mayor', 'C. Mayor', 'c mayor', 'Hotel C/ Mayor']) assert.ok(tokens(a).key.includes('calle'), a);
  for (const a of ['A.C. Vecchietti', 'C. C. Forum', 'Govoni G&C']) assert.ok(!tokens(a).key.includes('calle'), a);
});

test('una calle con nombre de ciudad es la calle, y una playa de aquí no es de una ciudad de fuera', async () => {
  const T = { n: ['Toledo', 'Bolonia|Bologna', 'Madrid', 'Salamanca'], x: [-4024, 11343, -3703, -5664], y: [39858, 44494, 40417, 40965], c: 'ES IT ES ES', p: [85, 387, 3300, 144], l: [160, 161, 307, 130] };
  const towns = async () => new Gazetteer(T), at = (lon: number, lat: number): [number, number] => [lon, lat];
  const env = (features: unknown[]) => fakeEnv([[/photon/, { features }], [/nominatim/, []]], { index: null, towns } as never);
  const street = photonFeature('Calle de Toledo', at(-3.7087, 40.4118), 'highway', 'residential', { countrycode: 'ES', city: 'Madrid' });
  const a = await runSearch(env([street]), 'Calle Toledo', { near: at(-3.7038, 40.4168), deep: true });
  assert.equal(a.place, undefined); assert.equal(a.hits[0]?.away, undefined); assert.match(a.hits[0]?.name ?? '', /Toledo/);
  assert.equal((await runSearch(env([]), 'Plaza Mayor Salamanca', { near: at(-3.7038, 40.4168), deep: true })).place?.name, 'Salamanca', 'aquí sí es la ciudad');
  const beach = photonFeature('Playa de Bolonia', at(-5.7738, 36.0854), 'natural', 'beach', { countrycode: 'ES' }), shop = photonFeature('Playarent', at(11.2726, 44.5294), 'shop', 'rental', { countrycode: 'IT' });
  const b = await runSearch(env([shop, beach]), 'Playa de Bolonia', { near: at(-5.5671, 42.5987), deep: true });
  assert.deepEqual([b.hits[0]?.name, b.hits[0]?.quality, b.hits[0]?.away], ['Playa de Bolonia', 'exact', undefined]);
  // La de Pontevedra también se llama así y está más cerca, pero hay una que conoce todo el mundo
  const lady = (id: string, p: [number, number], imp: number, address: string) => ({ id, name: 'Estatua de la Libertad', kind: 'Monumento', at: p, imp, address }) as Place;
  const l = rankAll(tokens('Estatua de la Libertad'), 'Estatua de la Libertad', [[lady('po', at(-8.6463, 42.4285), 0.14, 'Pontevedra'), lady('ny', at(-74.0444, 40.6892), 1, 'Nueva York')]], at(-5.5671, 42.5987), { name: 'La Libertad', at: at(-80.9, -2.23), cc: 'EC', town: true, strong: true });
  assert.equal(l[0].id, 'ny');
});

