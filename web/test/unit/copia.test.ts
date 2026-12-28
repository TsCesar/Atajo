/** Copia de seguridad: lo que se guarda tiene que volver entero, y lo que no cuadra se descarta. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../ayuda/inline.mjs';

// Lo mínimo del navegador que miran al cargarse los módulos de la app
// Los relojes de la app no dejarían terminar la prueba
(globalThis as any).setInterval = () => 0;
(globalThis as any).window ??= globalThis; (globalThis as any).devicePixelRatio ??= 1; (globalThis as any).addEventListener ??= () => {}; (globalThis as any).document ??= { hidden: false, addEventListener() {}, documentElement: { dataset: {}, style: { setProperty() {} }, classList: { toggle() {} } }, createElement: () => ({ style: {}, getContext: () => null }) }; (globalThis as any).matchMedia ??= () => ({ matches: false, addEventListener() {} });
const mem = new Map<string, string>();
(globalThis as any).localStorage ??= { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, String(v)), removeItem: (k: string) => void mem.delete(k), clear: () => mem.clear() };
const { makeBackup, readBackup, restore } = await import('../../src/state/backup.ts'), { trips, keepTrip, openKept, dropTrip } = await import('../../src/state/trip.ts'), { picks, setPicks } = await import('../../src/state/explore.ts');
const { planTrip, orderOf, straight } = await import('../../src/explore/planner.ts');
type Sight = import('../../src/api/explore.ts').Sight;

const C: [number, number] = [-5.567, 42.5987], mk = (id: string, dx: number, o: Partial<Sight> = {}): Sight => ({ id, name: id, at: [C[0] + dx / 81900, C[1]], kind: 'historia', importance: 0.5, sources: ['datos'], ...o });

test('copia de seguridad: los viajes guardados vuelven con sus sitios, su orden y sus tiempos', () => {
  const pool = [mk('Catedral', 100, { wheelchair: 'sí', price: 7 }), mk('Basílica', 600), mk('Ruta', 900, { kind: 'sendero', trail: { km: 6.2, ring: true, ref: 'PR 1', net: 'lwn' } })];
  const prefs = { start: C, startAt: new Date('2026-12-30T10:00').getTime(), days: 1, minutes: 480, mode: 'foot' as const, pace: 'normal' as const, maxKm: 5, meal: 0, parking: 0, night: 0, perKm: 0, lunch: true, dinner: false, people: 1, access: true, rest: true };
  const mx = straight([C, ...pool.map((s) => s.at)], 'foot'); mx.min[1][2] = Infinity;
  const trip = planTrip(pool, mx, prefs), form: any = { stages: [{ name: 'León', at: C, days: 1 }], date: '2026-12-30', leave: 600, minutes: 480, mode: 'foot', pace: 'normal', maxKm: 5, kinds: [], freeOnly: false, knownPrice: false, budget: null, meal: 0, parking: 0, night: 0, lunch: true, dinner: false, people: 1, usePicks: false, access: true, rest: true };
  assert.ok(keepTrip({ id: 'v1', name: 'León', t: 1, form, parts: [{ stage: form.stages[0], prefs, pool, mx, order: orderOf(trip), trip }] }));
  setPicks([pool[2]]);
  const text = makeBackup(), b = readBackup(text)!;
  assert.equal(b.trips.length, 1, 'el viaje está en la copia');
  dropTrip('v1'); setPicks([]);
  assert.match(restore(b), /1 viaje/);
  assert.equal(trips.value.length, 1);
  const back = openKept(trips.value[0]), p = back.parts[0];
  assert.deepEqual(p.order, orderOf(trip));
  assert.deepEqual(p.trip.days[0].events.map((e) => e.kind), trip.days[0].events.map((e) => e.kind));
  assert.equal(p.mx.min[1][2], Infinity, 'un tramo sin camino sigue sin tenerlo');
  assert.equal(p.prefs.access, true);
  assert.deepEqual(p.pool[2].trail, { km: 6.2, ring: true, ref: 'PR 1', net: 'lwn' });
  assert.deepEqual(picks.value[0].trail, { km: 6.2, ring: true, ref: 'PR 1', net: 'lwn' });
});
test('copia de seguridad: un viaje con una matriz que no cuadra no se restaura', () => {
  const j = JSON.parse(makeBackup());
  j.trips[0].parts[0].mx.min.pop();
  assert.equal(readBackup(JSON.stringify(j))!.trips.length, 0);
  assert.equal(readBackup('{"app":"otra"}'), null);
  assert.equal(readBackup('no es json'), null);
});
