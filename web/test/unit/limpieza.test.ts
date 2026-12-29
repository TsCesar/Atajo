import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addWikidata, offEarth, onGround, door, freeArticles, ownArticle, townNames, uniteSights, uniteTwins, type Work } from '../../../tools/atlas/fusion.ts';
import { cut, address, quiet, clean, nameSays, photoName, tidy } from '../../../tools/atlas/limpieza.ts';
import { SRC } from '../../src/atlas/format.ts';
import { CATEGORIES } from '../../src/api/overpass.ts';
import { categoryTest } from '../../src/atlas/kinds.ts';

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

test('un monte de la Luna no está en Teruel, ni el de Marte en el Pacífico', () => {
  const list = [{ q: 'Q500746', x: -0.92, y: 40.72, n: ['Mons Piton', 'Mont Piton'] }, { q: 'Q520', x: 226.2, y: 18.65, n: ['Monte Olimpo', 'Olympus Mons'] }];
  const luna = place('Mons Piton', 'natural:peak', { id: 'q500746', wd: 'Q500746', src: SRC.wikidata, at: [-0.92, 40.72], imp: 0.55 }), copia = place('Mons Piton', 'mountain', { at: [-1.1, 40.6] });
  // Lo que se llama igual en la Tierra se queda: el monte de Chipre, un bar y la maqueta de un sistema solar
  const chipre = place('Monte Olimpo', 'natural:peak', { wd: 'Q212', src: SRC.wikidata, at: [32.86, 34.94], imp: 0.6 }), bar = place('Mons Piton', 'bar', { at: [-1.1, 40.6] }), lejos = place('Mons Piton', 'mountain', { at: [5.1, 45.6] });
  const maqueta = place('Olympus Mons', 'tourism:artwork', { wd: 'Q520', src: SRC.osm | SRC.wikidata, at: [-3.7, 40.4], imp: 0.93, tags: { image: 'Marte.jpg', wikipedia: 'es:Monte Olimpo (Marte)', visita: 'naturaleza', operator: 'Ayuntamiento' } });
  assert.deepEqual([...offEarth([luna, copia, chipre, bar, lejos, maqueta], list)], [luna, copia]);
  assert.deepEqual([maqueta.wd, maqueta.imp, maqueta.tags], [undefined, undefined, { operator: 'Ayuntamiento' }]);
  assert.equal(offEarth([luna, copia], []).size, 0);
});
test('media letra de las que ocupan dos no se queda suelta', () => {
  assert.equal(cut('Bar 𝐁𝐀𝐑', 5), 'Bar '); assert.equal(cut('Bar 𝐁𝐀𝐑', 6), 'Bar 𝐁'); assert.equal(cut('Bar', 9), 'Bar');
  assert.equal(clean('Restaurante \ud835'), 'Restaurante'); assert.equal(clean('El \udc00Rincón 🍕'), 'El Rincón 🍕');
});
test('un nombre que dice que ha cerrado', () => {
  const s = (n: string, c = 'restaurant') => { const x = nameSays(n, c); return [x.name, x.state]; };
  assert.deepEqual(s('The Gas Lamp Lounge (Closed)', 'amenity:bar'), ['The Gas Lamp Lounge', 'cerrado']);
  assert.deepEqual(s('Burton - CLOSED'), ['Burton', 'cerrado']); assert.deepEqual(s('Bodegas Iban - CERRADO'), ['Bodegas Iban', 'cerrado']); assert.deepEqual(s('Boulangerie (fermée)'), ['Boulangerie', 'cerrado']); assert.deepEqual(s('Ταβέρνα Ζορμπάς (κλειστό)'), ['Ταβέρνα Ζορμπάς', 'cerrado']);
  assert.deepEqual(s('Tejidos Jm Rodriguez. Cerrado Por Jubilación'), ['Tejidos Jm Rodriguez', 'cerrado']); assert.deepEqual(s('GESCHLOSSEN - Johanniter-Kita Krümelkiste'), ['Johanniter-Kita Krümelkiste', 'cerrado']);
  assert.deepEqual(s('Kindergarten Wilhelmspflege, geschlossen seit 2025'), ['Kindergarten Wilhelmspflege', 'cerrado']);
  assert.deepEqual(s('El Diez (CERRADO TEMPORALMENTE)'), ['El Diez', 'temporal']); assert.deepEqual(s('GILAUTO (Servicio Oficial cerrado temporalmente)'), ['GILAUTO', 'temporal']);
  assert.deepEqual(s('Factory Colchón - Nos trasladamos a C/Orense 24'), ['Factory Colchón', 'cerrado']); assert.deepEqual(s('Cerrado permanentemente'), ['', 'cerrado']);
  assert.deepEqual(s('Iglesia de San Bartolomé (desaparecida)', 'historic:ruins'), ['Iglesia de San Bartolomé (desaparecida)', 'cerrado']);
  for (const [n, name, st] of [['カルディコーヒーファーム 犬山店【2/26(日)閉店】', 'カルディコーヒーファーム 犬山店', 'cerrado'], ['幡随院長兵衛 閉店', '幡随院長兵衛', 'cerrado'], ['閉店 シャレニーながの東急百貨店', 'シャレニーながの東急百貨店', 'cerrado'], ['浜乃湯(廃業)', '浜乃湯', 'cerrado'], ['TREK Bicycle 大阪なんば（直営店）※3/15で閉店しました', 'TREK Bicycle 大阪なんば（直営店）', 'cerrado'], ['삼성주유소 (휴업중)', '삼성주유소', 'temporal'], ['古民家カフェ はらっぱ 【現在休業期間中】', '古民家カフェ はらっぱ', 'temporal']]) assert.deepEqual(s(n, 'cafe'), [name, st], n);
  // Ni las fincas francesas, ni los topónimos, ni un día de descanso
  for (const [n, c] of [['La Ferme des Chênes', 'cottage'], ['Camping (à la ferme)', 'campground'], ['Cerrada de los Valles', 'place:locality'], ['supersol (Cerrado de Calderón)', 'convenience_store'], ['Bar Pepe (cerrado los lunes)', 'bar'], ['Bridge (closed to the public)', 'historic:bridge'], ['Psychiatric Closed Ward', 'hospital'], ['Cerrado por Derribo', 'bar'], ['Κλειστό Γυμναστήριο Θήβας', 'basketball_court'], ['Δημοτικό Κλειστό Κολυμβητήριο Νέας Ορεστιάδας', 'swimming_pool'], ['休業日カフェ', 'cafe'], ['閉店セール本舗', 'clothing_store'], ['閉院の可能性 フルヤ医院', 'hospital'], ['Colegio Cerrado de Calderón', 'amenity:school']]) assert.equal(nameSays(n, c).state, undefined, n);
});

test('limpiar un lugar: qué se queda, qué se marca y qué sale', () => {
  const c = st(), a = place('Royal Hotel [Closed]', 'tourism:hotel', { q: 75 }); assert.equal(tidy(a, c, 202612), true); assert.deepEqual([a.name, a.state, a.q], ['Royal Hotel', 'cerrado', 38]);
  assert.equal(tidy(place('Rã³tulo No Informado', 'shop:greengrocer'), c, 202612), false); assert.equal(tidy(place('.', 'nail_salon'), c, 202612), false); assert.equal(tidy(place('Cerrado', 'restaurant'), c, 202612), false);
  const g = place('Galería_Nacional_de_Escocia', 'tourism:gallery', { alt: 'National|Scottish_National_Gallery' }); tidy(g, c, 202612); assert.deepEqual([g.name, g.alt], ['Galería Nacional de Escocia', 'National|Scottish National Gallery']);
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

test('direcciones de los registros, como las escribiría una persona', () => {
  for (const [a, b] of [['Calle FUENTE HELECHA S/N', 'Calle Fuente Helecha, s/n'], ['C/ Iglesia, Nº 29', 'Calle Iglesia, 29'], ['C/virgen de la Vega, S/n.', 'Calle Virgen de la Vega, s/n'], ['CALLE AMILCAR BARCA Nº S/N Compl.Dom. SANCTI PETRI-LA BARROSA', 'Calle Amilcar Barca, s/n'],
    ['CALLE RIOS Nº - Calif.Nº 9', 'Calle Rios, 9'], ['AVENIDA DE LA BUHAIRA Nº 4 Pta/Letra 34 Compl.Dom. LOCAL ESQUINA C/BLANCO WHITE', 'Avenida de la Buhaira, 4'], ['Cl San Fernando, 25-b', 'Calle San Fernando, 25-b'], ['Ctra. N-601, Km. 12', 'Carretera N-601, Km. 12'], ['Calle Gran Vía, 28', 'Calle Gran Vía, 28'],
    ['Plaza dos de Mayo, 7', 'Plaza Dos de Mayo, 7'], ['Calle Alfonso XII, 3', 'Calle Alfonso XII, 3'], ['NA, s/n', undefined], ['s/n', undefined]] as const) assert.equal(address(a), b, a);
  for (const [a, b, t] of [['CT DE GOMBRÈN, 20, 20', 'Carretera de Gombrèn, 20', ''], ["CR D'OLOT, 16-20, 16-20", "Carrer d'Olot, 16-20", ''], ['C. de la Pau, 12, Masquefa, 12', 'Carrer de la Pau, 12', 'Masquefa'], ['C. Riu Guadalquivir, 1-13, Prat de Llobregat, el, 1-13', 'Carrer Riu Guadalquivir, 1-13', ''],
    ['Urb. Riu-Club, Riudecols, Riudecols', 'Urb. Riu-Club', 'Riudecols'], ['Camí dels Bombers, s/n (al costat de la Depuradora), s/n', 'Camí dels Bombers, s/n', ''], ["Av Portal de L'àngel, 38", "Avinguda Portal de l'Àngel, 38", ''], ['Pg Gràcia, 17', 'Passeig Gràcia, 17', '']] as const) assert.equal(address(a, true, t), b, a);
});
test('nombres escritos a gritos', () => {
  for (const [a, b] of [['PISTA POLIESPORTIVA LA PAU', 'Pista Poliesportiva la Pau'], ["PORT DE L'AMPOLLA", "Port de l'Ampolla"], ['CAP DR. JOSEP TORNER', 'CAP Dr. Josep Torner'], ['BIBLIOTECA I AULA ANTONI JONCH', 'Biblioteca i Aula Antoni Jonch'], ['INSTITUT JAUME I', 'Institut Jaume I'], ['ZINEMA7 HOTEL', 'ZINEMA7 Hotel'], ['MUSAC', 'MUSAC'], ['Bar MAMBO', 'Bar MAMBO']] as const) assert.equal(quiet(a), b, a);
});

test('en Colombia la droguería es la farmacia; en España, no', () => {
  const st = { textos: 0, sinNombre: 0, cierres: 0, temporales: 0 }, pharmacy = categoryTest(CATEGORIES.find((c) => c.id === 'pharmacy')!), of = (cc: string, name: string) => { const p = place(name, 'pharmacy'); tidy(p, st, 202612, cc); return pharmacy(p) ? 'pharmacy' : ''; };
  for (const n of ['Droguería La Rebaja', 'DROGUERIAS CRUZ VERDE', 'Drogas La Economía', 'Farmatodo']) assert.equal(of('CO', n), 'pharmacy', n);
  assert.notEqual(of('ES', 'Droguería Alonso'), 'pharmacy'); assert.equal(of('ES', 'Farmacia Alonso'), 'pharmacy');
});

test('el nombre de un negocio del centro no es otro nombre del pueblo', () => {
  const town = place('Funchal', 'place:city', { at: [-16.9087, 32.6496], alt: 'Funchal Ink Tattoo Studio|Funchau|Cidade do Funchal' }), shop = place('Funchal Ink Tattoo Studio', 'tattoo_and_piercing', { at: [-16.9074, 32.6502] }), far = place('Funchau', 'restaurant', { at: [-8.6, 41.1] });
  assert.equal(townNames([town, shop, far]), 1); assert.equal(town.alt, 'Funchau|Cidade do Funchal'); assert.equal(shop.name, 'Funchal Ink Tattoo Studio');
});

test('fotos: el nombre del fichero de Commons, venga como venga; de otra web, ninguna', () => {
  assert.deepEqual([
    'Catedral de León.jpg', 'File:Casa_Botines.JPG', 'https://commons.wikimedia.org/wiki/File:Paxos_mai2017_-_16.jpg', 'https://commons.wikimedia.org/wiki/File:Estaci%C3%B3n_(1).jpg?uselang=es', 'https://upload.wikimedia.org/wikipedia/commons/8/86/Fond.Beyeler_Calder2.JPG',
    'http://upload.wikimedia.org/wikipedia/commons/thumb/a/af/Bad_S%C3%A4ckingen.jpg/640px-Bad_S%C3%A4ckingen.jpg', 'https://commons.wikimedia.org/wiki/Special:FilePath/Faro.png', 'https://commons.wikimedia.org/wiki/Category:Brussels', 'https://nl.wikipedia.org/wiki/Grote_Markt_(Brussel)#/media/Bestand:Grand-Place.jpg', 'https://photos.app.goo.gl/XzNe', 'File:Escudo.svg', ''].map((x) => photoName(x)),
    ['Catedral de León.jpg', 'Casa Botines.JPG', 'Paxos mai2017 - 16.jpg', 'Estación (1).jpg', 'Fond.Beyeler Calder2.JPG', 'Bad Säckingen.jpg', 'Faro.png', undefined, undefined, undefined, undefined, undefined]);
  const st = { textos: 0, sinNombre: 0, cierres: 0, temporales: 0 }, a = place('Fuente', 'amenity:fountain', { tags: { wikimedia_commons: 'File:Fuente de Neptuno.jpg' } }), b = place('Bar', 'amenity:bar', { tags: { image: 'https://photos.app.goo.gl/XzNe' } });
  tidy(a, st, 202612); tidy(b, st, 202612);
  assert.deepEqual([a.tags!.image, b.tags!.image], ['Fuente de Neptuno.jpg', undefined]);
});

test('la fama de un monumento es suya, y no de una atracción que tiene dentro', () => {
  const walk = place('CN Tower Edge Walk', 'tourism:attraction', { at: [-79.38712, 43.6425], wd: 'Q134883', imp: 0.91, alt: 'Torre CN|CN Tower', tags: { image: 'CN Tower.jpg' } }), tower = place('CN Tower', 'tourism:attraction', { at: [-79.38709, 43.64259], wd: 'Q134883', imp: 0.1 });
  addWikidata([walk, tower], [{ q: 'Q134883', l: 80, x: -79.38715, y: 43.64275, n: 'Torre CN', alt: ['Torre Nacional de Canadá', 'CN Tower'], img: 'CN Tower.jpg', a: 'es:CN Tower', k: 'mirador', c: 'tourism:viewpoint' }]);
  assert.ok(tower.imp! > 0.85 && walk.imp! <= 0.12); assert.deepEqual([tower.tags!.image, walk.tags!.image, walk.alt], ['CN Tower.jpg', undefined, undefined]); assert.match(tower.alt!, /Torre CN/);
});

test('un artículo de Wikidata es del sitio del que habla, no del negocio que toma su nombre', () => {
  const is = (name: string, cat: string, names: string[], town = '') => ownArticle(place(name, cat, { town }), names);
  assert.deepEqual([
    is('63 Wall Street Apartments', 'historic_site', ['Wall Street']), is('Life Time One Wall Street', 'sport_league', ['One Wall Street', '1 Wall Street']), is('Personal Trainer Saint-tropez', 'fitness_trainer', ['Saint-Tropez']), is('Anoeta', 'tourism:hotel', ['Estación de Anoeta']), is('71 Rue Lepic', 'historic_site', ['Rue Lepic'])],
    [false, false, false, false, false]);
  assert.deepEqual([
    is('Catedral de León', 'amenity:place_of_worship', ['Catedral de Santa María de Regla', 'Catedral de León']), is('Hacienda Montenmedio', 'tourism:hotel', ['Hotel Hacienda Montenmedio']), is('Castelo de São Jorge', 'castle', ['Castelo de São Jorge (Lisboa)'], 'Lisboa'), is('Wembley Stadium', 'stadium_arena', ['Wembley Stadium'])],
    [true, true, true, true]);
  // Lo que ya venía mal pegado se suelta: el gimnasio sigue siendo un gimnasio, y la torre tiene su ficha
  const gym = place('Metropolitan Torre de Cristal', 'gym', { src: SRC.meta | SRC.wikidata, wd: 'Q1137166', imp: 0.7, alt: 'Torre de Cristal', phone: '+34910000000', tags: { visita: 'otro', image: 'Torre de Cristal.jpg', wikipedia: 'es:Torre de Cristal', description: 'rascacielos de Madrid' } });
  const battle = place('Battle of Naseby', 'historic_site', { src: SRC.meta | SRC.wikidata, wd: 'Q1', imp: 0.7, tags: { visita: 'historia', wikipedia: 'es:Batalla de Naseby' } }), l: Work[] = [gym, battle];
  assert.deepEqual(freeArticles(l), { sueltos: 1, propios: 1 });
  // El artículo de un pueblo no es de su biblioteca, aunque lo diga OpenStreetMap; el de un hotel con otro nombre, si lo puso alguien, se respeta
  const lib = place('Gemeindebibliothek Cham', 'amenity:library', { src: SRC.osm | SRC.wikidata, wd: 'Q69235', imp: 0.8, alt: 'Cham', tags: { visita: 'otro', wikipedia: 'es:Cham (Zug)', description: 'ciudad y comuna suiza', heritage: 'si' } }), ritz = place('Mandarin Oriental', 'tourism:hotel', { src: SRC.osm | SRC.wikidata, wd: 'Q2', imp: 0.6, tags: { visita: 'otro', wikipedia: 'es:Hotel Ritz (Madrid)', description: 'hotel de Madrid' } });
  assert.equal(freeArticles([lib, ritz]).sueltos, 1); assert.deepEqual([lib.imp, ritz.imp], [undefined, 0.6]);
  assert.deepEqual([gym.wd, gym.imp, gym.tags, gym.alt, gym.src, gym.phone], [undefined, undefined, undefined, undefined, SRC.meta, '+34910000000']);
  assert.deepEqual([l[2].id, l[2].name, l[2].imp, l[2].tags!.image, l[2].src], ['q1137166', 'Torre de Cristal', 0.7, 'Torre de Cristal.jpg', SRC.wikidata]); assert.equal(battle.wd, 'Q1');
});

test('un parque empresarial no es un parque', () => {
  const park = categoryTest(CATEGORIES.find((c) => c.id === 'park')!), estate = categoryTest(CATEGORIES.find((c) => c.id === 'industrial')!);
  assert.deepEqual(['business_park', 'industrial_park', 'park', 'dog_park'].map((c) => [park(place('X', c)), estate(place('X', c))]), [[false, true], [false, true], [true, false], [true, false]]);
});

test('una estación de tren con código de aeropuerto sigue siendo una estación', () => {
  const r = { q: 'Q1', l: 70, x: 6.9589, y: 50.9431, n: 'Estación Central de Colonia', d: 'estación de ferrocarril en Colonia, Alemania', alt: ['QKL airport', 'Aeropuerto QKL', 'Aeropuerto de Colonia', 'Köln Hauptbahnhof'], k: 'transporte', c: 'aeroway:aerodrome', iata: 'QKL' };
  const x = onGround(r); assert.deepEqual([x.c, x.iata, x.alt], ['railway:station', undefined, ['Köln Hauptbahnhof']]);
  assert.equal(onGround({ ...r, n: 'Piccadilly Gardens bus station', d: undefined }).c, 'amenity:bus_station');
  for (const n of ['Estación Aérea Naval Oceana', 'Cape Canaveral Space Force Station Skid Strip', 'Aeropuerto de Colonia/Bonn', 'Naval Station Norfolk Chambers Field']) assert.equal(onGround({ ...r, n, d: undefined }).c, 'aeroway:aerodrome', n);
});
