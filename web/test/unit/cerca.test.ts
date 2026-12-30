/** Lo que enseñó el primer juego precintado de la RC4 al abrirlo: cómo se dicen las ciudades, y qué va antes entre lo cercano y lo lejano. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import type { Place } from '../../src/types.ts';
import { geoOf, muniTails, ranked, type TailPlace } from '../../src/search/engine.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import { parseIntent, settle } from '../../src/search/intent.ts';
import { WorldRegions } from '../../src/search/regions.ts';
import { match, tokens } from '../../src/search/text.ts';
import { AtlasSet } from '../../src/atlas/set.ts';

type P = [number, number];
const json = (f: string) => JSON.parse(fs.readFileSync(new URL(`../../public/${f}`, import.meta.url), 'utf8')), G = new Gazetteer(json('ciudades.json'), new WorldRegions(json('regiones.json')));
const MADRID: P = [-3.7038, 40.4168], PARIS: P = [2.3522, 48.8566], NEAR = (at: P, km: number): P => [at[0] + km / (111.2 * Math.cos((at[1] * Math.PI) / 180)), at[1]];
const place = (name: string, at: P, o: Partial<Place> = {}): Place => ({ id: `${name}@${at.map((x) => x.toFixed(2))}`, name, at, kind: 'Restaurante', icon: 'restaurant', src: ['atlas'], conf: 0.9, ...o });
const ask = (q: string, l: Place[], from: P = MADRID, tail?: TailPlace, address = false) => { const r = ranked(tokens(q), q, [l], from, tail, address); return { first: r.hits[0], sure: r.sure, why: r.why, names: r.hits.map((p) => p.name) }; };
const kind = (q: string) => { const i = settle(parseIntent(q), MADRID, 'ES', geoOf(G)); return [i.kind, i.where && 'name' in i.where ? i.where.name ?? null : null] as const; };

test('las ciudades, como las llama la gente: Castellón, Jerez, Talavera o Santiago', () => {
  const best = (n: string, at: P = MADRID) => G.best(n, at)?.name;
  for (const [n, full] of [['Castellón', 'Castellón de la Plana'], ['Castelló', 'Castellón de la Plana'], ['Jerez', 'Jerez de la Frontera'], ['Talavera', 'Talavera de la Reina'], ['Santiago', 'Santiago de Compostela'], ['Alcalá', 'Alcalá de Henares'], ['Aranda', 'Aranda de Duero']]) assert.equal(best(n), full);
  // Quien se llama justo así y es una ciudad se queda con su nombre; y una palabra corriente no es una ciudad
  assert.equal(best('San Sebastián'), 'San Sebastián'); assert.notEqual(best('Puerto'), 'Puerto de la Cruz'); assert.equal(best('Roma'), 'Roma'); assert.equal(best('Laredo'), 'Laredo'); assert.equal(G.best('Laredo', MADRID)?.cc, 'ES');
  // Desde Chile, Santiago es el de Chile
  assert.equal(G.best('Santiago', [-70.67, -33.45])?.cc, 'CL');
});
test('«en Granada» es la ciudad de aquí, y no el país del Caribe; «en Cuba», el país', () => {
  assert.equal(G.tail('Hospital Real en Granada', MADRID, 'ES')?.town.cc, 'ES'); assert.equal(G.tail('hotel Nacional en Cuba', MADRID, 'ES')?.town.cc, 'CU');
  assert.deepEqual(kind('restaurantes en Granada'), ['category', 'Granada']); assert.deepEqual(kind('hoteles en Talavera'), ['category', 'Talavera de la Reina']);
});
test('el nombre entero de una población no es un tipo de sitio en otra', () => {
  assert.deepEqual(kind('El Barco de Ávila'), ['name', null]); assert.deepEqual(kind('quiero ir a El Barco de Ávila'), ['name', null]); assert.deepEqual(kind('Puerto de la Cruz'), ['name', null]);
  assert.deepEqual(kind('farmacias de Ávila'), ['category', 'Ávila']); assert.deepEqual(kind('veterinario de Mansilla de las Mulas'), ['category', 'Mansilla de las Mulas']);
});
test('una población con una errata, por cualquiera de sus nombres', () => {
  assert.equal(G.like('Llieda', 'ES')[0]?.name, 'Lérida'); assert.deepEqual([G.like('New Orlens', 'ES').length, G.like('New Orlens', 'ES', undefined, 300000)[0]?.cc], [0, 'US']); assert.equal(G.like('Brcelona', 'ES')[0]?.name, 'Barcelona'); assert.ok(muniTails('x', [], null).length === 0);
});

test('lo que hay al lado va antes que lo que se llama igual a cientos de kilómetros', () => {
  const near = place('Hassoun Traiteur', NEAR(PARIS, 6)), far = place('Hassoun', [8.26, 49.96], { kind: 'Concesionario', icon: 'car' });
  assert.equal(ask('hassoun', [far, near], PARIS).first.name, 'Hassoun Traiteur');
  // Lo conocido no se queda atrás por estar lejos
  assert.equal(ask('Alhambra', [place('Alhambra', NEAR(MADRID, 3)), place('Alhambra', [-3.588, 37.176], { kind: 'Palacio', imp: 0.95 })]).first.kind, 'Palacio');
});
test('el único que se llama así, en otro país o a cientos de kilómetros y sin haber dicho dónde: se enseña y no se da por hecho', () => {
  assert.deepEqual([ask('Industry', [place('Industry', [-2.59, 51.47])]).why, ask('Industry', [place('Industry', NEAR(MADRID, 5))]).sure], ['fuera', true]);
  assert.equal(ask('Casa Rufo Llanes', [place('Casa Rufo Llanes', NEAR(MADRID, 320))]).why, 'fuera', 'un negocio a 320 km');
  // Un pueblo de aquí, un sitio conocido o un código postal de un callejero oficial sí
  assert.equal(ask('Villaturiel', [place('Villaturiel', [-5.48, 42.53], { kind: 'Pueblo', icon: 'town' })]).sure, true);
  assert.equal(ask('Alhambra', [place('Alhambra', [-3.588, 37.176], { kind: 'Palacio', imp: 0.95 })]).sure, true);
  assert.equal(ask('BL6 4HQ', [place('BL6 4HQ', [-2.49, 53.56], { kind: 'Lugar', src: ['oficial'] })]).sure, true);
});
test('«estación Osorno», «estación de tren de Santa Lucía»: la de aquí, y no las de una ciudad de Chile o de un país', () => {
  const st = (name: string, at: P, town = '') => place(name, at, { kind: 'Estación de tren', icon: 'rail', address: town });
  const osorno: TailPlace = { name: 'Osorno', at: [-73.136, -40.574], cc: 'CL', town: true, strong: true, r: 6000, said: ['osorno'] };
  const r = ask('estación Osorno', [st('Estación Osorno', [-73.14, -40.57], 'Osorno'), st('Osorno', [-4.357, 42.414], 'Osorno la Mayor')], MADRID, osorno); assert.deepEqual([r.first.at[1], r.sure], [42.414, true]);
  const lc: TailPlace = { name: 'Santa Lucía', at: [-60.98, 13.9], cc: 'LC', town: true, strong: true, wide: true, r: 0, said: ['santa', 'lucia'], inside: (at) => at[0] < -60 && at[0] > -62 };
  const s = ask('estación de tren de Santa Lucía', [st('Venezia Santa Lucia', [12.32, 45.44], 'Venecia'), st('Santa Lucía', [-5.64, 42.875], 'La Pola de Gordón')], MADRID, lc); assert.equal(s.first.name, 'Santa Lucía');
  // La de aquí puede constar con su nombre entero
  const t = ask('estación Osorno', [st('Estación Osorno', [-73.14, -40.57], 'Osorno'), st('Estación de Osorno', [-4.357, 42.414], 'Osorno la Mayor')], MADRID, osorno); assert.deepEqual([t.first.at[1], t.sure], [42.414, true]);
  // Si se ha dicho el país, es allí
  assert.equal(ask('estación Osorno, Chile', [st('Estación Osorno', [-73.14, -40.57], 'Osorno'), st('Osorno', [-4.357, 42.414])], MADRID, { ...osorno, land: true, said: ['osorno', 'chile'] }).first.at[1], -40.57);
});
test('«railway station de Sées», «train station Cuevas»: qué es, en otros idiomas', () => {
  const st = place('Cuevas', NEAR(MADRID, 30), { kind: 'Estación de tren', icon: 'rail' });
  for (const q of ['train station Cuevas', 'railway station Cuevas', 'estación de tren de Cuevas', 'gare Cuevas']) { const r = ask(q, [place('Bar Estación', NEAR(MADRID, 2), { kind: 'Bar' }), st]); assert.deepEqual([r.first.name, r.sure], ['Cuevas', true], q); }
});
test('un monte, una isla o un lago, con la palabra de cada idioma; en el nombre de un hotel es parte del nombre', () => {
  const lake = place('Jamno', [16.1, 54.3], { kind: 'Lago', icon: 'water' });
  for (const q of ['Jezioro Jamno', 'Lago Jamno', 'Lake Jamno']) assert.equal(ask(q, [lake]).first.quality === 'partial', false, q);
  const r = ask('Pan de Azúcar', [place('Hotel Monte Pan de Azúcar', NEAR(MADRID, 2), { kind: 'Hotel', icon: 'lodging' })]); assert.equal(r.sure, false, '«Monte» también es su nombre');
});
test('quien se llama justo así va antes que una errata de algo conocido', () => {
  const airport = place('Aeropuerto Internacional Salgado Filho', [-51.17, -29.99], { kind: 'Aeropuerto', icon: 'airport', imp: 0.7, address: 'Porto Alegre, Brasil' });
  assert.equal(ask('Porto Fino', [airport, place('Porto Fino', [3.12, 42.25])]).first.name, 'Porto Fino');
});
test('el portal 46 de un callejero no se junta con la calle, aunque diga «46 accB»', () => {
  const st = (name: string, km: number, k: string, src: string) => place(name, NEAR([-5.997, 37.389], km), { kind: k, address: 'Sevilla', src: [src] });
  const r = ask('Calle Carlos Cañal 46', [st('Calle Carlos Cañal', 0, 'Calle', 'osm'), st('Calle Carlos Cañal, 46 accB', 0.1, 'Dirección', 'cartociudad')], [-5.99, 37.38], undefined, true); assert.equal(r.first.name, 'Calle Carlos Cañal, 46 accB'); assert.equal(r.sure, true);
});
test('un palacio de aquí al lado que lleva el nombre de un pueblo no está en ese pueblo', () => {
  const tail: TailPlace = { name: 'Castellfort', at: [-0.19, 40.5], cc: 'ES', town: true, r: 5000, said: ['castellfort'] }, V: P = [-0.3763, 39.4699];
  const r = ask('Palau del Marqués de Castellfort', [place('Palacio del Marqués de la Figuera', [-0.34, 40.64], { kind: 'Castillo' }), place('Palacio del Marqués de Castellfort', NEAR(V, 1), { kind: 'Palacio' })], V, tail); assert.equal(r.first.name, 'Palacio del Marqués de Castellfort');
});
test('parecidos: lo lejano que solo coincide en palabras corrientes no se enseña', () => {
  const w = new Map([['gobo', 14], ['health', 4.7], ['clinic', 5]]), at: P = [3.27, 8.97];
  const r = ranked(tokens('Gobo Health Clinic'), 'Gobo Health Clinic', [[place('Lou Ruvo Center for Brain Health', [-115.15, 36.17], { kind: 'Clínica', imp: 0.3 }), place('Kaiama Health Clinic', NEAR(at, 30), { kind: 'Clínica' })]], at, undefined, false, w);
  assert.deepEqual(r.hits.map((p) => p.name), ['Kaiama Health Clinic']); assert.equal(r.sure, false);
});
test('lo que solo se parece cuenta la mitad de lo que dice esa palabra', () => {
  assert.deepEqual(match(tokens('Poal Llieda'), 'Aeropuerto de Yeda').soft, ['llieda']); assert.deepEqual(match(tokens('Poal Lleida'), 'Poal Lleida').soft, []);
});
test('…pero una letra de once no lo hace otro, y si su nombre entero está en lo escrito se enseña aunque esté lejos', () => {
  assert.deepEqual(match(tokens('Conjunto conventual de Novodevichy'), 'Monasterio Novodévichi').soft, []);
  const w = new Map([['fort', 6], ['john', 5], ['north', 5], ['peace', 6], ['regional', 4], ['aeropuerto', 3], ['airport', 3]]), at: P = [-120.74, 56.24], q = 'Fort St John / North Peace Regional Airport';
  const r = ranked(tokens(q), q, [[place('North Peace Regional Airport', at, { kind: 'Aeropuerto', icon: 'airport' }), place('Peace Food Mart', at)]], MADRID, undefined, false, w);
  assert.deepEqual(r.hits.map((p) => p.name), ['North Peace Regional Airport']); assert.equal(r.sure, false);
});
test('una aldea que se llama justo así a siete mil kilómetros no tapa el pueblo de aquí con una errata', () => {
  const padua: P = [11.88, 45.41], town = { kind: 'Pueblo', icon: 'town' };
  const r = ask('Sarmola', [place('Sarmola', [79.19, 30.29], { ...town, kind: 'Aldea' }), place('Sarmeola', NEAR(padua, 5), town)], padua); assert.equal(r.first.name, 'Sarmeola'); assert.equal(r.sure, false);
});
test('nadie lleva esa palabra aunque su trozo del índice esté lleno: se mira donde puede estar bien escrita', async () => {
  const row = (name: string, i: number) => ({ layer: 'turismo', cell: 0, i, name, at: MADRID, cat: 'peak', q: 80, imp: 0.4, state: 'activo', town: 'Madrid' }), asked: boolean[] = [];
  const file = { dir: async () => ({}), byName: async (_: string[], o: { slip?: boolean }) => { asked.push(!!o.slip); return { rows: (o.slip ? ['Abantos', 'Abanto'] : Array.from({ length: 80 }, (_x, i) => `Aabenraa ${i}`)).map((n, i) => row(n, i + (o.slip ? 100 : 0))), complete: true, word: 'aabntos' }; } };
  const l = await new AtlasSet((async () => ({ cc: 'ES', ver: '1', file })) as never).byName(tokens('Aabntos'), { ccs: ['ES'], at: MADRID }); assert.equal(l.places[0]?.name, 'Abantos'); assert.deepEqual(asked, [false, true]);
});
test('juntas o separadas son las mismas palabras: «burgerking», «Porto Fino»', () => {
  for (const [q, n] of [['burgerking', 'Burger King'], ['mediamarkt', 'Media Markt'], ['Porto Fino', 'Portofino'], ['Annamalainagar', 'Annamalai Nagar'], ['Leroy Merlin', 'LeroyMerlin']]) { const m = match(tokens(q), n); assert.deepEqual([m.complete, m.exact, m.fuzzy, m.missing.length], [true, true, false, 0], q); }
  assert.equal(match(tokens('burgerking'), 'Burger King Atocha').exact, false); assert.equal(match(tokens('burgerking'), 'Burger King Atocha').complete, true);
  assert.equal(match(tokens('Sanlucar'), 'San Lucas').complete && match(tokens('Sanlucar'), 'San Lucas').exact, false);
});
test('una palabra a medias no gana a quien se llama justo así, por lejos que esté: «Monte Comán» no es Comanegra', () => {
  const q = 'Monte Comán', t = { ...tokens(q), open: 'coman' };
  const r = ranked(t, q, [[place('Comanegra', [2.5278, 42.3333], { kind: 'Cumbre', icon: 'mountain' }), place('Monte Comán', [-67.8762, -34.5945], { kind: 'Pueblo', icon: 'town' })]], MADRID); assert.equal(r.hits[0].name, 'Monte Comán');
});
test('una errata delante de media ciudad se busca en la ciudad: «Trreblanca, Castelló»', () => {
  const cs: TailPlace = { name: 'Castellón de la Plana', at: [-0.037, 39.986], cc: 'ES', town: true, short: true, strong: true, r: 5000, said: ['castello'] };
  const r = ask('Trreblanca, Castelló', [place('Torreblanca', [0.193, 40.22], { kind: 'Municipio', icon: 'town' }), place('el Castellot de Sant Joan', [1.1605, 41.938], { kind: 'Castillo', alt: ['Castell de Torreblanca'] } as never)], MADRID, cs); assert.equal(r.first.name, 'Torreblanca');
});
test('una población supuesta por media palabra no manda si allí no hay nada así: «Criuelos del Pinar»', () => {
  const rey: TailPlace = { name: 'Pinar del Rey', at: NEAR(MADRID, 7), cc: 'ES', town: true, short: true, strong: true, r: 5000, said: ['pinar'] };
  const r = ask('Criuelos del Pinar', [place('Los Ciruelos', NEAR(MADRID, 24), { kind: 'Paraje' }), place('Ciruelos del Pinar', [-2.2202, 41.0088], { kind: 'Pueblo', icon: 'town' })], MADRID, rey); assert.equal(r.first.name, 'Ciruelos del Pinar'); assert.equal(r.first.away, undefined);
});
test('la que se llama así va antes que la más conocida de por allí: «estación de Pozuelo» no es Atocha', () => {
  const pozuelo: TailPlace = { name: 'Pozuelo de Alarcón', at: [-3.8139, 40.4329], cc: 'ES', town: true, short: true, strong: true, r: 5000, said: ['pozuelo'] }, rail = { kind: 'Estación de tren', icon: 'rail' };
  const r = ask('estación de Pozuelo', [place('Estación de Atocha', [-3.6917, 40.4075], { kind: 'Aeropuerto', icon: 'airport', imp: 0.72, address: 'Madrid, España' }), place('Pozuelo', [-3.8001, 40.4474], { ...rail, address: 'C. de la Estación, Pozuelo de Alarcón' }), place('Aravaca', [-3.7855, 40.4486], rail)], MADRID, pozuelo);
  assert.deepEqual([r.first.name, r.sure], ['Pozuelo', true]);
});
test('con sus signos es otro nombre: «Vășad» es el pueblo rumano y no el Vasad de la India', () => {
  const town = { kind: 'Pueblo', icon: 'town' }, r = ask('Vășad', [place('Vasad', [73.0672, 22.4516], { kind: 'Municipio', icon: 'town', imp: 0.4 }), place('Vășad', [22.2566, 47.5186], town)]); assert.equal(r.first.name, 'Vășad');
  // Si nadie los lleva, da igual; y lo de aquí no pierde porque a su ficha le falten las tildes
  const san = ask('Iglesia de San Julián', [place('Iglesia de San Julian', NEAR(MADRID, 1), { kind: 'Iglesia' }), place('Iglesia de San Julián', NEAR(MADRID, 90), { kind: 'Iglesia' })]); assert.equal(san.first.name, 'Iglesia de San Julian');
  assert.equal(ask('Farmacia Gómez', [place('Farmacia Gomez', NEAR(MADRID, 1), { kind: 'Farmacia' })]).sure, true);
});
test('un famoso de otro continente no tapa el de aquí, que se llama justo así: «Monte Pan de Azúcar» desde Punta Arenas', () => {
  const pa: P = [-71.15, -53.81], hill = { kind: 'Cumbre', icon: 'mountain' }, rio = place('Pan de Azúcar', [-43.1567, -22.9494], { ...hill, imp: 0.85, live: { cc: 'BR', state: 'confirmado', date: 0, src: 0 } as never });
  assert.equal(ask('Monte Pan de Azúcar', [rio, place('Monte Pan de Azúcar', NEAR(pa, 55), hill)], pa).first.name, 'Monte Pan de Azúcar');
  assert.equal(ask('Pan de Azúcar', [rio, place('Cerro Pan de Azúcar', NEAR(pa, 400), hill)], pa).why, 'varios');
  assert.equal(ask('Pan de Azúcar', [rio, place('Bar Pan de Azúcar', NEAR(MADRID, 400), { kind: 'Bar' })]).sure, true);
});
test('lo que dice la dirección no lo mete en la ciudad: el Escorxador Municipal de Foios no es el de Valencia', () => {
  const val: TailPlace = { name: 'Valencia', at: [-0.3763, 39.4699], cc: 'ES', town: true, strong: true, r: 8000, said: ['valencia'] };
  const r = ask('Escorxador Municipal Valencia', [place('Escorxador Municipal', [-0.3588, 39.5403], { kind: 'Edificio', address: 'Carmí de la Lloma, Foios, Comunitat Valenciana' }), place('Escorxador Municipal', [-0.3510, 39.4650], { kind: 'Edificio', address: 'València' })], MADRID, val); assert.deepEqual(r.first.at, [-0.351, 39.465]); assert.equal(r.sure, true);
});
test('no se da por hecho: el artículo que no lleva, el apodo sin más y el que solo contiene el nombre', () => {
  assert.equal(ask('the franklin', [place('Franklin', NEAR(MADRID, 200), { kind: 'Ciudad', icon: 'city', imp: 0.5 })]).sure, false);
  assert.equal(ask('El Escorial', [place('El Escorial', NEAR(MADRID, 45), { kind: 'Municipio', icon: 'town', imp: 0.5 })]).sure, true);
  assert.equal(ask('El Palacio', [place('Estadio Tomás Adolfo Ducó', NEAR(MADRID, 4), { kind: 'Estadio', imp: 0.5, alt: ['El Palacio'] } as never)]).sure, false);
  assert.equal(ask('Hornby', [place('Hornby España', NEAR(MADRID, 28), { kind: 'Juguetería' }), place('Hornby', [172.52, -43.54], { kind: 'Barrio', icon: 'town' })]).why, 'varios');
  assert.equal(ask('Avenidas', [place('Parque de las Avenidas', NEAR(MADRID, 4), { kind: 'Estación de tren', icon: 'rail', imp: 0.4 }), place('Las Avenidas', NEAR(MADRID, 80), { kind: 'Paraje' })]).sure, false);
  // La iglesia de Peñalba de Santiago está en Peñalba de Santiago: es el mismo sitio
  const p: P = [-6.5412, 42.4275]; assert.equal(ask('Peñalba de Santiago', [place('Iglesia de Santiago', NEAR(p, 0.04), { kind: 'Lugar de culto', imp: 0.5, alt: ['Iglesia de Santiago de Peñalba'] } as never), place('Peñalba de Santiago', p, { kind: 'Aldea', icon: 'town' })]).sure, true);
  const ck = { kind: 'Patrimonio protegido', imp: 0.6 }; assert.equal(ask('Centro histórico de Český Krumlov', [place('Centro Histórico de Český Krumlov', [14.3167, 48.8167], ck), place('Centro histórico de Český Krumlov', [14.3136, 48.8116], ck)]).sure, true);
  assert.equal(ask('Bar Trattoria Bocciofila', [place('Bar Trattoria La Bocciofila', NEAR(MADRID, 126), { kind: 'Bar' })]).why, 'fuera');
});
test('un barrio grande de otra ciudad: la dirección dice «Nueva York» y el sitio está en Queens', () => {
  const queens: TailPlace = { name: 'Queens', at: [-73.87, 40.71], cc: 'US', town: true, strong: true, r: 13800, said: ['queens'] };
  const r = ask('The Skillman Queens', [place('The Skillman', [-73.9182, 40.7465], { kind: 'Restaurante', address: 'Skillman Avenue, 45-20, Nueva York' })], MADRID, queens); assert.equal(r.sure, true); assert.equal(r.first.away, undefined);
});
test('una errata con contexto no gana a lo que suena igual, a la palabra a medio escribir ni a lo que conoce todo el mundo', () => {
  // Tercer juego precintado: «caffetin» daba Cofetín y no Cafetín, «el barbap» La Barba, y «Brailia» una tienda de ropa de Madrid
  assert.equal(ask('Caffetin', [place('Cofetín', NEAR(MADRID, 1)), place('Cafetín', NEAR(MADRID, 3))]).first.name, 'Cafetín');
  assert.equal(ask('el barbap', [place('La Barba', NEAR(MADRID, 0.4)), place('El Barbapedana', NEAR(MADRID, 1.5))]).first.name, 'El Barbapedana');
  assert.equal(ask('Brailia', [place('Brasilia', NEAR(MADRID, 0.4), { kind: 'Ropa' }), place('Brasilia', [-47.88, -15.79], { kind: 'Patrimonio protegido', imp: 0.97 })]).first.kind, 'Patrimonio protegido');
  // …pero si aquí no hay nada que encaje sin corregir, sigue siendo lo de aquí al lado; y una palabra corta no es el Titanic
  assert.equal(ask('perfumeria villalun', [place('Perfumería Villalón', NEAR(MADRID, 0.3), { kind: 'Perfumería' }), place('Villalba', [-3.99, 40.63], { kind: 'Municipio', imp: 0.5 })]).first.name, 'Perfumería Villalón');
  assert.equal(ask('coreo', [place('RMS Titanic', [-49.9, 41.7], { kind: 'Yacimiento', imp: 0.95, tags: { alt_name: 'correo' } }), place('Correos', NEAR(MADRID, 0.5), { kind: 'Correos' })]).first.name, 'Correos');
});
