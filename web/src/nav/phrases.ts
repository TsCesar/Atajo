import { cap, clock, lang, listAnd, msg, num, several, when, type Key } from '../i18n/index.ts';
import { MILE, miles, unit } from '../i18n/units.ts';
import type { Lane, Maneuver, Mode } from '../types.ts';

/**
 * Textos de las instrucciones, en pantalla y en voz. En español se tutea y se habla como un copiloto. Cada maniobra es un mensaje entero y las que llevan vía
 * o destino, un patrón («{accion} por {via}»): así cada idioma pone las palabras en su orden.
 */

const LA = new Set('calle avenida avda. plaza plazuela ronda carretera autovía autopista glorieta travesía cuesta vía rotonda rambla avinguda plaça rúa rua praza estrada costanilla senda vereda urbanización alameda circunvalación corredera gran'.split(' '));
const EL = new Set('paseo camino callejón puente túnel bulevar pasaje parque polígono carrer passeig camí pasadizo acceso viaducto paso camiño carreró'.split(' '));
const KEEP = new Set(['gran']);

export const isRef = (s: string) => /^[A-Z]{1,4}-?\s?\d+[A-Za-z]?$/.test(s);

/** "Calle de Alcalá" -> "la calle de Alcalá", "A-7" -> "la A-7". Solo en español: en los demás idiomas la vía se dice como se llama. */
export function withArticle(name: string): string {
  if (lang !== 'es') return name;
  if (isRef(name)) return `la ${name}`;
  const [w, ...rest] = name.split(' ');
  const k = w.toLowerCase();
  const art = LA.has(k) ? 'la' : EL.has(k) ? 'el' : null;
  if (!art || !rest.length) return name;
  return `${art} ${KEEP.has(k) ? w : k} ${rest.join(' ')}`;
}

const ORD = several('guia.ordinales');
export const ordinal = (n: number) => ORD[n - 1] ?? '';

export { num as fmtN };

/** Distancia para la pantalla. */
export function fmtDist(m: number): string {
  if (m < 0) m = 0;
  if (miles.value) {
    const near = miles.value === 'ft' ? m * 3.28084 : m * 1.09361, mi = m / MILE;
    if (mi < 0.19) return unit(Math.round(near / (near < 95 ? 10 : 50)) * (near < 95 ? 10 : 50), miles.value === 'ft' ? 'foot' : 'yard');
    return unit(mi < 9.95 ? mi : Math.round(mi), 'mile', 1);
  }
  if (m < 95) return unit(Math.round(m / 10) * 10, 'meter');
  if (m < 975) return unit(Math.round(m / 50) * 50, 'meter');
  return m < 9950 ? unit(m / 1000, 'kilometer', 1) : unit(Math.round(m / 1000), 'kilometer');
}

/** Distancia para la voz. */
export function sayDist(m: number): string {
  if (miles.value) {
    const near = miles.value === 'ft' ? m * 3.28084 : m * 1.09361, mi = m / MILE, half = Math.round(mi * 2) / 2;
    if (mi < 0.19) return msg(miles.value === 'ft' ? 'guia.pies' : 'guia.yardas', { n: Math.max(10, Math.round(near / (near < 100 ? 10 : 50)) * (near < 100 ? 10 : 50)) });
    if (mi < 0.375) return msg('guia.cuarto_milla');
    if (mi < 0.75) return msg('guia.media_milla');
    return half < 10 && half % 1 ? msg('guia.millas_y_media', { n: Math.floor(half) }) : msg('guia.millas', { n: Math.round(half < 10 ? half : mi) });
  }
  if (m < 100) return msg('guia.metros', { n: Math.max(10, Math.round(m / 10) * 10) });
  if (m < 950) return msg('guia.metros', { n: Math.round(m / 50) * 50 });
  const km = Math.round(m / 500) / 2;
  if (km < 10 && km % 1) return msg('guia.km_y_medio', { n: Math.floor(km) });
  return msg('guia.km', { n: Math.max(1, Math.round(km < 10 ? km : m / 1000)) });
}

export function fmtDur(s: number): string {
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return unit(min, 'minute');
  const h = Math.floor(min / 60), r = min % 60;
  return r ? `${unit(h, 'hour')} ${unit(r, 'minute')}` : unit(h, 'hour');
}

export const fmtClock = clock;

/** Día de unos datos. «2026-12-22» es ese día en cualquier parte: leído como fecha a secas, en América salía el 21. */
export const fmtDay = (d: string | number, short = false) =>
  when(new Date(typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) ? `${d}T12:00` : d), short ? {} : { day: 'numeric', month: 'long', year: 'numeric' });

/** Las siglas se deletrean: "AP-7" -> "A P 7". */
export const sayRef = (r: string) =>
  r.replace(/^([A-Z]+)[- ]?(\d+)([A-Za-z]?)$/, (_, a: string, n: string, z: string) => `${a.split('').join(' ')} ${n}${z ? ' ' + z : ''}`);

function sayName(s: string): string {
  const said = s.split(' ').map((w) => (isRef(w) ? sayRef(w) : w)).join(' ');
  return lang !== 'es' ? said : said
    .replace(/\bCtra\.?\b/gi, 'carretera')
    .replace(/\bDr\.?(?=\s)/g, 'Doctor');
}

/** Vía o destino principal de la maniobra, en el orden en que manda el cartel. */
export function target(m: Maneuver): { por?: string; hacia?: string } {
  const road = m.name ?? m.refs[0];
  if (m.dest) return { por: m.refs[0], hacia: m.dest };
  return { por: road };
}

const TURN: Record<string, Key> = {
  left: 'guia.gira_izquierda', right: 'guia.gira_derecha', 'slight left': 'guia.gira_poco_izquierda', 'slight right': 'guia.gira_poco_derecha',
  'sharp left': 'guia.gira_mucho_izquierda', 'sharp right': 'guia.gira_mucho_derecha', uturn: 'guia.cambia_sentido', straight: 'guia.recto',
};
const isLeft = (m: Maneuver) => /left/.test(m.mod ?? '');
const isRight = (m: Maneuver) => /right/.test(m.mod ?? '');
const side = (m: Maneuver, l: Key, r: Key, c: Key) => msg(isLeft(m) ? l : isRight(m) ? r : c);

/** Acción sin la vía: "gira a la derecha". */
export function action(m: Maneuver): string {
  const turn = () => msg(TURN[m.mod ?? ''] ?? 'guia.recto');
  switch (m.type) {
    case 'depart': return msg('guia.sal');
    case 'turn':
    case 'continue':
    case 'endofroad': return turn();
    case 'merge': return msg('guia.incorporate');
    case 'onramp': return side(m, 'guia.acceso_izquierda', 'guia.acceso_derecha', 'guia.acceso');
    case 'offramp': return m.exitRef ? msg('guia.salida_n', { n: m.exitRef }) : msg(isLeft(m) ? 'guia.salida_izquierda' : 'guia.salida');
    case 'fork': return m.mod === 'straight' ? msg('guia.sigue_recto') : side(m, 'guia.mantente_izquierda', 'guia.mantente_derecha', 'guia.mantente_centro');
    case 'roundabout': return m.exit ? (ordinal(m.exit) ? msg('guia.rotonda_salida', { salida: ordinal(m.exit) }) : msg('guia.rotonda_salida_n', { n: m.exit })) : msg('guia.rotonda', { accion: turn() });
    case 'exitroundabout': return msg('guia.sal_rotonda');
    case 'ferry': return msg('guia.ferry');
    case 'waypoint': return msg('guia.llegaras_parada');
    case 'arrive': return msg('guia.llegaras_destino');
  }
}

/** Maniobra completa para la voz: acción, vía y destino. */
export function sentence(m: Maneuver): string {
  const a = action(m), { por, hacia } = target(m), via = por ? sayName(withArticle(por)) : '';
  if (m.type === 'arrive' || m.type === 'waypoint' || m.type === 'ferry') return a;
  let s = a;
  if (m.type === 'merge' && via) s = msg('guia.incorporate_a', { via });
  else if (m.type === 'onramp' && via) s = msg('guia.accion_a', { accion: a, via });
  else if (m.type === 'offramp' || m.type === 'fork') {
    if (!hacia && via) s = msg('guia.accion_via', { accion: a, via });
  } else if (via && (!hacia || isRef(por!))) s = msg('guia.accion_por', { accion: a, via });
  if (hacia) s = msg('guia.accion_hacia', { accion: s, destino: listAnd(hacia.split(', ').slice(0, 2).map(sayName)) });
  return s;
}

/** "colócate en los dos carriles de la derecha", solo si elegir mal tiene consecuencias. */
export function laneAdvice(lanes?: Lane[]): string {
  if (!lanes || lanes.length < 2 || lanes.every((l) => l.ok)) return '';
  const ok = lanes.map((l, i) => (l.ok ? i : -1)).filter((i) => i >= 0);
  if (!ok.length || ok[ok.length - 1] - ok[0] !== ok.length - 1) return '';
  const n = ok.length, first = ok[0] === 0, last = ok[n - 1] === lanes.length - 1;
  if (n === 1) { const nth = several('guia.ordinales_carril')[ok[0]]; return first ? msg('guia.carril_izquierdo') : last ? msg('guia.carril_derecho') : lanes.length === 3 ? msg('guia.carril_central') : nth ? msg('guia.carril_n', { orden: nth }) : ''; }
  return n > 4 ? '' : msg(first ? 'guia.carriles_izquierda' : last ? 'guia.carriles_derecha' : 'guia.carriles_centro', { n });
}

/** Aviso con antelación: "En 300 metros, gira a la derecha por la calle Mayor." */
export function announce(m: Maneuver, d: number, then?: Maneuver | null, withLanes = false): string {
  const lane = withLanes ? laneAdvice(m.lanes) : '', v = { dist: sayDist(d), accion: sentence(m) };
  return `${cap(then ? msg('guia.en_luego', { ...v, luego: action(then) }) : msg('guia.en', v))}${lane ? ` ${cap(lane)}.` : ''}`;
}

/**
 * Sin señal GPS la distancia es una estimación: no se dice «en 80 metros», se dice que está cerca y
 * que la posición es aproximada.
 */
export function announceRough(m: Maneuver, then?: Maneuver | null): string {
  if (m.type === 'arrive' || m.type === 'waypoint') return msg(m.type === 'arrive' ? 'guia.destino_cerca' : 'guia.parada_cerca');
  return cap(then ? msg('guia.pronto_luego', { accion: sentence(m), luego: action(then) }) : msg('guia.pronto', { accion: sentence(m) }));
}

/** Aviso en el momento de maniobrar, lo más corto posible. */
export function now(m: Maneuver, then?: Maneuver | null): string {
  if (m.type === 'arrive') return side(m, 'guia.llegada_izquierda', 'guia.llegada_derecha', 'guia.llegada');
  if (m.type === 'waypoint') return msg('guia.llegada_parada');
  const a = m.type === 'endofroad' ? msg('guia.final_calle', { accion: action(m) }) : action(m);
  return cap(then ? msg('guia.ahora_luego', { accion: a, luego: action(then) }) : msg('guia.ahora', { accion: a }));
}

export function departure(m: Maneuver | undefined, mode: Mode, dur: number): string {
  const road = m?.name ?? m?.refs[0], v = { via: road ? sayName(withArticle(road)) : '', dur: sayDur(dur) };
  return msg(!road ? 'guia.tardaras' : mode === 'foot' ? 'guia.camina_por' : 'guia.sal_por', v);
}

export function sayDur(s: number): string {
  const min = Math.max(1, Math.round(s / 60)), h = Math.floor(min / 60), r = min % 60, mm = msg('guia.minutos', { n: r });
  if (!h) return mm;
  const hh = msg('guia.horas', { n: h });
  return r ? msg('guia.horas_minutos', { horas: hh, minutos: mm }) : hh;
}

/** Título de la maniobra en el cartel cuando no hay vía ni destino que mostrar. */
export const heading = (m: Maneuver) => cap(m.type !== 'roundabout' ? action(m) : m.exit ? (ordinal(m.exit) ? msg('guia.toma_salida', { salida: ordinal(m.exit) }) : msg('guia.salida_n', { n: m.exit })) : msg(TURN[m.mod ?? ''] ?? 'guia.recto'));
export { cap, sayName };
