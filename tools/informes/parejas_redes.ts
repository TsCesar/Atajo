/**
 * Entre qué países se puede ir de verdad en coche por cada red internacional publicada: no basta con que estén en la misma lista, tiene que
 * haber carretera de uno a otro, y vuelta, en el grafo que se descarga el teléfono.
 *
 *   node --experimental-strip-types tools/informes/parejas_redes.ts <mapas.json> <carpeta con las redes .atz> > parejas.json
 *
 * Busca las partes del grafo en las que se puede ir y volver entre cualquier par de cruces (componentes fuertemente conexas) y mira en qué
 * países tiene cruces cada una. Un país cuenta en una parte si tiene en ella la décima parte de sus cruces o al menos 400: Irlanda del Norte es
 * poco del Reino Unido, pero de Dublín a Belfast se va. La salida dice qué fracción de cada país hay en cada parte y, de sus ciudades de más de
 * 50.000 habitantes, a cuántas se llega: si faltan muchas, la red de ese país está partida y las rutas largas fallarán.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { countryAt } from '../../web/src/api/world.ts';
import { CAR, F_FERRY, N_BLOCK_MOTOR, parseGraph, wayFlags, type Graph } from '../../web/src/offline/graph.ts';

const [cat, dir, only] = process.argv.slice(2), M = JSON.parse(fs.readFileSync(cat, 'utf8'));
const C = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')), CC = C.c.split(' '), cell = (x: number, y: number) => Math.floor(x * 10) * 10000 + Math.floor(y * 10);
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
const say = (l: Record<string, number>) => Object.entries(l).map(([c, x]) => (x < 0.5 ? `${c}(${Math.round(x * 100)} %)` : c)).join(' ');
const out: { id: string; ccs: string[]; cruces: Record<string, number>; tierra: Record<string, number>[]; ferry: Record<string, number>[]; ciudades: Record<string, [number, number]>; faltan: Record<string, string[]> }[] = [];
for (const r of M.redes) {
  if (only && !only.split(',').includes(r.id)) continue;
  const raw = zlib.gunzipSync(fs.readFileSync(`${dir}/${r.f}`)), g = parseGraph(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer), step = Math.max(1, Math.floor(g.nodes / 60000));
  const cc = new Map<number, string>(), total: Record<string, number> = {};
  for (let i = 0; i < g.nodes; i += step) { const c = countryAt([g.nodeLon[i] / 1e6, g.nodeLat[i] / 1e6]); if (c && r.ccs.includes(c)) { cc.set(i, c); total[c] = (total[c] ?? 0) + 1; } }
  const groups = (ok: (e: number) => boolean) => {
    const comp = parts(g, ok), by = new Map<number, Record<string, number>>();
    for (const [i, c] of cc) { if (comp[i] < 0) continue; const x = by.get(comp[i]) ?? by.set(comp[i], {}).get(comp[i])!; x[c] = (x[c] ?? 0) + 1; }
    return [...by.values()].map((x) => Object.fromEntries(Object.keys(x).filter((c) => x[c] >= Math.max(3, Math.min(total[c] * 0.1, 400 / step))).sort().map((c) => [c, Math.round((1000 * x[c]) / total[c]) / 1000]))).filter((l) => Object.keys(l).length > 1);
  };
  const car = (e: number) => !!(g.edgeAcc[e] & CAR);
  // Las ciudades: con algún cruce de la parte mayor (contando los transbordadores) a unos quince kilómetros
  const all = parts(g, car), size = new Map<number, number>(); for (let i = 0; i < g.nodes; i++) if (all[i] >= 0) size.set(all[i], (size.get(all[i]) ?? 0) + 1);
  const main = [...size].sort((a, b) => b[1] - a[1])[0]?.[0], cells = new Set<number>(); for (let i = 0; i < g.nodes; i++) if (all[i] === main) cells.add(cell(g.nodeLon[i] / 1e6, g.nodeLat[i] / 1e6));
  const ciudades: Record<string, [number, number]> = {}, faltan: Record<string, string[]> = {};
  for (let i = 0; i < CC.length; i++) {
    if (!r.ccs.includes(CC[i]) || C.p[i] < 50) continue;
    const x = C.x[i] / 1000, y = C.y[i] / 1000, t = (ciudades[CC[i]] ??= [0, 0]); t[1]++; let ok = false;
    for (let a = -1; a <= 1 && !ok; a++) for (let b = -1; b <= 1 && !ok; b++) ok = cells.has(cell(x + a / 10, y + b / 10));
    if (ok) t[0]++; else (faltan[CC[i]] ??= []).push(C.n[i].split('|')[0]);
  }
  out.push({ id: r.id, ccs: r.ccs, cruces: total, tierra: groups((e) => car(e) && !(wayFlags(g, e) & F_FERRY)), ferry: groups(car), ciudades, faltan });
  console.error(r.id, g.nodes, 'cruces;', 'por tierra:', out.at(-1)!.tierra.map(say).join(' | '), '; con ferry:', out.at(-1)!.ferry.map(say).join(' | '), '\n   ciudades:', Object.entries(ciudades).map(([c, [a, b]]) => `${c} ${a}/${b}`).join(' '));
}
console.log(JSON.stringify(out));
