import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cataluna, euskadi, francia, jcyl, madrid } from '../../src/api/events.ts';
import type { AtlasPlace } from '../../src/atlas/format.ts';
import { clip, readPhotos, sectionsOf } from '../../src/explore/media.ts';
import { SECTIONS } from '../../src/explore/sections.ts';
import { legible } from '../../src/atlas/names.ts';
import { dedupe, sightOf, visitKind } from '../../src/explore/sights.ts';

const pl = (cat: string, o: Partial<AtlasPlace> = {}): AtlasPlace => ({ id: 'n1', name: 'X', at: [-5.56, 42.6], cat, q: 80, state: 'confirmado', date: 202612, src: 1, ...o });

test('qué se visita: lo notable sí, lo corriente no', () => {
  assert.equal(visitKind(pl('building:cathedral')), 'religioso');
  assert.equal(visitKind(pl('historic:castle')), 'historia');
  assert.equal(visitKind(pl('tourism:museum')), 'cultura');
  assert.equal(visitKind(pl('place:square')), null, 'una plaza cualquiera no');
  assert.equal(visitKind(pl('place:square', { wd: 'Q1', imp: 0.4 })), 'historia');
  assert.equal(visitKind(pl('leisure:park')), null);
  assert.equal(visitKind(pl('leisure:park', { tags: { wikipedia: 'es:Parque' } })), 'naturaleza');
  assert.equal(visitKind(pl('historic:castle', { state: 'cerrado' })), null, 'lo cerrado no se recomienda');
  assert.equal(visitKind(pl('historic_site', { name: 'El Camino', q: 70, imp: 0.9, tags: { visita: 'naturaleza', description: 'peregrinación al sepulcro del apóstol Santiago el Mayor' } })), null, 'una peregrinación no está en un punto');
  assert.equal(visitKind(pl('historic:heritage', { id: 'q120730', name: 'Prefectura de Kioto', imp: 0.97, tags: { visita: 'otro', heritage: 'unesco', description: 'prefectura de Japón' } })), null, 'una provincia entera no se visita');
  assert.equal(visitKind(pl('historic:building', { name: 'ruta europea E25', imp: 0.7, tags: { visita: 'otro' } })), null, 'una carretera no es un monumento');
  assert.equal(visitKind(pl('amenity:pharmacy')), null);
  // Ni una lengua, ni una región, ni un barco hundido; un barco museo, sí. Y una población, solo si es Patrimonio Mundial
  const wiki = (description: string, o = {}) => visitKind(pl('historic:heritage', { id: 'q1', name: 'X', imp: 0.8, tags: { visita: 'otro', description, ...o } }));
  assert.deepEqual([wiki('lengua eslava de los Balcanes', { heritage: 'si' }), wiki('región de Chile'), wiki('crucero ligero de la Marina Real Australiana'), wiki('municipio de Alemania'), wiki('base aérea de Turquía')], [null, null, null, null, null]);
  assert.deepEqual([wiki('portaaviones de Estados Unidos, hoy museo'), wiki('ciudad de Italia', { heritage: 'unesco' }), wiki('antigua ciudad griega')].map(Boolean), [true, true, true]);
  // La propia ciudad no es un sitio de la ciudad; una ciudad antigua, sí
  assert.equal(visitKind(pl('historic:archaeological_site', { id: 'q16869', name: 'Constantinopla', town: 'Estambul', imp: 1, tags: { visita: 'historia', description: 'capital del Imperio Romano de Oriente' } })), null);
  assert.equal(visitKind(pl('historic:memorial', { name: 'Tiráspol', town: 'Tiráspol', imp: 0.5, tags: { visita: 'otro' } })), null);
  assert.equal(visitKind(pl('historic:archaeological_site', { name: 'Pompeya', town: 'Pompeya', imp: 0.9, tags: { visita: 'historia', heritage: 'unesco' } })), 'historia');
  assert.equal(visitKind(pl('historic:heritage', { id: 'q49335', name: 'Nagarakretagama', imp: 0.65, tags: { visita: 'otro', heritage: 'si', description: 'patrimonio documental inscrito en la Memoria del Mundo' } })), null);
  assert.equal(visitKind(pl('leisure:stadium', { imp: 0.3, tags: { visita: 'ocio' } })), null);
  assert.equal(visitKind(pl('history_museum', { q: 70 })), 'cultura');
  assert.equal(visitKind(pl('history_museum', { q: 20 })), null, 'dato poco fiable');
});

test('ficha de visita: precio, gratis y protección salen de los datos', () => {
  const m = sightOf(pl('tourism:museum', { hours: 'Tu-Su 10:00-14:00', tags: { fee: 'yes', charge: '5 EUR', heritage: 'bic', image: 'M.jpg' }, imp: 0.4 }), 'ES', '2026-12-23')!;
  assert.equal(m.price, 5);
  assert.equal(m.fee, 'de pago');
  assert.equal(m.heritage, 'Bien de Interés Cultural');
  assert.match(m.image!.url, /Special:FilePath\/M\.jpg\?width=500/);
  assert.equal(sightOf(pl('tourism:viewpoint'), 'ES', '')!.fee, 'gratis', 'un mirador es un espacio público');
  assert.equal(sightOf(pl('tourism:viewpoint', { tags: { access: 'private' } }), 'ES', '')!.fee, undefined);
  assert.equal(sightOf(pl('historic:castle'), 'ES', '')!.fee, undefined, 'si no se sabe, no se dice que es gratis');
  assert.equal(sightOf(pl('tourism:artwork', { hours: 'Mo-Su 09:00-21:00', imp: 0.8, tags: { building: 'apartments' } }), 'ES', '')!.fee, undefined, 'la Casa Batlló está etiquetada como obra de arte, y se paga');
});

test('el mismo monumento no sale dos veces', () => {
  const a = sightOf(pl('building:cathedral', { id: 'w1', name: 'Catedral de León', imp: 0.8 }), 'ES', '')!, b = sightOf(pl('tourism:attraction', { id: 'n2', name: 'Catedral de Santa María de León', at: [-5.5601, 42.6001], hours: 'Mo-Su 09:30-18:00' }), 'ES', '')!, c = sightOf(pl('tourism:museum', { id: 'n3', name: 'Museo de León' }), 'ES', '')!;
  const l = dedupe([b, c, a]);
  assert.equal(l.length, 3, 'nombres distintos no se juntan a ciegas');
  const d = dedupe([a, { ...b, name: 'Catedral de León' }, c]);
  assert.equal(d.length, 2);
  assert.equal(d.find((x) => x.name === 'Catedral de León')!.hours, 'Mo-Su 09:30-18:00', 'se queda con el horario del otro');
  // El Paseo del Prado es gratis; el Museo del Prado, no. Uno puede tapar al otro en la lista, pero no prestarle sus datos
  const prado = sightOf(pl('tourism:museum', { id: 'r7', name: 'Museo del Prado', imp: 0.9, tags: { fee: '15€. 2h before closing free.' } }), 'ES', '')!, walk = sightOf(pl('leisure:park', { id: 'w8', name: 'Paseo del Prado', imp: 0.5 }), 'ES', '')!;
  assert.equal(prado.price, 15, 'el precio escrito en «fee» se lee');
  const q = dedupe([{ ...prado, price: undefined, fee: undefined }, walk]).find((x) => x.id.endsWith('r7'))!;
  assert.equal(q.price, undefined); assert.equal(q.fee, undefined);
});

test('secciones: gratis solo lo confirmado, joyas con historia, imprescindibles por importancia', () => {
  const mk = (id: string, importance: number, o = {}) => ({ id, name: id, at: [0, 0] as [number, number], kind: 'historia' as const, importance, sources: ['datos' as const], ...o });
  const l = [mk('A', 0.9), mk('B', 0.3, { heritage: 'Bien de Interés Cultural' }), mk('C', 0.5, { fee: 'gratis' }), mk('D', 0.05)];
  const s = (id: string) => SECTIONS.find((x) => x.id === id)!.pick(l).map((x) => x.id);
  assert.equal(s('imprescindibles')[0], 'A');
  assert.deepEqual(s('gratis'), ['C']);
  assert.deepEqual(s('joyas'), ['B']);
});

test('historia y curiosidades del texto de un artículo', () => {
  const t = `Intro.\n\n== Historia ==\n${'Se levantó en el siglo XIII sobre unas termas romanas. '.repeat(3)}\n\n=== Reformas ===\nOtra cosa.\n\n== Leyendas ==\n${'Cuentan que un topo deshacía la obra por las noches. '.repeat(3)}\n== Referencias ==\nx`;
  const s = sectionsOf(t);
  assert.match(s.historia!, /^Se levantó/);
  assert.match(s.curiosidades!, /topo/);
  assert.equal(sectionsOf('Sin apartados').historia, undefined);
  assert.equal(clip('Una frase. Otra frase larga que no cabe entera aquí.', 20), 'Una frase.');
});

test('fotos: solo licencias libres, con su autor', () => {
  const p = (lic: string, o = {}) => ({ title: 'File:A.jpg', imageinfo: [{ thumburl: 'https://u/t.jpg', url: 'https://u/f.jpg', mime: 'image/jpeg', width: 2000, descriptionurl: 'https://c/A', extmetadata: { LicenseShortName: { value: lic }, Artist: { value: '<a href="x">Ana &amp; Luis</a>' } }, ...o }] });
  assert.equal(readPhotos({ query: { pages: [p('CC BY-SA 4.0')] } })[0].author, 'Ana & Luis');
  assert.equal(readPhotos({ query: { pages: [p('CC BY-NC 2.0')] } }).length, 0, 'no comercial no vale');
  assert.equal(readPhotos({ query: { pages: [p('')] } }).length, 0, 'sin licencia no se usa');
  assert.equal(readPhotos({ query: { pages: [p('CC0', { width: 200 })] } }).length, 0, 'demasiado pequeña');
  assert.equal(readPhotos({ query: { pages: [p('CC0', { mime: 'image/svg+xml' })] } }).length, 0);
});

test('agendas: respuestas reales de cada fuente', () => {
  const [a] = jcyl({ results: [{ titulo: "'Acéfalo'. Exposición de Daniel Verbis. (GALERÍA ÁRMAGA)", fecha_inicio: '2026-11-28', fecha_fin: '2027-01-16', hora_inicio: 'Lunes 18:00 a 20:30 h.', precio: 'Entrada libre', categoria: 'Exposiciones', lugar_celebracion: 'Galería Ármaga', latitud: 42.59797920126664, longitud: -5.573909282684326, nombre_localidad: 'León', enlace_contenido: 'https://cultura.jcyl.es/web/x/Evento/1285701625843/Comunicacion' }] });
  assert.equal(a.free, true);
  assert.equal(a.id, 'jcyl:1285701625843');
  assert.deepEqual(a.at, [-5.573909282684326, 42.59797920126664]);
  const [e] = euskadi({ items: [{ id: '2026122213230147', typeEs: 'Otro', nameEs: 'Olentzero y Mari Domingi en Erandio', startDate: '2026-12-23T00:00:00Z', endDate: '2026-12-24T00:00:00Z', priceEs: 'Gratis', municipalityEs: 'Erandio', municipalityLatitude: '43.307458', municipalityLongitude: '-2.946418' }] });
  assert.equal(e.to, '2026-12-24');
  const [c] = cataluna([{ codi: '2026111000012', denominaci: 'Here comes your man', data_inici: '2026-12-21T00:00:00.000', data_fi: '2026-12-23T00:00:00.000', gratuita: 'No', entrades: 'Preu: 19 €', espai: 'DAU al Sec', latitud: '41.3713106', longitud: '2.1648353', tags_categor_es: 'agenda:categories/teatre' }]);
  assert.deepEqual([c.kind, c.free, c.from], ['Teatro', false, '2026-12-21']);
  const [m] = madrid({ '@graph': [{ id: '50430455', title: '1927. Lorca', free: 0, price: '3 euros', dtstart: '2027-01-27 18:00:00.0', dtend: '2027-01-27 23:59:00.0', time: '18:00', 'event-location': 'Teatro Español', location: { latitude: 40.4148, longitude: -3.7001 }, link: 'http://x' }] });
  assert.equal(m.price, '3 euros');
  const [f] = francia({ results: [{ uid: '77342248', title_fr: 'Les Misérables', daterange_fr: '11 novembre 2026 - 10 janvier 2027', firstdate_begin: '2026-11-11T18:30:00+00:00', lastdate_end: '2027-01-10T22:00:00+00:00', conditions_fr: null, location_name: 'Théâtre du Châtelet', location_city: 'Paris', location_coordinates: { lon: 2.346764, lat: 48.8576 }, canonicalurl: 'https://openagenda.com/x' }] });
  assert.equal(f.town, 'Paris');
});

test('un paraje grande que está dos veces con el punto en sitios distintos sale una sola vez', () => {
  const mk = (id: string, at: [number, number], o = {}) => ({ id, name: 'Palmeral de Elche', at, kind: 'naturaleza' as const, importance: 0.9, sources: ['datos' as const], ...o });
  assert.equal(dedupe([mk('a', [-0.7, 38.27], { heritage: 'Patrimonio Mundial (UNESCO)' }), mk('b', [-0.69, 38.275], { importance: 0.7 })]).length, 1);
  assert.equal(dedupe([mk('a', [-0.7, 38.27], { name: 'Plaza Mayor', kind: 'historia' }), mk('b', [-0.69, 38.275], { name: 'Plaza Mayor', kind: 'historia' })]).length, 2, 'dos plazas conocidas con el mismo nombre son dos');
  // La Quebrada de Humahuaca tiene el punto en dos pueblos, con el mismo artículo; los arrozales de Filipinas, dos fichas de la UNESCO
  assert.equal(dedupe([mk('a', [-65.42, -23.29], { wd: 'Q28061' }), mk('b', [-65.33, -23.1], { wd: 'Q28061', name: 'Quebrada', kind: 'historia' })]).length, 1);
  assert.equal(dedupe([mk('a', [121.13, 16.93], { heritage: 'Patrimonio Mundial (UNESCO)', kind: 'historia' }), mk('b', [121.05, 16.9], { kind: 'historia', importance: 0.8 })]).length, 1);
});

test('un centro de interpretación es otra visita que el palacio en el que está', () => {
  const pal = sightOf(pl('historic:castle', { id: 'w1', name: 'Palacio del Conde Luna', at: [-5.5693, 42.5973], imp: 0.3, tags: { visita: 'historia', heritage: 'bic' } }), 'ES', '1')!;
  const cen = sightOf(pl('tourism:museum', { id: 'j1', name: 'Centro de Interpretación del Reino de León (Palacio del Conde Luna)', at: [-5.56934, 42.59729], imp: 0.05, tags: { visita: 'cultura' } }), 'ES', '1')!;
  assert.equal(dedupe([pal, cen]).length, 2);
  // El mismo palacio escrito dos veces sigue siendo uno
  assert.equal(dedupe([pal, { ...pal, id: 'x', name: 'Palacio Conde Luna', importance: 0.1 }]).length, 1);
});

test('nombres que se puedan leer: en otro alfabeto se enseña el nuestro y se guarda el del cartel', () => {
  assert.deepEqual(legible('東大寺', 'Tōdai-ji|Temple Tōdai|Tōdai-ji Temple', 'es:Tōdai-ji'), { name: 'Tōdai-ji', local: '東大寺' });
  assert.deepEqual(legible('Μυκήνες', 'Mycenae|The Citadel of Mycenae|Micenas', 'es:Micenas (ciudad antigua)'), { name: 'Micenas', local: 'Μυκήνες' });
  // Sin artículo en español, el que esté en español; si no, el primero que se pueda leer
  assert.equal(legible('Άθως', 'Athos|Monte Athos|Όρος Άθως|Mount Athos', 'el:Άθως').name, 'Monte Athos');
  assert.equal(legible('薬師寺', 'Yakushi-ji|Yakushiji Temple').name, 'Yakushi-ji');
  assert.deepEqual(legible('Mosquée al-Quaraouiyine جامعة القرويين'), { name: 'Mosquée al-Quaraouiyine', local: 'Mosquée al-Quaraouiyine جامعة القرويين' });
  // Sin otro nombre, se deja: no se inventa
  assert.deepEqual(legible('Ιστορικό Μουσείο Κρήτης', 'Ιστορικό Μουσείο'), { name: 'Ιστορικό Μουσείο Κρήτης' });
  // Lo que ya se lee no se toca, salvo un punto de más
  for (const n of ['Palau de la Música Catalana', 'İsa Bey Camii', 'Český Krumlov', "Ca' Pesaro", 'Teatro Real S.A.', 'Museo del Jamón, S.L.', 'Torre 4.0']) assert.deepEqual(legible(n), { name: n });
  assert.equal(legible('Abadía de Westminster.').name, 'Abadía de Westminster');
  assert.equal(legible('santuario Kamigamo').name, 'Santuario Kamigamo');
  assert.equal(legible('Ιερός Ναός Αγίου Δημητρίου', 'Hagios Demetrios|Chiesa di San Demetrio|Église Saint-Démétrius').name, 'Hagios Demetrios', 'ni en italiano ni en francés si hay otro');
  assert.equal(legible('Αρχαιολογικό Μουσείο', 'Heraklion Archaeological Museum|Museo archeologico di Candia|Museo Arqueológico del Heraclión').name, 'Museo Arqueológico del Heraclión');
  const s = sightOf(pl('tourism:attraction', { id: 'w9', name: '東大寺', alt: 'Tōdai-ji', imp: 0.9 }), 'JP', '1')!;
  assert.deepEqual([s.name, s.local], ['Tōdai-ji', '東大寺']);
});

test('un club o una academia famosos no van delante de lo que se visita', () => {
  const place = (o: Partial<AtlasPlace>) => sightOf(pl('historic:building', { q: 90, ...o }), 'BR', '')!;
  assert.equal(visitKind(pl('historic:heritage', { id: 'q80958', name: 'Botafogo de Futebol e Regatas', imp: 0.86, tags: { visita: 'otro', heritage: 'si', description: 'club deportivo de Río de Janeiro, Brasil' } })), null);
  const academy = place({ name: 'Real Academia de las Ciencias de Suecia', imp: 0.86, tags: { visita: 'historia', heritage: 'si', description: 'institución sueca' } }), museum = place({ name: 'Museo Vasa', cat: 'tourism:museum', imp: 0.8, tags: { description: 'museo marítimo de Estocolmo' } });
  assert.ok(academy && museum && museum.importance > academy.importance + 0.1);
  // La Universidad de Salamanca sigue siendo una visita: está protegida
  const usal = place({ name: 'Universidad de Salamanca', imp: 0.85, tags: { visita: 'historia', heritage: 'bic', image: 'a.jpg', wikipedia: 'es:Universidad de Salamanca', description: 'universidad pública española' } });
  assert.ok(usal.importance > 0.6 && usal.importance < 0.8, String(usal.importance));
});

