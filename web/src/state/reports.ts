import { signal } from '@preact/signals';
import type { Hazard, HazardKind } from '../types.ts';
import type { BBox, LngLat } from '../util/geo.ts';
import { getJson, request } from '../api/http.ts';
import { kvGet, kvSet } from '../offline/db.ts';
import { settings } from './settings.ts';

/**
 * Avisos de conductores, al estilo de Waze. Sin servidor se quedan en el teléfono; con uno propio
 * (carpeta server/ del proyecto) se comparten con todos los que lo usen.
 */
export interface ReportKind {
  kind: HazardKind;
  label: string;
  /** minutos que dura si nadie lo confirma */
  ttl: number;
}
export const REPORTS: ReportKind[] = [
  { kind: 'radar', label: 'Radar móvil', ttl: 120 },
  { kind: 'police', label: 'Control policial', ttl: 60 },
  { kind: 'accident', label: 'Accidente', ttl: 90 },
  { kind: 'jam', label: 'Atasco', ttl: 45 },
  { kind: 'object', label: 'Peligro en la vía', ttl: 180 },
  { kind: 'closed', label: 'Calle cortada', ttl: 720 },
];

interface Row {
  id: string;
  kind: HazardKind;
  lng: number;
  lat: number;
  t: number;
  mine?: boolean;
  votes?: number;
}

let own: Row[] = [];
let shared: Row[] = [];
export const reports = signal<Hazard[]>([]);

const ttl = (k: HazardKind) => (REPORTS.find((r) => r.kind === k)?.ttl ?? 60) * 60e3;
const alive = (r: Row) => Date.now() - r.t < ttl(r.kind) * (1 + Math.min(3, r.votes ?? 0) * 0.5);

function publish() {
  own = own.filter(alive);
  const ids = new Set(own.map((r) => r.id));
  const all = [...own, ...shared.filter((r) => alive(r) && !ids.has(r.id))];
  reports.value = all.map((r) => ({
    id: `rep:${r.id}`, kind: r.kind, at: [r.lng, r.lat], label: REPORTS.find((x) => x.kind === r.kind)?.label ?? 'Aviso', since: r.t, src: r.mine ? 'user' : 'shared', mine: r.mine, votes: r.votes,
  }));
}

export async function loadReports() {
  own = (await kvGet<Row[]>('reports'))?.v ?? [];
  publish();
}

const base = () => settings.value.server.trim().replace(/\/+$/, '');

/** Número al azar de esta instalación: el servidor lo usa para que solo tú puedas borrar tus avisos. */
async function key(): Promise<string> {
  const k = (await kvGet<string>('install'))?.v ?? crypto.randomUUID();
  kvSet('install', k);
  return k;
}
async function send(method: string, path: string, body?: object) {
  if (!base()) return;
  try {
    await request(base() + path, { method, headers: { 'Content-Type': 'application/json', 'X-Atajo-Key': await key() }, body: body && JSON.stringify(body) });
  } catch { /* servidor apagado: el aviso se queda en el teléfono */ }
}

export function report(kind: HazardKind, at: LngLat): string {
  const r: Row = { id: crypto.randomUUID().replace(/-/g, '').slice(0, 14), kind, lng: +at[0].toFixed(5), lat: +at[1].toFixed(5), t: Date.now(), mine: true };
  own = [r, ...own];
  publish();
  kvSet('reports', own);
  send('POST', '/reports', { id: r.id, kind, lng: r.lng, lat: r.lat });
  return r.id;
}

export function removeReport(id: string) {
  id = id.replace(/^rep:/, '');
  const was = own.length;
  own = own.filter((r) => r.id !== id);
  shared = shared.filter((r) => r.id !== id);
  publish();
  if (own.length !== was) kvSet('reports', own);
  send('DELETE', `/reports/${id}`);
}

/** "¿Sigue ahí?" */
export function vote(id: string, still: boolean) {
  id = id.replace(/^rep:/, '');
  send('POST', `/reports/${id}/vote`, { still });
  if (!still) {
    own = own.filter((r) => r.id !== id);
    shared = shared.filter((r) => r.id !== id);
    kvSet('reports', own);
  } else for (const r of [...own, ...shared]) if (r.id === id) r.votes = (r.votes ?? 0) + 1;
  publish();
}

/**
 * Lo que manda un servidor de avisos no es de fiar: solo pasan avisos con identificador, tipo
 * conocido, coordenadas y fecha válidas, y como mucho 500.
 */
export function validRows(x: unknown): Row[] {
  if (!Array.isArray(x)) return [];
  const kinds = new Set(REPORTS.map((r) => r.kind as string));
  const out: Row[] = [];
  for (const r of x.slice(0, 500) as any[]) {
    if (!r || typeof r !== 'object') continue;
    const lat = Number(r.lat), lng = Number(r.lng), t = Number(r.t), votes = Number(r.votes ?? 0);
    if (typeof r.id !== 'string' || !/^[a-z0-9]{6,20}$/.test(r.id) || !kinds.has(r.kind)) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 85 || Math.abs(lng) > 180 || !Number.isFinite(t)) continue;
    out.push({ id: r.id, kind: r.kind, lat, lng, t: Math.min(t, Date.now()), votes: Number.isFinite(votes) ? Math.max(0, Math.min(99, Math.round(votes))) : 0 } as Row);
  }
  return out;
}

export async function syncReports(b: BBox) {
  if (!base()) return;
  try {
    shared = validRows(await getJson<unknown>(`${base()}/reports?bbox=${b.map((x) => x.toFixed(3)).join()}`, { timeout: 8000 }));
    publish();
  } catch {
    /* servidor apagado: siguen los propios */
  }
}
