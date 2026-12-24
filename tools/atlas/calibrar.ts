/**
 * Cuánto se puede fiar uno de cada fuente: se buscan en el censo de locales de Madrid (censo.py) los sitios que el
 * paquete da por abiertos y se cuenta cuántos constan abiertos y cuántos cerrados, por fuente, antigüedad y tipo.
 * De aquí salen los pesos de score() en fusion.ts.
 *
 *   node --experimental-strip-types tools/atlas/calibrar.ts <censo.jsonl> <paquete.atl | URL> <salida.json>
 *
 * Un sitio que no está en el censo con ese nombre no dice nada (rótulos distintos): solo cuentan los encontrados.
 * El paquete tiene que estar hecho sin el censo; si no, se compararía consigo mismo.
 */
import fs from 'node:fs';
import { AtlasFile, type ByteSource } from '../../web/src/atlas/reader.ts';
import { SRC, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { match, tokens } from '../../web/src/search/text.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import { appOf } from './fusion.ts';

const [censo, pack, out] = process.argv.slice(2);
interface Local { n: string; x: number; y: number; s: string }
const cell = (x: number, y: number) => `${Math.floor(x / 0.001)}/${Math.floor(y / 0.0008)}`, grid = new Map<string, Local[]>();
for (const l of fs.readFileSync(censo, 'utf8').split('\n')) if (l) { const r = JSON.parse(l) as Local, k = cell(r.x, r.y); (grid.get(k) ?? grid.set(k, []).get(k)!).push(r); }
const source = async (f: string): Promise<ByteSource> => {
  if (!/^https?:/.test(f)) { const fd = fs.openSync(f, 'r'); return { read: async (off, len) => { const b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, len); } }; }
  const b = new Uint8Array(await (await fetch(f)).arrayBuffer());
  return { read: async (off, len) => b.subarray(off, off + len) };
};
const atlas = new AtlasFile(await source(pack)), box: [number, number, number, number] = [-3.89, 40.31, -3.51, 40.65];
const NAMES = Object.entries(SRC).filter(([n]) => n !== 'oficial' && n !== 'wikidata') as [string, number][];
interface T { sitios: number; abiertos: number; cerrados: number }
const table: Record<string, Record<string, T>> = {};
const add = (g: string, k: string, s?: string) => { const t = ((table[g] ??= {})[k] ??= { sitios: 0, abiertos: 0, cerrados: 0 }); t.sitios++; if (s === 'abierto') t.abiertos++; else if (s === 'cerrado') t.cerrados++; };
const find = (p: AtlasPlace): string | undefined => {
  let best = 0, s: string | undefined;
  const [x, y] = p.at, q = tokens(p.name);
  for (const dx of [-0.001, 0, 0.001]) for (const dy of [-0.0008, 0, 0.0008]) for (const l of grid.get(cell(x + dx, y + dy)) ?? []) {
    const d = dist([x, y] as LngLat, [l.x, l.y]);
    if (d > 80) continue;
    const m = Math.min(match(q, l.n).score, Math.max(match(tokens(l.n), p.name).score, 0.8));
    // Entre dos fichas del censo con el mismo nombre (cerró y volvió a abrir), vale la abierta
    const v = m - d / 2000 + (l.s === 'abierto' ? 0.03 : 0);
    if (m >= 0.8 && v > best) { best = v; s = l.s; }
  }
  return s;
};
const seen = new Set<string>();
for (const layer of ['comida', 'tiendas', 'servicios', 'alojamiento'] as const) {
  const ids = (await atlas.cellsIn(layer, box)).map((c) => c.i);
  for (let k = 0; k < ids.length; k += 40) for (const p of await atlas.cells(layer, ids.slice(k, k + 40))) {
    if (p.town !== 'Madrid' || seen.has(p.id) || p.state === 'cerrado' || p.state === 'temporal') continue;
    seen.add(p.id);
    const f = NAMES.filter(([, b]) => p.src & b).map(([n]) => n).join('+') || 'ninguna', s = find(p), year = p.date ? Math.floor(p.date / 100) : 0;
    add('todo', 'todo', s); add('fuentes', f, s); add('estado', p.state, s); add('tipo', appOf(p as never) || p.cat.replace(/:.*/, ''), s);
    if (!f.includes('+')) { add('fuente y año', `${f} ${year || 'sin fecha'}`, s); add('fuente y fiabilidad', `${f} ${Math.floor(p.q / 10) * 10}`, s); }
    add('fiabilidad', String(Math.floor(p.q / 10) * 10), s);
    // Bares y restaurantes: todos tienen licencia y rótulo a la calle, así que cuántos aparecen en el censo con su nombre
    // dice cuántos existen hoy. El listón es lo editado hace poco en OpenStreetMap: lo que falta ahí es por el rótulo
    if (layer === 'comida') {
      const age = !year ? 'sin fecha' : year >= 2025 ? '2025-26' : year >= 2022 ? '2022-24' : year >= 2019 ? '2019-21' : 'antes de 2019';
      add('hostelería: fuentes', f, s); if (!f.includes('+')) { add('hostelería: fuente y antigüedad', `${f} ${age}`, s); add('hostelería: fuente y fiabilidad', `${f} ${Math.floor(p.q / 10) * 10}`, s); }
      add('hostelería: fiabilidad', String(Math.floor(p.q / 10) * 10), s); add('hostelería: estado', p.state, s);
    }
  }
}
fs.writeFileSync(out, JSON.stringify({ generado: new Date().toISOString(), paquete: pack, tabla: table }, null, 1));
for (const [g, l] of Object.entries(table)) {
  console.log(`\n== ${g}`);
  for (const [k, t] of Object.entries(l).filter(([, t]) => t.abiertos + t.cerrados >= 25).sort((a, b) => (g === 'fuentes' ? b[1].sitios - a[1].sitios : a[0] < b[0] ? -1 : 1)))
    console.log(`${k.padEnd(40)} ${String(t.sitios).padStart(6)} sitios · en el censo ${String(t.abiertos + t.cerrados).padStart(5)} (${((100 * (t.abiertos + t.cerrados)) / t.sitios).toFixed(1)} %) · abiertos ${((100 * t.abiertos) / (t.abiertos + t.cerrados)).toFixed(1).padStart(5)} %`);
}
