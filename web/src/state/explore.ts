import { msg } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import type { Sight } from '../api/explore.ts';
import { eventsNear, type Happening } from '../api/events.ts';
import { getaways, regionalFood, sightsIn, type SightScope } from '../explore/sights.ts';
import { countryAt } from '../api/world.ts';
import { locate } from '../atlas/live.ts';
import { guideNear } from '../explore/guides.ts';
import { forgetSeen, recall, remember, type Seen } from '../explore/recall.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { conn } from './net.ts';

/**
 * Atajo Explore: lo que se está viendo y lo que se guarda en el teléfono (selección, visitados, pendientes,
 * colecciones). Todo queda en el dispositivo.
 */
const PICKS = 'explore-seleccion', MARKS = 'explore-marcas', LISTS = 'explore-colecciones';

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
export const newCollection = (name: string, s?: Sight) => { const c = { id: `c${Date.now().toString(36)}`, name: name.trim().slice(0, 60) || msg('guias.mi_coleccion'), t: Date.now(), list: s ? [slim(s)] : [] }; saveLists([c, ...collections.value]); return c; };
export const inCollection = (c: Collection, s: Sight) => c.list.some((x) => x.id === s.id);
export const toggleIn = (id: string, s: Sight) => saveLists(collections.value.map((c) => (c.id !== id ? c : { ...c, list: inCollection(c, s) ? c.list.filter((x) => x.id !== s.id) : [...c.list, slim(s)] })));
export const deleteCollection = (id: string) => saveLists(collections.value.filter((c) => c.id !== id));

/** Borra seleccionados, visitados, pendientes y colecciones. */
export const forgetExplore = () => { setPicks([]); marks.value = []; write(MARKS, []); saveLists([]); kept.length = 0; void forgetSeen(); };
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
export const sameScope = (a: SightScope, b: SightScope) => a.k === b.k && (a.k === 'route' ? a.from === (b as typeof a).from && a.line === (b as typeof a).line : a.k === 'country' ? a.cc === (b as typeof a).cc : (a as { name?: string }).name === (b as { name?: string }).name && dist((a as { at: LngLat }).at, (b as { at: LngLat }).at) < 1500);
export const FAIL = msg('guias.no_se_han_podido_cargar_los_sitios');

/** Las últimas guías que se han visto enteras: volver a una no vuelve a preguntar nada. */
const kept: Tour[] = [];
const keepTour = (t: Tour | null) => { if (!t || t.loading || t.error || !t.list.length || t.scope.k === 'route') return; const i = kept.findIndex((x) => sameScope(x.scope, t.scope)); if (i >= 0) kept.splice(i, 1); kept.unshift(t); kept.length = Math.min(kept.length, 6); };
/** Se puede enseñar ya, sin leer nada. */
export const haveTour = (scope: SightScope) => { const t = tour.value; return (!!t && !t.loading && !t.error && t.list.length > 0 && sameScope(t.scope, scope)) || kept.some((x) => sameScope(x.scope, scope)); };

/** Cómo se llama una guía entre las guardadas de otras veces (recall.ts). Las de una ruta no se guardan: no se repiten. */
const idOf = (s: SightScope) => (s.k === 'route' ? null : { k: s.k, name: ('name' in s && s.name) || '', cc: s.k === 'country' ? s.cc : countryAt(s.at) ?? '', at: s.at });
const asTour = (scope: SightScope, m: Seen): Tour => ({ scope, list: m.list, area: m.area, at: m.at, loading: false, error: '', ver: m.ver, food: m.food, away: m.away, events: [], eventsCredit: '' });
/** Sin conexión, los sitios que se guardaron a propósito llevan su texto y su foto: esos se ponen en lugar de los de la guía vista. */
async function offlineToo(t: Tour): Promise<Tour> {
  const g = conn.value === 'offline' ? await guideNear(t.at).catch(() => null) : null;
  if (!g) return t;
  const by = new Map(g.list.map((s) => [s.id, s]));
  return t.list.some((s) => by.has(s.id)) ? { ...t, list: t.list.map((s) => by.get(s.id) ?? s), saved: g.saved } : t;
}
/** ¿Hay datos más nuevos que los de esa guía? Sin poder saberlo, no. */
const stale = async (m: Seen, sig?: AbortSignal) => { const k = await locate(m.cc, sig).catch(() => null); return !!k && k.ver !== m.ver; };
/** La de donde se está, si se ha visto otras veces: se trae a la memoria con la aplicación tranquila, y abrirla no espera a nada. */
export async function warmTour(at: LngLat) {
  const scope: SightScope = { k: 'near', at };
  if (haveTour(scope)) return;
  const m = await recall(idOf(scope)!).catch(() => null);
  if (m && !haveTour(scope) && !(await stale(m))) kept.push(await offlineToo(asTour(scope, m)));
}
let saving = 0;
/** Se guarda cuando ya está todo y no se está haciendo otra cosa. */
function store(t: Tour) {
  const id = idOf(t.scope);
  if (!id || !t.ver || !t.list.length) return;
  clearTimeout(saving);
  saving = window.setTimeout(() => {
    const go = () => { const n = tour.value; if (n && !n.loading && sameScope(n.scope, t.scope) && n.ver === t.ver) void remember({ ...id, at: n.at, t: Date.now(), ver: n.ver, area: n.area, list: n.list, food: n.food, away: n.away, events: [], eventsCredit: '' }).catch(() => {}); };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 8000 }); else go();
  }, 4000);
}

export async function loadTour(scope: SightScope, force = false) {
  const cur = tour.value;
  if (!force && cur && !cur.error && sameScope(cur.scope, scope)) return;
  keepTour(cur);
  const old = force ? undefined : kept.find((x) => sameScope(x.scope, scope));
  ctl?.abort();
  const c = (ctl = new AbortController()), sig = c.signal, at: LngLat = scope.k === 'route' ? scope.line.at(scope.from).p : scope.at;
  const put = (p: Partial<Tour>) => { if (!sig.aborted && tour.value) tour.value = { ...tour.value, ...p }; };
  const agenda = () => { if (conn.value !== 'offline' && (scope.k === 'near' || scope.k === 'muni' || scope.k === 'dest')) void eventsNear(tour.value!.at, { signal: sig }).then((r) => r && put({ events: r.list, eventsCredit: r.credit })).catch(() => {}); };
  if (old) { tour.value = old; if (!old.events.length) agenda(); return; }
  tour.value = { scope, list: [], area: scope.k === 'muni' || scope.k === 'dest' ? scope.name ?? '' : '', at, loading: true, error: '', ver: '', food: [], away: [], events: [], eventsCredit: '' };
  const local = async () => {
    const g = await guideNear(at);
    if (g) put({ list: g.list, saved: g.saved, area: g.name, loading: false, error: '', ver: g.ver });
    return !!g;
  };
  // La de otra vez sale primero, y si los datos son los mismos, vale tal cual: se deja de calcular
  const work = new AbortController(), id = force ? null : idOf(scope);
  sig.addEventListener('abort', () => work.abort());
  let past: Seen | null = null, done = false;
  const seen = id && recall(id).then(async (m) => {
    if (!m || done || sig.aborted) return;
    const t = await offlineToo(asTour(scope, m));
    if (done || sig.aborted) return;
    past = m; tour.value = t; agenda();
    if (!(await stale(m, sig))) work.abort();
  }).catch(() => {});
  try {
    const r = await sightsIn(scope, work.signal, (l) => { if (!past) put({ list: l.list, area: l.area || tour.value!.area, ver: l.ver, at: l.at }); });
    done = true;
    if (sig.aborted || work.signal.aborted) return;
    if (!r.list.length && past) return;
    if (!r.list.length && conn.value === 'offline' && (await local())) return;
    put({ list: r.list, area: r.area || tour.value!.area, at: r.at, ver: r.ver, loading: false });
  } catch (e) {
    await seen;
    if (sig.aborted || past) return;
    if (!(await local())) put({ loading: false, error: conn.value === 'offline' ? msg('guias.sin_conexion_y_sin_una_guia_guardada') : FAIL });
    return;
  }
  // Lo demás llega después y no hace esperar: cocina de la zona, escapadas y agenda
  const more: Promise<unknown>[] = [];
  if (scope.k === 'near' || scope.k === 'muni' || scope.k === 'dest') {
    more.push(regionalFood(tour.value!.at, 4000, sig).then((l) => put({ food: l })).catch(() => {}), getaways(tour.value!.at, 110000, sig).then((l) => put({ away: l })).catch(() => {}));
    if (!past) agenda();
  }
  void Promise.all(more).then(() => { if (!sig.aborted) store(tour.value!); });
}
