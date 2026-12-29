/**
 * La hora de cada sitio. Se comprueba con el teléfono puesto en cuatro husos: el resultado no puede depender de dónde esté quien pregunta.
 * Los horarios de verano y las diferencias son los de la lista oficial de la IANA; las salidas del sol, las del Observatorio Astronómico Nacional.
 */
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { alsoThere, clockShift, momentIn, offsetAt, openAt, sameClock, thereAt, thereIn, whereAt, zoneOf } from '../../src/util/zone.ts';
import { ZONES } from '../../src/util/zonas.gen.ts';
import { openState, sunTimes } from '../../src/util/hours.ts';
import type { Truck } from '../../src/truck/rules.ts';
import { KINDS } from '../../src/truck/profiles.ts';
import { reportOf } from '../../src/truck/check.ts';
import { fmtDay } from '../../src/nav/phrases.ts';
import { activeAt, type CalRow } from '../../src/truck/calendar.ts';
import { banned } from '../../src/truck/abroad.ts';
import { Line, type LngLat } from '../../src/util/geo.ts';

const own = process.env.TZ, PHONES = ['Europe/Madrid', 'UTC', 'America/New_York', 'Asia/Tokyo'];
after(() => { if (own === undefined) delete process.env.TZ; else process.env.TZ = own; });
/** Lo mismo con el teléfono en cada huso. */
const everywhere = (f: (phone: string) => void) => { for (const z of PHONES) { process.env.TZ = z; f(z); } process.env.TZ = 'Europe/Madrid'; };
const at = (x: string) => new Date(x).getTime();
const P: Record<string, LngLat> = {
  madrid: [-3.7038, 40.4168], lisboa: [-9.1393, 38.7223], elvas: [-7.163, 38.881], badajoz: [-6.9706, 38.8794], tenerife: [-16.2546, 28.4682], ceuta: [-5.3162, 35.8894], azores: [-25.6687, 37.7412],
  nuevaYork: [-73.9857, 40.7484], fenix: [-112.074, 33.4484], denver: [-104.99, 39.7392], bali: [115.1889, -8.4095], katmandu: [85.324, 27.7172], londres: [-0.1276, 51.5072], tokio: [139.6917, 35.6895], pekin: [116.4074, 39.9042], urumqi: [87.6177, 43.7928],
};

test('huso de cada sitio: el del país y, donde hay varios, el que toca', () => {
  assert.deepEqual(['madrid', 'badajoz', 'lisboa', 'elvas', 'tenerife', 'azores'].map((k) => zoneOf(P[k])), ['Europe/Madrid', 'Europe/Madrid', 'Europe/Lisbon', 'Europe/Lisbon', 'Atlantic/Canary', 'Atlantic/Azores']);
  assert.deepEqual(['nuevaYork', 'denver', 'fenix', 'bali', 'katmandu', 'tokio'].map((k) => zoneOf(P[k])), ['America/New_York', 'America/Denver', 'America/Phoenix', 'Asia/Makassar', 'Asia/Kathmandu', 'Asia/Tokyo']);
  assert.equal(zoneOf(P.urumqi), 'Asia/Shanghai', 'en toda China rige la hora de Pekín');
  assert.equal(offsetAt(P.ceuta, at('2026-07-01T12:00Z')), 120);
});

test('diferencia con la hora universal: invierno, verano y husos de media hora', () => {
  const winter = at('2026-12-29T12:00Z'), summer = at('2026-07-01T12:00Z');
  everywhere(() => {
    assert.deepEqual(['madrid', 'lisboa', 'tenerife', 'azores', 'nuevaYork', 'katmandu', 'tokio'].map((k) => offsetAt(P[k], winter)), [60, 0, 0, -60, -300, 345, 540]);
    assert.deepEqual(['madrid', 'lisboa', 'tenerife', 'azores', 'nuevaYork', 'fenix', 'katmandu'].map((k) => offsetAt(P[k], summer)), [120, 60, 60, 0, -240, -420, 345]);
  });
  // Semanas en las que Europa y Estados Unidos no han cambiado a la vez
  assert.equal(offsetAt(P.nuevaYork, at('2026-03-20T12:00Z')), -240); assert.equal(offsetAt(P.madrid, at('2026-03-20T12:00Z')), 60);
});

test('el reloj de allí: día y hora del sitio con el teléfono en cualquier huso', () => {
  const t = at('2027-01-01T00:30+01:00'), read = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  everywhere((phone) => {
    assert.equal(read(thereAt(P.madrid, t)), '2027-1-1 0:30', phone); assert.equal(read(thereAt(P.lisboa, t)), '2026-12-31 23:30', phone);
    assert.equal(read(thereAt(P.nuevaYork, t)), '2026-12-31 18:30', phone); assert.equal(read(thereAt(P.tokio, t)), '2027-1-1 8:30', phone); assert.equal(read(thereIn('FR', t)), '2027-1-1 0:30', phone);
  });
  // La noche del cambio de hora en el teléfono no corre la hora de un sitio que no cambia ese día
  for (const x of ['2026-03-29T00:30Z', '2026-03-29T01:30Z', '2026-10-25T00:30Z', '2026-10-25T01:30Z']) assert.equal(thereAt(P.tokio, at(x)).getHours(), (new Date(x).getUTCHours() + 9) % 24, x);
});

test('abierto ahora: cuenta la hora del sitio, no la del teléfono', () => {
  const farmacia = 'Mo-Fr 09:00-19:00; Sa,Su,PH off', cena = 'Mo-Su 11:00-23:00';
  everywhere((phone) => {
    // 19:30 en Madrid son las 18:30 en Lisboa
    const t = at('2026-12-29T19:30+01:00');
    assert.equal(openAt(farmacia, P.lisboa, t)!.open, true, phone); assert.equal(openAt(farmacia, P.badajoz, t)!.open, false, phone); assert.equal(openAt(farmacia, P.elvas, t)!.open, true, phone); assert.equal(openAt(farmacia, P.tenerife, t)!.open, true, phone);
    // 3:00 en Madrid son las 21:00 del día anterior en Nueva York
    assert.equal(openAt(cena, P.nuevaYork, at('2026-12-29T03:00+01:00'))!.open, true, phone); assert.equal(openAt(cena, P.madrid, at('2026-12-29T03:00+01:00'))!.open, false, phone);
    // El festivo también es el de allí: a las 0:30 del 1 de enero de Madrid, en Lisboa todavía es 31
    assert.equal(openAt('Mo-Su 09:00-24:00; PH off', P.lisboa, at('2027-01-01T00:30+01:00'))!.open, true, phone); assert.equal(openAt('Mo-Su 00:00-24:00; PH off', P.madrid, at('2027-01-01T00:30+01:00'))!.open, false, phone);
  });
  assert.equal(openAt(farmacia, P.lisboa, at('2026-12-29T19:30+01:00'))!.text, 'Abierto, cierra a las 19:00, hora de allí');
  assert.equal(openAt(farmacia, P.madrid, at('2026-12-29T18:30+01:00'))!.text, 'Abierto, cierra a las 19:00', 'en el mismo huso no hace falta decirlo');
  assert.equal(openAt('24/7', P.nuevaYork, at('2026-12-29T18:30+01:00'))!.text, 'Abierto 24 horas', 'sin horas no hay nada que aclarar');
  assert.equal(openAt('previa cita', P.lisboa), null);
});

test('de sol a sol: la puesta del sol, en la hora de allí', () => {
  // 29 de diciembre: el sol se pone hacia las 17:22 en Lisboa y hacia las 17:56 en Madrid
  everywhere((phone) => {
    const d = thereAt(P.lisboa, at('2026-12-29T12:00Z')), [, set] = sunTimes(d, P.lisboa, whereAt(P.lisboa, at('2026-12-29T12:00Z')).off), [, madrid] = sunTimes(d, P.madrid, 60);
    assert.ok(Math.abs(set - (17 * 60 + 22)) <= 4, `${phone}: ${set}`); assert.ok(Math.abs(madrid - (17 * 60 + 56)) <= 4, `${phone}: ${madrid}`);
    assert.equal(openAt('sunrise-sunset', P.lisboa, at('2026-12-29T17:10Z'))!.open, true, phone); assert.equal(openAt('sunrise-sunset', P.lisboa, at('2026-12-29T17:40Z'))!.open, false, phone);
    // Un viaje guarda ya las horas de allí
    assert.equal(openState('sunrise-sunset', new Date(2026, 11, 29, 17, 10), whereAt(P.lisboa, at('2026-12-29T17:10Z')))!.open, true, phone); assert.equal(openState('sunrise-sunset', new Date(2026, 11, 29, 17, 40), whereAt(P.lisboa, at('2026-12-29T17:40Z')))!.open, false, phone);
  });
});

test('una fecha sin huso de una fuente española es la hora de España', () => {
  everywhere((phone) => {
    assert.equal(momentIn('ES', '2026-12-23T13:26:07'), at('2026-12-23T13:26:07+01:00'), phone); assert.equal(momentIn('ES', '2026-07-23T13:26'), at('2026-07-23T13:26+02:00'), phone);
    assert.equal(momentIn('ES', '2026-12-23T13:26:07Z'), at('2026-12-23T13:26:07Z'), phone); assert.ok(Number.isNaN(momentIn('ES', 'mañana')), phone);
  });
});

test('el día de unos datos es el mismo en todas partes', () => {
  everywhere((phone) => { assert.equal(fmtDay('2026-12-22'), '22 de diciembre de 2026', phone); assert.equal(fmtDay('2026-12-22', true), '22/12/2026', phone); });
});

test('la llegada a un sitio de otro huso se dice en los dos relojes', () => {
  process.env.TZ = 'Europe/Madrid';
  const t = at('2026-12-29T14:40+01:00');
  assert.equal(alsoThere(P.lisboa, t), ', las 13:40 allí'); assert.equal(alsoThere(P.badajoz, t), '');
  assert.deepEqual([clockShift(P.badajoz, P.lisboa, t), clockShift(P.lisboa, P.madrid, t), clockShift(P.madrid, P.tenerife, t), clockShift(P.madrid, P.badajoz, t)], [-60, 60, -60, 0], 'en un viaje por etapas se gana o se pierde esa hora'); assert.ok(sameClock(P.madrid, t) && !sameClock(P.londres, t));
});

test('camiones: las prohibiciones valen a la hora del país, no a la del teléfono', () => {
  const row: CalRow = { r: 'A-6', a: [22.3, 'Las Rozas'], b: [6.8, 'Madrid'], h: [[1260, 1380]], w: 'mma7.5', d: ['2026-12-27'], m: 'Domingo' }, c = { festivos: [] };
  everywhere((phone) => {
    assert.ok(activeAt(row, c, at('2026-12-27T21:30+01:00')) && !activeAt(row, c, at('2026-12-27T20:30+01:00')) && !activeAt(row, c, at('2026-12-27T23:30+01:00')), phone);
    assert.ok(banned('FR', at('2026-10-10T22:30+02:00')) && !banned('FR', at('2026-10-10T21:30+02:00')), phone);
    // La misma señal (de 8:00 a 20:00) a uno y otro lado de la raya, a las 20:30 de Badajoz, que son las 19:30 de Elvas: allí prohíbe y aquí solo se avisa de que existe
    const truck: Truck = { id: 'x', name: 'x', ...structuredClone(KINDS.rigido.make), kind: 'rigido' }, when = new Date('2026-12-28T20:30+01:00');
    const [elvas, badajoz] = [P.elvas, P.badajoz].map((p) => reportOf([{ rule: { c: ['hgv=no @ (08:00-20:00)'] }, name: 'x', d: 10, dir: 1 }], new Line([p, [p[0] + 0.001, p[1]]]), truck, when, { date: '2026-12-22', missing: [] }));
    assert.deepEqual([elvas.blocks.length, badajoz.blocks.length], [1, 0], phone); assert.match(badajoz.warnings[0].issues[0].text, /^Restricción con horario/, phone);
  });
});

test('teléfono sin poner al día: el nombre antiguo del huso, y si tampoco, la hora del teléfono', () => {
  const kiev: LngLat = [30.5234, 50.4501], real = Intl.DateTimeFormat, t = at('2026-12-15T12:00Z');
  try {
    (Intl as any).DateTimeFormat = function (l: string, o: any) { if (o?.timeZone === 'Europe/Kyiv' || o?.timeZone === 'Asia/Tbilisi') throw new RangeError('Invalid time zone'); return new real(l, o); };
    assert.equal(offsetAt(kiev, t), 120, 'Europe/Kiev'); const tiflis: LngLat = [44.793, 41.7151];
    assert.equal(offsetAt(tiflis, t), null); assert.equal(thereAt(tiflis, t).getTime(), t); assert.ok(sameClock(tiflis, t), 'sin saberlo no se dice «hora de allí»');
  } finally { Intl.DateTimeFormat = real; }
});

test('lista de husos: todos los países, y todos los nombres existen', () => {
  const rows = ZONES.split(';').map((l) => l.split(' ')); assert.ok(rows.length > 240);
  for (const [cc, ...z] of rows) { assert.match(cc, /^[A-Z]{2}$/); assert.ok(z.length >= 1, cc); for (const n of z) assert.doesNotThrow(() => new Intl.DateTimeFormat('en-US', { timeZone: n }), `${cc} ${n}`); }
});
