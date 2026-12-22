import { test } from 'node:test';
import assert from 'node:assert/strict';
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
