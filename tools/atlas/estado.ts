/**
 * Memoria entre generaciones: el estado anterior sirve para saber qué ha cambiado (aperturas, cierres,
 * traslados, horarios…) y para no borrar un sitio porque una fuente lo pierda un mes. Un JSON por línea.
 */
import fs from 'node:fs';
import { createGunzip, createGzip } from 'node:zlib';
import readline from 'node:readline';
import { SRC, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { appOf, Grid, meters, months, sameName, type Work } from './fusion.ts';
import { cut } from './limpieza.ts';
import { fold } from '../../web/src/search/text.ts';

export interface Row { p: AtlasPlace; ids: string[]; miss: number }
/** `inside`: solo esas filas (los países grandes se comparan por franjas, para que quepan en memoria). */
export async function readState(file: string, inside?: (at: [number, number]) => boolean): Promise<Map<string, Row>> {
  const out = new Map<string, Row>();
  if (!file || !fs.existsSync(file)) return out;
  for await (const l of readline.createInterface({ input: fs.createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
    if (!l) continue;
    const r = JSON.parse(l) as Row;
    if (!inside || inside(r.p.at)) out.set(r.p.id, r);
  }
  return out;
}
export function writeState(file: string, l: Row[]): Promise<void> {
  const z = createGzip({ level: 6 }), w = fs.createWriteStream(file);
  z.pipe(w);
  return new Promise(async (ok, no) => {
    w.on('close', () => ok()); w.on('error', no);
    // El trazado de una ruta a pie no hace falta para comparar, y pesa
    for (const r of l) if (!z.write(JSON.stringify(r, (k, v) => (k === 'linea' ? undefined : v)) + '\n')) await new Promise((f) => z.once('drain', f));
    z.end();
  });
}

export type ChangeKind = 'nuevo' | 'sucursal' | 'cerrado' | 'cerrado-temporal' | 'reabierto' | 'renombrado' | 'trasladado' | 'punto' | 'direccion' | 'horario' | 'telefono' | 'servicios' | 'desaparecido' | 'retirado';
export interface Change { k: ChangeKind; id: string; name: string; at: [number, number]; cat: string; town?: string; antes?: string; ahora?: string }
const norm = (s?: string) => fold(s ?? '');
/** Etiquetas que dicen qué ofrece un sitio. Solo se comparan entre dos versiones de OpenStreetMap: las demás fuentes no las traen. */
const OFFERS = /^(wheelchair|internet_access|takeaway|delivery|outdoor_seating|drive_through|toilets|changing_table|atm|self_service|reservation|air_conditioning|fee|charge|capacity(:.*)?|supervised|covered|compressed_air|car_wash|shower|fuel:.*|socket:.*|payment:.*|diet:.*|cuisine)$/;
const offers = (p: AtlasPlace) => Object.entries(p.tags ?? {}).filter(([k, v]) => OFFERS.test(k) && v).map(([k, v]) => `${k}=${v}`).sort();
const host = (w?: string) => (w ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[/?#].*$/, '');
/** Cuántas generaciones se conserva un sitio que ya no trae ninguna fuente. */
export const KEEP_MISSING = 2;

/**
 * Compara con la generación anterior. Devuelve los cambios y los sitios desaparecidos que se conservan. Por franjas: `prev`
 * trae también lo que está junto a los límites, `beside` es lo nuevo de las franjas vecinas (solo para no dar por
 * desaparecido lo que se ha movido unos metros al otro lado) y `mine` dice qué filas antiguas son de esta.
 */
export function diff(prev: Map<string, Row>, now: Work[], ymNow: number, o: { beside?: Work[]; mine?: (at: [number, number]) => boolean } = {}): { changes: Change[]; kept: Row[]; rows: Row[] } {
  const changes: Change[] = [], kept: Row[] = [], rows: Row[] = [];
  const byAlias = new Map<string, Row>();
  for (const r of prev.values()) for (const i of r.ids) byAlias.set(i, r);
  const used = new Set<Row>();
  const add = (k: ChangeKind, p: AtlasPlace, antes?: string, ahora?: string) => changes.push({ k, id: p.id, name: p.name, at: p.at, cat: p.cat, town: p.town, antes, ahora });
  const fresh: Work[] = [];
  for (const p of now) {
    const ids = [...new Set(p.ids ?? [p.id])];
    rows.push({ p: clean(p), ids, miss: 0 });
    if (!prev.size) continue;
    const was = ids.map((i) => byAlias.get(i)).filter((r): r is Row => !!r), old = was[0];
    if (!old) { fresh.push(p); continue; }
    // Todas: dos fichas de antes que ahora son una no han desaparecido. Con solo la primera, los repetidos ya unidos volvían como «información antigua»
    for (const r of was) used.add(r);
    const o = old.p;
    if (o.since && months(o.since, ymNow) <= 6) rows[rows.length - 1].p.since = o.since;
    if (o.state !== 'cerrado' && p.state === 'cerrado') add('cerrado', p, o.state);
    else if (o.state !== 'temporal' && p.state === 'temporal') add('cerrado-temporal', p, o.state);
    else if ((o.state === 'cerrado' || o.state === 'temporal') && (p.state === 'confirmado' || p.state === 'unico')) add('reabierto', p, o.state);
    if (o.name && p.name && norm(o.name) !== norm(p.name) && sameName({ ...o } as Work, { ...p, tk: undefined }) < 0.6) add('renombrado', p, o.name, p.name);
    const d = meters(o.at, p.at);
    // Un registro que corrige unas coordenadas no es una mudanza: la misma dirección, o un salto a otra comarca
    const fixed = d > 20000 || (!!o.addr && !!p.addr && norm(o.addr) === norm(p.addr));
    if (d > 150 && fixed) add('punto', p, o.at.join(', '), `a ${Math.round(d)} m`);
    else if (d > 150 && !/^(place|natural|landuse|leisure):/.test(p.cat)) add('trasladado', p, `${o.addr ?? ''} (${o.at.join(', ')})`, `${p.addr ?? ''} a ${Math.round(d)} m`);
    else if (o.addr && p.addr && norm(o.addr) !== norm(p.addr)) add('direccion', p, o.addr, p.addr);
    if (o.hours && p.hours && o.hours !== p.hours) add('horario', p, o.hours, p.hours);
    if (o.src & p.src & SRC.osm) {
      const x = offers(o), y = offers(p), less = x.filter((v) => !y.includes(v)), more = y.filter((v) => !x.includes(v));
      if (less.length || more.length) add('servicios', p, cut(less.join('; '), 160) || undefined, cut(more.join('; '), 160) || undefined);
    }
    if (o.phone && p.phone && o.phone.replace(/\D/g, '').slice(-9) !== p.phone.replace(/\D/g, '').slice(-9)) add('telefono', p, o.phone, p.phone);
  }
  if (!prev.size) return { changes, kept, rows };
  // Nuevos: si uno que falta o que acaba de cerrar se llama igual y tiene el mismo teléfono o web a menos de 20 km, es un traslado
  for (const p of o.beside ?? []) for (const i of p.ids ?? [p.id]) { const r = byAlias.get(i); if (r) used.add(r); }
  const gone = [...prev.values()].filter((r) => !used.has(r) && (!o.mine || o.mine(r.p.at)));
  const g = new Map<string, Row[]>();
  const key = (p: AtlasPlace) => { const t = (p.phone ?? '').replace(/\D/g, '').slice(-9); return t.length >= 8 ? `t${t}` : p.web ? `w${p.web.toLowerCase().replace(/^www\./, '')}` : ''; };
  for (const r of [...gone, ...[...used].filter((x) => x.p.phone || x.p.web)]) { const k = key(r.p); if (k) (g.get(k) ?? g.set(k, []).get(k)!).push(r); }
  // Marcas y webs que ya estaban: lo nuevo con esa marca, o con ese nombre y esa web, es otra sucursal
  const chain = new Set<string>();
  for (const r of prev.values()) { if (r.p.brand) chain.add(`b${norm(r.p.brand)}`); if (r.p.web && r.p.name) chain.add(`w${host(r.p.web)} ${norm(r.p.name)}`); }
  const moved = new Set<Row>();
  const row = new Map(rows.map((r) => [r.p.id, r]));
  for (const p of fresh) {
    const k = key(p), from = k ? g.get(k)?.find((r) => { const d = meters(r.p.at, p.at); return d > 60 && d < 20000 && (gone.includes(r) || row.get(r.p.id)?.p.state === 'cerrado') && sameName({ ...r.p } as Work, p) >= 0.8; }) : undefined;
    row.get(p.id)!.p.since = ymNow;
    if (from) { moved.add(from); add('trasladado', p, `${from.p.addr ?? ''} (${from.p.at.join(', ')})`, p.addr); }
    else if ((p.brand && chain.has(`b${norm(p.brand)}`)) || (p.web && p.name && chain.has(`w${host(p.web)} ${norm(p.name)}`))) add('sucursal', p, undefined, p.brand ?? p.name);
    else add('nuevo', p);
  }
  // Lo que ha desaparecido no se borra a la primera: se conserva con menos fiabilidad y marcado como antiguo
  const grid = new Grid<Work>();
  for (const p of now) grid.add(p);
  for (const p of o.beside ?? []) grid.add(p);
  for (const r of gone) {
    if (moved.has(r)) continue;
    if (r.p.state === 'cerrado' || r.miss + 1 > KEEP_MISSING) { add('retirado', r.p); continue; }
    // Si en el mismo punto ya hay otro sitio del mismo tipo, es que ha cambiado de manos: no se duplica
    if ([...grid.near(r.p.at, 25)].some(([o]) => appOf(o) && appOf(o) === appOf({ ...r.p } as Work))) { add('retirado', r.p); continue; }
    if (!r.miss) add('desaparecido', r.p);
    const k: Row = { p: { ...r.p, state: r.p.state === 'temporal' ? 'temporal' : 'antiguo', q: Math.max(5, Math.round(r.p.q * 0.7)) }, ids: r.ids, miss: r.miss + 1 };
    kept.push(k); rows.push(k);
  }
  return { changes, kept, rows };
}

const FIELDS = ['id', 'name', 'at', 'cat', 'q', 'state', 'date', 'src', 'addr', 'town', 'muni', 'pc', 'phone', 'web', 'hours', 'brand', 'alt', 'imp', 'wd', 'tags', 'since'] as const;
/** Solo los campos del paquete (sin los de trabajo de la fusión). */
export function clean(p: Work): AtlasPlace {
  const o: any = {};
  for (const k of FIELDS) if (p[k] !== undefined && p[k] !== null && (p[k] as unknown) !== '') o[k] = p[k];
  o.name ??= '';
  o.cat ??= '';
  // La web de un sitio es la suya: un artículo de Wikipedia va aparte
  if (o.web && /(^|\.)(wikipedia|wikidata)\.org/i.test(o.web)) delete o.web;
  return o;
}
