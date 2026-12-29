/**
 * Tiempos de conducción y descanso: reparte un viaje según el Reglamento (CE) 561/2006 (artículos 4, 6, 7 y 8, con
 * los cambios del Reglamento (UE) 2020/1054). Es una ayuda para planificar: no registra nada ni sustituye al
 * tacógrafo, y no contempla las excepciones nacionales ni la conducción en equipo.
 */
import { msg } from '../i18n/index.ts';
const H = 3600;
export const LIMITS = {
  /** conducción sin pausa */ block: 4.5 * H, /** pausa (o 15 + 30 min) */ pause: 45 * 60,
  /** conducción diaria, y ampliada dos veces por semana */ day: 9 * H, dayExt: 10 * H,
  week: 56 * H, fortnight: 90 * H,
  /** descanso diario normal y reducido (tres veces entre descansos semanales) */ rest: 11 * H, restShort: 9 * H,
  weekly: 45 * H, weeklyShort: 24 * H,
};
export interface DriverState {
  /** segundos conducidos desde la última pausa de 45 min, hoy, esta semana y la semana pasada */
  block: number; day: number; week: number; lastWeek: number;
  /** segundos desde que empezó la jornada */
  shift: number;
  /** usar las ampliaciones que quedan: días de 10 h y descansos de 9 h */
  extDays: number; shortRests: number;
}
export const freshDriver = (): DriverState => ({ block: 0, day: 0, week: 0, lastWeek: 0, shift: 0, extDays: 0, shortRests: 0 });
export type Halt = 'pausa' | 'descanso' | 'semanal' | 'entrega';
export interface PlanItem { kind: 'conducir' | Halt; /** segundos desde la salida */ from: number; to: number; /** segundos de conducción acumulados al empezar (para situarlo en la ruta) */ drive: number; /** por qué */ why?: string; stop?: number }
export interface DrivePlan { items: PlanItem[]; /** de la salida a la llegada, con pausas */ total: number; driving: number; halts: number; week: number; legal: boolean; notes: string[] }

/** `legs`: segundos de conducción de cada tramo; `work`: segundos de trabajo en cada entrega. */
export function planDriving(legs: number[], work: number, s: DriverState): DrivePlan {
  const items: PlanItem[] = [], notes: string[] = [], st = { ...s };
  let t = 0, done = 0, halts = 0, legal = true;
  const halt = (kind: Halt, len: number, why: string, stop?: number) => { items.push({ kind, from: t, to: t + len, drive: done, why, ...(stop !== undefined ? { stop } : {}) }); t += len; if (kind !== 'entrega') halts += len; };
  const rest = (why: string) => {
    if (st.week >= LIMITS.week - 60 || st.week + st.lastWeek >= LIMITS.fortnight - 60) { halt('semanal', LIMITS.weekly, st.week >= LIMITS.week - 60 ? msg('camion.maximo_de_56_horas_de_conduccion_en_la') : msg('camion.maximo_de_90_horas_en_dos_semanas')); st.lastWeek = st.week; st.week = 0; }
    else { const short = st.shortRests > 0; halt('descanso', short ? LIMITS.restShort : LIMITS.rest, why); if (short) st.shortRests--; }
    st.day = st.block = st.shift = 0;
  };
  for (let i = 0; i < legs.length; i++) {
    let left = legs[i];
    while (left > 1) {
      const cap = st.extDays > 0 ? LIMITS.dayExt : LIMITS.day, restLen = st.shortRests > 0 ? LIMITS.restShort : LIMITS.rest;
      const can = { pausa: LIMITS.block - st.block, dia: cap - st.day, jornada: 24 * H - restLen - st.shift, semana: Math.min(LIMITS.week - st.week, LIMITS.fortnight - st.week - st.lastWeek) };
      if (can.dia <= 60 || can.jornada <= 60 || can.semana <= 60) { rest(can.dia <= 60 ? msg('camion.maximo_de_horas_de_conduccion_al_dia', { que: cap / H }) : can.jornada <= 60 ? msg('camion.el_descanso_tiene_que_caber_en_las_24') : msg('camion.maximo_semanal_de_conduccion')); if (st.day === 0 && cap === LIMITS.dayExt) st.extDays = Math.max(0, st.extDays - 1); continue; }
      if (can.pausa <= 60) { halt('pausa', LIMITS.pause, msg('camion.pausa_de_45_minutos_tras_4_horas_y')); st.block = 0; st.shift += LIMITS.pause; continue; }
      const go = Math.min(left, can.pausa, can.dia, can.jornada, can.semana), last = items[items.length - 1];
      if (last?.kind === 'conducir' && last.to === t) last.to += go; else items.push({ kind: 'conducir', from: t, to: t + go, drive: done });
      t += go; done += go; left -= go; st.block += go; st.day += go; st.week += go; st.shift += go;
    }
    if (i < legs.length - 1 && work > 0) { halt('entrega', work, msg('camion.carga_o_descarga'), i); st.shift += work; /* el trabajo no cuenta como pausa */ }
  }
  if (s.block > LIMITS.block || s.day > LIMITS.dayExt || s.week > LIMITS.week) { legal = false; notes.push(msg('camion.lo_que_ya_has_conducido_supera_el')); }
  if (st.day > LIMITS.day) notes.push(msg('camion.el_ultimo_dia_usa_la_ampliacion_a_10'));
  return { items, total: t, driving: done, halts, week: st.week, legal, notes };
}

export interface CostInput { meters: number; seconds: number; /** litros cada 100 km */ consumption: number; /** €/l; null si no se sabe */ price: number | null; /** €/hora del conductor; 0 = no contar */ hour: number; /** otros costes por km (neumáticos, mantenimiento) */ perKm: number; tolls: number }
export const tripCost = (c: CostInput) => {
  const liters = (c.meters / 1e5) * c.consumption, fuel = c.price === null ? null : liters * c.price, driver = (c.seconds / H) * c.hour, other = (c.meters / 1000) * c.perKm;
  return { liters, fuel, driver, other, tolls: c.tolls, total: (fuel ?? 0) + driver + other + c.tolls };
};
