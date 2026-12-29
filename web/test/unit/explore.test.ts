import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, fromOsm, fromWikipedia, heritageOf, importanceOf, mergeSights, parseCharge, whyVisit, type Sight } from '../../src/api/explore.ts';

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

const mk = (id: string, at: [number, number], o: Partial<Sight> = {}): Sight => ({ id, name: id, at, kind: 'historia', importance: 0.5, sources: ['OpenStreetMap'], ...o });
const C: [number, number] = [-3.7038, 40.4168];
const off = (dx: number, dy: number): [number, number] => [C[0] + dx / 84500, C[1] + dy / 111200];

test('precio y protección: solo lo que dicen las etiquetas', () => {
  assert.equal(parseCharge('12 EUR'), 12);
  assert.equal(parseCharge('€ 3,50'), 3.5);
  assert.equal(parseCharge('0'), 0);
  assert.equal(parseCharge('5 EUR; 2,5 EUR reducida'), 5, 'la primera tarifa es la general');
  assert.equal(parseCharge('consultar'), null);
  assert.equal(parseCharge('12'), null, 'sin moneda no se supone');
  assert.equal(heritageOf({ heritage: '1', 'heritage:operator': 'whc' }), 'Patrimonio Mundial (UNESCO)');
  assert.equal(heritageOf({ heritage: '2', 'heritage:operator': 'mecd', 'ref:bic': 'RI-51-0001' }), 'Bien de Interés Cultural');
  assert.equal(heritageOf({ heritage: '4' }), undefined, 'protección local: no se dice lo que no se sabe nombrar');
  const [o] = fromOsm([{ type: 'node', id: 1, at: C, tags: { name: 'Castillo', historic: 'castle', charge: '6 EUR', heritage: '2', 'heritage:operator': 'mecd' } }] as any);
  assert.equal(o.price, 6);
  assert.equal(o.heritage, 'Bien de Interés Cultural');
  assert.equal(o.fee, 'de pago');
});

test('por qué visitarlo: hechos de las fuentes, nada inventado', () => {
  const s = mk('Prado', off(300, 0), { kind: 'cultura', bytes: 120000, sources: ['Wikipedia', 'OpenStreetMap'], price: 15, hours: 'Mo-Su 10:00-20:00', wheelchair: 'sí', heritage: 'Bien de Interés Cultural' });
  const w = whyVisit(s, { from: C, now: new Date('2026-12-22T12:00:00+01:00').getTime() });
  // Con el teléfono en otro huso añade «hora de allí»
  assert.deepEqual(w.map((x) => x.replace(', hora de allí', '')), ['Bien de Interés Cultural', 'Muy documentado', 'Entrada: 15 €', 'Abierto, cierra a las 20:00', 'Accesible en silla de ruedas', 'A 300 m']);
  assert.ok(!/Wikipedia|OpenStreetMap/.test(w.join()), 'los motivos no nombran proveedores');
  assert.deepEqual(whyVisit(mk('x', off(5000, 0))), [], 'sin datos no hay motivo que inventar');
});

