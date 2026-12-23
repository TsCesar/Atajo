import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeAt, affects, hoursText, type CalRow } from '../../src/truck/calendar.ts';
import { freshDriver, LIMITS, planDriving, tripCost } from '../../src/truck/hours.ts';
import { valhallaUrl } from '../../src/api/routing.ts';
import { KINDS, maxMass, review, speedLimits } from '../../src/truck/profiles.ts';
import { evaluate, forbids, type Truck } from '../../src/truck/rules.ts';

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
  assert.ok(activeAt(row, c, new Date('2026-12-27T21:30').getTime()));
  assert.ok(!activeAt(row, c, new Date('2026-12-27T20:30').getTime()));
  assert.ok(!activeAt(row, c, new Date('2026-12-28T21:30').getTime()));
  assert.ok(affects(row, mk()) && !affects(row, mk({ mma: 7.5, weight: 6 })));
  const adr: CalRow = { ...row, w: 'adr', d: 'laborables', h: [[420, 600]] };
  assert.ok(!affects(adr, mk()) && affects(adr, mk({ adr: { on: true, code: '', water: false } })));
  assert.ok(activeAt(adr, c, new Date('2026-12-28T08:00').getTime()), 'lunes');
  assert.ok(!activeAt(adr, c, new Date('2026-12-25T08:00').getTime()), 'festivo');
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
