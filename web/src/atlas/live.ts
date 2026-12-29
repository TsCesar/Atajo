/**
 * Atajo Live Places en el teléfono: qué paquetes de lugares hay publicados, de dónde se leen (fichero
 * descargado o red, solo los trozos necesarios) y el aviso de versiones nuevas. El puntero se consulta cada
 * pocas horas: una versión nueva llega a la app sin publicar un APK.
 */
import { signal } from '@preact/signals';
import { host } from '../native/bridge.ts';
import { HttpError, request } from '../api/http.ts';
import { dataUrl, fromOrigin } from '../api/origin.ts';
import { kvGet, kvSet } from '../offline/db.ts';
import { getMany, prune, putMany } from './store.ts';
import { SharedMap } from '../util/shared.ts';
import { fileOf, keyOf, partsOf } from './layered.ts';
import { merge, type ByteSource } from './reader.ts';
import { AtlasSet, type Pack } from './set.ts';
import { WorldWords } from './worldwords.ts';

export const LIVE_BASE = dataUrl('lugares/');
/** `x`: bytes del índice de trozos («<f>.idx»), si lo tiene. `mas`: lo que ha cambiado desde ese fichero, que se lee encima (layered.ts) */
interface Published { f: string; v: string; size: number; sha256: string; n: number; mas?: { f: string; size: number; sha256: string } }
export interface PackInfo extends Published { x?: number; datos?: Record<string, string>; antes?: Published }
/** `palabras`: índice mundial (worldwords.ts), en qué países hay sitios con cada palabra. */
export interface Pointer { v: 1; actualizado: string; paises: Record<string, PackInfo>; palabras?: { f: string; v: string; size: number; sha256: string; paises: number } }
/** Cada cuánto se mira si hay versión nueva. */
const TTL = 6 * 3600e3;

export const pointer = signal<Pointer | null>(null);
/** Cuándo se consultó por última vez y si salió bien (para «Datos y servicios»). */
export const pointerState = signal<{ t: number; ok: boolean }>({ t: 0, ok: false });
let asking: Promise<Pointer | null> | null = null;

const valid = (p: any): p is Pointer => p?.v === 1 && p.paises && typeof p.paises === 'object';
async function askPointer(signal_?: AbortSignal): Promise<Pointer | null> {
  const p = await fromOrigin(`${LIVE_BASE}lugares.json`, async (u) => (await request(u, { timeout: 9000, signal: signal_ })).json(), () => !!signal_?.aborted);
  if (!valid(p)) return null;
  pointer.value = p;
  pointerState.value = { t: Date.now(), ok: true };
  void kvSet('lugares:puntero', p);
  const used = new Set(Object.values(p.paises).flatMap((x) => [x.f, x.mas?.f, x.antes?.f, x.antes?.mas?.f]));
  void prune((k) => { const f = k.split(':')[0]; return f.startsWith('palabras-') ? f === p.palabras?.f : !/^(lugares|mas)-/.test(f) || used.has(f); });
  return p;
}
/** El puntero: lo guardado al momento y, si es viejo, se renueva por detrás sin hacer esperar. */
export async function getPointer(force = false): Promise<Pointer | null> {
  if (!pointer.value) {
    const old = await kvGet<Pointer>('lugares:puntero');
    if (old && valid(old.v)) { pointer.value ??= old.v; if (!pointerState.value.t) pointerState.value = { t: old.t, ok: true }; }
  }
  if (!force && pointer.value && Date.now() - pointerState.value.t < TTL) return pointer.value;
  if (!asking) {
    asking = askPointer().catch(() => { pointerState.value = { t: Date.now() - TTL + 10 * 60e3, ok: false }; return pointer.value; }).finally(() => { asking = null; });
  }
  return pointer.value && !force ? pointer.value : asking;
}

// --- lectura por rangos ------------------------------------------------------------------------------------

const signed = new Map<string, { u: string; until: number }>(), signing = new SharedMap<string, string>(16);
/** GitHub redirige a una dirección firmada que caduca: se guarda para no repetir el salto en cada trozo, y si hacen falta varios a la vez se pide una sola. */
async function finalUrl(url: string, signal_?: AbortSignal): Promise<string> {
  const s = signed.get(url);
  if (s && s.until > Date.now()) return s.u;
  if (!host) return url;
  return signing.get(url, async (sig) => {
    const t = await (await request(url, { timeout: 10000, signal: sig, headers: { 'X-Atajo-Final-Url': '1', Range: 'bytes=0-11', 'Accept-Encoding': 'identity' } })).text();
    const u = t.split('\n')[0];
    if (!/^https:\/\//.test(u)) throw new HttpError('http', 502);
    const se = /[?&]se=([^&]+)/.exec(u), end = se ? Date.parse(decodeURIComponent(se[1])) : 0;
    signed.set(url, { u, until: Math.min(end ? end - 120e3 : Infinity, Date.now() + 40 * 60e3) });
    // Se guarda en `signed`, con su caducidad: aquí solo mientras está en camino
    setTimeout(() => signing.delete(url), 0);
    return u;
  }, signal_);
}
/** Un tramo de un fichero publicado. */
export const range = (f: string, off: number, len: number, signal_?: AbortSignal, base = LIVE_BASE): Promise<Uint8Array> => fromOrigin(base + f, (u) => part(u, off, len, signal_), () => !!signal_?.aborted);
async function part(url: string, off: number, len: number, signal_?: AbortSignal): Promise<Uint8Array> {
  for (let t = 0; ; t++) {
    try {
      const u = await finalUrl(url, signal_);
      const r = await request(u, { timeout: 8000 + len / 60, signal: signal_, headers: { Range: `bytes=${off}-${off + len - 1}`, 'Accept-Encoding': 'identity' } });
      const b = new Uint8Array(await r.arrayBuffer());
      if (b.length < len) { if (off === 0) return b; throw new HttpError('http', 416); }
      // Un servidor que no entiende rangos devuelve el fichero entero
      return b.length === len ? b : b.slice(off, off + len);
    } catch (e) {
      if (signal_?.aborted || t >= 1) throw e;
      signed.delete(url); // firma caducada o conexión cortada: otra dirección y otra vez
    }
  }
}
/** Fichero publicado: lo leído se guarda por trozos y no se vuelve a pedir mientras no cambie la versión. */
export function remoteSource(f: string, base = LIVE_BASE): ByteSource {
  const key = (off: number, len: number) => `${f}:${off}:${len}`;
  return {
    async read(off, len, signal_) {
      const [b] = await getMany([key(off, len)]);
      if (b) return b;
      const x = await range(f, off, len, signal_, base);
      void putMany([[key(off, len), x]]);
      return x;
    },
    many(parts, signal_) {
      const saved = getMany(parts.map((p) => key(p.off, p.len)));
      const rest = saved.then((s) => {
        const need = parts.map((_, i) => i).filter((i) => !s[i]);
        const out = new Map<number, Promise<Uint8Array>>();
        for (const g of merge(need.map((i) => parts[i]))) {
          const buf = range(f, g.off, g.len, signal_, base);
          const mine = g.items.map((k) => need[k]);
          for (const i of mine) out.set(i, buf.then((b) => b.slice(parts[i].off - g.off, parts[i].off - g.off + parts[i].len)));
          buf.then((b) => putMany(mine.map((i) => [key(parts[i].off, parts[i].len), b.slice(parts[i].off - g.off, parts[i].off - g.off + parts[i].len)]))).catch(() => {});
        }
        return { s, out };
      });
      return parts.map((_, i) => { const p = rest.then(({ s, out }) => s[i] ?? out.get(i)!); p.catch(() => {}); return p; });
    },
  };
}
/** Fichero descargado (lo sirve la parte nativa por rangos, como los mapas). */
export function localSource(url: string): ByteSource {
  return {
    async read(off, len, signal_) {
      const r = await fetch(url, { headers: { Range: `bytes=${off}-${off + len - 1}` }, signal: signal_ });
      if (!r.ok) throw new HttpError('http', r.status);
      const b = new Uint8Array(await r.arrayBuffer());
      return r.status === 206 || b.length <= len ? b : b.slice(off, off + len);
    },
  };
}

// --- qué paquete se usa --------------------------------------------------------------------------------------

/** Paquetes descargados: los pone offline/regions.ts. `more`: el de lo que ha cambiado desde el entero, si lo tiene. */
export interface LocalPack { cc: string; ver: string; url: string; more?: string }
let locals: () => LocalPack[] = () => [];
export const setLocalPacks = (f: () => LocalPack[]) => { locals = f; files.clear(); sources.clear(); heads.clear(); };
let isOnline: () => boolean = () => true;
export const setOnline = (f: () => boolean) => { isOnline = f; };

const files = new Map<string, Pack>();
/** De dónde se lee cada fichero abierto; el buscador, que corre aparte, los pide por esta clave (la de cada uno, no la del paquete). */
const sources = new Map<string, ByteSource>();
const source = (key: string, src: () => ByteSource) => { if (!sources.has(key)) { sources.set(key, src()); while (sources.size > 40) sources.delete(sources.keys().next().value!); } return key; };
/** `key`: la del paquete, con lo que ha cambiado si lo hay (layered.ts). */
interface Choice { cc: string; ver: string; key: string }
const published = (cc: string, x: Published): Choice => ({ cc, ver: x.v, key: keyOf(source(x.f, () => remoteSource(x.f)), x.mas && source(x.mas.f, () => remoteSource(x.mas!.f))) });
const downloaded = ({ cc, ver, url, more }: LocalPack): Choice => { const k = `local:${cc}:${ver}`; return { cc, ver, key: keyOf(source(k, () => localSource(url)), more && source(`${k}:mas`, () => localSource(more))) }; };
const pack = ({ cc, ver, key }: Choice): Pack => {
  let p = files.get(key);
  if (!p) { p = { cc, ver, file: fileOf(key, (k) => sources.get(k)!) }; files.set(key, p); while (files.size > 8) files.delete(files.keys().next().value!); }
  return p;
};
/**
 * Paquete de un país: el descargado si está al día o no hay conexión; si hay uno más nuevo publicado, ese; y
 * si el publicado falla (`test`), el descargado o la versión anterior.
 */
async function choose(cc: string, test: (c: Choice) => Promise<unknown>, signal_?: AbortSignal): Promise<Choice | null> {
  const loc = locals().find((l) => l.cc === cc), L = loc ? downloaded(loc) : null;
  if (!isOnline()) {
    if (L) return L;
    // Sin conexión queda lo que se haya consultado antes (los trozos guardados)
    const p = pointer.value?.paises[cc] ?? (await getPointer())?.paises[cc];
    return p ? published(cc, p) : null;
  }
  const info = (await getPointer())?.paises[cc];
  if (!info || (loc && loc.ver >= info.v)) return L;
  const R = published(cc, info);
  try {
    await test(R);
    return R;
  } catch (e) {
    if (signal_?.aborted) throw e;
    if (L) return L;
    // Si solo cambia lo de encima, el fichero que no se deja leer es el mismo
    if (!info.antes || info.antes.f === info.f) throw e;
    return published(cc, info.antes);
  }
}
export async function openPack(cc: string, signal_?: AbortSignal): Promise<Pack | null> {
  const c = await choose(cc, (x) => pack(x).file.dir(signal_), signal_);
  return c && pack(c);
}
/** Principio de cada fichero publicado, donde va su directorio: dice si se puede leer y es lo primero que pide quien lo abre. */
const FIRST = 131072, heads = new Map<string, Promise<Uint8Array>>();
const first = (key: string) => {
  let p = heads.get(key);
  if (!p) { p = sources.get(key)!.read(0, FIRST); p.catch(() => heads.delete(key)); heads.set(key, p); while (heads.size > 12) heads.delete(heads.keys().next().value!); }
  return p;
};
/** El que decide es el entero; lo que ha cambiado se va pidiendo a la vez, y si no llega se sigue sin ello. */
const head = (key: string) => { const [a, b] = partsOf(key); if (b) first(b).catch(() => {}); return first(a); };
/** Lo mismo que `openPack`, sin abrirlo aquí: para el buscador. */
export async function locate(cc: string, signal_?: AbortSignal): Promise<{ key: string; ver: string } | null> {
  const c = await choose(cc, (x) => head(x.key), signal_);
  return c && { key: c.key, ver: c.ver };
}
export function sourceOf(key: string): ByteSource | null {
  // El índice mundial de palabras se pide por su nombre
  const s = sources.get(key) ?? (key === pointer.value?.palabras?.f ? remoteSource(key) : null);
  if (!s) return null;
  return { many: s.many?.bind(s), read: (off, len, signal_) => (off === 0 && len === FIRST && heads.has(key) ? heads.get(key)! : s.read(off, len, signal_)) };
}
export const atlas = new AtlasSet(openPack);
let words: { f: string; w: WorldWords } | null = null;
/** El índice mundial de palabras, si está publicado. Se lee por trozos, como los paquetes, y lo leído sirve sin conexión. */
export async function worldWords(): Promise<WorldWords | null> {
  const f = (pointer.value ?? (await getPointer()))?.palabras?.f;
  if (!f) return null;
  if (words?.f !== f) words = { f, w: new WorldWords(remoteSource(f)) };
  return words.w;
}
/** ¿Hay paquete de ese país? (lo que se sabe ahora mismo, sin preguntar) */
export const hasCountry = (cc: string) => !!pointer.value?.paises[cc] || locals().some((l) => l.cc === cc);
export const packInfo = (cc: string) => pointer.value?.paises[cc] ?? null;
