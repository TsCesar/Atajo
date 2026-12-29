/**
 * Copia de seguridad de lo que es de la persona: favoritos, sitios de Explore, colecciones, viajes y vehículos.
 * Al leerla se comprueba cada dato: el archivo puede venir de cualquier sitio.
 */
import { msg } from '../i18n/index.ts';
import { KIND_NAMES, type Sight } from '../api/explore.ts';
import { review } from '../truck/profiles.ts';
import { KINDS } from '../truck/profiles.ts';
import type { Truck } from '../truck/rules.ts';
import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { etaModel } from './eta.ts';
import { collections, marks, picks, restoreExplore, type Collection, type Mark } from './explore.ts';
import { save, saved, settings } from './settings.ts';
import { stopsMemory } from './smartstops.ts';
import { restoreTrips, trips, type SavedTrip } from './trip.ts';
import { putTruck, truckStore } from './truck.ts';

const MAX = 2000;
const txt = (x: unknown, n: number) => (typeof x === 'string' && x.trim() ? x.slice(0, n) : undefined);
const web = (x: unknown) => (typeof x === 'string' && /^https?:\/\//i.test(x) ? x.slice(0, 400) : undefined);
const num = (x: unknown, a: number, b: number) => (typeof x === 'number' && Number.isFinite(x) && x >= a && x <= b ? x : undefined);
function at(x: unknown): LngLat | null {
  if (!Array.isArray(x)) return null;
  const [lng, lat] = x.map(Number);
  return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lng, lat] : null;
}
const list = <T, U>(x: unknown, f: (v: T) => U | null, max = MAX): U[] => (Array.isArray(x) ? x.slice(0, max).flatMap((v) => f(v) ?? []) : []);
const place = (p: any): Place | null => {
  const c = at(p?.at), name = txt(p?.name, 120);
  return c && name ? { id: String(p.id ?? `pt:${c.join()}`).slice(0, 80), name, kind: txt(p.kind, 60), icon: typeof p.icon === 'string' && /^[a-z-]{1,30}$/.test(p.icon) ? p.icon : 'marker', address: txt(p.address, 200), at: c } : null;
};
const trail = (t: any): Sight['trail'] => { const km = num(t?.km, 0, 20000); return km === undefined ? undefined : { km, ...(t.ring === true ? { ring: true } : {}), ...(num(t.up, 0, 30000) ? { up: t.up } : {}), ...(txt(t.ref, 40) ? { ref: txt(t.ref, 40) } : {}), ...(/^[a-z]wn$/.test(t.net) ? { net: t.net } : {}), ...(t.gaps === true ? { gaps: true } : {}) }; };
const sight = (s: any): Sight | null => {
  const c = at(s?.at), name = txt(s?.name, 160), id = txt(s?.id, 80);
  if (!c || !name || !id || !(s.kind in KIND_NAMES)) return null;
  const img = web(s.image?.url);
  return { id, name, at: c, kind: s.kind, importance: num(s.importance, 0, 1) ?? 0, summary: txt(s.summary, 600), description: txt(s.description, 200), hours: txt(s.hours, 300), website: web(s.website), phone: txt(s.phone, 40), town: txt(s.town, 80), address: txt(s.address, 160), article: txt(s.article, 160), wd: /^Q\d+$/.test(s.wd) ? s.wd : undefined, heritage: txt(s.heritage, 80), price: num(s.price, 0, 5000), fee: s.fee === 'gratis' || s.fee === 'de pago' ? s.fee : undefined, wheelchair: ['sí', 'en parte', 'no'].includes(s.wheelchair) ? s.wheelchair : undefined, image: img && /^https:\/\/(upload|commons)\.wikimedia\.org\//.test(img) ? { url: img, file: txt(s.image.file, 200) } : undefined, cat: txt(s.cat, 60), ...(s.trail && trail(s.trail) ? { trail: trail(s.trail) } : {}), sources: ['datos'] };
};
const mark = (m: any): Mark | null => { const s = sight(m?.s); return s && (m.k === 'visitado' || m.k === 'pendiente') ? { s, k: m.k, t: num(m.t, 0, 1e14) ?? 0 } : null; };
const collection = (c: any): Collection | null => { const name = txt(c?.name, 60), id = txt(c?.id, 40); return name && id ? { id, name, t: num(c.t, 0, 1e14) ?? 0, list: list(c.list, sight, 500) } : null; };
const truck = (t: any): Truck | null => {
  if (!t || !(t.kind in KINDS)) return null;
  const x: Truck = { ...structuredClone(KINDS[t.kind as keyof typeof KINDS].make), id: txt(t.id, 40) ?? `t${Date.now()}`, name: txt(t.name, 60) ?? KINDS[t.kind as keyof typeof KINDS].label, kind: t.kind };
  for (const k of ['height', 'width', 'length', 'weight', 'mma', 'axle', 'axles', 'consumption'] as const) { const v = num(t[k], 0, 200); if (v !== undefined) x[k] = v; }
  if (typeof t.trailer === 'boolean') x.trailer = t.trailer;
  if (t.adr && typeof t.adr.on === 'boolean') x.adr = { on: t.adr.on, code: ['', 'B', 'C', 'D', 'E'].includes(t.adr.code) ? t.adr.code : '', water: !!t.adr.water };
  if (/^(euro[0-6]|cero)$/.test(t.euro)) x.euro = t.euro;
  if (['diesel', 'gasolina', 'gas', 'hibrido', 'enchufable'].includes(t.fuel)) x.fuel = t.fuel;
  return review(x).some((p) => p.bad) ? null : x;
};
/** Los viajes llevan su matriz de tiempos: se comprueba que cuadre con sus sitios. */
const trip = (t: any): SavedTrip | null => {
  if (!txt(t?.id, 40) || !Array.isArray(t.parts) || !t.parts.length || t.parts.length > 30 || typeof t.form !== 'object') return null;
  for (const p of t.parts) {
    const pool = list(p?.pool, sight, 400), n = pool.length + 1; // la salida y cada sitio
    if (!at(p?.stage?.at) || !Array.isArray(p.order) || !p.prefs || pool.length !== (p.pool?.length ?? -1)) return null;
    if (![p.mx?.min, p.mx?.m].every((m: unknown) => Array.isArray(m) && m.length === n && m.every((r) => Array.isArray(r) && r.length === n && r.every((v) => v === null || Number.isFinite(v))))) return null;
    p.pool = pool;
  }
  return { ...t, id: String(t.id).slice(0, 40), name: txt(t.name, 80) ?? msg('copia.viaje') };
};

export function makeBackup(): string {
  const s = settings.value;
  return JSON.stringify({ app: 'atajo', version: 3, date: new Date().toISOString(), settings: { ...s, trafficKey: s.trafficKey ? '(oculta)' : '' }, saved: saved.value, learning: { eta: etaModel.value, stops: stopsMemory.value }, explore: { picks: picks.value, marks: marks.value, collections: collections.value }, trips: trips.value, trucks: truckStore.value.list }, null, 1);
}

export interface Backup { home: Place | null; work: Place | null; favs: Place[]; picks: Sight[]; marks: Mark[]; collections: Collection[]; trips: SavedTrip[]; trucks: Truck[] }
/** Lee una copia. Lo que no es válido se ignora; null si no es una copia de Atajo. */
export function readBackup(text: string): Backup | null {
  let j: any;
  try { j = JSON.parse(text); } catch { return null; }
  if (!j || typeof j !== 'object' || j.app !== 'atajo') return null;
  const s = j.saved ?? {}, x = j.explore ?? {};
  return { home: place(s.home), work: place(s.work), favs: list(s.favs, place), picks: list(x.picks, sight, 200), marks: list(x.marks, mark, 1500), collections: list(x.collections, collection, 200), trips: list(j.trips, trip, 20), trucks: list(j.trucks, truck, 50) };
}
/** Añade lo de la copia a lo que ya hay, sin pisar nada. Devuelve cuántas cosas nuevas entran. */
export function restore(b: Backup): string {
  const cur = saved.peek(), fresh = <T,>(l: T[], have: T[], id: (x: T) => string) => { const ids = new Set(have.map(id)); return l.filter((v) => !ids.has(id(v))); };
  const favs = fresh(b.favs, cur.favs, (f) => f.id), tr = fresh(b.trips, trips.peek(), (t) => t.id), cs = fresh(b.trucks, truckStore.peek().list, (t) => t.id);
  save({ favs: [...cur.favs, ...favs], home: cur.home ?? b.home, work: cur.work ?? b.work });
  const sites = restoreExplore(b);
  if (tr.length) restoreTrips(tr);
  if (cs.length) putTruck({ list: [...truckStore.peek().list, ...cs] });
  const parts = [[favs.length, 'favorito', 'favoritos'], [sites, 'sitio', 'sitios'], [tr.length, 'viaje', 'viajes'], [cs.length, msg('copia.vehiculo'), msg('copia.vehiculos')]].filter(([n]) => n).map(([n, a, z]) => `${n} ${n === 1 ? a : z}`);
  return parts.length ? msg('copia.importado', { partes: parts.join(', ') }) : msg('copia.no_habia_nada_nuevo_en_la_copia');
}

/** Borra todo lo de Atajo en este teléfono, menos los mapas descargados, que se quitan desde su pantalla. */
export function wipe() {
  try { localStorage.clear(); for (const n of ['atajo', 'atajo-lugares', 'atajo-guias', 'atajo-vistas']) indexedDB.deleteDatabase(n); } catch { /* nada */ }
  location.reload();
}
