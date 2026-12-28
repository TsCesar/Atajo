/**
 * Coche eléctrico: cuánta batería pide una ruta, dónde conviene cargar y con cuánto se llega.
 *
 * El gasto sale del consumo que marca el coche, corregido por la velocidad de cada tramo (a 120 se gasta bastante más que a 90). No
 * cuenta las cuestas, el frío, el viento ni la carga: por eso siempre se deja un margen y se dice que es orientativo. De un cargador
 * solo se usa lo que consta: si no se sabe su potencia se supone poca, y si no se sabe el conector se avisa. Si está libre no lo dice
 * ninguna fuente abierta.
 */
import type { Route } from '../types.ts';
import type { LngLat } from '../util/geo.ts';

export interface EvCar {
  /** kWh que se pueden usar */
  kwh: number;
  /** kWh cada 100 km */
  use: number;
  /** potencia máxima a la que carga, en kW */
  kw: number;
}
export interface EvTrip { /** % de batería al salir */ now: number; /** % mínimo al llegar a un cargador */ min: number; /** % con el que se quiere llegar al destino */ end: number }
export interface Charger { id: string; name: string; at: LngLat; /** metros de ruta a su altura y separación */ d: number; off: number; /** kW, null si no consta */ kw: number | null; /** ¿tiene el conector del coche? null = no consta */ fits: boolean | null; tags?: Record<string, string> }
export interface Charge { /** metros de ruta */ d: number; /** % al llegar y al irse */ from: number; to: number; minutes: number; c: Charger }
export interface EvPlan {
  /** % con el que se llega al destino (sin tope por abajo: negativo = no se llega) */
  arrive: number;
  /** paradas a cargar, en orden */
  stops: Charge[];
  /** se llega con lo pedido */
  ok: boolean;
  /** metros de ruta desde los que no hay a dónde ir a cargar */
  stuck?: number;
}

/** Gasto respecto al de 90 km/h: el aire manda en carretera; en ciudad, paradas y arranques. */
export const speedFactor = (kmh: number) => Math.max(0.85, 0.5 + 0.5 * (Math.min(150, kmh) / 90) ** 2);
/** kWh gastados desde la salida hasta cada vértice de la ruta. */
export function energyOf(r: Pick<Route, 'line' | 'times'>, use: number): Float64Array {
  const c = r.line.cum, out = new Float64Array(c.length);
  for (let i = 1; i < c.length; i++) {
    const m = c[i] - c[i - 1], s = r.times[i] - r.times[i - 1];
    out[i] = out[i - 1] + (m / 1e5) * use * speedFactor(s > 0 ? (m / s) * 3.6 : 90);
  }
  return out;
}
/** kWh gastados al llegar a un punto de la ruta. */
export function energyAt(r: Pick<Route, 'line'>, e: Float64Array, d: number): number {
  const i = r.line.indexAt(Math.max(0, Math.min(r.line.length, d))), c = r.line.cum, w = c[i + 1] > c[i] ? (d - c[i]) / (c[i + 1] - c[i]) : 0;
  return e[i] + (e[Math.min(e.length - 1, i + 1)] - e[i]) * Math.max(0, Math.min(1, w));
}
/** Potencia media de una carga: la del cargador o la del coche, la menor, y baja según se llena. */
const meanKw = (kw: number | null, car: number) => Math.min(kw ?? 11, car) * ((kw ?? 11) > 25 ? 0.75 : 0.95);
/** Minutos para pasar de un porcentaje a otro, con cinco de enchufar y pagar. */
export const chargeMinutes = (car: EvCar, kw: number | null, from: number, to: number) => Math.round(((Math.max(0, to - from) / 100) * car.kwh / meanKw(kw, car.kw)) * 60 + 5);

const MAX = 80, STEP = 1000;
/**
 * Dónde cargar. `fixed`: cargadores ya puestos como paradas de la ruta (cuánto cargar en ellos se vuelve a calcular). Se va parando lo más lejos posible, prefiriendo cargadores rápidos,
 * con el conector del coche y cerca de la ruta; se carga lo justo para llegar o, si queda mucho, hasta el 80 %.
 */
export function planCharges(r: Pick<Route, 'line' | 'times'>, car: EvCar, trip: EvTrip, chargers: Charger[], fixed: Charger[] = []): EvPlan {
  const e = energyOf(r, car.use), end = r.line.length, pct = (a: number, b: number) => ((energyAt(r, e, b) - energyAt(r, e, a)) / car.kwh) * 100, extra = (c: Charger) => ((2 * c.off) / 1e5) * car.use * (100 / car.kwh);
  const stops: Charge[] = [], plan = [...fixed].sort((a, b) => a.d - b.d);
  // Si con algo más del 80 % se llega ya, se carga ese poco más: otra parada tarda más que el final lento de la carga
  const fill = (d: number, from: number, goal: number, want: number) => { const need = pct(d, goal) + want + 2; return Math.round(Math.min(100, need <= 92 ? Math.max(need, from + 8) : Math.max(MAX, from + 8))); };
  let pos = 0, soc = trip.now;
  for (let n = 0; n < 12; n++) {
    const next = plan[0], goal = next?.d ?? end, want = next ? trip.min : trip.end;
    if (soc - pct(pos, goal) >= want) {
      soc -= pct(pos, goal);
      if (!next) return { arrive: soc, stops, ok: true };
      plan.shift();
      const to = fill(next.d, soc, plan[0]?.d ?? end, plan[0] ? trip.min : trip.end);
      stops.push({ d: next.d, from: soc, to, minutes: chargeMinutes(car, next.kw, soc, to), c: next }); pos = next.d; soc = to;
      continue;
    }
    const reach = chargers.filter((c) => c.fits !== false && c.d > pos + STEP && c.d < goal - 200 && !stops.some((s) => s.c.id === c.id) && soc - pct(pos, c.d) - extra(c) >= trip.min);
    if (!reach.length) return { arrive: soc - pct(pos, goal), stops, ok: false, stuck: pos };
    const far = Math.max(...reach.map((c) => c.d)) - pos, score = (c: Charger) => (c.d - pos) / far + (c.kw === null ? -0.15 : c.kw >= 100 ? 0.4 : c.kw >= 43 ? 0.25 : c.kw >= 20 ? 0 : -0.5) + (c.fits ? 0.15 : 0) - (c.off / 1500) * 0.3;
    const c = reach.reduce((a, b) => (score(b) > score(a) ? b : a)), at = soc - pct(pos, c.d) - extra(c), to = fill(c.d, at, goal, want);
    stops.push({ d: c.d, from: at, to, minutes: chargeMinutes(car, c.kw, at, to), c }); pos = c.d; soc = to;
  }
  return { arrive: soc - pct(pos, end), stops, ok: false, stuck: pos };
}
