/**
 * Las guías que ya se han visto, enteras, para que volver a una sea ponerla: aunque se haya cerrado la aplicación, no haya cobertura o el teléfono
 * sea modesto. Es lo mismo que se calcularía otra vez con los mismos datos, así que solo se vuelve a hacer cuando hay datos más nuevos.
 */
import type { Happening } from '../api/events.ts';
import type { Sight } from '../api/explore.ts';
import { dist, type LngLat } from '../util/geo.ts';

export interface Seen { k: string; name: string; cc: string; at: LngLat; t: number; ver: string; area: string; list: Sight[]; food: Sight[]; away: Sight[]; events: Happening[]; eventsCredit: string }
/** Cuántas se guardan y durante cuánto tiempo, aunque los datos sean los mismos: los horarios de temporada cambian. */
const MANY = 10, DAYS = 30;

let dbp: Promise<IDBDatabase> | null = null;
const open = () => (dbp ??= new Promise((ok, no) => {
  const r = indexedDB.open('atajo-vistas', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('guias'); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); };
  r.onerror = () => { dbp = null; no(r.error); };
}));
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((ok, no) => { const t = db.transaction('guias', mode), r = f(t.objectStore('guias')); t.oncomplete = () => ok(r ? r.result : (undefined as T)); t.onerror = t.onabort = () => no(t.error); });
}
/** La clave lo dice todo, para encontrar una sin leerlas: hora, clase, país, nombre y punto. */
const keyOf = (s: Pick<Seen, 'k' | 'name' | 'cc' | 'at' | 't'>) => [s.t, s.k, s.cc, s.name, s.at[0].toFixed(4), s.at[1].toFixed(4)].join('|');
const read = (key: string) => { const [t, k, cc, name, x, y] = key.split('|'); return { key, t: +t, k, cc, name, at: [+x, +y] as LngLat }; };
const same = (a: { k: string; cc: string; name: string; at: LngLat }, b: { k: string; cc: string; name: string; at: LngLat }) => a.k === b.k && a.cc === b.cc && a.name === b.name && (a.k === 'country' || dist(a.at, b.at) < 1500);

export async function recall(want: { k: string; cc: string; name: string; at: LngLat }): Promise<Seen | null> {
  const l = ((await tx('readonly', (s) => s.getAllKeys())) as string[]).map(read).filter((x) => same(x, want) && Date.now() - x.t < DAYS * 864e5).sort((a, b) => b.t - a.t)[0];
  return l ? (await tx<Seen | undefined>('readonly', (s) => s.get(l.key))) ?? null : null;
}
export async function remember(s: Seen): Promise<void> {
  const keys = ((await tx('readonly', (o) => o.getAllKeys())) as string[]).map(read).sort((a, b) => b.t - a.t), old = keys.filter((x) => same(x, s)), rest = keys.filter((x) => !same(x, s)).slice(MANY - 1);
  await tx('readwrite', (o) => { for (const x of [...old, ...rest]) o.delete(x.key); o.put(s, keyOf(s)); });
}
export const forgetSeen = () => tx('readwrite', (s) => { s.clear(); }).catch(() => {});
