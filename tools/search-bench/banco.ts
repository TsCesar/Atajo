/**
 * Banco del buscador con servicios reales: la misma consulta, en el mismo momento, con el algoritmo de la RC2 y con el
 * de la RC3. Los casos salen de registros oficiales que Atajo no usa para construir sus datos (generar.py) y están
 * partidos en desarrollo y validación: los de validación no se miran para ajustar nada.
 *
 *   node --experimental-strip-types tools/search-bench/banco.ts <salida.json> [carpeta de la RC2] [desde] [hasta]
 *
 * Qué se mide de cada versión: primero correcto (top 1), entre los cinco primeros (top 5), falsos exactos (el primero se
 * presenta como coincidencia buena y no lo es), ubicaciones incorrectas (el nombre encaja pero está lejos de lo que se
 * pide), tiempo hasta el primer resultado útil y total, peticiones por servicio y fallos de cada uno.
 * Una misma dirección se pide una sola vez: la segunda versión recibe la misma respuesta con la misma demora.
 */
import fs from 'node:fs';
import { runSearch, type Env } from '../../web/src/search/engine.ts';
import { Health } from '../../web/src/api/health.ts';
import { AtlasSet } from '../../web/src/atlas/set.ts';
import { AtlasFile, type ByteSource } from '../../web/src/atlas/reader.ts';
import { Gazetteer } from '../../web/src/search/gazetteer.ts';
import { provinceAt } from '../../web/src/api/spain.ts';
import { fold, match, tokens } from '../../web/src/search/text.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import type { Place } from '../../web/src/types.ts';

interface Case { id: string; conjunto: 'desarrollo' | 'validacion'; tipo: string; variante?: string; pais: string; q: string; desde: LngLat; nombre?: string; nombres?: string[]; en: LngLat; km: number; fuente: string }
const [out, rc2dir, from = '0', to = '1e9'] = process.argv.slice(2), UA = 'Atajo-banco-busqueda/3.0 (+https://github.com/TsCesar/Atajo)';
const cases = (JSON.parse(fs.readFileSync(new URL('./casos-500.json', import.meta.url), 'utf8')).casos as Case[]).slice(+from, +to).filter((c) => !process.env.CONJUNTO || c.conjunto === process.env.CONJUNTO);
const BASE = 'https://github.com/TsCesar/Atajo/releases/download/lugares/';

// --- red, con repetición para la segunda versión --------------------------------------------------------------------
interface Hit { ms: number; body?: string; bytes?: Uint8Array; status: number }
let memo = new Map<string, Promise<Hit>>(), counts: Record<string, [number, number]> = {};
const wait = (ms: number, s?: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); no(new Error('abort')); }); });
let lastNom = 0;
async function fetchOnce(url: string, o: any): Promise<Hit> {
  const key = `${url}|${o.body ?? ''}|${o.headers?.Range ?? ''}`, old = memo.get(key);
  if (old) { const h = await old; await wait(h.ms, o.signal); return h; }
  const p = (async (): Promise<Hit> => {
    // Nominatim: como mucho una petición por segundo en todo el banco
    if (/nominatim/.test(url)) { const w = lastNom + 1100 - Date.now(); lastNom = Math.max(Date.now(), lastNom + 1100); if (w > 0) await wait(w); }
    const t = Date.now(), c = new AbortController(), timer = setTimeout(() => c.abort(), o.timeout ?? 15000);
    try { const r = await fetch(url, { method: o.method, body: o.body, headers: { 'User-Agent': UA, 'Accept-Language': 'es', ...o.headers }, signal: c.signal }), b = new Uint8Array(await r.arrayBuffer()); return { ms: Date.now() - t, bytes: b, status: r.status }; }
    catch { return { ms: Date.now() - t, status: 0 }; } finally { clearTimeout(timer); }
  })();
  memo.set(key, p);
  return p;
}
/** Como en la app: el servidor que falla tres veces seguidas descansa un minuto (solo lo tiene en cuenta la RC3) */
const health = new Health();
async function get(url: string, o: any = {}): Promise<any> {
  const h = new URL(url).hostname, n = (counts[h] ??= [0, 0]);
  n[0]++;
  const r = await fetchOnce(url, o);
  health.record(h, r.status > 0, r.ms, Date.now(), r.status > 0 && r.status < 500 && r.status !== 429);
  if (o.signal?.aborted) throw new Error('abort');
  if (r.status < 200 || r.status > 299) { n[1]++; throw Object.assign(new Error(`http ${r.status}`), { kind: 'http', status: r.status }); }
  return JSON.parse(new TextDecoder().decode(r.bytes!));
}
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const overpass = async (q: string, signal?: AbortSignal) => {
  let last: unknown;
  for (const u of OVERPASS) try { return ((await get(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 20000, signal })).elements ?? []).flatMap((e: any) => { const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; return lat === undefined ? [] : [{ id: e.id, type: e.type, at: [lon, lat] as LngLat, tags: e.tags ?? {} }]; }); } catch (e) { last = e; }
  throw last;
};

// --- paquetes de lugares, por trozos y sin caché entre casos (como un teléfono recién abierto) -------------------------
// PUNTERO=fichero: otro puntero que el publicado (pruebas locales)
const pointer = (process.env.PUNTERO ? JSON.parse(fs.readFileSync(process.env.PUNTERO, 'utf8')) : JSON.parse(new TextDecoder().decode((await fetchOnce(BASE + 'lugares.json', {})).bytes!))).paises as Record<string, { f: string; v: string }>;
const finals = new Map<string, string>();
const source = (f: string): ByteSource => ({
  read: async (off, len, signal) => {
    const n = (counts['paquetes de lugares'] ??= [0, 0]);
    n[0]++;
    let u = finals.get(f);
    if (!u) { const r = await fetch(BASE + f, { method: 'HEAD', redirect: 'follow' }); u = r.url; finals.set(f, u); }
    const r = await fetchOnce(u, { headers: { Range: `bytes=${off}-${off + len - 1}` }, signal, timeout: 20000 });
    if (r.status !== 206 && r.status !== 200) { n[1]++; finals.delete(f); throw new Error(`http ${r.status}`); }
    return r.bytes!;
  },
});
const newAtlas = () => new AtlasSet(async (cc) => (pointer[cc] ? { cc, file: new AtlasFile(source(pointer[cc].f)), ver: pointer[cc].v } : null));
const towns = new Gazetteer(JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')));

const logs: { v: string; provider: string; ms: number; n: number; error?: string }[] = [];
const envBase = (v: string) => ({ get, online: () => true, provinceAt, nominatimTurn: async () => {}, overpass, log: (provider: string, ms: number, n: number, error?: string) => void logs.push({ v, provider, ms, n, error }) });
const old = rc2dir ? { run: (await import(`${rc2dir}/web/src/search/engine.ts`)).runSearch as typeof runSearch, Index: (await import(`${rc2dir}/web/src/search/openindex.ts`)).OpenIndex } : null;

// --- aciertos --------------------------------------------------------------------------------------------------------
const sin = (s: string) => fold(s).replace(/ñ/g, 'n');
/** ¿Es lo que se buscaba? Por distancia y por nombre (cualquiera de los que da el registro). Una dirección, por distancia. */
function good(c: Case, p: Place): boolean {
  if (dist(c.en, p.at) > c.km * 1000) return false;
  if (c.nombre) return new RegExp(c.nombre).test(sin(p.name));
  if (!c.nombres?.length) return true;
  const names = [p.name, ...String((p as any).alt ?? '').split('|')].filter(Boolean);
  return c.nombres.some((n) => names.some((x) => match(tokens(n), x, '').score >= 0.6 || match(tokens(x), n, '').score >= 0.75));
}
const textual = (c: Case, p: Place) => (c.nombre ? new RegExp(c.nombre).test(sin(p.name)) : !!c.nombres?.some((n) => match(tokens(n), p.name, '').score >= 0.75));

async function measure(c: Case, v: 'rc2' | 'rc3') {
  const t0 = Date.now(), ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
  counts = {}; logs.length = 0;
  let first = 0, useful = 0, hits: Place[] = [], error = '';
  const part = (p: { hits: Place[] }) => { hits = p.hits; const t = Date.now() - t0; if (!first && hits.length) first = t; if (!useful && hits.slice(0, 5).some((x) => good(c, x))) useful = t; };
  const env = { ...envBase(v), ...(v === 'rc3' ? { atlas: newAtlas(), towns: async () => towns, resting: (h: string) => health.resting(h) } : { index: new old!.Index(get) }) } as unknown as Env;
  try { hits = (await (v === 'rc3' ? runSearch : old!.run)(env, c.q, { near: c.desde, deep: true, signal: ctl.signal }, part as never)).hits; }
  catch (e: any) { error = ctl.signal.aborted ? 'tope de 25 s' : String(e?.message ?? e).slice(0, 120); }
  clearTimeout(timer);
  const ms = Date.now() - t0, a = hits[0], sure = !!a && a.quality !== 'partial' && !(a as any).away, i = hits.findIndex((p) => good(c, p));
  return {
    top1: i === 0, top5: i >= 0 && i < 5, puesto: i + 1, n: hits.length, ms, ms_primero: first || null, ms_util: useful || (i >= 0 && i < 5 ? ms : null), error: error || undefined,
    // El primero se presenta como bueno y no lo es
    falso: sure && i !== 0,
    // Mismo nombre en otro sitio, presentado sin decir que está lejos
    lejos: sure && i !== 0 && !!a && textual(c, a) && dist(a.at, c.en) > Math.max(c.km * 1000, 3000),
    primero: a ? `${a.name} | ${a.kind ?? ''} | ${a.address ?? ''} | ${a.at.map((x) => x.toFixed(4)).join(',')} | ${a.quality}${(a as any).away ? ' lejos' : ''} | ${a.src?.join('+') ?? ''}` : null,
    peticiones: Object.fromEntries(Object.entries(counts).map(([h, [k, f]]) => [h, f ? [k, f] : k])),
    fuentes: logs.filter((l) => l.v === v).map((l) => `${l.provider} ${l.ms} ms ${l.error ? 'FALLO ' + l.error.slice(0, 40) : l.n}`),
  };
}
const rows: any[] = [];
for (const [i, c] of cases.entries()) {
  memo = new Map();
  // Se alterna quién va primero: la segunda encuentra las respuestas ya pedidas, con su misma demora
  const r: any = { id: c.id, conjunto: c.conjunto, tipo: c.tipo, pais: c.pais, variante: c.variante, q: c.q, fuente: c.fuente };
  for (const v of (old ? (i % 2 ? ['rc3', 'rc2'] : ['rc2', 'rc3']) : ['rc3']) as ('rc2' | 'rc3')[]) r[v] = await measure(c, v);
  rows.push(r);
  fs.writeFileSync(out, JSON.stringify({ generado: new Date().toISOString(), paquetes: Object.fromEntries(Object.entries(pointer).map(([k, p]) => [k, p.v])), casos: rows }, null, 1));
  const s = (x: any) => (x ? `${x.top1 ? 'top1' : x.top5 ? 'top5' : ' -- '}${x.falso ? ' FALSO' : ''} ${x.ms}ms` : '');
  console.log(`${String(i + +from).padStart(3)} ${c.id.padEnd(26).slice(0, 26)} ${c.q.slice(0, 44).padEnd(44)} rc2 ${s(r.rc2).padEnd(20)} rc3 ${s(r.rc3)}`);
}
