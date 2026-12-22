import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildItinerary, classify, fromOsm, fromWikipedia, importanceOf, mergeSights, STAY, type Sight } from '../../src/api/explore.ts';

const wpJson = {
  query: {
    pages: [
      { pageid: 1, title: 'Palacio Real de Madrid', coordinates: [{ lat: 40.418, lon: -3.714 }], description: 'residencia oficial del rey de España', extract: 'El Palacio Real de Madrid es la residencia oficial. Tiene 3418 salas.', length: 90000, thumbnail: { source: 'https://upload.wikimedia.org/x.jpg' }, pageimage: 'Palacio.jpg' },
      { pageid: 2, title: 'Malasaña', coordinates: [{ lat: 40.426, lon: -3.703 }], description: 'barrio de Madrid', extract: 'Malasaña es un barrio.', length: 40000 },
      { pageid: 3, title: 'Museo del Prado', coordinates: [{ lat: 40.4138, lon: -3.6921 }], description: 'pinacoteca en Madrid', extract: 'El Museo del Prado es uno de los museos más importantes.', length: 150000 },
      { pageid: 4, title: 'Calle Desconocida 3', coordinates: [{ lat: 40.41, lon: -3.7 }], description: 'edificio', extract: 'Un edificio.', length: 1500 },
      { pageid: 5, title: 'Sin coordenadas', description: 'museo', extract: 'x' },
    ],
  },
};

test('Wikipedia: se quedan los sitios para visitar, con texto, imagen e importancia', () => {
  const s = fromWikipedia(wpJson);
  assert.deepEqual(s.map((x) => x.name), ['Palacio Real de Madrid', 'Museo del Prado']);
  assert.equal(s[0].kind, 'historia');
  assert.equal(s[1].kind, 'cultura');
  assert.equal(s[0].image?.file, 'Palacio.jpg');
  assert.match(s[0].url!, /^https:\/\/es\.wikipedia\.org\/wiki\/Palacio_Real_de_Madrid$/);
  assert.ok(s[1].importance > s[0].importance && s[0].importance > 0.8);
  assert.deepEqual(s[0].sources, ['Wikipedia']);
});

test('clasificación por texto y por etiquetas', () => {
  assert.equal(classify('Ermita de San Antonio de la Florida'), 'religioso');
  assert.equal(classify('Mirador del Valle'), 'mirador');
  assert.equal(classify('Cascada del Purgatorio'), 'naturaleza');
  assert.equal(classify('Sitio sin pistas', { tourism: 'viewpoint' }), 'mirador');
  assert.equal(classify('Sitio sin pistas', {}), 'otro');
  assert.ok(importanceOf(1000) <= 0.11 && importanceOf(100000) === 1);
});

test('OpenStreetMap aporta horario, precio y accesibilidad; se une al artículo correspondiente', () => {
  const osm = fromOsm([
    { id: 9, type: 'way', at: [-3.6923, 40.4137], tags: { name: 'Museo Nacional del Prado', tourism: 'museum', wikipedia: 'es:Museo del Prado', opening_hours: 'Mo-Sa 10:00-20:00', fee: 'yes', wheelchair: 'yes' } },
    { id: 10, type: 'node', at: [-3.7144, 40.4181], tags: { name: 'Palacio Real de Madrid', historic: 'castle', fee: 'yes' } },
    { id: 11, type: 'node', at: [-3.70, 40.40], tags: { name: 'Mirador de las Vistillas', tourism: 'viewpoint', fee: 'no' } },
    { id: 12, type: 'node', at: [-3.70, 40.40], tags: { name: 'Cosa rara', tourism: 'attraction' } },
  ] as any);
  const all = mergeSights(fromWikipedia(wpJson), osm as any);
  const prado = all.find((s) => s.name === 'Museo del Prado')!;
  assert.equal(prado.hours, 'Mo-Sa 10:00-20:00');
  assert.equal(prado.fee, 'de pago');
  assert.equal(prado.wheelchair, 'sí');
  assert.deepEqual(prado.sources, ['Wikipedia', 'OpenStreetMap']);
  assert.equal(all.find((s) => s.name === 'Palacio Real de Madrid')!.fee, 'de pago', 'mismo nombre a menos de 300 m');
  assert.ok(all.some((s) => s.name === 'Mirador de las Vistillas' && s.fee === 'gratis'));
  assert.ok(!all.some((s) => s.name === 'Cosa rara'), 'sin clasificar y sin artículo no entra');
  assert.equal(all.length, 3);
});

const at = (lng: number, lat: number) => [lng, lat] as [number, number];
const sight = (id: string, kind: Sight['kind'], km: number, importance = 0.5, fee?: Sight['fee']): Sight => ({ id, name: id, kind, at: at(-3.7 + km / 85, 40.4), importance, fee, sources: ['OpenStreetMap'] });

test('itinerario: cabe en el tiempo y la distancia, y prefiere lo conocido y cercano', () => {
  const list = [sight('museo', 'cultura', 1, 0.9), sight('mirador', 'mirador', 1.5, 0.4), sight('castillo', 'historia', 3, 0.8), sight('lejos', 'historia', 40, 1)];
  const it = buildItinerary(list, at(-3.7, 40.4), { minutes: 150, mode: 'foot', maxKm: 5 });
  assert.ok(it.minutes <= 150, `${it.minutes} min`);
  assert.ok(!it.stops.some((s) => s.id === 'lejos'), 'fuera del radio');
  assert.ok(it.stops.length >= 2);
  for (const s of it.stops) assert.equal(s.stay, STAY[s.kind]);
  const short = buildItinerary(list, at(-3.7, 40.4), { minutes: 25, mode: 'foot', maxKm: 5 });
  assert.ok(short.minutes <= 25 && short.stops.length <= 1);
});

test('itinerario: filtros de tipo y solo gratis (si no se sabe, no se promete)', () => {
  const list = [sight('a', 'cultura', 1, 0.9, 'de pago'), sight('b', 'naturaleza', 1, 0.5, 'gratis'), sight('c', 'naturaleza', 1, 0.5)];
  assert.deepEqual(buildItinerary(list, at(-3.7, 40.4), { minutes: 600, mode: 'car', maxKm: 50, freeOnly: true }).stops.map((s) => s.id), ['b']);
  assert.deepEqual(buildItinerary(list, at(-3.7, 40.4), { minutes: 600, mode: 'car', maxKm: 50, kinds: ['cultura'] }).stops.map((s) => s.id), ['a']);
});
