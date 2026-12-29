/**
 * Trip Planner: itinerarios que se pueden hacer de verdad. Tiempos de viaje por calles reales (matriz del
 * servidor de rutas o del mapa descargado), horarios de apertura a la hora de llegar, comidas, descansos,
 * aparcamiento, alojamiento y presupuesto que se va gastando visita a visita. No depende del teléfono: la
 * matriz se inyecta. Un dato que no se sabe (precio, horario) se dice; nunca se rellena.
 */
import { stayOf, type Sight, type SightKind } from '../api/explore.ts';
import { whereOf } from '../api/world.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { holidayOf } from '../util/holidays.ts';
import { openNow, openState } from '../util/hours.ts';
import { whereAt } from '../util/zone.ts';

export type TripMode = 'foot' | 'bike' | 'car' | 'moto';
export type Pace = 'tranquilo' | 'normal' | 'intenso';
export interface TripPrefs {
  start: LngLat;
  /** primer día, a la hora de salir (ms) */
  startAt: number;
  days: number;
  /** minutos por día, desde la salida hasta la vuelta */
  minutes: number;
  mode: TripMode;
  pace: Pace;
  maxKm: number;
  kinds?: SightKind[];
  freeOnly?: boolean;
  /** solo sitios cuyo precio consta */
  knownPrice?: boolean;
  /** presupuesto total por persona en euros, con todo incluido */
  budget?: number;
  /** lo que se calcula gastar por persona en cada comida, aparcamiento por día, noche de alojamiento y combustible por km */
  meal: number; parking: number; night: number; perKm: number;
  lunch: boolean; dinner: boolean;
  /** sitios que tienen que estar */
  must?: string[];
  /** minutos que se van en llegar desde la etapa anterior: el primer día empieza más tarde */
  delay?: number;
  /** en silla de ruedas: fuera lo que consta como no accesible; lo que no se sabe, se avisa */
  access?: boolean;
  /** parar un rato cuando se lleva mucho sin sentarse */
  rest?: boolean;
  /** más de una persona: el combustible, el aparcamiento y el alojamiento se reparten */
  people: number;
}
export interface Matrix { /** minutos y metros entre puntos; el 0 es la salida */ min: number[][]; m: number[][]; real: boolean }

export type EventKind = 'visita' | 'comida' | 'cena' | 'descanso' | 'vuelta';
export interface TripEvent {
  kind: EventKind;
  /** ms */
  from: number; to: number;
  /** viaje hasta aquí */
  travel: number; meters: number;
  /** espera a que abra */
  wait?: number;
  sight?: Sight;
  cost?: number;
  /** avisos: sin horario, sin precio, sin saber si es accesible */
  unknown?: ('horario' | 'precio' | 'acceso')[];
  place?: { name: string; at: LngLat };
}
export interface TripDay { date: number; events: TripEvent[]; cost: DayCost; meters: number; travel: number }
export interface DayCost { entradas: number; comidas: number; transporte: number; aparcamiento: number; alojamiento: number }
export interface Trip { days: TripDay[]; total: number; cost: DayCost; /** visitas sin precio conocido: no están en el total */ unpriced: number; unhoured: number; left: Sight[]; real: boolean; warnings: string[] }

const PACE_STAY = { tranquilo: 1.3, normal: 1, intenso: 0.8 } as const, PACE_REST = { tranquilo: 12, normal: 4, intenso: 0 } as const;
/** Cada cuántos minutos en pie se para, y cuánto. */
const REST = { tranquilo: [110, 30], normal: [150, 20], intenso: [210, 15] } as const;
export const stayFor = (s: Sight, p: Pace) => Math.max(5, Math.round((stayOf(s) * PACE_STAY[p]) / 5) * 5);
const SPEED: Record<TripMode, number> = { foot: 4.3, bike: 13, car: 28, moto: 30 };
/** Estimación en línea recta para cuando no hay matriz: se marca como tal. */
export function straight(points: LngLat[], mode: TripMode): Matrix {
  const m = points.map((a) => points.map((b) => dist(a, b) * 1.35));
  return { m, min: m.map((r) => r.map((d) => (d / 1000 / SPEED[mode]) * 60)), real: false };
}
const minuteOf = (t: number) => { const d = new Date(t); return d.getHours() * 60 + d.getMinutes(); };
const LUNCH: [number, number] = [13 * 60 + 15, 15 * 60 + 30], DINNER: [number, number] = [20 * 60 + 45, 22 * 60 + 30];

/** Cuándo se puede entrar: ahora, tras esperar un poco, o nunca hoy. null si no hay horario. */
function opening(s: Sight, at: number, stay: number): { wait: number } | false | null {
  if (!s.hours) return null;
  // Las horas del viaje son las de allí: solo la del sol necesita saber el huso
  const w = whereAt(s.at, at), ok = (t: number) => { const a = openState(s.hours!, new Date(t), w), b = openState(s.hours!, new Date(t + (stay - 1) * 60e3), w); const x = openNow(a), y = openNow(b); return x === null || y === null ? (x === false || y === false ? false : null) : x && y; };
  const now = ok(at);
  if (now === null) return null;
  if (now) return { wait: 0 };
  for (let w = 10; w <= 50; w += 10) if (ok(at + w * 60e3)) return { wait: w };
  return false;
}
/** Precio que consta: cero si se sabe que es gratis. */
export const priceOf = (s: Sight) => (s.fee === 'gratis' ? 0 : s.price);

interface Sim { events: TripEvent[]; ok: boolean; end: number; cost: DayCost; meters: number; travel: number; score: number }
/**
 * Recorre un día en un orden dado. `ix` son índices de la matriz (sitio i → i+1). Con `loose` no descarta nada:
 * sirve para volver a calcular un día que la persona ha cambiado a mano, avisando de lo que no cuadra.
 */
export function simulate(order: number[], all: Sight[], mx: Matrix, p: TripPrefs, day: number, budget: number, last: boolean, loose = false): Sim {
  const t0 = p.startAt + day * 86400e3, limit = t0 + p.minutes * 60e3, events: TripEvent[] = [], cost: DayCost = { entradas: 0, comidas: 0, transporte: 0, aparcamiento: 0, alojamiento: 0 };
  let t = t0 + (day === 0 ? (p.delay ?? 0) * 60e3 : 0), at = 0, ok = true, metersAll = 0, travelAll = 0, score = 0, ate = false, dined = false, sat = t;
  const same = new Map<string, number>();
  const car = p.mode === 'car' || p.mode === 'moto', spend = () => cost.entradas + cost.comidas + cost.transporte + cost.aparcamiento + cost.alojamiento;
  if (order.length && car) cost.aparcamiento = p.parking / p.people;
  if (!last) cost.alojamiento = p.night / p.people;
  // `next`: cuándo se acabaría la visita siguiente. Si se pasa de la hora de comer, se come antes de entrar, algo más pronto
  const meal = (kind: 'comida' | 'cena', w: [number, number], next = 0) => {
    const m = minuteOf(t), len = kind === 'comida' ? 70 : 80, early = next && m >= w[0] - 45 && m < w[0] && minuteOf(next) > w[1] - 15;
    if ((m < w[0] && !early) || m > w[1] || t + len * 60e3 > limit) return false;
    events.push({ kind, from: t, to: t + len * 60e3, travel: 0, meters: 0, cost: p.meal });
    t += len * 60e3; cost.comidas += p.meal; sat = t;
    return true;
  };
  for (const i of order) {
    const after = t + (mx.min[at][i] + stayFor(all[i - 1], p.pace)) * 60e3;
    if (p.lunch && !ate && minuteOf(t0) < LUNCH[0]) ate = meal('comida', LUNCH, after);
    if (p.dinner && !dined && minuteOf(t0) < DINNER[0]) dined = meal('cena', DINNER, after);
    // Un descanso, si se lleva mucho en pie y no toca comer enseguida
    if (p.rest && events.length && t - sat >= REST[p.pace][0] * 60e3) {
      const m = minuteOf(t), soon = (w: [number, number], done: boolean, on: boolean) => on && !done && m >= w[0] - 50 && m <= w[1];
      if (!soon(LUNCH, ate, p.lunch) && !soon(DINNER, dined, p.dinner)) { const to = t + REST[p.pace][1] * 60e3; events.push({ kind: 'descanso', from: t, to, travel: 0, meters: 0 }); t = sat = to; }
    }
    const s = all[i - 1], stay = stayFor(s, p.pace), tr = mx.min[at][i] + (events.length ? PACE_REST[p.pace] : 0), arrive = t + tr * 60e3, o = opening(s, arrive, stay), price = priceOf(s);
    // Si se llega a la hora de comer y el sitio está cerrado hasta la tarde, primero se come
    let wait = 0;
    if (o === false) { ok = false; if (!loose) break; } else if (o) wait = o.wait;
    const from = arrive + wait * 60e3, to = from + stay * 60e3;
    events.push({ kind: 'visita', from, to, travel: Math.round(mx.min[at][i]), meters: Math.round(mx.m[at][i]), sight: s, ...(wait ? { wait } : {}), ...(price !== undefined ? { cost: price } : {}), ...(o === null || price === undefined || (p.access && !s.wheelchair) ? { unknown: [...(o === null ? ['horario' as const] : []), ...(price === undefined ? ['precio' as const] : []), ...(p.access && !s.wheelchair ? ['acceso' as const] : [])] } : {}) });
    cost.entradas += price ?? 0;
    if (car) cost.transporte += ((mx.m[at][i] / 1000) * p.perKm) / p.people;
    metersAll += mx.m[at][i]; travelAll += mx.min[at][i]; t = to; at = i;
    // Lo muy conocido pesa mucho más que lo corriente (nadie va a Madrid a ver tres palacetes y se salta el Prado).
    // Una visita larga vale más que una parada de diez minutos, y cuatro iglesias seguidas cansan: cada una del mismo
    // tipo aporta menos que la anterior
    const again = same.get(s.kind) ?? 0;
    same.set(s.kind, again + 1); score += (((0.1 + 1.6 * s.importance ** 2) * Math.sqrt(stay / 30)) / (1 + 0.35 * again)) * (p.access && !s.wheelchair ? 0.7 : 1);
    if (t + mx.min[at][0] * 60e3 > limit || spend() > budget + 1e-6) { ok = false; if (!loose) break; }
  }
  if (p.lunch && !ate && minuteOf(t0) < LUNCH[0] && order.length) ate = meal('comida', LUNCH);
  if (p.dinner && !dined && minuteOf(t0) < DINNER[0] && order.length) dined = meal('cena', DINNER);
  if (order.length) {
    const back = mx.min[at][0];
    events.push({ kind: 'vuelta', from: t, to: t + back * 60e3, travel: Math.round(back), meters: Math.round(mx.m[at][0]) });
    if (car) cost.transporte += ((mx.m[at][0] / 1000) * p.perKm) / p.people;
    metersAll += mx.m[at][0]; travelAll += back; t += back * 60e3;
  }
  if (t > limit + 60e3 || spend() > budget + 1e-6) ok = false;
  return { events, ok, end: t, cost, meters: metersAll, travel: travelAll, score };
}

/** Sitios entre los que elegir, ya filtrados: los mejores dentro de la distancia, sin pasar de lo que admite una matriz. */
export function candidates(all: Sight[], p: TripPrefs, max = 28): Sight[] {
  const must = new Set(p.must ?? []);
  return all
    // Una ruta a pie se lleva medio día: solo entra si se ha pedido
    .filter((s) => must.has(s.id) || ((!s.trail || p.kinds?.includes('sendero')) && dist(p.start, s.at) <= p.maxKm * 1000 && (!p.kinds?.length || p.kinds.includes(s.kind)) && (!p.access || (s.wheelchair !== 'no' && !s.trail)) && (!p.freeOnly || priceOf(s) === 0) && (!p.knownPrice || priceOf(s) !== undefined) && (p.budget === undefined || (priceOf(s) ?? 0) <= p.budget)))
    .map((s) => ({ s, v: (must.has(s.id) ? 10 : 0) + s.importance - dist(p.start, s.at) / 1000 / Math.max(3, p.maxKm * 3) + (p.access ? (s.wheelchair === 'sí' ? 0.25 : s.wheelchair ? 0.1 : 0) : 0) }))
    .sort((a, b) => b.v - a.v).slice(0, max).map((x) => x.s);
}

/**
 * Reparte los sitios en días y los ordena: cada vez se mete el que más aporta por minuto en el hueco donde menos
 * estorba, y después se mejora cambiando el orden y sustituyendo. `list` y la matriz van a la par (la salida es el 0).
 */
export function planTrip(list: Sight[], mx: Matrix, p: TripPrefs): Trip {
  const seen = (l: TripDay[]) => l.reduce((n, d) => n + d.events.filter((e) => e.sight).length, 0), idle = (l: TripDay[]) => l.filter((d) => !d.events.length).length;
  let days = fill(list, mx, p);
  // Cinco visitas para dos días no van todas el primero: con jornadas más cortas caben las mismas y no queda un día vacío
  if (p.days > 1 && idle(days) && seen(days) > 1) for (const f of [0.35, 0.5, 0.65, 0.8]) {
    const l = fill(list, mx, { ...p, minutes: Math.max(150, Math.round(p.minutes * f)) });
    if (seen(l) >= seen(days) && idle(l) < idle(days)) { days = l; break; }
  }
  return summary(days, list, mx.real, p);
}
function fill(list: Sight[], mx: Matrix, p: TripPrefs): TripDay[] {
  const free = new Set(list.map((_, i) => i + 1)), must = new Set(list.flatMap((s, i) => (p.must?.includes(s.id) ? [i + 1] : []))), days: TripDay[] = [];
  let money = p.budget ?? Infinity;
  // Lo fijo de los días siguientes (noches y comidas) se reserva antes de gastar en entradas
  const nights = Math.max(0, p.days - 1) * (p.night / p.people);
  for (let d = 0; d < p.days; d++) {
    const last = d === p.days - 1, later = Math.max(0, p.days - 1 - d) * (p.night / p.people + (p.lunch ? p.meal : 0) + (p.dinner ? p.meal : 0)) * 0.6, purse = Math.max(0, money - (last ? 0 : Math.min(later, nights + later)));
    let order: number[] = [], cur = simulate([], list, mx, p, d, purse, last);
    // Cada día se monta alrededor de lo más importante que quede: en Barcelona, la Sagrada Familia, aunque pille más lejos
    const star = [...free].filter((i) => list[i - 1].importance >= 0.75).sort((x, y) => list[y - 1].importance - list[x - 1].importance).find((i) => simulate([i], list, mx, p, d, purse, last).ok);
    if (star !== undefined) { order = [star]; cur = simulate(order, list, mx, p, d, purse, last); free.delete(star); }
    const value = (s: Sim, o: number[]) => s.score + o.filter((i) => must.has(i)).length * 5 - s.travel / 240;
    for (;;) {
      let best: { o: number[]; s: Sim; v: number } | null = null;
      for (const i of free) {
        if (order.includes(i)) continue;
        for (let k = 0; k <= order.length; k++) {
          const o = [...order.slice(0, k), i, ...order.slice(k)], s = simulate(o, list, mx, p, d, purse, last);
          if (!s.ok) continue;
          const extra = Math.max(4, (s.end - cur.end) / 60e3), v = (value(s, o) - value(cur, order)) / extra + (must.has(i) ? 1 : 0);
          if (!best || v > best.v) best = { o, s, v };
        }
      }
      if (!best || best.v <= 0) break;
      order = best.o; cur = best.s;
      // Mejora: mover una visita de sitio si acorta el día
      for (let again = true, turn = 0; again && turn < 6; turn++) {
        again = false;
        for (let a = 0; a < order.length && !again; a++) for (let b = 0; b < order.length; b++) {
          if (a === b) continue;
          const o = order.filter((_, k) => k !== a);
          o.splice(b, 0, order[a]);
          const s = simulate(o, list, mx, p, d, purse, last);
          if (s.ok && s.end < cur.end - 60e3) { order = o; cur = s; again = true; break; }
        }
      }
    }
    for (const i of order) free.delete(i);
    const c = cur.cost, spent = c.entradas + c.comidas + c.transporte + c.aparcamiento + c.alojamiento;
    money -= spent;
    days.push({ date: p.startAt + d * 86400e3, events: cur.events, cost: c, meters: Math.round(cur.meters), travel: Math.round(cur.travel) });
  }
  return days;
}
/** Suma los días y prepara los avisos. */
export function summary(days: TripDay[], pool: Sight[], real: boolean, p: TripPrefs): Trip {
  const cost: DayCost = { entradas: 0, comidas: 0, transporte: 0, aparcamiento: 0, alojamiento: 0 };
  for (const d of days) for (const k of Object.keys(cost) as (keyof DayCost)[]) cost[k] += d.cost[k];
  const visits = days.flatMap((d) => d.events.filter((e) => e.kind === 'visita')), used = new Set(visits.map((e) => e.sight!.id));
  const total = Object.values(cost).reduce((a, b) => a + b, 0), unpriced = visits.filter((e) => e.unknown?.includes('precio')).length, unhoured = visits.filter((e) => e.unknown?.includes('horario')).length, warnings: string[] = [];
  // Un festivo cambia el día entero: se dice, porque casi ningún horario publicado lo aclara
  const { cc } = whereOf(p.start), off = cc ? days.flatMap((d) => { const n = d.events.length ? holidayOf(cc, new Date(d.date)) : null; return n ? [`${new Date(d.date).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })} (${n})`] : []; }) : [];
  if (off.length) warnings.push(`Es fiesta nacional: ${off.join(', ')}. Muchos museos, monumentos y restaurantes cierran: confirma antes de ir.`);
  if (!real) warnings.push('Tiempos de viaje aproximados: con conexión se calculan por calles reales.');
  if (unpriced) warnings.push(`${unpriced} ${unpriced === 1 ? 'visita no tiene precio confirmado: no está' : 'visitas no tienen precio confirmado: no están'} en el total.`);
  if (unhoured) warnings.push(`${unhoured} ${unhoured === 1 ? 'visita no tiene horario confirmado' : 'visitas no tienen horario confirmado'}: compruébalo antes de ir.`);
  if (p.access) {
    const dark = visits.filter((e) => e.unknown?.includes('acceso')).length;
    if (dark) warnings.push(`${dark} ${dark === 1 ? 'visita no dice' : 'visitas no dicen'} si se puede entrar en silla de ruedas: pregúntalo antes de ir.`);
    for (const e of visits) if (e.sight!.wheelchair === 'no') warnings.push(`«${e.sight!.name}» no es accesible en silla de ruedas.`);
  }
  if (p.budget !== undefined && total > p.budget + 0.5) warnings.push(`Se pasa del presupuesto en ${Math.round(total - p.budget)} € por persona.`);
  for (const id of p.must ?? []) if (!used.has(id)) { const s = pool.find((x) => x.id === id); if (s) warnings.push(`«${s.name}» no cabe con este tiempo, presupuesto u horario.`); }
  return { days, total: Math.round(total * 100) / 100, cost, unpriced, unhoured, left: pool.filter((s) => !used.has(s.id)), real, warnings };
}
/** Vuelve a calcular un viaje con el orden que ha puesto la persona (o al quitar, añadir o cambiar de día una visita). */
export function replan(order: string[][], pool: Sight[], mx: Matrix, p: TripPrefs): Trip {
  const ix = new Map(pool.map((s, i) => [s.id, i + 1]));
  let money = p.budget ?? Infinity;
  const late: string[] = [], days = order.map((ids, d) => {
    const s = simulate(ids.flatMap((id) => ix.get(id) ?? []), pool, mx, p, d, money, d === order.length - 1, true), c = s.cost;
    money -= c.entradas + c.comidas + c.transporte + c.aparcamiento + c.alojamiento;
    if (s.end > p.startAt + d * 86400e3 + (p.minutes + 1) * 60e3) late.push(`El día ${d + 1} acaba ${Math.round((s.end - (p.startAt + d * 86400e3 + p.minutes * 60e3)) / 60e3)} min más tarde de lo previsto.`);
    for (const e of s.events) if (e.sight?.hours) { const o = openState(e.sight.hours, new Date(e.from), whereAt(e.sight.at, e.from)); if (o && !o.open) late.push(`«${e.sight.name}» está cerrado a esa hora.`); }
    return { date: p.startAt + d * 86400e3, events: s.events, cost: c, meters: Math.round(s.meters), travel: Math.round(s.travel) };
  });
  const t = summary(days, pool, mx.real, p);
  return { ...t, warnings: [...late, ...t.warnings] };
}
/** El mejor orden para un día ya elegido: cambia de sitio las visitas mientras se cumplan más horarios o se acabe antes. */
export function tidy(ids: string[], pool: Sight[], mx: Matrix, p: TripPrefs, day: number, last: boolean): string[] {
  const ix = new Map(pool.map((s, i) => [s.id, i + 1])), run = (o: string[]) => simulate(o.flatMap((id) => ix.get(id) ?? []), pool, mx, p, day, Infinity, last, true);
  // Lo primero, no llegar a nada cerrado; después, acabar pronto y andar poco
  const cost = (o: string[]) => { const s = run(o); return s.events.filter((e) => e.sight?.hours && opening(e.sight, e.from, 5) === false).length * 1e6 + (s.end - p.startAt) / 60e3 + s.travel; };
  let best = [...ids], v = cost(best);
  for (let again = true, turn = 0; again && turn < 20; turn++) {
    again = false;
    for (let a = 0; a < best.length; a++) for (let b = 0; b < best.length; b++) {
      if (a === b) continue;
      const moved = best.filter((_, k) => k !== a); moved.splice(b, 0, best[a]);
      const turned = a < b ? [...best.slice(0, a), ...best.slice(a, b + 1).reverse(), ...best.slice(b + 1)] : moved;
      for (const o of [moved, turned]) { const c = cost(o); if (c < v - 0.5) { best = o; v = c; again = true; } }
    }
  }
  return best;
}
/** Un punto más en la matriz, sin volver a pedir los demás: `to`, desde cada punto hasta él; `from`, desde él a cada uno. */
export function widen(mx: Matrix, to: { min: number[]; m: number[] }, from: { min: number[]; m: number[] }, real: boolean): Matrix {
  return { min: [...mx.min.map((r, i) => [...r, to.min[i]]), [...from.min, 0]], m: [...mx.m.map((r, i) => [...r, to.m[i]]), [...from.m, 0]], real: mx.real && real };
}
export const orderOf = (t: Trip) => t.days.map((d) => d.events.flatMap((e) => (e.kind === 'visita' ? [e.sight!.id] : [])));

/** El viaje en texto, para compartirlo. */
export function tripText(t: Trip, title: string): string {
  const hm = (x: number) => new Date(x).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }), eur = (x: number) => `${x.toFixed(2).replace('.', ',').replace(',00', '')} €`;
  const out = [title];
  t.days.forEach((d, i) => {
    if (!d.events.length) return;
    out.push('', `${t.days.length > 1 ? `Día ${i + 1}, ` : ''}${new Date(d.date).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}`);
    for (const e of d.events) out.push(e.kind === 'visita' ? `${hm(e.from)} ${e.sight!.name}${e.cost !== undefined ? ` (${e.cost ? eur(e.cost) : 'gratis'})` : ''}` : `${hm(e.from)} ${e.kind === 'comida' ? 'Comida' : e.kind === 'cena' ? 'Cena' : e.kind === 'vuelta' ? 'Vuelta' : 'Descanso'}${e.place ? `: ${e.place.name}` : ''}`);
  });
  if (t.total) out.push('', `Presupuesto por persona: ${eur(t.total)}${t.unpriced ? ` y ${t.unpriced} entradas sin precio confirmado` : ''}`);
  out.push('', 'Hecho con Atajo');
  return out.join('\n');
}
