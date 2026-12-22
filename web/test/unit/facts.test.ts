import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compatible, facts, maxPower, noFilters, passes, power, sockets, type Facets } from '../../src/util/facts.ts';
import { ministryHours, openState } from '../../src/util/hours.ts';

const charger = { amenity: 'charging_station', operator: 'Iberdrola', 'socket:type2_combo': '2', 'socket:type2_combo:output': '150 kW', 'socket:type2': '1', 'socket:type2:output': '22kW', capacity: '3', fee: 'yes', authentication: 'app;nfc' };

test('cargadores: conectores, potencia y lo que no se sabe', () => {
  assert.equal(power('50 kW'), 50);
  assert.equal(power('3,7 kW'), 3.7);
  assert.equal(power('11000 W'), 11);
  assert.equal(power('50 kW;22 kW'), 50);
  assert.equal(power('mucho'), null);
  assert.deepEqual(sockets(charger).map((s) => [s.name, s.count, s.kw]), [['CCS (Combo 2)', 2, 150], ['Tipo 2', 1, 22]]);
  assert.equal(maxPower(charger), 150);
  assert.equal(compatible(charger, 'ccs'), true);
  assert.equal(compatible(charger, 'chademo'), false);
  assert.equal(compatible({ amenity: 'charging_station' }, 'ccs'), null, 'sin conectores etiquetados no se sabe');
  const f = facts(charger, 'chademo').map((x) => x.title);
  assert.deepEqual(f.slice(0, 2), ['CCS (Combo 2) ×2, 150 kW · Tipo 2 ×1, 22 kW', 'No consta el conector de tu coche']);
  assert.ok(f.includes('Si está libre ahora: no se sabe'), 'la ocupación nunca se inventa');
  assert.ok(f.includes('De pago') && f.includes('Acceso: app, NFC') && f.includes('Iberdrola'));
  assert.ok(facts({ amenity: 'charging_station' }).some((x) => x.title === 'Conectores sin datos'));
});

test('fichas: solo lo etiquetado', () => {
  assert.deepEqual(facts({ amenity: 'cafe', name: 'Bar' }), [], 'sin etiquetas útiles no se dice nada');
  const p = facts({ amenity: 'parking', fee: 'no', capacity: '120', 'capacity:disabled': '4', parking: 'underground', maxheight: '2.1', wheelchair: 'yes' }).map((x) => x.title);
  assert.deepEqual(p, ['Gratis', '120 plazas, 4 para personas con movilidad reducida', 'Subterráneo', 'Altura máxima 2,1 m', 'Accesible en silla de ruedas']);
  assert.deepEqual(facts({ amenity: 'fuel', 'fuel:diesel': 'yes', 'fuel:octane_95': 'yes', 'fuel:lpg': 'no', toilets: 'yes', 'payment:cash': 'yes', 'payment:credit_cards': 'yes' }).map((x) => x.title),
    ['Gasóleo, Gasolina 95', 'También: aseos', 'Pago: efectivo, tarjeta']);
});

test('filtros: lo desconocido no pasa cuando se pide', () => {
  const x = (o: Partial<Facets>): Facets => ({ tags: {}, open: null, meters: 1000, ...o });
  const f = noFilters();
  assert.ok(passes(x({}), f, ''), 'sin filtros pasa todo');
  assert.ok(!passes(x({ open: null }), { ...f, open: true }, ''), 'sin horario no cuenta como abierto');
  assert.ok(passes(x({ open: true }), { ...f, open: true }, ''));
  assert.ok(!passes(x({ tags: { wheelchair: 'limited' } }), { ...f, access: true }, ''));
  assert.ok(!passes(x({ meters: 6000 }), { ...f, maxKm: 5 }, ''));
  assert.ok(!passes(x({}), { ...f, maxPrice: 1.5 }, ''), 'sin precio no pasa un precio máximo');
  assert.ok(passes(x({ price: 1.45 }), { ...f, maxPrice: 1.5 }, ''));
  assert.ok(!passes(x({ detour: 400 }), { ...f, maxDetour: 5 }, ''));
  assert.ok(passes(x({ arrive: 1000 }), { ...f, before: 2000 }, '') && !passes(x({ arrive: 3000 }), { ...f, before: 2000 }, ''));
  assert.ok(passes(x({ tags: charger }), { ...f, connector: true, minKw: 50 }, 'ccs'));
  assert.ok(!passes(x({ tags: charger }), { ...f, connector: true }, 'chademo'));
  assert.ok(!passes(x({ tags: charger }), { ...f, minKw: 200 }, ''));
  assert.ok(!passes(x({ tags: { amenity: 'fuel' } }), { ...f, services: ['wc'] }, ''), 'si no consta que tenga aseos, no pasa');
  assert.ok(passes(x({ tags: { amenity: 'fuel', toilets: 'yes', shop: 'convenience' } }), { ...f, services: ['wc', 'shop'] }, ''));
});

test('horario del Ministerio para saber si una gasolinera está abierta', () => {
  assert.equal(ministryHours('L-D: 24H'), '24/7');
  assert.equal(ministryHours('L-V: 07:00-22:00; S: 08:00-14:00'), 'Mo-Fr 07:00-22:00; Sa 08:00-14:00');
  assert.equal(ministryHours('formato raro'), null);
  const sunday = new Date('2026-12-27T12:00:00');
  assert.equal(openState(ministryHours('L-V: 07:00-22:00; S: 08:00-14:00')!, sunday)?.open, false, 'el domingo no abre');
  assert.equal(openState(ministryHours('L-S: 06:00-23:00; D: 07:00-23:00')!, sunday)?.open, true);
});
