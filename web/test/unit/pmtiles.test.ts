import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PMTiles } from 'pmtiles';
import { mapsFor, regionTile, setOpener } from '../../src/offline/pmtiles.ts';
import type { RegionManifest } from '../../src/offline/regions.ts';

// Fichero de prueba con dos teselas (z0 y z10 sobre León), hecho con el escritor de PMTiles de Python
const buf = fs.readFileSync(path.join(import.meta.dirname, '../fixtures/mapa-mini.pmtiles'));
const source = { getKey: () => 'mini', getBytes: async (offset: number, length: number) => ({ data: buf.buffer.slice(buf.byteOffset + offset, buf.byteOffset + offset + length) }) };
setOpener(() => new PMTiles(source));
const reg = (id: string, bbox: RegionManifest['bbox'], map = true): RegionManifest => ({ format: 1, id, name: id, kind: 'mapa', version: '2026-12-22', bbox, modes: [], counts: {}, files: map ? { 'map.pmtiles': { size: buf.length, sha256: '0'.repeat(64) } } : {}, attribution: '' });

test('mapa descargado: la tesela sale del fichero de la región', async () => {
  const l = [reg('mapa-castilla-y-leon', [-7.1, 40.0, -1.7, 43.3])];
  const t = await regionTile(l, 10, 496, 377);
  assert.equal(new TextDecoder().decode(t!), 'tesela-leon');
});

test('fuera de la región o sin esa tesela: se sigue con la red (null)', async () => {
  const l = [reg('mapa-castilla-y-leon', [-7.1, 40.0, -1.7, 43.3])];
  assert.equal(await regionTile(l, 10, 10, 10), null); // otra parte del mundo
  assert.equal(await regionTile(l, 10, 497, 377), null); // dentro del recuadro, pero sin tesela
  assert.equal(await regionTile([reg('leon', [-7.1, 42.0, -4.7, 43.3], false)], 10, 496, 377), null); // paquete sin mapa
});

test('con varias regiones, primero la más pequeña que toca la tesela', () => {
  const big = reg('mapa-espana', [-18, 27, 5, 44]), small = reg('mapa-castilla-y-leon', [-7.1, 40.0, -1.7, 43.3]), other = reg('mapa-cataluna', [0.1, 40.5, 3.4, 42.9]);
  assert.deepEqual(mapsFor([big, other, small], 10, 496, 377).map((r) => r.id), ['mapa-castilla-y-leon', 'mapa-espana']);
});
