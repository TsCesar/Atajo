import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SkyLog, type Where } from '../../src/nav/skylog.ts';

const T = Date.UTC(2026, 11, 30, 10), on: Where = { online: true, nav: true, used: 14, view: 27, why: null }, off: Where = { ...on, online: false };
/** Una posición por segundo desde `a` hasta `b` (segundos). El reloj de las posiciones va por su cuenta. */
const drive = (l: SkyLog, a: number, b: number, w: Where, skew = 5e6) => { for (let s = a; s <= b; s++) l.fix(skew + s * 1000, T + s * 1000, 6, w); };

test('señal: un tramo por cada rato con internet o sin él, y lo que se ha esperado', () => {
  const l = new SkyLog(null, T);
  drive(l, 0, 600, on); drive(l, 601, 4200, off);
  assert.deepEqual(l.book.legs.map((x) => [x.online, x.n, x.worst, Math.round(x.acc)]), [[true, 601, 1, 6], [false, 3600, 1, 6]]);
  assert.equal(l.book.holes.length, 0, 'una posición por segundo no deja huecos');
});

test('señal: un receptor que da una posición cada cinco segundos no tiene huecos', () => {
  const l = new SkyLog(null, T);
  for (let s = 0; s <= 600; s += 5) l.fix(s * 1000, T + s * 1000, 12, off);
  assert.equal(l.book.holes.length, 0); assert.equal(l.book.legs[0].worst, 5);
});

test('señal: el hueco se apunta mientras dura, con los satélites y la causa de ese momento', () => {
  const l = new SkyLog(null, T);
  drive(l, 0, 60, off);
  for (let s = 63; s < 150; s += 3) l.beat(5e6 + s * 1000, T + s * 1000, { ...off, used: 0, view: 3, why: s < 80 ? null : 'sky' });
  assert.equal(l.book.holes.length, 1); assert.ok(l.book.holes[0].s > 80, 'aún no ha vuelto y ya consta');
  drive(l, 150, 200, off);
  const h = l.book.holes[0];
  assert.deepEqual([h.t, h.s, h.used, h.view, h.why], [T + 60e3, 90, 0, 3, 'sky']);
  assert.equal(l.book.legs[0].worst, 90);
});

test('señal: con la página dormida las posiciones esperan en la cola: si traen su hora, no hay hueco; si no las hubo, sí', () => {
  const l = new SkyLog(null, T);
  drive(l, 0, 10, off);
  for (let s = 11; s <= 70; s++) l.fix(5e6 + s * 1000, T + 70e3, 6, off);
  assert.equal(l.book.holes.length, 0);
  l.fix(5e6 + 130e3, T + 130e3, 6, off);
  assert.deepEqual(l.book.holes.map((h) => Math.round(h.s)), [60]);
});

test('señal: con la aplicación detrás y sin ruta el receptor se apaga a propósito, y eso no es perder nada', () => {
  const l = new SkyLog(null, T), idle = { ...on, nav: false };
  drive(l, 0, 10, idle); l.rest(); l.beat(5e6 + 900e3, T + 900e3, idle); drive(l, 1800, 1810, idle);
  assert.equal(l.book.holes.length, 0); assert.equal(l.book.legs.length, 2, 'media hora después es otro rato');
});

test('señal: que cambie la hora del teléfono no inventa ni tapa un hueco', () => {
  const l = new SkyLog(null, T);
  drive(l, 0, 60, off);
  for (let s = 61; s <= 120; s++) l.fix(5e6 + s * 1000, T - 3600e3 + s * 1000, 6, off);
  assert.equal(l.book.holes.length, 0);
});

test('señal: lo guardado se recupera, caduca a las dos semanas y no crece sin fin', () => {
  const l = new SkyLog(null, T); drive(l, 0, 5, on); l.refused(T + 6000, on);
  const back = new SkyLog(JSON.parse(JSON.stringify(l.book)), T + 864e5);
  assert.deepEqual(back.book, l.book); assert.equal(back.book.legs[0].out, 1);
  assert.equal(new SkyLog(l.book, T + 20 * 864e5).book.legs.length, 0);
  assert.deepEqual(new SkyLog({ legs: 'x' as never }, T).book, { legs: [], holes: [] });
  for (let i = 0; i < 300; i++) { l.fix(5e6 + i * 20e3 + 7000, T + i * 20e3, 6, i % 2 ? on : off); }
  assert.ok(l.book.legs.length <= 40 && l.book.holes.length <= 80);
  assert.doesNotMatch(JSON.stringify(l.book), /lat|lng/);
});
