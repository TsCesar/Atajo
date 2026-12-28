import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { fc, withOverlay } from '../../src/map/overlay.ts';
import { buildStyle, type StyleOptions } from '../../src/map/style.ts';

test('el estilo del mapa es válido en todas sus formas (al arrancar no se comprueba)', () => {
  const base = buildStyle({ dark: false, satellite: false, spain: true, relief: false, buildings3d: true, driving: false });
  assert.ok(base.layers.length > 30);
  const flags = ['dark', 'satellite', 'spain', 'relief', 'buildings3d', 'driving', 'lite'] as const;
  for (let k = 0; k < 1 << flags.length; k++) {
    const o = { ...(Object.fromEntries(flags.map((f, i) => [f, !!(k & (1 << i))])) as unknown as StyleOptions), ...(k % 3 ? {} : { trafficKey: 'clave' }) }, st = withOverlay(buildStyle(o), o.dark || o.satellite, {}), bad = validateStyleMin(st);
    assert.ok(st.layers.some((l) => l.id === 'route'), 'sin sitio para la ruta');
    assert.deepEqual(bad.map((e) => e.message), [], JSON.stringify(o));
  }
});

test('las rutas van debajo de los rótulos y los avisos encima, con los datos que haya', () => {
  const o = { dark: false, satellite: false, spain: true, relief: false, buildings3d: true, driving: false };
  const s = withOverlay(buildStyle(o), false, { route: fc([{ type: 'Feature', id: 1, properties: {}, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1]] } }]) }), ids = s.layers.map((l) => l.id);
  const slot = ids.indexOf('slot-route');
  for (const id of ['area', 'hz-lines', 'alt-case', 'alt', 'route-case', 'route', 'route-walk', 'now-case', 'now', 'arrow-case', 'arrow', 'arrow-head']) assert.ok(ids.indexOf(id) >= 0 && ids.indexOf(id) < slot, id);
  assert.deepEqual(ids.slice(-8), ['cams', 'hz', 'places-dot', 'places', 'places-group', 'places-count', 'places-min', 'place-sel']);
  assert.equal(new Set(ids).size, ids.length, 'capas repetidas');
  assert.equal((s.sources.route as any).data.features.length, 1);
  assert.equal((s.sources.places as any).data.features.length, 0);
});
