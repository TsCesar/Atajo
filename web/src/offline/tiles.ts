import { addProtocol } from 'maplibre-gl';
import { getJson, HttpError, request } from '../api/http.ts';
import { host } from '../native/bridge.ts';
import type { BBox, LngLat } from '../util/geo.ts';
import { kvGet, kvSet, tx, type TileRow } from './db.ts';
import { conn, onReconnect } from '../state/net.ts';
import { joinTiles } from './mvt.ts';
import { covered, regionTile } from './pmtiles.ts';
import { installed } from './regions.ts';

/**
 * Teselas del mapa con copia local. Todo lo que se ve queda guardado, así que un sitio por el que
 * ya se ha pasado se ve sin cobertura; las zonas descargadas a mano no caducan.
 */
const HOST = 'https://tiles.openfreemap.org';
const DAY = 864e5;
const KEEP = 9000; // teselas sueltas: unos 250 MB

let template = '';
let resolving: Promise<string> | null = null;

/** OpenFreeMap publica el mapa cada semana con una URL distinta. */
async function tileUrl(): Promise<string> {
  if (template) return template;
  return (resolving ??= (async () => {
    const saved = await kvGet<string>('ofm:url');
    if (saved && Date.now() - saved.t < 3 * DAY) return (template = saved.v);
    try {
      return await resolve();
    } catch (e) {
      if (saved) return (template = saved.v);
      throw e;
    } finally {
      resolving = null;
    }
  })());
}

async function resolve(): Promise<string> {
  const j = await getJson(`${HOST}/planet`, { timeout: 12000 });
  kvSet('ofm:url', j.tiles[0]);
  return (template = j.tiles[0]);
}

let checked = 0;
let checking: Promise<boolean> | null = null;
/** Un 404 suele ser que la versión de la semana pasada ya no está. Dice si hay otra nueva; las teselas que fallan a la vez esperan la misma respuesta. */
function newer(): Promise<boolean> {
  if (checking) return checking;
  if (Date.now() - checked < 10 * 60e3) return Promise.resolve(false);
  checked = Date.now();
  const old = template;
  return (checking = resolve().then((t) => t !== old, () => false).finally(() => (checking = null)));
}

const read = (k: string) => tx<TileRow | undefined>('tiles', 'readonly', (s) => s.get(k)).catch(() => undefined);
const EMPTY = new ArrayBuffer(0);

async function download(k: string, pin: 0 | 1, signal?: AbortSignal): Promise<ArrayBuffer> {
  const [z, x, y] = k.split('/');
  const used = await tileUrl();
  const url = used.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  // El servidor permite CORS: se pide directamente, sin pasar por la parte nativa. Sin cobertura, una petición a medias puede no acabar nunca:
  // a los veinte segundos se deja y se vuelve a pedir
  const cut = new AbortController(), stop = () => cut.abort(), timer = setTimeout(stop, 20000);
  signal?.addEventListener('abort', stop, { once: true });
  if (signal?.aborted) stop();
  let b: ArrayBuffer;
  try {
    let r: Response;
    try {
      r = await fetch(url, { signal: cut.signal });
    } catch (e) {
      if (cut.signal.aborted) throw e;
      if (!host || !navigator.onLine) throw new HttpError('offline');
      r = await request(url, { signal: cut.signal });
    }
    if (r.status === 404) {
      if (used !== template || (await newer())) return download(k, pin, signal);
      return EMPTY; // sin guardar: puede ser un fallo pasajero
    }
    if (!r.ok) throw new HttpError('http', r.status);
    b = r.status === 204 ? EMPTY : await r.arrayBuffer();
  } catch (e) {
    throw cut.signal.aborted && !signal?.aborted ? new HttpError('timeout') : e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
  }
  tx('tiles', 'readwrite', (s) => s.put({ k, b, t: Date.now(), p: pin } satisfies TileRow)).catch(() => {});
  if (++fresh % 400 === 0) prune();
  return b;
}
let fresh = 0;

async function prune() {
  const n = await tx<number>('tiles', 'readonly', (s) => s.index('age').count(IDBKeyRange.bound([0, 0], [0, Infinity]))).catch(() => 0);
  let extra = n - KEEP;
  if (extra <= 0) return;
  extra += 800;
  await tx('tiles', 'readwrite', (s) => {
    s.index('age').openKeyCursor(IDBKeyRange.bound([0, 0], [0, Infinity])).onsuccess = (e) => {
      const c = (e.target as IDBRequest<IDBCursor | null>).result;
      if (!c || extra-- <= 0) return;
      s.delete(c.primaryKey);
      c.continue();
    };
  }).catch(() => {});
}

export interface TileId { z: number; x: number; y: number }
const idOf = (k: string): TileId => { const [z, x, y] = k.split('/').map(Number); return { z, x, y }; };
/** Teselas enseñadas a medias (falta el país de al lado) o viejas, y cuándo se pidió la buena. */
const halves = new Map<string, number>();
let again: (l: TileId[]) => void = () => {};
/** Se ha enseñado lo que había. Con conexión se pide la tesela entera y al día, y se cambia en el mapa. */
function complete(k: string, pin: 0 | 1) {
  const asked = halves.get(k) ?? 0;
  if (halves.size > 400) halves.clear();
  if (conn.peek() === 'offline') return void halves.set(k, 0);
  if (Date.now() - asked < 60e3) return;
  halves.set(k, Date.now());
  // La hora se queda puesta: si no se pudiera guardar, volver a pedirla no se repite sin fin
  download(k, pin).then((b) => { if (b.byteLength) again([idOf(k)]); }, () => { halves.set(k, 0); });
}

/**
 * Teselas que no han podido llegar. El mapa no las vuelve a pedir mientras sigan a la vista: al recuperar la cobertura quedaba en blanco justo
 * donde estás hasta salir de ahí. Se piden al volver la conexión, en cuanto llega cualquier otra o pasado un rato.
 */
const lost = new Set<string>();
let retry = 0, tries = 0;
const askLost = () => { clearTimeout(retry); retry = 0; if (!lost.size || conn.peek() === 'offline') return; const l = [...lost].map(idOf); lost.clear(); again(l); };
function missed(k: string) {
  if (lost.size > 200) lost.clear();
  lost.add(k);
  if (!retry) retry = window.setTimeout(askLost, Math.min(120e3, 10e3 * 2 ** tries++));
}
function arrived(k: string) {
  tries = 0; lost.delete(k);
  if (lost.size) { clearTimeout(retry); retry = window.setTimeout(askLost, 400); }
}

/** El mapa se queda con los datos que recibe y los vacía aquí: se le da una copia, porque también se guardan. Con la tesela vacía, que es siempre la misma, fallaban todas menos la primera. */
const give = (b: ArrayBuffer) => ({ data: b.slice(0) });
/** `refresh`: volver a pedir esas teselas del mapa que se está viendo. */
export function installProtocols(refresh: (l: TileId[]) => void = () => {}) {
  again = refresh;
  onReconnect.add(() => { const l = [...halves].filter(([, t]) => !t).map(([k]) => idOf(k)); if (l.length) again(l); askLost(); });
  addProtocol('ofm', async (q, ctl) => {
    const k = q.url.slice(6);
    // Primero el mapa de las regiones descargadas (PMTiles): no gasta datos y no caduca
    const { z, x, y } = idOf(k), own = Number.isFinite(z) ? await regionTile(installed.peek(), z, x, y, ctl.signal).catch(() => null) : null;
    if (own?.whole) return give(own.b);
    const old = await read(k);
    if (old && !old.h && Date.now() - old.t < 21 * DAY) return give(old.b);
    // Lo de hace semanas, o lo descargado de un solo país (en la frontera, o de lejos, deja en blanco al de al lado), se enseña ya y se cambia por detrás:
    // con poca cobertura, esperar a la red dejaba el mapa en blanco teniéndolo guardado
    if (own || old) { complete(k, old?.p ?? 0); return give(old && !old.h ? old.b : own?.b ?? old!.b); }
    try {
      const b = await download(k, 0, ctl.signal);
      arrived(k);
      return give(b);
    } catch (e) {
      if (!ctl.signal.aborted) missed(k);
      throw e;
    }
  });

  // Rótulos: los caracteres latinos van dentro de la app; el resto se pide y se guarda
  addProtocol('glyphs', async (q) => {
    const [stack, range] = q.url.slice(9).split('/');
    const font = stack.split(',')[0];
    if (/^(0|256|8192|8448)-/.test(range)) return { data: await (await fetch(`glyphs/${font}/${range}.pbf`)).arrayBuffer() };
    const key = `glyph:${range}`, old = await kvGet<ArrayBuffer>(key);
    if (old) return give(old.v);
    // Mientras no llegan, la tesela entera espera sin dibujarse. Sin red, o si tardan, el mapa pinta esas letras con las del teléfono; lo que llegue tarde queda guardado
    if (conn.peek() === 'offline') throw new HttpError('offline');
    const get = fetch(`${HOST}/fonts/Noto Sans Regular/${range}.pbf`).then(async (r) => { if (!r.ok) throw new HttpError('http', r.status); const b = await r.arrayBuffer(); kvSet(key, b); return b; });
    return give(await Promise.race([get, new Promise<never>((_, no) => setTimeout(() => no(new HttpError('timeout')), 4000))]));
  });

  // Ortofoto, relieve y tráfico: por la parte nativa, porque no todos permiten CORS
  addProtocol('net', async (q, ctl) => ({ data: await (await request('https://' + q.url.slice(6), { signal: ctl.signal, timeout: 20000 })).arrayBuffer() }));
}

// --- zonas y rutas sin conexión --------------------------------------------------------------------

export interface Region {
  id: string;
  name: string;
  box: BBox;
  tiles: number;
  bytes: number;
  t: number;
  /** la lista de teselas va aparte (corredores y trozos de zonas publicadas) */
  keys?: boolean;
  /** versión de los datos si sale de un mapa publicado */
  ver?: string;
}
/** Guarda una tesela protegida de la limpieza. `more`: se junta con la que ya se ha guardado del país de al lado; `half`: aún falta el de otro. */
export async function pinTile(k: string, b: ArrayBuffer, more = false, half = false) {
  const old = more ? await read(k) : undefined, all = old ? joinTiles([old.b, b]) : b;
  await tx('tiles', 'readwrite', (s) => s.put({ k, b: all, t: Date.now(), p: 1, ...(half ? { h: 1 } : {}) } satisfies TileRow));
}

const tx1 = (lng: number, z: number) => Math.floor(((lng + 180) / 360) * 2 ** z);
const ty1 = (lat: number, z: number) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return Math.floor((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z);
};

export function tilesIn(b: BBox): string[] {
  const out: string[] = [];
  for (let z = 4; z <= 14; z++)
    for (let x = tx1(b[0], z); x <= tx1(b[2], z); x++) for (let y = ty1(b[3], z); y <= ty1(b[1], z); y++) out.push(`${z}/${x}/${y}`);
  return out;
}

/** Teselas a lo largo de una ruta: la propia calle y un poco a los lados. */
export function tilesAlong(coords: LngLat[]): string[] {
  const out = new Set<string>();
  for (const [lng, lat] of coords)
    for (const z of [14, 13, 12, 10, 8]) {
      const x = ((lng + 180) / 360) * 2 ** z, s = Math.sin((lat * Math.PI) / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z;
      for (const dx of [-0.35, 0.35]) for (const dy of [-0.35, 0.35]) out.add(`${z}/${Math.floor(x + dx)}/${Math.floor(y + dy)}`);
    }
  return [...out];
}

/**
 * Descarga una lista de teselas. `pin` las protege de la limpieza automática.
 * Condiciones de OpenFreeMap para descargas sin conexión: 4 peticiones a la vez como mucho y 50 MB
 * por descarga (`maxBytes`); al llegar al tope se para y `capped` lo indica.
 */
export async function fetchTiles(list: string[], pin: 0 | 1, onProgress?: (done: number, bytes: number, fresh: number) => void, signal?: AbortSignal, maxBytes = Infinity): Promise<{ ok: number; failed: number; bytes: number; fresh: number; capped: boolean }> {
  let i = 0, ok = 0, failed = 0, bytes = 0, row = 0, fresh = 0;
  const run = async () => {
    while (i < list.length && !signal?.aborted && row < 12 && fresh < maxBytes) {
      const k = list[i++], t = idOf(k);
      // Lo que ya está en un mapa descargado no se vuelve a bajar al empezar una ruta
      if (!pin && covered(installed.peek(), t.z, t.x, t.y)) { ok++; continue; }
      try {
        const old = await read(k);
        if (old && !old.h && Date.now() - old.t < 21 * DAY) {
          if (pin && !old.p) await tx('tiles', 'readwrite', (s) => s.put({ ...old, p: 1 }));
          bytes += old.b.byteLength;
        } else {
          const n = (await download(k, pin, signal)).byteLength;
          bytes += n;
          fresh += n;
        }
        ok++;
        row = 0;
      } catch {
        failed++;
        row++; // muchos fallos seguidos = no hay red: se deja
      }
      onProgress?.(ok + failed, bytes, fresh);
    }
  };
  await Promise.all(Array.from({ length: 4 }, run));
  return { ok, failed: failed + (list.length - i), bytes, fresh, capped: fresh >= maxBytes && i < list.length };
}

export const regions = async () => (await kvGet<Region[]>('regions'))?.v ?? [];

export async function saveRegion(r: Region, keys?: string[]) {
  if (keys) await kvSet(`zona:${r.id}`, keys);
  await kvSet('regions', [...(await regions()).filter((x) => x.id !== r.id), { ...r, ...(keys ? { keys: true } : {}) }]);
}
const keysOf = async (r: Region) => (r.keys ? (await kvGet<string[]>(`zona:${r.id}`))?.v ?? [] : tilesIn(r.box));

export async function deleteRegion(id: string) {
  const all = await regions(), gone = all.find((r) => r.id === id), rest = all.filter((r) => r.id !== id);
  await kvSet('regions', rest);
  if (!gone) return;
  const keep = new Set((await Promise.all(rest.map(keysOf))).flat());
  const drop = (await keysOf(gone)).filter((k) => !keep.has(k));
  if (gone.keys) await tx('kv', 'readwrite', (s) => s.delete(`zona:${id}`)).catch(() => {});
  await tx('tiles', 'readwrite', (s) => {
    for (const k of drop) s.delete(k);
  });
}
