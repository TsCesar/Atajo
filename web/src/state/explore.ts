import { signal } from '@preact/signals';
import type { Sight } from '../api/explore.ts';
import { isAbort } from '../api/http.ts';
import { eventsNear, type Happening } from '../api/events.ts';
import { getaways, regionalFood, sightsIn, type SightScope } from '../explore/sights.ts';
import { guideNear } from '../explore/guides.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { conn } from './net.ts';

/**
 * Atajo Explore: lo que se está viendo y lo que se guarda en el teléfono (selección, visitados, pendientes,
 * colecciones). Todo queda en el dispositivo.
 */
const PICKS = 'explore-seleccion', MARKS = 'explore-marcas', LISTS = 'explore-colecciones', OLD_GUIDE = 'explore-guia';

function read<T>(k: string, def: T): T {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') ?? def;
  } catch {
    return def;
  }
}
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};
const ok = (s: Sight) => !!s && !!s.id && Array.isArray(s.at);
/** Lo justo para volver a enseñarlo sin conexión. */
const slim = (s: Sight): Sight => ({ ...s, summary: s.summary?.slice(0, 600), live: undefined });

export const picks = signal<Sight[]>(read<Sight[]>(PICKS, []).filter(ok));
export const setPicks = (l: Sight[]) => {
  picks.value = l;
  write(PICKS, l.map(slim));
};
export const isPicked = (s: Sight) => picks.value.some((x) => x.id === s.id);
export const togglePick = (s: Sight) => setPicks(isPicked(s) ? picks.value.filter((x) => x.id !== s.id) : [...picks.value, s]);

// --- visitados y pendientes ------------------------------------------------------------------------------------

export interface Mark { s: Sight; k: 'visitado' | 'pendiente'; t: number }
export const marks = signal<Mark[]>(read<Mark[]>(MARKS, []).filter((m) => m && ok(m.s)));
export const markOf = (s: Sight) => marks.value.find((m) => m.s.id === s.id)?.k ?? null;
export function setMark(s: Sight, k: Mark['k'] | null) {
  marks.value = [...(k ? [{ s: slim(s), k, t: Date.now() }] : []), ...marks.value.filter((m) => m.s.id !== s.id)].slice(0, 1500);
  return write(MARKS, marks.value);
}

// --- colecciones --------------------------------------------------------------------------------------------------

export interface Collection { id: string; name: string; t: number; list: Sight[] }
export const collections = signal<Collection[]>(read<Collection[]>(LISTS, []).filter((c) => c && c.id && Array.isArray(c.list)));
const saveLists = (l: Collection[]) => { collections.value = l; return write(LISTS, l); };
export const newCollection = (name: string, s?: Sight) => { const c = { id: `c${Date.now().toString(36)}`, name: name.trim().slice(0, 60) || 'Mi colección', t: Date.now(), list: s ? [slim(s)] : [] }; saveLists([c, ...collections.value]); return c; };
export const inCollection = (c: Collection, s: Sight) => c.list.some((x) => x.id === s.id);
export const toggleIn = (id: string, s: Sight) => saveLists(collections.value.map((c) => (c.id !== id ? c : { ...c, list: inCollection(c, s) ? c.list.filter((x) => x.id !== s.id) : [...c.list, slim(s)] })));
export const deleteCollection = (id: string) => saveLists(collections.value.filter((c) => c.id !== id));

/** Borra seleccionados, visitados, pendientes y colecciones. */
export const forgetExplore = () => { setPicks([]); marks.value = []; write(MARKS, []); saveLists([]); };
/** Une lo de una copia de seguridad con lo que hay. Devuelve cuántos sitios nuevos. */
export function restoreExplore(b: { picks: Sight[]; marks: Mark[]; collections: Collection[] }): number {
  const before = marks.value.length + collections.value.reduce((n, c) => n + c.list.length, 0), have = new Set(marks.value.map((m) => m.s.id)), ids = new Set(collections.value.map((c) => c.id));
  marks.value = [...marks.value, ...b.marks.filter((m) => !have.has(m.s.id))].slice(0, 1500);
  write(MARKS, marks.value);
  saveLists([...collections.value, ...b.collections.filter((c) => !ids.has(c.id))]);
  if (!picks.value.length && b.picks.length) setPicks(b.picks);
  return marks.value.length + collections.value.reduce((n, c) => n + c.list.length, 0) - before;
}

// --- lo que se está viendo ----------------------------------------------------------------------------------------

export interface Tour {
  scope: SightScope;
  list: Sight[];
  /** nombre del municipio, la provincia… */
  area: string;
  at: LngLat;
  loading: boolean;
  /** no se ha podido cargar; vacío si ha ido bien aunque no haya nada */
  error: string;
  /** guía guardada, sin conexión: fecha en ms */
  saved?: number;
  ver: string;
  food: Sight[];
  away: Sight[];
  events: Happening[];
  eventsCredit: string;
}
export const tour = signal<Tour | null>(null);
let ctl: AbortController | null = null;
const same = (a: SightScope, b: SightScope) => a.k === b.k && (a.k === 'route' ? a.from === (b as typeof a).from && a.line === (b as typeof a).line : a.k === 'country' ? a.cc === (b as typeof a).cc : (a as { name?: string }).name === (b as { name?: string }).name && dist((a as { at: LngLat }).at, (b as { at: LngLat }).at) < 1500);
export const FAIL = 'No se han podido cargar los sitios. Comprueba la conexión y vuelve a intentarlo.';

export async function loadTour(scope: SightScope, force = false) {
  const cur = tour.value;
  if (!force && cur && !cur.error && same(cur.scope, scope)) return;
  ctl?.abort();
  const c = (ctl = new AbortController()), sig = c.signal, at: LngLat = scope.k === 'route' ? scope.line.at(scope.from).p : scope.at;
  tour.value = { scope, list: [], area: scope.k === 'muni' || scope.k === 'dest' ? scope.name ?? '' : '', at, loading: true, error: '', ver: '', food: [], away: [], events: [], eventsCredit: '' };
  const put = (p: Partial<Tour>) => { if (!sig.aborted && tour.value) tour.value = { ...tour.value, ...p }; };
  const local = async () => {
    const g = await guideNear(at);
    if (g) put({ list: g.list, saved: g.saved, area: g.name, loading: false, error: '', ver: g.ver });
    return !!g;
  };
  try {
    const r = await sightsIn(scope, sig, (l) => put({ list: l.list, area: l.area || tour.value!.area, ver: l.ver, at: l.at }));
    if (sig.aborted) return;
    if (!r.list.length && conn.value === 'offline' && (await local())) return;
    put({ list: r.list, area: r.area || tour.value!.area, at: r.at, ver: r.ver, loading: false });
  } catch (e) {
    if (isAbort(e) || sig.aborted) return;
    if (!(await local())) put({ loading: false, error: conn.value === 'offline' ? 'Sin conexión y sin una guía guardada de esta zona.' : FAIL });
    return;
  }
  // Lo demás llega después y no hace esperar: cocina de la zona, escapadas y agenda
  if (scope.k === 'near' || scope.k === 'muni' || scope.k === 'dest') {
    void regionalFood(tour.value!.at, 4000, sig).then((l) => put({ food: l })).catch(() => {});
    void getaways(tour.value!.at, 110000, sig).then((l) => put({ away: l })).catch(() => {});
    if (conn.value !== 'offline') void eventsNear(tour.value!.at, { signal: sig }).then((r) => r && put({ events: r.list, eventsCredit: r.credit })).catch(() => {});
  }
}
/** Guía de la RC2 (una sola, en almacenamiento local): se sigue pudiendo abrir. */
export const oldGuide = () => read<{ at: LngLat; saved: number; list: Sight[] } | null>(OLD_GUIDE, null);
export const forgetOldGuide = () => localStorage.removeItem(OLD_GUIDE);
