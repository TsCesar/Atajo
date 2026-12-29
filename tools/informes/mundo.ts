/**
 * Repaso de todos los países publicados con el mismo código que usa la app: en sus ciudades más conocidas y en una muestra de islas,
 * si se sabe en qué país se está, qué municipio es, qué enseña la guía, si hay farmacias, gasolineras, restaurantes… y si el
 * primer sitio de la guía se encuentra escribiendo su nombre. Las ciudades salen del nomenclátor de la app, no se eligen a mano.
 *
 *   node --experimental-strip-types tools/informes/mundo.ts <salida.json> [ciudades por país=2] [CC,CC…]
 */
import fs from 'node:fs';
import { fileOf, keyOf } from '../../web/src/atlas/layered.ts';
import type { AtlasFile, ByteSource } from '../../web/src/atlas/reader.ts';
import { AtlasSet } from '../../web/src/atlas/set.ts';
import { CATEGORIES } from '../../web/src/api/overpass.ts';
import { countriesAround, countryName } from '../../web/src/api/world.ts';
import { ISLES } from '../../web/src/api/islands.gen.ts';
import { dedupe, sightOf } from '../../web/src/explore/sights.ts';
import { runSearch, type Env } from '../../web/src/search/engine.ts';
import { Gazetteer } from '../../web/src/search/gazetteer.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import type { Sight } from '../../web/src/api/explore.ts';

const [out, per = '2', only] = process.argv.slice(2), BASE = 'https://github.com/TsCesar/Atajo/releases/download/lugares/';
const pointer = (await (await fetch(`${BASE}lugares.json?x=${Date.now()}`)).json()).paises as Record<string, { f: string; v: string; mas?: { f: string } }>;
const raw = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')), towns = new Gazetteer(raw), CC = String(raw.c).split(' ');
let reads = 0, bytes = 0;
/** La dirección firmada a la que lleva GitHub vale unos minutos: se guarda para no pedirla en cada trozo. */
const signed = new Map<string, { url: string; t: number }>();
const source = (f: string): ByteSource => ({
  read: async (off, len) => {
    for (let k = 0; ; k++) {
      let s = signed.get(f);
      if (!s || Date.now() - s.t > 240000) { const r = await fetch(BASE + f, { headers: { Range: 'bytes=0-0' } }).catch(() => null); if (r?.ok) { await r.arrayBuffer(); signed.set(f, (s = { url: r.url, t: Date.now() })); } }
      const r = s && (await fetch(s.url, { headers: { Range: `bytes=${off}-${off + len - 1}` }, signal: AbortSignal.timeout(30000) }).catch(() => null));
      if (r?.status === 206) { const b = new Uint8Array(await r.arrayBuffer()); reads++; bytes += b.length; return b; }
      signed.delete(f);
      if (k > 4) throw new Error(`No se puede leer ${f}`);
      await new Promise((ok) => setTimeout(ok, 800 * (k + 1)));
    }
  },
});
const files = new Map<string, AtlasFile>(), set = new AtlasSet(async (cc) => (pointer[cc] ? { cc, ver: pointer[cc].v, file: files.get(cc) ?? files.set(cc, fileOf(keyOf(pointer[cc].f, pointer[cc].mas?.f), source)).get(cc)! } : null));
const env: Env = { get: async () => { throw new Error('sin red'); }, online: () => false, atlas: set, towns: async () => towns, nominatimTurn: async () => {} };
const KINDS = ['pharmacy', 'fuel', 'food', 'hotel', 'market', 'atm', 'hospital'];

interface Row { cc: string; ciudad: string; at: LngLat; isla?: boolean; paises: string[]; municipio: string; sitios: number; fotos: number; primeros: string[]; faltan: string[]; busca: string; ms: number }
async function check(cc: string, ciudad: string, at: LngLat, isla = false): Promise<Row> {
  const t = Date.now(), paises = countriesAround(at, 3000), max = isla ? 6000 : 8000, found: Sight[] = [];
  const { finder } = await set.scan(['turismo'], (p) => { const s = sightOf(p, cc, ''); if (s && dist(at, p.at) < max) found.push(s); return false; }, { kind: 'near', at, max });
  while (!finder.done && finder.complete < max) await finder.next(Infinity, { budget: 12 });
  const l = dedupe(found).sort((a, b) => b.importance - a.importance), faltan: string[] = [];
  for (const id of KINDS) { const { finder: f } = await set.find(CATEGORIES.find((c) => c.id === id)!, { kind: 'near', at, max: 15000 }); await f.next(1, { budget: 12 }); if (!f.all.some((p) => dist(at, p.at) < 15000)) faltan.push(id); }
  let busca = '—';
  if (l[0]) { const r = await runSearch(env, l[0].name, { near: at, deep: true }), i = r.hits.findIndex((h) => dist(h.at, l[0].at) < 400); busca = i === 0 ? 'primero' : i > 0 ? `puesto ${i + 1}: ${r.hits[0].name}` : `no sale: ${r.hits[0]?.name ?? 'nada'}`; }
  return { cc, ciudad, at, ...(isla ? { isla } : {}), paises, municipio: (await set.muniAt(at))?.name ?? '', sitios: l.length, fotos: l.filter((s) => s.image).length, primeros: l.slice(0, 5).map((s) => s.name), faltan, busca, ms: Date.now() - t };
}
const jobs: [string, string, LngLat, boolean][] = [];
for (const cc of Object.keys(pointer).filter((c) => c !== 'ZZ' && (!only || only.split(',').includes(c))).sort()) {
  let n = 0;
  for (let i = 0; i < CC.length && n < +per; i++) if (CC[i] === cc) { jobs.push([cc, raw.n[i].split('|')[0], [raw.x[i] / 1000, raw.y[i] / 1000], false]); n++; }
  // La isla con municipio más extensa que no está en los contornos
  const l = (ISLES.find((x) => x[0] === cc)?.[1] ?? '').split(',').filter(Boolean).map((b) => b.split(' ').map((v) => parseInt(v, 36))).sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];
  if (l && !only) jobs.push([cc, 'isla', [(l[0] + l[2] / 2) / 100, (l[1] + l[3] / 2) / 100], true]);
}
const rows: Row[] = [];
await Promise.all([0, 1, 2, 3].map(async () => { for (let j = jobs.shift(); j; j = jobs.shift()) { try { rows.push(await check(...j)); } catch (e) { rows.push({ cc: j[0], ciudad: j[1], at: j[2], paises: [], municipio: '', sitios: 0, fotos: 0, primeros: [], faltan: ['ERROR ' + (e as Error).message], busca: '', ms: 0 }); } } }));
rows.sort((a, b) => a.cc.localeCompare(b.cc) || Number(!!a.isla) - Number(!!b.isla));
fs.writeFileSync(out, JSON.stringify({ fecha: new Date().toISOString().slice(0, 16), lecturas: reads, bytes, filas: rows }, null, 1));
for (const r of rows) console.log(`${r.cc} ${r.ciudad} (${r.municipio || 'sin municipio'})${r.paises[0] === r.cc ? '' : ` PAÍS ${r.paises}`} · ${r.sitios} sitios, ${r.fotos} con foto · ${r.primeros.join(' | ')}${r.faltan.length ? ` · FALTA ${r.faltan}` : ''} · busca: ${r.busca}`);
console.log(`${rows.length} sitios de ${new Set(rows.map((r) => r.cc)).size} países; ${reads} lecturas, ${(bytes / 1e6).toFixed(0)} MB; ${countryName('ES')}`);
