import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bannedHere } from '../../src/nav/radars.ts';
import { validRows } from '../../src/state/reportRows.ts';

test('avisos de un servidor: solo pasa lo que tiene forma de aviso', () => {
  const good = { id: 'abc123', kind: 'radar', lat: 40.4, lng: -3.7, t: 1_700_000_000_000, votes: 2 };
  const rows = validRows([
    good,
    { ...good, id: 'x' },
    { ...good, id: '<img src=x onerror=alert(1)>' },
    { ...good, kind: '<script>' },
    { ...good, kind: 'constructor' },
    { ...good, lat: 'NaN' },
    { ...good, lat: 91 },
    { ...good, lng: Infinity },
    { ...good, t: 'ayer' },
    { ...good, id: 'abc124', votes: 1e9 },
    null,
    'texto',
  ]);
  assert.deepEqual(rows.map((r) => r.id), ['abc123', 'abc124']);
  assert.equal(rows[1].votes, 99);
  assert.deepEqual(validRows({ no: 'es una lista' }), []);
  assert.equal(validRows(Array(900).fill(good)).length, 500);
  assert.ok(validRows([{ ...good, t: Date.now() + 1e9 }])[0].t <= Date.now(), 'fechas del futuro se recortan');
});

test('radares y controles: ni se enseñan ni se marcan donde la ley no lo permite', () => {
  const at = { berlin: [13.405, 52.52], zurich: [8.54, 47.37], lyon: [4.835, 45.764], leon: [-5.567, 42.599], lisboa: [-9.139, 38.722], milan: [9.19, 45.464] } as Record<string, [number, number]>;
  for (const c of ['berlin', 'zurich', 'lyon']) { assert.equal(bannedHere('radar', at[c]), true, c); assert.equal(bannedHere('police', at[c]), true, c); assert.equal(bannedHere('accident', at[c]), false, c); }
  for (const c of ['leon', 'lisboa', 'milan']) assert.equal(bannedHere('radar', at[c]), false, c);
});
