// Agendas públicas: registros con el formato real de cada una (leídos el 23/12/2026, recortados)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cataluna, euskadi, eventsNear, francia, jcyl, madrid } from '../../src/api/events.ts';

const JCYL = { titulo: 'Magik Bubble Show (Navidad 2026)', categoria: 'Espectáculos', fecha_inicio: '2026-12-30', fecha_fin: null, hora_inicio: '12:00', precio: 'Gratuito', lugar_celebracion: 'Biblioteca Pública', latitud: 42.59, longitud: -5.57, nombre_localidad: 'León', enlace_contenido: 'https://www.jcyl.es/web/jcyl/es/Plantilla100/1285600000000/Comunicacion' };
const EUS = { id: '2026041614014284', typeEs: 'Teatro', nameEs: '"Forever - The Best Show about the King of Pop"', nameEu: 'x', startDate: '2026-12-23T00:00:00Z', endDate: '2026-12-23T00:00:00Z', openingHoursEs: '21:00', priceEs: '38 / 63 €', municipalityEs: 'Donostia / San Sebastián', municipalityLatitude: '43.3209', municipalityLongitude: '-1.9845', placeEs: 'Kursaal' };
const CAT = { codi: '2026110200035', data_fi: '2026-12-23T00:00:00.000', data_inici: '2026-12-23T00:00:00.000', denominaci: 'The Yetis', tags_categor_es: 'agenda:categories/teatre,agenda:categories/infantil', entrades: '', horari: '12 h', gratuita: 'Sí', espai: 'Carrers del centre de la vila', latitud: '41.5390086', longitud: '1.8706915', enlla_os: '' };
const MAD = { id: '50430455', title: '1927. Lorca y la culminación del teatro poético', free: 0, price: '3 euros', dtstart: '2027-01-27 18:00:00.0', dtend: '2027-01-27 23:59:00.0', time: '18:00', link: 'http://www.madrid.es/x', 'event-location': 'Teatro Español', location: { latitude: 40.414828532240946, longitude: -3.700164949543688 } };
const FR = { uid: '54770231', title_fr: "AZALÉ, Y'A DES COUPS DE FOUDRE QUI SE PERDENT", daterange_fr: 'Jeudi 1 janvier 2032, 02h00', firstdate_begin: '2032-01-01T01:00:00+00:00', lastdate_end: '2032-01-01T03:00:00+00:00', conditions_fr: null, location_name: 'Département du Loiret', location_city: null, location_coordinates: { lon: 2.307504, lat: 47.913872 }, canonicalurl: 'https://openagenda.com/x' };

test('agendas: cada fuente con su formato, y lo que no dice no se inventa', () => {
  const a = jcyl({ results: [JCYL] })[0], b = euskadi({ items: [EUS] })[0], c = cataluna([CAT])[0], d = madrid({ '@graph': [MAD] })[0], e = francia({ results: [FR] })[0];
  assert.deepEqual([a.title, a.from, a.to, a.time, a.free, a.town], ['Magik Bubble Show (Navidad 2026)', '2026-12-30', '2026-12-30', '12:00', true, 'León'], 'sin fecha de fin, dura un día');
  assert.deepEqual([b.at, b.from, b.price, b.town], [[-1.9845, 43.3209], '2026-12-23', '38 / 63 €', 'Donostia / San Sebastián']);
  assert.deepEqual([c.at, c.price, c.free, c.kind, c.url], [[1.8706915, 41.5390086], 'Gratis', true, 'Teatro', undefined]);
  assert.deepEqual([d.from, d.time, d.price, d.free, d.place], ['2027-01-27', '18:00', '3 euros', false, 'Teatro Español']);
  assert.deepEqual([e.from, e.price, e.free, e.town], ['2032-01-01', undefined, undefined, undefined]);
  assert.deepEqual([jcyl(null), euskadi({}), cataluna({ error: true }), madrid(undefined), francia({})], [[], [], [], [], []], 'una respuesta rara no rompe nada');
  assert.equal(euskadi({ items: [{ ...EUS, municipalityLatitude: undefined }] }).length, 0, 'sin posición no se enseña');
});

test('agendas: donde no hay ninguna abierta se dice, sin preguntar a nadie', async () => {
  assert.equal(await eventsNear([-9.14, 38.72]), null, 'Lisboa');
  assert.equal(await eventsNear([139.7, 35.68]), null, 'Tokio');
});
