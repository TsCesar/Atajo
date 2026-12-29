/**
 * Rehace un paquete ya publicado con las reglas de hoy (municipio, clase y fiabilidad) sin volver a pedir los datos a nadie:
 * los lugares son los mismos y cambian de fecha solo el paquete y su informe. El estado para comparar generaciones no se toca.
 * Con --n (cuántos lugares tiene) se parte de un paquete que no es el del informe: la versión anterior, si una regla quitó de más.
 *
 *   node --experimental-strip-types tools/atlas/rehacer.ts --cc DE --paquete X.atl [--mas mas-X.atl] --informe informe-de.json --mun mun-DE.ndjson [--wd conocidos-DE.ndjson] [--fuera wd-zz.ndjson.gz] --out out
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { LAYERS, SRC, type AtlasPlace, type MuniRow } from '../../web/src/atlas/format.ts';
import { RULES_V } from '../../web/src/search/categories.ts';
import { abre, enBlanco } from './abre.ts';
import { addWikidata, freeArticles, offEarth, reweigh, townNames, uniteSights, uniteTwins, type WdRow, type Work } from './fusion.ts';
import { counts } from './informe.ts';
import { elsewhere } from './leer.ts';
import { tidy } from './limpieza.ts';
import { assigner, cityOfFamous, joinTwins, locator, nameByTown, readMunis } from './municipios.ts';
import { writePack } from './paquete.ts';

const arg = (k: string, d = '') => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const cc = arg('cc').toUpperCase(), out = arg('out', 'out'), old = JSON.parse(fs.readFileSync(arg('informe'), 'utf8')), t0 = Date.now();
const log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s] ${s}`), today = arg('fecha', new Date().toISOString().slice(0, 10)), ym = Number(today.slice(0, 7).replace('-', ''));
const f = abre(arg('paquete'), arg('mas')), dir = await f.dir(), names = new Map((await f.munis()).map((m) => [m.id, m.name])), seen = new Set<string>(), all: AtlasPlace[] = [];
for (const l of LAYERS) { const d = dir.layers[l]; if (d) for (let i = 0; i < d.id.length; i += 20) for (const p of await f.cells(l, d.id.slice(i, i + 20).map((_, k) => i + k))) if (!enBlanco(p) && !seen.has(p.id)) { seen.add(p.id); all.push(p); } }
seen.clear();
log(`${all.length} lugares leídos de ${path.basename(arg('paquete'))} (${old.lugares} según su informe)`);
if (Math.abs(all.length / Number(arg('n', String(old.lugares))) - 1) > 0.002) throw new Error('El paquete no tiene los lugares que dice su informe');

if ((old.reglas ?? 1) < 2) for (const p of all) reweigh(p, ym);
// Textos mal codificados, nombres vacíos y los que dicen ellos mismos que el sitio ha cerrado
const limpio = { textos: 0, sinNombre: 0, cierres: 0, temporales: 0 };
{ let k = 0; for (const p of all) if (tidy(p, limpio, ym, cc)) all[k++] = p; log(`Limpieza: ${JSON.stringify(limpio)}; fuera ${all.length - k}`); all.length = k; }
const lejos = offEarth(all, elsewhere(arg('fuera')));
if (lejos.size) { let k = 0; for (const p of all) if (!lejos.has(p)) all[k++] = p; all.length = k; log(`De otros mundos: ${lejos.size} (${[...lejos].slice(0, 5).map((p) => p.name).join(', ')})`); }
log(`Artículos de Wikidata pegados a un negocio de al lado: ${JSON.stringify(freeArticles(all as Work[]))}`);
// Lo más conocido del mundo (wd_mundo.ts), para los países cuya consulta de Wikidata no llegó o se quedó a medias
const fama = arg('wd') && fs.existsSync(arg('wd')) ? addWikidata(all as Work[], fs.readFileSync(arg('wd'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as WdRow)) : null;
if (fama) log(`De los más conocidos del mundo: ${JSON.stringify(fama)}`);
let unidos = 0, gemelos = 0;
// La localidad que venía del municipio se cambia con él; la que escribió alguien en OpenStreetMap se queda
let munis: MuniRow[] = [], moved = 0;
if (cc === 'ZZ') { moved = cityOfFamous(all); log(`${moved} lugares del mundo con su ciudad`); }
else {
  const { munis: limits, find, counties, cities, regions } = await readMunis(arg('mun'), cc);
  log(`${nameByTown(limits, all)} municipios con el nombre en otro alfabeto se llaman como su población principal`);
  let miss = 0, seenN = 0;
  for (let i = 0; i < all.length; i += Math.max(1, Math.floor(all.length / 20000))) { seenN++; if (!find(all[i].at)) miss++; }
  const up = locator(counties), upper = counties.length > 0 && miss / Math.max(1, seenN) > 0.08, own = upper ? (p: [number, number]) => find(p) ?? up(p) : find;
  log(`${joinTwins(limits, upper ? counties : [])} contornos eran el mismo municipio que otro`);
  const was = all.map((p) => names.get(p.muni!) ?? ''), keep = new Set<AtlasPlace>();
  all.forEach((p, i) => { if (p.src === SRC.osm && p.town && p.town !== was[i]) keep.add(p); });
  const muni = assigner(own, counties, (p: AtlasPlace) => keep.has(p), regions);
  muni.put(all); munis = muni.rows();
  const now = new Map(munis.map((m) => [m.id, m.name]));
  all.forEach((p, i) => { if ((now.get(p.muni!) ?? '') !== was[i]) moved++; });
  unidos = uniteSights(all); gemelos = uniteTwins(all);
  log(`Nombres de negocios que llevaban los pueblos: ${townNames(all)}`);
  log(`Repetidos, unidos: ${unidos} monumentos y museos, ${gemelos} negocios`);
  log(`${cities} ciudades por su nombre; ${munis.length} municipios con lugares (antes, ${names.size}); ${moved} lugares cambian de municipio`);
}

fs.mkdirSync(out, { recursive: true });
// Al rehacer dos veces seguidas, lo que se quitó la primera ya no está: las cuentas se suman. Al volver a la versión anterior, no
const again = Number(arg('n', String(old.lugares))) === old.lugares ? old.rehecho : null;
const more = <T extends Record<string, number>>(x: T, k: 'limpieza' | 'repetidos'): T => Object.fromEntries(Object.entries(x).map(([a, v]) => [a, v + (again?.[k]?.[a] ?? 0)])) as T;
// Varias el mismo día se distinguen con una letra
const m = /^(\d{4}-\d\d-\d\d)([a-z]?)$/.exec(old.version), version = m?.[1] === today ? today + String.fromCharCode((m[2] || 'a').charCodeAt(0) + 1) : today;
const file = `lugares-${cc.toLowerCase()}-${version}.atl`;
const pk = writePack(path.join(out, file), { cc, name: dir.name, version, data: dir.data, places: all, munis, license: dir.license });
const buf = fs.readFileSync(path.join(out, file));
fs.writeFileSync(path.join(out, `informe-${cc.toLowerCase()}.json`), JSON.stringify({
  ...old, mas: undefined, version, reglas: RULES_V, fichero: file, bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), ...counts(all), municipios: munis.length,
  celdas: Object.fromEntries(Object.entries(pk.dir.layers).map(([l, d]) => [l, { celdas: d!.id.length, mayor: d!.len.reduce((a, b) => Math.max(a, b), 0) }])), nombres: { trozos: pk.dir.names?.p.length, mayor: (pk.dir.names?.len ?? []).reduce((a, b) => Math.max(a, b), 0) }, secciones: pk.bySection,
  rehecho: { de: old.version, reglas: old.reglas ?? 1, cambianDeMunicipio: moved, limpieza: more(limpio, 'limpieza'), repetidos: more({ monumentos: unidos, negocios: gemelos }, 'repetidos'), ...(fama ? { conocidos: fama } : {}) }, segundos: Math.round((Date.now() - t0) / 1000),
}, null, 1));
log(`${file}: ${(buf.length / 1e6).toFixed(1)} MB`);
