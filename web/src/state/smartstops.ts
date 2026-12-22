import { signal } from '@preact/signals';
import { fetchRoutes } from '../api/routing.ts';
import { overpass, toPlace, type OsmElement } from '../api/overpass.ts';
import { isAbort } from '../api/http.ts';
import { choose, emptyMemory, reason, remember, STOP_CATS, type Candidate, type Context, type Memory, type Pick, type StopCat } from '../nav/smartstops.ts';
import { fmtDist, fmtDur } from '../nav/phrases.ts';
import type { Place, Route } from '../types.ts';
import { dist, simplify } from '../util/geo.ts';
import { openState } from '../util/hours.ts';
import { addStop, hooks, prompt, session, type Session } from './nav.ts';
import { settings } from './settings.ts';
import { say } from './speaker.ts';

/**
 * Smart Stops en marcha: busca sitios a pie de ruta (una consulta por cada 40 km), decide con
 * nav/smartstops.ts y, antes de proponer, calcula el desvío real con el servidor de rutas solo para
 * el elegido. La tarjeta no tapa las indicaciones y desaparece sola.
 */
const KEY = 'paradas-memoria';
function load(): Memory {
  try {
    const m = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return m && typeof m.shown === 'object' ? { ...emptyMemory(), ...m } : emptyMemory();
  } catch {
    return emptyMemory();
  }
}
export const stopsMemory = signal<Memory>(load());
const keep = (m: Memory) => {
  stopsMemory.value = m;
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch { /* sin espacio */ }
};
export const forgetStops = () => {
  localStorage.removeItem(KEY);
  stopsMemory.value = emptyMemory();
};

export const CAT_ICON: Record<StopCat, string> = { rest: 'coffee', fuel: 'gas-pump', charge: 'charging-station', food: 'fork-knife', cafe: 'coffee', wc: 'toilet', sight: 'binoculars' };
export const CAT_SHORT: Record<StopCat, string> = { rest: 'Área de descanso', fuel: 'Gasolinera', charge: 'Recarga', food: 'Restaurante', cafe: 'Cafetería', wc: 'Aseos', sight: 'Qué ver' };

/** Qué ofrece un sitio de OpenStreetMap, según sus etiquetas. */
export function catsOf(t: Record<string, string>): StopCat[] {
  const c = new Set<StopCat>();
  if (t.highway === 'services' || t.highway === 'rest_area') c.add('rest');
  if (t.amenity === 'fuel') c.add('fuel');
  if (t.amenity === 'charging_station') c.add('charge');
  if (t.amenity === 'restaurant' || t.amenity === 'fast_food') c.add('food');
  if (t.amenity === 'cafe') c.add('cafe');
  if (t.amenity === 'toilets' || t.toilets === 'yes') c.add('wc');
  if (/^(viewpoint|attraction|museum)$/.test(t.tourism ?? '') || /^(castle|monument)$/.test(t.historic ?? '')) c.add('sight');
  return [...c];
}

/** Sitios a menos de 250 m entre sí son la misma parada (un área de servicio con su gasolinera y su bar). */
export function toCandidates(els: OsmElement[], route: Route, from: number, to: number, now = new Date()): Candidate[] {
  const raw = els.flatMap((e) => {
    const cats = catsOf(e.tags);
    const pr = route.line.project(e.at, from, to);
    if (!cats.length || !pr) return [];
    const oh = e.tags.opening_hours ? openState(e.tags.opening_hours, now) : null;
    return [{ id: `osm:${e.type[0]}${e.id}`, name: toPlace(e).name, cats, at: e.at, d: pr.d, off: pr.off, open: oh ? oh.open : e.tags.opening_hours === '24/7' ? true : null, interest: e.tags.wikipedia || e.tags.wikidata ? 0.8 : 0.4, area: e.tags.highway === 'services' || e.tags.highway === 'rest_area' }];
  });
  raw.sort((a, b) => Number(b.area) - Number(a.area));
  const out: (Candidate & { area: boolean })[] = [];
  for (const c of raw) {
    const twin = out.find((o) => dist(o.at, c.at) < 250);
    if (twin) {
      for (const k of c.cats) if (!twin.cats.includes(k)) twin.cats.push(k);
      if (twin.open === null) twin.open = c.open;
    } else out.push({ ...c, cats: [...c.cats] });
  }
  return out.map(({ area: _, ...c }) => c);
}

const FILTERS = [
  'nwr[highway~"^(services|rest_area)$"]', 'nwr[amenity=fuel]', 'nwr[amenity=charging_station]', 'nwr[amenity~"^(restaurant|fast_food|cafe)$"][name]',
  'nwr[amenity=toilets][access!~"private|no"]', 'nwr[tourism~"^(viewpoint|attraction|museum)$"][name][~"^(wikipedia|wikidata)$"~"."]',
];

let cands: Candidate[] = [];
let span = { route: '', from: -1, to: -1, at: 0 };
let ctl: AbortController | null = null;
let driving = { since: 0, still: 0, done: 0, m: 0, t: 0 };
let lastCheck = 0;
let busy = false;

async function fetchAhead(ses: Session, d: number) {
  const r = ses.route, from = d, to = Math.min(r.line.length, d + 60_000);
  span = { route: r.id, from, to, at: Date.now() };
  ctl?.abort();
  const c = (ctl = new AbortController());
  const pts = simplify(r.line.slice(from, to), 80).slice(0, 150);
  if (pts.length < 2) return;
  const around = pts.map((p) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`).join(',');
  try {
    const els = await overpass(`[out:json][timeout:25];(${FILTERS.map((f) => `${f}(around:600,${around});`).join('')});out center tags 200;`, c.signal);
    if (c.signal.aborted) return;
    cands = toCandidates(els, r, from, to);
  } catch (e) {
    if (!isAbort(e)) span.at = Date.now() - 4 * 60e3; // reintentar en un minuto
  }
}

const label = (p: Pick, real: boolean) => `${real ? '+' : '≈ +'}${Math.max(1, Math.round(p.detour / 60))} min de desvío`;

async function propose(p: Pick, ses: Session, here: [number, number], left: number, d: number, why: string) {
  busy = true;
  let detour = p.detour, real = false;
  try {
    // Desvío real solo para el elegido: ruta pasando por él frente a lo que queda
    const [r] = await fetchRoutes({ stops: [here, p.c.at, ...ses.stops.map((x) => x.at)], mode: ses.route.mode, avoid: settings.value.avoid });
    detour = Math.max(0, r.duration - left);
    real = true;
  } catch { /* se queda la estimación, marcada con ≈ */ } finally {
    busy = false;
  }
  // Mientras se calculaba, el viaje puede haber terminado o puede haber salido otro aviso más importante
  if (session.value !== ses || prompt.value) return;
  const cap = settings.value.stopsMaxDetour ? settings.value.stopsMaxDetour * 60 : 15 * 60;
  if (detour > cap) return void keep(remember(stopsMemory.value, p, 'shown', Date.now()));
  const pick = { ...p, detour };
  keep(remember(stopsMemory.value, pick, 'shown', Date.now()));
  const place: Place = { id: p.c.id, name: p.c.name, kind: CAT_SHORT[p.cat], icon: 'marker', at: p.c.at };
  const what = p.c.cats.map((k) => CAT_SHORT[k]).join(' · ');
  prompt.value = {
    id: `parada:${p.c.id}`, title: p.c.name, detail: `${what}\n${label(pick, real)} · A ${fmtDist(Math.max(0, p.c.d - d))}\n${why}`,
    icons: p.c.cats.map((k) => CAT_ICON[k]), yes: 'Añadir parada', no: 'Descartar', until: Date.now() + 30_000,
    onYes: () => {
      keep(remember(stopsMemory.value, pick, 'accepted', Date.now()));
      void addStop(place);
    },
    onNo: () => keep(remember(stopsMemory.value, pick, 'dismissed', Date.now())),
  };
  if (settings.value.voice === 'all' && settings.value.stopsVoice) say({ text: `${CAT_SHORT[p.cat]} a ${fmtDist(Math.max(0, p.c.d - d))}, ${real ? '' : 'unos '}${fmtDur(detour)} de desvío.`, prio: 0 });
}

hooks.push({
  start() {
    cands = [];
    span = { route: '', from: -1, to: -1, at: 0 };
    driving = { since: Date.now(), still: 0, done: 0, m: 0, t: 0 };
    lastCheck = 0;
  },
  route() {
    span = { route: '', from: -1, to: -1, at: 0 };
  },
  end() {
    ctl?.abort();
    cands = [];
  },
  state(s, ses) {
    const st = settings.value;
    if (st.stopsFreq === 'off' || s.status !== 'going') return;
    const now = Date.now();
    // El tiempo al volante vuelve a cero al llegar a una parada o tras 10 minutos parado
    if (s.stopsDone !== driving.done) driving = { since: now, still: 0, done: s.stopsDone, m: 0, t: now };
    // Distancia conducida (la DGT habla de dos horas o 200 km)
    if (driving.t && now > driving.t) driving.m += Math.min(60, (now - driving.t) / 1000) * s.speed;
    driving.t = now;
    if (s.speed < 1) {
      if (!driving.still) driving.still = now;
      else if (now - driving.still > 10 * 60e3) driving = { ...driving, since: now, m: 0 };
    } else driving.still = 0;
    // Buscar más adelante cada 40 km, como mucho una vez cada 5 minutos
    const stale = span.route !== ses.route.id || s.d > span.from + 40_000;
    if (stale && now - span.at > 5 * 60e3) void fetchAhead(ses, s.d);
    if (busy || prompt.value || now - lastCheck < 20_000) return;
    lastCheck = now;
    const ctx: Context = { now, hour: new Date(now).getHours() + new Date(now).getMinutes() / 60, driven: (now - driving.since) / 1000, drivenM: driving.m, leftS: s.left, leftM: s.remaining, d: s.d, toNext: s.next ? s.toNext : Infinity, speed: s.speed };
    const pick = choose(cands, ctx, { freq: st.stopsFreq, cats: st.stopsCats, learn: st.stopsLearn, maxDetour: st.stopsMaxDetour }, stopsMemory.value);
    if (pick) void propose(pick, ses, s.at, s.left, s.d, reason(pick.cat, ctx));
  },
});

export { STOP_CATS };
