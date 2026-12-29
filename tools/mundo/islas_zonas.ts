/**
 * Completa web/src/api/islands.gen.ts con las zonas de mapa ya publicadas: los atolones de las islas Marshall o de las Cook no están ni en los
 * contornos de los países ni entre los municipios de Overture, y en Majuro la aplicación no sabía en qué país estaba ni qué paquete leer.
 * Y Crimea: sus calles y sus lugares se publican con los de Ucrania (así vienen en el extracto de OpenStreetMap y en GeoNames), y los contornos la dan
 * por rusa. Se pasa después de islas.ts:
 *   node --experimental-strip-types tools/mundo/islas_zonas.ts <carpeta con mapas.json y las fichas zonas-xx-*.json>
 */
import fs from 'node:fs';
import { countriesAround, countryAt } from '../../web/src/api/world.ts';
import { ISLES, PLOTS } from '../../web/src/api/islands.gen.ts';
import { decodePolyline, pointInPolygon, type LngLat } from '../../web/src/util/geo.ts';

type Box = [number, number, number, number];
const dir = process.argv[2], out = new URL('../../web/src/api/islands.gen.ts', import.meta.url).pathname;
if (!dir) throw new Error('Falta la carpeta con las fichas de las zonas');
/** Douglas-Peucker, en grados. */
function thin(r: LngLat[], eps: number): LngLat[] {
  if (r.length < 3) return r;
  const [a, b] = [r[0], r[r.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  let best = 0, k = 0;
  for (let i = 1; i < r.length - 1; i++) { const d = l ? Math.abs(dx * (a[1] - r[i][1]) - dy * (a[0] - r[i][0])) / l : Math.hypot(r[i][0] - a[0], r[i][1] - a[1]); if (d > best) { best = d; k = i; } }
  return best <= eps ? [a, b] : [...thin(r.slice(0, k + 1), eps).slice(0, -1), ...thin(r.slice(k), eps)];
}
const add = new Map<string, Box[]>(), plots: [string, string, number[]][] = [], centres: { cc: string; at: LngLat }[] = [];
for (const p of JSON.parse(fs.readFileSync(`${dir}/mapas.json`, 'utf8')).paises) {
  for (const z of JSON.parse(fs.readFileSync(`${dir}/${p.f}`, 'utf8')).zonas) for (const s of z.p ?? []) {
    const r = decodePolyline(s, 2) as LngLat[], xs = r.map((q) => q[0]), ys = r.map((q) => q[1]), at: LngLat = [xs.reduce((a, v) => a + v, 0) / r.length, ys.reduce((a, v) => a + v, 0) / r.length];
    if (r.length < 4 || !pointInPolygon(at, [r])) continue;
    const b: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], seen = countryAt(at);
    centres.push({ cc: p.cc, at });
    if (p.cc === 'UA' && seen === 'RU' && at[1] < 46.2) { if (r.length > 20 && !PLOTS.some((x) => x[1] === z.n)) plots.push([p.cc, z.n, thin(r, 0.02).flatMap((q) => q.map((v) => Math.round(v * 1000)))]); continue; }
    // Solo islas que no son de nadie, y solo si no se acertaba ya por cercanía
    if (seen === null && b[2] - b[0] <= 0.6 && b[3] - b[1] <= 0.6 && countriesAround(at, 3000)[0] !== p.cc && !(p.cc === 'FI')) (add.get(p.cc) ?? add.set(p.cc, []).get(p.cc)!).push(b);
  }
}
// Un recuadro que coge o roza la isla de otro (las Vírgenes, San Martín) quita más de lo que arregla: ahí decide la distancia
for (const [cc, l] of add) { const ok = l.filter((b) => !centres.some((c) => c.cc !== cc && c.at[0] >= b[0] - 0.08 && c.at[0] <= b[2] + 0.08 && c.at[1] >= b[1] - 0.08 && c.at[1] <= b[3] + 0.08)); if (ok.length) add.set(cc, ok); else add.delete(cc); }
const pack = (b: Box) => { const w = Math.floor(b[0] * 100 + 1e-6), s = Math.floor(b[1] * 100 + 1e-6); return [w, s, Math.ceil(b[2] * 100 - 1e-6) - w, Math.ceil(b[3] * 100 - 1e-6) - s].map((v) => v.toString(36)).join(' '); };
const by = new Map(ISLES.map(([cc, l]) => [cc, l.split(',')]));
for (const [cc, l] of add) by.set(cc, [...new Set([...(by.get(cc) ?? []), ...l.sort((a, b) => a[0] - b[0]).map(pack)])]);
const src = fs.readFileSync(out, 'utf8');
fs.writeFileSync(out, src.replace(/export const ISLES: .*;\n/, () => `export const ISLES: [string, string][] = ${JSON.stringify([...by].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([cc, l]) => [cc, l.join(',')]))};\n`)
  .replace(/export const PLOTS: .*;\n/, () => `export const PLOTS: [string, string, number[]][] = ${JSON.stringify([...PLOTS, ...plots])};\n`)
  .replace(/a partir de los límites municipales de Overture Maps \(ODbL\)\.\n/, 'a partir de los límites municipales de Overture Maps (ODbL), y con islas_zonas.ts a partir de las zonas publicadas.\n'));
console.log([...add].map(([cc, l]) => `${cc} ${l.length}`).join(' · '), '|', plots.map((p) => `${p[1]} (${p[2].length / 2} puntos)`).join(', '));
