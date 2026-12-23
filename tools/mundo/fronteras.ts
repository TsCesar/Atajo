/**
 * Fronteras terrestres entre países como GeoJSON (tramos que comparten dos países en los contornos de la app). Las usa
 * redes.py para añadir las carreteras de segundo orden junto a los pasos fronterizos.
 *   node --experimental-strip-types tools/mundo/fronteras.ts <salida.geojson> <CC,CC,…>
 */
import fs from 'node:fs';
import { ARCS, COUNTRIES } from '../../web/src/api/world.gen.ts';
import { decodePolyline } from '../../web/src/util/geo.ts';

const [out, list] = process.argv.slice(2), want = new Set(list.split(',')), by = new Map<number, Set<string>>();
for (const [cc, , rings] of COUNTRIES) if (want.has(cc)) for (const r of rings) for (const i of r) { const k = i < 0 ? ~i : i; (by.get(k) ?? by.set(k, new Set()).get(k)!).add(cc); }
const lines = [...by].filter(([, s]) => s.size > 1).map(([i, s]) => ({ type: 'Feature', properties: { paises: [...s].join('-') }, geometry: { type: 'LineString', coordinates: decodePolyline(ARCS[i], 2) } })).filter((f) => f.geometry.coordinates.length > 1);
fs.writeFileSync(out, JSON.stringify({ type: 'FeatureCollection', features: lines }));
console.log(`${lines.length} tramos de frontera entre ${new Set(lines.map((l) => l.properties.paises)).size} parejas de países`);
