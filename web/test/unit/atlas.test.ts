import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { writePack } from '../../../tools/atlas/paquete.ts';
import { addWikidata, confirmOfficial, fuse, placeLoose, villages, score, type Loose, type Work } from '../../../tools/atlas/fusion.ts';
import { diff, type Row } from '../../../tools/atlas/estado.ts';
import { SRC, type AtlasPlace } from '../../src/atlas/format.ts';
import { categoryTest, compileFilter } from '../../src/atlas/kinds.ts';
import { AtlasFile, fromBuffer, merge } from '../../src/atlas/reader.ts';
import { AtlasSet, toPlace } from '../../src/atlas/set.ts';
import { CATEGORIES } from '../../src/api/overpass.ts';
import { countriesAround, countriesNear, countryAt, countryBox, countryName, countryNamed, whereOf } from '../../src/api/world.ts';
import { isProvince, regionName } from '../../src/atlas/names.ts';
import { readSchema, schemaHours, compare } from '../../src/atlas/verify.ts';
import { appCategoryOfPlace, iconForOverture, kindForPlace } from '../../src/search/categories.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import { betterAddress, rankAll, runSearch, type Env } from '../../src/search/engine.ts';
import { tokens } from '../../src/search/text.ts';
import { dist, Line, type LngLat } from '../../src/util/geo.ts';
import { isWeak, split, stateOf } from '../../src/util/live.ts';

const LEON: LngLat = [-5.5667, 42.5994], CORDOBA: LngLat = [-4.7794, 37.8789], MADRID: LngLat = [-3.7038, 40.4168];
const place = (id: string, name: string, at: LngLat, cat: string, o: Partial<AtlasPlace> = {}): AtlasPlace => ({ id, name, at, cat, q: 80, state: 'confirmado', date: 202611, src: 1, ...o });
const munis = [
  { id: 1, name: 'León', region: 'León', box: [-5.7, 42.55, -5.5, 42.65] as [number, number, number, number], n: 0 },
  { id: 2, name: 'Villaturiel', alt: 'Villaturiel de Arriba|Vila Turiel/Vilaturiel', region: 'León', box: [-5.55, 42.45, -5.4, 42.56] as [number, number, number, number], n: 0 },
  { id: 3, name: 'Córdoba', region: 'Córdoba', box: [-4.95, 37.8, -4.6, 38] as [number, number, number, number], n: 0 },
];
const PLACES: AtlasPlace[] = [
  place('n1', 'Farmacia Ordoño', [-5.571, 42.599], 'amenity:pharmacy', { muni: 1, town: 'León', hours: 'Mo-Fr 09:30-14:00', phone: '+34987000001' }),
  place('n2', 'Farmacia Villaturiel', [-5.45, 42.52], 'amenity:pharmacy', { muni: 2, town: 'Villaturiel' }),
  place('n3', 'Farmacia cerrada', [-5.572, 42.598], 'amenity:pharmacy', { muni: 1, town: 'León', state: 'cerrado' }),
  place('gAAA', 'Karting GP León', [-5.5133, 42.5473], 'go_kart_club', { muni: 2, town: 'Villaturiel', src: SRC.meta }),
  place('w9', 'Mezquita-Catedral de Córdoba', CORDOBA, 'building:mosque', { muni: 3, town: 'Córdoba', imp: 0.9, wd: 'Q188697', alt: 'Mezquita de Córdoba|Mosque-Cathedral of Córdoba', tags: { heritage: 'unesco' } }),
  place('gBBB', 'La Mezquita de Córdoba', [-3.6457, 40.3957], 'restaurant', { town: 'Madrid', src: SRC.meta, q: 45, state: 'unico' }),
  place('n5', 'Área de servicio Onzonilla', [-5.58, 42.52], 'highway:services', { town: 'Onzonilla' }),
  ...Array.from({ length: 1800 }, (_, i) => place(`n${100 + i}`, `Bar ${i}`, [-5.6 + (i % 60) * 0.002, 42.56 + Math.floor(i / 60) * 0.002], 'amenity:bar', { muni: 1, town: 'León' })),
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-')), file = path.join(dir, 'es.atl');
writePack(file, { cc: 'ES', name: 'España', version: '2026-12-23', data: { osm: '2026-12-22' }, places: PLACES, munis, license: 'ODbL' });
const bytes = new Uint8Array(fs.readFileSync(file));
const reads: [number, number][] = [];
const src = { read: async (o: number, l: number) => { reads.push([o, l]); return fromBuffer(bytes).read(o, l); } };
const set = new AtlasSet(async (cc) => (cc === 'ES' ? { cc, ver: '2026-12-23', file: new AtlasFile(src) } : null));
const cat = (id: string) => CATEGORIES.find((c) => c.id === id)!;

test('paquete: se lee lo que se escribió, por trozos y sin bajarlo entero', async () => {
  const f = new AtlasFile(src), d = await f.dir();
  assert.equal(d.n, PLACES.length);
  assert.ok(d.layers.comida!.id.length > 1, 'los bares se reparten en varias celdas');
  const l = await f.cells('servicios', d.layers.servicios!.id.map((_, i) => i)), p = l.find((x) => x.id === 'n1')!;
  assert.deepEqual([p.name, p.hours, p.phone, p.town, p.muni, p.state, p.date], ['Farmacia Ordoño', 'Mo-Fr 09:30-14:00', '+34987000001', 'León', 1, 'confirmado', 202611]);
  assert.ok(Math.abs(p.at[0] + 5.571) < 1e-5 && Math.abs(p.at[1] - 42.599) < 1e-5);
  await assert.rejects(new AtlasFile(fromBuffer(new Uint8Array(50))).dir(), /No es un paquete/);
});

test('un sitio nuevo cambia su celda y no las demás: al actualizar no hay que volver a bajar el paquete entero', async () => {
  const cells = async (f: string) => { const b = new Uint8Array(fs.readFileSync(f)), d = await new AtlasFile(fromBuffer(b)).dir(), out: string[] = [], base = 12 + Buffer.from(b).readUInt32LE(8); for (const l of Object.values(d.layers)) { let o = l!.off; for (const n of l!.len) { out.push(Buffer.from(b.subarray(base + o, base + o + n)).toString('base64')); o += n; } } return { d, out }; };
  const a = await cells(file), f2 = path.join(dir, 'es2.atl');
  // Uno en la otra punta del país, de una categoría que no había y que pasa a ser la más repetida
  writePack(f2, { cc: 'ES', name: 'España', version: '2026-12-30', data: { osm: '2026-12-29' }, places: [...PLACES, ...Array.from({ length: 1900 }, (_, i) => place(`x${i}`, `Taquilla ${i}`, [-17.9 + (i % 50) * 0.001, 27.7 + Math.floor(i / 50) * 0.001], 'amenity:parcel_locker'))], munis, license: 'ODbL', cats: a.d.cats });
  const b = await cells(f2), had = new Set(a.out); assert.deepEqual(b.d.cats.slice(0, a.d.cats.length), a.d.cats); assert.equal(a.out.filter((x) => !b.out.includes(x)).length, 0, 'han cambiado celdas de sitios que no han cambiado'); assert.ok(b.out.some((x) => !had.has(x)));
});

test('trozos seguidos se piden juntos; los lejanos, no', () => {
  const g = merge([{ off: 0, len: 100 }, { off: 100, len: 50 }, { off: 900000, len: 10 }]);
  assert.equal(g.length, 2);
  assert.deepEqual([g[0].off, g[0].len, g[0].items], [0, 150, [0, 1]]);
});

test('categoría cerca: de cerca a lejos, sin cerrados, y se sabe hasta dónde está completo', async () => {
  const { finder } = await set.find(cat('pharmacy'), { kind: 'near', at: LEON });
  await finder.next(20, {});
  assert.deepEqual(finder.all.map((p) => p.name).sort(), ['Farmacia Ordoño', 'Farmacia Villaturiel']);
  assert.equal(finder.done, true); assert.equal(finder.complete, Infinity);
});

test('todo el municipio y la provincia usan el límite real, no un radio', async () => {
  const m = await set.muniNamed('villaturiel', 'ES', LEON);
  assert.equal(m?.id, 2);
  for (const n of ['Villaturiel de Arriba', 'Vila Turiel', 'vilaturiel']) assert.equal((await set.muniNamed(n, 'ES', LEON))?.id, 2, `también por ${n}`);
  const one = await set.find(cat('pharmacy'), { kind: 'muni', muni: m!, at: LEON });
  await one.finder.next(Infinity, {});
  assert.deepEqual(one.finder.all.map((p) => p.name), ['Farmacia Villaturiel']);
  const r = await set.regionOf(m!);
  assert.equal(r?.name, 'León'); assert.equal(r?.munis.length, 2);
  const prov = await set.find(cat('pharmacy'), { kind: 'region', cc: 'ES', region: r!.name, munis: r!.munis, box: r!.box, at: LEON });
  await prov.finder.next(Infinity, {});
  assert.equal(prov.finder.all.length, 2);
  assert.equal((await set.muniAt([-5.57, 42.6]))?.name, 'León');
});

test('a pie de ruta solo lo que toca la línea', async () => {
  const line = new Line([[-5.45, 42.5], [-5.45, 42.54]]);
  const { finder } = await set.find(cat('pharmacy'), { kind: 'route', line, from: 0, to: line.length, width: 700 });
  await finder.next(Infinity, {});
  assert.ok(finder.all.some((p) => p.name === 'Farmacia Villaturiel'));
});

test('sin paquete del país se dice que falta: no es «no hay nada»', async () => {
  const r = await set.find(cat('pharmacy'), { kind: 'near', at: [2.35, 48.85] });
  assert.deepEqual(r.missing, ['FR']);
  assert.equal(r.finder.all.length, 0);
});

test('filtros de Overpass evaluados sobre las etiquetas', () => {
  const f = compileFilter('[amenity=parking][access!~"private|no|customers"][parking!~"street_side|lane"]');
  assert.equal(f({ amenity: 'parking' }), true);
  assert.equal(f({ amenity: 'parking', access: 'private' }), false);
  assert.equal(compileFilter('[sport=motor][name~"kart",i]')({ sport: 'motor', name: 'KARTING X' }), true);
  const t = categoryTest(cat('karting'));
  assert.equal(t(PLACES.find((p) => p.id === 'gAAA')!), true);
});

test('países: punto, vecinos y nombres', () => {
  assert.equal(countryAt(LEON), 'ES'); assert.equal(countryAt([-9.14, 38.72]), 'PT'); assert.equal(countryAt([27.48, -29.31]), 'LS', 'enclave');
  assert.deepEqual(countriesNear([-1.77, 43.36], 20000).slice(0, 2), ['FR', 'ES']);
  assert.equal(countryNamed('Reino Unido'), 'GB'); assert.equal(countryNamed('México'), 'MX'); assert.equal(countryNamed('Narnia'), null);
});

const G = new Gazetteer(JSON.parse(fs.readFileSync(new URL('../../public/ciudades.json', import.meta.url), 'utf8')));
test('nomenclátor: reconoce la población escrita, con y sin preposición, en cualquier país', () => {
  const t = (q: string) => { const r = G.tail(q, LEON, 'ES'); return r ? `${r.town.name}/${r.town.cc}/${r.head}` : null; };
  assert.equal(t('Mezquita de Córdoba'), 'Córdoba/ES/Mezquita');
  assert.equal(t('Burger King Astorga'), 'Astorga/ES/Burger King');
  assert.equal(t('hoteles en Nueva York'), 'Nueva York/US/hoteles');
  assert.equal(t('restaurante San Andrés del Rabanedo'), 'San Andrés del Rabanedo/ES/restaurante');
  assert.equal(t('Santiago de Compostela'), null, 'es la población entera');
  assert.equal(t('Mercadona'), null);
  assert.deepEqual([t('Catedral de Santa Sofía'), t('Iglesia de San Sebastián'), t('hoteles en Sofía')], [null, 'San Sebastián/ES/Iglesia', 'Sofía/BG/hoteles'], '«Santa Sofía» es una santa');
  assert.equal(G.suggest('ponfe', LEON)[0].name, 'Ponferrada');
});

const env = (o: Partial<Env> = {}): Env => ({ get: async () => ({ features: [] }), online: () => true, atlas: set, towns: async () => G, ...o });
test('«Mezquita de Córdoba»: la de Córdoba, y la de Madrid nunca como exacta', async () => {
  const r = await runSearch(env(), 'Mezquita de Córdoba', { near: LEON });
  assert.equal(r.hits[0].name, 'Mezquita-Catedral de Córdoba');
  assert.notEqual(r.hits[0].quality, 'partial');
  const mad = r.hits.find((p) => p.name === 'La Mezquita de Córdoba');
  assert.ok(!mad || (mad.quality === 'partial' && mad.away!.town === 'Córdoba' && mad.away!.km > 250));
});
test('«Farmacias Ponferrada», sin «en», es la lista de Ponferrada; «Farmacia Ponferrada» puede ser su nombre', async () => {
  const i = async (q: string) => { const x = (await runSearch(env(), q, { near: LEON })).intent, w = x.where; return { ...x, where: w?.kind === 'place' ? { kind: w.kind, name: w.name } : w }; };
  const a = await i('Farmacias Ponferrada'); assert.deepEqual([a.kind, a.category, a.where], ['category', 'pharmacy', { kind: 'place', name: 'Ponferrada' }]);
  assert.deepEqual((await i('farmacias en leon')).where, { kind: 'place', name: 'León' }, 'con su tilde'); assert.deepEqual((await i('gas stations in Lisbon')).where, { kind: 'place', name: 'Lisboa' });
  const b = await i('Tankstellen Berlin'); assert.deepEqual([b.kind, b.category, b.where], ['category', 'fuel', { kind: 'place', name: 'Berlín' }], 'en otro idioma, lo mismo');
  const c = await i('Farmacia Ponferrada'); assert.deepEqual([c.kind, c.also?.kind, c.also?.category, (c.also?.where as any)?.name], ['name', 'category', 'pharmacy', 'Ponferrada'], 'si nada se llama así, las de allí'); assert.equal((await i('Hotel Astorga')).kind, 'name');
});
test('si lo de Córdoba no se encuentra, lo de Madrid sigue sin ser exacto', () => {
  const mad = { id: 'x', name: 'La Mezquita de Córdoba', at: [-3.6457, 40.3957] as LngLat, kind: 'Restaurante', src: ['atlas'], conf: 0.6 };
  const [p] = rankAll(tokens('Mezquita de Córdoba'), 'Mezquita de Córdoba', [[mad]], MADRID, { name: 'Córdoba', at: CORDOBA, town: true, strong: true });
  assert.equal(p.quality, 'partial'); assert.ok(p.away!.km > 250);
});
test('un nombre que lleva dentro un pueblo («Casa de Campo») sigue siendo exacto', () => {
  const campo = G.best('Campo', MADRID, 'ES')!;
  const [p] = rankAll(tokens('Casa de Campo'), 'Casa de Campo', [[{ id: 'c', name: 'Casa de Campo', at: [-3.75, 40.42] as LngLat, kind: 'Parque', src: ['osm'], imp: 0.5 }]], MADRID, { name: campo.name, at: campo.at, town: true, strong: campo.pop >= 5000 || campo.links >= 80 });
  assert.equal(p.quality, 'exact');
});
test('karting: «Karting GP de León» y «Karting León» llegan al mismo sitio, que está en Villaturiel', async () => {
  for (const q of ['Karting GP de León', 'Karting León', 'kartin gp leon']) {
    const r = await runSearch(env(), q, { near: LEON });
    assert.equal(r.hits[0]?.name, 'Karting GP León', q);
  }
});
test('de dos direcciones del mismo sitio, la que lleva número', () => {
  assert.equal(betterAddress('calle de los Museos, León', 'Pl. de San Marcelo, 5'), 'Pl. de San Marcelo, 5');
  assert.equal(betterAddress('Calle Ancha, 12, León', 'Calle Ancha, 14'), 'Calle Ancha, 12, León');
  assert.equal(betterAddress('24226, Villaturiel, León', 'Calle Real, 3'), 'Calle Real, 3', 'un código postal no es un portal');
  assert.equal(betterAddress('Carretera N-601, León', 'Avenida de Madrid, 70'), 'Avenida de Madrid, 70');
  assert.equal(betterAddress(undefined, 'Calle Real'), 'Calle Real'); assert.equal(betterAddress('Calle Real', undefined), 'Calle Real');
  const at: LngLat = [-5.57074, 42.5984], base = { name: 'Casa Botines', at, kind: 'Museo' };
  const [p] = rankAll(tokens('Casa Botines'), 'Casa Botines', [[{ ...base, id: 'osm:w45522253', address: 'calle de los Museos, León', src: ['osm'] }], [{ ...base, id: 'lp:x', address: 'Pl. de San Marcelo, 5', src: ['osm', 'oficial'] }]], LEON);
  assert.equal(p.address, 'Pl. de San Marcelo, 5');
});
test('el resultado del índice se completa con la ficha', async () => {
  const r = await runSearch(env(), 'Farmacia Ordoño', { near: LEON });
  assert.equal(r.hits[0].name, 'Farmacia Ordoño');
  assert.equal(r.hits[0].tags?.phone, '+34987000001');
});

// --- generación de los datos ---------------------------------------------------------------------------------
const W = (id: string, name: string, at: LngLat, c: string, o: Partial<Work> = {}): Work => ({ ...place(id, name, at, c), ...o });
test('fusión: dos fuentes confirman; un registro mercantil no cierra un sitio que alguien ha visto abierto', () => {
  const { places } = fuse(
    [W('n1', 'Bar La Plaza', [-5.57, 42.6], 'amenity:bar', { date: 202605 }), W('n2', 'Taller Ruiz', [-5.6, 42.6], 'shop:car_repair', { date: 202604 })],
    [W('g1', 'La Plaza Bar', [-5.5701, 42.6001], 'bar', { src: SRC.meta, conf: 0.9 }), W('g2', 'Talleres Ruiz SL', [-5.6001, 42.6], 'automotive_repair', { src: SRC.brightquery, conf: 0.5, closed: 'cerrado', weak: true }), W('g3', 'Tienda Lola', [-5.62, 42.6], 'clothing_store', { src: SRC.meta, conf: 0.9, closed: 'cerrado' })],
    [], [], 202612);
  const by = (n: string) => places.find((p) => p.name === n)!;
  assert.equal(places.length, 3, 'los dos primeros se unen');
  assert.equal(by('Bar La Plaza').state, 'confirmado');
  assert.equal(by('Taller Ruiz').state, 'contradictorio');
  assert.equal(by('Tienda Lola').state, 'cerrado');
});
test('un censo municipal cierra lo que da por cerrado, y no lo que se le parece', () => {
  const at = (m: number): LngLat => [LEON[0] + m / 82000, LEON[1]], gh = (name: string, m = 0) => ({ name, at: at(m), date: 202612, key: 'oficial' });
  const one = (o: Work[], v: Work[], ofi: Work[], ...g: ReturnType<typeof gh>[]) => Object.fromEntries(fuse(o, v, ofi, g, 202612).places.map((p) => [p.name, p.state]));
  const meta = { src: SRC.meta, conf: 0.9 }, ofi = { src: SRC.oficial, date: 202612 };
  // Solo en el mapa: si nadie lo ha tocado en años, cerrado; si se acaba de revisar, no se sabe quién tiene razón
  assert.deepEqual(one([W('n1', 'Doble V', at(4), 'amenity:bar', { date: 201510 })], [], [], gh('Cafe Doble V Bar')), { 'Doble V': 'cerrado' });
  assert.deepEqual(one([W('n1', 'La Piola', at(4), 'amenity:bar', { date: 202610 })], [], [], gh('Bar la Piola')), { 'La Piola': 'contradictorio' });
  assert.deepEqual(one([W('n1', 'Alto Bardero', at(1), 'amenity:restaurant', { date: 201910 })], [W('g1', 'Alto Bardero', at(2), 'restaurant', meta)], [], gh('Alto Bardero')), { 'Alto Bardero': 'contradictorio' });
  assert.deepEqual(one([], [W('g1', 'Crazy Mary Libreria & Co', at(7), 'bookstore', meta)], [], gh('Crazy Mary')), { 'Crazy Mary Libreria & Co': 'cerrado' });
  // El censo tiene otro abierto con ese nombre: se ha mudado de portal, y sigue abierto
  assert.deepEqual(one([], [], [W('m1', 'Angel Sanz Estilista', at(47), 'shop:hairdresser', ofi)], gh('Angel Sanz Estilista')), { 'Angel Sanz Estilista': 'confirmado' });
  // Ni la farmacia del barrio, ni una estación, ni la sucursal de más allá
  const quiet = one([W('n1', 'Lavapiés', at(40), 'amenity:pharmacy', { date: 202611 }), W('n2', 'Tribunal', at(50), 'railway:station', { date: 202612 }), W('n3', 'La Paloma', at(36), 'shop:seafood', { date: 202611 })], [], [], gh('La Aduana de Lavapies'), gh('Tribunal de Cuentas'), gh('Bar la Paloma'));
  assert.ok(Object.values(quiet).every((x) => x !== 'cerrado' && x !== 'contradictorio'), JSON.stringify(quiet));
});
test('fusión: un negocio pequeño no desaparece dentro de otro que comparte una palabra', () => {
  const at = (m: number): LngLat => [-5.57 + m / 82000, 42.6];
  const run = (o: Work[], v: Work[]) => fuse(o, v.map((p) => ({ ...p, src: SRC.meta, conf: 0.8 })), [], [], 202612).places.map((p) => p.name).sort();
  // El pueblo o su estación no son los negocios que llevan su nombre
  assert.deepEqual(run([W('n1', 'Colloto', at(0), 'railway:station'), W('n2', 'Matallana', at(5000), 'place:village')], [W('g1', 'Colloto Ropa y Complementos', at(60), 'clothing_store'), W('g2', 'Colloto train station', at(20), 'train_station'), W('g3', 'Taxi en Matallana de Torío', at(5040), 'taxi_service'), W('g4', 'Matallana', at(5030), 'city')]), ['Colloto', 'Colloto Ropa y Complementos', 'Matallana', 'Taxi en Matallana de Torío']);
  const ibiza = fuse([W('n1', 'Ibiza', at(0), 'place:city')], [W('g1', 'Ibiza', at(20), 'cocktail_bar', { src: SRC.meta, conf: 0.9, closed: 'temporal' }), W('g2', 'Ibiza', at(30), 'city', { src: SRC.meta, conf: 0.9, phone: '971000000' })], [], [], 202612).places;
  assert.deepEqual(ibiza.map((p) => [p.name, p.state, p.phone]).sort(), [['Ibiza', 'confirmado', undefined], ['Ibiza', 'temporal', undefined]], 'una ciudad no cierra ni tiene teléfono');
  // La escuela comparte la web del ayuntamiento con la ciudad: no son lo mismo
  const bolonia = fuse([W('n1', 'Bologna', at(0), 'place:city', { web: 'https://www.comune.bologna.it' })], [W('g1', 'Scuola Achille Ardigò - Comune di Bologna', at(60), 'school', { src: SRC.meta, conf: 0.9, web: 'http://comune.bologna.it/scuole' })], [], [], 202612).places;
  assert.deepEqual(bolonia.map((p) => [p.name, p.alt]), [['Bologna', undefined], ['Scuola Achille Ardigò - Comune di Bologna', undefined]]);
  // Misma marca, otra tienda; otro servicio con el mismo nombre; una letra de diferencia
  assert.deepEqual(run([W('n1', 'Zara', at(0), 'shop:clothes'), W('n2', 'Mercadona', at(1000), 'shop:supermarket'), W('n3', 'Mango', at(2000), 'shop:clothes')], [W('g1', 'Zara Home', at(40), 'home_goods_store'), W('g2', 'Parking Mercadona', at(1030), 'parking'), W('g3', 'Clínica Dental Pérez Manga', at(2030), 'dentist')]), ['Clínica Dental Pérez Manga', 'Mango', 'Mercadona', 'Parking Mercadona', 'Zara', 'Zara Home']);
  assert.equal(run([W('n1', 'Fonda de San Sebastián', at(0), 'historic:monument')], [W('g1', 'Iglesia de San Sebastián', at(25), 'church_cathedral')]).length, 2, 'la fonda no es la iglesia');
  assert.equal(run([W('w1', 'Alhambra', at(0), 'tourism:attraction')], [W('g1', 'Tienda Librería de la Alhambra', at(25), 'bookstore')]).length, 2, 'la tienda de la Alhambra no es la Alhambra');
  assert.equal(run([W('w1', 'Alhambra', at(0), 'tourism:attraction')], [W('g1', 'Alhambra', at(25), 'bar')]).length, 2, 'ni el bar que se llama igual');
  assert.equal(run([W('w1', 'Alcázar de Segovia', at(0), 'historic:castle')], [W('g1', 'Castillo Alcázar de Segovia', at(25), 'landmark_and_historical_building')]).length, 1);
  // Y sigue uniendo lo que sí es lo mismo
  assert.equal(run([W('n1', 'Abril', at(0), 'amenity:veterinary'), W('n2', 'Laboral Kutxa', at(500), 'amenity:bank'), W('n3', 'Würth', at(1000), 'shop:hardware', { town: 'Valdelafuente' }), W('n4', 'Biblioteca Padre Isla', at(1500), 'amenity:library')], [W('g1', 'Clínica Veterinaria Abril', at(20), 'veterinarian'), W('g2', 'LABORAL Kutxa León - Independencia', at(515), 'bank'), W('g3', 'Tienda Würth Valdelafuente', at(1020), 'hardware_store'), W('g4', 'Biblioteca Pública Municipal de León - Padre Isla', at(1510), 'library')]).length, 4);
  // De dos vecinos posibles, el que se llama igual aunque el otro esté más cerca
  const two = fuse([W('n1', 'Bar Central Playa', at(10), 'amenity:bar'), W('n2', 'Central', at(40), 'amenity:bar')], [W('g1', 'Bar Central', at(12), 'bar', { src: SRC.meta, conf: 0.9, phone: '987123123' })], [], [], 202612).places;
  assert.equal(two.find((p) => p.name === 'Central')?.phone, '987123123');
});
test('un monumento que está dos veces en el mapa sale una sola vez, con lo de los dos', () => {
  const l = fuse([W('w1', 'Catedral de León', LEON, 'tourism:attraction', { tags: { wikipedia: 'es:Catedral de León' } }), W('n9', 'Catedral de León', [LEON[0] + 0.0003, LEON[1]], 'amenity:place_of_worship', { phone: '987875770', tags: { religion: 'christian' } })], [], [], [], 202612).places;
  assert.equal(l.length, 1);
  assert.deepEqual([l[0].cat, l[0].phone, l[0].tags!.wikipedia], ['amenity:place_of_worship', '987875770', 'es:Catedral de León']);
});
test('registro oficial sin coordenadas: confirma por teléfono o por nombre en el municipio, y nunca inventa la posición', () => {
  const l = [W('n1', 'Mesón El Racimo', [-5.57, 42.6], 'amenity:restaurant', { town: 'León', phone: '987 111 222', groups: new Set(['osm']) }), W('n2', 'Bar Uno', [-5.5, 42.6], 'amenity:bar', { town: 'León', groups: new Set(['osm']) })];
  const r = confirmOfficial(l, [W('j1', 'EL RACIMO', [0, 0], 'amenity:restaurant', { town: 'León', phone: '+34987111222' }), W('j2', 'Bar Uno', [0, 0], 'amenity:bar', { town: 'Astorga' }), W('j3', 'Bar Dos', [0, 0], 'amenity:bar', { town: 'León' })], 202612);
  assert.deepEqual([r.confirmados, r.sinSitio], [1, 2]);
  assert.equal(l[0].state, 'confirmado'); assert.ok(l[0].src & SRC.oficial); assert.deepEqual(l[0].at, [-5.57, 42.6]);
});
test('Wikidata completa el monumento que ya está y añade el que falta', () => {
  const l = [W('w1', 'Catedral de León', LEON, 'building:cathedral')];
  const r = addWikidata(l, [{ q: 'Q221451', l: 60, x: LEON[0], y: LEON[1], n: 'Catedral de León', k: 'religioso', c: 'building:cathedral', h: ['Q23712'], img: 'A.jpg', a: 'es:Catedral de León' }, { q: 'Q2', l: 5, x: -5.5, y: 42.5, n: 'Castro de Lancia', k: 'historia', c: 'historic:archaeological_site' }]);
  assert.deepEqual(r, { completados: 1, nuevos: 1 });
  assert.ok(l[0].imp! > 0.8); assert.equal(l[0].tags!.heritage, 'bic'); assert.equal(l[0].tags!.image, 'A.jpg');
  assert.equal(l[1].id, 'q2');
});
test('cambios entre generaciones: apertura, cierre, traslado, horario y desaparición sin borrar', () => {
  const prev = new Map<string, Row>(), add = (p: Work) => prev.set(p.id, { p, ids: [p.id], miss: 0 });
  add(W('n1', 'Bar Uno', [-5.57, 42.6], 'amenity:bar')); add(W('n2', 'Óptica Sol', [-5.58, 42.6], 'shop:optician', { phone: '987222333', hours: 'Mo-Fr 09:00-14:00' }));
  add(W('n3', 'Librería Ana', [-5.59, 42.6], 'shop:books', { phone: '987333444' })); add(W('n4', 'Zapatería Gil', [-5.6, 42.6], 'shop:shoes'));
  const now = [W('n1', 'Bar Uno', [-5.57, 42.6], 'amenity:bar', { state: 'cerrado' }), W('n2', 'Óptica Sol', [-5.58, 42.6], 'shop:optician', { phone: '987222333', hours: 'Mo-Fr 10:00-20:00' }), W('n9', 'Librería Ana', [-5.55, 42.61], 'shop:books', { phone: '987333444' }), W('n10', 'Café Nuevo', [-5.5, 42.6], 'amenity:cafe')];
  const r = diff(prev, now, 202612), kinds = Object.fromEntries(r.changes.map((c) => [`${c.k}:${c.name}`, true]));
  assert.ok(kinds['cerrado:Bar Uno'] && kinds['horario:Óptica Sol'] && kinds['trasladado:Librería Ana'] && kinds['nuevo:Café Nuevo'] && kinds['desaparecido:Zapatería Gil'], JSON.stringify(kinds));
  assert.equal(r.kept.length, 1); assert.equal(r.kept[0].p.state, 'antiguo', 'se conserva marcado como antiguo');
});

test('dos fichas repetidas que ahora son una no vuelven como información antigua', () => {
  const prev = new Map<string, Row>(), add = (p: Work) => prev.set(p.id, { p, ids: [p.id], miss: 0 });
  add(W('g1', 'Break Thyme', [-3.68, 40.43], 'restaurant', { src: SRC.meta })); add(W('g2', 'Break Thyme', [-3.679, 40.4306], 'restaurant', { src: SRC.meta }));
  const r = diff(prev, [W('g1', 'Break Thyme', [-3.68, 40.43], 'restaurant', { src: SRC.meta, ids: ['g1', 'g2'] })], 202612);
  assert.deepEqual([r.rows.length, r.kept.length, r.changes.length], [1, 0, 0]);
});

test('cambios entre generaciones: sucursales nuevas de una marca y cambios en lo que ofrece un sitio', () => {
  const prev = new Map<string, Row>(), add = (p: Work) => prev.set(p.id, { p, ids: [p.id], miss: 0 });
  add(W('n1', 'Mercadona', [-5.57, 42.6], 'shop:supermarket', { brand: 'Mercadona', src: SRC.osm })); add(W('n2', 'Taller Paco', [-5.58, 42.6], 'shop:car_repair', { web: 'tallerpaco.es/astorga', src: SRC.osm }));
  add(W('n3', 'Repsol', [-5.59, 42.6], 'amenity:fuel', { src: SRC.osm, tags: { 'fuel:diesel': 'yes', operator: 'A' } })); add(W('n4', 'Café Mar', [-5.6, 42.6], 'amenity:cafe', { src: SRC.meta, tags: { takeaway: 'yes' } }));
  const now = [W('n1', 'Mercadona', [-5.57, 42.6], 'shop:supermarket', { brand: 'Mercadona', src: SRC.osm }), W('n2', 'Taller Paco', [-5.58, 42.6], 'shop:car_repair', { web: 'tallerpaco.es/astorga', src: SRC.osm }),
    W('n3', 'Repsol', [-5.59, 42.6], 'amenity:fuel', { src: SRC.osm, tags: { 'fuel:diesel': 'yes', 'fuel:adblue': 'yes', operator: 'B' } }), W('n4', 'Café Mar', [-5.6, 42.6], 'amenity:cafe', { src: SRC.meta }),
    W('n7', 'Mercadona', [-5.5, 42.7], 'shop:supermarket', { brand: 'Mercadona', src: SRC.osm }), W('n8', 'Taller Paco', [-5.4, 42.5], 'shop:car_repair', { web: 'www.tallerpaco.es', src: SRC.osm }), W('n9', 'Taller Luis', [-5.3, 42.5], 'shop:car_repair', { src: SRC.osm })];
  const l = diff(prev, now, 202612).changes.map((c) => `${c.k}:${c.id}${c.k === 'servicios' ? `:${c.ahora}` : ''}`).sort();
  assert.deepEqual(l, ['nuevo:n9', 'servicios:n3:fuel:adblue=yes', 'sucursal:n7', 'sucursal:n8']);
  // Corregir unas coordenadas no es mudarse; irse a otra calle, sí
  const old = new Map<string, Row>([['a', { p: W('a', 'Romogusma', [-5.17, 40.35], 'amenity:restaurant', { addr: 'Carretera 1' }), ids: ['a'], miss: 0 }], ['b', { p: W('b', 'Óptica Luz', [-5.5, 42.6], 'shop:optician', { addr: 'Calle Ancha, 3' }), ids: ['b'], miss: 0 }], ['c', { p: W('c', 'Bar Río', [-5.6, 42.6], 'amenity:bar', { addr: 'Calle Ancha, 9' }), ids: ['c'], miss: 0 }]]);
  const moved = diff(old, [W('a', 'Romogusma', [-4.76, 40.4], 'amenity:restaurant', { addr: 'Camino 2' }), W('b', 'Óptica Luz', [-5.51, 42.6], 'shop:optician', { addr: 'Avenida Roma, 7' }), W('c', 'Bar Río', [-5.603, 42.6], 'amenity:bar', { addr: 'Calle Ancha, 9' })], 202612).changes.map((c) => `${c.k}:${c.id}`).sort();
  assert.deepEqual(moved, ['punto:a', 'punto:c', 'trasladado:b']);
});

// --- comprobar en el momento -----------------------------------------------------------------------------------
test('horario de la web del negocio (schema.org) al formato de la app', () => {
  const html = `<script type="application/ld+json">{"@graph":[{"@type":["Restaurant"],"name":"X","telephone":"+34 987 1","openingHoursSpecification":[{"dayOfWeek":["Monday","Tuesday","Wednesday"],"opens":"09:00","closes":"14:00"},{"dayOfWeek":"https://schema.org/Monday","opens":"17:00:00","closes":"20:00:00"},{"dayOfWeek":"Sunday","opens":"00:00","closes":"23:59"}]}]}</script>`;
  const [n] = readSchema(html);
  assert.equal(schemaHours(n), 'Mo 09:00-14:00,17:00-20:00; Tu-We 09:00-14:00; Th-Sa off; Su 00:00-24:00');
  assert.equal(schemaHours({ openingHours: ['Mo-Fr 09:00 - 14:00', 'algo raro'] }), 'Mo-Fr 09:00-14:00');
  assert.equal(schemaHours({}), null);
  const c = compare(toPlace(PLACES[0], 'ES', 'v'), { opening_hours: 'Mo-Fr 10:00-20:00', phone: '987 00 00 01' }, 'web');
  assert.deepEqual(c.changed, ['horario'], 'el mismo teléfono escrito de otra forma no es un cambio');
});
test('lo que no se sabe no se presenta como abierto', () => {
  const l = { date: 201903, ver: '2026-12-23', cc: 'ES' };
  assert.equal(stateOf({ ...l, state: 'cerrado' }).text, 'Cerrado definitivamente');
  assert.equal(stateOf({ ...l, state: 'contradictorio' }).tone, 'doubt');
  assert.match(stateOf({ ...l, state: 'antiguo' }).sub, /marzo de 2019/);
});

test('correcciones de la comunidad: solo las aprobadas que encajan sin dudas', async () => {
  const { applyCorrections } = await import('../../../tools/atlas/comunidad.ts');
  const P = (id: string, name: string, dx: number, o: Record<string, unknown> = {}) => ({ id, name, at: [-5.57 + dx / 82000, 42.6] as [number, number], cat: 'amenity:bar', q: 80, state: 'unico' as const, date: 202610, src: 1, ...o });
  const l: any[] = [P('n1', 'Bar Uno', 0), P('n2', 'Bar Dos', 100), P('n3', 'Bar Dos', 140), P('n4', 'Farmacia', 300, { date: 202612 }), P('n5', 'Kiosco', 500), P('n6', 'Zapatería', 900)], t = Date.UTC(2026, 10, 15);
  const c = (id: string, kind: string, name: string, dx: number, o: Record<string, unknown> = {}) => ({ id, kind, t, place: { name, lng: -5.57 + dx / 82000, lat: 42.6, cc: 'ES' }, ...o });
  const s = applyCorrections(l, [
    c('a1', 'cerrado', 'Bar Uno', 5), c('a2', 'cerrado', 'Bar Dos', 120), c('a3', 'horario', 'Kiosco', 500, { text: 'Mo-Fr 09:00-14:00' }), c('a4', 'horario', 'Zapatería', 900, { text: 'abre cuando quiere' }),
    c('a5', 'falta', 'Frutería Nueva', 0, { at: [-5.575, 42.601] }), c('a6', 'cerrado', 'Bar Uno', 5, { place: { name: 'Bar Uno', lng: 2, lat: 41, cc: 'FR' } }), { ...c('a7', 'cerrado', 'Farmacia', 300), t: Date.UTC(2026, 8, 1) },
    { ...c('a8', 'duplicado', 'Bar Dos', 100), place: { id: 'osm:n2', name: 'Bar Dos', lng: -5.57 + 100 / 82000, lat: 42.6, cc: 'ES' } },
  ] as any, 'ES', 202612);
  assert.equal(l.find((p) => p.id === 'n1').state, 'cerrado');
  assert.equal(l.find((p) => p.id === 'n5').hours, 'Mo-Fr 09:00-14:00');
  assert.equal(l.find((p) => p.id === 'n6').hours, undefined, 'un horario que no se entiende no se aplica');
  assert.equal(l.find((p) => p.id === 'n4').state, 'unico', 'una fuente posterior al aviso lo ha visto abierto');
  assert.ok(l.some((p) => p.name === 'Frutería Nueva' && p.id === 'ca5'));
  assert.ok(!l.some((p) => p.id === 'n2') && l.some((p) => p.id === 'n3' && p.state === 'unico'), 'quita el repetido y no cierra a ciegas uno de dos iguales');
  assert.equal(s.recibidas, 7); assert.equal(s.aplicadas, 4); assert.deepEqual(s.revisar.map((x) => x.id).sort(), ['a2', 'a4', 'a7']);
});

test('clases: lo que solo se parece a un hospital, un taller o una estación no lo es', () => {
  const app = (cat: string, name = 'Sitio') => appCategoryOfPlace(cat, name) ?? '';
  // Casos reales del paquete de España
  assert.equal(app('retirement_home', 'Residencia La Paz'), ''); assert.equal(kindForPlace('retirement_home', 'Residencia La Paz'), 'Residencia de mayores');
  assert.equal(app('animal_hospital', 'Hospital Veterinario Puchol'), ''); assert.equal(app('b2b_hospital_equipment_and_supplies', 'Alliance Healthcare'), '');
  assert.equal(app('nursery_and_gardening_store', 'Vivero El Olivar'), ''); assert.equal(app('gardener', 'Jardines Luis'), ''); assert.equal(app('amusement_park', 'Parque de bolas'), '');
  assert.equal(app('motorsports_store', 'Motos Pk11'), ''); assert.equal(app('motorsport_vehicle_dealer', 'Simplycar'), '');
  assert.equal(app('food_bank'), ''); assert.equal(app('bankruptcy_law'), ''); assert.equal(app('restaurant_equipment_and_supply'), ''); assert.equal(app('vacation_rental_agent'), '');
  assert.equal(app('golf_instructor'), ''); assert.equal(app('educational_supply_store'), ''); assert.equal(app('internet_cafe'), ''); assert.equal(app('bike_parking'), '');
  // Lo que sí lo es
  for (const [c, a] of [['tire_dealer_and_repair', 'repair'], ['automotive_service', 'repair'], ['tire_shop', 'repair'], ['auto_body_shop', 'repair'], ['car_rental_service', 'rental'], ['laundry_service', 'laundry'], ['pizza_delivery_service', 'fastfood'], ['grocery_store', 'market'], ['convenience_store', 'market'],
    ['bank_or_credit_union', 'bank'], ['national_park', 'park'], ['dog_park', 'park'], ['park_and_ride', 'parking'], ['beer_garden', 'bar'], ['race_track', 'sport'], ['go_kart_club', 'karting'], ['truck_gas_station', 'fuel'], ['beach', 'beach'], ['bar_and_grill_restaurant', 'food'], ['coffee_shop', 'cafe'], ['drugstore', 'pharmacy']])
    assert.equal(app(c), a, c);
  assert.equal(app('race_track', 'Karting Zuera'), 'karting'); assert.equal(app('sport_or_recreation_club', 'Karting Los Pedroches'), 'karting');
  // Urgencias y transporte: además, el nombre tiene que decirlo
  assert.equal(app('hospital', 'Hospital Universitario Río Hortega'), 'hospital'); assert.equal(app('hospital', "Hospital General de l'Hospitalet"), 'hospital'); assert.equal(app('hospital', 'Cedars-Sinai Medical Center'), 'hospital');
  assert.equal(app('hospital', 'Universitätsklinikum Leipzig'), 'hospital'); assert.equal(app('hospital', '東京大学医学部附属病院'), 'hospital'); assert.equal(app('hospital', 'Hospital de Diagnóstico'), 'hospital');
  for (const n of ['Fisiokinex', 'Unidad De Apoyo Al Duelo.', "Fisioterapia L'Hospitalet", 'Clínica Dental Santa Marina', 'Hospital de Día Fogar', 'Tanatorio Hospital Gomez Ulla']) assert.equal(app('hospital', n), 'clinic', n);
  assert.equal(app('fire_station', 'Parque de Bomberos Fuencarral'), 'fire'); assert.equal(app('fire_station', 'Extintores Castilla'), ''); assert.equal(app('police_station', 'Comisaría de Vigo'), 'police'); assert.equal(app('police_station', 'Notaria Jose Andres Va'), '');
  assert.equal(app('bus_station', 'Estación de Autobuses de Conil'), 'bus'); assert.equal(app('bus_station', 'Autocares Torres'), ''); assert.equal(app('bus_station', 'Casa de vacaciones hogareñas'), ''); assert.equal(app('bus_station', 'Gare routière de Pau'), 'bus');
  assert.equal(app('train_station', 'Estación de Curtis'), 'train'); assert.equal(app('train_station', 'Estanco Entrena'), ''); assert.equal(app('airport', 'Aeroporto de Lisboa'), 'airport'); assert.equal(app('airport', 'Alojamientos Juframar'), '');
  assert.equal(app('atm', 'Cajero Bitcoin Gandia | Weex'), ''); assert.equal(app('atm', 'Cajero Euro Automatic Cash'), 'atm'); assert.equal(app('post_office', 'Correos'), 'post'); assert.equal(app('post_office', 'MRW'), '');
});

test('fiabilidad medida: cada fuente pesa lo que acierta, no lo que dice de sí misma', () => {
  const q = (src: number, groups: string[], o: Partial<Work> = {}) => { const p = { ...W('g1', 'Bar X', [-3.7, 40.4], 'restaurant', { src, date: 202611, ...o }), groups: new Set(groups) } as Work; score(p, 202612); return p; };
  const meta = (conf: number) => q(SRC.meta, ['overture'], { conf }).q;
  assert.ok(meta(0.99) >= 75 && meta(0.6) < 40, `Meta 0,99 → ${meta(0.99)}; 0,6 → ${meta(0.6)}`);
  assert.ok(q(SRC.brightquery, ['overture'], { conf: 0.6 }).q < 40, 'un domicilio social no es un local'); assert.ok(q(SRC.brightquery, ['overture'], { conf: 0.95 }).q >= 70);
  const osm = q(SRC.osm, ['osm'], { osmDate: 202610 }); assert.ok(osm.q >= 80 && osm.state === 'unico'); assert.equal(q(SRC.osm, ['osm'], { osmDate: 201801, date: 201801 }).state, 'antiguo');
  assert.equal(q(SRC.osm | SRC.meta, ['osm', 'overture'], { osmDate: 202610, conf: 0.9 }).state, 'confirmado');
  assert.equal(q(SRC.microsoft, ['overture'], { conf: 0.9, date: 201905 }).state, 'antiguo', 'una ficha de hace siete años que nadie más confirma');
});
test('sin confirmar: se apartan de las listas, salvo donde no hay otra cosa', () => {
  const p = (id: string, conf: number, state: 'unico' | 'confirmado' | 'antiguo' = 'unico', src = ['atlas']) => ({ id, conf, src, live: { state, date: 202611, ver: '', cc: 'ES' } }) as never;
  const l = [p('a', 0.9, 'confirmado'), p('b', 0.8), p('c', 0.28), p('d', 0.6), p('e', 0.33), p('f', 0.35, 'antiguo', ['atlas', 'osm'])] as { id: string }[];
  const r = split(l as never[]) as unknown as { sure: { id: string }[]; weak: { id: string }[] };
  assert.deepEqual([r.sure.map((x) => x.id).join(''), r.weak.map((x) => x.id).join('')], ['abdf', 'ce'], 'lo de OpenStreetMap no se aparta por ser antiguo');
  const few = split([p('a', 0.9, 'confirmado'), p('c', 0.28)] as never[]) as unknown as { sure: unknown[]; weak: unknown[] }; assert.deepEqual([few.sure.length, few.weak.length], [2, 0], 'en un pueblo pequeño se enseña todo');
  assert.equal(isWeak(p('x', 0.2, 'confirmado')), false); assert.equal(stateOf({ date: 202611, ver: '', cc: 'ES', state: 'unico' }, Date.now(), true).short, 'Sin confirmar');
});

test('una droguería o una tienda de cosmética no es una farmacia, aunque los datos la llamen «pharmacy»', () => {
  for (const n of ['The Body Shop', "L'Occitane", 'dm-drogerie markt', 'ROSSMANN Drogeriemarkt', 'Müller', 'Droguería Alonso', 'Perfumería Xixona', 'Clínica Dental Sanident', 'Douglas']) assert.notEqual(appCategoryOfPlace('pharmacy', n), 'pharmacy', n);
  for (const n of ['Farmacia y Perfumería López', 'Apotheke Müller', 'Farmàcia Dental', 'Pharmacie de la Beauté', 'Boots', 'CVS', 'Walgreens', 'Müller Annie', 'Douglas Dickie Chemist', 'Eczane Rossmann', 'Lékárna Dr. Max', 'スギ薬局']) assert.equal(appCategoryOfPlace('pharmacy', n), 'pharmacy', n);
  assert.equal(kindForPlace('pharmacy', 'The Body Shop'), 'Salud y belleza');
  // Una óptica, una clínica o un colegio profesional tampoco; el nombre de quien la lleva, sí
  for (const n of ['Óptica Ulloa', 'Ortopedia Ceom', 'Fisioterapia Core', 'Clínica Patri', 'Kiehls', 'Colegio Oficial De Aparejadores Y Arquitectos Técnicos', 'Colegio Oficial de Farmacéuticos de Ceuta', "Conseil régional de l'Ordre des pharmaciens de Bretagne", 'Grupo Cofares']) assert.notEqual(appCategoryOfPlace('pharmacy', n), 'pharmacy', n);
  for (const n of ['María García Sánchez', 'Lcdo D José Adolfo Martín Pérez', 'Boticas Megamedic', 'Farmacia y Óptica Ruiz', 'Walgreens', 'Boots']) assert.equal(appCategoryOfPlace('pharmacy', n), 'pharmacy', n);
  assert.equal(kindForPlace('pharmacy', 'Colegio Oficial De Aparejadores Y Arquitectos Técnicos'), 'Empresa y servicios');
  // En la India la farmacia es la «medical store»; en Irlanda, el «medical hall»
  for (const n of ['Chetna Medical Store and Cosmetics', 'Sai Medicals', 'McAleer Medical Hall', 'Arogya Lakshmi Pharmacy Wholesale and Retail', 'صيدلية د.سالي Clinic', 'Аптека Beauty', 'Botica Dental Yuli']) assert.equal(appCategoryOfPlace('pharmacy', n), 'pharmacy', n);
});


test('un colegio profesional no es un centro de enseñanza, ni una clínica, ni un dentista', () => {
  for (const [c, n] of [['college_university', 'Colegio Oficial de Farmaceuticos de las Palmas de Gran Canaria'], ['private_school', 'Il·lustre Col·legi Oficial De Geòlegs De Catalunya'], ['school', 'Colegio De Procuradores De Lugo'], ['school', 'Colegio de Contadores Públicos de Arequipa'], ['doctors_office', 'Ordine Dei Medici Di Cosenza'], ['dentist', 'Zahnärztekammer Niedersachsen'], ['doctors_office', "Conseil National de l'Ordre des Médecins"], ['veterinarian', 'Ordem dos Médicos Veterinários']]) {
    assert.equal(kindForPlace(c, n), 'Empresa y servicios', n); assert.equal(appCategoryOfPlace(c, n), undefined, n);
  }
  for (const n of ['Colegio Oficial Alemán', 'Colegio San José', 'Colegio Público Quevedo', 'Bildungszentrum der Handwerkskammer', 'Colegio de Enfermería']) assert.equal(appCategoryOfPlace('school', n), 'school', n);
});

test('si es el nombre el que dice qué es, también pone el icono', () => {
  assert.deepEqual([kindForPlace('sports_and_recreation', 'Indoor Kart León'), iconForOverture('sports_and_recreation', 'Indoor Kart León')], ['Karting', 'flag-checkered']);
  assert.deepEqual([kindForPlace('', 'Parking Mezquita'), iconForOverture('', 'Parking Mezquita')], ['Aparcamiento', 'parking']);
  assert.deepEqual([kindForPlace('restaurant', 'El Karting'), iconForOverture('restaurant', 'El Karting')], ['Restaurante', iconForOverture('restaurant', 'Casa Pepe')]);
});

test('en otro alfabeto: se encuentra con sus letras, con las nuestras y en español, y se enseña el nombre que se puede leer', async () => {
  const NAFPLIO: LngLat = [22.8, 37.568], MYC: LngLat = [22.756, 37.7304], f = path.join(dir, 'gr.atl');
  const greek = [
    place('n1', 'Μυκήνες', MYC, 'historic:archaeological_site', { imp: 0.94, alt: 'Mycenae|Micenas', tags: { wikipedia: 'es:Micenas' }, town: 'Άργος' }),
    place('n2', 'Φαρμακείο Παπαδόπουλος', [22.801, 37.5681], 'amenity:pharmacy'), place('n3', 'Φαρμακείο Γεωργίου', [22.8011, 37.5682], 'amenity:pharmacy'),
    place('n4', '東大寺', [22.81, 37.57], 'amenity:restaurant'),
  ];
  writePack(f, { cc: 'GR', name: 'Grecia', version: '2026-12-24', data: { osm: '2026-12-22' }, places: greek, munis: [], license: 'ODbL' });
  const gr = new AtlasSet(async (cc) => (cc === 'GR' ? { cc, ver: '2026-12-24', file: new AtlasFile(fromBuffer(new Uint8Array(fs.readFileSync(f)))) } : null));
  const ask = async (q: string, get: Env['get'] = async () => ({ features: [] })) => (await runSearch(env({ atlas: gr, get }), q, { near: NAFPLIO, deep: true })).hits;
  for (const q of ['Μυκήνες', 'ΜΥΚΗΝΕΣ', 'Mykines', 'Micenas', 'Mycenae']) {
    const [h] = await ask(q);
    assert.deepEqual([h?.name, h?.local, h?.quality], ['Micenas', 'Μυκήνες', 'exact'], q); assert.equal(h.as, q === 'Mycenae' ? 'Mycenae' : undefined, q);
  }
  // Lo que traiga el buscador público con el nombre del cartel es el mismo sitio, no otro
  const photon = { features: [{ geometry: { type: 'Point', coordinates: [22.7562, 37.7306] }, properties: { osm_type: 'W', osm_id: 77, osm_key: 'tourism', osm_value: 'attraction', name: 'Μυκήνες', countrycode: 'GR' } }] };
  const both = await ask('Micenas', (async (u: string) => (/photon/.test(u) ? photon : { features: [] })) as Env['get']);
  assert.deepEqual(both.filter((h) => dist(h.at, MYC) < 500).map((h) => h.name), ['Micenas']);
  // La ficha completa se queda con el nombre que se ha tocado
  const [h] = await ask('Μυκήνες'), full = await gr.full(h);
  assert.deepEqual([full?.name, full?.local, full?.osm], ['Micenas', 'Μυκήνες', 'n1']);
  assert.equal((await gr.at('Μυκήνες', MYC, ['turismo']))?.name, 'Micenas', 'al tocar su nombre en el mapa');
  // Sin otro nombre, se deja el del cartel: ni se traduce ni se inventa
  const [a, b] = await ask('φαρμακειο γεωργιου'); assert.equal(a.name, 'Φαρμακείο Γεωργίου'); assert.equal(a.local, undefined); assert.notEqual(b?.quality, 'exact');
  assert.equal((await ask('東大寺'))[0]?.name, '東大寺');
});

test('en qué país está cada sitio: lo que cruza el antimeridiano no da la vuelta al mundo', () => {
  // Rusia y Fiyi llegan a los 180°: con su borde escrito como -180, el norte de Noruega salía ruso y Queensland, de Fiyi
  for (const [cc, l] of Object.entries({
    NO: [[14.57, 68.15], [18.95, 69.65], [23.68, 70.66]], SE: [[20.22, 67.86], [18.82, 68.35]], FI: [[25.73, 66.5], [27.02, 69.91]], IS: [[-18.09, 65.68], [-21.94, 64.15]], CA: [[-135.05, 67.44], [-68.52, 63.75]],
    US: [[-149.9, 61.22], [-151.7, 66.56], [-156.79, 71.29]], GL: [[-51.1, 69.22]], AU: [[145.77, -16.92], [146.82, -19.26]], PE: [[-71.54, -16.41]], MG: [[47.52, -18.88]], ZW: [[31.05, -17.83]], RU: [[37.62, 55.75], [177.5, 64.73], [-172.5, 66]], FJ: [[177.44, -17.76], [179.35, -16.6]],
  })) for (const p of l) assert.equal(countriesNear(p as LngLat, 3000)[0], cc, `${cc} ${p}`);
  assert.deepEqual(countriesNear([14.57, 68.15], 25000), ['NO']);
});

test('islas pequeñas, Ceuta, Melilla y otros territorios separados: también tienen país y lugares', async () => {
  assert.deepEqual(['Hong Kong', 'Macao', 'Birmania', 'Myanmar', 'Tokelau', 'Reunión'].map(countryNamed), ['HK', 'MO', 'MM', 'MM', 'TK', 'RE']); assert.equal(countryName('HK'), 'Hong Kong'); assert.ok(countryBox('TK'));
  // Los atolones no están ni en los contornos ni entre los municipios: salen de las zonas de mapa publicadas. Y Crimea va donde están sus datos
  for (const [n, cc, p] of [['Majuro', 'MH', [171.38, 7.1]], ['Pukapuka', 'CK', [-165.84, -10.88]], ['Isla de Navidad', 'AU', [105.61, -10.5]], ['Simferópol', 'UA', [34.1, 44.95]], ['Sebastopol', 'UA', [33.52, 44.6]], ['Rostov del Don', 'RU', [39.7, 47.23]]] as [string, string, LngLat][]) assert.equal(countriesAround(p, 3000)[0], cc, n);
  for (const [n, cc, p] of [['Ceuta', 'ES', [-5.3162, 35.8883]], ['Melilla', 'ES', [-2.9385, 35.2923]], ['Llívia', 'ES', [1.9803, 42.4648]], ['Büsingen', 'DE', [8.69, 47.697]], ['Capri', 'IT', [14.2432, 40.5508]], ['Lampedusa', 'IT', [12.606, 35.502]], ['Sérifos', 'GR', [24.505, 37.155]], ['Kastellorizo', 'GR', [29.5925, 36.149]], ['Isla Mujeres', 'MX', [-86.7306, 21.2325]], ['Cayo Hueso', 'US', [-81.7836, 24.5551]], ['Naoshima', 'JP', [133.995, 34.459]]] as [string, string, LngLat][]) assert.equal(countryAt(p), cc, n);
  // Lo de al lado no cambia
  for (const [cc, p] of [['MA', [-2.93, 35.17]], ['MA', [-5.37, 35.57]], ['FR', [2.03, 42.5]], ['CH', [8.64, 47.7]], ['TR', [29.64, 36.21]]] as [string, LngLat][]) assert.equal(countryAt(p), cc);
  assert.equal(countriesNear([-2.9385, 35.2923], 3000)[0], 'ES'); assert.ok(countriesNear([-2.9385, 35.2923], 3000).includes('MA'));
  // Una isla que nadie trae, o el mar: el país más cercano
  assert.equal(countryAt([-0.4806, 38.166]), null); assert.deepEqual(countriesAround([-0.4806, 38.166], 3000), ['ES']); assert.equal(countriesAround([25.81, 37.1], 3000)[0], 'GR'); assert.equal(whereOf([-0.4806, 38.166]).cc, 'ES');
  assert.deepEqual(countriesAround([-30, 30], 3000), [], 'en mitad del Atlántico, ninguno');
  // Sin paquete de su país se miran los más cercanos; si no se ha podido leer, no: lo de otro país no lo sustituye
  const asked: string[] = [], only = (fail: boolean) => new AtlasSet(async (cc) => { asked.push(cc); if (fail) throw new Error('sin red'); return cc === 'ES' ? { cc, ver: '2026-12-23', file: new AtlasFile(src) } : null; });
  assert.deepEqual((await only(false).packs(['PT'], undefined, [-7.5, 41])).packs.map((k) => k.cc), ['ES']); assert.ok(asked.includes('ES'));
  asked.length = 0; assert.equal((await only(true).packs(['PT'], undefined, [-7.5, 41])).packs.length, 0); assert.deepEqual(asked, ['PT']);
});


test('hospitales, policía, bomberos y estaciones se reconocen por su nombre en todos los países publicados', () => {
  const app = appCategoryOfPlace, L: Record<string, [string, string[]]> = {
    hospital: ['hospital', ['Landspítali', 'Sjúkrahúsið á Akureyri', 'RSUD Kota Bogor', 'Bệnh viện Bạch Mai', 'مستشفي الجامعة', 'თბილისის საავადმყოფო', 'Kauno ligoninė', 'Isptar'.replace('Isptar', 'Sptar Mater Dei')]],
    fire: ['fire_station', ['Tuletõrje depoo', 'Ugunsdzēsības depo', 'Priešgaisrinė gelbėjimo tarnyba', 'Slökkvilið Akureyrar', 'Balai Bomba dan Penyelamat', 'İtfaiye Müdürlüğü', 'สถานีดับเพลิงบางรัก', 'الحماية المدنية', 'כיבוי אש', 'სახანძრო სამსახური']],
    police: ['police_station', ['Põhja prefektuuri politseijaoskond', 'Helsingin poliisilaitos', 'Poliția Sector 1', 'Lögreglustöðin', 'Il-Pulizija', 'Công an phường 5', 'สถานีตำรวจนครบาล', 'პოლიციის განყოფილება', '交番', 'İlçe Emniyet Müdürlüğü']],
    train: ['train_station', ['Tartu raudteejaam', 'Oslo sentralstasjon', 'Cēsu stacija', 'Kauno geležinkelio stotis', 'Debrecen vasútállomás', 'Stasiun Gambir', 'Ga Hà Nội', 'Haydarpaşa İstasyonu', 'ბათუმის სადგური']],
    bus: ['bus_station', ['Tallinna bussijaam', 'Rīgas autoosta', 'Vilniaus autobusų stotis', 'Autobusová stanica Nivy', 'Bến xe Miền Đông', 'バスセンター']],
    airport: ['airport', ['Akureyrarflugvöllur', 'תל אביב שדה תעופה', 'თბილისის აეროპორტი']],
    post: ['post_office', ['Latvijas Pasts', 'Lietuvos paštas', 'PTT Merkez', 'Bưu điện Thành phố', 'Kantor Pos Besar', 'Pósturinn', 'საქართველოს ფოსტა']],
  };
  for (const [want, [cat, names]] of Object.entries(L)) for (const n of names) assert.equal(app(cat, n), want, n);
  // Y lo que no lo es sigue sin serlo
  for (const [c, n] of [['police_station', 'Comunidad Ganadera'], ['train_station', 'Gasolinera Repsol'], ['bus_station', 'Autocares Torres'], ['post_office', 'Regalos Marta'], ['fire_station', 'Extintores Castilla'], ['train_station', 'Agencia Viajes Gala']]) assert.ok(!['police', 'train', 'bus', 'post', 'fire'].includes(app(c, n) ?? ''), n);
});

test('región: cada país la llama a su manera, y un nombre que no se puede leer se calla', () => {
  assert.deepEqual([regionName('León', 'ES'), regionName(undefined, 'ES'), regionName('Toscana', 'IT'), regionName('Provincia de Cuneo', 'IT'), regionName('Distrito de Braga', 'PT'), regionName('Baviera', 'DE'), regionName('Κρήτης', 'GR'), isProvince('GR'), isProvince()],
    ['la provincia de León', 'la provincia', 'la provincia de Toscana', 'la provincia de Cuneo', 'el distrito de Braga', 'la región de Baviera', 'la región', false, true]);
});

test('un registro que tarda en dar de baja suma indicios, pero no confirma ni reabre nada', () => {
  const at = (m: number): LngLat => [LEON[0] + m / 82000, LEON[1]], reg = (o = {}) => ({ src: SRC.otras, conf: 0.35, date: 202612, ...o });
  const one = (o: Work[], v: Work[], regs: Work[]) => fuse(o, v, [], [], 202612, regs).places.map((p): [string, string, number] => [p.name, p.state, p.q]);
  // Solo consta ahí: se encuentra por su nombre, pero no se mezcla con lo comprobado
  const [[name, state, q]] = one([], [], [W('s1', "Lion Crep'", at(0), 'amenity:restaurant', reg())]); assert.deepEqual([name, state], ["Lion Crep'", 'unico']); assert.ok(q < 40, String(q));
  assert.ok(isWeak(toPlace({ ...fuse([], [], [], [], 202612, [W('s1', "Lion Crep'", at(0), 'amenity:restaurant', reg())]).places[0] }, 'FR', '1')));
  // Con otra fuente vieja sube la confianza, y sigue sin estar confirmado
  const alone = one([], [W('g1', 'Chez Paul', at(0), 'restaurant', { src: SRC.meta, conf: 0.8, date: 202401 })], [])[0], both = one([], [W('g1', 'Chez Paul', at(0), 'restaurant', { src: SRC.meta, conf: 0.8, date: 202401 })], [W('s1', 'Chez Paul', at(12), 'amenity:restaurant', reg())])[0];
  assert.equal(both[1], 'unico'); assert.ok(both[2] > alone[2], `${both[2]} > ${alone[2]}`);
  // Lo que OpenStreetMap da por cerrado sigue cerrado
  const shut = fuse([], [W('g1', 'Bar Uno', at(0), 'bar', { src: SRC.meta, conf: 0.8, closed: 'cerrado' })], [], [], 202612, [W('s1', 'Bar Uno', at(5), 'amenity:bar', reg())]).places; assert.deepEqual(shut.map((p) => p.state), ['cerrado']);
});

test('el pueblo que dice un registro: igual, abreviado, con el artículo detrás o apuntado dos veces; si puede ser más de uno, ninguno', () => {
  const v = (id: string, name: string, at: LngLat, cat = 'place:village', x = {}) => W(id, name, at, cat, { town: 'Santa Colomba de Curueño', ...x });
  const find = villages([
    v('v1', 'Santa Colomba de Curueño', [-5.4127, 42.7513], 'place:village', { tags: { population: '120' } }), v('v2', 'Barrillos de Curueño', [-5.3841, 42.7302], 'place:hamlet'), v('v3', 'Barrio de Nuestra Señora', [-5.3776, 42.7078]),
    v('v4', 'La Mata de Curueño', [-5.40, 42.77]), v('v5', 'La Mata de Curueño', [-5.4001, 42.7702], 'place:locality'), v('v6', 'El Soto de Arriba', [-5.35, 42.70], 'place:locality'), v('v7', 'El Soto de Abajo', [-5.33, 42.68], 'place:locality'),
    W('x1', 'Barrillos', [-4.9, 42.9], 'place:hamlet', { town: 'Boñar' }), W('x2', 'Barrillos', [-5.384, 42.73], 'amenity:bar', { town: 'Santa Colomba de Curueño' }),
  ]);
  const of = (nuc?: string, town = 'Santa Colomba de Curueño') => find({ ...W('r', 'Bar', [0, 0], 'amenity:bar', { town }), nuc } as Loose)?.name ?? null;
  assert.equal(of('Barrillos'), 'Barrillos de Curueño'); assert.equal(of('Barrio De Nuestra Señora'), 'Barrio de Nuestra Señora');
  assert.equal(of('Mata De Curueño (La)'), 'La Mata de Curueño', 'dos veces apuntado es uno'); assert.equal(of('Barrillos', 'Boñar'), 'Barrillos', 'el de su municipio');
  assert.equal(of('Soto'), null, 'el de Arriba o el de Abajo: no se sabe'); assert.equal(of('Villarrasil'), null); assert.equal(of(), 'Santa Colomba de Curueño', 'sin pueblo, la capital del municipio');
});

test('lo que consta en un registro sin posición y no se conoce: en su portal, en su calle o en su pueblo, y dicho; nunca dos veces', () => {
  const l = [W('n1', 'Bar Uno', [-5.4, 42.73], 'amenity:bar', { town: 'Santa Colomba' }), W('n2', 'Casa Pepe', [-5.41, 42.74], 'amenity:restaurant', { town: 'Santa Colomba' })]; for (const p of l) p.groups = new Set(['osm']);
  const reg = (id: string, name: string, x: Partial<Loose>): Loose => ({ ...W(id, name, [0, 0], 'amenity:bar', { town: 'Santa Colomba' }), at: undefined as never, ...x });
  const towns = (o: Loose) => (o.nuc === 'Barrillos' ? { at: [-5.39, 42.72] as [number, number], people: 60 } : o.nuc === 'León' ? { at: [-5.57, 42.6] as [number, number], people: 120000 } : null);
  const r = placeLoose(l, [
    reg('r1', 'BAR ACARI', { cerca: { at: [-5.401, 42.735], p: 'portal' } }), reg('r2', 'BAR UNO', { cerca: { at: [-5.4003, 42.7302], p: 'portal' }, phone: '+34987000001' }), reg('r3', 'BAR LA PEÑA', { cerca: { at: [-5.40002, 42.73003], p: 'portal' } }),
    reg('r4', 'El Gato Negro', { nuc: 'Barrillos', addr: 'Calle Real, S/N' }), reg('r5', 'Bar Central', { nuc: 'León' }), reg('r6', 'Bar Seis', { cerca: { at: [-5.42, 42.75], p: 'calle' } }),
  ], 202612, towns);
  assert.deepEqual(r.puestos.map((p) => [p.name, p.tags!['atajo:pos']]), [['BAR ACARI', 'portal'], ['El Gato Negro', 'pueblo'], ['Bar Seis', 'calle']]);
  assert.equal(l[0].phone, '+34987000001', 'el que ya estaba gana el teléfono'); assert.equal(r.repetidos, 2, 'el mismo bar, y otro del mismo oficio en su misma puerta'); assert.equal(r.sinSitio, 1, 'el centro de una ciudad no es una ubicación');
  assert.equal(r.puestos[1].addr, 'Calle Real, S/N, Barrillos'); assert.ok(r.puestos.every((p) => p.state !== 'confirmado' && p.q < 60), 'un registro solo no confirma que siga abierto');
});
