import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildItinerary, classify, fromOsm, fromWikipedia, heritageOf, importanceOf, mergeSights, orderVisits, parseCharge, pathKm, STAY, whyVisit, type Sight } from '../../src/api/explore.ts';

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
  const w = whyVisit(s, { from: C, now: new Date('2026-12-22T12:00:00').getTime() });
  assert.deepEqual(w, ['Bien de Interés Cultural', 'Artículo extenso en Wikipedia (120 kB)', 'Entrada: 15 € según OpenStreetMap', 'Abierto, cierra a las 20:00', 'Accesible en silla de ruedas', 'A 300 m']);
  assert.deepEqual(whyVisit(mk('x', off(5000, 0))), [], 'sin datos no hay motivo que inventar');
});

test('itinerario con hora de salida: no lleva a sitios cerrados y marca los que no tienen horario', () => {
  const morning = mk('Solo mañanas', off(200, 0), { hours: 'Mo-Su 09:00-11:00', importance: 1 });
  const unknown = mk('Sin horario', off(-200, 0), { importance: 0.3 });
  const t10 = new Date('2026-12-22T10:00:00').getTime(), t16 = new Date('2026-12-22T16:00:00').getTime();
  assert.deepEqual(buildItinerary([morning, unknown], C, { minutes: 120, mode: 'foot', maxKm: 3, startAt: t10 }).stops.map((x) => x.id), ['Solo mañanas', 'Sin horario']);
  const late = buildItinerary([morning, unknown], C, { minutes: 120, mode: 'foot', maxKm: 3, startAt: t16 });
  assert.deepEqual(late.stops.map((x) => x.id), ['Sin horario'], 'a las 16:00 está cerrado');
  assert.equal(late.stops[0].hoursUnknown, true);
  assert.ok(late.stops[0].arrive! > t16, 'hora de llegada calculada');
});

test('itinerario con presupuesto y de varios días (cada día vuelve al alojamiento)', () => {
  const l = [mk('Gratis', off(300, 0), { price: 0, fee: 'gratis' }), mk('Barato', off(0, 300), { price: 4 }), mk('Caro', off(-300, 0), { price: 25 }), mk('Sin precio', off(0, -300))];
  assert.deepEqual(buildItinerary(l, C, { minutes: 240, mode: 'foot', maxKm: 3, budget: 5 }).stops.map((x) => x.id).sort(), ['Barato', 'Gratis'], 'sin precio conocido no entra con presupuesto');
  const it = buildItinerary(l, C, { minutes: 240, mode: 'foot', maxKm: 3, budget: 5 });
  assert.equal(it.cost, 4);
  const many = Array.from({ length: 12 }, (_, i) => mk(`S${i}`, off(Math.cos(i) * 900, Math.sin(i) * 900), { kind: 'cultura' }));
  const md = buildItinerary(many, C, { minutes: 240, mode: 'foot', maxKm: 3, days: 3 });
  assert.equal(md.byDay?.length, 3, 'tres días con visitas');
  assert.equal(new Set(md.stops.map((x) => x.id)).size, md.stops.length, 'ningún sitio se repite');
  for (const d of md.byDay!) assert.ok(d.reduce((m, s) => m + s.travel + s.stay, 0) <= 240, 'cada día cabe en su tiempo');
});

test('selección libre: el orden por cercanía no deja cruces', () => {
  // Cuatro esquinas visitadas en zigzag (cruzado): 2-opt lo deshace
  const a = mk('A', off(1000, 0)), b = mk('B', off(1000, 1000)), c = mk('C', off(0, 1000)), d = mk('D', off(2000, 500));
  const zig = [a, c, b, d], o = orderVisits(zig, C);
  assert.ok(pathKm(o, C) < pathKm(zig, C), `${pathKm(o, C)} km frente a ${pathKm(zig, C)} km`);
  assert.equal(o.length, 4);
  assert.deepEqual(orderVisits([b, a], C).map((x) => x.id), ['A', 'B'], 'con dos, el más cercano primero');
});

test('itinerario: pausa para comer hacia las 14:00 y ritmo tranquilo con visitas más largas', async () => {
  const { buildItinerary, SECTIONS } = await import('../../src/api/explore.ts');
  const list = Array.from({ length: 10 }, (_, i) => mk(`s${i}`, off(200 * i, 100 * (i % 3)), { kind: i % 2 ? 'cultura' : 'historia', importance: 0.3 + i * 0.05 }));
  const t0 = new Date(2026, 11, 23, 11, 0).getTime();
  const it = buildItinerary(list, C, { minutes: 480, mode: 'foot', maxKm: 5, startAt: t0 });
  assert.equal(it.breaks?.length, 1);
  const b = it.breaks![0], h = new Date(b.at).getHours() * 60 + new Date(b.at).getMinutes();
  assert.ok(h >= 13 * 60 + 45 && h < 16 * 60, `comida a las ${h / 60}`);
  assert.ok(!it.stops.some((s) => s.arrive! >= b.at && s.arrive! < b.at + b.minutes * 60e3), 'ninguna visita durante la comida');
  const calm = buildItinerary(list, C, { minutes: 480, mode: 'foot', maxKm: 5, startAt: t0, pace: 'tranquilo' });
  assert.ok(calm.stops.length <= it.stops.length);
  assert.equal(calm.stops[0].stay, Math.round(it.stops[0].stay * 1.3));
  const noLunch = buildItinerary(list, C, { minutes: 120, mode: 'foot', maxKm: 5, startAt: t0 });
  assert.equal(noLunch.breaks, undefined, 'de 11 a 13 no hay comida');
  // Secciones: «gratis» solo con el dato; sin precio no cuenta
  const free = SECTIONS.find((x) => x.id === 'gratis')!;
  assert.equal(free.test(mk('a', C, { fee: 'gratis' }), []), true);
  assert.equal(free.test(mk('b', C), []), false);
});
