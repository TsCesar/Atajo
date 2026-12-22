/**
 * Descargas de mapas sin conexión:
 *  - Paquetes de región (rutas y búsqueda): los descarga la parte nativa (Downloads.java), que sigue
 *    aunque la app pase a segundo plano, reanuda, comprueba el SHA-256 y solo usa wifi si se pide.
 *  - Mapa por partes desde OpenFreeMap: aquí, con 4 peticiones a la vez, 3.000 teselas y 50 MB por
 *    parte como mucho; cada parte la empieza la persona.
 */
import { computed, effect, signal } from '@preact/signals';
import { host, on } from '../native/bridge.ts';
import { netInfo } from './net.ts';
import { settings } from './settings.ts';
import { limit } from './features.ts';
import { installed, refreshRegions } from '../offline/regions.ts';
import { MAX_BYTES, type BBox, type CatalogEntry } from '../offline/catalog.ts';
import { fetchTiles, saveRegion } from '../offline/tiles.ts';

export type JobState = 'queued' | 'downloading' | 'paused' | 'waiting' | 'verifying' | 'done' | 'error' | 'cancelled';
export interface PkgJob { id: string; name: string; state: JobState; done: number; total: number; speed: number; eta: number; error: string; wifiOnly: boolean }

export const pkgJobs = signal<PkgJob[]>([]);
export const lastError = signal('');

function readJobs() {
  if (!host?.downloads) return;
  try {
    pkgJobs.value = JSON.parse(host.downloads());
  } catch { /* nada */ }
}

on('download', (d) => {
  if (typeof d === 'string') {
    lastError.value = d.replace(/^error:/, '');
    return;
  }
  const j = d as PkgJob;
  const rest = pkgJobs.value.filter((x) => x.id !== j.id);
  pkgJobs.value = j.state === 'done' || j.state === 'cancelled' ? rest : [...rest, j];
  if (j.state === 'done') void refreshRegions();
});

/** ¿Se puede descargar otra región? Hoy no hay límite: el registro de funciones decide (ver features.ts). */
export function canAddRegion(): { ok: boolean; why?: string } {
  const max = limit('offline.regions');
  return installed.value.length < max ? { ok: true } : { ok: false, why: `Tu plan permite ${max} ${max === 1 ? 'región' : 'regiones'} sin conexión` };
}

export function startPackage(e: CatalogEntry): string | null {
  if (!host?.download) return 'Las regiones con rutas y búsqueda sin conexión necesitan la app de Android';
  const up = installed.value.some((r) => r.id === e.id);
  if (!up) {
    const c = canAddRegion();
    if (!c.ok) return c.why!;
  }
  const files = Object.entries(e.files).map(([name, f]) => ({ url: e.base + name, name, size: f.size, sha256: f.sha256 }));
  host.download(JSON.stringify({ id: e.id, name: e.name, manifest: { ...e.manifest, files: e.files }, files, wifiOnly: settings.value.offlineWifiOnly }));
  readJobs();
  return null;
}
export const pausePackage = (id: string) => { host?.downloadPause?.(id); readJobs(); };
export const cancelPackage = (id: string) => { host?.downloadCancel?.(id); readJobs(); };

// --- mapa por partes ------------------------------------------------------------------------------------

export interface TileJob {
  key: string;
  name: string;
  part: number;
  parts: number;
  box: BBox | null;
  list: string[];
  state: 'downloading' | 'paused' | 'waiting' | 'done' | 'capped' | 'error';
  done: number;
  total: number;
  bytes: number;
  speed: number;
  eta: number;
  error?: string;
}
export const tileJob = signal<TileJob | null>(null);
let ctl: AbortController | null = null;
const metered = computed(() => netInfo.value.metered || netInfo.value.type === 'cell');

export async function startTiles(job: Omit<TileJob, 'state' | 'done' | 'total' | 'bytes' | 'speed' | 'eta'>) {
  ctl?.abort();
  const c = (ctl = new AbortController());
  const j: TileJob = { ...job, state: 'downloading', done: 0, total: job.list.length, bytes: 0, speed: 0, eta: -1 };
  if (settings.value.offlineWifiOnly && metered.value) {
    tileJob.value = { ...j, state: 'waiting' };
    return;
  }
  tileJob.value = j;
  let mark = Date.now(), markBytes = 0, speed = 0;
  const res = await fetchTiles(job.list, 1, (done, bytes, fresh) => {
    const now = Date.now();
    if (now - mark > 700) {
      const inst = ((fresh - markBytes) * 1000) / (now - mark);
      speed = speed ? speed * 0.7 + inst * 0.3 : inst;
      mark = now;
      markBytes = fresh;
    }
    const left = job.list.length - done;
    const avg = done ? bytes / done : 24000;
    tileJob.value = { ...j, done, bytes, speed, eta: speed > 100 ? Math.round((left * avg) / speed) : -1 };
  }, c.signal, MAX_BYTES);
  if (ctl !== c) return; // otra descarga la ha sustituido
  const cur = tileJob.value ?? j;
  if (c.signal.aborted) {
    tileJob.value = { ...cur, state: cur.state === 'waiting' ? 'waiting' : 'paused', speed: 0 };
    return;
  }
  if (res.capped) {
    tileJob.value = { ...cur, state: 'capped', speed: 0 };
    return;
  }
  if (res.failed > job.list.length * 0.02) {
    tileJob.value = { ...cur, state: 'error', speed: 0, error: `Faltan ${res.failed} de ${job.list.length} teselas: vuelve a intentarlo con conexión (lo ya descargado no se repite)` };
    return;
  }
  if (job.box) await saveRegion({ id: job.key, name: job.parts > 1 ? `${job.name} (parte ${job.part} de ${job.parts})` : job.name, box: job.box, tiles: job.list.length, bytes: res.bytes, t: Date.now() });
  tileJob.value = { ...cur, state: 'done', done: job.list.length, speed: 0, eta: 0 };
}

export function pauseTiles() {
  const j = tileJob.value;
  if (!j || j.state !== 'downloading') return;
  tileJob.value = { ...j, state: 'paused', speed: 0 };
  ctl?.abort();
}
export function resumeTiles() {
  const j = tileJob.value;
  if (j) void startTiles(j);
}
export function cancelTiles() {
  ctl?.abort();
  ctl = null;
  tileJob.value = null;
}

// Solo con wifi: al pasar a datos móviles se espera; al volver la wifi se sigue
effect(() => {
  const m = metered.value, wifiOnly = settings.value.offlineWifiOnly, j = tileJob.peek();
  if (!j) return;
  if (m && wifiOnly && j.state === 'downloading') {
    tileJob.value = { ...j, state: 'waiting', speed: 0 };
    ctl?.abort();
  } else if ((!m || !wifiOnly) && j.state === 'waiting') void startTiles(j);
});

readJobs();
