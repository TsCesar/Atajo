/**
 * El buscador corre aparte (en un worker) para no parar la pantalla: comparar miles de nombres mientras se escribe dejaba el
 * teclado y el mapa a tirones en teléfonos modestos. Aquí está lo que se dicen los dos lados.
 *
 * El worker no toca la red, los ficheros ni lo guardado: se lo pide a la interfaz (`Host`), que ya sabe de permisos, turnos y
 * servicios caídos. Los bytes de los paquetes van sin copiarse. No depende del navegador: las pruebas lo usan con un MessageChannel.
 */
import { msg } from '../i18n/index.ts';
import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { fileOf } from '../atlas/layered.ts';
import type { ByteSource } from '../atlas/reader.ts';
import { AtlasSet, type Pack } from '../atlas/set.ts';
import { WorldWords } from '../atlas/worldwords.ts';
import { provinceAt } from '../api/spain.ts';
import { runSearch, understand, type Env, type GetOpts, type Progress } from './engine.ts';
import type { Intent } from './intent.ts';
import { learnTongues } from './tongues.ts';
import { otherNames } from './names.ts';
import { called, callSpain, Gazetteer, type LocalNames } from './gazetteer.ts';
import { WorldRegions } from './regions.ts';
import type { Tokens } from './text.ts';

/** Los ficheros del nomenclátor, sin interpretar. `names`: cómo se llaman en el idioma de la interfaz; `words`: el vocabulario de los demás idiomas. */
interface TownFiles { towns: string; regions: string; names?: string; words?: string }
export interface Port { postMessage(m: unknown, transfer?: Transferable[]): void; onmessage: ((e: any) => void) | null }
type Overpass = NonNullable<Env['overpass']>;
/** Lo que la interfaz hace por el buscador. */
export interface Host {
  get(url: string, o: GetOpts): Promise<unknown>;
  /** qué fichero toca leer de un país */
  locate(cc: string, signal: AbortSignal): Promise<{ key: string; ver: string; first?: number[] } | null>;
  source(key: string): ByteSource | null;
  /** el índice mundial de palabras, si lo hay */
  words(): Promise<string | null>;
  /** los datos del nomenclátor y de las regiones, sin interpretar */
  towns(): Promise<TownFiles | null>;
  /** cómo se llaman las ciudades en los demás idiomas (nombres.json), sin interpretar */
  names?(): Promise<string | null>;
  offline(q: string, near: LngLat | null): Promise<Place[]>;
  known(q: Tokens): Promise<Place[]>;
  found(l: Place[]): unknown;
  turn(signal: AbortSignal): Promise<void>;
  overpass: Overpass;
}
interface Run { t: 'run'; id: number; text: string; near: LngLat | null; deep: boolean; online: boolean; offline: boolean }
type ToWorker = Run | { /** solo entender lo escrito */ t: 'read'; id: number; text: string; near: LngLat | null } | { t: 'abort'; id: number } | { t: 'online'; v: boolean } | { /** que no se prepare nada durante este rato: hace falta el procesador para otra cosa */ t: 'hush'; ms: number } | { t: 'ok'; call: number; v: unknown; i?: number } | { t: 'no'; call: number; e: Bad };
type ToHost = { t: 'ready' } | { t: 'call'; call: number; fn: string; args: unknown[] } | { t: 'stop'; call: number } | { t: 'p'; id: number; p: Progress } | { t: 'end'; id: number; p?: Progress; e?: Bad } | { t: 'said'; id: number; i?: Intent; e?: Bad };
interface Bad { name: string; message: string; kind?: string; status?: number }
const bad = (e: any): Bad => ({ name: String(e?.name ?? 'Error'), message: String(e?.message ?? e), ...(e?.kind ? { kind: e.kind } : {}), ...(e?.status ? { status: e.status } : {}) });
const good = (b: Bad) => Object.assign(new Error(b.message), b);

// --- en el worker ------------------------------------------------------------------------------------------------------------
export function serve(port: Port) {
  let seq = 0, online = true, quiet = 0;
  const calls = new Map<number, { ok(v: any, i?: number): void; no(e: Error): void }>(), runs = new Map<number, AbortController>();
  const say = (m: ToHost) => port.postMessage(m);
  function call<T>(fn: string, args: unknown[], signal?: AbortSignal, part?: (v: any, i: number) => void): Promise<T> {
    if (signal?.aborted) return Promise.reject(new DOMException('Cancelado', 'AbortError'));
    const id = ++seq;
    return new Promise<T>((ok, no) => {
      const stop = () => { calls.delete(id); say({ t: 'stop', call: id }); no(new DOMException('Cancelado', 'AbortError')); };
      const end = () => { calls.delete(id); signal?.removeEventListener('abort', stop); };
      calls.set(id, { ok: (v, i) => { if (i !== undefined) return part?.(v, i); end(); ok(v); }, no: (e) => { end(); no(e); } });
      signal?.addEventListener('abort', stop, { once: true });
      say({ t: 'call', call: id, fn, args });
    });
  }
  const source = (key: string, first?: number): ByteSource => ({
    first,
    read: (off, len, signal) => call('read', [key, off, len], signal),
    many(parts, signal) {
      const to: { ok(b: Uint8Array): void; no(e: unknown): void }[] = [], out = parts.map((_, i) => { const p = new Promise<Uint8Array>((ok, no) => { to[i] = { ok, no }; }); p.catch(() => {}); return p; });
      call('many', [key, parts], signal, (v, i) => to[i].ok(v)).catch((e) => to.forEach((x) => x.no(e)));
      return out;
    },
  });
  const files = new Map<string, Pack>();
  const atlas = new AtlasSet(async (cc, signal) => {
    const at = await call<{ key: string; ver: string; first?: number[] } | null>('locate', [cc], signal);
    if (!at) return null;
    let p = files.get(at.key);
    if (p) files.delete(at.key); else p = { cc, ver: at.ver, file: fileOf(at.key, (k, i) => source(k, at.first?.[i])) };
    files.set(at.key, p);
    while (files.size > 6) files.delete(files.keys().next().value!);
    return p;
  });
  let towns: Promise<Gazetteer | null> | null = null, words: { f: string; w: WorldWords } | null = null;
  const load = () => (towns ??= call<TownFiles | null>('towns', []).then((r) => { if (!r) return null; if (r.words) learnTongues(r.words); const t = JSON.parse(r.towns), g = JSON.parse(r.regions), l: LocalNames | null = r.names ? JSON.parse(r.names) : null; if (l) { callSpain(t, g, l); called(t, l.c); called(g, l.r); } return new Gazetteer(t, new WorldRegions(g)); }).then((g) => { if (!g) towns = null; return g; }, () => (towns = null)));
  const base: Env = {
    get: (url, o = {}) => call('get', [url, { timeout: o.timeout, headers: o.headers }], o.signal),
    online: () => online, atlas, provinceAt, towns: load,
    names: () => otherNames(async () => { const t = await call<string | null>('names', []); if (!t) throw new Error('nombres'); return JSON.parse(t); }),
    words: async () => { const f = await call<string | null>('words', []); if (!f) return null; if (words?.f !== f) words = { f, w: new WorldWords(source(f)) }; return words!.w; },
    known: (q) => call('known', [q]),
    found: (l) => void call('found', [l]).catch(() => {}),
    nominatimTurn: (signal) => call('turn', [], signal),
    overpass: (q, signal) => call('overpass', [q], signal),
  };
  /** Lo que se enseña, sin las funciones que solo sirven para ordenar. */
  const plain = (p: Progress): Progress => (p.place ? { ...p, place: { name: p.place.name, at: p.place.at, ...(p.place.town ? { town: true } : {}), ...(p.place.cc ? { cc: p.place.cc } : {}) } } : p);
  port.onmessage = ({ data }: { data: ToWorker }) => {
    if (data.t === 'ok') return calls.get(data.call)?.ok(data.v, data.i);
    if (data.t === 'no') return calls.get(data.call)?.no(good(data.e));
    if (data.t === 'online') return void (online = data.v);
    if (data.t === 'hush') return void (quiet = Date.now() + data.ms);
    if (data.t === 'abort') { runs.get(data.id)?.abort(); return void runs.delete(data.id); }
    quiet = 0;
    if (data.t === 'read') { const { id } = data; return void understand(data.text, data.near, load, atlas, undefined, base.names).then((i) => say({ t: 'said', id, i }), (e) => say({ t: 'said', id, e: bad(e) })); }
    const { id, text, near, deep } = data, ctl = new AbortController();
    online = data.online; runs.set(id, ctl);
    const env: Env = data.offline ? { ...base, offline: { search: (q, at) => call('offline', [q, at]) } } : base;
    runSearch(env, text, { near, deep, signal: ctl.signal }, (p) => !ctl.signal.aborted && say({ t: 'p', id, p: plain(p) }))
      .then((p) => say({ t: 'end', id, p: plain(p) }), (e) => say({ t: 'end', id, e: bad(e) }))
      .finally(() => runs.delete(id));
  };
  say({ t: 'ready' });
  // Mientras se escribe la primera búsqueda: las poblaciones, las palabras de cada lengua y las formas de pedir, que solo cuestan la primera vez. Por partes y
  // cediendo el turno: lo que ya se haya pedido va antes, y si lo pedido no necesita nada de esto («farmacias»), se deja para después (`hush`)
  const turn = async (ms = 0) => { do await new Promise((ok) => setTimeout(ok, Math.max(ms, Math.min(200, quiet - Date.now())))); while (Date.now() < quiet); };
  void (async () => { await turn(20); const g = await load(); for (const x of g ? ['farmacia', 'gp norte', 'karting gp de prueba'] : []) { await turn(); await understand(x, null, async () => g, null, undefined, async () => null); } })().catch(() => {});
}

// --- en la interfaz ----------------------------------------------------------------------------------------------------------
export interface Remote {
  /** ya ha contestado: hasta entonces, busca la interfaz */
  ready: boolean;
  onready?: () => void;
  run(text: string, o: { near: LngLat | null; deep: boolean; signal: AbortSignal; online: boolean; offline: boolean }, onProgress: (p: Progress) => void): Promise<Progress>;
  /** qué se pide con lo escrito, sin buscarlo */
  read(text: string, near: LngLat | null): Promise<Intent>;
  online(v: boolean): void;
  /** deja para después lo que esté preparando: hace falta el procesador */
  hush(ms: number): void;
  /** se ha caído: las búsquedas a medias acaban con error `aparte` y las repite la interfaz */
  close(): void;
}
export function connect(port: Port, host: Host): Remote {
  let seq = 0;
  const runs = new Map<number, { p(p: Progress): void; end(p?: Progress, e?: Bad): void }>(), reads = new Map<number, { ok(i: Intent): void; no(e: Error): void }>(), calls = new Map<number, AbortController>();
  const send = (m: ToWorker, transfer?: Transferable[]) => port.postMessage(m, transfer);
  /** Los bytes que no comparten memoria con nada se entregan; los demás se copian. */
  const bytes = (b: Uint8Array): [Uint8Array, Transferable[]] => (b.byteLength === b.buffer.byteLength ? [b, [b.buffer as ArrayBuffer]] : [b.slice(), []]);
  const run: Record<string, (call: number, signal: AbortSignal, ...a: any[]) => Promise<unknown>> = {
    get: (_c, signal, url: string, o: GetOpts) => host.get(url, { ...o, signal }),
    locate: (_c, signal, cc: string) => host.locate(cc, signal),
    words: () => host.words(),
    towns: () => host.towns(),
    names: async () => (await host.names?.()) ?? null,
    offline: (_c, _s, q: string, at: LngLat | null) => host.offline(q, at),
    known: (_c, _s, q: Tokens) => host.known(q),
    found: async (_c, _s, l: Place[]) => void host.found(l),
    turn: (_c, signal) => host.turn(signal),
    overpass: (_c, signal, q: string) => host.overpass(q, signal),
    many: async (call, signal, key: string, parts: { off: number; len: number }[]) => {
      const src = host.source(key);
      if (!src) throw new Error('Fichero desconocido');
      const l = src.many ? src.many(parts, signal) : parts.map((p) => src.read(p.off, p.len, signal));
      await Promise.all(l.map((p, i) => p.then((b) => { if (signal.aborted) return; const [v, tr] = bytes(b.slice()); send({ t: 'ok', call, v, i }, tr); })));
    },
  };
  const me: Remote = {
    ready: false,
    online: (v) => send({ t: 'online', v }),
    hush: (ms) => send({ t: 'hush', ms }),
    close: () => { me.ready = false; for (const c of calls.values()) c.abort(); calls.clear(); for (const r of reads.values()) r.no(new Error('aparte')); reads.clear(); for (const r of [...runs.values()]) r.end(undefined, { name: 'Error', message: msg('buscar.el_buscador_se_ha_parado'), kind: 'aparte' }); runs.clear(); },
    read: (text, near) => new Promise((ok, no) => { const id = ++seq; reads.set(id, { ok, no }); send({ t: 'read', id, text, near }); }),
    run: (text, o, onProgress) => new Promise((ok, no) => {
      const id = ++seq;
      let last: Progress | null = null;
      const none = (): Progress => last ?? { intent: { raw: text, kind: 'name', text }, hits: [], pending: [], failed: [], done: true, sure: false };
      const stop = () => { runs.delete(id); send({ t: 'abort', id }); ok(none()); };
      if (o.signal.aborted) return ok(none());
      o.signal.addEventListener('abort', stop, { once: true });
      runs.set(id, {
        p: (p) => { last = p; onProgress(p); },
        // Lo que conteste tarde se sigue recibiendo: se guarda el sitio de las últimas
        end: (p, e) => { o.signal.removeEventListener('abort', stop); while (runs.size > 12) runs.delete(runs.keys().next().value!); if (p) ok(p); else no(good(e!)); },
      });
      send({ t: 'run', id, text, near: o.near, deep: o.deep, online: o.online, offline: o.offline });
    }),
  };
  port.onmessage = ({ data }: { data: ToHost }) => {
    if (data.t === 'ready') { me.ready = true; return me.onready?.(); }
    if (data.t === 'p') return runs.get(data.id)?.p(data.p);
    if (data.t === 'end') return runs.get(data.id)?.end(data.p, data.e);
    if (data.t === 'said') { const r = reads.get(data.id); reads.delete(data.id); return data.i ? r?.ok(data.i) : r?.no(good(data.e!)); }
    if (data.t === 'stop') { calls.get(data.call)?.abort(); return void calls.delete(data.call); }
    const { call, fn, args } = data, ctl = new AbortController();
    calls.set(call, ctl);
    const done = () => calls.delete(call), no = (e: unknown) => { done(); if (!ctl.signal.aborted) send({ t: 'no', call, e: bad(e) }); };
    if (fn === 'read') {
      const [key, off, len] = args as [string, number, number], src = host.source(key);
      if (!src) return no(new Error('Fichero desconocido'));
      return void src.read(off, len, ctl.signal).then((b) => { done(); if (!ctl.signal.aborted) { const [v, tr] = bytes(b.slice()); send({ t: 'ok', call, v }, tr); } }, no);
    }
    const f = run[fn];
    if (!f) return no(new Error(`No sé hacer ${fn}`));
    void Promise.resolve().then(() => f(call, ctl.signal, ...args)).then((v) => { done(); if (!ctl.signal.aborted) send({ t: 'ok', call, v }); }, no);
  };
  return me;
}
