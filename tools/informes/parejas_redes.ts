/**
 * Entre qué países se puede ir de verdad en coche por cada red internacional publicada: no basta con que estén en la misma lista, tiene que
 * haber carretera de uno a otro, y vuelta, en el grafo que se descarga el teléfono.
 *
 *   node --experimental-strip-types tools/informes/parejas_redes.ts <mapas.json> <carpeta con las redes .atz> > parejas.json
 *
 * Busca las partes del grafo en las que se puede ir y volver entre cualquier par de cruces (componentes fuertemente conexas) y mira en qué
 * países tiene cruces cada una. Un país cuenta en una parte si tiene en ella al menos la décima parte de sus cruces.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { countryAt } from '../../web/src/api/world.ts';
import { CAR, F_FERRY, N_BLOCK_MOTOR, parseGraph, wayFlags, type Graph } from '../../web/src/offline/graph.ts';

const [cat, dir] = process.argv.slice(2), M = JSON.parse(fs.readFileSync(cat, 'utf8'));
/** Componentes fuertemente conexas (Tarjan, sin recursión) usando solo las vías que admite `ok`. */
function parts(g: Graph, ok: (e: number) => boolean): Int32Array {
  const N = g.nodes, idx = new Int32Array(N).fill(-1), low = new Int32Array(N), comp = new Int32Array(N).fill(-1), st = new Int32Array(N), on = new Uint8Array(N), path = new Int32Array(N), at = new Uint32Array(N);
  let n = 0, sp = 0, c = 0;
  for (let r = 0; r < N; r++) {
    if (idx[r] >= 0 || g.nodeFlags[r] & N_BLOCK_MOTOR) continue;
    let d = 0; path[0] = r; at[0] = g.firstOut[r]; idx[r] = low[r] = n++; st[sp++] = r; on[r] = 1;
    while (d >= 0) {
      const v = path[d];
      if (at[d] < g.firstOut[v + 1]) {
        const e = at[d]++, w = g.edgeTo[e];
        if (!ok(e) || g.nodeFlags[w] & N_BLOCK_MOTOR) continue;
        if (idx[w] < 0) { idx[w] = low[w] = n++; st[sp++] = w; on[w] = 1; d++; path[d] = w; at[d] = g.firstOut[w]; } else if (on[w]) low[v] = Math.min(low[v], idx[w]);
      } else {
        if (low[v] === idx[v]) { let w: number; do { w = st[--sp]; on[w] = 0; comp[w] = c; } while (w !== v); c++; }
        d--; if (d >= 0) low[path[d]] = Math.min(low[path[d]], low[v]);
      }
    }
  }
  return comp;
}
const out: { id: string; ccs: string[]; cruces: Record<string, number>; tierra: string[][]; ferry: string[][] }[] = [];
for (const r of M.redes) {
  const raw = zlib.gunzipSync(fs.readFileSync(`${dir}/${r.f}`)), g = parseGraph(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer), step = Math.max(1, Math.floor(g.nodes / 60000));
  const cc = new Map<number, string>(), total: Record<string, number> = {};
  for (let i = 0; i < g.nodes; i += step) { const c = countryAt([g.nodeLon[i] / 1e6, g.nodeLat[i] / 1e6]); if (c && r.ccs.includes(c)) { cc.set(i, c); total[c] = (total[c] ?? 0) + 1; } }
  const groups = (ok: (e: number) => boolean) => {
    const comp = parts(g, ok), by = new Map<number, Record<string, number>>();
    for (const [i, c] of cc) { if (comp[i] < 0) continue; const x = by.get(comp[i]) ?? by.set(comp[i], {}).get(comp[i])!; x[c] = (x[c] ?? 0) + 1; }
    return [...by.values()].map((x) => Object.keys(x).filter((c) => x[c] >= Math.max(3, total[c] * 0.1)).sort()).filter((l) => l.length > 1);
  };
  const car = (e: number) => !!(g.edgeAcc[e] & CAR);
  out.push({ id: r.id, ccs: r.ccs, cruces: total, tierra: groups((e) => car(e) && !(wayFlags(g, e) & F_FERRY)), ferry: groups(car) });
  console.error(r.id, g.nodes, 'cruces;', 'por tierra:', out.at(-1)!.tierra.map((l) => l.join(' ')).join(' | '), '; con ferry:', out.at(-1)!.ferry.map((l) => l.join(' ')).join(' | '));
}
console.log(JSON.stringify(out));
