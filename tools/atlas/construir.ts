/**
 * Live Places: construye el paquete de lugares de un país a partir de OpenStreetMap, Overture, registros
 * oficiales y Wikidata, comparándolo con la generación anterior.
 *
 *   node --max-old-space-size=12000 --experimental-strip-types tools/atlas/construir.ts \
 *     --cc ES --nombre España --osm es.geojsonseq --ov ov-ES.ndjson --mun mun-ES.ndjson \
 *     [--wd wd-ES.ndjson] [--oficial a.ndjson,b.ndjson] [--estado estado-es.ndjson.gz] --version 2026-12-23 --datos '{"overture":"…"}' --out out
 *
 * Deja en <out>: lugares-<cc>-<versión>.atl, estado-<cc>.ndjson.gz e informe-<cc>.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { applyCorrections, type Correction } from './comunidad.ts';
import { createHash } from 'node:crypto';
import { SRC, type AtlasPlace, type MuniRow } from '../../web/src/atlas/format.ts';
import { layersOf } from '../../web/src/atlas/kinds.ts';
import { fold } from '../../web/src/search/text.ts';
import { RULES_V } from '../../web/src/search/categories.ts';
import { addWikidata, appOf, confirmOfficial, fuse, placeLoose, type Loose, type FusionStats, offEarth, overtureWeight, slim, townNames, uniteSights, uniteTwins, type WdRow, type Work } from './fusion.ts';
import { clean, diff, readState, writeState, type Change, type Row } from './estado.ts';
import { elsewhere, fromOsmFeature, fromOverture, lines, type Ghost } from './leer.ts';
import { counts } from './informe.ts';
import { address, quiet, tidy, type CleanStats } from './limpieza.ts';
import { ashore, assigner, cityOfFamous, joinTwins, locator, type Muni, nameByTown, readMunis } from './municipios.ts';
import { writePack } from './paquete.ts';

const arg = (k: string, d = '') => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const cc = arg('cc').toUpperCase(), out = arg('out', 'out'), version = arg('version', new Date().toISOString().slice(0, 10));
const ymNow = Number(arg('ahora', version.slice(0, 7).replace('-', '')));
const t0 = Date.now(), log = (s: string) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0)} s] ${s}`);
fs.mkdirSync(out, { recursive: true });

// 1. Fuentes
const unplaced: Work[] = [], files = (k: string) => arg(k).split(',').filter(Boolean);
/** Fiabilidad de una ficha de Overture, desempatada con el número que trae, y la mínima en un país con cupo. */
const trust = (p: Work) => overtureWeight(p.src, p.conf ?? 0.5) + (p.conf ?? 0.5) / 1000;
let floor = 0;
/** Fuera lo que no ayuda a encontrar un sitio: fichas de muy poca confianza y sociedades mercantiles disueltas o sin tipo. */
const worth = (p: Work) => (p.conf ?? 0) >= 0.2 && (!floor || trust(p) >= floor) && !(p.src === SRC.brightquery && (p.closed || !p.cat || (p.conf ?? 0) < 0.45));
/**
 * Los países más grandes (Francia, Alemania, el Reino Unido) se funden por franjas de longitud, para que quepan en
 * memoria. Cada franja se lee con un margen por los lados y solo aporta lo que cae dentro, así que lo que está junto
 * al límite se compara igualmente con sus vecinos.
 */
async function bands(): Promise<[number, number][]> {
  const xs: number[] = [], w: number[] = [], cap = Number(arg('tope', '0'));
  let n = 0;
  for (const f of files('ov')) for await (const l of lines(f)) if (n++ % 40 === 0) { const p = fromOverture(JSON.parse(l)); if (p) xs.push(p.at[0]); if (p && cap && worth(p)) w.push(trust(p)); }
  // Un país que no cabe en memoria (Estados Unidos): se quedan los sitios con más probabilidad de existir hasta llenar el cupo
  if (cap && w.length * 40 > cap) {
    w.sort((a, b) => b - a); floor = w[Math.floor(cap / 40)];
    log(`Overture tiene unos ${Math.round((w.length * 40) / 1e5) / 10} millones que valen: entran los de fiabilidad de ${floor.toFixed(2)} o más, ${Math.round((w.filter((x) => x >= floor).length * 40) / 1e5) / 10} millones`);
    n = Math.min(n, cap);
  }
  const k = Number(arg('franjas', '0')) || (n < 3_600_000 ? 1 : Math.ceil(n / 2_000_000));
  xs.sort((a, b) => a - b);
  const cut = Array.from({ length: k - 1 }, (_, i) => xs[Math.floor((xs.length * (i + 1)) / k)]);
  return Array.from({ length: k }, (_, i) => [i ? cut[i - 1] : -Infinity, i < k - 1 ? cut[i] : Infinity]);
}

// 2. Municipios (antes de fundir: Overture trae a veces la localidad de otra provincia)
const { munis, counties, regions, find, cities } = arg('mun') ? await readMunis(arg('mun'), cc) : { munis: [] as Muni[], counties: [] as Muni[], regions: new Map<string, string>(), find: () => null, cities: 0 };
let findMuni: (p: [number, number]) => Muni | null = find;
log(`Municipios: ${munis.length}, ${cities} reconocidos por el nombre de su ciudad; provincias: ${counties.length}`);

// 3. Fusión y fiabilidad
const places: Work[] = [], stats: FusionStats = { osm: 0, overture: 0, unidos: 0, repetidos: 0, cerradosOsm: 0, reaperturas: 0 }, MARGIN = 0.012, zones = await bands();
for (const [x0, x1] of zones) {
  const osm: Work[] = [], over: Work[] = [], official: Work[] = [], regs: Work[] = [], ghosts: Ghost[] = [], mine = (p: { at: [number, number] }) => p.at[0] >= x0 - MARGIN && p.at[0] < x1 + MARGIN;
  // Con dos extractos (Portugal y Azores) hay objetos que vienen en los dos
  const got = arg('varios') ? new Set<string>() : null;
  for (const f of files('osm')) for await (const l of lines(f)) { const g: Ghost[] = [], p = fromOsmFeature(JSON.parse(l), g); if (p && mine(p) && !got?.has(p.id)) { got?.add(p.id); osm.push(p); } for (const x of g) if (mine(x)) ghosts.push(x); }
  log(`${zones.length > 1 ? `Franja ${zones.findIndex((z) => z[0] === x0) + 1} de ${zones.length}. ` : ''}OpenStreetMap: ${osm.length} lugares, ${ghosts.length} cerrados`);
  for (const f of files('ov')) for await (const l of lines(f)) { const p = fromOverture(JSON.parse(l)); if (p && worth(p) && mine(p)) over.push(p); }
  log(`Overture: ${over.length}`);
  for (const f of files('oficial')) for await (const l of lines(f)) { const p = { state: 'unico', q: 0, date: ymNow, src: SRC.oficial, ...JSON.parse(l) }; if (p.ghost) { if (mine(p)) ghosts.push({ name: p.name, at: p.at, date: p.date, key: 'oficial' }); continue; } if (p.name) p.name = quiet(p.name); if (p.addr) p.addr = address(p.addr, /^(gencat|gensa|gia|bcn)/.test(p.id), p.town); if (!p.at) { if (x0 === -Infinity) unplaced.push(p); } else if (mine(p)) (p.src === SRC.otras ? regs : official).push(p); }
  if (official.length + regs.length) log(`Registros: ${official.length} oficiales y ${regs.length} por contrastar`);
  const r = fuse(osm, over, official, ghosts, ymNow, regs);
  for (const k of Object.keys(stats) as (keyof FusionStats)[]) stats[k] += r.stats[k];
  for (const p of r.places) if (p.at[0] >= x0 && p.at[0] < x1) { slim(p); places.push(p); }
  log(`Fusión: ${places.length} lugares; ${JSON.stringify(r.stats)}`);
}
log(`Oficiales sin posición: ${unplaced.length}`);

// 3 bis. Textos mal codificados, nombres vacíos y los que dicen ellos mismos que el sitio ha cerrado
const limpio: CleanStats = { textos: 0, sinNombre: 0, cierres: 0, temporales: 0 };
{ let k = 0; for (const p of places) if (tidy(p, limpio, ymNow, cc)) places[k++] = p; places.length = k; log(`Limpieza: ${JSON.stringify(limpio)}`); }

// 4. Wikidata: importancia (en cuántas Wikipedias está), foto, protección y lo que las demás fuentes no tienen
const wd: WdRow[] = [];
if (arg('wd')) for (const f of arg('wd').split(',')) for await (const l of lines(f)) wd.push(JSON.parse(l));
const wdStats = addWikidata(places, wd);
log(`Wikidata: ${JSON.stringify(wdStats)}`);

// 5. Municipio de cada lugar
// Un extracto con varios países (Senegal y Gambia, los Estados del Golfo…): solo lo que cae en este
if (arg('recortar') && munis.length > 3) { const n = places.length, l = places.filter((p) => (p.groups?.has('overture') ?? false) || findMuni(p.at)); places.length = 0; for (const p of l) places.push(p); log(`Fuera del país: ${n - places.length}`); }
if (cc !== 'ZZ') log(`${nameByTown(munis, places)} municipios con el nombre en otro alfabeto se llaman como su población principal`);
// Donde los contornos finos son solo ciudades (Irlanda, Eslovenia, Estados Unidos), el resto cae en su condado o concejo
{
  let miss = 0, seen = 0;
  for (let i = 0; i < places.length; i += Math.max(1, Math.floor(places.length / 20000))) { seen++; if (!findMuni(places[i].at)) miss++; }
  if (counties.length && miss / Math.max(1, seen) > 0.08) {
    const up = locator(counties); findMuni = (p) => find(p) ?? up(p);
    log(`Fuera de un municipio con contorno: ${((miss / seen) * 100).toFixed(0)} %; ahí se usan las ${counties.length} divisiones mayores`);
    log(`${joinTwins(munis, counties)} contornos eran el mismo municipio que otro`);
  } else log(`${joinTwins(munis)} contornos eran el mismo municipio que otro`);
}
let muni = assigner(cc === 'ZZ' ? findMuni : ashore(findMuni), counties, (p: AtlasPlace) => p.src === SRC.osm, regions);
muni.put(places);
// Con contornos de menos de la mitad del país, «todo el municipio» sería mentira: mejor no decir de cuál es ninguno
if (cc !== 'ZZ' && munis.length) {
  const con = places.reduce((n, p) => n + (p.muni ? 1 : 0), 0) / Math.max(1, places.length);
  if (con < 0.5) { log(`Solo el ${(con * 100).toFixed(0)} % cae en un municipio: este país va sin municipios`); for (const p of places) p.muni = undefined; muni = assigner(() => null, [], () => true); }
}
const repetidos = { monumentos: 0, negocios: 0 };
if (cc === 'ZZ') cityOfFamous(places);
else { repetidos.monumentos = uniteSights(places); repetidos.negocios = uniteTwins(places); log(`Repetidos, unidos: ${repetidos.monumentos} monumentos y museos, ${repetidos.negocios} negocios; fuera ${townNames(places)} nombres de negocios que llevaban los pueblos`); }
// Wikidata pone en un país cosas que tienen parte en él (carreteras, ríos): fuera lo que no cae en ninguno de sus municipios
if (munis.length > 3) {
  const n = places.length, near = (at: [number, number]) => munis.some((m) => at[0] > m.box[0] - 0.02 && at[0] < m.box[2] + 0.02 && at[1] > m.box[1] - 0.02 && at[1] < m.box[3] + 0.02);
  const l = places.filter((p) => p.muni || !(p.groups?.size === 1 && p.groups.has('wikidata')) || near(p.at));
  if (l.length < n) { places.length = 0; for (const p of l) places.push(p); log(`Wikidata fuera del país: ${n - l.length}`); }
}
// Registros sin coordenadas: se comprueban contra lo que hay en su municipio
const ofi = confirmOfficial(places, unplaced, ymNow);
if (unplaced.length) log(`Registros sin posición: ${ofi.confirmados} confirman un lugar conocido y ${ofi.sinSitio} no se han encontrado`);
// Los que no se parecen a nada conocido: donde dice su dirección, o en su pueblo, y dicho
const { sueltos, ...registros } = ofi, puestos: Record<string, unknown> = {};
if (sueltos.length) {
  const pueblos = new Map<string, Work[]>(), clave = (n?: string) => fold(n ?? '').replace(/^(.*) (el|la|los|las)$/, '$2 $1');
  for (const p of places) if (/^place:(village|hamlet|town|isolated_dwelling|suburb|neighbourhood|locality)$/.test(p.cat)) (pueblos.get(clave(p.name)) ?? pueblos.set(clave(p.name), []).get(clave(p.name))!).push(p);
  const deMuni = (p: Work, town?: string) => clave(p.town) === clave(town?.replace(/\s*\((el|la|los|las)\)$/i, ' $1'));
  const r = placeLoose(places, sueltos as Loose[], ymNow, (o) => {
    const town = o.town?.replace(/\s*\((el|la|los|las)\)$/i, ' $1'), l = (pueblos.get(clave((o as Loose).nuc?.replace(/\s*\((el|la|los|las)\)$/i, ' $1') || town)) ?? []).filter((p) => deMuni(p, town) || clave(p.name) === clave(town));
    // Dos aldeas con el mismo nombre en el mismo municipio: no se sabe cuál es
    return l.length === 1 ? { at: l[0].at, people: Number(l[0].tags?.population) || undefined } : null;
  });
  muni.put(r.puestos); for (const p of r.puestos) places.push(p);
  Object.assign(puestos, { nuevos: r.puestos.length, yaEstaban: r.repetidos, sinSitio: r.sinSitio, ...r.por });
  log(`Registros situados por su dirección: ${JSON.stringify(puestos)}`);
}

// 5 bis. Avisos de la comunidad que ya ha aprobado una persona
const notes: Correction[] = [];
for (const f of files('correcciones')) for (const x of [JSON.parse(fs.readFileSync(f, 'utf8'))].flat()) notes.push(x);
const community = applyCorrections(places, notes, cc, ymNow);
if (notes.length) log(`Comunidad: ${community.aplicadas} de ${community.recibidas} correcciones aplicadas; ${community.revisar.length} por revisar`);

// 6. Qué ha cambiado, franja a franja: el estado anterior de un país grande ocupa tanto como el nuevo
let edge: Work[] = [];
const rows: Row[] = [], changes: Change[] = [];
let before = 0, saved = 0;
places.sort((a, b) => a.at[0] - b.at[0]);
let from = 0;
for (const [x0, x1] of zones) {
  let to = from;
  while (to < places.length && places[to].at[0] < x1) to++;
  const own = (at: [number, number]) => at[0] >= x0 && at[0] < x1, near = (at: [number, number]) => at[0] >= x0 - MARGIN && at[0] < x1 + MARGIN, beside: Work[] = [];
  for (let k = to; k < places.length && near(places[k].at); k++) beside.push(places[k]);
  if (zones.length > 1) beside.push(...edge.filter((p) => near(p.at)));
  const prev = await readState(arg('estado'), zones.length > 1 ? near : undefined), d = diff(prev, places.slice(from, to), ymNow, zones.length > 1 ? { beside, mine: own } : {});
  for (const r of prev.values()) if (own(r.p.at)) before++;
  // Lo que se conserva sin fuente trae el municipio de la generación anterior, con otra numeración
  muni.put(d.kept.map((r) => r.p));
  for (const r of d.rows) rows.push(r);
  for (const c of d.changes) changes.push(c);
  saved += d.kept.length;
  // Lo de esta franja ya está copiado: se suelta para dejar sitio (salvo el borde, que mira la siguiente)
  edge = []; for (let k = from; k < to; k++) { if (places[k].at[0] >= x1 - MARGIN) edge.push(places[k]); (places as (Work | null)[])[k] = null; }
  from = to;
}
log(`Cambios: ${changes.length} (anterior: ${before}); conservados sin fuente: ${saved}`);

// 6 bis. Lo que está en Marte o en la Luna y se publicó por error: también si solo quedaba en la generación anterior
const lejos = offEarth(rows.map((r) => r.p), elsewhere(arg('fuera')));
if (lejos.size) { let k = 0; for (const r of rows) if (!lejos.has(r.p)) rows[k++] = r; rows.length = k; log(`De otros mundos: ${lejos.size} (${[...lejos].slice(0, 5).map((p) => p.name).join(', ')})`); }

// 7. Paquete
const all: AtlasPlace[] = rows.map((r) => r.p), muniRows: MuniRow[] = muni.rows();
const file = `lugares-${cc.toLowerCase()}-${version}.atl`;
let cats: string[] | undefined;
try { cats = JSON.parse(fs.readFileSync(path.join(path.dirname(arg('estado')), `informe-${cc.toLowerCase()}.json`), 'utf8')).cats; } catch { /* primera vez, o un informe de antes */ }
const pk = writePack(path.join(out, file), { cc, name: arg('nombre', cc), version, data: JSON.parse(arg('datos', '{}')), places: all, munis: muniRows, cats, license: 'ODbL 1.0 (OpenStreetMap); CDLA-Permissive-2.0 y Apache-2.0 (Overture); CC BY 4.0 (registros oficiales)' });
await writeState(path.join(out, `estado-${cc.toLowerCase()}.ndjson.gz`), rows);
const buf = fs.readFileSync(path.join(out, file));

// 8. Informe
const kinds: Record<string, number> = {};
for (const c of changes) kinds[c.k] = (kinds[c.k] ?? 0) + 1;
const informe = {
  cc, version, reglas: RULES_V, fichero: file, bytes: buf.length, sha256: createHash('sha256').update(buf).digest('hex'), datos: JSON.parse(arg('datos', '{}')), ...counts(all),
  fusion: stats, limpieza: limpio, repetidos, wikidata: wdStats, registros: { ...registros, puestos }, comunidad: community, municipios: muniRows.length,
  celdas: Object.fromEntries(Object.entries(pk.dir.layers).map(([l, d]) => [l, { celdas: d!.id.length, mayor: d!.len.reduce((a, b) => Math.max(a, b), 0) }])), nombres: { trozos: pk.dir.names?.p.length, mayor: (pk.dir.names?.len ?? []).reduce((a, b) => Math.max(a, b), 0) }, secciones: pk.bySection,
  cambios: { anterior: before, porTipo: kinds, conservados: saved, muestra: Object.fromEntries(Object.keys(kinds).map((k) => [k, changes.filter((c) => c.k === k).slice(0, 12)])) }, segundos: Math.round((Date.now() - t0) / 1000),
};
fs.writeFileSync(path.join(out, `informe-${cc.toLowerCase()}.json`), JSON.stringify({ ...informe, cats: pk.dir.cats }, null, 1));
fs.writeFileSync(path.join(out, `cambios-${cc.toLowerCase()}.ndjson`), changes.filter((c) => c.k !== 'nuevo').map((c) => JSON.stringify(c)).join('\n'));
log(`${file}: ${(buf.length / 1e6).toFixed(1)} MB, ${all.length} lugares`);
void clean;
