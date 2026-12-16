// node --test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createServer } from './server.mjs';

const A = 'movil-de-ana-000001', B = 'movil-de-berto-0002', C = 'movil-de-carla-0003';
async function up(o = {}) {
  let t = 1e12;
  const s = createServer({ now: () => t, ...o });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${s.address().port}`;
  const call = async (method, p, key, body) => {
    const r = await fetch(url + p, { method, headers: { ...(key && { 'X-Atajo-Key': key }) }, body: body && JSON.stringify(body) });
    return { status: r.status, json: r.status === 204 ? null : await r.json() };
  };
  return { s, call, pass: (min) => (t += min * 60e3), list: async () => (await call('GET', '/reports?bbox=-4,40,-3,41')).json };
}
const radar = (id = 'abc123', lng = -3.7, lat = 40.4) => ({ id, kind: 'radar', lng, lat });

test('avisar, ver por zona, caducar', async () => {
  const x = await up();
  assert.equal((await x.call('POST', '/reports', A, radar())).status, 201);
  assert.deepEqual(await x.list(), [{ id: 'abc123', kind: 'radar', lng: -3.7, lat: 40.4, t: 1e12, votes: 0 }]);
  assert.deepEqual((await x.call('GET', '/reports?bbox=2,41,3,42')).json, []);
  x.pass(121);
  assert.deepEqual(await x.list(), []);
  x.s.close();
});

test('los votos alargan o retiran el aviso, uno por móvil', async () => {
  const x = await up();
  await x.call('POST', '/reports', A, radar());
  for (let i = 0; i < 3; i++) await x.call('POST', '/reports/abc123/vote', B, { still: true });
  assert.equal((await x.list())[0].votes, 1);
  x.pass(150);
  assert.equal((await x.list()).length, 1, 'confirmado dura más');
  const y = await up();
  await y.call('POST', '/reports', A, radar());
  await y.call('POST', '/reports/abc123/vote', B, { still: false });
  assert.equal((await y.list()).length, 1);
  await y.call('POST', '/reports/abc123/vote', C, { still: false });
  assert.equal((await y.list()).length, 0);
  x.s.close(); y.s.close();
});

test('el mismo radar avisado dos veces es uno confirmado', async () => {
  const x = await up();
  await x.call('POST', '/reports', A, radar());
  assert.equal((await x.call('POST', '/reports', B, radar('def456', -3.7005))).json.id, 'abc123');
  assert.equal((await x.list()).length, 1);
  assert.equal((await x.list())[0].votes, 1);
  x.s.close();
});

test('solo borra quien lo creó, y no se filtra la clave de nadie', async () => {
  const x = await up();
  await x.call('POST', '/reports', A, radar());
  assert.equal((await x.call('DELETE', '/reports/abc123', B)).status, 403);
  assert.ok(!JSON.stringify(await x.list()).includes('by'));
  assert.equal((await x.call('DELETE', '/reports/abc123', A)).status, 204);
  assert.equal((await x.list()).length, 0);
  x.s.close();
});

test('rechaza lo que no vale y frena a quien abusa', async () => {
  const x = await up({ perHour: 3 });
  for (const b of [{}, radar('X'), { ...radar(), kind: 'ovni' }, { ...radar(), kind: 'toString' }, { ...radar(), lat: 99 }, { ...radar(), lng: 'a' }]) assert.equal((await x.call('POST', '/reports', A, b)).status, 400, JSON.stringify(b));
  assert.equal((await x.call('POST', '/reports', '', radar())).status, 401);
  assert.equal((await x.call('GET', '/reports?bbox=-180,-90,180,90')).status, 400);
  assert.equal((await x.call('GET', '/otra')).status, 404);
  const s = [];
  for (let i = 0; i < 5; i++) s.push((await x.call('POST', '/reports', A, radar('aviso' + i, -3.7 + i * 0.01))).status);
  assert.deepEqual(s, [201, 201, 201, 429, 429]);
  x.s.close();
});

test('guarda en disco y lo recupera al arrancar', async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'atajo-')), 'avisos.json');
  const x = await up({ file });
  await x.call('POST', '/reports', A, radar());
  x.s.flush();
  x.s.close();
  const y = await up({ file });
  assert.equal((await y.list()).length, 1);
  y.s.close();
});
