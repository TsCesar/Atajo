/** Trozos de paquetes de lugares guardados en el teléfono (IndexedDB aparte de la de mapas), con tope de espacio. */
const NAME = 'atajo-lugares', MAX = 90e6;
let dbp: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  return (dbp ??= new Promise((res) => {
    if (typeof indexedDB === 'undefined') return res(null);
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('b').createIndex('t', 't');
    r.onsuccess = () => res(r.result);
    // Sin almacenamiento (modo privado, disco lleno) se sigue leyendo de la red
    r.onerror = () => { dbp = null; res(null); };
  }));
}
interface Row { b: ArrayBuffer; t: number }
export async function getMany(keys: string[]): Promise<(Uint8Array | null)[]> {
  const db = await open();
  if (!db || !keys.length) return keys.map(() => null);
  return new Promise((res) => {
    const out: (Uint8Array | null)[] = keys.map(() => null), t = db.transaction('b', 'readonly'), s = t.objectStore('b');
    keys.forEach((k, i) => { const r = s.get(k); r.onsuccess = () => { const v = r.result as Row | undefined; if (v) out[i] = new Uint8Array(v.b); }; });
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => res(out);
  });
}
export async function putMany(l: [string, Uint8Array][]): Promise<void> {
  const db = await open();
  if (!db) return;
  return new Promise((res) => {
    const t = db.transaction('b', 'readwrite'), s = t.objectStore('b'), now = Date.now();
    for (const [k, b] of l) s.put({ b: b.slice().buffer as ArrayBuffer, t: now } satisfies Row, k);
    t.oncomplete = t.onerror = t.onabort = () => res();
  });
}
/** Borra las versiones que ya no se usan y, si se pasa del tope, lo más antiguo. La clave acaba en «:bytes». */
export async function prune(keep: (key: string) => boolean, max = MAX): Promise<number> {
  const db = await open();
  if (!db) return 0;
  return new Promise((res) => {
    const keys: { k: string; n: number }[] = [], t = db.transaction('b', 'readwrite'), s = t.objectStore('b');
    const c = s.index('t').openKeyCursor();
    let total = 0;
    c.onsuccess = () => {
      const cur = c.result;
      if (cur) { const k = String(cur.primaryKey), n = Number(k.slice(k.lastIndexOf(':') + 1)) || 0; keys.push({ k, n }); total += n; cur.continue(); return; }
      for (const x of keys) if (!keep(x.k)) { s.delete(x.k); total -= x.n; }
      for (const x of keys) { if (total <= max) break; if (keep(x.k)) { s.delete(x.k); total -= x.n; } }
    };
    t.oncomplete = () => res(total);
    t.onerror = t.onabort = () => res(total);
  });
}
export async function clearStore(): Promise<void> {
  const db = await open();
  if (db) await new Promise<void>((res) => { const t = db.transaction('b', 'readwrite'); t.objectStore('b').clear(); t.oncomplete = t.onerror = t.onabort = () => res(); });
}
