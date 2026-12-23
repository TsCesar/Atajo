/**
 * Restricciones de camión de un país en un fichero que se lee por trozos (mismo contenedor que los paquetes de
 * lugares): gálibos, masas, anchuras, prohibiciones a camiones y a mercancías peligrosas y túneles ADR, con la
 * forma de cada vía. La app lee solo las celdas del recorrido para comprobar una ruta y explicar los avisos.
 *
 *   node --experimental-strip-types tools/mundo/limites.ts <limites.geojsonseq> <salida.atl> <CC> <versión> <fecha>
 */
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { HEAD } from '../../web/src/atlas/format.ts';
import { ruleOf, type Rule } from '../../web/src/truck/rules.ts';
import { encodePolyline, type LngLat } from '../../web/src/util/geo.ts';
import { lines } from '../atlas/leer.ts';

const [src, out, cc, version, fecha] = process.argv.slice(2);
interface L { line: LngLat[]; r: number; n: string; id: string; x: number; y: number }
const rules: Rule[] = [], ix = new Map<string, number>(), all: L[] = [], count: Record<string, number> = {};
for await (const l of lines(src)) {
  const f = JSON.parse(l), t = f.properties ?? {}, r = ruleOf(t), g = f.geometry;
  // «hgv=yes» solo dice que está permitido: no limita nada
  if (!r || (Object.keys(r).length === 1 && r.g === 'si')) continue;
  const line: LngLat[] = g?.type === 'Point' ? [g.coordinates] : g?.type === 'LineString' ? g.coordinates : [];
  if (!line.length) continue;
  const k = JSON.stringify(r);
  let i = ix.get(k);
  if (i === undefined) { i = rules.push(r) - 1; ix.set(k, i); }
  for (const x of ['h', 'w', 'l', 't', 'a', 'r', 'z', 'tc', 'c'] as const) if (r[x] !== undefined) count[x] = (count[x] ?? 0) + 1;
  if (r.g === 'no' || r.g === 'permiso') count.prohibido = (count.prohibido ?? 0) + 1;
  const m = line[line.length >> 1];
  all.push({ line, r: i, n: [t.ref, t.name].filter(Boolean).join(' · ').slice(0, 80), id: String(f.id), x: m[0], y: m[1] });
}
const gz = (o: unknown) => gzipSync(Buffer.from(JSON.stringify(o)), { level: 9 });
const blobs: Buffer[] = [], d = { id: [] as string[], box: [] as number[], n: [] as number[], len: [] as number[], off: 0 };
let bb = [180, 90, -180, -90];
for (const a of all) for (const [x, y] of a.line) bb = [Math.min(bb[0], x), Math.min(bb[1], y), Math.max(bb[2], x), Math.max(bb[3], y)];
if (!all.length) bb = [0, 0, 0, 0];
const X0 = Math.floor(bb[0] * 10) / 10, Y0 = Math.floor(bb[1] * 10) / 10, S = Math.max(bb[2] - X0, bb[3] - Y0) + 0.1;
const split = (l: L[], x: number, y: number, s: number, id: string) => {
  if (!l.length) return;
  if (l.length > 1500 && id.length < 16) { const h = s / 2, q: L[][] = [[], [], [], []]; for (const a of l) q[(a.x >= x + h ? 1 : 0) + (a.y >= y + h ? 2 : 0)].push(a); q.forEach((p, k) => split(p, x + (k & 1 ? h : 0), y + (k & 2 ? h : 0), h, id + k)); return; }
  let b = [180, 90, -180, -90];
  for (const a of l) for (const [u, v] of a.line) b = [Math.min(b[0], u), Math.min(b[1], v), Math.max(b[2], u), Math.max(b[3], v)];
  const names = [...new Set(l.map((a) => a.n))], ni = new Map(names.map((n, i) => [n, i]));
  const z = gz({ g: l.map((a) => encodePolyline(a.line, 5)), r: l.map((a) => a.r), S: names, n: l.map((a) => ni.get(a.n)), o: l.map((a) => a.id) });
  d.id.push(id); d.box.push(Math.floor(b[0] * 1e4), Math.floor(b[1] * 1e4), Math.ceil(b[2] * 1e4), Math.ceil(b[3] * 1e4)); d.n.push(l.length); d.len.push(z.length); blobs.push(z);
};
split(all, X0, Y0, S, '');
const dir = gz({ v: 1, cc, name: cc, version, built: new Date().toISOString().slice(0, 10), data: { osm: fecha }, bbox: bb.map((v) => Math.round(v * 1e4) / 1e4), n: all.length, cats: [], rules, layers: { limites: d }, license: 'ODbL 1.0 (OpenStreetMap)' });
const head = Buffer.alloc(HEAD); head.write('ATLS', 0, 'latin1'); head[4] = 1; head.writeUInt32LE(dir.length, 8);
const buf = Buffer.concat([head, dir, ...blobs]);
fs.writeFileSync(out, buf);
fs.writeFileSync(out.replace(/\.atl$/, '.json'), JSON.stringify({ cc, f: out.split('/').pop(), v: version, size: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), n: all.length, reglas: rules.length, datos: fecha, tipos: count }));
console.log(`${cc}: ${all.length} restricciones de camión, ${rules.length} distintas, ${(buf.length / 1e6).toFixed(2)} MB`, JSON.stringify(count));
