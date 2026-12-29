/** Coche eléctrico en el plan y en marcha: cargadores de la ruta, cargas añadidas como paradas y batería que se calcula que queda. */
import { msg } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import { alongRoute } from '../api/overpass.ts';
import { atlas } from '../atlas/live.ts';
import { CATEGORIES } from '../search/catalog.ts';
import type { Place, Route } from '../types.ts';
import { compatible, maxPower } from '../util/facts.ts';
import { energyAt, energyOf, planCharges, type Charge, type Charger, type EvPlan } from '../nav/ev.ts';
import { insertIndex } from '../nav/smartstops.ts';
import { editPlan, plan, say } from './app.ts';
import { conn } from './net.ts';
import { hooks } from './nav.ts';
import { set, settings } from './settings.ts';

/** ¿Es eléctrico y se sabe su batería? */
export const evReady = () => settings.value.motor === 'electrico' && settings.value.ev.kwh > 0;
/** Paradas de la ruta puestas desde aquí para cargar. */
export const charging = new Set<string>();

const CAT = CATEGORIES.find((c) => c.id === 'charge')!, WIDTH = 1500;
/** Cargadores públicos para coches a pie de ruta. null si no se ha podido mirar. */
export async function chargersOn(r: Route, sig: AbortSignal): Promise<Charger[] | null> {
  let l: Place[] = [], read = false;
  try {
    const { finder: f } = await atlas.find(CAT, { kind: 'route', line: r.line, from: 0, to: r.line.length, width: WIDTH }, sig);
    while (!f.done && !sig.aborted) await f.next(Infinity, { signal: sig, budget: 120 });
    l = f.all; read = f.read > 0;
  } catch { if (sig.aborted) return null; }
  if (!read && conn.value !== 'offline') try { for (let d = 0; d < r.line.length && !sig.aborted; d += 120000) l.push(...(await alongRoute(CAT, r.line, d, sig))); read = true; } catch { /* sin cargadores que mirar */ }
  if (!read) return null;
  return l.flatMap((p): Charger[] => {
    const t = p.tags ?? {};
    if (/^(private|no|permit)$/.test(t.access ?? '') || t.motorcar === 'no' || (t.bicycle === 'yes' && !t.motorcar && !Object.keys(t).some((k) => k.startsWith('socket:type2') || k.startsWith('socket:ccs')))) return [];
    const x = r.line.passes(p.at, WIDTH)[0];
    return x ? [{ id: p.id, name: p.name, at: p.at, d: x.d, off: x.off, kw: maxPower(t), fits: compatible(t, settings.value.evConnector), tags: t }] : [];
  });
}
/** Cargadores ya puestos entre las paradas de la ruta. */
const fixedOn = (r: Route, stops: Place[]): Charger[] => stops.flatMap((s, i) => (charging.has(s.id) && r.stops[i] !== undefined && i < stops.length - 1 ? [{ id: s.id, name: s.name, at: s.at, d: r.stops[i], off: 0, kw: maxPower(s.tags ?? {}), fits: compatible(s.tags ?? {}, settings.value.evConnector), tags: s.tags }] : []));
export const evPlanOf = (r: Route, stops: Place[], chargers: Charger[]): EvPlan => { const e = settings.value.ev; return planCharges(r, { kwh: e.kwh, use: e.use, kw: e.kw }, { now: e.now, min: e.min, end: e.end }, chargers, fixedOn(r, stops)); };

/** Pone las cargas propuestas como paradas de la ruta, cada una en su sitio. */
export function addCharges(r: Route, list: Charge[]) {
  const marks = [...r.stops], stops = [...plan.value.stops], fresh = list.filter((x) => !stops.some((s) => s.id === x.c.id));
  if (stops.length + fresh.length > 8) return say(msg('ev.con_tantas_paradas_no_caben_las_cargas'));
  for (const x of fresh) {
    const i = Math.min(insertIndex(marks, x.d), stops.length - 1);
    charging.add(x.c.id);
    stops.splice(i, 0, { id: x.c.id, name: x.c.name, kind: 'Cargador eléctrico', icon: 'charging-station', at: x.c.at, tags: x.c.tags });
    marks.splice(i, 0, x.d);
  }
  editPlan({ stops });
}

/** % de batería que se calcula que queda en marcha, y con cuánto se llegaría haciendo solo las cargas previstas. */
export const evNow = signal<{ now: number; arrive: number } | null>(null);
/** Desde dónde se cuenta: ruta, su gasto acumulado, cargas previstas, y batería que había al empezarla. */
let run: { r: Route; e: Float64Array; fixed: Charge[]; base: number } | null = null, last = 0;
const begin = (r: Route, stops: Place[], base: number) => { const e = settings.value.ev; run = { r, e: energyOf(r, e.use), fixed: planCharges(r, e, { now: base, min: e.min, end: e.end }, [], fixedOn(r, stops)).stops, base }; last = 0; };
/** Batería en un punto de la ruta: la de salida menos lo gastado, y a partir de cada carga prevista, la que se piensa tener. */
function socAt(d: number): number {
  const x = run!, past = x.fixed.filter((c) => c.d <= d).at(-1), used = ((energyAt(x.r, x.e, d) - energyAt(x.r, x.e, past?.d ?? 0)) / settings.value.ev.kwh) * 100;
  return (past?.to ?? x.base) - used;
}
hooks.push({
  start(ses) { run = null; evNow.value = null; if (evReady() && ses.route.mode === 'car' && !ses.sim) begin(ses.route, ses.stops, settings.value.ev.now); },
  route(r, ses) { if (run) begin(r, ses.stops, evNow.value?.now ?? run.base); },
  end() { if (run && evNow.value) set({ ev: { ...settings.value.ev, now: Math.max(1, Math.min(100, Math.round(evNow.value.now))) } }); run = null; evNow.value = null; },
  state(s) {
    if (!run || Date.now() - last < 10000) return;
    last = Date.now();
    evNow.value = { now: socAt(s.d), arrive: socAt(run.r.line.length) };
  },
});
