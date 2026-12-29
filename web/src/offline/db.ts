/** IndexedDB con dos almacenes: `kv` (datos con fecha) y `tiles` (teselas del mapa). */
let dbp: Promise<IDBDatabase> | null = null;

export interface TileRow {
  k: string;
  b: ArrayBuffer;
  /** fecha de descarga */
  t: number;
  /** 1 = pertenece a una zona guardada: no se borra al hacer limpieza */
  p: 0 | 1;
  /** 1 = a medias: sale del mapa de un país y la tesela coge también otro */
  h?: 0 | 1;
}

function open(): Promise<IDBDatabase> {
  return (dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('atajo', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
      r.result.createObjectStore('tiles', { keyPath: 'k' }).createIndex('age', ['p', 't']);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => {
      dbp = null;
      rej(r.error);
    };
  }));
}

export async function tx<T>(store: 'kv' | 'tiles', mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => res(r ? r.result : (undefined as T));
    t.onerror = t.onabort = () => rej(t.error);
  });
}

interface Boxed<T> {
  t: number;
  v: T;
}

export const kvGet = <T>(k: string) => tx<Boxed<T> | undefined>('kv', 'readonly', (s) => s.get(k)).catch(() => undefined);
export const kvSet = <T>(k: string, v: T) =>
  tx('kv', 'readwrite', (s) => s.put({ t: Date.now(), v } satisfies Boxed<T>, k)).catch(() => undefined);

export const kvDel = (k: string) => tx('kv', 'readwrite', (s) => s.delete(k)).catch(() => undefined);

const flying = new Map<string, Promise<unknown>>();

/**
 * Devuelve lo guardado si tiene menos de `ttl`; si no, lo pide. Cuando la red falla se conforma
 * con lo viejo: un radar de la semana pasada es mejor que ninguno.
 */
export async function cached<T>(key: string, ttl: number, get: () => Promise<T>): Promise<{ v: T; t: number; stale: boolean }> {
  const old = await kvGet<T>(key);
  if (old && Date.now() - old.t < ttl) return { ...old, stale: false };
  let p = flying.get(key) as Promise<T> | undefined;
  if (!p) {
    p = get();
    flying.set(key, p);
    p.catch(() => {}).finally(() => flying.delete(key));
  }
  try {
    const v = await p;
    await kvSet(key, v);
    return { v, t: Date.now(), stale: false };
  } catch (e) {
    if (old) return { ...old, stale: true };
    throw e;
  }
}
