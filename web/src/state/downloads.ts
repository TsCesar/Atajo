/**
 * Descargas de mapas sin conexión:
 *  - Paquetes de región (rutas y búsqueda): los descarga la parte nativa (Downloads.java), que sigue
 *    aunque la app pase a segundo plano, reanuda, comprueba el SHA-256 y solo usa wifi si se pide.
 *  - Mapa por partes desde OpenFreeMap: aquí, con 4 peticiones a la vez, 3.000 teselas y 50 MB por
 *    parte como mucho; cada parte la empieza la persona.
 */
import { msg } from '../i18n/index.ts';
import { unit } from '../i18n/units.ts';
import { computed, effect, signal } from '@preact/signals';
import { host, on } from '../native/bridge.ts';
import { netInfo } from './net.ts';
import { settings } from './settings.ts';
import { limit } from './features.ts';
import { healed, installed, refreshRegions } from '../offline/regions.ts';
import { MAX_BYTES, type BBox, type CatalogEntry, type CatalogGroup } from '../offline/catalog.ts';
import { fetchTiles, pinTile, saveRegion } from '../offline/tiles.ts';
import { planBytes, planZones, readTiles } from '../offline/parts.ts';
import { published, type WorldZone } from '../offline/world.ts';

export type JobState = 'queued' | 'downloading' | 'paused' | 'waiting' | 'verifying' | 'done' | 'error' | 'cancelled';
export interface PkgJob { id: string; name: string; state: JobState; done: number; total: number; speed: number; eta: number; error: string; wifiOnly: boolean; /** lo que se bajaba ya no está publicado: hay una versión más nueva */ gone?: boolean; /** la empezó la aplicación para poner algo al día */ auto?: boolean }

export const pkgJobs = signal<PkgJob[]>([]);
/** Por qué se paró: la parte nativa da un código («cortada», «espacio:120») y aquí se dice en el idioma de cada uno. Una frase es de una versión anterior. */
export function whyNot(e: string): string {
  const [k, x] = e.split(':');
  const WHY = { espacio: 'descarga.error_espacio', nueva: 'descarga.error_nueva', cortada: 'descarga.error_cortada', guardar: 'descarga.error_guardar', danada: 'descarga.error_danada', region: 'descarga.error_region', instalar: 'descarga.error_instalar' } as const;
  return k in WHY ? msg(WHY[k as keyof typeof WHY], { mb: +x || 0 }) : e;
}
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
  // Se empezó con unos datos que ya se han renovado: se sigue solo con los nuevos (una vez, para no dar vueltas)
  if (j.gone && !renewed.has(j.id)) void renew(j.id);
});

const renewed = new Set<string>();
/** Sigue una descarga a medias con lo que hay publicado hoy. La parte nativa conserva los ficheros que no han cambiado. */
export async function renew(id: string): Promise<boolean> {
  renewed.add(id);
  const e = await published(id).catch(() => null), j = pkgJobs.value.find((x) => x.id === id);
  if (!e || !j) return false;
  const bytes = Object.values(e.files).reduce((s, f) => s + f.size, 0);
  groupJobs.value = groupJobs.value.map((g) => (g.members.includes(id) ? { ...g, bytes: g.bytes - (g.sizes[id] ?? 0) + bytes, sizes: { ...g.sizes, [id]: bytes } } : g));
  return !startPackage({ ...e, name: j.name });
}
/** Sigue con una descarga parada: con lo que había o, si ya no está publicado, con lo nuevo. */
export function resumePackage(id: string) {
  if (pkgJobs.value.find((j) => j.id === id)?.gone) void renew(id);
  else host?.download?.(JSON.stringify({ id, wifiOnly: settings.value.offlineWifiOnly }));
}

/** Lo que esperaba a una wifi sigue con datos móviles: solo estas descargas, sin tocar el ajuste. */
export function useData(ids: string[]) {
  for (const id of ids) if (pkgJobs.value.some((j) => j.id === id && ['waiting', 'queued'].includes(j.state))) host?.download?.(JSON.stringify({ id, wifiOnly: false }));
  if (tileJob.value?.state === 'waiting') void startTiles({ ...tileJob.value, data: true });
  readJobs();
}

/** ¿Se puede descargar otra región? Hoy no hay límite: el registro de funciones decide (ver features.ts). */
export function canAddRegion(): { ok: boolean; why?: string } {
  const max = limit('offline.regions');
  return installed.value.length < max ? { ok: true } : { ok: false, why: msg('descarga.tu_plan_permite_region_sin_conexion', { max }) };
}

/** Lo que de verdad hay que bajar: los ficheros que no están ya iguales en el teléfono. */
export const needed = (e: CatalogEntry) => { const own = installed.value.find((r) => r.id === e.id)?.files as Record<string, { sha256?: string }> | undefined; return Object.entries(e.files).reduce((s, [n, f]) => s + (own?.[n]?.sha256 && own[n].sha256 === f.sha256 ? 0 : f.size), 0); };
export function startPackage(e: CatalogEntry, o: { wifiOnly?: boolean; /** la empieza la aplicación: sin aviso permanente, y si se sale sigue la próxima vez */ auto?: boolean } = {}): string | null {
  if (!host?.download) return msg('descarga.las_regiones_con_rutas_y_busqueda_sin');
  const up = installed.value.some((r) => r.id === e.id);
  if (!up) {
    const c = canAddRegion();
    if (!c.ok) return c.why!;
  }
  const files = Object.entries(e.files).map(([name, f]) => ({ url: f.url ?? e.base + name, name, size: f.size, sha256: f.sha256, ...(f.off !== undefined ? { off: f.off } : {}), ...(f.idx ? { idx: f.idx } : {}) }));
  host.download(JSON.stringify({ id: e.id, name: e.name, manifest: { ...e.manifest, files: e.files }, files, wifiOnly: o.wifiOnly ?? settings.value.offlineWifiOnly, ...(o.auto ? { auto: true } : {}) }));
  readJobs();
  return null;
}
/** Vuelve a bajar los ficheros dañados de una región instalada: la misma versión u otra más nueva si la hay. */
export function repair(e: CatalogEntry): string | null {
  const why = startPackage(e);
  if (why) return why;
  let seen = false, off = () => {};
  off = effect(() => {
    if (pkgJobs.value.some((j) => j.id === e.id && j.state !== 'done')) seen = true;
    else if (seen) { seen = false; healed(e.id); queueMicrotask(() => off()); }
  });
  return null;
}
export const pausePackage = (id: string) => { host?.downloadPause?.(id); readJobs(); };
export const cancelPackage = (id: string) => { host?.downloadCancel?.(id); readJobs(); };

// --- descargas de una comunidad o de España: una sola operación ------------------------------------------

/**
 * Un grupo son varios paquetes (mapa de la comunidad, rutas y búsqueda de cada provincia y la red
 * principal) que se descargan uno tras otro en la parte nativa, pero se ven y se manejan como una sola
 * descarga: una barra, un tamaño, una velocidad, un tiempo restante y unos botones.
 */
export interface GroupJob { id: string; name: string; members: string[]; bytes: number; sizes: Record<string, number> }
export const groupJobs = signal<GroupJob[]>(loadGroups());
function loadGroups(): GroupJob[] {
  try {
    const l = JSON.parse(localStorage.getItem('descargas-grupos') ?? '[]');
    return Array.isArray(l) ? l.filter((g) => g && typeof g.id === 'string' && Array.isArray(g.members)) : [];
  } catch {
    return [];
  }
}
effect(() => {
  try {
    localStorage.setItem('descargas-grupos', JSON.stringify(groupJobs.value));
  } catch { /* sin espacio */ }
});

/** Espacio libre en el teléfono (bytes) o null si no se sabe. */
export function freeSpace(): number | null {
  if (!host?.storage) return null;
  try {
    return JSON.parse(host.storage()).free ?? null;
  } catch {
    return null;
  }
}

/** Descarga todo lo que falta de un grupo. Devuelve un aviso si no se puede. */
export function startGroup(g: CatalogGroup, entries: CatalogEntry[]): string | null {
  if (!host?.download) return msg('descarga.las_descargas_sin_conexion_necesitan');
  const need = g.members
    .map((id) => entries.find((e) => e.id === id))
    .filter((e): e is CatalogEntry => !!e)
    .filter((e) => { const h = installed.value.find((r) => r.id === e.id); return !h || (h.version ?? '') < (e.version ?? ''); });
  if (!need.length) return msg('descarga.ya_esta_descargada_y_al_dia', { nombre: g.name });
  const sizes = Object.fromEntries(need.map((e) => [e.id, needed(e)]));
  const bytes = Object.values(sizes).reduce((a, b) => a + b, 0), room = need.reduce((s, e) => s + Object.values(e.files).reduce((n, f) => n + f.size, 0), 0);
  const free = freeSpace();
  // Se deja un margen: la instalación se hace por partes, lo que no cambia se copia y el sistema necesita sitio
  if (free !== null && free < room * 1.05 + 300e6) return msg('descarga.hace_falta_libres_y_en_el_telefono', { tam: fmtBytes(room), tam2: fmtBytes(free) });
  for (const e of need) {
    const why = startPackage(e);
    if (why) return why;
  }
  groupJobs.value = [...groupJobs.value.filter((x) => x.id !== g.id), { id: g.id, name: g.name, members: need.map((e) => e.id), bytes, sizes }];
  return null;
}

export interface GroupState { state: JobState; done: number; total: number; speed: number; eta: number; error: string; finished: number; parts: number }

/** Estado conjunto de un grupo a partir de sus paquetes. */
export function groupState(g: GroupJob, jobs = pkgJobs.value, have = installed.value): GroupState {
  let done = 0, speed = 0, finished = 0, error = '';
  const states = new Set<JobState>();
  for (const id of g.members) {
    const j = jobs.find((x) => x.id === id);
    if (j) {
      done += Math.min(j.done, g.sizes[id] ?? j.done);
      speed += j.state === 'downloading' ? j.speed : 0;
      states.add(j.state);
      if (j.error) error = whyNot(j.error);
    } else if (have.some((r) => r.id === id)) {
      done += g.sizes[id] ?? 0;
      finished++;
    } else states.add('cancelled');
  }
  const total = g.bytes;
  const state: JobState = finished === g.members.length ? 'done' : states.has('downloading') ? 'downloading' : states.has('verifying') ? 'verifying' : states.has('error') ? 'error' : states.has('waiting') ? 'waiting' : states.has('queued') ? 'queued' : states.has('paused') ? 'paused' : 'cancelled';
  return { state, done, total, speed, eta: speed > 1000 ? Math.round((total - done) / speed) : -1, error, finished, parts: g.members.length };
}

export function pauseGroup(g: GroupJob) {
  for (const id of g.members) if (pkgJobs.value.some((j) => j.id === id && j.state !== 'paused')) host?.downloadPause?.(id);
  readJobs();
}
export function resumeGroup(g: GroupJob) {
  for (const id of g.members) if (pkgJobs.value.some((j) => j.id === id && (j.state === 'paused' || j.state === 'error'))) resumePackage(id);
  readJobs();
}
export function cancelGroup(g: GroupJob) {
  for (const id of g.members) if (pkgJobs.value.some((j) => j.id === id)) host?.downloadCancel?.(id);
  groupJobs.value = groupJobs.value.filter((x) => x.id !== g.id);
  readJobs();
}
/** Quita de la lista un grupo ya terminado. */
export const dismissGroup = (id: string) => (groupJobs.value = groupJobs.value.filter((x) => x.id !== id));

const fmtBytes = (b: number) => (b >= 1e9 ? unit(b / 1e9, 'gigabyte', 1) : unit(Math.round(b / 1e6), 'megabyte'));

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
  /** trozo de mapas publicados: de qué zonas salen las teselas (sin esto, del servidor de teselas) */
  from?: { base: string; zone: WorldZone }[];
  /** grupo que se descarga a la vez y forma parte de lo mismo: las rutas y la búsqueda de un municipio */
  with?: string;
  /** ha pedido bajarlo con datos móviles aunque el ajuste diga que solo con wifi */
  data?: boolean;
}
/** La descarga de un municipio o de un corredor son dos cosas por dentro (su mapa y las rutas de su zona) y una sola por fuera. */
export function comboState(j: TileJob, g: GroupJob): GroupState {
  const s = groupState(g), t = j.state === 'capped' ? 'error' : j.state, order: JobState[] = ['downloading', 'verifying', 'error', 'waiting', 'queued', 'paused', 'cancelled', 'done'], state = order.find((x) => x === t || x === s.state)!, speed = j.speed + s.speed, total = j.total + s.total, done = j.done + s.done;
  return { state, done, total, speed, eta: speed > 1000 ? Math.round((total - done) / speed) : -1, error: j.error ?? s.error, finished: s.finished, parts: s.parts + 1 };
}
export const pauseCombo = (g: GroupJob) => { pauseTiles(); pauseGroup(g); };
export const resumeCombo = (g: GroupJob) => { if (['paused', 'error', 'capped'].includes(tileJob.value?.state ?? '')) resumeTiles(); resumeGroup(g); };
export const cancelCombo = (g: GroupJob) => { cancelTiles(); cancelGroup(g); };
export const tileJob = signal<TileJob | null>(null);
let ctl: AbortController | null = null;
export const metered = computed(() => netInfo.value.metered || netInfo.value.type === 'cell');

export async function startTiles(job: Omit<TileJob, 'state' | 'done' | 'total' | 'bytes' | 'speed' | 'eta'>) {
  ctl?.abort();
  const c = (ctl = new AbortController());
  const j: TileJob = { ...job, state: 'downloading', done: 0, total: job.list.length, bytes: 0, speed: 0, eta: -1 };
  if (settings.value.offlineWifiOnly && metered.value && !job.data) {
    tileJob.value = { ...j, state: 'waiting' };
    return;
  }
  tileJob.value = j;
  if (job.from?.length) return partJob(j, c);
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
    tileJob.value = { ...cur, state: 'error', speed: 0, error: msg('descarga.faltan_de_teselas_vuelve_a_intentarlo', { n: res.failed, n2: job.list.length }) };
    return;
  }
  if (job.box) await saveRegion({ id: job.key, name: job.parts > 1 ? msg('descarga.parte_de', { nombre: job.name, parte: job.part, partes: job.parts }) : job.name, box: job.box, tiles: job.list.length, bytes: res.bytes, t: Date.now() });
  tileJob.value = { ...cur, state: 'done', done: job.list.length, speed: 0, eta: 0 };
}

/** Municipio, zona visible o corredor de una ruta, leídos de los mapas publicados: sin tope de teselas ni partes. */
async function partJob(j: TileJob, c: AbortController) {
  const done0 = { n: 0, bytes: 0 };
  let total = 0, failed = 0, mark = Date.now(), markBytes = 0, speed = 0;
  try {
    const { parts: plans, half } = await planZones(j.from!, j.list, c.signal);
    total = plans.reduce((s, p) => s + planBytes(p.plan), 0);
    if (c.signal.aborted) throw new Error('parada');
    const count = plans.reduce((s, p) => s + p.plan.length - p.more.size, 0);
    tileJob.value = { ...j, total: total || 1, bytes: 0 };
    for (const p of plans) {
      const base = done0.bytes;
      const r = await readTiles(p.z, p.plan, (k, b) => pinTile(k, b, p.more.has(k), half.has(k)), (_n, b) => {
        done0.bytes = base + b;
        const now = Date.now();
        if (now - mark > 600) { const inst = ((done0.bytes - markBytes) * 1000) / (now - mark); speed = speed ? speed * 0.7 + inst * 0.3 : inst; mark = now; markBytes = done0.bytes; }
        if (ctl === c) tileJob.value = { ...j, total: total || 1, done: done0.bytes, bytes: done0.bytes, speed, eta: speed > 100 ? Math.round((total - done0.bytes) / speed) : -1 };
      }, c.signal);
      failed += r.failed;
      if (c.signal.aborted) throw new Error('parada');
    }
    if (ctl !== c) return;
    if (failed) { tileJob.value = { ...tileJob.value!, state: 'error', speed: 0, error: msg('descarga.falta_una_parte_del_mapa_vuelve_a') }; return; }
    const box = j.box ?? ([180, 90, -180, -90] as BBox);
    await saveRegion({ id: j.key, name: j.name, box, tiles: count, bytes: total, t: Date.now(), ver: j.from![0].zone.v }, plans.flatMap((p) => p.plan.filter((t) => !p.more.has(t.key)).map((t) => t.key)));
    tileJob.value = { ...j, state: 'done', total, done: total, bytes: total, speed: 0, eta: 0 };
  } catch {
    if (ctl !== c) return;
    const cur = tileJob.value ?? j;
    tileJob.value = c.signal.aborted ? { ...cur, state: cur.state === 'waiting' ? 'waiting' : 'paused', speed: 0 } : { ...cur, state: 'error', speed: 0, error: msg('descarga.no_se_ha_podido_descargar_comprueba_la') };
  }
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

// --- cómo se enseña ---------------------------------------------------------------------------------------------

/** Una descarga tal como la ve la persona: un país, una región, un municipio o unos lugares, aunque por dentro sean varios ficheros. */
export interface Download {
  key: string;
  name: string;
  state: JobState | 'capped';
  /** bytes; en el mapa por partes del servidor de teselas, teselas, y lo bajado va en `bytes` */
  done: number;
  total: number;
  bytes?: number;
  speed: number;
  eta: number;
  error: string;
  ids: string[];
  /** lo que lleva dentro y cómo va cada cosa, 0-1 */
  parts: { id: string; name: string; state: JobState; frac: number }[];
  pause: () => void;
  resume: () => void;
  cancel: () => void;
  dismiss: () => void;
}
const partsOf = (g: GroupJob): Download['parts'] => g.members.map((id) => {
  const j = pkgJobs.value.find((x) => x.id === id), own = installed.value.find((r) => r.id === id);
  return { id, name: j?.name ?? own?.name ?? id, state: j ? j.state : own ? 'done' : 'cancelled', frac: j ? (j.total ? Math.min(1, j.done / j.total) : 0) : own ? 1 : 0 };
});
export const downloads = computed<Download[]>(() => {
  const t = tileJob.value, out: Download[] = [];
  for (const g of groupJobs.value) {
    if (t?.with === g.id) {
      const s = comboState(t, g), map = { id: t.key, name: msg('descarga.mapa_de', { nombre: t.name }), state: (t.state === 'capped' ? 'error' : t.state) as JobState, frac: t.total ? t.done / t.total : 0 };
      out.push({ key: g.id, ...s, name: t.name, ids: g.members, parts: [map, ...partsOf(g)], pause: () => pauseCombo(g), resume: () => resumeCombo(g), cancel: () => cancelCombo(g), dismiss: () => { cancelTiles(); dismissGroup(g.id); } });
    } else out.push({ key: g.id, ...groupState(g), name: g.name, ids: g.members, parts: g.members.length > 1 ? partsOf(g) : [], pause: () => pauseGroup(g), resume: () => resumeGroup(g), cancel: () => cancelGroup(g), dismiss: () => dismissGroup(g.id) });
  }
  for (const j of pkgJobs.value) if (!groupJobs.value.some((g) => g.members.includes(j.id))) out.push({ key: j.id, name: j.name, state: j.state, done: j.done, total: j.total, speed: j.speed, eta: j.eta, error: whyNot(j.error), ids: [j.id], parts: [], pause: () => pausePackage(j.id), resume: () => resumePackage(j.id), cancel: () => cancelPackage(j.id), dismiss: () => {} });
  if (t && !groupJobs.value.some((g) => g.id === t.with)) out.push({ key: t.key, name: t.parts > 1 ? msg('descarga.mapa_de_parte_de', { nombre: t.name, parte: t.part, partes: t.parts }) : msg('descarga.mapa_de', { nombre: t.name }), state: t.state, done: t.done, total: t.total, ...(t.from?.length ? {} : { bytes: t.bytes }), speed: t.speed, eta: t.eta, error: t.error ?? '', ids: [], parts: [], pause: pauseTiles, resume: resumeTiles, cancel: cancelTiles, dismiss: cancelTiles });
  return out;
});
export const going = (d: Pick<Download, 'state'>) => ['downloading', 'queued', 'waiting', 'verifying'].includes(d.state);

// Solo con wifi: al pasar a datos móviles se espera; al volver la wifi se sigue
effect(() => {
  const m = metered.value, wifiOnly = settings.value.offlineWifiOnly, j = tileJob.peek();
  if (!j) return;
  if (m && wifiOnly && !j.data && j.state === 'downloading') {
    tileJob.value = { ...j, state: 'waiting', speed: 0 };
    ctl?.abort();
  } else if ((!m || !wifiOnly) && j.state === 'waiting') void startTiles(j);
});

readJobs();
