/** Atajo Truck: los camiones guardados, el que se está usando, y lo que se cuenta de cada viaje. Todo en el teléfono. */
import { computed, signal } from '@preact/signals';
import { fetchRoutes, type RouteRequest } from '../api/routing.ts';
import { checkRoute, reportOffline } from '../truck/check.ts';
import { calendarAlong, type CalendarHit } from '../truck/calendar.ts';
import { freshDriver, type DriverState } from '../truck/hours.ts';
import { KINDS } from '../truck/profiles.ts';
import type { IssueKind, Truck, TruckKind } from '../truck/rules.ts';
import type { Hazard, Route } from '../types.ts';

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

/**
 * Rutas para el camión activo, comprobadas. Si el servidor da por buena una que pasa por una restricción registrada,
 * se vuelve a pedir evitando ese punto, hasta tres veces. Nunca se cambia por una ruta de coche.
 */
export async function truckRoutes(req: Omit<RouteRequest, 'mode' | 'truck'>): Promise<Route[]> {
  const t = activeTruck.value, when = req.when ?? new Date(), exclude = [...(req.exclude ?? [])];
  if (!t) return fetchRoutes({ ...req, mode: 'truck' });
  const check = async (l: Route[]) => { for (const r of l) { r.truck = r.source === 'offline' && r.truckRaw ? reportOffline(r, '') : await checkRoute(r, t, when, req.signal); calendarOf.set(r, await calendarAlong(r, t, when, req.signal).catch(() => [])); } return l; };
  let all = await check(await fetchRoutes({ ...req, mode: 'truck', truck: t, when }));
  for (let i = 0; i < 3 && all.every((r) => r.truck!.blocks.length); i++) {
    const n = exclude.length;
    for (const b of all[0].truck!.blocks) if (!exclude.some((x) => Math.abs(x[0] - b.at[0]) + Math.abs(x[1] - b.at[1]) < 1e-4)) exclude.push(b.at);
    if (exclude.length === n || exclude.length > 45) break;
    const more = await fetchRoutes({ ...req, alternatives: false, mode: 'truck', truck: t, when, exclude }).catch((e) => { if (req.signal?.aborted) throw e; return [] as Route[]; });
    if (!more.length) break;
    all = [...(await check(more)).map((r) => ({ ...r, id: `${r.id}-c${i}`, avoids: undefined })), ...all];
  }
  // Primero las que cumplen todo; entre ellas, la más rápida
  return all.sort((a, b) => Number(!!a.truck!.blocks.length) - Number(!!b.truck!.blocks.length) || a.duration - b.duration).slice(0, 3);
}
/** Avisos de la ruta para decirlos en marcha: gálibos justos, accesos solo para reparto, túneles… */
export const truckHazards = (r: Route): Hazard[] => (r.truck ? [...r.truck.blocks, ...r.truck.warnings].map((w, i) => ({ id: `truck:${r.id}:${i}`, kind: 'truck' as const, at: w.at, label: w.issues[0].text, detail: w.issues.slice(1).map((x) => x.text).join('. ') || undefined, road: w.road || undefined, src: 'osm' as const })) : []);
