/** Guías para llevar sin conexión: los sitios de una zona con sus textos y una foto de cada uno (autor y licencia incluidos). */
import { msg } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import type { Sight } from '../api/explore.ts';
import { request } from '../api/http.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { commonsThumb, credits, manyStories } from './media.ts';

export interface GuideInfo { id: string; name: string; at: LngLat; saved: number; ver: string; n: number; photos: number; bytes: number }
export interface GuideSight extends Sight { credit?: { author: string; license: string; page: string } }
interface GuideRow extends GuideInfo { list: GuideSight[] }
export const GUIDE_SIGHTS = 150;

let dbp: Promise<IDBDatabase> | null = null;
const open = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('atajo-guias', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('guias', { keyPath: 'id' }); r.result.createObjectStore('fotos'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbp = null; no(r.error); };
}));
async function tx<T>(store: 'guias' | 'fotos', mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((ok, no) => { const t = db.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r ? r.result : (undefined as T)); t.onerror = t.onabort = () => no(t.error); });
}

export const guides = signal<GuideInfo[]>([]);
export const guideJob = signal<{ id: string; name: string; done: number; total: number } | null>(null);
const info = ({ list: _, ...g }: GuideRow): GuideInfo => g;
/** La guía de la 2.0.0-RC2 (una sola, en el almacenamiento local) pasa a ser una más. */
async function adoptOld() {
  try {
    const o = JSON.parse(localStorage.getItem('explore-guia') ?? 'null') as { at: LngLat; saved: number; list: Sight[] } | null;
    if (!o) return;
    const list = (Array.isArray(o.list) ? o.list : []).filter((x) => x?.id && x.name && Array.isArray(x.at)).map((x) => ({ ...x, image: undefined }));
    if (list.length && Array.isArray(o.at)) await tx('guias', 'readwrite', (s) => s.put({ id: 'rc2', name: msg('guides.guia_guardada'), at: o.at, saved: o.saved || Date.now(), ver: '', n: list.length, photos: 0, bytes: JSON.stringify(list).length, list } satisfies GuideRow));
    localStorage.removeItem('explore-guia');
  } catch { /* se intenta otra vez la próxima */ }
}
export const loadGuides = () => adoptOld().then(() => tx<GuideRow[]>('guias', 'readonly', (s) => s.getAll())).then((l) => { guides.value = l.map(info).sort((a, b) => b.saved - a.saved); }).catch(() => {});
export const readGuide = (id: string) => tx<GuideRow | undefined>('guias', 'readonly', (s) => s.get(id)).catch(() => undefined);
/** La guía guardada que cubre un punto (a menos de 25 km de su centro). */
export async function guideNear(at: LngLat): Promise<GuideRow | null> {
  if (!guides.value.length) await loadGuides();
  const g = [...guides.value].sort((a, b) => dist(a.at, at) - dist(b.at, at))[0];
  return g && dist(g.at, at) < 25000 ? (await readGuide(g.id)) ?? null : null;
}
const urls = new Map<string, string>();
/** Foto guardada, como dirección que puede enseñar la página. */
export async function photoUrl(key: string): Promise<string | null> {
  const u = urls.get(key);
  if (u) return u;
  const b = await tx<ArrayBuffer | undefined>('fotos', 'readonly', (s) => s.get(key)).catch(() => undefined);
  if (!b) return null;
  const x = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' }));
  urls.set(key, x);
  return x;
}

let ctl: AbortController | null = null;
export const cancelGuide = () => ctl?.abort();
/** Baja los textos y las fotos y guarda la guía. Si se corta, se guarda lo que haya con lo que falte sin foto. */
export async function saveGuide(id: string, name: string, at: LngLat, all: Sight[], ver: string, withPhotos = true): Promise<GuideInfo> {
  ctl?.abort();
  const c = (ctl = new AbortController()), list: GuideSight[] = [...all].sort((a, b) => b.importance - a.importance).slice(0, GUIDE_SIGHTS).map((s) => ({ ...s }));
  const pics = withPhotos ? list.filter((s) => s.image?.file) : [], total = list.length + pics.length;
  guideJob.value = { id, name, done: 0, total };
  const step = (n: number) => { if (guideJob.value) guideJob.value = { ...guideJob.value, done: Math.min(total, n) }; };
  try {
    const texts = await manyStories(list, c.signal, step);
    for (const s of list) if (texts.has(s.id)) s.summary = texts.get(s.id);
    step(list.length);
    const cred = pics.length ? await credits(pics.map((s) => s.image!.file!), c.signal) : new Map();
    let photos = 0, bytes = 0, done = list.length;
    const queue = pics.filter((s) => cred.has(s.image!.file!));
    const worker = async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const file = s.image!.file!, k = cred.get(file)!;
        try {
          const b = await (await request(commonsThumb(file, 500), { timeout: 15000, signal: c.signal })).arrayBuffer();
          await tx('fotos', 'readwrite', (st) => st.put(b, `${id}|${s!.id}`));
          s.credit = { author: k.author, license: k.license, page: k.page };
          photos++; bytes += b.byteLength;
        } catch { if (c.signal.aborted) return; }
        step(++done);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (c.signal.aborted) throw new DOMException('', 'AbortError');
    // Las que no tienen foto guardada se quedan sin ella: sin conexión no se podría enseñar
    const row: GuideRow = { id, name, at, saved: Date.now(), ver, n: list.length, photos, bytes: bytes + list.length * 900, list: list.map((s) => ({ ...s, image: s.credit ? { url: `guia:${id}|${s.id}`, file: s.image?.file } : undefined })) };
    await tx('guias', 'readwrite', (st) => st.put(row));
    await loadGuides();
    return info(row);
  } finally {
    if (guideJob.value?.id === id) guideJob.value = null;
  }
}
export async function deleteGuide(id: string) {
  await tx('guias', 'readwrite', (s) => s.delete(id));
  await tx('fotos', 'readwrite', (s) => s.delete(IDBKeyRange.bound(`${id}|`, `${id}|\uffff`)));
  await loadGuides();
}
