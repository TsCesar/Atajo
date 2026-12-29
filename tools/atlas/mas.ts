/**
 * De una semana a otra cambia muy poco: en vez de publicar el país entero, un paquete pequeño con lo que ha cambiado («mas») que se lee
 * encima del último entero (web/src/atlas/layered.ts).
 *
 *   mas.ts --cc PT --base lugares-pt-….atl --nuevo out/lugares-pt-….atl --informe out/informe-pt.json [--antes informe-pt.json] [--tope 0.2]
 *
 * Compara los dos paquetes sitio a sitio por su identificador. Los municipios llevan los números del entero: van por orden en los contornos, y con uno
 * nuevo se correrían todos y parecería que ha cambiado el país. Los que no estaban van aquí, detrás. Escribe el pequeño junto al nuevo, comprueba que leídos juntos dan los
 * mismos sitios que el nuevo, y entonces cambia el informe (el entero sigue siendo el de antes, más `mas`) y borra el nuevo. Si lo que
 * cambia pasa de `tope` (una quinta parte del tamaño), no hace nada: ese día sale entero. Acaba con 0 si ha salido el pequeño y con 3 si no compensa.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { LAYERS, type AtlasPlace, type Layer, type MuniRow } from '../../web/src/atlas/format.ts';
import type { Over } from '../../web/src/atlas/layered.ts';
import type { AtlasFile } from '../../web/src/atlas/reader.ts';
import { tokens } from '../../web/src/search/text.ts';
import { abre, enBlanco } from './abre.ts';
import { sameMunis } from './municipios.ts';
import { writePack } from './paquete.ts';

const arg = (k: string, d = '') => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const t0 = Date.now(), log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s] ${s}`);

/** Huella de lo que se ve de un sitio. No cuentan la fecha del último dato ni de qué fuentes sale; la fiabilidad, solo si cambia de verdad. */
const BIG = 2 ** 44;
function mark(p: AtlasPlace, line = false): number {
  const { linea, ...tags } = p.tags ?? {}, s = line ? String(linea) : JSON.stringify([p.name, p.at, p.cat, p.state, p.town, p.muni, p.addr, p.pc, p.phone, p.web, p.hours, p.brand, p.alt, Math.round((p.imp ?? 0) * 50), p.wd, Object.entries(tags).sort((a, b) => (a[0] < b[0] ? -1 : 1))]);
  let a = 0x811c9dc5, b = 0x1b873593;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 13; }
  return (((a >>> 0) * 4096 + ((b >>> 0) & 4095)) % BIG) * 128 + Math.min(100, p.q);
}
const same = (x: number, y: number) => Math.floor(x / 128) === Math.floor(y / 128) && Math.abs((x % 128) - (y % 128)) <= 3;
async function each(f: AtlasFile, fn: (p: AtlasPlace, layer: Layer, cell: number, i: number) => void, muni?: Map<number, number>) {
  const dir = await f.dir();
  for (const l of LAYERS) for (let c = 0; c < (dir.layers[l]?.id.length ?? 0); c++) (await f.cells(l, [c])).forEach((p, i) => fn(muni && p.muni ? { ...p, muni: muni.get(p.muni) } : p, l, c, i));
}

const base = abre(arg('base')), nuevo = abre(arg('nuevo')), info = JSON.parse(fs.readFileSync(arg('informe'), 'utf8')), low = arg('cc').toLowerCase();
const { to, fresh: munis } = sameMunis(await base.munis(), await nuevo.munis());
const was = new Map<string, number>(), wasLine = new Map<string, number>();
await each(base, (p, l) => { if (l === 'senderos') wasLine.set(p.id, mark(p, true)); if (!was.has(p.id)) was.set(p.id, mark(p)); });
log(`${was.size} sitios en ${path.basename(arg('base'))}`);
const put = new Map<string, AtlasPlace>(), left = new Set(was.keys()); let total = 0, fresh = 0;
const had = new Set<string>();
await each(nuevo, (p, l) => {
  if (!had.has(p.id)) { had.add(p.id); total++; left.delete(p.id); const h = was.get(p.id); if (h === undefined) { fresh++; put.set(p.id, p); } else if (!same(h, mark(p))) put.set(p.id, p); }
  // El trazado solo va en su capa: de una ruta que cambia se coge esa ficha, que las trae todas
  if (l === 'senderos' && (put.has(p.id) || !same(wasLine.get(p.id) ?? -1, mark(p, true)))) put.set(p.id, p);
}, to);
had.clear();
log(`${total} en el nuevo: ${fresh} nuevos, ${put.size - fresh} cambiados y ${left.size} que ya no están; ${munis.length} municipios que no estaban`);

const gone: Over['gone'] = {};
await each(base, (p, l, c, i) => { if (!put.has(p.id) && !left.has(p.id)) return; const g = (gone[l] ??= { c: [], i: [] }), k = g.c.length - 1; if (g.c[k] === c) g.i[k].push(i); else { g.c.push(c); g.i.push([i]); } });
const top = (await base.top()).filter((p) => put.has(p.id) || left.has(p.id)).map((p) => p.id), dir = await nuevo.dir();
const name = `mas-${low}-${dir.version}.atl`, file = path.join(path.dirname(arg('nuevo')), name);
writePack(file, { cc: dir.cc, name: dir.name, version: dir.version, data: dir.data, places: [...put.values()], munis, license: dir.license, bbox: dir.bbox, fine: true, n: total, over: { base: path.basename(arg('base')), gone, top } });
const size = fs.statSync(file).size, whole = fs.statSync(arg('base')).size, cap = Number(arg('tope', '0.2'));
log(`${name}: ${(size / 1e6).toFixed(2)} MB; el país entero, ${(whole / 1e6).toFixed(1)} MB (${((100 * size) / whole).toFixed(1)} %)`);
if (size > whole * cap) { fs.rmSync(file); log('Ha cambiado mucho: sale entero'); process.exit(3); }

// Comprobación: leídos juntos, los mismos sitios y con lo mismo que en el nuevo
const joined = abre(arg('base'), file), got = new Map<string, number>(), lines = new Map<string, number>(); let bad = 0;
await each(joined, (p, l) => { if (enBlanco(p)) return; if (l === 'senderos') lines.set(p.id, mark(p, true)); if (!got.has(p.id)) got.set(p.id, mark(p)); });
const seen = new Set<string>();
await each(nuevo, (p, l) => { if (!seen.has(p.id)) { seen.add(p.id); if (!same(got.get(p.id) ?? -1, mark(p))) bad++; } if (l === 'senderos' && !same(lines.get(p.id) ?? -1, mark(p, true))) bad++; }, to);
if (bad || got.size !== seen.size) { fs.rmSync(file); throw new Error(`No dan lo mismo: ${bad} distintos, ${got.size} de ${seen.size}`); }
// Y se encuentran por su nombre, los nuevos, y no los que ya no están
const some = [...put.values()].filter((p) => p.name && p.state !== 'cerrado' && tokens(p.name).key.length).filter((_, i, l) => i % Math.max(1, Math.floor(l.length / 150)) === 0); let lost = 0;
for (const p of some) { const r = await joined.byName(tokens(p.name).key); let ok = !r.complete; for (const x of r.rows) if (x.name === p.name && (await joined.place(x.layer, x.cell, x.i))?.id === p.id) { ok = true; break; } if (!ok) lost++; }
if (lost > some.length * 0.02) { fs.rmSync(file); throw new Error(`${lost} de ${some.length} no salen por su nombre`); }
log(`Comprobado: ${seen.size} sitios iguales y ${some.length - lost} de ${some.length} encontrados por su nombre`);

const buf = fs.readFileSync(file), old = arg('antes') ? JSON.parse(fs.readFileSync(arg('antes'), 'utf8')) : {};
const e = { fichero: path.basename(arg('base')), bytes: whole, sha256: createHash('sha256').update(fs.readFileSync(arg('base'))).digest('hex'), ...(old.trozos ? { trozos: old.trozos } : {}) };
fs.writeFileSync(arg('informe'), JSON.stringify({ ...info, ...e, mas: { fichero: name, bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), nuevos: fresh, cambiados: put.size - fresh, fuera: left.size } }, null, 1));
fs.rmSync(arg('nuevo'));
