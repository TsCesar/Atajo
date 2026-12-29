/**
 * Volver a donde se estaba. Android cierra las aplicaciones que quedan detrás para recuperar memoria, y al volver a Atajo se empezaba por el
 * principio: el mapa sí se acordaba, pero no la ruta que se estaba mirando, ni el sitio elegido, ni la lista (RC4-031). Al irse se apunta qué había en
 * pantalla, con las rutas ya calculadas; si Android ha tenido que volver a crear la ventana, se pone otra vez sin pedir nada a nadie. Si la abre la
 * persona de nuevas, empieza limpia. La ruta en marcha va aparte (takeUpTrip).
 */
import { CATEGORIES } from '../search/catalog.ts';
import { kvDel, kvGet, kvSet } from '../offline/db.ts';
import type { Place, Route } from '../types.ts';
import { Line, type LngLat } from '../util/geo.ts';
import { compute, openCategory, plan, push, results, showPlan, stack, type Plan, type Pre, type Scope, type Screen } from './app.ts';
import { session } from './nav.ts';
import { openKept, trip, type SavedTrip } from './trip.ts';

const KEY = 'en-pantalla', ROUTES = 'rutas-en-pantalla', TRIP = 'viaje-en-pantalla';
/** Lo de hace más de esto ya no es «seguir donde estaba». */
const HOLD = 6 * 3600e3;
/** Las que se pueden volver a poner con lo que se guarda. Las que están a medio rellenar o dependen de algo que ya no está, no. */
const KEEP = new Set<Screen['id']>(['explore', 'results', 'place', 'plan', 'search', 'settings', 'offline', 'about', 'sights', 'sight', 'mysights', 'itinerary', 'trip', 'trucks', 'categories', 'gpsdiag', 'etastats', 'myplan', 'found', 'fixes']);

interface Kept {
  v: string;
  t: number;
  stack: Screen[];
  plan?: Pick<Plan, 'from' | 'stops' | 'mode' | 'sel'>;
  list?: { cat: string; scope: Scope; pre?: Pre; sel?: string };
  trip?: boolean;
}
type KeptRoute = Omit<Route, 'line'> & { coords: LngLat[] };
let savedRoutes: Route[] | null = null, savedTrip: SavedTrip | null = null;

/** Se va a otra aplicación o se apaga la pantalla: se apunta qué hay. */
export function keepScreens(): void {
  if (session.value) return forgetScreens();
  const l: Screen[] = [];
  for (const s of stack.value) { if (!KEEP.has(s.id)) break; l.push(s); }
  if (l.length < 2) return forgetScreens();
  const has = (id: Screen['id']) => l.some((s) => s.id === id), p = plan.value, r = results.value;
  const x: Kept = { v: __VERSION__, t: Date.now(), stack: l };
  if (has('plan')) x.plan = { from: p.from, stops: p.stops, mode: p.mode, sel: p.sel };
  if (has('results') && r) x.list = { cat: r.cat.id, scope: r.scope, pre: r.pre, sel: r.sel };
  if (has('trip') && trip.value) x.trip = true;
  try { localStorage.setItem(KEY, JSON.stringify(x)); } catch { return; }
  // Lo que pesa, en la base de datos y solo si ha cambiado
  if (x.plan && p.routes !== savedRoutes) { savedRoutes = p.routes; void kvSet(ROUTES, p.routes.map(({ line, ...rest }): KeptRoute => ({ ...rest, coords: line.coords }))); }
  if (x.trip && trip.value !== savedTrip) { savedTrip = trip.value; void kvSet(TRIP, trip.value); }
}
export function forgetScreens(): void {
  if (!localStorage.getItem(KEY)) return;
  localStorage.removeItem(KEY);
  void kvDel(ROUTES); void kvDel(TRIP);
}

/** Pone otra vez lo que había. Solo si no se ha abierto ya otra cosa (un enlace, una búsqueda por voz). */
export async function reopenScreens(): Promise<boolean> {
  let x: Kept | null = null;
  try { x = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* estropeado: se empieza de cero */ }
  if (!x || x.v !== __VERSION__ || Date.now() - x.t > HOLD || !Array.isArray(x.stack)) { forgetScreens(); return false; }
  const free = () => stack.value.length === 1 && stack.value[0].id === 'explore' && !session.value;
  const [routes, kept] = await Promise.all([x.plan ? kvGet<KeptRoute[]>(ROUTES) : null, x.trip ? kvGet<SavedTrip>(TRIP) : null]);
  if (!free()) return false;
  if (kept?.v) trip.value = openKept(kept.v);
  for (const s of x.stack.slice(1)) {
    if (s.id === 'results') {
      const c = CATEGORIES.find((k) => k.id === x.list?.cat);
      if (!c) break;
      void openCategory(c, x.list!.scope, x.list!.pre);
      if (results.value && x.list!.sel) results.value = { ...results.value, sel: x.list!.sel };
    } else if (s.id === 'plan') {
      if (!x.plan?.stops.length) break;
      const l = (routes?.v ?? []).map(({ coords, ...rest }): Route => ({ ...rest, line: new Line(coords) }));
      plan.value = { ...plan.value, ...x.plan, routes: l, sel: 0, hazards: {} };
      push(s);
      if (l.length) showPlan({ sel: Math.min(x.plan.sel, l.length - 1) }); else void compute();
    } else if (s.id === 'trip' && !trip.value) break;
    else push(s.id === 'place' ? { ...s, loading: false, place: s.place as Place } : s);
  }
  return stack.value.length > 1;
}
