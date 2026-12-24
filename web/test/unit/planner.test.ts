import { test } from 'node:test';
import assert from 'node:assert/strict';
import { candidates, orderOf, planTrip, priceOf, replan, simulate, stayFor, straight, tripText, type Matrix, type TripPrefs } from '../../src/explore/planner.ts';
import type { Sight } from '../../src/api/explore.ts';

const C: [number, number] = [-5.567, 42.5987];
const off = (dx: number, dy: number): [number, number] => [C[0] + dx / 81900, C[1] + dy / 111200];
const mk = (id: string, at: [number, number], o: Partial<Sight> = {}): Sight => ({ id, name: id, at, kind: 'historia', importance: 0.5, sources: ['datos'], ...o });
const T10 = new Date('2026-12-22T10:00:00').getTime();
const prefs = (o: Partial<TripPrefs> = {}): TripPrefs => ({ start: C, startAt: T10, days: 1, minutes: 480, mode: 'foot', pace: 'normal', maxKm: 5, meal: 0, parking: 0, night: 0, perKm: 0, lunch: false, dinner: false, people: 1, ...o });
const visits = (t: ReturnType<typeof planTrip>) => t.days.map((d) => d.events.filter((e) => e.sight).map((e) => e.sight!.id));

test('planificador: usa la matriz real, no la línea recta', () => {
  // B está al lado en línea recta, pero al otro lado de un río: 90 minutos de camino
  const l = [mk('A', off(800, 0)), mk('B', off(0, 200))], inf = 90;
  const mx: Matrix = { real: true, min: [[0, 10, inf], [10, 0, inf], [inf, inf, 0]], m: [[0, 800, 7000], [800, 0, 7000], [7000, 7000, 0]] };
  assert.deepEqual(visits(planTrip(l, mx, prefs({ minutes: 100 }))), [['A']]);
  assert.deepEqual(visits(planTrip(l, straight([C, ...l.map((s) => s.at)], 'foot'), prefs({ minutes: 100 }))).flat().sort(), ['A', 'B'], 'con la línea recta creería que caben los dos');
});

test('planificador: un punto sin camino no se visita', () => {
  const l = [mk('Isla', off(500, 0), { importance: 1 }), mk('Plaza', off(300, 0))];
  const mx: Matrix = { real: true, min: [[0, Infinity, 5], [Infinity, 0, Infinity], [5, Infinity, 0]], m: [[0, Infinity, 300], [Infinity, 0, Infinity], [300, Infinity, 0]] };
  assert.deepEqual(visits(planTrip(l, mx, prefs())), [['Plaza']]);
});

test('planificador: respeta el horario al llegar y espera si abre enseguida', () => {
  const l = [mk('Mañana', off(200, 0), { hours: 'Mo-Su 09:00-11:00' }), mk('Tarde', off(-200, 0), { hours: 'Mo-Su 16:00-20:00' }), mk('Pronto', off(0, 100), { hours: 'Mo-Su 10:20-20:00' })];
  const mx = straight([C, ...l.map((s) => s.at)], 'foot');
  const one = simulate([3], l, mx, prefs(), 0, Infinity, true);
  assert.ok(one.ok && one.events[0].wait! >= 10 && one.events[0].wait! <= 20, `espera ${one.events[0].wait}`);
  assert.equal(simulate([2], l, mx, prefs(), 0, Infinity, true).ok, false, 'a las 10 no se espera seis horas');
  const t = planTrip(l, mx, prefs({ minutes: 600 })), ev = t.days[0].events.filter((e) => e.sight);
  for (const e of ev) { const h = new Date(e.from).getHours() + new Date(e.from).getMinutes() / 60; if (e.sight!.id === 'Mañana') assert.ok(h < 11); if (e.sight!.id === 'Tarde') assert.ok(h >= 16); }
});

test('planificador: el presupuesto se acumula visita a visita y cuenta todos los gastos', () => {
  const l = [1, 2, 3, 4, 5].map((i) => mk(`M${i}`, off(i * 100, 0), { price: 10, kind: 'cultura' }));
  const mx = straight([C, ...l.map((s) => s.at)], 'foot');
  const t = planTrip(l, mx, prefs({ budget: 25, minutes: 900 }));
  assert.equal(visits(t).flat().length, 2, 'cada una cuesta 10 €: con 25 € caben dos, no cinco');
  assert.equal(t.cost.entradas, 20);
  const car = planTrip(l, straight([C, ...l.map((s) => s.at)], 'car'), prefs({ startAt: T10 + 2 * 3600e3, mode: 'car', budget: 45, meal: 12, parking: 8, night: 0, perKm: 0.1, lunch: true, people: 2 }));
  assert.ok(car.total <= 45, `total ${car.total}`);
  assert.equal(car.cost.comidas, 12);
  assert.equal(car.cost.aparcamiento, 4, 'aparcar se reparte entre dos');
  assert.ok(car.cost.transporte > 0 && car.cost.transporte < 1);
  assert.equal(Math.round(Object.values(car.cost).reduce((a, b) => a + b, 0) * 100) / 100, car.total);
});

test('planificador: sin precio conocido se avisa y no se suma', () => {
  const l = [mk('Sin precio', off(100, 0)), mk('Gratis', off(200, 0), { fee: 'gratis' })];
  const t = planTrip(l, straight([C, ...l.map((s) => s.at)], 'foot'), prefs({ budget: 50 }));
  assert.equal(t.unpriced, 1);
  assert.equal(t.total, 0);
  assert.ok(t.warnings.some((w) => /precio confirmado/.test(w)));
  assert.equal(priceOf(l[0]), undefined);
  assert.deepEqual(candidates(l, prefs({ knownPrice: true })).map((s) => s.id), ['Gratis']);
});

test('planificador: varios días, alojamiento por noche, comida y sin repetir visitas', () => {
  const l = Array.from({ length: 14 }, (_, i) => mk(`S${i}`, off(Math.cos(i) * 900, Math.sin(i) * 900), { kind: 'cultura', fee: 'gratis' }));
  const t = planTrip(l, straight([C, ...l.map((s) => s.at)], 'foot'), prefs({ days: 3, minutes: 420, night: 60, meal: 10, lunch: true, people: 2, budget: 200 }));
  assert.equal(t.days.length, 3);
  const all = visits(t).flat();
  assert.equal(new Set(all).size, all.length);
  assert.equal(t.cost.alojamiento, 60, 'dos noches de 60 € entre dos');
  assert.equal(t.cost.comidas, 30);
  for (const d of t.days) {
    assert.ok(d.events.at(-1)!.to <= d.date + 421 * 60e3, 'cada día vuelve a tiempo');
    const eat = d.events.find((e) => e.kind === 'comida')!;
    const h = new Date(eat.from).getHours() + new Date(eat.from).getMinutes() / 60;
    assert.ok(h >= 13.2 && h <= 15.6, `se come a las ${h}`);
    for (let i = 1; i < d.events.length; i++) assert.ok(d.events[i].from >= d.events[i - 1].to - 1, 'las horas no se pisan');
  }
});

test('planificador: lo elegido a mano entra, y si no cabe se dice', () => {
  const l = [mk('Elegido', off(400, 0), { importance: 0.05 }), ...Array.from({ length: 8 }, (_, i) => mk(`Famoso${i}`, off(i * 90, 90), { importance: 1 }))];
  const mx = straight([C, ...l.map((s) => s.at)], 'foot');
  assert.ok(visits(planTrip(l, mx, prefs({ must: ['Elegido'], minutes: 150 }))).flat().includes('Elegido'));
  const t = planTrip([mk('Cerrado', off(100, 0), { hours: 'Mo-Su 22:00-23:00' })], straight([C, off(100, 0)], 'foot'), prefs({ must: ['Cerrado'], minutes: 120 }));
  assert.ok(t.warnings.some((w) => /Cerrado.*no cabe/.test(w)));
});

test('planificador: cambiar el orden a mano recalcula horas y avisa de lo que no cuadra', () => {
  const l = [mk('A', off(300, 0)), mk('Museo', off(-300, 0), { hours: 'Mo-Su 10:00-11:30', kind: 'cultura' })];
  const mx = straight([C, ...l.map((s) => s.at)], 'foot'), p = prefs(), t = planTrip(l, mx, p);
  assert.deepEqual(orderOf(t), [['Museo', 'A']]);
  const r = replan([['A', 'Museo']], l, mx, p);
  assert.deepEqual(visits(r), [['A', 'Museo']], 'se respeta lo que pide la persona');
  const late = replan([['A', 'Museo']], l, mx, prefs({ startAt: T10 + 2 * 3600e3 }));
  assert.ok(late.warnings.some((w) => /«Museo» está cerrado/.test(w)));
  assert.equal(replan([['A'], []], l, mx, prefs({ days: 2 })).days.length, 2, 'un día vacío sigue siendo un día');
});

test('planificador: el traslado desde otra ciudad retrasa el primer día', () => {
  const l = [mk('A', off(100, 0))], mx = straight([C, off(100, 0)], 'foot');
  const t = planTrip(l, mx, prefs({ delay: 120 }));
  assert.ok(t.days[0].events[0].from >= T10 + 120 * 60e3);
});

test('planificador: duración según el tipo, lo conocido y el ritmo; y texto para compartir', () => {
  const m = mk('M', C, { kind: 'cultura', importance: 0.9 });
  assert.ok(stayFor(m, 'tranquilo') > stayFor(m, 'normal') && stayFor(m, 'normal') > stayFor(m, 'intenso'));
  assert.ok(stayFor(m, 'normal') > stayFor({ ...m, importance: 0.1 }, 'normal'));
  const l = [mk('Catedral', off(100, 0), { price: 7 })], t = planTrip(l, straight([C, off(100, 0)], 'foot'), prefs()), x = tripText(t, 'León');
  assert.match(x, /^León\n/);
  assert.match(x, /Catedral \(7 €\)/);
  assert.match(x, /Presupuesto por persona: 7 €/);
});

test('planificador: lo que se tarda depende de lo que es, y un festivo se avisa', () => {
  const st = (name: string, o: Partial<Sight> = {}) => stayFor(mk(name, C, { importance: 0.5, ...o }), 'normal');
  assert.equal(st('Catedral de León', { cat: 'building:cathedral', kind: 'religioso' }), 45);
  assert.equal(st('Museo Nacional del Prado', { cat: 'tourism:museum', kind: 'cultura', importance: 0.95 }), 110);
  assert.equal(st('Iglesia de San Marcelo', { kind: 'religioso' }), 20);
  assert.equal(st('Fuente de Neptuno', { cat: 'amenity:fountain' }), 10);
  assert.equal(stayFor(mk('Catedral', C, { importance: 0.5, cat: 'building:cathedral' }), 'intenso'), 35);
  const l = [mk('Museo', off(100, 0), { kind: 'cultura', hours: 'Tu-Su 10:00-14:00; PH off' }), mk('Plaza Mayor', off(200, 0))], mx = straight([C, ...l.map((s) => s.at)], 'foot');
  const xmas = planTrip(l, mx, prefs({ startAt: new Date('2026-12-25T10:00:00').getTime() }));
  assert.deepEqual(visits(xmas), [['Plaza Mayor']], 'el museo cierra los festivos y es Navidad');
  assert.ok(xmas.warnings.some((w) => /fiesta nacional.*25 de diciembre.*Navidad/.test(w)));
  assert.ok(!planTrip(l, mx, prefs()).warnings.some((w) => /fiesta/.test(w)));
});

test('planificador: variedad antes que una ristra de iglesias', () => {
  const l = [...[1, 2, 3, 4, 5, 6].map((i) => mk(`Iglesia ${i}`, off(i * 60, 0), { kind: 'religioso', importance: 0.35 })), mk('Museo', off(-120, 0), { kind: 'cultura', importance: 0.33 }), mk('Mirador', off(0, 160), { kind: 'mirador', importance: 0.3 })];
  const t = visits(planTrip(l, straight([C, ...l.map((s) => s.at)], 'foot'), prefs({ minutes: 170 })))[0];
  assert.ok(t.includes('Mirador') && t.includes('Museo'), t.join(', '));
});

test('planificador: si la visita siguiente se come la hora de comer, se come antes', () => {
  const l = [mk('Paseo', off(100, 0), { kind: 'ocio', importance: 0.5, cat: 'tourism:theme_park' }), mk('Palacio', off(200, 0), { kind: 'historia', importance: 0.95, cat: 'castle' })];
  const t = simulate([1, 2], l, straight([C, ...l.map((s) => s.at)], 'foot'), prefs({ lunch: true, meal: 12, minutes: 600 }), 0, Infinity, true), k = t.events.map((e) => e.kind);
  assert.deepEqual(k.slice(0, 3), ['visita', 'comida', 'visita'], k.join());
});
