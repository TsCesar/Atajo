/**
 * Un día de un viaje, en marcha. Se va a cada visita por separado: al llegar se para la navegación (ni posiciones a cada segundo, ni recálculos, ni
 * mapa) y se enseña el sitio; hasta que no se pide, no se sigue. Al seguir se calcula el tramo desde donde se está, que puede ser otra puerta.
 * Se guarda en el teléfono: si se cierra la aplicación en mitad de una visita, al volver sigue ahí.
 */
import { msg } from '../i18n/index.ts';
import { effect, signal } from '@preact/signals';
import type { Sight } from '../api/explore.ts';
import { fetchRoutes } from '../api/routing.ts';
import { isAbort } from '../api/http.ts';
import { stayFor } from '../explore/planner.ts';
import { placeOf } from '../explore/sights.ts';
import { host } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { legOf } from '../nav/leg.ts';
import type { Mode, Place, Route } from '../types.ts';
import { dist } from '../util/geo.ts';
import { directions, editPlan, home, me, plan, say, sheet, stack, starters } from './app.ts';
import { arrived, hooks, session, start } from './nav.ts';
import { settings } from './settings.ts';
import type { SavedTrip } from './trip.ts';

/** Una visita: el sitio y cuánto se calcula que se está (una estimación, por el tipo de sitio y el ritmo elegido). */
export interface Visit { place: Place; sight?: Sight; stay: number }
/** `i`: a cuál se va o en cuál se está. */
export interface Outing { trip: string; name: string; day: number; mode: Mode; stops: Visit[]; i: number; state: 'going' | 'here' | 'paused'; since: number; t: number }

const KEY = 'recorrido', ALIVE = 20 * 3600e3;
const load = (): Outing | null => {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Outing | null; return o && Array.isArray(o.stops) && o.stops[o.i] && Date.now() - o.t < ALIVE ? { ...o, state: o.state === 'here' ? 'here' : 'paused' } : null; } catch { return null; }
};
export const outing = signal<Outing | null>(typeof localStorage === 'undefined' ? null : load());
/** Se está calculando el tramo que viene. */
export const leaving = signal(false);
/** Por qué no se ha podido seguir. */
export const stuck = signal('');
let whole: Route | null = null, ctl: AbortController | null = null;

const put = (o: Outing | null) => {
  outing.value = o ? { ...o, t: Date.now() } : null;
  try { if (o) localStorage.setItem(KEY, JSON.stringify(outing.value)); else localStorage.removeItem(KEY); } catch { /* sin espacio: seguirá mientras no se cierre */ }
};
export const visitNow = (o = outing.value) => o?.stops[o.i] ?? null;
export const visitNext = (o = outing.value) => o?.stops[o.i + 1] ?? null;

/** Enseña el día entero en el planificador, para verlo y elegir por dónde. Al empezar, se va visita a visita. */
export function planDay(s: SavedTrip, k: number, j: number, n: number): void {
  const p = s.parts[k], l = p.trip.days[j].events.filter((e) => e.sight).map((e): Visit => ({ place: placeOf(e.sight!), sight: e.sight!, stay: Math.max(5, Math.round((e.to - e.from) / 60e3)) || stayFor(e.sight!, p.prefs.pace) }));
  if (!l.length) return;
  directions(l[l.length - 1].place);
  editPlan({ stops: l.map((x) => x.place), mode: s.form.mode as Mode });
  plan.value = { ...plan.value, day: { trip: s.id, name: s.name, n, visits: l } };
}

/** Empieza el día que hay en el planificador. false: lo que hay no es un día de un viaje. */
export function startDay(simulate = false): boolean {
  const p = plan.value, d = p.day, r = p.routes[p.sel];
  if (!d || !r || simulate) return false;
  // Lo que se haya añadido o quitado a mano en el planificador también cuenta
  const stops = p.stops.map((x): Visit => d.visits.find((v) => v.place.id === x.id) ?? { place: x, stay: 30 });
  whole = r;
  put({ trip: d.trip, name: d.name, day: d.n, mode: p.mode, stops, i: 0, state: 'going', since: Date.now(), t: Date.now() });
  launch(legOf(r, 0) ?? r, stops[0].place);
  return true;
}
starters.push(startDay);
function launch(r: Route, to: Place) {
  arrived.value = null; stuck.value = '';
  stack.value = [{ id: 'explore' }];
  view.cover(false);
  view.showRoutes([r], 0, [{ at: to.at, icon: 'flag-checkered' }]);
  start(r, [to]);
}

/** Se ha llegado a donde se iba: la visita empieza y todo lo demás espera. */
function here() {
  const o = outing.peek();
  if (!o || o.state !== 'going') return;
  put({ ...o, state: 'here', since: Date.now() });
  arrived.value = null; sheet.value = null;
  stack.value = [{ id: 'explore' }, { id: 'visit' }];
  host?.vibrate(40);
}
effect(() => { const a = arrived.value, o = outing.peek(); if (a && o?.state === 'going' && visitNow(o)?.place.id === a.place.id) queueMicrotask(here); });
// Si se termina la ruta a medias, el día se queda esperando
hooks.push({ end(ok) { const o = outing.peek(); if (!ok && o?.state === 'going' && !leaving.peek()) queueMicrotask(() => { if (!session.peek() && outing.peek()?.state === 'going') put({ ...outing.peek()!, state: 'paused' }); }); } });

/** Va a una visita: calcula el tramo desde donde se está y arranca. */
export async function goTo(i: number): Promise<boolean> {
  const o = outing.peek(), to = o?.stops[i];
  if (!o || !to || leaving.peek()) return false;
  const from = me();
  if (!from) { stuck.value = msg('visita.todavia_no_se_donde_estas_espera_un'); return false; }
  ctl?.abort();
  const c = (ctl = new AbortController());
  leaving.value = true; stuck.value = '';
  try {
    let r: Route | undefined;
    try { [r] = await fetchRoutes({ stops: [from, to.place.at], mode: o.mode, avoid: settings.value.avoid, signal: c.signal }); } catch (e) {
      if (isAbort(e) || c.signal.aborted) return false;
      // Sin red ni mapa descargado vale el tramo de la ruta que se calculó al salir, si se está donde empieza
      const l = whole && whole.stops.length === o.stops.length ? legOf(whole, i) : null;
      if (l && dist(from, l.line.coords[0]) < 250) r = l; else throw e;
    }
    if (!r || c.signal.aborted) return false;
    put({ ...o, i, state: 'going', since: Date.now() });
    launch(r, to.place);
    return true;
  } catch (e) {
    stuck.value = (e as Error).message || msg('visita.no_se_ha_podido_calcular_el_tramo');
    return false;
  } finally { if (ctl === c) leaving.value = false; }
}
/** «Continuar ruta»: a la visita que viene. En la última, se acaba el día. */
export function goOn(): Promise<boolean> {
  const o = outing.peek();
  if (!o) return Promise.resolve(false);
  if (o.state === 'paused') return goTo(o.i);
  if (o.i >= o.stops.length - 1) { endOuting(true); return Promise.resolve(true); }
  return goTo(o.i + 1);
}
/** Se salta la visita a la que se iba. */
export const skip = (): Promise<boolean> => { const o = outing.peek(); return o && o.i < o.stops.length - 1 ? goTo(o.i + 1) : Promise.resolve(false); };
export function endOuting(done = false): void {
  const o = outing.peek();
  ctl?.abort(); leaving.value = false; stuck.value = ''; whole = null;
  put(null);
  view.cover(false);
  if (done && o) { home(); say(msg('visita.dia_hecho_visita', { nombre: o.name, dia: o.day, paradas: o.stops.length }), undefined, undefined, 7000); }
}
/** Deja de calcular el tramo: se sigue en la visita. */
export const stopLeaving = () => { ctl?.abort(); leaving.value = false; };
