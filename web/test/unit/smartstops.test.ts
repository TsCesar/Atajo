import { test } from 'node:test';
import assert from 'node:assert/strict';
import { choose, defaultPrefs, detourEstimate, emptyMemory, freqGap, fuelSavings, insertIndex, interpret, needs, reason, reasonFor, remember, type Candidate, type Context } from '../../src/nav/smartstops.ts';

const H = 3600, T = 1_800_000_000_000;
const ctx = (o: Partial<Context> = {}): Context => ({ now: T, hour: 11, driven: 2.1 * H, leftS: 2 * H, leftM: 200_000, d: 100_000, toNext: 5000, speed: 30, ...o });
const area: Candidate = { id: 'area', name: 'Área de servicio La Venta', cats: ['rest', 'fuel', 'food', 'wc'], at: [-3, 40], d: 104_200, off: 150, open: true };
const far: Candidate = { id: 'lejos', name: 'Gasolinera lejana', cats: ['fuel'], at: [-3, 40], d: 104_000, off: 4000, open: true };

test('tras dos horas al volante propone descansar en un área cercana', () => {
  const p = choose([area, far], ctx(), defaultPrefs(), emptyMemory());
  assert.equal(p?.c.id, 'area');
  assert.equal(p?.cat, 'rest');
  assert.ok(p!.detour < 180, `desvío ${p!.detour} s`);
});

test('sin necesidad no propone nada, aunque haya pasado el intervalo', () => {
  const prefs = { ...defaultPrefs(), freq: 15 as const };
  assert.equal(choose([area], ctx({ driven: 20 * 60, leftM: 50_000, leftS: 20 * 60 }), prefs, emptyMemory()), null);
});

test('nunca cerca de una maniobra (25 s antes), ni desactivado', () => {
  assert.equal(choose([area], ctx({ toNext: 300 }), defaultPrefs(), emptyMemory()), null);
  assert.equal(choose([area], ctx({ toNext: 700, speed: 33 }), defaultPrefs(), emptyMemory()), null, 'a 120 km/h, 700 m son 21 s');
  assert.ok(choose([area], ctx({ toNext: 400, speed: 13 }), defaultPrefs(), emptyMemory()), 'en ciudad a 47 km/h, 400 m son 30 s');
  assert.equal(choose([area], ctx({ toNext: 200, speed: 5 }), defaultPrefs(), emptyMemory()), null, 'nunca a menos de 250 m');
  assert.equal(choose([area], ctx(), { ...defaultPrefs(), freq: 'off' }, emptyMemory()), null);
});

test('respeta la frecuencia elegida y no repite el mismo sitio', () => {
  const pick = choose([area], ctx(), defaultPrefs(), emptyMemory())!;
  const m = remember(emptyMemory(), pick, 'shown', T);
  assert.equal(choose([area], ctx({ now: T + 5 * 60e3 }), defaultPrefs(), m), null, 'en modo relevante, 20 min entre propuestas');
  assert.equal(choose([area], ctx({ now: T + 30 * 60e3 }), defaultPrefs(), m), null, 'el mismo sitio no se repite en 2 h');
  const other = { ...area, id: 'otra', d: 110_000 };
  assert.equal(choose([area, other], ctx({ now: T + 30 * 60e3 }), defaultPrefs(), m)?.c.id, 'otra');
});

test('frecuencia a medida: respeta los minutos elegidos y no admite valores absurdos', () => {
  const prefs = { ...defaultPrefs(), freq: 90 };
  const m = remember(emptyMemory(), choose([area], ctx(), prefs, emptyMemory())!, 'shown', T);
  const other = { ...area, id: 'otra', d: 110_000 };
  assert.equal(choose([other], ctx({ now: T + 60 * 60e3 }), prefs, m), null, 'a los 60 min todavía no');
  assert.equal(choose([other], ctx({ now: T + 95 * 60e3 }), prefs, m)?.c.id, 'otra', 'a los 95 min sí');
  assert.deepEqual([freqGap('relevant'), freqGap(15), freqGap(2), freqGap(1000), freqGap(Number.NaN)], [20, 15, 10, 240, 20]);
});

test('el motivo sale de la misma necesidad, y el desvío máximo elegido se respeta', () => {
  assert.equal(reason('rest', ctx({ driven: 2.1 * H })), 'Llevas 2 h 6 min al volante');
  assert.equal(reason('rest', ctx({ driven: 1.2 * H, drivenM: 210_000 })), 'Llevas 210 km al volante');
  assert.equal(reason('food', ctx({ hour: 21 })), 'Es hora de cenar');
  assert.equal(reason('fuel', ctx({ leftM: 312_400 })), 'Quedan 312 km de viaje');
  // El área está a 150 m de la ruta: unos 87 s de desvío estimado
  assert.equal(choose([area], ctx(), { ...defaultPrefs(), maxDetour: 1 }, emptyMemory()), null, 'con 1 min como máximo no cabe');
  assert.ok(choose([area], ctx(), { ...defaultPrefs(), maxDetour: 2 }, emptyMemory()), 'con 2 min sí');
});

test('lo que queda detrás, demasiado cerca, cerrado o con mucho desvío no se propone', () => {
  for (const c of [{ ...area, d: 99_000 }, { ...area, d: 101_000 }, { ...area, open: false }, { ...area, off: 6000 }]) assert.equal(choose([c], ctx(), defaultPrefs(), emptyMemory()), null, JSON.stringify(c));
});

test('a la hora de comer en un viaje largo propone restaurante', () => {
  const rest: Candidate = { id: 'casa-pepe', name: 'Casa Pepe', cats: ['food'], at: [-3, 40], d: 108_000, off: 300, open: true };
  const p = choose([rest], ctx({ hour: 14, driven: 50 * 60 }), defaultPrefs(), emptyMemory());
  assert.equal(p?.cat, 'food');
  assert.equal(choose([rest], ctx({ hour: 11, driven: 50 * 60 }), defaultPrefs(), emptyMemory()), null);
});

test('descartar una categoría la silencia un rato y enseña al motor', () => {
  const pick = choose([area], ctx(), defaultPrefs(), emptyMemory())!;
  let m = remember(remember(emptyMemory(), pick, 'shown', T), pick, 'dismissed', T);
  const other = { ...area, id: 'otra', cats: ['rest' as const], d: 120_000 };
  assert.equal(choose([other], ctx({ now: T + 25 * 60e3 }), defaultPrefs(), m), null, 'descanso descartado hace 25 min');
  assert.ok(choose([other], ctx({ now: T + 50 * 60e3 }), defaultPrefs(), m), 'pasados 45 min vuelve');
  m = remember(m, pick, 'dismissed', T);
  m = remember(m, pick, 'dismissed', T);
  const a = choose([other], ctx({ now: T + 50 * 60e3 }), defaultPrefs(), m)!, b = choose([other], ctx({ now: T + 50 * 60e3 }), defaultPrefs(), emptyMemory())!;
  assert.ok(a.score < b.score, 'tras varios descartes pesa menos');
  assert.equal(choose([other], ctx({ now: T + 50 * 60e3 }), { ...defaultPrefs(), learn: false }, m)!.score, b.score, 'sin aprendizaje no influye');
});

test('desvío estimado y posición de la parada nueva', () => {
  assert.equal(detourEstimate(0), 60);
  assert.ok(detourEstimate(1100) > 250 && detourEstimate(1100) < 300);
  assert.equal(insertIndex([50_000], 20_000), 0, 'solo destino: va delante');
  assert.equal(insertIndex([30_000, 80_000, 120_000], 50_000), 1, 'entre la primera y la segunda');
  assert.equal(insertIndex([30_000, 80_000, 120_000], 200_000), 2, 'nunca detrás del destino');
  assert.equal(insertIndex([30_000, 80_000], 10_000), 0);
});

test('las necesidades siguen las recomendaciones de descanso (dos horas o 200 km)', () => {
  assert.equal(needs(ctx({ driven: 30 * 60 })).rest, 0);
  assert.equal(needs(ctx({ driven: 2 * H })).rest, 1);
  assert.equal(needs(ctx({ driven: 80 * 60, drivenM: 205_000 })).rest, 1, '200 km antes de las dos horas');
  assert.equal(needs(ctx({ driven: 80 * 60, drivenM: 100_000 })).rest, 0);
  assert.equal(needs(ctx({ leftM: 300_000 })).fuel, 0.5);
});

test('gasolineras: el ahorro real descuenta el desvío y una mucho más barata se propone aunque quede depósito', () => {
  const st = (id: string, price: number, off: number): Candidate => ({ id, name: id, cats: ['fuel'], at: [-3, 40], d: 104_000 + off, off, open: true, price });
  const l = fuelSavings([st('a', 1.55, 100), st('b', 1.52, 100), st('c', 1.5, 100), st('barata', 1.38, 200), st('lejos', 1.38, 9000)], 40, 6.5);
  const by = Object.fromEntries(l.map((x) => [x.id, x.saving]));
  // mediana 1,50 → (1,50 − 1,38) × 40 l = 4,80 €; desvío 0,4 km × 6,5 l/100 km × 1,38 € = 0,04 €
  assert.equal(by.barata, 4.76);
  assert.ok(by.lejos! < by.barata!, 'la lejana ahorra menos: 18 km de ida y vuelta');
  assert.ok(by.a! < 0, 'la cara no ahorra');
  assert.deepEqual(fuelSavings([st('a', 1.5, 1), st('b', 1.4, 1)], 40, 6), [st('a', 1.5, 1), st('b', 1.4, 1)], 'con menos de tres precios no hay media fiable');
  // Quedan 120 km (no hace falta repostar): solo se propone si el ahorro es claro
  const c = ctx({ leftM: 120_000, driven: 20 * 60 });
  const pick = choose(l.filter((x) => x.id !== 'lejos'), c, { ...defaultPrefs(), freq: 30 }, emptyMemory());
  assert.equal(pick?.c.id, 'barata');
  assert.match(reasonFor(pick!, c), /^Ahorras unos 4,76 € al repostar$/);
  assert.equal(choose([st('a', 1.55, 100)], c, { ...defaultPrefs(), freq: 30 }, emptyMemory()), null, 'sin ahorro y sin necesidad, nada');
});

test('nuevas categorías: aparcamiento solo cerca del destino y si se elige; alojamiento de noche', () => {
  const parking: Candidate = { id: 'p', name: 'Parking Centro', cats: ['parking'], at: [-3, 40], d: 101_000, off: 80, open: null };
  const prefs = { ...defaultPrefs(), cats: { ...defaultPrefs().cats, parking: true } };
  assert.equal(choose([parking], ctx({ leftM: 1500, leftS: 200 }), defaultPrefs(), emptyMemory()), null, 'desactivado por defecto');
  assert.equal(choose([parking], ctx({ leftM: 1500, leftS: 200 }), prefs, emptyMemory())?.cat, 'parking', 'a 1,5 km del destino y el parking a 500 m de él');
  assert.equal(choose([{ ...parking, d: 100_200 }], ctx({ leftM: 1500, leftS: 200 }), prefs, emptyMemory()), null, 'a 1,3 km del destino: demasiado lejos para dejar el coche');
  assert.equal(choose([parking], ctx({ leftM: 40_000 }), prefs, emptyMemory()), null, 'lejos del destino no tiene sentido');
  const hotel: Candidate = { id: 'h', name: 'Hostal La Ruta', cats: ['hotel'], at: [-3, 40], d: 104_000, off: 300, open: null };
  const hp = { ...defaultPrefs(), cats: { ...defaultPrefs().cats, hotel: true } };
  assert.equal(choose([hotel], ctx({ hour: 23, leftS: 3 * H }), hp, emptyMemory())?.cat, 'hotel');
  assert.equal(choose([hotel], ctx({ hour: 11, driven: 2.1 * H }), hp, emptyMemory()), null, 'de día y tras dos horas, descanso, no hotel');
  assert.equal(choose([hotel], ctx({ hour: 23, leftS: 40 * 60 }), hp, emptyMemory()), null, 'si queda poco viaje, se llega');
});

test('responder de palabra: solo lo claro cuenta', () => {
  for (const t of ['Añadir', 'sí', 'vale', 'Sí, añádela', 'para aquí']) assert.equal(interpret(t), 'yes', t);
  for (const t of ['no', 'ahora no', 'Descártala', 'paso']) assert.equal(interpret(t), 'no', t);
  for (const t of ['no, no añadas', 'mmm', '', 'qué tiempo hace']) assert.equal(interpret(t), null, t);
});
