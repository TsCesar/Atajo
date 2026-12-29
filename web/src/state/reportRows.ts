import { msg } from '../i18n/index.ts';
import type { HazardKind } from '../types.ts';

/** Tipos de aviso y validación de lo que manda un servidor (sin dependencias: se prueba aparte). */
export interface ReportKind {
  kind: HazardKind;
  label: string;
  /** minutos que dura si nadie lo confirma */
  ttl: number;
}

export const REPORTS: ReportKind[] = [
  { kind: 'radar', label: msg('avisos.radar_movil'), ttl: 120 },
  { kind: 'police', label: msg('comun.control_policial'), ttl: 60 },
  { kind: 'accident', label: msg('avisos.accidente'), ttl: 90 },
  { kind: 'jam', label: msg('avisos.atasco'), ttl: 45 },
  { kind: 'object', label: msg('avisos.peligro_en_la_via'), ttl: 180 },
  { kind: 'closed', label: msg('avisos.calle_cortada'), ttl: 720 },
];

export interface Row {
  id: string;
  kind: HazardKind;
  lng: number;
  lat: number;
  t: number;
  mine?: boolean;
  votes?: number;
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

