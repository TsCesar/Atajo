/**
 * Comprobar un sitio en el momento, al abrir su ficha: la versión de ahora mismo en OpenStreetMap y, si la
 * persona lo pide, lo que el propio negocio publica en su web para los buscadores (schema.org). Nunca
 * bloquea la ficha: primero se enseña lo que hay y, si algo ha cambiado, se actualiza.
 */
import { READS_IN } from '../i18n/index.ts';
import { NOMINATIM } from '../search/engine.ts';
import { getJson, request } from '../api/http.ts';
import { nominatimTurn } from '../api/search.ts';
import type { Place } from '../types.ts';

export interface Check { tags: Record<string, string>; /** el objeto ya no existe o ya no es un sitio abierto */ gone?: 'borrado' | 'cerrado'; changed: string[]; source: 'mapa' | 'web' }
const memo = new Map<string, { t: number; c: Check | null }>();
const LABEL: Record<string, string> = { opening_hours: 'horario', phone: 'teléfono', website: 'web', name: 'nombre' };

/** Lo que dice ahora OpenStreetMap de un sitio (una petición por segundo, y como mucho una al día por sitio). */
export async function checkOsm(p: Place, signal?: AbortSignal): Promise<Check | null> {
  const id = p.osm && /^([nwr])(\d+)$/.exec(p.osm);
  if (!id) return null;
  const hit = memo.get(p.osm!);
  if (hit && Date.now() - hit.t < 86400e3) return hit.c;
  await nominatimTurn(signal);
  const j = await getJson(`${NOMINATIM}/lookup?osm_ids=${id[1].toUpperCase()}${id[2]}&format=jsonv2&extratags=1&namedetails=1&accept-language=${READS_IN}`, { signal, timeout: 9000 });
  const r = Array.isArray(j) ? j[0] : null;
  const c = r ? compare(p, { ...(r.extratags ?? {}), ...(r.name ? { name: r.name } : {}) }, 'mapa') : ({ tags: {}, gone: 'borrado', changed: [], source: 'mapa' } as Check);
  if (r && /^(disused|abandoned|was)$/.test(String(r.category ?? ''))) c.gone = 'cerrado';
  memo.set(p.osm!, { t: Date.now(), c });
  while (memo.size > 200) memo.delete(memo.keys().next().value!);
  return c;
}
/** Diferencias entre lo que se enseña y lo que se acaba de leer. */
export function compare(p: Place, fresh: Record<string, string>, source: Check['source']): Check {
  const old = p.tags ?? {}, tags: Record<string, string> = {}, changed: string[] = [];
  const norm = (k: string, v?: string) => (k === 'phone' ? (v ?? '').replace(/\D/g, '').slice(-9) : k === 'website' ? (v ?? '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '').toLowerCase() : (v ?? '').trim().toLowerCase());
  const get: Record<string, string | undefined> = { opening_hours: fresh.opening_hours, phone: fresh.phone ?? fresh['contact:phone'], website: fresh.website ?? fresh['contact:website'], wheelchair: fresh.wheelchair, name: fresh.name };
  for (const [k, v] of Object.entries(get)) {
    if (!v) continue;
    const was = k === 'name' ? p.name : k === 'phone' ? old.phone ?? old['contact:phone'] : k === 'website' ? old.website ?? old['contact:website'] : old[k];
    if (norm(k, v) === norm(k, was)) continue;
    if (k !== 'name') tags[k] = v;
    if (LABEL[k]) changed.push(LABEL[k]);
  }
  return { tags, changed, source };
}

// --- la web del negocio (schema.org) -------------------------------------------------------------------------

const DAY: Record<string, string> = { monday: 'Mo', tuesday: 'Tu', wednesday: 'We', thursday: 'Th', friday: 'Fr', saturday: 'Sa', sunday: 'Su', mo: 'Mo', tu: 'Tu', we: 'We', th: 'Th', fr: 'Fr', sa: 'Sa', su: 'Su' };
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const dayOf = (s: unknown) => DAY[String(s ?? '').split('/').pop()!.toLowerCase()];
const hm = (s: unknown) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s ?? '')); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };

/** openingHoursSpecification u openingHours → formato opening_hours de OpenStreetMap, o null si no se entiende. */
export function schemaHours(n: any): string | null {
  const per = new Map<string, string[]>();
  const spec = [n?.openingHoursSpecification].flat().filter(Boolean);
  for (const s of spec) {
    // Las excepciones con fechas (festivos, vacaciones) no son el horario habitual
    if (s.validFrom || s.validThrough) continue;
    const o = hm(s.opens), c = hm(s.closes);
    for (const d of [s.dayOfWeek].flat().map(dayOf).filter(Boolean)) if (o && c) (per.get(d) ?? per.set(d, []).get(d)!).push(o === '00:00' && (c === '00:00' || c === '23:59') ? '00:00-24:00' : `${o}-${c}`);
  }
  if (!per.size) {
    // «Mo-Fr 09:00-14:00»: ya es casi el mismo formato
    const l = [n?.openingHours].flat().filter((x): x is string => typeof x === 'string' && /^(Mo|Tu|We|Th|Fr|Sa|Su)[\w,\- ]*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}/.test(x.trim()));
    return l.length ? l.map((x) => x.trim().replace(/\s*-\s*/g, '-')).join('; ') : null;
  }
  const groups: { days: string[]; h: string }[] = [];
  for (const d of WEEK) {
    const h = (per.get(d) ?? []).sort().join(',') || 'off', last = groups[groups.length - 1];
    if (last?.h === h) last.days.push(d); else groups.push({ days: [d], h });
  }
  return groups.map((g) => `${g.days.length > 1 ? `${g.days[0]}-${g.days[g.days.length - 1]}` : g.days[0]} ${g.h}`).join('; ');
}
const BUSINESS = /Business|Restaurant|Store|Hotel|Bar|Cafe|Pharmacy|Museum|Organization|Shop|Place|Attraction|Gym|Clinic|Dentist|Library|Lodging|FoodEstablishment|Bakery|AutoRepair|GasStation|Supermarket/i;
/** Datos de negocio en el HTML de una página. */
export function readSchema(html: string): any[] {
  const out: any[] = [];
  const walk = (x: any, deep = 0) => {
    if (!x || typeof x !== 'object' || deep > 5) return;
    if (Array.isArray(x)) return x.forEach((y) => walk(y, deep + 1));
    if ([x['@type']].flat().some((t) => typeof t === 'string' && BUSINESS.test(t))) out.push(x);
    if (x['@graph']) walk(x['@graph'], deep + 1);
    for (const k of ['department', 'location', 'subOrganization', 'mainEntity']) if (x[k]) walk(x[k], deep + 1);
  };
  for (const m of html.matchAll(/<script[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) { try { walk(JSON.parse(m[1].trim())); } catch { /* bloque mal escrito */ } }
  return out;
}
/** Lee la web del negocio, solo cuando la persona lo pide. */
export async function checkWeb(p: Place, signal?: AbortSignal): Promise<Check | null> {
  const w = p.tags?.website ?? p.tags?.['contact:website'];
  if (!w || !/^https?:\/\//i.test(w)) return null;
  const html = (await (await request(w.replace(/^http:/i, 'https:'), { signal, timeout: 9000, headers: { Accept: 'text/html' } })).text()).slice(0, 3e6);
  const l = readSchema(html), zip = p.tags?.['addr:postcode'];
  // Una cadena publica muchas tiendas: la del mismo código postal o, si solo hay una, esa
  const mine = l.find((x) => zip && String(x.address?.postalCode ?? '').trim() === zip) ?? (l.filter((x) => schemaHours(x) || x.telephone).length === 1 ? l.find((x) => schemaHours(x) || x.telephone) : null);
  if (!mine) return null;
  const f: Record<string, string> = {}, h = schemaHours(mine);
  if (h) f.opening_hours = h;
  if (typeof mine.telephone === 'string') f.phone = mine.telephone;
  return h || f.phone ? compare(p, f, 'web') : null;
}
