/**
 * Restricciones a vehículos pesados: qué dicen las señales registradas en OpenStreetMap y si un camión
 * concreto puede pasar. La misma regla sirve para calcular rutas sin conexión, para comprobar las que se
 * calculan en línea y para explicar por qué una vía no vale. Significado de cada señal y norma que la define,
 * en docs/camiones-normativa.md.
 *
 * Una regla es un objeto corto (así viaja en los mapas):
 *   h gálibo, w anchura, l longitud (m) · t masa en carga, a por eje, b por eje doble, r MMA (toneladas)
 *   g camiones: no | destino | permiso | mal | si | ruta · ga articulados: no · re con remolque: no
 *   z mercancías peligrosas, za contaminantes del agua: no | destino | ruta · tc categoría del túnel (A-E)
 *   v velocidad máxima para camiones · c condiciones («hgv=no @ (22:00-06:00)») · f / k: solo en un sentido
 */
import { dec, msg, weekdays } from '../i18n/index.ts';
import { openState } from '../util/hours.ts';

export interface Rule {
  h?: number; w?: number; l?: number; t?: number; a?: number; b?: number; r?: number;
  g?: 'no' | 'destino' | 'permiso' | 'mal' | 'si' | 'ruta'; ga?: 'no'; re?: 'no';
  z?: 'no' | 'destino' | 'ruta'; za?: 'no' | 'destino' | 'ruta'; tc?: 'A' | 'B' | 'C' | 'D' | 'E';
  v?: number; c?: string[]; f?: Rule; k?: Rule;
}
export type TruckKind = 'rigido' | 'tractora' | 'remolque' | 'articulado' | 'cisterna' | 'trenCarretera' | 'furgoneta' | 'autocaravana';
/** Furgonetas y autocaravanas: medidas grandes, pero ni señales de camión ni tacógrafo (salvo lo que se indica en cada sitio). */
export const isLight = (t: Pick<Truck, 'kind'>) => t.kind === 'furgoneta' || t.kind === 'autocaravana';
/** Código de restricción en túneles del ADR (columna 15 de la tabla A) */
export type TunnelCode = '' | 'B' | 'C' | 'D' | 'E';
export interface Truck {
  id: string;
  name: string;
  kind: TruckKind;
  /** metros */
  height: number; width: number; length: number;
  /** toneladas: masa real en este viaje, masa máxima autorizada (del conjunto si lleva remolque) y eje más cargado */
  weight: number; mma: number; axle: number;
  axles: number;
  trailer: boolean;
  adr: { on: boolean; code: TunnelCode; water: boolean };
  /** norma de emisiones: euro0 … euro6, o cero */
  euro: string;
  /** qué quema; sin decirlo, gasóleo */
  fuel?: 'diesel' | 'gasolina' | 'gas' | 'hibrido' | 'enchufable';
  /** litros cada 100 km, para los costes */
  consumption: number;
}

export type IssueKind = 'altura' | 'anchura' | 'longitud' | 'masa' | 'eje' | 'mma' | 'prohibido' | 'permiso' | 'destino' | 'adr' | 'agua' | 'tunel' | 'horario' | 'justo' | 'desaconsejado';
export interface Issue {
  kind: IssueKind;
  /** impide pasar; si no, es un aviso */
  hard: boolean;
  limit?: number | string;
  have?: number | string;
  text: string;
}
const n1 = (x: number) => dec(x, 2);
/** Margen con el que un gálibo ya se avisa aunque quepa (metros). */
export const TIGHT = 0.15;

/** ¿Le toca una regla «hgv»? A los vehículos de mercancías de más de 3,5 t de masa máxima autorizada. */
const isHgv = (t: Truck) => t.mma > 3.5 && t.kind !== 'autocaravana';
const joined = (t: Truck) => t.trailer || t.kind === 'articulado' || t.kind === 'trenCarretera' || t.kind === 'remolque';

function basic(r: Rule, t: Truck, out: Issue[]) {
  const over = (kind: IssueKind, lim: number | undefined, have: number, txt: string, unit: string) => { if (lim !== undefined && have > lim + 1e-6) out.push({ kind, hard: true, limit: lim, have, text: msg('camion.maxima_tu_vehiculo', { que: txt, n1: n1(lim), unidad: unit, n12: n1(have) }) }); };
  over('altura', r.h, t.height, msg('camion.altura'), 'm');
  if (r.h !== undefined && t.height <= r.h && r.h - t.height < TIGHT) out.push({ kind: 'justo', hard: false, limit: r.h, have: t.height, text: msg('camion.galibo_muy_justo_m_para_m_de_altura', { n1: n1(r.h), n12: n1(t.height) }) });
  over('anchura', r.w, t.width, msg('camion.anchura'), 'm');
  over('longitud', r.l, t.length, msg('camion.longitud'), 'm');
  over('masa', r.t, t.weight, msg('camion.masa_en_carga'), 't');
  over('eje', r.a, t.axle, msg('camion.masa_por_eje'), 't');
  // La señal R-107 es para vehículos de mercancías: a una autocaravana se le avisa, no se le cierra
  if (r.r !== undefined && t.mma > r.r) out.push(t.kind === 'autocaravana' ? { kind: 'mma', hard: false, limit: r.r, have: t.mma, text: msg('camion.prohibido_a_camiones_de_mas_de_t', { n1: n1(r.r) }) } : { kind: 'mma', hard: true, limit: r.r, have: t.mma, text: msg('camion.prohibido_a_vehiculos_de_mercancias_de', { n1: n1(r.r) }) });
  if (isHgv(t)) {
    if (r.g === 'no') out.push({ kind: 'prohibido', hard: true, text: msg('camion.prohibido_el_paso_a_camiones') });
    else if (r.g === 'permiso') out.push({ kind: 'permiso', hard: true, text: msg('camion.camiones_solo_con_autorizacion') });
    else if (r.g === 'destino') out.push({ kind: 'destino', hard: false, text: msg('camion.camiones_solo_para_carga_descarga_o') });
    else if (r.g === 'mal') out.push({ kind: 'desaconsejado', hard: false, text: msg('camion.via_desaconsejada_para_camiones') });
  }
  if (r.ga === 'no' && joined(t)) out.push({ kind: 'prohibido', hard: true, text: msg('camion.prohibido_a_vehiculos_articulados') });
  if (r.re === 'no' && joined(t)) out.push({ kind: 'prohibido', hard: true, text: msg('camion.prohibido_con_remolque') });
  if (t.adr.on) {
    if (r.z === 'no') out.push({ kind: 'adr', hard: true, text: msg('camion.prohibido_a_mercancias_peligrosas') });
    else if (r.z === 'destino') out.push({ kind: 'destino', hard: false, text: msg('camion.mercancias_peligrosas_solo_con_destino') });
    if (r.za === 'no' && t.adr.water) out.push({ kind: 'agua', hard: true, text: msg('camion.prohibido_a_cargas_que_contaminan_el') });
    // ADR 8.6.4: el código B no puede pasar por túneles B, C, D ni E; el C, por C, D ni E; el D, por D ni E; el E, solo por E
    if (r.tc && r.tc !== 'A') {
      if (t.adr.code && r.tc >= t.adr.code) out.push({ kind: 'tunel', hard: true, limit: r.tc, have: t.adr.code, text: msg('camion.tunel_de_categoria_tu_carga_codigo_no', { tc: r.tc, codigo: t.adr.code }) });
      else if (!t.adr.code) out.push({ kind: 'tunel', hard: false, limit: r.tc, text: msg('camion.tunel_de_categoria_indica_el_codigo_de', { tc: r.tc }) });
    }
  }
}

/** «no @ (22:00-06:00)», «no @ (weight>7.5 AND Sa,Su)»: ¿se cumple la condición? null si no se entiende. */
export function conditionHolds(cond: string, t: Truck, when: Date): boolean | null {
  let known = true, all = true;
  for (const part of cond.replace(/^\s*\(|\)\s*$/g, '').split(/\s+AND\s+/i)) {
    const p = part.trim().replace(/^\(|\)$/g, '');
    const m = /^(weight|weightrating|maxweightrating|axleload|height|width|length|axles)\s*(<=|>=|<|>|=)\s*([\d.]+)/i.exec(p);
    if (m) {
      const k = m[1].toLowerCase(), v = k === 'weight' ? t.weight : k.endsWith('weightrating') ? t.mma : k === 'axleload' ? t.axle : k === 'height' ? t.height : k === 'width' ? t.width : k === 'length' ? t.length : t.axles, x = Number(m[3]);
      if (!(m[2] === '>' ? v > x : m[2] === '>=' ? v >= x : m[2] === '<' ? v < x : m[2] === '<=' ? v <= x : v === x)) all = false;
      continue;
    }
    if (/^(delivery|destination|loading|permit|local|residents)$/i.test(p)) { all = false; continue; }
    if (/^trailer$/i.test(p)) { if (!joined(t)) all = false; continue; }
    if (/^hazmat$/i.test(p)) { if (!t.adr.on) all = false; continue; }
    const o = /\d{1,2}:\d{2}|\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/.test(p) ? openState(/\d{1,2}:\d{2}/.test(p) ? p : `${p} 00:00-24:00`, when) : null;
    if (!o) known = false;
    else if (!o.open) all = false;
  }
  return !all ? false : known ? true : null;
}

function conditional(list: string[], t: Truck, when: Date, out: Issue[]) {
  for (const s of list) {
    const eq = s.indexOf('='), key = s.slice(0, eq), rest = s.slice(eq + 1);
    // Varios valores: «no @ (Mo-Fr 07:00-09:00); destination @ (…)»: manda el último que se cumple
    for (const clause of rest.split(/;\s*(?=[^()]*@)/)) {
      const m = /^\s*([^@]+?)\s*@\s*(.+)$/.exec(clause);
      if (!m) continue;
      const v = m[1].trim(), r: Rule = {}, num = parseFloat(v.replace(',', '.'));
      if (/^(hgv|goods)/.test(key)) r.g = v === 'no' ? 'no' : v === 'destination' || v === 'delivery' ? 'destino' : undefined;
      else if (/^hazmat/.test(key)) r.z = v === 'no' ? 'no' : undefined;
      else if (/^maxweightrating/.test(key) && num > 0) r.r = num;
      else if (/^maxweight/.test(key) && num > 0) r.t = num;
      else if (/^maxheight/.test(key) && num > 0) r.h = num;
      else if (/^maxlength/.test(key) && num > 0) r.l = num;
      else if (/^maxaxleload/.test(key) && num > 0) r.a = num;
      const hit: Issue[] = [];
      basic(r, t, hit);
      if (!hit.some((x) => x.hard)) continue;
      const holds = conditionHolds(m[2], t, when);
      if (holds === true) out.push(...hit.filter((x) => x.hard).map((x) => ({ ...x, text: `${x.text} (${human(m[2])})` })));
      else if (holds === null || /\d{1,2}:\d{2}/.test(m[2])) out.push({ kind: 'horario', hard: false, text: msg('camion.restriccion_con_horario', { texto: hit[0].text.toLowerCase(), cuando: human(m[2]) }) });
    }
  }
}
/** Condición de OpenStreetMap en español llano. */
export const human = (c: string) => c.replace(/^\s*\(|\)\s*$/g, '').replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su)\b/g, (d) => weekdays('short')[['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].indexOf(d)]).replace(/\bPH\b/g, msg('horas.festivos')).replace(/\bAND\b/g, msg('camion.y')).replace(/weightrating\s*>\s*([\d.]*)/g, (_, x: string) => msg('camion.mas_de_t_mma', { n: x })).replace(/weight\s*>\s*([\d.]*)/g, (_, x: string) => msg('camion.mas_de_t', { n: x })).trim();

/** Todo lo que una regla le dice a un camión en un sentido de la marcha (1 el del dibujo, -1 el contrario). */
export function evaluate(r: Rule, dir: 1 | -1, t: Truck, when = new Date()): Issue[] {
  const out: Issue[] = [], side = dir === 1 ? r.f : r.k;
  // Lo específico de un sentido manda sobre lo general
  basic(side ? { ...r, ...side, f: undefined, k: undefined } : r, t, out);
  if (r.c?.length) conditional(r.c, t, when, out);
  return out;
}
export const forbids = (l: Issue[]) => l.some((x) => x.hard);

// --- de las etiquetas de OpenStreetMap a la regla (igual que truck_row en tools/mundo/grafo.cpp) ----------------------
export function measure(raw: string, weight: boolean): number {
  const m = /^([\d.]+)\s*(.*)$/.exec(raw.trim().toLowerCase().replace(/,/g, '.'));
  const a = m ? parseFloat(m[1]) : 0, u = m?.[2].trim() ?? '';
  if (!(a > 0)) return 0;
  if (weight) return u === '' || u === 't' || u === 'tonnes' ? a : u === 'kg' ? a / 1000 : u.startsWith('lb') ? a * 0.00045359237 : /^(st|tons?)$/.test(u) ? a * 0.90718474 : 0;
  if (u === '' || u === 'm' || u === 'metres' || u === 'meters') return a;
  if (u === 'cm') return a / 100;
  if (u === 'ft') return a * 0.3048;
  if (u[0] === "'") return a * 0.3048 + (parseFloat(u.slice(1)) || 0) * 0.0254;
  return 0;
}
const DIM: [string, 'h' | 'w' | 'l' | 't' | 'a' | 'r' | 'b', boolean][] = [['maxheight', 'h', false], ['maxheight:physical', 'h', false], ['maxheight:hgv', 'h', false], ['maxwidth', 'w', false], ['maxwidth:physical', 'w', false], ['maxlength', 'l', false], ['maxlength:hgv', 'l', false], ['maxweight', 't', true], ['maxweight:hgv', 't', true], ['maxaxleload', 'a', true], ['maxweightrating', 'r', true], ['maxweightrating:hgv', 'r', true], ['maxbogieweight', 'b', true]];
export function ruleOf(t: Record<string, string>): Rule | null {
  const part = (suf: string): Rule => {
    const r: Rule = {};
    for (const [k, id, w] of DIM) if (t[k + suf]) { const x = Math.round(measure(t[k + suf], w) * 100) / 100; if (x > 0) r[id] = r[id] ? Math.min(r[id]!, x) : x; }
    const h = t['hgv' + suf] ?? (suf === '' && t.goods === 'no' ? 'no' : '');
    if (h === 'no' || h === 'private') r.g = 'no';
    else if (h === 'unsuitable' || h === 'discouraged') r.g = 'mal';
    else if (h === 'destination' || h === 'delivery' || h === 'local' || h === 'customers') r.g = 'destino';
    else if (h === 'permit') r.g = 'permiso';
    else if (h === 'yes') r.g = 'si';
    else if (h === 'designated' || h === 'official') r.g = 'ruta';
    return r;
  };
  const r = part(''), f = part(':forward'), k = part(':backward');
  if (t.hgv_articulated === 'no') r.ga = 'no';
  if (t.trailer === 'no') r.re = 'no';
  const hz = (v?: string) => (v === 'no' ? 'no' : v === 'destination' ? 'destino' : v === 'designated' ? 'ruta' : undefined);
  if (hz(t.hazmat)) r.z = hz(t.hazmat);
  if (hz(t['hazmat:water'])) r.za = hz(t['hazmat:water']);
  for (const x of ['tunnel:category', 'hazmat:tunnel_category', 'adr:tunnel_category']) if (/^[A-E].?$/i.test(t[x] ?? '')) r.tc = t[x][0].toUpperCase() as Rule['tc'];
  if (!r.tc) for (const c of ['B', 'C', 'D', 'E'] as const) if (t[`hazmat:${c}`] === 'no') { r.tc = c; break; }
  const v = /^(\d+)$/.exec(t['maxspeed:hgv'] ?? '');
  if (v) r.v = Math.min(250, Number(v[1]));
  const c = Object.keys(t).filter((x) => /^(hgv|maxweight|maxheight|maxlength|maxaxleload|hazmat|goods).*:conditional/.test(x)).map((x) => `${x.slice(0, x.indexOf(':conditional'))}=${t[x].slice(0, 200)}`).sort();
  if (Object.keys(f).length) r.f = f;
  if (Object.keys(k).length) r.k = k;
  if (c.length) r.c = c;
  return Object.keys(r).length ? r : null;
}
