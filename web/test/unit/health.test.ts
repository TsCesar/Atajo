import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Health, serviceKind, Usage } from '../../src/api/health.ts';

const T = 1_800_000_000_000;

test('pocas muestras no bastan para alarmar', () => {
  const h = new Health();
  h.record('a', false, 100, T);
  h.record('a', false, 100, T);
  assert.equal(h.state(T), 'ok');
});

test('muchos fallos: sin conexión; algunos o lentitud: débil', () => {
  const h = new Health();
  for (let i = 0; i < 6; i++) h.record('a', i === 0, 300, T + i);
  assert.equal(h.state(T + 10), 'down');
  const w = new Health();
  for (let i = 0; i < 10; i++) w.record('a', i % 3 !== 0, 300, T + i);
  assert.equal(w.state(T + 20), 'weak', '4 de 10 fallan');
  const slow = new Health();
  for (let i = 0; i < 6; i++) slow.record('a', true, 6000, T + i);
  assert.equal(slow.state(T + 10), 'weak', 'mediana de 6 s');
  const fine = new Health();
  for (let i = 0; i < 8; i++) fine.record('a', true, 400, T + i);
  assert.equal(fine.state(T + 10), 'ok');
});

test('lo viejo caduca y se recupera solo', () => {
  const h = new Health();
  for (let i = 0; i < 6; i++) h.record('a', false, 100, T + i);
  assert.equal(h.state(T + 100), 'down');
  assert.equal(h.state(T + 200_000), 'ok', 'pasada la ventana de 2 minutos');
});

test('un servicio que falla tres veces seguidas descansa un minuto', () => {
  const h = new Health();
  h.record('x', false, 1, T);
  h.record('x', false, 1, T);
  assert.equal(h.resting('x', T), false);
  h.record('x', false, 1, T);
  assert.equal(h.resting('x', T + 1000), true);
  assert.equal(h.resting('x', T + 61_000), false);
  assert.equal(h.resting('otro', T), false);
});

test('uso por servicio y día, con 31 días como mucho', () => {
  const u = new Usage();
  for (let i = 0; i < 40; i++) u.count('photon.komoot.io', T - i * 86_400_000);
  u.count('photon.komoot.io', T);
  u.count('overpass-api.de', T);
  assert.equal(Object.keys(u.days).length, 31);
  assert.deepEqual(u.total(1, T), [['photon.komoot.io', 2], ['overpass-api.de', 1]]);
  assert.equal(u.total(7, T)[0][1], 8);
  assert.equal(new Usage({ x: { a: 1 } } as any).days.x.a, 1);
  assert.equal(serviceKind('valhalla1.openstreetmap.de'), 'rutas');
  assert.equal(serviceKind('ejemplo.com'), 'otros', 'lo que no se conoce no se enseña con su nombre');
});

test('un servicio saturado (5xx, 429) no es falta de conexión, pero descansa', () => {
  const h = new Health();
  for (let i = 0; i < 8; i++) h.record('overpass-api.de', true, 900, T + i, false);
  assert.equal(h.state(T + 10), 'ok', 'llegan respuestas: hay red');
  assert.equal(h.resting('overpass-api.de', T + 10), true);
  h.record('overpass-api.de', true, 300, T + 20);
  assert.equal(h.resting('overpass-api.de', T + 21), true, 'el descanso dura su minuto');
});

test('un servidor colgado no es quedarse sin conexión si los demás contestan', () => {
  const h = new Health(), T = 1_000_000;
  // Cuatro búsquedas con Photon colgado (7 s) mientras los paquetes llegan bien
  for (let i = 0; i < 4; i++) {
    h.record('datos', true, 300, T + i * 10_000 + 300);
    h.record('photon', false, 7000, T + i * 10_000 + 7000);
    h.record('photon', false, 7000, T + i * 10_000 + 7000);
  }
  assert.equal(h.state(T + 40_000), 'ok');
  // Si de verdad se va la red, nadie contesta mientras tanto y sí cuenta
  for (let i = 0; i < 8; i++) for (const host of ['datos', 'photon', 'carto']) h.record(host, false, 7000, T + 50_000 + i * 8000);
  assert.equal(h.state(T + 110_000), 'down');
});
