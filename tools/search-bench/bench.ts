/**
 * Banco de pruebas del buscador con servicios reales (Photon, Nominatim, CartoCiudad, Overpass, índice
 * abierto y Ministerio). Compara la búsqueda de la RC1 con Universal Search (RC2) en las mismas
 * consultas y en el mismo momento, y mide aciertos, tiempos, duplicados, errores y peticiones.
 *
 *   node --experimental-strip-types tools/search-bench/bench.ts [salida.json]
 *
 * Respeta las normas de uso: Nominatim, 1 petición/s con identificación; Overpass y Photon, de una en una.
 * Todas las fuentes son gratuitas: el coste por consulta es 0 € (se cuenta cuántas peticiones hace cada una).
 */
import fs from 'node:fs';
import { runSearch, type Env } from '../../web/src/search/engine.ts';
import { OpenIndex } from '../../web/src/search/openindex.ts';
import { fold } from '../../web/src/search/text.ts';
import { provinceAt } from '../../web/src/api/spain.ts';
import { parseStations } from './stations.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import type { Place } from '../../web/src/types.ts';
import { searchRc1 } from './rc1.ts';

const UA = 'Atajo-banco-busqueda/2.0 (+https://github.com/TsCesar/Atajo)';
const cfg = JSON.parse(fs.readFileSync(new URL('./casos.json', import.meta.url), 'utf8'));
const out = process.argv[2] ?? 'banco-busqueda.json';

const counts: Record<string, number> = {};
const host = (u: string) => new URL(u).hostname;
async function get(url: string, o: { signal?: AbortSignal; timeout?: number; headers?: Record<string, string>; method?: string; body?: string } = {}): Promise<any> {
  counts[host(url)] = (counts[host(url)] ?? 0) + 1;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), o.timeout ?? 15000);
  o.signal?.addEventListener('abort', () => ctl.abort());
  try {
    const r = await fetch(url, { method: o.method, body: o.body, headers: { 'User-Agent': UA, 'Accept-Language': 'es', ...(o.headers ?? {}) }, signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error(`http ${r.status}`), { kind: 'http', status: r.status });
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
let lastNom = 0;
async function nominatimTurn() {
  const wait = lastNom + 1100 - Date.now();
  lastNom = Math.max(Date.now(), lastNom + 1100);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}
const OVERPASS = ['https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass-api.de/api/interpreter'];
async function overpassRaw(q: string, signal?: AbortSignal): Promise<any[]> {
  let last: unknown;
  for (const u of OVERPASS) {
    try {
      const j = await get(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 20000, signal });
      return j.elements ?? [];
    } catch (e) {
      last = e;
    }
  }
  throw last;
}
const overpass = async (q: string, signal?: AbortSignal) =>
  (await overpassRaw(q, signal)).flatMap((e: any) => {
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    return lat === undefined ? [] : [{ id: e.id, type: e.type, at: [lon, lat] as LngLat, tags: e.tags ?? {} }];
  });

const logs: { provider: string; ms: number; n: number; error?: string }[] = [];
const env: Env = {
  get: (u, o) => get(u, o),
  online: () => true,
  index: new OpenIndex((u, o) => get(u, o)),
  provinceAt,
  nominatimTurn,
  overpass,
  log: (provider, ms, n, error) => logs.push({ provider, ms, n, error }),
};

interface Case { id: string; tipo: string; q: string; desde: string; nombre: string; en: LngLat; km: number; obligatorio?: boolean }
// Sin tildes ni eñes para comparar con el criterio («Ordoño», «Riaño», «Peñalba»)
const bare = (s: string) => fold(s).replace(/ñ/g, 'n');
const ok = (c: Case, p: Place) => new RegExp(c.nombre).test(bare(p.name)) && dist(c.en, p.at) <= c.km * 1000;
const dups = (l: Place[]) => l.filter((p, i) => l.some((o, j) => j < i && fold(o.name) === fold(p.name) && dist(o.at, p.at) < 150)).length;

const rows: any[] = [];
for (const c of (cfg.casos as Case[]).slice(0, Number(process.env.BANCO_MAX ?? 1e9))) {
  const near: LngLat = cfg.desde[c.desde];
  // RC2: Universal Search a fondo (lo que pasa al pulsar Buscar o tras una pausa)
  logs.length = 0;
  let first = 0;
  const t0 = Date.now();
  let rc2: Place[] = [], err2 = '';
  // Tope por búsqueda, como en el teléfono: lo que no llega en 25 s no cuenta
  const cap = new AbortController(), timer = setTimeout(() => cap.abort(), 25000);
  let last: Place[] = [];
  try {
    const r = await runSearch(env, c.q, { near, deep: true, signal: cap.signal }, (p) => {
      last = p.hits;
      if (!first && p.hits.length) first = Date.now() - t0;
    });
    rc2 = r.hits;
  } catch (e: any) {
    rc2 = last;
    err2 = cap.signal.aborted ? 'tope de 25 s' : String(e?.message ?? e);
  } finally {
    clearTimeout(timer);
  }
  const t2 = Date.now() - t0;
  const providers = [...logs];
  // RC1, igual que estaba
  const t1s = Date.now();
  let rc1: Place[] = [], err1 = '';
  try {
    rc1 = await searchRc1((u) => get(u, { timeout: 10000 }), nominatimTurn, c.q, near);
  } catch (e: any) {
    err1 = String(e?.message ?? e);
  }
  const t1 = Date.now() - t1s;
  const good2 = rc2.filter((p) => p.quality !== 'partial');
  const row = {
    id: c.id, tipo: c.tipo, q: c.q, obligatorio: !!c.obligatorio,
    rc1: { top1: !!rc1[0] && ok(c, rc1[0]), top5: rc1.slice(0, 5).some((p) => ok(c, p)), n: rc1.length, ms: t1, dup: dups(rc1), error: err1 || undefined, primero: rc1[0] ? `${rc1[0].name} (${rc1[0].address ?? ''})` : null },
    rc2: {
      top1: !!rc2[0] && ok(c, rc2[0]), top5: rc2.slice(0, 5).some((p) => ok(c, p)), n: rc2.length, completos: good2.length, ms: t2, ms_primero: first || null, dup: dups(rc2), error: err2 || undefined,
      // ¿Se ha dado por bueno algo que no lo es? (primer resultado marcado como exacto o completo y fuera del criterio)
      falso: !!good2[0] && !ok(c, good2[0]) && !good2.some((p) => ok(c, p)),
      primero: rc2[0] ? `${rc2[0].name} (${rc2[0].address ?? ''}) [${rc2[0].quality}; ${rc2[0].src?.join('+')}${rc2[0].conf !== undefined ? `; conf ${rc2[0].conf}` : ''}]` : null,
      // Los cinco primeros, para poder diagnosticar sin repetir la búsqueda
      cinco: rc2.slice(0, 5).map((p) => `${p.name} | ${p.kind ?? ''} | ${p.at.map((v) => v.toFixed(4)).join(',')} | ${p.quality} | ${p.src?.join('+')}${p.imp ? ` | imp ${p.imp.toFixed(2)}` : ''}${p.conf !== undefined ? ` | conf ${p.conf}` : ''}`),
      fuentes: providers,
    },
  };
  rows.push(row);
  fs.writeFileSync(out, JSON.stringify({ parcial: true, casos: rows }, null, 1));
  console.log(`${c.id.padEnd(24)} RC1 ${row.rc1.top1 ? 'top1' : row.rc1.top5 ? 'top5' : ' -- '} ${String(t1).padStart(5)} ms | RC2 ${row.rc2.top1 ? 'top1' : row.rc2.top5 ? 'top5' : ' -- '} ${String(t2).padStart(5)} ms (primero ${first || '-'} ms) | ${row.rc2.primero ?? '(nada)'}`);
}

// Búsqueda por categoría: RC1 (radio corto y tope) frente a todo el municipio (RC2)
const CATS: Record<string, { filter: string[]; near: number }> = {
  pharmacy: { filter: ['[amenity=pharmacy]'], near: 1500 },
  fuel: { filter: ['[amenity=fuel]'], near: 4000 },
  food: { filter: ['[amenity~"^(restaurant|fast_food)$"][name]'], near: 900 },
};
const cats: any[] = [];
for (const k of cfg.categorias) {
  const c = CATS[k.categoria], at: LngLat = k.municipio_en;
  const row: any = { id: k.id, categoria: k.categoria };
  try {
    const around = (r: number, max: string) => overpass(`[out:json][timeout:25];(${c.filter.map((f) => `nwr(around:${r},${at[1]},${at[0]})${f};`).join('')});out center tags${max};`);
    let l = await around(c.near, ' 80');
    if (l.length < 4) l = await around(c.near * 5, ' 80');
    row.rc1_osm = l.length;
    const a = (await overpassRaw(`[out:json][timeout:15];is_in(${at[1]},${at[0]})->.a;area.a[boundary=administrative][admin_level=8];out tags 1;`)).find((e: any) => e.type === 'area');
    row.municipio = a?.tags?.name;
    if (a) row.rc2_osm_municipio = (await overpass(`[out:json][timeout:40];area(id:${a.id})->.m;(${c.filter.map((f) => `nwr(area.m)${f};`).join('')});out center tags;`)).length;
  } catch (e: any) {
    row.error_osm = String(e?.message ?? e);
  }
  if (k.categoria === 'fuel') {
    try {
      const prov = provinceAt(at)!;
      const all = parseStations(await get(`https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/FiltroProvincia/${prov.id}`, { timeout: 30000 }));
      const near = all.map((s) => ({ s, d: dist(at, s.at) })).sort((x, y) => x.d - y.d);
      row.rc1_ministerio = near.filter((x, i) => i < 8 || x.d < 6000).slice(0, 60).length;
      row.rc2_ministerio_municipio = all.filter((s) => fold(s.town) === fold(row.municipio ?? 'León')).length;
    } catch (e: any) {
      row.error_ministerio = String(e?.message ?? e);
    }
  }
  cats.push(row);
  console.log('categoría', JSON.stringify(row));
}

const by = (f: (r: any) => boolean) => rows.filter(f).length;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const med = (l: number[]) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)] : null);
const p90 = (l: number[]) => (l.length ? [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.9)] : null);
const tipos = [...new Set(rows.map((r) => r.tipo))];
const summary = {
  fecha: new Date().toISOString(), casos: rows.length,
  rc1: { top1: pct(by((r) => r.rc1.top1), rows.length), top5: pct(by((r) => r.rc1.top5), rows.length), ms_mediana: med(rows.map((r) => r.rc1.ms)), ms_p90: p90(rows.map((r) => r.rc1.ms)), duplicados: rows.reduce((a, r) => a + r.rc1.dup, 0), errores: by((r) => !!r.rc1.error) },
  rc2: { top1: pct(by((r) => r.rc2.top1), rows.length), top5: pct(by((r) => r.rc2.top5), rows.length), ms_mediana: med(rows.map((r) => r.rc2.ms)), ms_p90: p90(rows.map((r) => r.rc2.ms)), ms_primero_mediana: med(rows.map((r) => r.rc2.ms_primero).filter(Boolean)), duplicados: rows.reduce((a, r) => a + r.rc2.dup, 0), errores: by((r) => !!r.rc2.error), falsos_completos: by((r) => r.rc2.falso) },
  por_tipo: Object.fromEntries(tipos.map((t) => { const l = rows.filter((r) => r.tipo === t); return [t, { casos: l.length, rc1_top1: pct(l.filter((r) => r.rc1.top1).length, l.length), rc2_top1: pct(l.filter((r) => r.rc2.top1).length, l.length), rc1_top5: pct(l.filter((r) => r.rc1.top5).length, l.length), rc2_top5: pct(l.filter((r) => r.rc2.top5).length, l.length) }]; })),
  fuentes_rc2: Object.entries(rows.flatMap((r) => r.rc2.fuentes).reduce((a: any, x: any) => { const k = x.provider; a[k] ??= { consultas: 0, con_resultados: 0, errores: 0, ms: [] }; a[k].consultas++; if (x.n) a[k].con_resultados++; if (x.error) a[k].errores++; a[k].ms.push(x.ms); return a; }, {})).map(([k, v]: any) => ({ fuente: k, consultas: v.consultas, con_resultados: v.con_resultados, errores: v.errores, ms_mediana: med(v.ms) })),
  peticiones_por_servidor: counts,
  coste_euros: 0,
  obligatorio_karting: rows.find((r) => r.id === 'karting-gp')?.rc2,
};
fs.writeFileSync(out, JSON.stringify({ resumen: summary, categorias: cats, casos: rows }, null, 1));
console.log(JSON.stringify(summary, null, 1));
