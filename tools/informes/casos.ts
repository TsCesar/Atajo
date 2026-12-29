/**
 * Casos obligatorios de los encargos que se pueden comprobar sin un teléfono: con los ficheros publicados y el
 * mismo código que lleva la app. Escribe la tabla de resultados; lo que falla sale como fallo.
 *
 *   DATOS=/tmp/real PACKS=/tmp/packs.json RELEASE=/tmp/ficheros.json CAMBIOS=/tmp/cambios-es.ndjson INFORME=/tmp/informe-es.json \
 *     node --experimental-strip-types --no-warnings tools/informes/casos.ts > docs/casos-obligatorios.md
 *
 * DATOS: mapas.json, zonas-*.json y z/<zona>-<fecha>-routing.gz · PACKS: { CC: fichero .atl } · RELEASE: nombre → bytes
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { AtlasFile, boxAround, type ByteSource } from '../../web/src/atlas/reader.ts';
import { AtlasSet, toPlace } from '../../web/src/atlas/set.ts';
import { CATEGORIES } from '../../web/src/api/overpass.ts';
import { provinceAt } from '../../web/src/api/spain.ts';
import { countriesNear } from '../../web/src/api/world.ts';
import { candidates, planTrip, straight, type TripPrefs } from '../../web/src/explore/planner.ts';
import { dedupe, sightOf } from '../../web/src/explore/sights.ts';
import { runSearch, understand } from '../../web/src/search/engine.ts';
import { Gazetteer } from '../../web/src/search/gazetteer.ts';
import { byCountry } from '../../web/src/search/groups.ts';
import { cuisineOf } from '../../web/src/search/words.ts';
import { WorldRegions } from '../../web/src/search/regions.ts';
import { WorldWords } from '../../web/src/atlas/worldwords.ts';
import type { Truck } from '../../web/src/truck/rules.ts';
import { decodePolyline, dist, type LngLat } from '../../web/src/util/geo.ts';
import { stateOf } from '../../web/src/util/live.ts';

const D = process.env.DATOS ?? '/tmp/real', json = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const bufs = new Map<string, Buffer>();
// Lo que la app pide a sus Releases sale de la copia local, también por rangos; cualquier otro servidor «no contesta»
(globalThis as any).fetch = async (u: string, o: any = {}) => {
  const m = /regiones\/([^/]+)\/(.+)$/.exec(String(u)), z = m && bufs.get(`${m[1]}/${m[2]}`), g = /releases\/download\/mapas\/([^?]+)$/.exec(String(u)), f = g && `${D}/${g[1]}`;
  if (z) return new Response(z);
  if (!f || !fs.existsSync(f)) return new Response('no', { status: 404 });
  const q = /bytes=(\d+)-(\d+)/.exec(new Headers(o.headers).get('range') ?? ''), b = fs.readFileSync(f);
  return q ? new Response(b.subarray(+q[1], +q[2] + 1), { status: 206 }) : new Response(b);
};
const R = await import('../../web/src/offline/regions.ts'), { zoneHas, zoneGap } = await import('../../web/src/offline/world.ts');

const rows: string[] = [];
let bad = 0;
const h = (t: string, cols: string[]) => rows.push('', `## ${t}`, '', `| ${cols.join(' | ')} |`, `|${cols.map(() => ' --- ').join('|')}|`);
const row = (ok: boolean | null, ...c: (string | number)[]) => { if (ok === false) bad++; rows.push(`| ${[...c, ok === null ? '—' : ok ? 'Bien' : '**Falla**'].join(' | ')} |`); };
const km = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} km`).replace('.', ',');
const n = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const LEON: LngLat = [-5.5671, 42.5987], MADRID: LngLat = [-3.7038, 40.4168];

// --- Lugares -------------------------------------------------------------------------------------------------------
const open = (f: string) => { const fd = fs.openSync(f, 'r'); const src: ByteSource = { read: async (off, len) => { const b = Buffer.alloc(len), k = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, k); } }; return new AtlasFile(src); };
const disk = (f: string): ByteSource => { const fd = fs.openSync(f, 'r'); return { read: async (off, len) => { const b = Buffer.alloc(len), k = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, k); } }; };
const packs = new Map(Object.entries(json(process.env.PACKS ?? '/tmp/packs.json') as Record<string, string>).map(([cc, f]) => [cc, open(f)]));
const set = new AtlasSet(async (cc) => (packs.has(cc) ? { cc, file: packs.get(cc)!, ver: 'v' } : null)), pub = (f: string) => json(new URL(`../../web/public/${f}`, import.meta.url).pathname), G = new Gazetteer(pub('ciudades.json'), new WorldRegions(pub('regiones.json')));
const words = process.env.PALABRAS ? new WorldWords(disk(process.env.PALABRAS)) : null, env = { get: async () => { throw new Error('sin servidores'); }, online: () => true, atlas: set, towns: async () => G, provinceAt, ...(words ? { words: async () => words } : {}) } as any;
const find = (q: string, near: LngLat, deep = false) => runSearch(env, q, { near, deep });

h('Buscador', ['Se escribe', 'Desde', 'Primer resultado', 'A qué distancia de donde está', 'Otros «exactos» fuera de sitio', 'Tiempo', '']);
rows.splice(rows.length - 2, 0, 'Solo con los paquetes publicados, sin ningún servidor de búsqueda: es lo mínimo que se encuentra.', '');
// Radio negativo: no consta en ninguna fuente, y lo correcto es no dar por bueno el de otra población
const CASES: [string, LngLat, string, LngLat, number][] = [
  ['Karting GP de León', LEON, 'León', [-5.5133, 42.5473], 5500], ['Karting León', LEON, 'León', [-5.5133, 42.5473], 5500],
  ['Mezquita de Córdoba', LEON, 'León', [-4.7794, 37.8789], 400], ['Mezquita de Córdoba', MADRID, 'Madrid', [-4.7794, 37.8789], 400],
  ['Sagrada Familia Barcelona', LEON, 'León', [2.1744, 41.4036], 400], ['Sagrada Famila', LEON, 'León', [2.1744, 41.4036], 400], ['Alhambra', LEON, 'León', [-3.5895, 37.1761], 900],
  ['Burger King Astorga', LEON, 'León', [-6.0563, 42.4588], -6000], ['Iglesia de San Sebastián Madrid', LEON, 'León', [-3.6994, 40.4136], 300],
  ['Torre Eiffel', LEON, 'León', [2.2945, 48.8584], 400], ['Coliseo Roma', LEON, 'León', [12.4922, 41.8902], 500], ['Museo Británico', LEON, 'León', [-0.1269, 51.5194], 500],
  ['Estatua de la Libertad', LEON, 'León', [-74.0445, 40.6892], 700], ['Machu Picchu', LEON, 'León', [-72.545, -13.1631], 2500], ['Taj Mahal', LEON, 'León', [78.0421, 27.1751], 900],
  ['Aeropuerto de Tokio Haneda', LEON, 'León', [139.7798, 35.5494], 4000], ['Aeropuerto JFK', LEON, 'León', [-73.7781, 40.6413], 4000],
];
for (const [q, near, from, at, r] of CASES) {
  const t0 = performance.now(), x = await find(q, near), ms = performance.now() - t0, f = x.hits[0];
  const wrong = x.hits.filter((p) => p.quality === 'exact' && dist(p.at, at) > Math.max(Math.abs(r) * 4, 15000)).slice(0, 3);
  row(r < 0 ? !x.hits.some((p) => p.quality !== 'partial' && dist(p.at, at) > -r) : !!f && dist(f.at, at) <= r, `«${q}»${r < 0 ? ' (no consta en ninguna fuente)' : ''}`, from, f ? `${f.name}${f.address ? `, ${f.address}` : ''}${f.quality === 'partial' ? ' (parecido)' : ''}` : 'nada', f ? km(dist(f.at, at)) : '—', wrong.length ? wrong.map((p) => `${p.name} (${km(dist(p.at, at))})`).join(', ') : 'ninguno', `${Math.round(ms)} ms`);
}

// --- Lo que pide el encargo de la RC4 -----------------------------------------------------------------------------------
h('Otros países, nombres ambiguos, otros idiomas y sitios cerrados', ['Se escribe', 'Desde', 'Lo que sale, por países', '¿Se da por seguro?', '']);
{
  const at = (p: any) => p.live?.cc && p.live.cc !== 'ZZ' ? p.live.cc : countriesNear(p.at, 3000)[0] ?? '??', closed: any[] = [];
  for (const c of await packs.get('ES')!.cellsIn('comida', boxAround(MADRID, 2500))) for (const p of await packs.get('ES')!.cells('comida', [c.i])) if (p.state === 'cerrado' && /^[A-ZÁÉÍÓÚÑ][\wáéíóúñ]+( [\wáéíóúñ]+){1,2}$/.test(p.name)) closed.push(p);
  const gone = closed.sort((a, b) => a.id.localeCompare(b.id))[0], CASOS: [string, LngLat, string, (x: any, g: any[]) => boolean][] = [
    ['Lion Crep', LEON, 'León', (_, g) => g[0].cc === 'ES' && g[0].hits[0].name === 'Lion Crep' && dist(g[0].hits[0].at, LEON) < 3000],
    ['León, México', LEON, 'León', (x) => dist(x.hits[0].at, [-101.6833, 21.1167]) < 15000], ['Plaza Mayor Salamanca', LEON, 'León', (x) => dist(x.hits[0].at, [-5.6639, 40.965]) < 300],
    ['Colosseo', LEON, 'León', (x) => dist(x.hits[0].at, [12.4922, 41.8902]) < 500], ['Brandenburger Tor', LEON, 'León', (x) => dist(x.hits[0].at, [13.3777, 52.5163]) < 400],
    ['清水寺', LEON, 'León', (x) => dist(x.hits[0].at, [135.785, 34.9949]) < 1500], ['Μυκήνες', LEON, 'León', (x) => dist(x.hits[0].at, [22.7565, 37.7308]) < 3000],
    ...(gone ? [[gone.name, MADRID, 'Madrid', (x: any) => x.hits.filter((p: any) => dist(p.at, gone.at) < 60).every((p: any) => p.live?.state === 'cerrado')] as any] : []),
  ];
  for (const [q, near, from, ok] of CASOS) {
    const x = await find(q, near, true), g = byCountry(x.hits.filter((p) => p.quality !== 'partial').length ? x.hits.filter((p) => p.quality !== 'partial') : x.hits, 'ES', at);
    row(x.hits.length > 0 && ok(x, g), `«${q}»${gone && q === gone.name ? ' (consta cerrado)' : ''}`, from, g.slice(0, 4).map((k) => `**${k.cc}** ${k.hits.slice(0, 2).map((p: any) => `${p.name}${p.address ? `, ${p.address}` : ''}${p.live?.state === 'cerrado' ? ' (cerrado)' : ''}`).join('; ')}${k.hits.length > 2 ? ` y ${k.hits.length - 2} más` : ''}`).join('<br>') || 'nada', x.sure ? 'Sí' : { varios: 'No: hay varios', parecido: 'No: solo se parece', lejos: 'No: está en otro sitio', portal: 'No: falta el portal' }[x.why as string] ?? 'No');
  }
}
h('Tipos de sitio escritos en el buscador, sin elegir ninguna sugerencia', ['Se escribe', 'Dónde busca', 'Sitios', 'El más cercano', 'Tiempo', '']);
rows.splice(rows.length - 2, 0, 'Desde León. Es lo mismo que hace la app al pulsar Buscar, con los paquetes publicados. «Abierto ahora» y «barato» se aplican después, con el horario de cada ficha y los precios oficiales.', '');
for (const q of ['veterinarios', 'farmacias', 'restaurantes', 'cafeterías', 'gasolineras', 'parkings', 'hospitales', 'supermercados', 'Veterinarios cerca de mí', 'Farmacias abiertas ahora', 'Restaurantes italianos en León', 'Parkings en Madrid', 'Gasolineras baratas', 'Cargadores eléctricos en Francia', 'Restaurantes en Roma', 'farmacias en Villablino']) {
  const t0 = performance.now(), i = await understand(q, LEON, async () => G), w: any = i.where, cat = CATEGORIES.find((c) => c.id === i.category), whole = w?.kind === 'country';
  const m = whole ? null : w?.kind === 'place' ? await set.muniNamed(w.name, w.cc ?? 'ES', LEON) : await set.muniAt(LEON), kind = i.cuisine ? cuisineOf(i.cuisine) : null;
  if (!cat || (!whole && !m)) { row(false, `«${q}»`, i.kind, '', '', ''); continue; }
  const { finder } = await set.find(cat, whole ? { kind: 'country', cc: w.cc, at: LEON } : { kind: 'muni', muni: m!, at: w?.kind === 'place' && m ? m.at ?? LEON : LEON } as any, undefined, kind ? (p) => kind.test.test(`${p.tags?.cuisine ?? ''} ${p.cat} ${p.name}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/_/g, ' ')) : undefined);
  await finder.next(whole ? 60 : Infinity, {}); const near = [...finder.all].sort((a: any, b: any) => dist(a.at, LEON) - dist(b.at, LEON))[0] as any, extra = [i.open && 'abiertos', i.cheap && 'baratos', kind && kind.label.toLowerCase()].filter(Boolean).join(', ');
  row(finder.all.length > 0, `«${q}»`, `${whole ? w.name : m!.name}${extra ? ` (${extra})` : ''}`, whole ? `${finder.all.length} y siguen por páginas` : n(finder.all.length), near ? `${near.name}, a ${km(dist(near.at, LEON))}` : 'nada', `${Math.round(performance.now() - t0)} ms`);
}

h('Búsqueda por municipios', ['Municipio', 'Farmacias', 'Restaurantes', 'Gasolineras', 'Supermercados', 'Talleres', 'Fuera del municipio', '']);
for (const name of ['León', 'Astorga', 'Ponferrada', 'Villaturiel', 'Madrid', 'Córdoba', 'Santiago de Compostela']) {
  const m = await set.muniNamed(name, 'ES', LEON), c: string[] = []; let out = 0;
  if (!m) { row(false, name, 'no se encuentra', '', '', '', '', ''); continue; }
  for (const id of ['pharmacy', 'food', 'fuel', 'market', 'repair']) {
    const cat = CATEGORIES.find((x) => x.id === id); if (!cat) { c.push('?'); continue; }
    const { finder } = await set.find(cat, { kind: 'muni', muni: m, at: LEON }); await finder.next(Infinity, {});
    c.push(n(finder.all.length)); out += finder.all.filter((p: any) => p.muni !== undefined && p.muni !== m.id).length;
  }
  row(out === 0, name, ...c, out);
}

// --- Cambios entre generaciones --------------------------------------------------------------------------------------
if (process.env.CAMBIOS && fs.existsSync(process.env.CAMBIOS)) {
  const raw = fs.readFileSync(process.env.CAMBIOS), txt = (process.env.CAMBIOS.endsWith('.gz') ? zlib.gunzipSync(raw) : raw).toString('utf8'), by = new Map<string, any[]>();
  for (const l of txt.split('\n')) if (l) { const j = JSON.parse(l); (by.get(j.k) ?? by.set(j.k, []).get(j.k)!).push(j); }
  h('Negocios nuevos, trasladados, cerrados y horarios', ['Cambio detectado entre dos generaciones reales de España', 'Cuántos', 'Un ejemplo']);
  const T: Record<string, string> = { sucursal: 'Sucursal nueva de una marca', cerrado: 'Cierre', 'cerrado-temporal': 'Cierre temporal', reabierto: 'Reapertura', renombrado: 'Cambio de nombre', trasladado: 'Traslado', punto: 'Punto corregido en el mapa', direccion: 'Cambio de dirección', horario: 'Cambio de horario', telefono: 'Cambio de teléfono', servicios: 'Cambio de servicios', desaparecido: 'Ya no está en las fuentes: se conserva', retirado: 'Sale: ya estaba cerrado, lo sustituye otro en el mismo punto o falta por tercera vez' };
  // «by appointment» y «"by appointment"» son lo mismo: no sirve de ejemplo
  const plain = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
  const inf = process.env.INFORME ? json(process.env.INFORME) : null, nice = (x: any) => typeof x === 'string' && x.length < 70 && !/https?:|[{|]/.test(x);
  if (inf?.cambios?.porTipo?.nuevo) rows.push(`| Sitio nuevo | ${n(inf.cambios.porTipo.nuevo)} | ${(inf.cambios.muestra?.nuevo ?? []).filter((x: any) => nice(x.name) && x.town).slice(0, 1).map((x: any) => `${x.name}, ${x.town}`).join('')} |`);
  for (const [k, t] of Object.entries(T)) {
    const l = by.get(k); if (!l) continue;
    const pair = l.some((x) => x.antes && x.ahora), e = l.find((x) => nice(x.name) && x.name && x.town && x.name.length < 40 && (!pair || (nice(x.antes) && nice(x.ahora) && plain(x.antes) !== plain(x.ahora) && (k !== 'horario' || (/\d/.test(x.antes) && /\d/.test(x.ahora)))))) ?? l[0], v = ['cerrado', 'reabierto', 'cerrado-temporal', 'sucursal'].includes(k) ? [] : [e.antes, e.ahora].filter(Boolean);
    rows.push(`| ${t} | ${n(l.length)} | ${[e.name, e.town].filter(Boolean).join(', ')}${v.length ? `: ${v.join(' → ')}` : ''} |`);
  }
}

// --- Estados: información antigua y lo que no se sabe --------------------------------------------------------------------
{
  const f = packs.get('ES')!, cnt: Record<string, number> = {}, un = { hours: 0, all: 0 };
  for (const l of ['comida', 'servicios', 'tiendas'] as const) for (const c of await f.cellsIn(l, boxAround(LEON, 9000))) for (const p of await f.cells(l, [c.i])) { cnt[p.state] = (cnt[p.state] ?? 0) + 1; un.all++; if (p.hours) un.hours++; }
  h('Información antigua o sin confirmar (León y alrededores)', ['Estado', 'Sitios', 'Lo que dice la app']);
  for (const [k, v] of Object.entries(cnt).sort((a, b) => b[1] - a[1])) rows.push(`| ${{ unico: 'Una sola fuente', confirmado: 'Varias fuentes o un registro', antiguo: 'Hace años que nadie lo revisa', cerrado: 'Cerrado', contradictorio: 'Las fuentes no coinciden', temporal: 'Cerrado por un tiempo' }[k] ?? k} | ${n(v)} | ${stateOf({ state: k as any, date: 202611 } as any).title} |`);
  rows.push('', `Con horario conocido, ${n(un.hours)} de ${n(un.all)} (${Math.round((un.hours / un.all) * 100)} %). En los demás la ficha dice «Horario sin confirmar» y nunca «Abierto».`);
}

// --- Mapas y rutas sin conexión --------------------------------------------------------------------------------------------
const cat = json(`${D}/mapas.json`), man: any[] = [], det = new Map<string, any>();
const detail = (cc: string) => { if (!det.has(cc)) { const c = cat.paises.find((x: any) => x.cc === cc), f = c && `${D}/${c.f}`; det.set(cc, f && fs.existsSync(f) ? json(f) : null); } return det.get(cc); };
/** El grafo guardado de una zona, si es exactamente el publicado (por su huella). */
const graph = (z: any) => [`${D}/z/${z.id}-${z.v}-routing.gz`, `${D}/z/${z.id}-routing.gz`].find((f) => fs.existsSync(f) && createHash('sha256').update(fs.readFileSync(f)).digest('hex') === z.files['routing.bin.gz'][2]) ?? null;
const add = (z: any, kind: string, cc: string) => { if (man.some((x) => x.id === z.id)) return true; const f = graph(z); if (!f) return false; bufs.set(`${z.id}/routing.bin`, zlib.gunzipSync(fs.readFileSync(f))); man.push({ format: 1, id: z.id, name: z.n, kind, cc, bbox: z.b, version: z.v, outline: z.p, modes: ['car', 'moto', 'bike', 'foot'], files: { 'routing.bin.gz': { size: 1, sha256: '' } }, ...(z.ccs ? { ccs: z.ccs } : {}) }); return true; };
for (const cc of new Set(['ES', 'PT', 'FR', 'IT', 'CH'])) { const d = detail(cc); if (!d) continue; for (const z of d.zonas) add(z, 'zona', cc); if (d.red) add(d.red, 'red', cc); }
for (const r of cat.redes) add(r, 'red', '');
R.setWebRegions(man); await new Promise((r) => setTimeout(r, 50));
const AV = { tolls: false, motorways: false, ferries: false, unpaved: false };
if (process.env.RELEASE) {
  const have = json(process.env.RELEASE) as Record<string, number>;
  h('Descargas', ['Selección', 'Ficheros', 'Tamaño', 'Publicados con el tamaño anunciado', '']);
  const check = (t: string, l: any[]) => { let b = 0, ok = 0; for (const z of l) { const s = [...Object.values(z.files as Record<string, [number, number]>), ...Object.values((z.x ?? {}) as Record<string, [number, number]>)].reduce((a, f) => Math.max(a, f[0] + f[1]), 0); b += s; if (have[z.f] === s) ok++; } row(l.length > 0 && ok === l.length, t, l.length, b > 1e9 ? `${(b / 1e9).toFixed(2).replace('.', ',')} GB` : `${Math.round(b / 1e6)} MB`, `${ok} de ${l.length}`); };
  const es = detail('ES');
  if (es) { check('Castilla y León (nueve provincias)', es.zonas.filter((z: any) => /Castilla y León/.test(z.r ?? ''))); check('España entera, con su red de carreteras', [...es.zonas, es.red]); }
  for (const p of cat.paises) if (p.cc !== 'ES' && detail(p.cc)) { const d = detail(p.cc); check(p.n, [...d.zonas, ...(d.red ? [d.red] : [])]); }
  check('Redes internacionales', cat.redes);
}
const P: Record<string, LngLat> = { León: LEON, Oviedo: [-5.8448, 43.3603], Madrid: MADRID, Barcelona: [2.1734, 41.3851], Valencia: [-0.3763, 39.4699], Sevilla: [-5.9845, 37.3891], Lisboa: [-9.1393, 38.7223], Oporto: [-8.611, 41.1496], París: [2.3522, 48.8566], Niza: [7.262, 43.7102], Milán: [9.19, 45.4642], Zúrich: [8.5417, 47.3769] };
const go = async (names: string[], mode = 'car', truck?: Truck) => {
  const t0 = performance.now(), j: any = await R.offlineRoute({ stops: names.map((x) => P[x]), mode, avoid: AV, ...(truck ? { truck, when: new Date('2026-12-28T10:00:00') } : {}) } as any), r = j?.routes?.[0];
  return r ? { km: r.distance / 1000, h: r.duration / 3600, legs: r.legs, ms: performance.now() - t0, gaps: r.gaps ?? [], raw: r } : null;
};
h('Rutas sin conexión con paradas en zonas y países distintos', ['Ruta', 'Etapas', 'Distancia', 'Tiempo al volante', 'Indicaciones', 'Cálculo', '']);
for (const l of [['León', 'Oviedo'], ['León', 'Madrid'], ['León', 'Barcelona', 'Valencia', 'Sevilla'], ['León', 'Oporto', 'Lisboa'], ['Lisboa', 'Madrid', 'París'], ['Barcelona', 'Niza', 'Milán', 'Zúrich']]) {
  try {
    const r = await go(l), line = l.slice(1).reduce((s, x, i) => s + dist(P[l[i]], P[x]), 0) / 1000;
    row(!!r && r.legs.length === l.length - 1 && r.km > line && r.km < line * 1.75, l.join(' – '), r?.legs.length ?? 0, r ? `${n(r.km)} km` : '—', r ? `${Math.floor(r.h)} h ${Math.round((r.h % 1) * 60)} min` : '—', r ? n(r.legs.reduce((s: number, x: any) => s + x.steps.length, 0)) : '—', r ? `${(r.ms / 1000).toFixed(1).replace('.', ',')} s` : '—');
  } catch (e) { row(false, l.join(' – '), '—', '—', (e as Error).message, '—', '—'); }
}

// --- Camiones ----------------------------------------------------------------------------------------------------------------
const T0: Truck = { id: 't', name: 'Articulado', kind: 'articulado', height: 4, width: 2.55, length: 16.5, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, adr: { on: false, code: '', water: false } as any, euro: 'euro6' as any, consumption: 31 };
h('Camiones: altura, peso, mercancías peligrosas y rutas imposibles', ['Vehículo', 'Ruta', 'Distancia y tiempo', 'Restricciones cruzadas', 'Comprobación aparte', 'Resultado', '']);
rows.splice(rows.length - 2, 0, 'La ruta la calcula el motor sin conexión con las restricciones del mapa descargado, por el mismo camino que la app. La «comprobación aparte» cruza después el recorrido con el fichero de restricciones del país, sin fiarse del motor.', '');
{
  const { truckRoutes, putTruck } = await import('../../web/src/state/truck.ts'), { checkRoute } = await import('../../web/src/truck/check.ts'), { setOfflineRouting } = await import('../../web/src/api/routing.ts');
  setOfflineRouting(R.offlineRoute as any);
  const when = new Date('2026-12-28T10:00:00'), go2 = async (stops: LngLat[], t: Truck) => { putTruck({ list: [t], active: t.id }); const l = await truckRoutes({ stops, avoid: AV, alternatives: false, when } as any); return { r: l[0], c: await checkRoute(l[0], t, when) }; };
  const time = (r: any) => `${n(r.distance / 1000)} km, ${Math.floor(r.duration / 3600)} h ${Math.round((r.duration % 3600) / 60)} min`;
  const run = async (t: string, truck: Truck, stops: string[], ok: (x: { r: any; c: any }) => string) => {
    try { const x = await go2(stops.map((k) => P[k]), truck), why = ok(x); row(!x.r.truck!.blocks.length && !x.c.blocks.length && !!why, t, stops.join(' – '), time(x.r), `${x.r.truck!.checked} en el motor`, `${x.c.checked}, ninguna impide el paso`.replace('ninguna impide', x.c.blocks.length ? `${x.c.blocks.length} impiden` : 'ninguna impide'), why); return x; }
    catch (e) { row(false, t, stops.join(' – '), 'sin ruta', '—', '—', (e as Error).message.slice(0, 140)); return null; }
  };
  const a = await run('Articulado de 4 m y 38 t', T0, ['León', 'Oviedo'], () => 'Pasa por donde cabe');
  // ¿Qué pasaría si el de 4,5 m usara la ruta del de 4 m?
  const alto = { ...T0, height: 4.5 }, sameWay = a ? (await checkRoute(a.r, alto, when)).blocks.length : 0;
  await run('Igual, de 4,5 m de alto', alto, ['León', 'Oviedo'], () => (sameWay ? `Evita ${sameWay === 1 ? 'el paso' : `los ${sameWay} pasos`} de la ruta anterior por ${sameWay === 1 ? 'el' : 'los'} que no cabe` : 'La ruta anterior también le valía'));
  const pesado = { ...T0, weight: 44, mma: 44 }, sameKg = a ? (await checkRoute(a.r, pesado, when)).blocks.length : 0;
  await run('Igual, de 44 t', pesado, ['León', 'Oviedo'], () => (sameKg ? `Evita ${sameKg} límites de masa de la ruta anterior` : 'La ruta anterior también le valía'));
  const adr = { ...T0, adr: { on: true, code: 'B', water: false } as any }, sameAdr = a ? (await checkRoute(a.r, adr, when)).blocks.length : 0;
  await run('Igual, con mercancías peligrosas (túneles B)', adr, ['León', 'Oviedo'], () => (sameAdr ? `Evita ${sameAdr} tramos prohibidos a su carga` : 'La ruta anterior también le valía'));
  await run('Articulado de 4 m y 38 t', T0, ['León', 'Madrid'], () => 'Entre dos zonas descargadas');
  await run('Articulado de 4 m y 38 t', T0, ['León', 'Barcelona', 'Valencia'], () => 'Con una parada en otra comunidad');
  // Destinos reales de León prohibidos a camiones o con un gálibo por el que no cabe: no se puede acabar dentro de ellos
  const lim = new AtlasFile({ read: async (off, len) => { const fd = fs.openSync(`${D}/${cat.paises.find((p: any) => p.cc === 'ES').camion.f}`, 'r'), b = Buffer.alloc(len), k = fs.readSync(fd, b, 0, len, off); fs.closeSync(fd); return new Uint8Array(b.buffer, b.byteOffset, k); } });
  const rules = ((await lim.dir()) as any).rules, cells = await lim.cellsIn('limites' as any, boxAround(LEON, 9000)), spots: { at: LngLat; what: string }[] = [];
  for (const c of await lim.raw('limites' as any, cells.map((x: any) => x.i))) (c.g as string[]).forEach((g, i) => { const l = decodePolyline(g, 5), q = rules[c.r[i]], m = l[l.length >> 1]; if (l.length > 1 && dist(m, LEON) < 9000 && (q.g === 'no' || (q.h && q.h < 3.8))) spots.push({ at: m, what: `${c.S[c.n[i]] || 'calle sin nombre'}, ${q.g === 'no' ? 'prohibida a camiones' : `${String(q.h).replace('.', ',')} m de altura`}` }); });
  let shown = 0, tried = 0, wrong = 0, none = 0, near = 0;
  for (const s of spots.filter((_, i) => i % Math.max(1, Math.floor(spots.length / 60)) === 0)) {
    tried++;
    try {
      const x = await go2([P.Oviedo, s.at], T0);
      if (x.c.blocks.length || x.r.truck!.blocks.length) { wrong++; if (wrong < 4) row(false, 'Articulado de 4 m y 38 t', `Oviedo – ${s.what} (León)`, time(x.r), `${x.r.truck!.checked}`, `${x.c.blocks.map((b: any) => b.issues[0].text).join('; ')}`, 'Pasa por donde no puede'); }
      else { near++; if (x.r.ends?.to && shown < 1) { shown++; row(true, 'Articulado de 4 m y 38 t', `Oviedo – ${s.what} (León)`, time(x.r), `${x.r.truck!.checked} en el motor`, 'ninguna impide el paso', `Acaba a ${km(x.r.ends.to.m)} y lo dice`); } }
    } catch (e) { none++; if (none === 1) row(true, 'Articulado de 4 m y 38 t', `Oviedo – ${s.what} (León)`, 'sin ruta', '—', '—', (e as Error).message.slice(0, 140)); }
  }
  row(wrong === 0, 'Articulado de 4 m y 38 t', `${tried} destinos de León con prohibición o gálibo bajo`, '—', '—', `${wrong} pasan por la restricción`, `${near} acaban en la calle permitida más cercana y ${none} se quedan sin ruta`);
}

// --- Itinerario ----------------------------------------------------------------------------------------------------------------
{
  const f = packs.get('ES')!, all: any[] = [];
  for (const c of await f.cellsIn('turismo', boxAround(LEON, 4000))) for (const p of await f.cells('turismo', [c.i])) { const s = sightOf(p, 'ES', 'v'); if (s && dist(s.at, LEON) < 4000) all.push(s); }
  const prefs = (o: Partial<TripPrefs>): TripPrefs => ({ start: LEON, startAt: new Date('2026-12-26T10:00:00').getTime(), days: 2, minutes: 480, mode: 'foot', pace: 'normal', maxKm: 4, meal: 15, parking: 0, night: 55, perKm: 0, lunch: true, dinner: true, people: 2, ...o });
  h('Itinerario en León: tiempos de calle y presupuesto que se acumula', ['Caso', 'Visitas', 'Andando', 'En línea recta sería', 'Entradas', 'Comidas', 'Noche', 'Total por persona', '']);
  for (const [t, o] of [['Dos días, sin tope', {}], ['Dos días con 90 € por persona', { budget: 90 }], ['Un día con 20 € por persona', { budget: 20, days: 1 }]] as [string, Partial<TripPrefs>][]) {
    const p = prefs(o), c = candidates(dedupe(all), p, 15), pts = [LEON, ...c.map((s) => s.at)], mx = await R.offlineMatrix(pts as any, 'foot'), trip = planTrip(c, mx ?? straight(pts, 'foot'), p);
    const visits = trip.days.flatMap((d) => d.events.filter((e) => e.kind === 'visita')), sum = trip.cost.entradas + trip.cost.comidas + trip.cost.transporte + trip.cost.aparcamiento + trip.cost.alojamiento;
    const walk = trip.days.reduce((s, d) => s + d.travel, 0), st = trip.days.reduce((s, d) => { let a = LEON, m = 0; for (const e of d.events) if (e.sight) { m += dist(a, e.sight.at); a = e.sight.at; } return s + m + dist(a, LEON); }, 0) / 1000 / 4.8 * 60;
    row(!!mx?.real && visits.length > 1 && Math.abs(sum - trip.total) < 0.01 && (!p.budget || trip.total <= p.budget + 0.01) && walk >= st * 0.98, t, visits.length, `${Math.round(walk)} min`, `${Math.round(st)} min`, `${trip.cost.entradas.toFixed(2).replace('.', ',')} €${trip.unpriced ? ` (${trip.unpriced} sin precio conocido)` : ''}`, `${trip.cost.comidas.toFixed(0)} €`, `${trip.cost.alojamiento.toFixed(2).replace('.', ',')} €`, `${trip.total.toFixed(2).replace('.', ',')} €`);
  }
}

// --- De una orilla a otra --------------------------------------------------------------------------------------------------------
// Al final y de una en una: cada caso carga solo las zonas que tendría descargadas quien hace ese viaje
{
  type S = [string, string, number, number];
  const l: [S[], S[], boolean][] = [
    [[['León', 'ES', -5.5671, 42.5987], ['Palma', 'ES', 2.6502, 39.5696]], [['Barcelona', 'ES', 2.1734, 41.3851]], true], [[['Barcelona', 'ES', 2.1734, 41.3851], ['Palma', 'ES', 2.6502, 39.5696]], [], true],
    [[['Algeciras', 'ES', -5.4526, 36.1312], ['Ceuta', 'ES', -5.3162, 35.8894]], [], true], [[['Málaga', 'ES', -4.4214, 36.7213], ['Melilla', 'ES', -2.9381, 35.2923]], [['Almería', 'ES', -2.4637, 36.834]], true],
    [[['Málaga', 'ES', -4.4214, 36.7213], ['Melilla', 'ES', -2.9381, 35.2923]], [], false], [[['Algeciras', 'ES', -5.4526, 36.1312], ['Tánger', 'MA', -5.8126, 35.7673]], [], true],
    [[['Nápoles', 'IT', 14.2681, 40.8518], ['Palermo', 'IT', 13.3615, 38.1157]], [], true], [[['Calais', 'FR', 1.8587, 50.9513], ['Dover', 'GB', 1.3089, 51.1279]], [], true], [[['Dublín', 'IE', -6.2603, 53.3498], ['Holyhead', 'GB', -4.633, 53.3094]], [], true],
    [[['Helsinki', 'FI', 24.9384, 60.1699], ['Tallin', 'EE', 24.7536, 59.437]], [], true], [[['Atenas', 'GR', 23.7275, 37.9838], ['Heraclión', 'GR', 25.1442, 35.3387]], [], true],
  ];
  const zone = (cc: string, at: LngLat) => { const z = detail(cc)?.zonas ?? []; return z.find((q: any) => zoneHas(q, at)) ?? z.map((q: any) => ({ q, g: zoneGap(q, at) })).filter((x: any) => x.g < 60000).sort((a: any, b: any) => a.g - b.g)[0]?.q; };
  h('De una orilla a otra, en transbordador y sin conexión', ['Ruta', 'Zonas descargadas', 'Distancia', 'Tiempo', 'En barco', '']);
  rows.splice(rows.length - 2, 0, 'El tiempo es el de la travesía según OpenStreetMap: no cuenta horarios, embarque ni esperas, y la app lo avisa.', '');
  for (const [stops, more, ok] of l) {
    bufs.clear(); man.length = 0; R.unload(); const t = stops.map((x) => x[0]).join(' – '), have: string[] = [];
    let all = true; for (const [name, cc, x, y] of [...stops, ...more]) { const z = zone(cc, [x, y]); if (!z || !add(z, 'zona', cc)) all = false; else have.push(name); }
    if (!all) { rows.push(`| ${t} | falta algún fichero en este ordenador | — | — | — | — |`); continue; }
    const ccs = [...new Set(stops.map((x) => x[1]))], net = ccs.length === 1 ? detail(ccs[0])?.red : cat.redes.filter((q: any) => ccs.every((c) => q.ccs?.includes(c))).sort((a: any, b: any) => a.files['routing.bin.gz'][1] - b.files['routing.bin.gz'][1])[0];
    if (net) add(net, 'red', ccs.length === 1 ? ccs[0] : ''); R.setWebRegions(man); await new Promise((r) => setTimeout(r, 30));
    try {
      const r = (await R.offlineRoute({ stops: stops.map((x): LngLat => [x[2], x[3]]), mode: 'car', avoid: AV } as any) as any).routes[0], sea = r.legs.flatMap((x: any) => x.steps).filter((s: any) => s.mode === 'ferry');
      row(ok && sea.length > 0, t, have.join(', '), `${n(r.distance / 1000)} km`, `${Math.floor(r.duration / 3600)} h ${Math.round((r.duration % 3600) / 60)} min`, sea.map((s: any) => `${s.name || 'sin nombre'}, ${n(s.distance / 1000)} km`).join('; '));
    } catch (e) { row(!ok && e instanceof Error && /falta descargar/.test(e.message), t, have.join(', '), 'sin ruta', '—', (e as Error).message.slice(0, 170)); }
  }
}

console.log(`# Casos obligatorios comprobados con datos publicados

Los hace \`tools/informes/casos.ts\` con **los ficheros publicados y el código de la app**, en un ordenador: no es una prueba en un
teléfono ni en carretera. ${bad ? `**${bad} ${bad === 1 ? 'caso falla' : 'casos fallan'}** y se dice cuáles.` : 'Todos los casos de abajo salen bien.'} Los que necesitan un aparato (túneles,
pantalla apagada, tablets) están en [\`pruebas.md\`](pruebas.md) con su prueba automática y en el
[protocolo físico](protocolo-dispositivos.md). Generado el ${new Date().toLocaleDateString('es-ES')}.
${rows.join('\n')}`);
process.exit(0);
