/** Atajo Truck: los camiones guardados, el que se está usando, y lo que se cuenta de cada viaje. Todo en el teléfono. */
import { computed, signal } from '@preact/signals';
import { fetchRoutes, type RouteRequest } from '../api/routing.ts';
import { checkRoute, reportOffline } from '../truck/check.ts';
import { abroadAlong } from '../truck/abroad.ts';
import { calendarAlong, rimpAlong, type CalendarHit, type RimpReport } from '../truck/calendar.ts';
import { freshDriver, type DriverState } from '../truck/hours.ts';
import { KINDS } from '../truck/profiles.ts';
import type { IssueKind, Truck, TruckKind } from '../truck/rules.ts';
import type { RouteHazard } from '../nav/hazards.ts';
import type { Hazard, Route } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';

const KEY = 'camiones';
interface Store { list: Truck[]; active: string; driver: DriverState; work: number; hour: number; perKm: number; tolls: number }
const DEF: Store = { list: [], active: '', driver: freshDriver(), work: 0, hour: 0, perKm: 0, tolls: 0 };
const load = (): Store => { try { const o = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return o ? { ...DEF, ...o, driver: { ...DEF.driver, ...o.driver }, list: (Array.isArray(o.list) ? o.list : []).filter((t: Truck) => t?.id && KINDS[t.kind]) } : DEF; } catch { return DEF; } };
export const truckStore = signal<Store>(typeof localStorage === 'undefined' ? DEF : load());
export const putTruck = (p: Partial<Store>) => { truckStore.value = { ...truckStore.value, ...p }; try { localStorage.setItem(KEY, JSON.stringify(truckStore.value)); } catch { /* sin espacio */ } };
export const activeTruck = computed<Truck | null>(() => truckStore.value.list.find((t) => t.id === truckStore.value.active) ?? truckStore.value.list[0] ?? null);
export const newTruck = (kind: TruckKind): Truck => ({ id: `t${Date.now().toString(36)}`, name: KINDS[kind].label, kind, ...structuredClone(KINDS[kind].make) });
export function saveTruck(t: Truck) {
  const l = truckStore.value.list, has = l.some((x) => x.id === t.id);
  putTruck({ list: has ? l.map((x) => (x.id === t.id ? t : x)) : [...l, t], active: has ? truckStore.value.active || t.id : t.id });
}
export const dropTruck = (id: string) => putTruck({ list: truckStore.value.list.filter((t) => t.id !== id), active: truckStore.value.active === id ? '' : truckStore.value.active });

/** Lo que nadie puede saltarse con un permiso: no cabe o el puente no lo aguanta. */
const PHYSICAL: IssueKind[] = ['altura', 'anchura', 'longitud', 'masa', 'eje'];
export const physical = (r: Route) => !!r.truck?.blocks.some((b) => b.issues.some((i) => i.hard && PHYSICAL.includes(i.kind)));
export const calendarOf = new WeakMap<Route, CalendarHit[]>();
/** Mercancías peligrosas: parte de la ruta que va por la red obligatoria */
export const rimpOf = new WeakMap<Route, RimpReport>();

/** Un camión no siempre llega a la puerta: cuánto queda entre lo pedido y los extremos de la ruta. */
export function ends(r: Route, stops: LngLat[]) {
  const c = r.line.coords, name = (i: number) => { const x = r.roads[i]; return x ? x.refs[0] || x.name || '' : ''; };
  const a = dist(stops[0], c[0]), b = dist(stops[stops.length - 1], c[c.length - 1]);
  if (a > 100 || b > 100) r.ends = { ...(a > 100 ? { from: { m: a, road: name(0) } } : {}), ...(b > 100 ? { to: { m: b, road: name(r.roads.length - 1) } } : {}) };
}

/**
 * Rutas para el camión activo, comprobadas. Si el servidor da por buena una que pasa por una restricción registrada,
 * se vuelve a pedir evitando ese punto, hasta tres veces. Nunca se cambia por una ruta de coche.
 */
export async function truckRoutes(req: Omit<RouteRequest, 'mode' | 'truck'>): Promise<Route[]> {
  const t = activeTruck.value, when = req.when ?? new Date(), exclude = [...(req.exclude ?? [])];
  if (!t) return fetchRoutes({ ...req, mode: 'truck' });
  const check = async (l: Route[]) => { for (const r of l) { r.veh = `truck:${t.id}`; ends(r, req.stops); r.truck = r.source === 'offline' && r.truckRaw ? reportOffline(r, '') : await checkRoute(r, t, when, req.signal); calendarOf.set(r, [...(await calendarAlong(r, t, when, req.signal).catch(() => [])), ...abroadAlong(r, t, when)].sort((a, b) => Number(b.active) - Number(a.active))); if (t.adr.on) { const x = await rimpAlong(r, when).catch(() => null); if (x) rimpOf.set(r, x); } } return l; };
  let all = await check(await fetchRoutes({ ...req, mode: 'truck', truck: t, when }));
  for (let i = 0; i < 3 && all.every((r) => r.truck!.blocks.length); i++) {
    const n = exclude.length;
    for (const b of all[0].truck!.blocks) if (!exclude.some((x) => Math.abs(x[0] - b.at[0]) + Math.abs(x[1] - b.at[1]) < 1e-4)) exclude.push(b.at);
    if (exclude.length === n || exclude.length > 45) break;
    const more = await fetchRoutes({ ...req, alternatives: false, mode: 'truck', truck: t, when, exclude }).catch((e) => { if (req.signal?.aborted) throw e; return [] as Route[]; });
    if (!more.length) break;
    all = [...(await check(more)).map((r) => { const y = { ...r, id: `${r.id}-c${i}`, avoids: undefined }; if (calendarOf.has(r)) calendarOf.set(y, calendarOf.get(r)!); if (rimpOf.has(r)) rimpOf.set(y, rimpOf.get(r)!); return y; }), ...all];
  }
  // Primero las que cumplen todo; entre ellas, la más rápida
  return all.sort((a, b) => Number(!!a.truck!.blocks.length) - Number(!!b.truck!.blocks.length) || a.duration - b.duration).slice(0, 3);
}
/** Avisos de la ruta para verlos y oírlos en marcha: gálibos justos, accesos solo para reparto, túneles, horarios. */
export function truckOnRoute(r: Route): RouteHazard[] {
  if (!r.truck) return [];
  const mk = (id: string, at: LngLat, label: string, detail: string | undefined, road: string): Hazard => ({ id: `truck:${id}`, kind: 'truck', at, label, detail, road: /^[A-Z]{1,3}-?\d/.test(road) ? road : undefined, src: 'osm' });
  const out = [...r.truck.blocks, ...r.truck.warnings].map((w, i): RouteHazard => ({ h: mk(`${r.id}:${i}`, w.at, w.issues[0].text, w.issues.slice(1).map((x) => x.text).join('. ') || undefined, w.road), d: w.d }));
  for (const [i, c] of (calendarOf.get(r) ?? []).entries()) if (c.d !== null && c.active) out.push({ h: mk(`${r.id}:c${i}`, r.line.at(c.d).p, 'Restricción horaria para camiones', c.text, c.row.r), d: c.d });
  return out.sort((a, b) => a.d - b.d);
}
