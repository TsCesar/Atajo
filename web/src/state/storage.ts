/**
 * Lo que ocupa Atajo en el teléfono y cómo liberar lo que se guarda solo para ir más rápido: el mapa ya visto, los lugares ya
 * consultados y las fotos. Las descargas, los viajes, las guías y los sitios de cada uno no se tocan.
 */
import { clearStore, prune } from '../atlas/store.ts';
import { host } from '../native/bridge.ts';
import { tx } from '../offline/db.ts';

export interface Space { /** libre y total del teléfono */ free: number; total: number; /** mapas, carreteras y lugares descargados */ maps: number; /** el resto: lo guardado de paso, las zonas del mapa, las guías y los viajes */ rest: number }
export async function space(): Promise<Space | null> {
  const e = await navigator.storage?.estimate?.().catch(() => null);
  if (host?.storage) try { const s = JSON.parse(host.storage()); if (s.total > 0) return { free: s.free, total: s.total, maps: s.regions ?? 0, rest: (e?.usage ?? 0) + (s.cache ?? 0) }; } catch { /* sin datos del sistema */ }
  return e?.quota ? { free: e.quota - (e.usage ?? 0), total: e.quota, maps: 0, rest: e.usage ?? 0 } : null;
}
const LOOSE = () => IDBKeyRange.bound([0, 0], [0, Infinity]);
/** Vacía lo guardado de paso. Devuelve cuánto se ha liberado, en bytes, o null si el sistema no lo dice. */
export async function freeUp(): Promise<number | null> {
  const before = await space(), places = await prune(() => true, Infinity).catch(() => 0);
  await clearStore().catch(() => {});
  await tx('tiles', 'readwrite', (s) => {
    s.index('age').openKeyCursor(LOOSE()).onsuccess = (e) => { const c = (e.target as IDBRequest<IDBCursor | null>).result; if (c) { s.delete(c.primaryKey); c.continue(); } };
  }).catch(() => {});
  host?.clearCache?.();
  // El sistema tarda un momento en contar lo borrado
  await new Promise((r) => setTimeout(r, 600));
  const after = await space();
  return before && after ? Math.max(places, before.rest - after.rest) : places || null;
}
