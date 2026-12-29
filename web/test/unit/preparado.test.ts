// Lo que se deja a mano antes de la primera búsqueda: el directorio en una sola lectura y las poblaciones preparadas a trozos
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { writePack } from '../../../tools/atlas/paquete.ts';
import type { AtlasPlace } from '../../src/atlas/format.ts';
import { AtlasFile, FIRST, fromBuffer, type ByteSource } from '../../src/atlas/reader.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import { fmtN } from '../../src/nav/phrases.ts';
import { appCategoryOfPlace, warmRules } from '../../src/search/categories.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'preparado-')), file = path.join(dir, 'x.atl');
// Con un relleno que no se comprime, para que el directorio no quepa en la primera lectura a ciegas
writePack(file, { cc: 'ES', name: 'España', version: '2026-12-28', data: { relleno: randomBytes(140000).toString('base64') }, munis: [], license: '', places: Array.from({ length: 900 }, (_, i) => ({ id: `n${i}`, name: `Bar ${i}`, at: [-9 + ((i * 37) % 12000) / 1000, 36.5 + ((i * 91) % 7000) / 1000], cat: 'amenity:bar', q: 80, state: 'confirmado', date: 202612, src: 1 }) as AtlasPlace) });
const bytes = new Uint8Array(fs.readFileSync(file)), head = 12 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, true);
const spied = (first?: number) => { const reads: [number, number][] = [], b = fromBuffer(bytes); return { reads, src: { first, read: (o, l, s) => { reads.push([o, l]); return b.read(o, l, s); } } as ByteSource }; };

test('preparado: sabiendo lo que ocupa el directorio se lee de una vez, y sin saberlo, en dos', async () => {
  assert.ok(head > FIRST, `el directorio de la prueba es pequeño: ${head}`);
  const a = spied(head), b = spied(), c = spied(head + 5000); const [x, y, z] = await Promise.all([a, b, c].map((k) => new AtlasFile(k.src).dir()));
  assert.deepEqual(a.reads, [[0, head]]); assert.equal(b.reads.length, 2); assert.equal(c.reads.length, 1); assert.deepEqual(x, y); assert.deepEqual(x, z);
});
test('preparado: las poblaciones a trozos son las mismas que de una vez', async () => {
  const raw = JSON.parse(fs.readFileSync(new URL('../../public/ciudades.json', import.meta.url), 'utf8')), one = new Gazetteer(raw), two = await Gazetteer.build(raw, null);
  for (const q of ['León', 'A Coruña', 'Donostia', 'Αθήνα', 'München', 'Villaturiel', 'São Paulo', '東京', 'nada']) assert.deepEqual(two.named(q), one.named(q), q);
  for (const q of ['san s', 'lis', 'tok']) assert.deepEqual(two.suggest(q, [-5.57, 42.6]), one.suggest(q, [-5.57, 42.6]), q);
  assert.deepEqual(two.town(raw.n.length - 1), one.town(raw.n.length - 1));
});
test('preparado: las reglas y los números dan lo mismo antes y después de prepararse', () => {
  warmRules(); assert.equal(appCategoryOfPlace('hospital', 'Hospital de León'), 'hospital'); assert.notEqual(appCategoryOfPlace('hospital', 'Fisioterapia Ana'), 'hospital');
  assert.equal(fmtN(1234), '1234'); assert.equal(fmtN(12620), '12.620');
});
