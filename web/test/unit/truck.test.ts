import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeAt, affects, hoursText, type CalRow } from '../../src/truck/calendar.ts';
import { freshDriver, LIMITS, planDriving, tripCost } from '../../src/truck/hours.ts';
import { valhallaUrl } from '../../src/api/routing.ts';
import { KINDS, maxMass, review, speedLimits } from '../../src/truck/profiles.ts';
import { evaluate, forbids, type Truck } from '../../src/truck/rules.ts';
import { abroadAlong, banned, countriesOn } from '../../src/truck/abroad.ts';
import { easter, isHoliday } from '../../src/util/holidays.ts';
import { Line, type LngLat } from '../../src/util/geo.ts';
import { onLine, reportOf, type Limit } from '../../src/truck/check.ts';
import type { Route } from '../../src/types.ts';

const H = 3600, mk = (o: Partial<Truck> = {}): Truck => ({ id: 't', name: 't', kind: 'articulado', ...structuredClone(KINDS.articulado.make), ...o });

test('perfiles: las plantillas son legales y lo imposible no se guarda', () => {
  for (const k of Object.keys(KINDS) as (keyof typeof KINDS)[]) assert.ok(!review({ id: 'x', name: 'x', kind: k, ...structuredClone(KINDS[k].make) }).some((x) => x.bad), k);
  assert.ok(review(mk({ weight: 45, mma: 40 })).some((x) => x.bad && /masa real/.test(x.text)));
  assert.ok(review(mk({ axle: 5 })).some((x) => x.bad), '40 t en 5 ejes no pueden ser 5 t por eje');
  assert.ok(review(mk({ height: 4.3 })).some((x) => !x.bad && /4 m/.test(x.text)));
  assert.ok(review(mk({ height: 0 })).some((x) => x.bad));
  assert.equal(maxMass('articulado', 5), 44);
  assert.equal(maxMass('rigido', 3), 26);
  assert.deepEqual(speedLimits(mk()), { autopista: 90, convencional: 80, sinPavimentar: 30 });
  assert.equal(speedLimits(mk({ adr: { on: true, code: 'D', water: false } })).autopista, 80);
});

test('restricciones: altura, peso, túneles ADR y horario', () => {
  assert.ok(forbids(evaluate({ h: 3.8 }, 1, mk())));
  assert.ok(!forbids(evaluate({ h: 4.1 }, 1, mk())) && evaluate({ h: 4.1 }, 1, mk())[0].kind === 'justo');
  assert.ok(forbids(evaluate({ t: 20 }, 1, mk())));
  assert.ok(!forbids(evaluate({ t: 20 }, 1, mk({ weight: 15 }))), 'cuenta la masa real, no la autorizada');
  const adr = mk({ adr: { on: true, code: 'D', water: false } });
  assert.ok(forbids(evaluate({ tc: 'E' }, 1, adr)) && forbids(evaluate({ tc: 'D' }, 1, adr)) && !forbids(evaluate({ tc: 'C' }, 1, adr)));
  assert.ok(!forbids(evaluate({ tc: 'E' }, 1, mk())), 'sin mercancía peligrosa el túnel no restringe');
});

test('conducción: pausa de 45 min a las 4 h 30, y descanso a las 9 h', () => {
  const p = planDriving([4 * H], 0, freshDriver());
  assert.deepEqual(p.items.map((x) => x.kind), ['conducir']);
  const q = planDriving([8 * H], 0, freshDriver());
  assert.deepEqual(q.items.map((x) => x.kind), ['conducir', 'pausa', 'conducir']);
  assert.equal(q.items[0].to, LIMITS.block);
  assert.equal(q.total, 8 * H + 45 * 60);
  const r = planDriving([12 * H], 0, freshDriver());
  assert.deepEqual(r.items.map((x) => x.kind), ['conducir', 'pausa', 'conducir', 'descanso', 'conducir']);
  assert.equal(r.items[3].to - r.items[3].from, 11 * H);
  assert.equal(r.driving, 12 * H);
  const e = planDriving([12 * H], 0, { ...freshDriver(), extDays: 1, shortRests: 1 });
  assert.equal(e.items.find((x) => x.kind === 'descanso')!.to - e.items.find((x) => x.kind === 'descanso')!.from, 9 * H);
  let day = 0, block = 0;
  for (const x of planDriving([60 * H], 0, freshDriver()).items) {
    if (x.kind === 'conducir') { day += x.to - x.from; block += x.to - x.from; } else { block = 0; if (x.kind !== 'pausa') day = 0; }
    assert.ok(block <= LIMITS.block + 1 && day <= LIMITS.day + 1, 'nunca se pasa de lo legal');
  }
});

test('conducción: lo ya conducido cuenta, las entregas no son pausa y la semana tiene tope', () => {
  const p = planDriving([2 * H], 0, { ...freshDriver(), block: 4 * H, day: 4 * H, shift: 5 * H });
  assert.equal(p.items[0].to, 0.5 * H, 'solo queda media hora hasta la pausa');
  const d = planDriving([2 * H, 3 * H], 45 * 60, freshDriver());
  assert.deepEqual(d.items.map((x) => x.kind), ['conducir', 'entrega', 'conducir', 'pausa', 'conducir']);
  const w = planDriving([6 * H], 0, { ...freshDriver(), week: 54 * H });
  assert.ok(w.items.some((x) => x.kind === 'semanal' && x.to - x.from === 45 * H));
});

test('costes: sin precio oficial del gasóleo no se inventa', () => {
  const c = tripCost({ meters: 500e3, seconds: 6 * H, consumption: 30, price: 1.4, hour: 20, perKm: 0.1, tolls: 12 });
  assert.equal(Math.round(c.liters), 150);
  assert.equal(Math.round(c.total), 210 + 120 + 50 + 12);
  assert.equal(tripCost({ meters: 1e5, seconds: H, consumption: 30, price: null, hour: 0, perKm: 0, tolls: 0 }).fuel, null);
});

test('calendario oficial: día, hora y a quién afecta', () => {
  const row: CalRow = { r: 'A-6', a: [22.3, 'Las Rozas'], b: [6.8, 'Madrid'], h: [[1260, 1380]], w: 'mma7.5', d: ['2026-12-27'], m: 'Domingo' }, c = { festivos: ['2026-12-25'] };
  assert.ok(activeAt(row, c, new Date('2026-12-27T21:30+01:00').getTime()));
  assert.ok(!activeAt(row, c, new Date('2026-12-27T20:30+01:00').getTime()));
  assert.ok(!activeAt(row, c, new Date('2026-12-28T21:30+01:00').getTime()));
  assert.ok(affects(row, mk()) && !affects(row, mk({ mma: 7.5, weight: 6 })));
  const adr: CalRow = { ...row, w: 'adr', d: 'laborables', h: [[420, 600]] };
  assert.ok(!affects(adr, mk()) && affects(adr, mk({ adr: { on: true, code: '', water: false } })));
  assert.ok(activeAt(adr, c, new Date('2026-12-28T08:00+01:00').getTime()), 'lunes');
  assert.ok(!activeAt(adr, c, new Date('2026-12-25T08:00+01:00').getTime()), 'festivo');
  assert.equal(hoursText([[540, 660], [840, 1200]]), 'de 9:00 a 11:00 y de 14:00 a 20:00');
});

test('furgoneta y autocaravana: medidas sí, señales de camión no', () => {
  const van: Truck = { id: 'v', name: 'v', kind: 'furgoneta', ...structuredClone(KINDS.furgoneta.make) }, camper: Truck = { id: 'a', name: 'a', kind: 'autocaravana', ...structuredClone(KINDS.autocaravana.make), mma: 4.5, weight: 4.2 };
  assert.deepEqual(evaluate({ g: 'no' }, 1, van), [], 'una furgoneta de 3,5 t puede pasar por «prohibido a camiones»');
  assert.deepEqual(evaluate({ g: 'no' }, 1, camper), [], 'una autocaravana no transporta mercancías');
  assert.equal(evaluate({ h: 2.8 }, 1, camper)[0].hard, true, 'no cabe por un gálibo de 2,8 m');
  assert.equal(evaluate({ t: 3.5 }, 1, camper)[0].hard, true, 'el límite de masa vale para todos');
  assert.equal(evaluate({ r: 3.5 }, 1, camper)[0].hard, false, 'el de vehículos de mercancías se avisa');
  assert.ok(review({ ...van, mma: 5 }).some((x) => x.bad), 'una furgoneta de más de 3,5 t es un camión');
  assert.ok(review(camper).some((x) => /C1/.test(x.text)));
  const u = new URL(valhallaUrl({ stops: [[-3.7, 40.4], [-3.6, 40.5]], mode: 'truck', truck: camper, avoid: { tolls: false, motorways: false, ferries: false, unpaved: false } } as any)), q = JSON.parse(u.searchParams.get('json')!);
  assert.equal(q.costing, 'auto'); assert.equal(q.costing_options.auto.height, 3.1); assert.equal(q.costing_options.auto.top_speed, 90);
});

test('prohibiciones generales de otros países: fines de semana, festivos y noches', () => {
  const at = (x: string) => new Date(`${x}+02:00`).getTime(); // todas las fechas son de horario de verano
  assert.equal(easter(2026).toLocaleDateString('sv-SE'), '2026-04-05');
  assert.equal(easter(2027).toLocaleDateString('sv-SE'), '2027-03-28');
  assert.ok(isHoliday('FR', new Date('2026-05-14T12:00')), 'Ascensión');
  assert.ok(isHoliday('DE', new Date('2026-04-03T12:00')), 'Viernes Santo') ; assert.ok(!isHoliday('FR', new Date('2026-04-03T12:00')));
  // Francia: sábado 22 h a domingo 22 h, víspera de festivo y sábados de verano de 2026
  assert.ok(!banned('FR', at('2026-10-10T21:30')) && banned('FR', at('2026-10-10T22:30')) && banned('FR', at('2026-10-11T12:00')) && !banned('FR', at('2026-10-11T22:30')));
  assert.ok(banned('FR', at('2026-07-13T23:00')) && banned('FR', at('2026-07-14T10:00')));
  assert.ok(banned('FR', at('2026-07-18T10:00')) && !banned('FR', at('2026-07-18T20:00')));
  assert.ok(banned('DE', at('2026-10-11T00:30')) && !banned('DE', at('2026-10-10T23:30')));
  assert.ok(!banned('IT', at('2026-10-11T08:00')) && banned('IT', at('2026-10-11T09:30')) && banned('IT', at('2026-07-12T07:30')));
  assert.ok(banned('CH', at('2026-10-14T23:00')) && banned('CH', at('2026-10-14T04:00')) && !banned('CH', at('2026-10-14T12:00')));
});

test('prohibiciones en la ruta: solo cuenta la hora a la que se está en ese país', () => {
  // San Sebastián → Burdeos, 230 km en línea recta, a 80 km/h
  const line = new Line([[-2.0, 43.3], [-1.5, 43.5], [-0.6, 44.8]]), route = { line, times: Array.from(line.cum, (d) => d / 22.2) } as unknown as Route;
  assert.deepEqual(countriesOn(route).map((x) => x.cc), ['ES', 'FR']);
  const night = abroadAlong(route, mk(), new Date('2026-10-10T20:30+02:00')), day = abroadAlong(route, mk(), new Date('2026-10-14T09:00+02:00'));
  assert.equal(night.length, 1); assert.ok(night[0].active && night[0].d! > 30000, 'entra en la prohibición a las 22:00, ya en Francia');
  assert.equal(day.filter((x) => x.active).length, 0);
  assert.equal(abroadAlong(route, mk({ mma: 7.5, weight: 7 }), new Date('2026-10-11T10:00+02:00')).length, 0, 'hasta 7,5 t puede circular');
  const van = { ...mk(), kind: 'furgoneta' as const, mma: 3.5, weight: 3 };
  assert.match(abroadAlong(route, van, new Date('2026-10-11T10:00+02:00'))[0].text, /tacógrafo/, 'una furgoneta de más de 2,5 t que cruza la frontera');
  assert.equal(abroadAlong(route, { ...van, mma: 2.4 }, new Date('2026-10-11T10:00+02:00')).length, 0);
  // Verano de un año sin calendario publicado: se avisa
  assert.match(abroadAlong(route, mk(), new Date('2027-07-14T10:00+02:00'))[0].text, /calendario de 2027/);
  // Portugal: no se tiene, y se dice
  const pt = new Line([[-7.2, 38.9], [-8.5, 38.7]]), p = abroadAlong({ line: pt, times: Array.from(pt.cum, (d) => d / 22.2) } as unknown as Route, mk(), new Date('2026-10-14T09:00+02:00'));
  assert.match(p[0].text, /Portugal/); assert.equal(p[0].active, false);
});

test('comprobación: la vía por la que se va bloquea; el carril de al lado y la señal de la cuneta, avisan', () => {
  // Peaje de San Rafael (AP-6), con separaciones reales: carriles de turismos de 2,1 m a 3,4 m del de camiones
  const LAT = 40.72, m = (dx: number, dy: number): LngLat => [-4.19 + dx / (111320 * Math.cos((LAT * Math.PI) / 180)), LAT + dy / 111320];
  const route = new Line([m(0, 0), m(0, 500), m(0, 1000)]), way = (dx: number, rule: Limit['rule'], id: string): Limit => ({ line: [m(dx, 300), m(dx, 700)], rule, name: 'AP-6', id });
  const run = (l: Limit[], t = mk()) => reportOf(onLine(l, route).map((h) => ({ rule: h.limit.rule, name: h.limit.name, d: h.d, dir: h.dir, off: h.off })), route, t, new Date('2026-12-28T10:00:00'), { date: '2026-12-22', missing: [] });
  const low = run([way(0.3, { h: 2.1 }, 'w1')]); assert.equal(low.blocks.length, 1, 'un gálibo bajo en la propia vía impide el paso');
  const side = run([way(3.4, { h: 2.1 }, 'w2')]); assert.equal(side.blocks.length, 0); assert.match(side.warnings[0].issues[0].text, /^Junto a la ruta: altura máxima 2,1 m/); assert.equal(side.checked, 0, 'lo de al lado no cuenta como comprobado');
  const toll = run([way(0.1, { h: 4.3 }, 'w3'), way(3.4, { h: 2.1, g: 'no' }, 'w4'), way(-3.5, { h: 2.1, g: 'no' }, 'w5')]);
  assert.deepEqual([toll.blocks.length, toll.warnings.filter((w) => /Junto/.test(w.issues[0].text)).length, toll.checked], [0, 0, 1], 'si consta el límite del carril propio, los demás sobran');
  const sign = run([{ line: [m(5, 400)], rule: { t: 3.5 }, name: '', id: 'n1' }]); assert.deepEqual([sign.blocks.length, sign.warnings.length], [0, 1], 'una señal en la cuneta puede ser de otra calle: se avisa');
  assert.equal(run([{ line: [m(0.2, 400)], rule: { t: 3.5 }, name: '', id: 'n2' }]).blocks.length, 1, 'en la calzada, impide el paso');
  assert.equal(run([way(6, { z: 'ruta' }, 'w6')]).warnings.length, 0, 'lo que no impide el paso, de otra vía, no interesa');
});
