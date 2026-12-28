import { computed, signal } from '@preact/signals';
import { motorized, type Camera, type Hazard, type Route } from '../types.ts';
import { cameras as fetchCameras, dgtRadars, incidents as fetchIncidents, osmRadars } from '../api/feeds.ts';
import { worldIncidents } from '../api/worldtraffic.ts';
import { inSpain } from '../api/spain.ts';
import { cellsOf } from '../util/cells.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { bannedHere } from '../nav/radars.ts';
import { hazardsOnRoute, type KmRef, type RouteHazard } from '../nav/hazards.ts';
import { settings } from './settings.ts';
import { reports } from './reports.ts';

/** Las de la DGT y Trànsit, y las de las demás autoridades de carreteras de la zona */
const national = signal<Hazard[]>([]), others = signal<Hazard[]>([]);
export const incidentList = computed<Hazard[]>(() => [...national.value, ...others.value]);
export const radarList = signal<Hazard[]>([]);
export const cameraList = signal<Camera[]>([]);
/** hora de la última lectura de incidencias; 0 = todavía ninguna */
export const incidentsAt = signal(0);
export const trafficError = signal(false);
/** Minutos a partir de los que las incidencias se enseñan como antiguas, y a partir de los que dejan de enseñarse. */
export const OLD_MIN = 15, GONE_MIN = 60;
const now = signal(Date.now());
/** Cómo de recientes son las incidencias: al día, antiguas (se dice de qué hora) o ninguna que valga. */
export const trafficState = computed<'live' | 'old' | 'none'>(() => { const m = (now.value - incidentsAt.value) / 60e3; return !incidentsAt.value || m >= GONE_MIN ? 'none' : m >= OLD_MIN ? 'old' : 'live'; });
export const trafficHour = () => new Date(incidentsAt.value).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
/** Cada minuto: una incidencia de hace más de una hora ya no dice nada, y se quita aunque no se pueda leer otra. */
export function ageTraffic(t = Date.now()) {
  now.value = t;
  if (incidentsAt.value && trafficState.value === 'none') { national.value = []; others.value = []; incidentsAt.value = 0; trafficError.value = true; }
}
if (typeof window !== 'undefined') setInterval(() => ageTraffic(), 60e3);

const cells = new Set<string>();
const osm = new Map<string, Hazard>();
let dgt: Hazard[] = [];

function mergeRadars() {
  // Los de OpenStreetMap que ya están en la lista de la DGT sobran
  const grid = new Map<string, Hazard[]>();
  const k = (p: LngLat) => `${Math.round(p[0] * 200)}:${Math.round(p[1] * 200)}`;
  for (const r of dgt) grid.set(k(r.at), [...(grid.get(k(r.at)) ?? []), r]);
  const extra = [...osm.values()].filter((o) => {
    if (bannedHere('radar', o.at)) return false;
    const [x, y] = k(o.at).split(':').map(Number);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const r of grid.get(`${x + i}:${y + j}`) ?? []) if (dist(r.at, o.at) < 180) return false;
    return true;
  });
  radarList.value = [...dgt, ...extra];
}

let loading: Promise<void> | null = null;

/** Radares, cámaras e incidencias de la zona. Se puede llamar a menudo: casi todo sale de la copia local. */
export function loadTraffic(around: LngLat[], maxAge?: number, refs: string[] = []): Promise<void> {
  const spain = around.some(inSpain);
  const todo: Promise<unknown>[] = [];
  if (spain) {
    if (!dgt.length) todo.push(dgtRadars().then((l) => { dgt = l; mergeRadars(); }).catch(() => {}));
    if (!cameraList.value.length) todo.push(fetchCameras().then((l) => { cameraList.value = l; }).catch(() => {}));
    loading ??= fetchIncidents(maxAge)
      .then((r) => {
        trafficError.value = !r.ok;
        if (r.ok) {
          national.value = r.list;
          incidentsAt.value = r.t; now.value = Date.now();
        }
      })
      .catch(() => void (trafficError.value = true))
      .finally(() => (loading = null));
    todo.push(loading);
  }
  todo.push(worldIncidents(around, refs).then((r) => {
    if (!r.asked) return;
    if (!r.ok) { if (!spain) trafficError.value = true; return; }
    // Las de otra zona se quitan: solo se guarda lo que está al día
    others.value = r.list;
    if (!spain) { trafficError.value = false; incidentsAt.value = now.value = Date.now(); }
  }).catch(() => {}));
  const fresh = cellsOf(around).filter((c) => !cells.has(c.join()));
  if (fresh.length) {
    fresh.forEach((c) => cells.add(c.join()));
    todo.push(osmRadars(fresh).then((l) => { for (const r of l) osm.set(r.id, r); mergeRadars(); }));
  }
  return Promise.all(todo).then(() => {});
}

const kmRefs = computed<KmRef[]>(() => [
  ...cameraList.value.flatMap((c) => (c.km !== undefined ? [{ road: c.road, km: c.km, at: c.at }] : [])),
  ...radarList.value.flatMap((r) => (r.road && r.km !== undefined ? [{ road: r.road, km: r.km, at: r.at }] : [])),
]);

/** Lo que hay sobre una ruta. Una obra de meses en el arcén no interesa a quien va a pie. */
export function onRoute(route: Route): RouteHazard[] {
  const motor = motorized(route.mode);
  const list: Hazard[] = [...reports.value];
  if (motor) list.push(...radarList.value);
  // Si ya no son recientes, cada una lo dice: en la tarjeta, en la lista y en la voz
  const old = trafficState.value === 'old' ? trafficHour() : '';
  list.push(...incidentList.value.filter((h) => motor || h.kind === 'closed').map((h) => (old ? { ...h, stale: old, detail: [`Dato de las ${old}`, h.detail].filter(Boolean).join('. ') } : h)));
  const box = 0.02;
  let w = 180, s = 90, e = -180, n = -90;
  for (const [x, y] of route.line.coords) {
    w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, y); n = Math.max(n, y);
  }
  const near = list.filter((h) => h.at[0] > w - box && h.at[0] < e + box && h.at[1] > s - box && h.at[1] < n + box);
  return hazardsOnRoute(route, near, kmRefs.value);
}

/** De los avisos de la ruta, los que se cantan según los ajustes. */
export const audible = (l: RouteHazard[]) =>
  l.filter(({ h }) => (h.kind === 'truck' ? true : h.kind === 'radar' || h.kind === 'tramo' ? settings.value.alertRadars : settings.value.alertIncidents));
