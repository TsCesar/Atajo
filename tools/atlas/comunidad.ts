/**
 * Correcciones de la comunidad ya aprobadas por moderación (server/lugares.mjs, GET /lugares/correcciones). Se aplican
 * después de juntar las fuentes y antes de calcular qué ha cambiado, y solo si se encuentra el sitio sin dudas. Lo que no
 * se puede aplicar tal cual (un horario escrito a mano que no se entiende) se deja apuntado en el informe para revisarlo.
 */
import { fold } from '../../web/src/search/text.ts';
import { openState } from '../../web/src/util/hours.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import type { AtlasPlace } from '../../web/src/atlas/format.ts';

export interface Correction { id: string; kind: 'cerrado' | 'trasladado' | 'horario' | 'direccion' | 'ubicacion' | 'falta' | 'acceso' | 'duplicado'; place: { id?: string; name: string; lng: number; lat: number; cc?: string }; text?: string; at?: LngLat | null; /** cuándo se aprobó (ms) */ t: number }
export interface CorrectionStats { recibidas: number; aplicadas: number; porTipo: Record<string, number>; revisar: { id: string; kind: string; name: string; motivo: string }[] }

const ym = (t: number) => { const d = new Date(t); return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1; };
/** El sitio del aviso: por su identificador en la fuente o, si no, el que se llama igual y está ahí mismo. */
function locate(places: AtlasPlace[], byId: Map<string, AtlasPlace>, c: Correction): AtlasPlace | null {
  const raw = (c.place.id ?? '').replace(/^(osm|lp):/, ''), p = byId.get(raw), at: LngLat = [c.place.lng, c.place.lat], n = fold(c.place.name);
  if (p && dist(p.at, at) < 2000) return p;
  const near = places.filter((x) => Math.abs(x.at[1] - at[1]) < 0.002 && Math.abs(x.at[0] - at[0]) < 0.003 && fold(x.name) === n && dist(x.at, at) < 120);
  // Dos con el mismo nombre en la misma manzana: no se elige a ciegas
  return near.length === 1 ? near[0] : null;
}

export function applyCorrections(places: AtlasPlace[], list: Correction[], cc: string, now: number): CorrectionStats {
  const s: CorrectionStats = { recibidas: 0, aplicadas: 0, porTipo: {}, revisar: [] }, byId = new Map(places.map((p) => [p.id, p])), gone = new Set<AtlasPlace>();
  for (const c of [...list].sort((a, b) => a.t - b.t)) {
    if (c.place.cc && c.place.cc !== cc) continue;
    s.recibidas++;
    const later = (motivo: string) => void s.revisar.push({ id: c.id, kind: c.kind, name: c.place.name, motivo }), done = () => { s.aplicadas++; s.porTipo[c.kind] = (s.porTipo[c.kind] ?? 0) + 1; }, text = c.text?.trim() ?? '', month = Math.min(now, ym(c.t));
    if (c.kind === 'falta') {
      if (!c.at) { later('sin posición'); continue; }
      if (places.some((x) => Math.abs(x.at[1] - c.at![1]) < 0.002 && fold(x.name) === fold(c.place.name) && dist(x.at, c.at!) < 150)) { later('ya está en los datos'); continue; }
      const p: AtlasPlace = { id: `c${c.id}`, name: c.place.name.slice(0, 120), at: c.at, cat: '', q: 45, state: 'unico', date: month, src: 64, since: month };
      places.push(p); byId.set(p.id, p); done(); continue;
    }
    const p = locate(places, byId, c);
    if (!p) { later('no se encuentra el sitio con seguridad'); continue; }
    // Si una fuente ha vuelto a ver el sitio después del aviso, manda lo más nuevo
    if (p.date > month + 1 && (c.kind === 'cerrado' || c.kind === 'trasladado')) { later('una fuente posterior lo da por abierto'); continue; }
    if (c.kind === 'cerrado') { p.state = 'cerrado'; p.date = month; done(); }
    else if (c.kind === 'trasladado') {
      if (c.at) { p.at = c.at; if (text) p.addr = text.slice(0, 100); p.date = month; done(); } else { p.state = 'contradictorio'; p.date = month; later('trasladado, sin la dirección nueva'); done(); }
    } else if (c.kind === 'ubicacion') { if (c.at && dist(p.at, c.at) < 3000) { p.at = c.at; done(); } else later('posición nueva demasiado lejos'); }
    else if (c.kind === 'direccion') { p.addr = text.slice(0, 100); done(); }
    else if (c.kind === 'horario') { if (openState(text, new Date(c.t), { cc, at: p.at })) { p.hours = text.slice(0, 320); p.date = month; done(); } else later(`horario a mano: ${text.slice(0, 80)}`); }
    else if (c.kind === 'acceso') { p.tags = { ...(p.tags ?? {}), 'atajo:acceso': text.slice(0, 140) }; if (text) done(); else later('sin explicación'); }
    else if (c.kind === 'duplicado') {
      const twin = places.find((x) => x !== p && !gone.has(x) && Math.abs(x.at[1] - p.at[1]) < 0.004 && fold(x.name) === fold(p.name) && dist(x.at, p.at) < 300);
      if (twin) { gone.add(p); done(); } else later('no hay otro igual al lado');
    }
  }
  if (gone.size) { const l = places.filter((x) => !gone.has(x)); places.length = 0; for (const x of l) places.push(x); }
  return s;
}
