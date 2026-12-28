/**
 * Comprueba un paquete de lugares antes de publicarlo, con el mismo lector que usa la app. Si algo no
 * cuadra, sale con error y el flujo no lo publica: la app sigue con la versión anterior.
 *
 *   node --experimental-strip-types tools/atlas/validar.ts <paquete.atl> <informe.json> [informe-anterior.json] [--forzar]
 */
import fs from 'node:fs';
import { AtlasFile, boxAround, fromBuffer } from '../../web/src/atlas/reader.ts';
import { LAYERS } from '../../web/src/atlas/format.ts';
import { match, tokens } from '../../web/src/search/text.ts';
import { meters } from './fusion.ts';

const [file, rep, prevRep] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const force = process.argv.includes('--forzar');
const bad: string[] = [], ok: string[] = [];
const check = (c: boolean, s: string) => (c ? ok : bad).push(s);
const info = JSON.parse(fs.readFileSync(rep, 'utf8')), prev = prevRep && fs.existsSync(prevRep) ? JSON.parse(fs.readFileSync(prevRep, 'utf8')) : null;
const f = new AtlasFile(fromBuffer(new Uint8Array(fs.readFileSync(file)))), dir = await f.dir();

// 1. Todo se puede leer y suma lo que dice
const ids = new Set<string>();
for (const l of LAYERS) {
  const d = dir.layers[l];
  if (!d) continue;
  let n = 0;
  for (let i = 0; i < d.id.length; i += 40) for (const p of await f.cells(l, d.id.slice(i, i + 40).map((_, k) => i + k))) { n++; ids.add(p.id); if (!(p.at[0] >= dir.bbox[0] - 0.01 && p.at[0] <= dir.bbox[2] + 0.01 && p.at[1] >= dir.bbox[1] - 0.01 && p.at[1] <= dir.bbox[3] + 0.01)) check(false, `fuera del país: ${p.id} ${p.at}`); }
  check(n === d.n.reduce((a, b) => a + b, 0), `capa ${l}: ${n} lugares`);
}
check(ids.size >= info.lugares * 0.999, `lugares distintos: ${ids.size} de ${info.lugares}`);
const nm = dir.names!;
for (let i = 0; i < nm.p.length; i += Math.max(1, Math.floor(nm.p.length / 150))) await f.shard(i);
ok.push(`índice de nombres: ${nm.p.length} trozos`);

// 2. Sin caídas raras respecto a la versión publicada
if (prev) {
  const r = info.lugares / prev.lugares;
  check(r > 0.92 && r < 1.7, `lugares respecto a la anterior: ${(r * 100).toFixed(1)} %`);
  // Con otras reglas de clasificación, las categorías con más ruido bajan a propósito (hospital: de 8.601 a unos 1.800 en España)
  const same = (prev.reglas ?? 1) === (info.reglas ?? 1), least = (c: string) => (same ? 0.85 : c === 'hospital' ? 0.08 : 0.7);
  for (const c of ['pharmacy', 'fuel', 'hospital', 'food', 'cafe', 'market', 'hotel', 'bank']) { const a = prev.categorias?.[c] ?? 0, b = info.categorias?.[c] ?? 0; if (a > 200) check(b / a > least(c), `${c}: ${a} → ${b}${same ? '' : ' (otras reglas)'}`); }
}
check((info.estado.cerrado ?? 0) / info.lugares < 0.2, `cerrados: ${(((info.estado.cerrado ?? 0) / info.lugares) * 100).toFixed(1)} %`);
// Costas, islas y fronteras dejan sitios fuera de todo contorno; en España, casi ninguno
// En los países de unas pocas islas (Tuvalu, Islas Salomón) casi un tercio queda en atolones que no están en los contornos
if (info.municipios) check(info.conMunicipio / info.lugares > (dir.cc === 'ES' ? 0.95 : info.lugares < 5000 ? 0.5 : 0.7), `con municipio: ${((info.conMunicipio / info.lugares) * 100).toFixed(1)} %`);

// 3. Búsquedas que deben salir (tools/atlas/pruebas/<cc>.json): datos reales, no añadidos a mano
const cases = `${import.meta.dirname}/pruebas/${dir.cc.toLowerCase()}.json`;
if (fs.existsSync(cases)) {
  // Como en la app: vale el nombre principal o cualquiera de los alternativos (una catedral suele llamarse por su advocación)
  const list = JSON.parse(fs.readFileSync(cases, 'utf8')) as { q: string; en: [number, number]; km: number }[], lost: string[] = [];
  for (const c of list) {
    const q = tokens(c.q), r = await f.byName(q.key, { fuzzy: true });
    const hit = r.rows.filter((p) => Math.max(...[p.name, ...(p.alt ?? '').split('|')].map((x) => (x ? match(q, x, p.town).score : 0))) >= 0.6 && meters(p.at, c.en) < c.km * 1000);
    if (hit.length) ok.push(`«${c.q}»: ${hit[0].name} (${hit[0].town}), ${(meters(hit[0].at, c.en) / 1000).toFixed(1)} km, ${hit[0].state} ${hit[0].q}`);
    else { lost.push(c.q); console.log(`aviso «${c.q}»: no está`); }
  }
  // Un nombre que cambia en los datos no invalida un país; que falten varios, sí
  check(lost.length <= list.length / 4, `búsquedas de referencia: ${list.length - lost.length} de ${list.length}${lost.length ? `; faltan ${lost.join(', ')}` : ''}`);
}
void boxAround;
console.log(ok.map((s) => 'bien  ' + s).join('\n'));
if (bad.length) { console.log(bad.slice(0, 30).map((s) => 'MAL   ' + s).join('\n')); console.log(`${bad.length} comprobaciones fallidas`); if (process.env.GITHUB_ACTIONS) console.log(`::error title=Comprobación::${bad.slice(0, 5).join('; ')}`); if (!force) process.exit(1); }
