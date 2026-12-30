import { unit } from '../i18n/units.ts';
import { lang, money, msg } from '../i18n/index.ts';
import { plain, says } from './orders.ts';
import type { LngLat } from '../util/geo.ts';

/**
 * Atajo Smart Stops: propone una parada solo cuando tiene sentido (descanso tras dos horas al
 * volante, hora de comer en un viaje largo, combustible en un viaje muy largo, un sitio que ver
 * casi sin desvío) y nunca en mitad de una maniobra. Aquí solo se decide; buscar los sitios,
 * calcular el desvío real y mostrar la tarjeta está en state/smartstops.ts.
 */
export type StopCat = 'rest' | 'fuel' | 'charge' | 'food' | 'cafe' | 'wc' | 'sight' | 'parking' | 'market' | 'hotel';
export const STOP_CATS: { id: StopCat; name: string }[] = [
  { id: 'rest', name: msg('paradas.areas_de_descanso_y_de_servicio') },
  { id: 'fuel', name: msg('paradas.gasolineras') },
  { id: 'charge', name: msg('comun.puntos_de_recarga') },
  { id: 'food', name: msg('paradas.restaurantes') },
  { id: 'cafe', name: msg('paradas.cafeterias') },
  { id: 'wc', name: msg('paradas.aseos') },
  { id: 'sight', name: msg('paradas.lugares_que_ver') },
  { id: 'parking', name: msg('paradas.aparcamiento_al_llegar') },
  { id: 'market', name: msg('paradas.supermercados') },
  { id: 'hotel', name: msg('paradas.hoteles_y_alojamientos_viajes_largos') },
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
  /** cocina preferida o sitio económico, si se ha pedido */
  liked?: boolean;
  cheap?: boolean;
  /** euros que se ahorran repostando aquí frente a la media de la ruta, ya restado el desvío */
  saving?: number;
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
  /** camión sujeto a tiempos de conducción: la pausa toca a las 4 h 30 min */
  truck?: boolean;
  /** coche eléctrico con la batería puesta: cuánto queda, con cuánto se llegaría y cuánto se quiere tener al llegar (%) */
  battery?: { now: number; arrive: number; end: number };
}

export interface Prefs {
  freq: Frequency;
  cats: Record<StopCat, boolean>;
  learn: boolean;
  /** desvío máximo en minutos; 0 o sin poner: el de cada tipo de sitio (8 a 12 min) */
  maxDetour?: number;
  /** cuánto se quiere parar, en minutos (0: da igual) y si para comer se prefiere algo económico */
  minutes?: number;
  cheap?: boolean;
}
/** Minutos que pide cada tipo de parada: con menos tiempo no se propone. */
export const STOP_MINUTES: Record<StopCat, number> = { rest: 10, fuel: 10, charge: 25, food: 45, cafe: 15, wc: 5, sight: 45, parking: 0, market: 20, hotel: 0 };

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
export const defaultPrefs = (): Prefs => ({ freq: 'relevant', cats: { rest: true, fuel: true, charge: false, food: true, cafe: true, wc: true, sight: false, parking: false, market: false, hotel: false }, learn: true });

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
  // Un camión tiene la pausa obligatoria a las 4 h 30 min: se empieza a proponer con margen para llegar
  const byTime = c.truck ? (c.driven >= 4 * H ? 1 : c.driven >= 3.5 * H ? 0.7 : c.driven >= 2 * H ? 0.35 : 0) : c.driven >= 2 * H ? 1 : c.driven >= 1.75 * H ? 0.7 : c.driven >= 1.5 * H ? 0.4 : 0;
  const byKm = c.truck ? 0 : km >= 200 ? 1 : km >= 175 ? 0.7 : km >= 150 ? 0.4 : 0;
  const rest = Math.max(byTime, byKm);
  return {
    rest,
    wc: c.driven >= 1.5 * H ? 0.5 : 0,
    cafe: c.driven >= 1.5 * H ? 0.45 : 0,
    food: meal && c.leftS > 0.5 * H ? 0.8 : 0,
    fuel: c.leftM > 250_000 ? 0.5 : 0,
    // Con la batería conocida no hay que suponer: solo si no llega, y con más prisa cuanto menos queda
    charge: c.battery ? (c.battery.arrive >= c.battery.end ? 0 : c.battery.now < 35 ? 1 : c.battery.now < 60 ? 0.75 : 0.4) : c.leftM > 150_000 ? 0.5 : 0,
    sight: c.leftS > 0.5 * H ? 0.35 : 0,
    // Aparcamiento: solo al acercarse al destino (y el sitio tiene que estar cerca de él, ver choose)
    parking: c.leftM < 3000 && c.leftM > 250 ? 0.7 : 0,
    // Supermercados: solo si los eliges y con una frecuencia fija; nunca «porque toca»
    market: 0.35,
    // Alojamiento: de noche o tras muchas horas, si queda más de una hora de viaje
    hotel: (c.hour >= 21.5 || c.hour < 5 || c.driven >= 8 * H) && c.leftS > H ? 0.7 : 0,
  };
}

/** Por qué se propone, en una frase corta para la tarjeta. Sale de la misma necesidad que la eligió. */
export function reason(cat: StopCat, c: Context): string {
  const h = Math.floor(c.driven / H), m = Math.floor((c.driven % H) / 60);
  const time = h ? `${unit(h, 'hour')}${m ? ` ${unit(m, 'minute')}` : ''}` : unit(m, 'minute');
  switch (cat) {
    case 'rest': if (c.truck && c.driven >= 3.5 * H) return msg('paradas.llevas_al_volante_la_pausa_de_45', { dur: time }); return c.driven >= 1.5 * H ? msg('paradas.llevas_al_volante', { dur: time }) : msg('paradas.llevas_km_al_volante', { n: Math.round((c.drivenM ?? 0) / 1000) });
    case 'wc':
    case 'cafe': return msg('paradas.llevas_al_volante', { dur: time });
    case 'food': return c.hour >= 20.5 ? msg('paradas.es_hora_de_cenar') : msg('paradas.es_hora_de_comer');
    case 'fuel':
    case 'charge': if (cat === 'charge' && c.battery) return msg('paradas.te_queda_un_de_bateria_segun_el', { x: Math.max(0, Math.round(c.battery.now)) }); return msg('paradas.quedan_km_de_viaje', { n: Math.round(c.leftM / 1000) });
    case 'sight': return msg('paradas.merece_la_pena_y_esta_casi_de_camino');
    case 'parking': return msg('paradas.para_aparcar_al_llegar_a_tu_destino');
    case 'market': return msg('paradas.supermercado_casi_de_camino');
    case 'hotel': return c.driven >= 8 * H ? msg('paradas.llevas_de_viaje', { dur: time }) : msg('paradas.es_tarde_y_aun_queda_viaje');
  }
}

/** El motivo, con el ahorro si es una gasolinera más barata que la media de la ruta. */
export function reasonFor(p: Pick, c: Context): string {
  if (p.cat === 'fuel' && p.c.saving && p.c.saving >= 0.5) return msg('paradas.ahorras_unos_al_repostar', { precio: money(p.c.saving) });
  return reason(p.cat, c);
}

/**
 * Ahorro real estimado de cada gasolinera con precio: (precio medio de la ruta − su precio) × litros,
 * menos el combustible que gasta el desvío (ida y vuelta desde la ruta).
 */
export function fuelSavings<T extends { price?: number; off: number }>(list: T[], liters: number, consumption: number): (T & { saving?: number })[] {
  const prices = list.map((x) => x.price).filter((x): x is number => !!x).sort((a, b) => a - b);
  if (prices.length < 3) return list;
  const median = prices[Math.floor(prices.length / 2)];
  return list.map((x) => (x.price ? { ...x, saving: +((median - x.price) * liters - ((2 * x.off) / 1000) * (consumption / 100) * x.price).toFixed(2) } : x));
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
    if (x.d < c.d + (x.cats.includes('parking') ? 0 : AHEAD_MIN) || x.d > c.d + AHEAD_MAX) continue;
    if (c.now - (m.shown[x.id] ?? -Infinity) < 2 * H * 1000) continue;
    if (x.open === false) continue;
    const detour = detourEstimate(x.off);
    for (const cat of x.cats) {
      // Una gasolinera bastante más barata también es motivo, aunque quede depósito para rato
      const n = cat === 'fuel' && x.saving ? Math.max(need.fuel, x.saving >= 3 ? 0.65 : x.saving >= 1.5 ? 0.45 : 0) : need[cat];
      if (!p.cats[cat] || n < floor) continue;
      if (p.minutes && STOP_MINUTES[cat] > p.minutes) continue;
      if (c.now - (m.dismissed[cat] ?? -Infinity) < 45 * 60e3) continue;
      const maxDetour = Math.min(cat === 'sight' ? 480 : cat === 'food' || cat === 'rest' ? 720 : 600, p.maxDetour ? p.maxDetour * 60 : Infinity);
      if (detour > maxDetour) continue;
      if (cat === 'sight' && (x.interest ?? 0) < 0.6) continue;
      // Aparcamiento: a menos de 700 m del destino a lo largo de la ruta
      if (cat === 'parking' && c.leftM - (x.d - c.d) > 700) continue;
      let s = n * (1 - detour / (maxDetour * 1.5)) * (x.open === null ? 0.85 : 1) * taste(m, cat, p.learn);
      // Un área que lo tiene todo vale más que una gasolinera sola
      s *= 1 + 0.08 * (x.cats.length - 1);
      if (cat === 'food') s *= (x.liked ? 1.35 : 1) * (p.cheap ? (x.cheap ? 1.25 : 0.6) : 1);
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

/**
 * Respuesta de palabra a la tarjeta: «añadir», «sí», «vale», «para» o «descartar», «no», «ahora no».
 * Si dice las dos cosas o nada claro, null (no se hace nada: mejor no añadir una parada que no quería).
 */
export function interpret(t: string): 'yes' | 'no' | null {
  if (lang !== 'es') { const s = plain(t), n = says(s, 'descarta'), y = says(s, 'anade'); if (n !== y) return y ? 'yes' : 'no'; if (n || !/^(ca|gl|eu|ast|an)/.test(lang)) return null; }
  const x = ' ' + t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z ]/g, ' ') + ' ';
  const no = /\s(descarta\w*|no|nada|paso|otra vez|luego)\s/.test(x), yes = /\s(anad\w*|si|vale|venga|para|paramos|de acuerdo|ok|okey|acepta\w*)\s/.test(x);
  return no === yes ? null : yes ? 'yes' : 'no';
}
