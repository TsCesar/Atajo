import assert from 'node:assert/strict';
import { test } from 'node:test';
import { door, uniteSights, uniteTwins, type Work } from '../../../tools/atlas/fusion.ts';
import { clean, nameSays, tidy } from '../../../tools/atlas/limpieza.ts';
import { SRC } from '../../src/atlas/format.ts';

const st = () => ({ textos: 0, sinNombre: 0, cierres: 0, temporales: 0 });
const place = (name: string, cat = 'restaurant', o: Partial<Work> = {}): Work => ({ id: name, name, at: [-5.57, 42.6], cat, q: 80, state: 'unico', date: 202611, src: SRC.meta, ...o });

test('textos: códigos de página web, alfabetos mal leídos y letras de fantasía', () => {
  assert.equal(clean('Situado en Le&oacute;n, una de las obras de Gaud&iacute; fuera de Catalu&ntilde;a.&nbsp;'), 'Situado en León, una de las obras de Gaudí fuera de Cataluña.');
  assert.equal(clean('Priego de CÃƒÂ³rdoba'), 'Priego de Córdoba'); assert.equal(clean('Rã³tulo'), 'Rótulo'); assert.equal(clean('GÃ¼stelitzer StraÃŸe 20'), 'Güstelitzer Straße 20');
  assert.equal(clean('rue Ch\\u00e2teau d\'Eau'), "rue Château d'Eau"); assert.equal(clean('Bar\\u002FBodega'), 'Bar/Bodega');
  assert.equal(clean('𝐁𝐀𝐌𝐁𝐎𝐎 𝐓𝐇𝐀𝐈'), 'BAMBOO THAI'); assert.equal(clean('Escuela<br>y capilla'), 'Escuela y capilla');
  // Lo que ya está bien no se toca
  for (const x of ['São Pedro', 'Constituição', 'Ãngel', 'Peña «El Ñandú»', 'R&B Bar', 'Łódź', 'カフェ', 'Lavander�a', 'AT&T', '5 < 6']) assert.equal(clean(x), x);
});

test('un nombre que dice que ha cerrado', () => {
  const s = (n: string, c = 'restaurant') => { const x = nameSays(n, c); return [x.name, x.state]; };
  assert.deepEqual(s('The Gas Lamp Lounge (Closed)', 'amenity:bar'), ['The Gas Lamp Lounge', 'cerrado']);
  assert.deepEqual(s('Burton - CLOSED'), ['Burton', 'cerrado']); assert.deepEqual(s('Bodegas Iban - CERRADO'), ['Bodegas Iban', 'cerrado']); assert.deepEqual(s('Boulangerie (fermée)'), ['Boulangerie', 'cerrado']);
  assert.deepEqual(s('Tejidos Jm Rodriguez. Cerrado Por Jubilación'), ['Tejidos Jm Rodriguez', 'cerrado']); assert.deepEqual(s('GESCHLOSSEN - Johanniter-Kita Krümelkiste'), ['Johanniter-Kita Krümelkiste', 'cerrado']);
  assert.deepEqual(s('Kindergarten Wilhelmspflege, geschlossen seit 2025'), ['Kindergarten Wilhelmspflege', 'cerrado']);
  assert.deepEqual(s('El Diez (CERRADO TEMPORALMENTE)'), ['El Diez', 'temporal']); assert.deepEqual(s('GILAUTO (Servicio Oficial cerrado temporalmente)'), ['GILAUTO', 'temporal']);
  assert.deepEqual(s('Factory Colchón - Nos trasladamos a C/Orense 24'), ['Factory Colchón', 'cerrado']); assert.deepEqual(s('Cerrado permanentemente'), ['', 'cerrado']);
  assert.deepEqual(s('Iglesia de San Bartolomé (desaparecida)', 'historic:ruins'), ['Iglesia de San Bartolomé (desaparecida)', 'cerrado']);
  // Ni las fincas francesas, ni los topónimos, ni un día de descanso
  for (const [n, c] of [['La Ferme des Chênes', 'cottage'], ['Camping (à la ferme)', 'campground'], ['Cerrada de los Valles', 'place:locality'], ['supersol (Cerrado de Calderón)', 'convenience_store'], ['Bar Pepe (cerrado los lunes)', 'bar'], ['Bridge (closed to the public)', 'historic:bridge'], ['Psychiatric Closed Ward', 'hospital'], ['Cerrado por Derribo', 'bar'], ['Colegio Cerrado de Calderón', 'amenity:school']]) assert.equal(nameSays(n, c).state, undefined, n);
});

test('limpiar un lugar: qué se queda, qué se marca y qué sale', () => {
  const c = st(), a = place('Royal Hotel [Closed]', 'tourism:hotel', { q: 75 }); assert.equal(tidy(a, c, 202612), true); assert.deepEqual([a.name, a.state, a.q], ['Royal Hotel', 'cerrado', 38]);
  assert.equal(tidy(place('Rã³tulo No Informado', 'shop:greengrocer'), c, 202612), false); assert.equal(tidy(place('.', 'nail_salon'), c, 202612), false); assert.equal(tidy(place('Cerrado', 'restaurant'), c, 202612), false);
  const wc = place('-', 'amenity:toilets', { src: SRC.osm }); assert.equal(tidy(wc, c, 202612), true); assert.equal(wc.name, '');
  const old = place('Filiale München derzeit vorsorglich geschlossen', 'bank', { date: 202009 }); tidy(old, c, 202612); assert.deepEqual([old.name, old.state], ['Filiale München', 'antiguo'], 'lo temporal de hace años es información antigua');
  const two = place('Deutsche Bank', 'amenity:bank', { alt: 'Deutsche Bank - CERRADO', state: 'confirmado' }); tidy(two, c, 202612); assert.deepEqual([two.state, two.alt], ['contradictorio', undefined]);
  const other = place('Prime Care', 'office', { alt: 'Willow Home Care (Closed)|Prime' }); tidy(other, c, 202612); assert.deepEqual([other.state, other.alt], ['unico', 'Prime'], 'el que cerró es el negocio de antes');
  assert.deepEqual([c.sinNombre, c.cierres, c.temporales], [3, 3, 1]);
});

test('el mismo museo con el punto en otro sitio es uno solo, con el horario del registro', () => {
  const osm = place('Casa Botines', 'tourism:museum', { id: 'w1', at: [-5.57074, 42.5984], muni: 1, src: SRC.osm, alt: 'Museo Casa Botines Gaudí|Casa Fernández y Andrés', imp: 0.6, q: 90, state: 'confirmado' });
  const reg = place('Museo Casa Botines Gaudí', 'tourism:museum', { id: 'j1', at: [-5.56757, 42.5968], muni: 1, src: SRC.oficial, hours: 'Mo-Su 11:00-14:00', q: 85, state: 'confirmado' });
  const l = [reg, place('Bar Botines', 'bar', { muni: 1 }), osm]; assert.equal(uniteSights(l), 1);
  assert.deepEqual(l.map((p) => p.id), ['Bar Botines', 'w1']); assert.deepEqual([osm.hours, osm.imp, osm.at[0], !!(osm.src & SRC.oficial)], ['Mo-Su 11:00-14:00', 0.6, -5.57074, true]); assert.ok(osm.q >= 98);
  // Tres con el mismo nombre, dos fichas del mapa, dos Wikidata distintas u otro municipio: no se tocan
  const hut = (id: string, o: Partial<Work> = {}) => place('Barraca de Pedra Seca', 'historic:ruins', { id, muni: 2, src: SRC.osm, ...o });
  assert.equal(uniteSights([hut('n1'), hut('n2')]), 0); assert.equal(uniteSights([hut('n1'), hut('q2', { src: SRC.wikidata }), hut('g3', { src: SRC.meta })]), 0);
  assert.equal(uniteSights([hut('n1', { wd: 'Q1' }), hut('q2', { src: SRC.wikidata, wd: 'Q2' })]), 0); assert.equal(uniteSights([hut('n1'), hut('q2', { src: SRC.wikidata, muni: 3 })]), 0);
  assert.equal(uniteSights([hut('n1'), hut('q2', { src: SRC.wikidata, wd: 'Q2' })]), 1);
});

test('el mismo negocio dos veces, con el punto en dos sitios, es uno; dos sucursales son dos', () => {
  assert.deepEqual(door('Avenida del Tívoli, 17 local 32'), { st: ['tivoli'], n: '17' }); assert.deepEqual(door('29 Boulevard Diderot'), { st: ['diderot'], n: '29' }); assert.deepEqual(door('Pl. de S. Marcelo, 5, 24002 León')?.n, '5'); assert.equal(door('Calle 12')?.n ?? null, null);
  const b = (id: string, o: Partial<Work> = {}) => place('Autos Toni', 'automotive_repair', { id, muni: 1, ...o }), far = [-5.565, 42.6] as [number, number];
  const n = (...l: Work[]) => uniteTwins(l);
  assert.equal(n(b('a', { addr: 'Calle Carrera 14', q: 33 }), b('b', { addr: 'Calle Carrera, 14', at: far, src: SRC.foursquare })), 1, 'mismo portal');
  assert.equal(n(b('a', { addr: 'Calle Carrera 14', phone: '+34 635 821 270' }), b('b', { addr: 'C. Carrera s/n', phone: '+34635821270', at: far })), 1, 'mismo teléfono y calle');
  assert.equal(n(b('a', { addr: 'Calle Carrera 14', phone: '+34635821270' }), b('b', { addr: 'Avenida del Puerto 3', phone: '+34635821270', at: far })), 0, 'otra calle: puede ser otra sucursal');
  assert.equal(n(b('a', { addr: 'Calle Carrera 14' }), b('b', { addr: 'Calle Carrera, 80', at: far })), 0); assert.equal(n(b('a'), b('b', { at: far })), 0, 'sin dirección ni teléfono no se sabe');
  assert.equal(n(b('a', { addr: 'Calle Carrera 14' }), b('b', { addr: 'Calle Carrera 14', muni: 2, at: far })), 0);
  const school = (id: string, x: number) => place('IES Virgen de Covadonga', 'amenity:school', { id, muni: 1, src: SRC.osm, at: [-5.57 + x, 42.6] });
  assert.equal(n(school('w1', 0), school('w2', 0.001)), 1, 'dos edificios del mismo instituto'); assert.equal(n(school('w1', 0), school('w2', 0.01)), 0);
  const fuel = (id: string, x: number) => place('Área de Gallur', 'amenity:restaurant', { id, muni: 1, src: SRC.osm, at: [-5.57 + x, 42.6] }); assert.equal(n(fuel('w1', 0), fuel('w2', 0.002)), 0, 'a los dos lados de la autovía');
  const l = [b('g1', { addr: 'Calle Carrera 14', q: 60, phone: '+34635821270' }), b('n1', { src: SRC.osm, addr: 'Calle Carrera, 14', at: far, q: 85 })]; uniteTwins(l); assert.deepEqual([l.length, l[0].id, l[0].phone, l[0].state, l[0].q], [1, 'n1', '+34635821270', 'confirmado', 94]);
});
