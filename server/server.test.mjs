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

test('frena por dirección aunque cada envío use una clave nueva', async () => {
  const x = await up({ perHour: 100, perIpHour: 5 });
  const codes = [];
  for (let i = 0; i < 7; i++) codes.push((await x.call('POST', '/reports', `clave-nueva-${String(i).padStart(10, '0')}`, radar(`id${String(i).padStart(4, '0')}`, -3.7 + i * 0.01))).status);
  assert.deepEqual(codes, [201, 201, 201, 201, 201, 429, 429]);
  const st = (await x.call('GET', '/')).json;
  assert.equal(st.frenadas, 2);
  x.s.close();
});

test('tope de avisos vivos, coordenadas resumidas y cabeceras de seguridad', async () => {
  const x = await up({ maxLive: 2 });
  await x.call('POST', '/reports', A, radar('aaa111', -3.71234567, 40.41234567));
  await x.call('POST', '/reports', B, radar('bbb222', -3.6));
  assert.equal((await x.call('POST', '/reports', C, radar('ccc333', -3.5))).status, 503);
  const [r] = (await x.list()).filter((y) => y.id === 'aaa111');
  assert.deepEqual([r.lng, r.lat], [-3.7123, 40.4123], 'unos 10 m de precisión');
  const res = await fetch(`http://127.0.0.1:${x.s.address().port}/reports?bbox=-4,40,-3,41`);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/);
  x.s.close();
});

test('un archivo dañado no impide arrancar', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'avisos-')), file = path.join(dir, 'avisos.json');
  fs.writeFileSync(file, '{ esto no es json');
  const x = await up({ file });
  assert.deepEqual(await x.list(), []);
  assert.ok(fs.readdirSync(dir).some((f) => f.startsWith('avisos.json.dañado-')), 'se aparta para revisarlo');
  x.s.close();
});

test('lugares: un aviso queda pendiente, se apoya, lo decide la moderación y solo lo aprobado sale', async () => {
  const admin = 'moderador-de-pruebas-123456', x = await up({ admin });
  const aviso = (id, extra = {}) => ({ id, kind: 'cerrado', place: { id: 'osm:n1', name: 'Bar Pepe', lng: -5.57, lat: 42.6, cc: 'ES' }, text: 'Cerró en verano', ...extra });
  const a = await x.call('POST', '/lugares/avisos', A, aviso('aviso001'));
  assert.equal(a.status, 201); assert.equal(a.json.estado, 'pendiente');
  const b = await x.call('POST', '/lugares/avisos', B, aviso('aviso002'));
  assert.deepEqual([b.status, b.json.id, b.json.apoyos], [200, 'aviso001', 2], 'dos personas sobre lo mismo: un aviso con dos apoyos');
  assert.deepEqual((await x.call('GET', '/lugares/correcciones')).json, [], 'sin aprobar no sale, por muchos apoyos que tenga');
  const base = `http://127.0.0.1:${x.s.address().port}`, auth = { Authorization: `Bearer ${admin}`, 'Content-Type': 'application/json' };
  assert.equal((await fetch(`${base}/lugares/pendientes`)).status, 401);
  const pend = await (await fetch(`${base}/lugares/pendientes`, { headers: auth })).json();
  assert.equal(pend.length, 1); assert.equal(pend[0].by, undefined, 'no se enseña de quién es');
  assert.equal((await fetch(`${base}/lugares/avisos/aviso001/decidir`, { method: 'POST', body: '{"aprobar":true}' })).status, 401);
  assert.equal((await fetch(`${base}/lugares/avisos/aviso001/decidir`, { method: 'POST', headers: auth, body: '{"aprobar":true}' })).status, 200);
  const l = (await x.call('GET', '/lugares/correcciones')).json;
  assert.equal(l.length, 1); assert.equal(l[0].kind, 'cerrado'); assert.equal(JSON.stringify(l).includes('apoyos'), false);
  assert.equal((await x.call('GET', '/lugares/avisos/aviso001', A)).json.estado, 'aprobado');
  assert.equal((await x.call('GET', '/lugares/avisos/aviso001', C)).status, 404, 'solo lo ve quien lo envió');
  x.s.close();
});

test('lugares: validación de los avisos y freno al abuso', async () => {
  const x = await up({}), place = { id: 'lp:g1', name: 'Tienda <b>X</b>', lng: 2.1, lat: 41.4 };
  assert.equal((await x.call('POST', '/lugares/avisos', A, { id: 'aviso010', kind: 'inventado', place })).status, 400);
  assert.equal((await x.call('POST', '/lugares/avisos', A, { id: 'aviso011', kind: 'horario', place, text: '' })).status, 400, 'un horario nuevo necesita el horario');
  assert.equal((await x.call('POST', '/lugares/avisos', A, { id: 'aviso012', kind: 'ubicacion', place })).status, 400, 'mover un sitio necesita la posición');
  assert.equal((await x.call('POST', '/lugares/avisos', A, { id: 'aviso013', kind: 'ubicacion', place, lng: 2.2, lat: 41.41 })).status, 201);
  const codes = [];
  for (let i = 0; i < 16; i++) codes.push((await x.call('POST', '/lugares/avisos', C, { id: `masivo${String(i).padStart(3, '0')}`, kind: 'cerrado', place: { ...place, id: `lp:g${i + 10}`, lng: 2.1 + i * 0.01 } })).status);
  assert.equal(codes.filter((c) => c === 201).length, 15); assert.equal(codes.at(-1), 429);
  x.s.close();
});
