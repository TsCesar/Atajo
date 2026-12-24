/**
 * De los locales que el censo municipal de Madrid da por cerrados, cuántos sigue enseñando un paquete de lugares como abiertos:
 *   node --experimental-strip-types tools/informes/cierres.ts <lugares-es-*.atl> <of-es-madrid.ndjson>
 * El segundo es el registro guardado en la Release «fuentes» (of-es-madrid.zst, descomprimido). Se busca el mismo nombre a menos de
 * 60 m. Si el censo tiene abierto otro local que se llama igual, no cuenta: lo que se enseña es ese. No usa la regla con la que se
 * marcan los cierres (`sameShop`), sino una más amplia, para que se vea también lo que esa regla deja pasar.
 */
import fs from 'node:fs';
import { LAYERS, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { AtlasFile } from '../../web/src/atlas/reader.ts';
import { sameName, type Work } from '../atlas/fusion.ts';

const [pack, census] = process.argv.slice(2), fd = fs.openSync(pack, 'r');
const f = new AtlasFile({ read: async (off, len) => { const b = Buffer.alloc(len), n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); } });
const all = new Map<string, AtlasPlace>();
for (const l of LAYERS) if (l !== 'poblaciones' && l !== 'camion') { const c = await f.cellsIn(l, [-3.89, 40.31, -3.52, 40.65]); for (let i = 0; i < c.length; i += 40) for (const p of await f.cells(l, c.slice(i, i + 40).map((x) => x.i))) if (p.name) all.set(p.id, p); }
type At = [number, number];
const M = 111320, K = Math.cos((40.42 * Math.PI) / 180), S = 0.001, cell = (at: At, i = 0, j = 0) => `${Math.floor(at[0] / S) + i},${Math.floor(at[1] / S) + j}`;
function near<T extends { at: At }>(l: Iterable<T>) {
  const m = new Map<string, T[]>(); for (const p of l) { const k = cell(p.at), g = m.get(k); if (g) g.push(p); else m.set(k, [p]); }
  return (at: At, r: number) => { const o: [T, number][] = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of m.get(cell(at, i, j)) ?? []) { const d = Math.hypot((at[0] - p.at[0]) * M * K, (at[1] - p.at[1]) * M); if (d <= r) o.push([p, d]); } return o; };
}
const rows = fs.readFileSync(census, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { name: string; at: At; ghost?: boolean }).filter((r) => r.at), dead = rows.filter((r) => r.ghost);
const here = near(all.values()), open = near(rows.filter((r) => !r.ghost)), n = { cerrados: dead.length, noEstan: 0, otroAbierto: 0, comoCerrados: 0, conAviso: 0, comoAbiertos: 0 };
for (const g of dead) {
  const w = g as unknown as Work, hits = here(g.at, 60).map(([p, d]) => ({ p, d, s: sameName(p as Work, w) })).filter((x) => x.s >= 0.85).sort((a, b) => b.s - a.s || a.d - b.d);
  if (!hits.length) n.noEstan++;
  else if (open(g.at, 60).some(([o]) => sameName(o as unknown as Work, w) >= 0.85)) n.otroAbierto++;
  else { const s = hits[0].p.state; n[s === 'cerrado' ? 'comoCerrados' : s === 'unico' || s === 'confirmado' ? 'comoAbiertos' : 'conAviso']++; }
}
console.log(JSON.stringify({ paquete: pack.replace(/^.*\//, ''), ...n }));
