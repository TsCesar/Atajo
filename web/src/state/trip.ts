/**
 * Atajo Trip Planner: de lo que se quiere a un viaje por días. Las etapas pueden estar en países distintos. Los
 * viajes se guardan en el teléfono con todo lo necesario para consultarlos y cambiarlos sin conexión.
 */
import { money, msg } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import type { Sight, SightKind } from '../api/explore.ts';
import { matrixFor, serverMatrix, spokes } from '../api/matrix.ts';
import { stationsIn } from '../api/fuel.ts';
import { provinceAt } from '../api/spain.ts';
import { atlas } from '../atlas/live.ts';
import { gazetteer } from '../search/gazetteer.ts';
import { CATEGORIES } from '../api/overpass.ts';
import { candidates, orderOf, planTrip, replan, straight, tidy, widen, type DayCost, type Matrix, type Pace, type Trip, type TripEvent, type TripMode, type TripPrefs } from '../explore/planner.ts';
import { dedupe, getaways, sightOfPlace, sightsIn } from '../explore/sights.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { openNow, openState } from '../util/hours.ts';
import { conn } from './net.ts';
import { picks } from './explore.ts';
import { ofCuisine } from './nearby.ts';
import { settings } from './settings.ts';
import { clockShift, whereAt } from '../util/zone.ts';

export interface Stage { name: string; at: LngLat; days: number }
export interface TripForm {
  stages: Stage[];
  /** AAAA-MM-DD y minuto del día en que se sale cada mañana */
  date: string; leave: number;
  minutes: number; mode: TripMode; pace: Pace; maxKm: number; kinds: SightKind[]; freeOnly: boolean; knownPrice: boolean;
  /** euros por persona en total; null = sin límite */
  budget: number | null;
  /** 0 = no se cuenta */
  meal: number; parking: number; night: number;
  lunch: boolean; dinner: boolean; people: number;
  usePicks: boolean;
  /** en silla de ruedas */
  access?: boolean;
  rest?: boolean;
}
export const defaultForm = (stages: Stage[]): TripForm => ({ stages, date: nextDay(), mode: 'foot', maxKm: 4, kinds: [], freeOnly: false, knownPrice: false, budget: null, lunch: true, dinner: false, usePicks: true, rest: true, ...settings.value.trip });
const nextDay = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('sv-SE'); };
export const KM: Record<TripMode, number> = { foot: 4, bike: 12, car: 40, moto: 40 };

export interface Part { stage: Stage; prefs: TripPrefs; pool: Sight[]; mx: Matrix; order: string[][]; trip: Trip; /** traslado desde la etapa anterior */ move?: { min: number; km: number; real: boolean; cost: number } }
export interface SavedTrip { id: string; name: string; t: number; form: TripForm; parts: Part[]; /** de dónde sale el precio del combustible */ fuel?: string }

const KEY = 'viajes';
const slim = (s: Sight): Sight => ({ ...s, summary: s.summary?.slice(0, 400), live: undefined });
const load = (): SavedTrip[] => { try { const l = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(l) ? l.filter((x) => x?.id && Array.isArray(x.parts)) : []; } catch { return []; } };
export const trips = signal<SavedTrip[]>(load());
/** Los «infinitos» (sin camino) no caben en JSON: se guardan como null y se recuperan. */
const fix = (m: Matrix): Matrix => ({ ...m, min: m.min.map((r) => r.map((x) => x ?? Infinity)), m: m.m.map((r) => r.map((x) => x ?? Infinity)) });
export function keepTrip(t: SavedTrip): boolean {
  const l = [{ ...t, t: Date.now(), parts: t.parts.map((p) => ({ ...p, pool: p.pool.map(slim), mx: { ...p.mx, min: p.mx.min.map((r) => r.map((x) => Math.round(x * 10) / 10)), m: p.mx.m.map((r) => r.map(Math.round)) }, trip: { ...p.trip, days: [], left: [] } })) }, ...trips.value.filter((x) => x.id !== t.id)].slice(0, 20);
  try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { return false; }
  trips.value = load();
  return true;
}
/** Añade viajes de una copia de seguridad ya comprobada. */
export const restoreTrips = (l: SavedTrip[]) => { try { localStorage.setItem(KEY, JSON.stringify([...trips.value, ...l].slice(0, 20))); } catch { return; } trips.value = load(); };
export const dropTrip = (id: string) => { const l = trips.value.filter((x) => x.id !== id); localStorage.setItem(KEY, JSON.stringify(l)); trips.value = l; };
export const isKept = (id: string) => trips.value.some((x) => x.id === id);
/** Un viaje guardado se vuelve a calcular con su orden: mismos horarios, mismo presupuesto. */
export const openKept = (t: SavedTrip): SavedTrip => rebuild({ ...t, parts: t.parts.map((p) => ({ ...p, mx: fix(p.mx) })) });

export const trip = signal<SavedTrip | null>(null);
/** Qué se está haciendo y cuántas de las cosas que hay que hacer están hechas: lo que se enseña es lo que pasa. */
export const building = signal<{ step: string; done: number; total: number } | null>(null);
let ctl: AbortController | null = null;
export const cancelTrip = () => { ctl?.abort(); building.value = null; };

/** Combustible por kilómetro: consumo de los ajustes por el precio mediano oficial de la provincia de salida. */
async function fuelPerKm(at: LngLat, mode: TripMode): Promise<{ perKm: number; from: string }> {
  const s = settings.value;
  if ((mode !== 'car' && mode !== 'moto') || !s.consumption) return { perKm: 0, from: '' };
  const prov = provinceAt(at)?.id, l = prov ? (await stationsIn(prov).catch(() => [])).flatMap((x) => x.prices[s.fuel] ?? []).sort((a, b) => a - b) : [];
  return l.length ? { perKm: (s.consumption / 100) * l[Math.floor(l.length / 2)], from: msg('viaje.l_mediana_de_hoy_en_la_provincia', { precio: money(l[Math.floor(l.length / 2)], 'EUR', { min: 3, max: 3 }) }) } : { perKm: 0, from: '' };
}
const spentOf = (t: Trip) => t.total;

export const HERE = [msg('comun.mi_ubicacion'), msg('viaje.centro_del_mapa')];
/** Calcula un viaje entero. Lanza si no hay nada que ver en ninguna etapa. */
export async function buildTrip(f: TripForm, id = `v${Date.now().toString(36)}`): Promise<SavedTrip> {
  ctl?.abort();
  const c = (ctl = new AbortController()), g = c.signal, parts: Part[] = [], total = 2 + f.stages.length * 2;
  let done = 0;
  const at = (step: string) => { if (!g.aborted) building.value = { step, done: done++, total }; };
  try {
    at(msg('viaje.preparando_el_viaje'));
    // «Viaje a León», no «Viaje a Mi ubicación»
    f = { ...f, stages: await Promise.all(f.stages.map(async (x) => (HERE.includes(x.name) ? { ...x, name: (await atlas.muniAt(x.at, g).catch(() => null))?.name.split('/')[0].trim() || (await gazetteer())?.nearest(x.at)?.name || x.name } : x))) };
    const { perKm, from } = await fuelPerKm(f.stages[0].at, f.mode), [y, m, d] = f.date.split('-').map(Number);
    let day = 0, money = f.budget;
    for (let i = 0; i < f.stages.length; i++) {
      const st = f.stages[i];
      at(msg('viaje.buscando_que_ver_en', { nombre: st.name }));
      let all = (await sightsIn(f.maxKm > 12 ? { k: 'near', at: st.at } : { k: 'dest', at: st.at, name: st.name }, g)).list;
      if (f.maxKm > 15) all = dedupe([...all, ...(await getaways(st.at, f.maxKm * 1000, g).catch(() => []))]);
      const mine = f.usePicks ? picks.value.filter((s) => dist(s.at, st.at) < Math.max(30000, f.maxKm * 1500)) : [];
      all = dedupe([...mine, ...all.filter((s) => !mine.some((x) => x.id === s.id))]);
      const move = i ? await moveBetween(f.stages[i - 1].at, st.at, perKm, f.people, g) : undefined;
      const later = f.stages.slice(i + 1).reduce((n, s) => n + s.days, 0), here = st.days / (st.days + later);
      const prefs: TripPrefs = {
        start: st.at, startAt: new Date(y, m - 1, d + day, Math.floor(f.leave / 60), f.leave % 60).getTime(), days: st.days, minutes: f.minutes, mode: f.mode, pace: f.pace, maxKm: f.maxKm, kinds: f.kinds.length ? f.kinds : undefined,
        freeOnly: f.freeOnly, knownPrice: f.knownPrice, budget: money === null ? undefined : Math.max(0, (money - (move?.cost ?? 0)) * (later ? here : 1)), meal: f.meal, parking: f.parking, night: f.night, perKm, lunch: f.lunch, dinner: f.dinner, access: f.access, rest: f.rest, people: Math.max(1, f.people), must: mine.map((s) => s.id), delay: move ? Math.max(0, Math.min(f.minutes * 0.7, move.min + clockShift(f.stages[i - 1].at, st.at, new Date(y, m - 1, d + day).getTime()))) : 0,
      };
      const cand = candidates(all, prefs);
      at(msg('viaje.calculando_los_trayectos_en', { nombre: st.name }));
      const mx = cand.length ? await matrixFor([st.at, ...cand.map((s) => s.at)], f.mode, g) : straight([st.at], f.mode);
      // La última noche de una etapa que no es la última también se paga: se cuenta en el traslado
      const t = planTrip(cand, mx, prefs), extra = i < f.stages.length - 1 ? f.night / prefs.people : 0;
      if (extra && t.days.length) { t.days[t.days.length - 1].cost.alojamiento += extra; t.cost.alojamiento += extra; t.total += extra; }
      if (money !== null) money = Math.max(0, money - spentOf(t) - (move?.cost ?? 0));
      parts.push({ stage: st, prefs, pool: cand, mx, order: orderOf(t), trip: t, ...(move ? { move } : {}) });
      day += st.days;
    }
    if (!parts.some((p) => p.order.some((o) => o.length))) throw new Error(msg('viaje.no_cabe_ninguna_visita_con_esas'));
    at(msg('viaje.buscando_donde_comer'));
    await Promise.all(parts.map((p) => meals(p, g).catch(() => {})));
    const s: SavedTrip = { id, name: f.stages.map((x) => x.name).join(', '), t: Date.now(), form: f, parts, fuel: from || undefined };
    if (!g.aborted) trip.value = s;
    return s;
  } finally {
    if (ctl === c) building.value = null;
  }
}
async function moveBetween(a: LngLat, b: LngLat, perKm: number, people: number, g: AbortSignal) {
  const mx = conn.value !== 'offline' ? await serverMatrix([a, b], 'car', g).catch(() => null) : null, m = mx ?? straight([a, b], 'car');
  const real = !!mx && Number.isFinite(m.m[0][1]), km = Math.round((real ? m.m[0][1] : dist(a, b) * 1.3) / 1000), min = Math.round(real ? m.min[0][1] : (km / 90) * 60);
  return { min, km, real, cost: (km * perKm) / Math.max(1, people) };
}
/** Un sitio para comer cerca de donde se está a esa hora: abierto entonces, si se sabe su horario. */
async function meals(p: Part, g: AbortSignal) {
  const used = new Set<string>(), likes = settings.value.foodLikes, access = !!p.prefs.access;
  for (const d of p.trip.days) for (let i = 0; i < d.events.length; i++) {
    const e = d.events[i];
    if (e.kind !== 'comida' && e.kind !== 'cena' && e.kind !== 'descanso') continue;
    // Para comer, un restaurante; para descansar, una cafetería a un paso
    const sit = e.kind === 'descanso', max = sit ? 400 : 900, cat = CATEGORIES.find((c) => c.id === (sit ? 'cafe' : 'food'))!;
    const prev = [...d.events.slice(0, i)].reverse().find((x) => x.sight)?.sight?.at ?? p.stage.at;
    const { finder } = await atlas.find(cat, { kind: 'near', at: prev, max }, g);
    await finder.next(30, { signal: g, budget: 5, dist: (x) => dist(prev, x.at) });
    const best = finder.all.filter((x) => dist(prev, x.at) < max && !used.has(x.id) && !(access && x.tags?.wheelchair === 'no')).map((x) => {
      const oh = x.tags?.opening_hours, o = oh ? openNow(openState(oh, new Date(e.from + 15 * 60e3), whereAt(x.at, e.from))) : null;
      return { x, v: (o === null ? 0 : o ? 3 : -9) + (x.conf ?? 0.5) - dist(prev, x.at) / 600 + (!sit && likes.some((c) => ofCuisine(x, c)) ? 1.5 : 0) + (access && x.tags?.wheelchair === 'yes' ? 1.5 : 0), known: o !== null };
    }).filter((x) => x.v > -4).sort((a, b) => b.v - a.v)[0];
    if (best) { used.add(best.x.id); e.place = { name: best.x.name, at: best.x.at }; if (!best.known) e.unknown = ['horario']; }
  }
}

// --- cambios a mano -------------------------------------------------------------------------------------------------

/** Vuelve a calcular todas las etapas con el orden actual, sin perder las sugerencias para comer. */
export function rebuild(s: SavedTrip): SavedTrip {
  return { ...s, parts: s.parts.map((p, i) => {
    const old = p.trip.days.flatMap((d) => d.events.filter((e) => e.place)), t = replan(p.order, p.pool, p.mx, p.prefs);
    const eat = t.days.flatMap((d) => d.events.filter((e) => e.kind === 'comida' || e.kind === 'cena' || e.kind === 'descanso'));
    // Cada pausa conserva su sitio: la comida con la comida y el descanso con el descanso
    const nth = new Map<string, number>();
    eat.forEach((e) => { const k = nth.get(e.kind) ?? 0; nth.set(e.kind, k + 1); const o = old.filter((x) => x.kind === e.kind)[k]; if (o?.place) { e.place = o.place; if (o.unknown) e.unknown = o.unknown; } });
    if (i < s.parts.length - 1 && t.days.length && s.form.night) { const x = s.form.night / p.prefs.people; t.days[t.days.length - 1].cost.alojamiento += x; t.cost.alojamiento += x; t.total += x; }
    return { ...p, trip: t };
  }) };
}
/** Lo que cuesta la entrada, escrito por quien viaja: en los datos abiertos casi ninguna está. Vacío, vuelve a «sin confirmar». */
export const priceVisit = (k: number, id: string, price: number | null) => {
  const s = trip.value;
  if (!s) return;
  trip.value = rebuild({ ...s, parts: s.parts.map((p, i) => (i === k ? { ...p, pool: p.pool.map((x) => (x.id === id ? { ...x, price: price ?? undefined, fee: price === 0 ? 'gratis' : price ? 'de pago' : undefined } : x)) } : p)) });
  if (isKept(s.id)) keepTrip(trip.value!);
};
const edit = (k: number, f: (o: string[][]) => string[][]) => {
  const s = trip.value;
  if (!s) return;
  trip.value = rebuild({ ...s, parts: s.parts.map((p, i) => (i === k ? { ...p, order: f(p.order.map((d) => [...d])) } : p)) });
  if (isKept(s.id)) keepTrip(trip.value!);
};
/** Deja las visitas como estaban: para deshacer. */
export const restoreOrder = (k: number, order: string[][]) => edit(k, () => order.map((d) => [...d]));
export const removeVisit = (k: number, id: string) => edit(k, (o) => o.map((d) => d.filter((x) => x !== id)));
export const moveVisit = (k: number, id: string, by: -1 | 1) => edit(k, (o) => {
  const d = o.findIndex((x) => x.includes(id)), i = o[d].indexOf(id), j = i + by;
  if (j >= 0 && j < o[d].length) [o[d][i], o[d][j]] = [o[d][j], o[d][i]];
  // Al llegar al borde del día pasa al anterior o al siguiente
  else if (o[d + by]) { o[d].splice(i, 1); if (by > 0) o[d + by].unshift(id); else o[d + by].push(id); }
  return o;
});
/** Deja una visita en un puesto concreto de un día: lo que se hace al arrastrarla. */
export const placeVisit = (k: number, id: string, day: number, at: number) => edit(k, (o) => {
  const l = o.map((d) => d.filter((x) => x !== id));
  while (l.length <= day) l.push([]);
  l[day].splice(Math.max(0, Math.min(l[day].length, at)), 0, id);
  return l;
});
export const addVisit = (k: number, day: number, id: string) => edit(k, (o) => { while (o.length <= day) o.push([]); o[day].push(id); return o; });

/** Ordena un día para llegar a todo abierto y andar lo menos posible, sin quitar ni poner nada. */
export const tidyDay = (k: number, day: number) => { const s = trip.value, p = s?.parts[k]; if (s && p) edit(k, (o) => { o[day] = tidy(o[day] ?? [], p.pool, p.mx, p.prefs, day, day === o.length - 1); return o; }); };
/** Pasa una visita a otro día. */
export const visitToDay = (k: number, id: string, day: number) => edit(k, (o) => { const l = o.map((d) => d.filter((x) => x !== id)); while (l.length <= day) l.push([]); l[day].push(id); return l; });
/**
 * Añade cualquier sitio, aunque no estuviera entre los propuestos. Solo se piden los trayectos entre él y los demás; se pone en el hueco
 * del día donde menos estorba.
 */
export async function addAny(k: number, day: number, x: Sight, signal?: AbortSignal): Promise<boolean> {
  const s = trip.value, p = s?.parts[k];
  if (!s || !p) return false;
  if (!p.pool.some((y) => y.id === x.id)) {
    const w = await spokes(x.at, [p.stage.at, ...p.pool.map((y) => y.at)], s.form.mode, signal), now = trip.value;
    // Mientras se pedía se puede haber abierto otro viaje
    if (now?.id !== s.id || now.parts[k].pool.length !== p.pool.length) return false;
    trip.value = { ...now, parts: now.parts.map((q, i) => (i === k ? { ...q, pool: [...q.pool, slim(x)], mx: widen(q.mx, w.to, w.from, w.real) } : q)) };
  }
  const q = trip.value!.parts[k], here = q.order[day] ?? [];
  if (q.order.some((d) => d.includes(x.id))) return true;
  const ix = new Map(q.pool.map((y, i) => [y.id, i + 1])), leg = (a: number, b: number) => q.mx.min[a][b], me = ix.get(x.id)!;
  let at = here.length, best = Infinity;
  for (let i = 0; i <= here.length; i++) { const a = i ? ix.get(here[i - 1])! : 0, b = i < here.length ? ix.get(here[i])! : 0, c = leg(a, me) + leg(me, b) - leg(a, b); if (c < best) { best = c; at = i; } }
  edit(k, (o) => { while (o.length <= day) o.push([]); o[day].splice(at, 0, x.id); return o; });
  return true;
}

/** Un sitio del buscador como visita: con su ficha si es algo que se visita; si no (un restaurante, un parque infantil), con lo que se sabe de él. */
export async function visitOf(p: Place): Promise<Sight> {
  const s = await sightOfPlace(p).catch(() => null);
  if (s) return s;
  const t = p.tags ?? {}, food = /restaurant|cafe|bar|bakery|fast-food|beer|ice-cream/.test(p.icon ?? '');
  return { id: p.id, name: p.name, at: p.at, kind: food ? 'gastronomia' : 'otro', importance: 0.3, hours: t.opening_hours, website: t.website, phone: t.phone, address: p.address, sources: ['datos'], wheelchair: t.wheelchair === 'yes' ? 'sí' : t.wheelchair === 'limited' ? 'en parte' : t.wheelchair === 'no' ? 'no' : undefined, ...(p.live ? { live: p.live } : {}) };
}

export interface Totals { total: number; cost: DayCost; warnings: string[]; unpriced: number; km: number }
export function totals(s: SavedTrip): Totals {
  const cost: DayCost = { entradas: 0, comidas: 0, transporte: 0, aparcamiento: 0, alojamiento: 0 }, warnings: string[] = [];
  let unpriced = 0, km = 0;
  for (const p of s.parts) {
    for (const k of Object.keys(cost) as (keyof DayCost)[]) cost[k] += p.trip.cost[k];
    cost.transporte += p.move?.cost ?? 0; km += (p.move?.km ?? 0) + p.trip.days.reduce((n, d) => n + d.meters / 1000, 0); unpriced += p.trip.unpriced;
    for (const w of p.trip.warnings) if (!/presupuesto en/.test(w)) warnings.push(s.parts.length > 1 ? `${p.stage.name}: ${w}` : w);
  }
  const total = Object.values(cost).reduce((a, b) => a + b, 0);
  if (s.form.budget !== null && total > s.form.budget + 0.5) warnings.unshift(msg('viaje.se_pasa', { precio: money(Math.round(total - s.form.budget)) }));
  return { total, cost, warnings, unpriced, km: Math.round(km) };
}
export type { TripEvent };
