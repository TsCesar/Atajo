import type { Lane, Maneuver, Mode } from '../types.ts';

/** Textos de las instrucciones, en pantalla y en voz. Se tutea y se habla como un copiloto. */

const LA = new Set('calle avenida avda. plaza plazuela ronda carretera autovía autopista glorieta travesía cuesta vía rotonda rambla avinguda plaça rúa rua praza estrada costanilla senda vereda urbanización alameda circunvalación corredera gran'.split(' '));
const EL = new Set('paseo camino callejón puente túnel bulevar pasaje parque polígono carrer passeig camí pasadizo acceso viaducto paso camiño carreró'.split(' '));
const KEEP = new Set(['gran']);

export const isRef = (s: string) => /^[A-Z]{1,4}-?\s?\d+[A-Za-z]?$/.test(s);

/** "Calle de Alcalá" -> "la calle de Alcalá", "A-7" -> "la A-7". */
export function withArticle(name: string): string {
  if (isRef(name)) return `la ${name}`;
  const [w, ...rest] = name.split(' ');
  const k = w.toLowerCase();
  const art = LA.has(k) ? 'la' : EL.has(k) ? 'el' : null;
  if (!art || !rest.length) return name;
  return `${art} ${KEEP.has(k) ? w : k} ${rest.join(' ')}`;
}

const ORD = ['', 'primera', 'segunda', 'tercera', 'cuarta', 'quinta', 'sexta', 'séptima', 'octava', 'novena', 'décima'];
const ORD_M = ['', 'primer', 'segundo', 'tercer', 'cuarto', 'quinto', 'sexto'];
export const ordinal = (n: number) => ORD[n] ?? `salida ${n}`;

/** «12.620», como se escribe en español (hasta cuatro cifras, sin punto). */
let spanish: Intl.NumberFormat | null = null;
export const fmtN = (n: number) => (spanish ??= new Intl.NumberFormat('es-ES')).format(n);

/** Distancia para la pantalla. */
export function fmtDist(m: number): string {
  if (m < 0) m = 0;
  if (m < 95) return `${Math.round(m / 10) * 10} m`;
  if (m < 975) return `${Math.round(m / 50) * 50} m`;
  if (m < 9950) return `${(m / 1000).toFixed(1).replace('.', ',').replace(',0', '')} km`;
  return `${Math.round(m / 1000)} km`;
}

/** Distancia para la voz. */
export function sayDist(m: number): string {
  if (m < 100) return `${Math.max(10, Math.round(m / 10) * 10)} metros`;
  if (m < 950) return `${Math.round(m / 50) * 50} metros`;
  const km = Math.round(m / 500) / 2;
  if (km <= 1) return 'un kilómetro';
  if (km === 1.5) return 'un kilómetro y medio';
  if (km < 10 && km % 1) return `${Math.floor(km)} kilómetros y medio`;
  return `${Math.round(m / 1000)} kilómetros`;
}

export function fmtDur(s: number): string {
  const min = Math.max(1, Math.round(s / 60));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60), r = min % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

export const fmtClock = (ms: number) =>
  new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

/** Día de unos datos. «2026-12-22» es ese día en cualquier parte: leído como fecha a secas, en América salía el 21. */
export const fmtDay = (d: string | number, short = false) =>
  new Date(typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) ? `${d}T12:00` : d).toLocaleDateString('es-ES', short ? undefined : { day: 'numeric', month: 'long', year: 'numeric' });

/** Las siglas se deletrean: "AP-7" -> "A P 7". */
export const sayRef = (r: string) =>
  r.replace(/^([A-Z]+)[- ]?(\d+)([A-Za-z]?)$/, (_, a: string, n: string, z: string) => `${a.split('').join(' ')} ${n}${z ? ' ' + z : ''}`);

function sayName(s: string): string {
  return s
    .split(' ')
    .map((w) => (isRef(w) ? sayRef(w) : w))
    .join(' ')
    .replace(/\bCtra\.?\b/gi, 'carretera')
    .replace(/\bDr\.?(?=\s)/g, 'Doctor');
}

/** Vía o destino principal de la maniobra, en el orden en que manda el cartel. */
export function target(m: Maneuver): { por?: string; hacia?: string } {
  const road = m.name ?? m.refs[0];
  if (m.dest) return { por: m.refs[0], hacia: m.dest };
  return { por: road };
}

const SIDE: Record<string, string> = {
  left: 'a la izquierda', right: 'a la derecha',
  'slight left': 'ligeramente a la izquierda', 'slight right': 'ligeramente a la derecha',
  'sharp left': 'a la izquierda, giro cerrado', 'sharp right': 'a la derecha, giro cerrado',
};
const isLeft = (m: Maneuver) => /left/.test(m.mod ?? '');
const isRight = (m: Maneuver) => /right/.test(m.mod ?? '');
const keep = (m: Maneuver) => (isLeft(m) ? 'a la izquierda' : isRight(m) ? 'a la derecha' : 'en el centro');

/** Acción sin la vía: "gira a la derecha". */
export function action(m: Maneuver): string {
  switch (m.type) {
    case 'depart': return 'sal';
    case 'turn':
    case 'continue':
      if (m.mod === 'uturn') return 'cambia de sentido';
      return `gira ${SIDE[m.mod ?? ''] ?? 'recto'}`;
    case 'endofroad': return `gira ${SIDE[m.mod ?? ''] ?? 'recto'}`;
    case 'merge': return 'incorpórate';
    case 'onramp': return isLeft(m) || isRight(m) ? `toma el acceso ${isLeft(m) ? 'de la izquierda' : 'de la derecha'}` : 'toma el acceso';
    case 'offramp': return m.exitRef ? `toma la salida ${m.exitRef}` : `toma la salida${isLeft(m) ? ' de la izquierda' : ''}`;
    case 'fork': return m.mod === 'straight' ? 'sigue recto' : `mantente ${keep(m)}`;
    case 'roundabout':
      if (m.exit) return `en la rotonda, toma la ${ordinal(m.exit)} salida`;
      return `en la rotonda, ${m.mod === 'uturn' ? 'cambia de sentido' : `gira ${SIDE[m.mod ?? ''] ?? 'recto'}`}`;
    case 'exitroundabout': return 'sal de la rotonda';
    case 'ferry': return 'embarca en el ferry';
    case 'waypoint': return 'llegarás a tu parada';
    case 'arrive': return 'llegarás a tu destino';
  }
}

/** Maniobra completa para la voz: acción, vía y destino. */
export function sentence(m: Maneuver): string {
  const a = action(m), { por, hacia } = target(m);
  if (m.type === 'arrive' || m.type === 'waypoint' || m.type === 'ferry') return a;
  let s = a;
  if (m.type === 'merge' && por) s = `incorpórate a ${sayName(withArticle(por))}`;
  else if (m.type === 'onramp' && por) s = `${a} a ${sayName(withArticle(por))}`;
  else if (m.type === 'offramp' || m.type === 'fork') {
    if (!hacia && por) s = `${a}, ${sayName(withArticle(por))}`;
  } else if (por && !hacia) s = `${a} por ${sayName(withArticle(por))}`;
  else if (por && hacia && isRef(por)) s = `${a} por ${sayName(withArticle(por))}`;
  if (hacia) {
    const [x, y] = hacia.split(', ');
    s += ` hacia ${sayName(x)}${y ? ` ${/^h?i(?!a|e)/i.test(y) ? 'e' : 'y'} ${sayName(y)}` : ''}`;
  }
  return s;
}

/** "colócate en los dos carriles de la derecha", solo si elegir mal tiene consecuencias. */
export function laneAdvice(lanes?: Lane[]): string {
  if (!lanes || lanes.length < 2 || lanes.every((l) => l.ok)) return '';
  const ok = lanes.map((l, i) => (l.ok ? i : -1)).filter((i) => i >= 0);
  if (!ok.length || ok[ok.length - 1] - ok[0] !== ok.length - 1) return '';
  const n = ok.length, first = ok[0] === 0, last = ok[n - 1] === lanes.length - 1;
  if (n === 1) return first ? 'colócate en el carril izquierdo' : last ? 'colócate en el carril derecho' : lanes.length === 3 ? 'colócate en el carril central' : `colócate en el ${ORD_M[ok[0] + 1]} carril por la izquierda`;
  const N = ['', '', 'los dos', 'los tres', 'los cuatro'][n];
  if (!N) return '';
  return `colócate en ${N} carriles ${first ? 'de la izquierda' : last ? 'de la derecha' : 'del centro'}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Aviso con antelación: "En 300 metros, gira a la derecha por la calle Mayor." */
export function announce(m: Maneuver, d: number, then?: Maneuver | null, withLanes = false): string {
  const lane = withLanes ? laneAdvice(m.lanes) : '';
  return `En ${sayDist(d)}, ${sentence(m)}${then ? `, y luego ${action(then)}` : ''}.${lane ? ` ${cap(lane)}.` : ''}`;
}

/**
 * Sin señal GPS la distancia es una estimación: no se dice «en 80 metros», se dice que está cerca y
 * que la posición es aproximada.
 */
export function announceRough(m: Maneuver, then?: Maneuver | null): string {
  if (m.type === 'arrive' || m.type === 'waypoint') return `Tu ${m.type === 'arrive' ? 'destino' : 'parada'} está cerca. La posición es aproximada.`;
  return `Pronto, ${sentence(m)}${then ? `, y luego ${action(then)}` : ''}. La posición es aproximada: atento a las señales.`;
}

/** Aviso en el momento de maniobrar, lo más corto posible. */
export function now(m: Maneuver, then?: Maneuver | null): string {
  if (m.type === 'arrive') {
    const side = isLeft(m) ? ', está a la izquierda' : isRight(m) ? ', está a la derecha' : '';
    return `Has llegado a tu destino${side}.`;
  }
  if (m.type === 'waypoint') return 'Has llegado a tu parada.';
  return `${m.type === 'endofroad' ? `Al final de la calle, ${action(m)}` : cap(action(m))}${then ? `, y después ${action(then)}` : ''}.`;
}

export function departure(m: Maneuver | undefined, mode: Mode, dur: number): string {
  const road = m?.name ?? m?.refs[0];
  const verb = mode === 'foot' ? 'Empieza a caminar' : 'Sal';
  return `${road ? `${verb} por ${sayName(withArticle(road))}. ` : ''}Tardarás ${sayDur(dur)}.`;
}

export function sayDur(s: number): string {
  const min = Math.max(1, Math.round(s / 60)), h = Math.floor(min / 60), r = min % 60;
  const mm = r === 1 ? 'un minuto' : `${r} minutos`;
  if (!h) return mm;
  const hh = h === 1 ? 'una hora' : `${h} horas`;
  return r ? `${hh} y ${mm}` : hh;
}

/** Título de la maniobra en el cartel cuando no hay vía ni destino que mostrar. */
export const heading = (m: Maneuver) => cap(action(m).replace(/^en la rotonda, /, ''));
export { cap, sayName };
