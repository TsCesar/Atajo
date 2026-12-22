import type { LngLat } from '../util/geo.ts';

/**
 * Atajo Smart Stops: propone una parada solo cuando tiene sentido (descanso tras dos horas al
 * volante, hora de comer en un viaje largo, combustible en un viaje muy largo, un sitio que ver
 * casi sin desvío) y nunca en mitad de una maniobra. Aquí solo se decide; buscar los sitios,
 * calcular el desvío real y mostrar la tarjeta está en state/smartstops.ts.
 */
export type StopCat = 'rest' | 'fuel' | 'charge' | 'food' | 'cafe' | 'wc' | 'sight';
export const STOP_CATS: { id: StopCat; name: string }[] = [
  { id: 'rest', name: 'Áreas de descanso y de servicio' },
  { id: 'fuel', name: 'Gasolineras' },
  { id: 'charge', name: 'Puntos de recarga' },
  { id: 'food', name: 'Restaurantes' },
  { id: 'cafe', name: 'Cafeterías' },
  { id: 'wc', name: 'Aseos' },
  { id: 'sight', name: 'Lugares que ver' },
];

/** Nunca, solo si hace falta, o como mucho una propuesta cada N minutos (15, 30, 60 o a medida). */
export type Frequency = 'off' | 'relevant' | number;
export const FREQ_MIN = 10, FREQ_MAX = 240;
/** Minutos entre propuestas, dentro de los límites (un ajuste guardado a mano no puede romperlo). */
export const freqGap = (f: Frequency): number => (f === 'relevant' ? 20 : Math.min(FREQ_MAX, Math.max(FREQ_MIN, Math.round(Number(f) || 20))));

export interface Candidate {
  id: string;
  name: string;
  /** lo que ofrece; un área de servicio puede ser gasolinera, restaurante y aseos a la vez */
  cats: StopCat[];
  at: LngLat;
  /** metros de la ruta a la altura del sitio */
  d: number;
  /** metros de separación de la ruta */
  off: number;
  /** abierto ahora: true, false o null si no se sabe */
  open: boolean | null;
  /** precio del combustible elegido, si es gasolinera */
  price?: number;
  /** interés turístico 0-1 (solo lugares que ver) */
  interest?: number;
}

export interface Context {
  now: number;
  hour: number;
  /** segundos conduciendo desde la salida o la última parada */
  driven: number;
  /** metros conducidos desde la salida o la última parada */
  drivenM?: number;
  /** segundos y metros que faltan */
  leftS: number;
  leftM: number;
  /** metros recorridos de la ruta */
  d: number;
  /** metros hasta la próxima maniobra */
  toNext: number;
  /** m/s */
  speed: number;
  /** precio medio del combustible en la zona, para comparar */
  avgPrice?: number;
}

export interface Prefs {
  freq: Frequency;
  cats: Record<StopCat, boolean>;
  learn: boolean;
  /** desvío máximo en minutos; 0 o sin poner: el de cada tipo de sitio (8 a 12 min) */
  maxDetour?: number;
}

export interface Memory {
  /** cuándo se propuso cada sitio */
  shown: Record<string, number>;
  /** cuándo se descartó cada categoría por última vez */
  dismissed: Partial<Record<StopCat, number>>;
  accepted: Partial<Record<StopCat, number>>;
  rejected: Partial<Record<StopCat, number>>;
  last: number;
}
export const emptyMemory = (): Memory => ({ shown: {}, dismissed: {}, accepted: {}, rejected: {}, last: 0 });
export const defaultPrefs = (): Prefs => ({ freq: 'relevant', cats: { rest: true, fuel: true, charge: false, food: true, cafe: true, wc: true, sight: false }, learn: true });

const H = 3600;
/** Distancia mínima hasta el sitio para que dé tiempo a reaccionar, y máxima para que tenga sentido. */
export const AHEAD_MIN = 2000;
export const AHEAD_MAX = 60000;
/**
 * No se propone nada si la próxima maniobra está a menos de 25 segundos (y nunca a menos de 250 m):
 * en autovía son unos 800 m; en ciudad, unos 350 m.
 */
export const quietBeforeTurn = (speed: number) => Math.max(250, speed * 25);

/**
 * Cuánto se necesita cada cosa ahora (0-1). Descansar: la DGT recomienda parar cada dos horas o
 * 200 km (lo que llegue antes). Comer: en las horas de comida y si queda viaje. Combustible: sin conocer el depósito, solo
 * en viajes muy largos. Ver algo: solo si te interesa y está casi de camino.
 */
export function needs(c: Context): Record<StopCat, number> {
  const meal = (c.hour >= 13 && c.hour < 15.5) || (c.hour >= 20.5 && c.hour < 22.5);
  const km = (c.drivenM ?? 0) / 1000;
  const byTime = c.driven >= 2 * H ? 1 : c.driven >= 1.75 * H ? 0.7 : c.driven >= 1.5 * H ? 0.4 : 0;
  const byKm = km >= 200 ? 1 : km >= 175 ? 0.7 : km >= 150 ? 0.4 : 0;
  const rest = Math.max(byTime, byKm);
  return {
    rest,
    wc: c.driven >= 1.5 * H ? 0.5 : 0,
    cafe: c.driven >= 1.5 * H ? 0.45 : 0,
    food: meal && c.leftS > 0.5 * H ? 0.8 : 0,
    fuel: c.leftM > 250_000 ? 0.5 : 0,
    charge: c.leftM > 150_000 ? 0.5 : 0,
    sight: c.leftS > 0.5 * H ? 0.35 : 0,
  };
}

/** Por qué se propone, en una frase corta para la tarjeta. Sale de la misma necesidad que la eligió. */
export function reason(cat: StopCat, c: Context): string {
  const h = Math.floor(c.driven / H), m = Math.floor((c.driven % H) / 60);
  const time = h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
  switch (cat) {
    case 'rest': return c.driven >= 1.5 * H ? `Llevas ${time} al volante` : `Llevas ${Math.round((c.drivenM ?? 0) / 1000)} km al volante`;
    case 'wc':
    case 'cafe': return `Llevas ${time} al volante`;
    case 'food': return c.hour >= 20.5 ? 'Es hora de cenar' : 'Es hora de comer';
    case 'fuel':
    case 'charge': return `Quedan ${Math.round(c.leftM / 1000)} km de viaje`;
    case 'sight': return 'Merece la pena y está casi de camino';
  }
}

/** Desvío estimado sin pedir ruta: ida y vuelta por vías de acceso (≈ 40 km/h) más un minuto para entrar y salir. */
export const detourEstimate = (off: number) => Math.round((2 * off) / 11 + 60);

/** Cuánto confiar en una categoría según lo que has aceptado y descartado antes (0,5-1,5). */
function taste(m: Memory, cat: StopCat, on: boolean): number {
  if (!on) return 1;
  const a = m.accepted[cat] ?? 0, r = m.rejected[cat] ?? 0;
  return Math.min(1.5, Math.max(0.5, (2 * (a + 1)) / (a + r + 2)));
}

export interface Pick {
  c: Candidate;
  cat: StopCat;
  score: number;
  detour: number;
}

/**
 * La mejor parada que proponer ahora, o null. Nunca solo porque haya pasado el intervalo: tiene que
 * haber una necesidad real. Nunca cerca de una maniobra, nunca un sitio ya propuesto en las últimas
 * dos horas, nunca una categoría descartada hace menos de 45 minutos.
 */
export function choose(list: Candidate[], c: Context, p: Prefs, m: Memory): Pick | null {
  if (p.freq === 'off' || c.toNext < quietBeforeTurn(c.speed)) return null;
  const gap = freqGap(p.freq) * 60e3;
  if (c.now - m.last < gap) return null;
  const need = needs(c), floor = p.freq === 'relevant' ? 0.6 : 0.3;
  let best: Pick | null = null;
  for (const x of list) {
    if (x.d < c.d + AHEAD_MIN || x.d > c.d + AHEAD_MAX) continue;
    if (c.now - (m.shown[x.id] ?? -Infinity) < 2 * H * 1000) continue;
    if (x.open === false) continue;
    const detour = detourEstimate(x.off);
    for (const cat of x.cats) {
      if (!p.cats[cat] || need[cat] < floor) continue;
      if (c.now - (m.dismissed[cat] ?? -Infinity) < 45 * 60e3) continue;
      const maxDetour = Math.min(cat === 'sight' ? 480 : cat === 'food' || cat === 'rest' ? 720 : 600, p.maxDetour ? p.maxDetour * 60 : Infinity);
      if (detour > maxDetour) continue;
      if (cat === 'sight' && (x.interest ?? 0) < 0.6) continue;
      let s = need[cat] * (1 - detour / (maxDetour * 1.5)) * (x.open === null ? 0.85 : 1) * taste(m, cat, p.learn);
      // Un área que lo tiene todo vale más que una gasolinera sola
      s *= 1 + 0.08 * (x.cats.length - 1);
      if (cat === 'fuel' && x.price && c.avgPrice) s *= Math.min(1.2, Math.max(0.8, 1 + (c.avgPrice - x.price) * 4));
      if (!best || s > best.score) best = { c: x, cat, score: s, detour };
    }
  }
  return best && best.score >= 0.3 ? best : null;
}

/** Recuerda lo que se ha propuesto y qué hizo el usuario con ello. */
export function remember(m: Memory, pick: Pick, answer: 'shown' | 'accepted' | 'dismissed', now: number): Memory {
  const n: Memory = { ...m, shown: { ...m.shown }, dismissed: { ...m.dismissed }, accepted: { ...m.accepted }, rejected: { ...m.rejected } };
  if (answer === 'shown') {
    n.shown[pick.c.id] = now;
    n.last = now;
    // Lo propuesto hace más de un día se olvida
    for (const [k, t] of Object.entries(n.shown)) if (now - t > 24 * H * 1000) delete n.shown[k];
  } else if (answer === 'accepted') n.accepted[pick.cat] = (n.accepted[pick.cat] ?? 0) + 1;
  else {
    n.rejected[pick.cat] = (n.rejected[pick.cat] ?? 0) + 1;
    n.dismissed[pick.cat] = now;
  }
  return n;
}

/**
 * Posición de una parada nueva entre las que ya hay: delante de la primera que queda más lejos en
 * la ruta, así el orden del viaje se respeta. `stops` son los metros de cada parada en la ruta; la
 * última es el destino y la nueva nunca va detrás de él.
 */
export function insertIndex(stops: number[], d: number): number {
  let i = 0;
  while (i < stops.length - 1 && stops[i] <= d) i++;
  return i;
}
