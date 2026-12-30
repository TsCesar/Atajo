/**
 * Banco del buscador con servicios reales: la misma consulta, en el mismo momento, con la versión de referencia (la RC4) y con la
 * de esta carpeta. Los casos salen de registros oficiales (generar.py, generar4.py).
 *
 *   node --experimental-strip-types tools/search-bench/banco.ts <salida.json> [carpeta de la referencia | -] [desde] [hasta]
 *
 *   CASOS=fichero.json     otros casos (por defecto casos-500.json)       CONJUNTO=validacion   solo esos
 *   GRABAR=fichero.gz      guarda lo que contestan los servicios          REPETIR=fichero.gz    lo usa en vez de la red
 *   PAQUETES=carpeta       lee los paquetes de lugares de ahí             PUNTERO=fichero       otro puntero que el publicado
 *   GUARDADO=carpeta       copia de los trozos de paquetes ya leídos, para no volver a pedirlos al repetir
 *   RED=sin                sin conexión, con los paquetes de lugares descargados (sin las calles y portales de las zonas de mapas)
 *   VER=8                  guarda también los ocho primeros de cada caso  IDS=a,b               solo esos casos
 *
 *   DATOS=1                apunta también si el sitio está en los paquetes publicados: separa lo que falla el buscador de lo que no se puede encontrar
 *
 * Con REPETIR se puede cambiar el código y volver a medir con las mismas respuestas, con la misma demora y sin molestar a nadie. Lo
 * que no esté grabado cuenta como que el servicio no contesta, y se dice cuántas veces ha pasado.
 *
 * Qué se mide de cada versión: primero correcto (top 1), entre los cinco primeros (top 5), falsos exactos (el primero se presenta
 * como coincidencia buena y no lo es), ubicaciones incorrectas (el nombre encaja pero está lejos), tiempo hasta el primer resultado
 * útil y total, peticiones por servicio y fallos de cada uno. Una misma dirección se pide una sola vez: la segunda versión recibe
 * la misma respuesta con la misma demora.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fold, match, tokens } from '../../web/src/search/text.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import type { Place } from '../../web/src/types.ts';
import type { Progress } from '../../web/src/search/engine.ts';

interface Case { id: string; conjunto: string; tipo: string; variante?: string; pais: string; q: string; desde: LngLat; nombre?: string; nombres?: string[]; en: LngLat; km: number; fuente: string; cerrado?: boolean }
const [out, refdir = '-', from = '0', to = '1e9'] = process.argv.slice(2), UA = 'Atajo-banco-busqueda/4.0 (+https://github.com/TsCesar/Atajo)', E = process.env;
const cases = (JSON.parse(fs.readFileSync(E.CASOS || new URL('./casos-500.json', import.meta.url), 'utf8')).casos as Case[]).slice(+from, +to).filter((c) => (!E.CONJUNTO || c.conjunto === E.CONJUNTO) && (!E.IDS || E.IDS.split(',').includes(c.id)));
const BASE = 'https://github.com/TsCesar/Atajo/releases/download/lugares/', wait = (ms: number, s?: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); no(new Error('abort')); }); });

// --- red: de verdad, grabando o repitiendo --------------------------------------------------------------------------------
interface Hit { ms: number; bytes?: Uint8Array; status: number; /** no estaba grabado: no dice nada de cómo está el servicio */ nuevo?: boolean }
interface Taped { k: string; s: number; ms: number; b: string }
const tape = new Map<string, Taped>(E.REPETIR ? zlib.gunzipSync(fs.readFileSync(E.REPETIR), { maxOutputLength: 2 ** 31 - 1 }).toString().split('\n').filter(Boolean).map((l) => { const t = JSON.parse(l) as Taped; return [t.k, t]; }) : []), taped = new Map<string, Taped>();
let lastNom = 0, untaped = 0;
async function ask(url: string, o: any, key: string): Promise<Hit> {
  if (E.REPETIR && !url.startsWith('file:') && !o.headers?.Range) {
    const t = tape.get(key);
    if (!t) { untaped++; return { ms: 600, status: 0, nuevo: true }; }
    await wait(t.ms); return { ms: t.ms, status: t.s, bytes: new TextEncoder().encode(t.b) };
  }
  // Nominatim: como mucho una petición por segundo en todo el banco
  if (/nominatim/.test(url)) { const w = lastNom + 1100 - Date.now(); lastNom = Math.max(Date.now(), lastNom + 1100); if (w > 0) await wait(w); }
  const t = Date.now(), c = new AbortController(), timer = setTimeout(() => c.abort(), o.timeout ?? 15000);
  try {
    const r = await fetch(url, { method: o.method, body: o.body, headers: { 'User-Agent': UA, 'Accept-Language': 'es', ...o.headers }, signal: c.signal }), b = new Uint8Array(await r.arrayBuffer()), ms = Date.now() - t;
    if (E.GRABAR && !o.headers?.Range) taped.set(key, { k: key, s: r.status, ms, b: new TextDecoder().decode(b) });
    return { ms, bytes: b, status: r.status };
  } catch { if (E.GRABAR && !o.headers?.Range) taped.set(key, { k: key, s: 0, ms: Date.now() - t, b: '' }); return { ms: Date.now() - t, status: 0 }; } finally { clearTimeout(timer); }
}
/** Lo que se ha pedido en un caso: la segunda versión encuentra las respuestas, con la demora que tuvieron. */
class Net {
  counts: Record<string, [number, number]> = {};
  /** lo que ha bajado, en bytes */
  bytes = 0;
  memo = new Map<string, Promise<Hit>>();
  async once(url: string, o: any): Promise<Hit> {
    const key = `${url}|${o.body ?? ''}|${o.headers?.Range ?? ''}`, old = this.memo.get(key);
    if (old) { const h = await old; await wait(h.ms, o.signal); this.bytes += h.bytes?.length ?? 0; return h; }
    const p = ask(url, o, key);
    this.memo.set(key, p);
    const h = await p; this.bytes += h.bytes?.length ?? 0; return h;
  }
}

// --- paquetes de lugares, por trozos y sin caché entre casos (como un teléfono recién abierto) -----------------------------
type PackRef = { f: string; v: string; mas?: { f: string } };
const dir = E.PAQUETES, files = dir ? fs.readdirSync(dir).filter((f) => f.endsWith('.atl')) : [];
const pub = E.PUNTERO ? JSON.parse(fs.readFileSync(E.PUNTERO, 'utf8')) : dir ? { paises: Object.fromEntries(files.map((f) => [f.split('-')[1].toUpperCase(), { f, v: f.split('-').slice(2, 5).join('-') }])) } : await (await fetch(BASE + 'lugares.json')).json();
const pointer = pub.paises as Record<string, PackRef>, finals = new Map<string, string>(), fds = new Map<string, number>();
const source = (net: Net, f: string) => ({
  read: async (off: number, len: number, signal?: AbortSignal) => {
    const n = (net.counts['paquetes de lugares'] ??= [0, 0]);
    n[0]++;
    if (dir) {
      if (!fs.existsSync(`${dir}/${f}`)) { n[1]++; throw new Error('sin fichero'); }
      const fd = fds.get(f) ?? fds.set(f, fs.openSync(`${dir}/${f}`, 'r')).get(f)!, b = Buffer.alloc(len), k = fs.readSync(fd, b, 0, len, off);
      return new Uint8Array(b.buffer, b.byteOffset, k);
    }
    const copy = E.GUARDADO ? `${E.GUARDADO}/${f}.${off}.${len}` : '';
    if (copy && fs.existsSync(copy)) return new Uint8Array(fs.readFileSync(copy));
    // Como en la aplicación (`part`, atlas/live.ts): si un tramo falla se vuelve a pedir una vez, con otra dirección
    for (let t = 0; ; t++) {
      let u = finals.get(f);
      // Detrás de algunos proxys la dirección final no admite que se le pregunte antes: entonces, siempre por la publicada
      if (!u) { const r = await fetch(BASE + f, { method: 'HEAD', redirect: 'follow' }); u = r.ok ? r.url : BASE + f; finals.set(f, u); }
      const r = await net.once(u, { headers: { Range: `bytes=${off}-${off + len - 1}` }, signal, timeout: 20000 });
      if (r.status !== 206 && r.status !== 200) { finals.delete(f); if (t < 1 && !signal?.aborted) continue; n[1]++; throw new Error(`http ${r.status}`); }
      if (copy) fs.writeFileSync(copy, r.bytes!);
      return r.bytes!;
    }
  },
});

// --- versiones que se comparan ---------------------------------------------------------------------------------------------
async function load(root: string) {
  const I = (f: string) => import(`${root}/web/src/${f}`), M = {
    ...(await I('search/engine.ts')), ...(await I('atlas/set.ts')), ...(await I('atlas/reader.ts')), ...(await I('search/gazetteer.ts')), ...(await I('api/spain.ts')), ...(await I('api/health.ts')),
    ...(fs.existsSync(`${root}/web/src/atlas/worldwords.ts`) ? await I('atlas/worldwords.ts') : {}), ...(fs.existsSync(`${root}/web/src/search/regions.ts`) ? await I('search/regions.ts') : {}), ...(fs.existsSync(`${root}/web/src/search/catalog.ts`) ? await I('search/catalog.ts') : {}),
    // Lo que ha cambiado desde el país entero va encima, si esa versión de la aplicación sabe leerlo
    ...(fs.existsSync(`${root}/web/src/atlas/layered.ts`) ? await I('atlas/layered.ts') : {}),
  }, json = (f: string) => JSON.parse(fs.readFileSync(`${root}/web/public/${f}`, 'utf8'));
  return { M, towns: new M.Gazetteer(json('ciudades.json'), M.WorldRegions ? new M.WorldRegions(json('regiones.json')) : undefined), health: new M.Health() };
}
const here = new URL('../..', import.meta.url).pathname.replace(/\/$/, ''), vs: Record<string, Awaited<ReturnType<typeof load>>> = { ...(refdir && refdir !== '-' ? { rc4: await load(refdir) } : {}), rc5: await load(here) };
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

// --- aciertos --------------------------------------------------------------------------------------------------------------
const sin = (s: string) => fold(s).replace(/ñ/g, 'n');
/** ¿Es lo que se buscaba? Por distancia y por nombre (cualquiera de los que da el registro). Una dirección, por distancia. */
function good(c: Case, p: Place, strict = false): boolean {
  if (dist(c.en, p.at) > c.km * 1000) return false;
  // Un mismo sitio tiene varios nombres («Clínica Fuensanta» es el Hospital Viamed Fuensanta), y la ficha los trae: hasta la RC3 el
  // banco solo miraba el principal y daba esos aciertos por malos. `strict` cuenta como entonces, para poder comparar
  const names = strict ? [p.name] : [p.name, p.as, p.local, ...(p.tags?.alt_name ?? '').split('|')].filter((x): x is string => !!x);
  if (c.nombre) return names.some((n) => new RegExp(c.nombre!).test(sin(n)));
  if (!c.nombres?.length) return true;
  return c.nombres.some((n) => names.some((x) => match(tokens(n), x, '').score >= 0.6 || match(tokens(x), n, '').score >= 0.75));
}
const textual = (c: Case, p: Place) => (c.nombre ? new RegExp(c.nombre).test(sin(p.name)) : !!c.nombres?.some((n) => match(tokens(n), p.name, '').score >= 0.75));

async function measure(c: Case, v: string, net: Net) {
  const { M, towns, health } = vs[v], ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000), t0 = Date.now(), logs: string[] = [];
  net.counts = {}; net.bytes = 0;
  const get = async (url: string, o: any = {}) => {
    const h = new URL(url).hostname, n = (net.counts[h] ??= [0, 0]);
    n[0]++;
    const r = await net.once(url, o);
    if (!r.nuevo) health.record(h, r.status > 0, r.ms, Date.now(), r.status > 0 && r.status < 500 && r.status !== 429);
    if (o.signal?.aborted) throw new Error('abort');
    if (r.status < 200 || r.status > 299) { n[1]++; throw Object.assign(new Error(`http ${r.status}`), { kind: 'http', status: r.status }); }
    return JSON.parse(new TextDecoder().decode(r.bytes!));
  };
  const overpass = async (q: string, signal?: AbortSignal) => {
    let last: unknown;
    for (const u of OVERPASS) try { return ((await get(u, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, timeout: 20000, signal })).elements ?? []).flatMap((e: any) => { const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; return lat ? [{ id: e.id, type: e.type, at: [lon, lat], tags: e.tags ?? {} }] : []; }); } catch (e) { last = e; }
    throw last;
  };
  const opened = new Map<string, unknown>(), words = M.WorldWords && pub.palabras ? new M.WorldWords(source(net, pub.palabras.f)) : null;
  const env = {
    get, online: () => E.RED !== 'sin', provinceAt: M.provinceAt, nominatimTurn: async () => {}, overpass, resting: (h: string) => health.resting(h), towns: async () => towns, words: async () => (E.RED === 'sin' ? null : words),
    // Como en la app: un lector por paquete mientras dura el caso
    atlas: new M.AtlasSet(async (cc: string) => (pointer[cc] ? opened.get(cc) ?? opened.set(cc, { cc, file: M.fileOf ? M.fileOf(M.keyOf(pointer[cc].f, pointer[cc].mas?.f), (k: string) => source(net, k)) : new M.AtlasFile(source(net, pointer[cc].f)), ver: pointer[cc].v }).get(cc) : null)),
    log: (provider: string, ms: number, n: number, error?: string) => void logs.push(`${provider} ${ms} ms ${error ? 'FALLO ' + error.slice(0, 40) : n}`),
  };
  let first = 0, useful = 0, last: Partial<Progress> & { hits: Place[] } = { hits: [] }, error = '';
  const part = (p: Progress) => { last = p; const t = Date.now() - t0; if (!first && p.hits.length) first = t; if (!useful && p.hits.slice(0, 5).some((x) => good(c, x))) useful = t; };
  try { last = await M.runSearch(env, c.q, { near: c.desde, deep: true, signal: ctl.signal }, part); }
  catch (e: any) { error = ctl.signal.aborted ? 'tope de 25 s' : String(e?.message ?? e).slice(0, 120); }
  // «Mercadona Ponferrada»: desde la RC4, Intro abre esos sitios en el mapa y en la lista, de cerca a lejos (state/nearby.ts)
  const ask = last.intent as any;
  if (M.CATEGORIES && ask?.kind === 'category' && !ask.visit && M.CATEGORIES.some((x: any) => x.id === ask.category)) try {
    const w = ask.where, at: LngLat = w?.at ?? c.desde, { finder } = await env.atlas.find(M.CATEGORIES.find((x: any) => x.id === ask.category), w?.kind === 'country' ? { kind: 'country', cc: w.cc, at } : { kind: 'near', at, max: 60000 }, ctl.signal), b = ask.brand && fold(ask.brand);
    const keep = (p: Place) => !b || [p.name, p.tags?.brand, p.tags?.operator].some((x) => x && fold(x).includes(b)), d = (p: Place) => dist(at, p.at);
    await finder.next(24, { keep, dist: d, budget: 60 });
    const l = (finder.all as Place[]).filter(keep).sort((x, y) => d(x) - d(y)).map((p) => ({ ...p, quality: 'complete' as const }));
    // La lista separa los del municipio escrito de los de alrededor: si el más cercano es de otro, no se presenta como «el de Astorga»
    const town = l[0] && fold(l[0].town ?? ''), said = w?.kind === 'place' ? fold(w.name) : '';
    if (l.length) { last = { ...last, hits: l, sure: !said || !town || town.includes(said) || said.includes(town), why: undefined }; part(last as Progress); }
  } catch { /* se queda lo encontrado por el nombre */ }
  clearTimeout(timer);
  const hits = last.hits, ms = Date.now() - t0, a = hits[0], shown = !!a && a.quality !== 'partial' && !a.away, i = hits.findIndex((p) => good(c, p));
  // Hasta la RC3 todo lo que encajaba se presentaba igual. En la RC4 el buscador dice además si está seguro (`sure`); si no, avisa
  const sure = shown && (last.sure ?? true);
  return {
    top1: i === 0, top5: i >= 0 && i < 5, puesto: i + 1, n: hits.length, ms, ms_primero: first || null, ms_util: useful || (i >= 0 && i < 5 ? ms : null), error: error || undefined,
    seguro: sure, falso: sure && i !== 0, porque: last.why,
    // Con la vara de la RC3: cualquier primero que no se marque como parecido, y solo por su nombre principal
    top1_rc3: hits.findIndex((p) => good(c, p, true)) === 0, falso_rc3: shown && hits.findIndex((p) => good(c, p, true)) !== 0,
    // Mismo nombre en otro sitio, presentado sin decir que está lejos
    lejos: sure && i !== 0 && !!a && textual(c, a) && dist(a.at, c.en) > Math.max(c.km * 1000, 3000),
    primero: a ? `${a.name} | ${a.kind ?? ''} | ${a.address ?? ''} | ${a.at.map((x) => x.toFixed(4)).join(',')} | ${a.quality}${a.away ? ' lejos' : ''} | ${a.src?.join('+') ?? ''}` : null,
    // Un negocio que el registro da por cerrado: no sale, sale marcado como cerrado o (mal) sale como si siguiera abierto
    ...(c.cerrado ? { cerrado: (() => { const p = hits.find((x) => good(c, x)); return !p ? 'no sale' : p.live?.state === 'cerrado' ? 'avisado' : 'como abierto'; })() } : {}),
    ...(E.VER ? { lista: hits.slice(0, +E.VER).map((p) => `${good(c, p) ? '*' : ' '} ${p.name}${p.as ? ` (${p.as})` : ''} | ${p.kind ?? ''} | ${p.address ?? ''} | ${p.at.map((x) => x.toFixed(4)).join(',')} | ${p.quality}${p.away ? ` lejos ${p.away.km}` : ''} | ${p.src?.join('+') ?? ''}`) } : {}),
    kb: Math.round(net.bytes / 1024), peticiones: Object.fromEntries(Object.entries(net.counts).map(([h, [k, f]]) => [h, f ? [k, f] : k])), fuentes: logs,
  };
}
/**
 * ¿Está en los paquetes? Se miran una a una las fichas de alrededor, sin pasar por el buscador, con la misma vara que un acierto. En una
 * dirección, unas coordenadas o un código postal no dice nada (null).
 */
async function inData(c: Case): Promise<boolean | null> {
  if (!c.nombre && !c.nombres?.length) return null;
  const { M } = vs.rc5, net = new Net(), opened = new Map<string, unknown>(), { LAYERS } = await import('../../web/src/atlas/format.ts');
  const atlas = new M.AtlasSet(async (cc: string) => (pointer[cc] ? opened.get(cc) ?? opened.set(cc, { cc, file: M.fileOf(M.keyOf(pointer[cc].f, pointer[cc].mas?.f), (k: string) => source(net, k)), ver: pointer[cc].v }).get(cc) : null));
  // Con su nombre: que haya un «Food Mart» cerca no es que esté «Choice Food Mart»
  const own = (c.nombres ?? []).map((n) => tokens(n)), fits = (p: any) => good(c, { name: p.name, at: p.at, tags: { alt_name: p.alt ?? '' } } as unknown as Place) && (!!c.nombre || [p.name, ...(p.alt ?? '').split('|')].some((x: string) => x && own.some((t) => { const m = match(t, x, ''); return m.score >= 0.8 && m.missing.length === 0; })));
  try {
    const { finder } = await atlas.scan(LAYERS.filter((l) => (l as string) !== 'camion'), fits, { kind: 'near', at: c.en, max: Math.min(30000, c.km * 1000) });
    await finder.next(1, { budget: 4000 }); if (finder.all.length) return true;
    return pointer.ZZ && c.pais !== 'ZZ' ? ((await (async () => { const f = M.fileOf(pointer.ZZ.f, (k: string) => source(net, k)); for (const l of LAYERS) for (const x of await f.cellsIn(l, [c.en[0] - 0.3, c.en[1] - 0.3, c.en[0] + 0.3, c.en[1] + 0.3])) if ((await f.cells(l, [x.i])).some(fits)) return true; return false; })())) : false;
  } catch { return null; }
}
// Al pasar del tope, lo que estaba a medias se corta: ya se ha apuntado como sin acabar
process.on('unhandledRejection', () => {});
const rows: any[] = [], names = Object.keys(vs);
const save = () => fs.writeFileSync(out, JSON.stringify({ generado: new Date().toISOString(), paquetes: Object.fromEntries(Object.entries(pointer).map(([k, p]) => [k, p.v])), versiones: names, ...(E.REPETIR ? { repetido: true, sin_grabar: untaped } : {}), casos: rows.filter(Boolean) }, null, 1));
async function one(i: number) {
  const c = cases[i], net = new Net(), r: any = { id: c.id, conjunto: c.conjunto, tipo: c.tipo, pais: c.pais, variante: c.variante, q: c.q, fuente: c.fuente, ...(c.cerrado ? { cerrado: true } : {}) };
  // Se alterna quién va primero: la segunda encuentra las respuestas ya pedidas, con su misma demora
  for (const v of i % 2 ? [...names].reverse() : names) r[v] = await measure(c, v, net);
  if (E.DATOS) r.en_datos = await inData(c);
  rows[i] = r;
  const s = (x: any) => `${x.top1 ? 'top1' : x.top5 ? 'top5' : ' -- '}${x.falso ? ' FALSO' : x.seguro ? '' : ' ?'} ${x.ms}ms`;
  // Los casos precintados no se enseñan: solo se miran los totales
  if (!E.CALLADO) console.log(`${String(i + +from).padStart(3)} ${c.id.padEnd(26).slice(0, 26)} ${c.q.slice(0, 44).padEnd(44)} ${names.map((v) => `${v} ${s(r[v]).padEnd(20)}`).join(' ')}`);
}
// Repitiendo no se molesta a nadie: varios a la vez. Con la red de verdad, de uno en uno
const lanes = E.REPETIR ? +(E.VIAS ?? 16) : 1;
let k = 0;
await Promise.all(Array.from({ length: lanes }, async () => { while (k < cases.length) { await one(k++); if (!E.REPETIR) save(); } }));
save();
if (E.GRABAR) fs.writeFileSync(E.GRABAR, zlib.gzipSync([...taped.values()].map((t) => JSON.stringify(t)).join('\n'), { level: 9 }));
