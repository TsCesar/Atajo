import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { buildStyle, type StyleOptions } from '../../src/map/style.ts';

test('el estilo del mapa es válido en todas sus formas (al arrancar no se comprueba)', () => {
  const base = buildStyle({ dark: false, satellite: false, spain: true, relief: false, buildings3d: true, driving: false });
  assert.ok(base.layers.length > 30);
  const flags = ['dark', 'satellite', 'spain', 'relief', 'buildings3d', 'driving', 'lite'] as const;
  for (let k = 0; k < 1 << flags.length; k++) {
    const o = { ...(Object.fromEntries(flags.map((f, i) => [f, !!(k & (1 << i))])) as unknown as StyleOptions), ...(k % 3 ? {} : { trafficKey: 'clave' }) }, bad = validateStyleMin(buildStyle(o));
    assert.deepEqual(bad.map((e) => e.message), [], JSON.stringify(o));
  }
});
