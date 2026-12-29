import { msg } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import type { Hazard, HazardKind } from '../types.ts';
import type { BBox, LngLat } from '../util/geo.ts';
import { getJson, request } from '../api/http.ts';
import { bannedHere } from '../nav/radars.ts';
import { kvGet, kvSet } from '../offline/db.ts';
import { settings } from './settings.ts';
import { REPORTS, validRows, type ReportKind, type Row } from './reportRows.ts';

export { REPORTS, validRows, type ReportKind };

/**
 * Avisos de conductores, al estilo de Waze. Sin servidor se quedan en el teléfono; con uno propio
 * (carpeta server/ del proyecto) se comparten con todos los que lo usen.
 */
let own: Row[] = [];
let shared: Row[] = [];
export const reports = signal<Hazard[]>([]);

const ttl = (k: HazardKind) => (REPORTS.find((r) => r.kind === k)?.ttl ?? 60) * 60e3;
const alive = (r: Row) => Date.now() - r.t < ttl(r.kind) * (1 + Math.min(3, r.votes ?? 0) * 0.5);

function publish() {
  own = own.filter(alive);
  const ids = new Set(own.map((r) => r.id));
  const all = [...own, ...shared.filter((r) => alive(r) && !ids.has(r.id))];
  reports.value = all.filter((r) => !bannedHere(r.kind, [r.lng, r.lat])).map((r) => ({
    id: `rep:${r.id}`, kind: r.kind, at: [r.lng, r.lat], label: REPORTS.find((x) => x.kind === r.kind)?.label ?? msg('avisos.aviso'), since: r.t, src: r.mine ? 'user' : 'shared', mine: r.mine, votes: r.votes,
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

export async function syncReports(b: BBox) {
  if (!base()) return;
  try {
    shared = validRows(await getJson<unknown>(`${base()}/reports?bbox=${b.map((x) => x.toFixed(3)).join()}`, { timeout: 8000 }));
    publish();
  } catch {
    /* servidor apagado: siguen los propios */
  }
}
