/**
 * Prohibiciones generales de circular a camiones de mercancías fuera de España: la norma permanente de cada país (fines
 * de semana, festivos y, en Suiza, todas las noches). Solo están los países cuya regla se ha comprobado en una fuente
 * oficial (docs/camiones-normativa.md); de los demás se dice que no se sabe.
 *
 * No es el detalle por carreteras: cada país publica además un calendario anual con más días (sábados de verano, puentes).
 * Los de un año solo cuentan si está puesto aquí; si no, se avisa de que falta.
 */
import { dec, msg } from '../i18n/index.ts';
import { countriesNear, countryName } from '../api/world.ts';
import type { Route } from '../types.ts';
import { isHoliday } from '../util/holidays.ts';
import { secondsAt, type CalendarHit } from './calendar.ts';
import { isLight, type Truck } from './rules.ts';
import { thereIn } from '../util/zone.ts';

type Span = [number, number]; // minutos del día
interface Ban {
  /** a partir de cuántas toneladas (masa máxima autorizada) */
  over: number;
  /** horas con prohibición de un día */
  on: (d: Date, holiday: (d: Date) => boolean) => Span[];
  text: string;
  /** días añadidos por la norma de cada año: AAAA-MM-DD y horas */
  extra?: Record<number, { days: string[]; h: Span }>;
  /** cómo avisar si falta el calendario de ese año */
  yearly?: string;
  url: string;
}
const H = 60, DAY = 24 * H, iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const next = (d: Date, n = 1) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

const BANS: Record<string, Ban> = {
  // Arrêté du 16 avril 2021 y, para 2026, arrêté du 26 décembre 2025
  FR: {
    over: 7.5, text: msg('camion.del_sabado_a_las_22_00_al_domingo_a'),
    on: (d, h) => { const free = d.getDay() !== 0 && !h(d), eve = d.getDay() === 6 || h(next(d)); return [...(free ? [] : [[0, 22 * H] as Span]), ...(eve ? [[22 * H, DAY] as Span] : [])]; },
    extra: { 2026: { days: ['2026-07-11', '2026-07-18', '2026-07-25', '2026-08-01', '2026-08-08'], h: [7 * H, 19 * H] } },
    yearly: msg('camion.francia_anade_cada_ano_varios_sabados'), url: 'https://www.bison-fute.gouv.fr/regime-general,10852.html',
  },
  DE: { over: 7.5, text: msg('camion.domingos_y_festivos_de_0_00_a_22_00'), on: (d, h) => (d.getDay() === 0 || h(d) ? [[0, 22 * H]] : []), yearly: msg('camion.en_julio_y_agosto_alemania_tambien_lo'), url: 'https://www.bison-fute.gouv.fr/restrictions-pays-limitrophes.html' },
  // Decreto MIT n. 325 del 12/12/2025 (calendario de 2026)
  IT: { over: 7.5, text: msg('camion.domingos_y_festivos_de_9_00_a_22_00'), on: (d, h) => (d.getDay() === 0 || h(d) ? [[d.getMonth() >= 5 && d.getMonth() <= 8 ? 7 * H : 9 * H, 22 * H]] : []), yearly: msg('camion.italia_anade_cada_ano_viernes_y'), url: 'https://mit.gov.it/node/21641' },
  CH: { over: 3.5, text: msg('camion.todas_las_noches_de_22_00_a_5_00_y'), on: (d, h) => (d.getDay() === 0 || h(d) ? [[0, DAY]] : [[0, 5 * H], [22 * H, DAY]]), url: 'https://www.bison-fute.gouv.fr/restrictions-pays-limitrophes.html' },
};
/** Países sin prohibición general de fin de semana, comprobado. */
const NONE = new Set(['BE']);

/** ¿Hay prohibición general en ese país en ese momento? */
export function banned(cc: string, t: number): boolean {
  const b = BANS[cc], d = thereIn(cc, t), m = d.getHours() * 60 + d.getMinutes();
  if (!b) return false;
  const x = b.extra?.[d.getFullYear()];
  return b.on(d, (q) => isHoliday(cc, q)).some(([a, z]) => m >= a && m < z) || (!!x && x.days.includes(iso(d)) && m >= x.h[0] && m < x.h[1]);
}

/** Tramos de la ruta por país: [país, desde, hasta] en metros. */
export function countriesOn(route: Pick<Route, 'line'>, step = 8000): { cc: string; from: number; to: number }[] {
  const out: { cc: string; from: number; to: number }[] = [];
  for (let d = 0; ; d = Math.min(route.line.length, d + step)) {
    const cc = countriesNear(route.line.at(d).p, 300, 1)[0], last = out[out.length - 1];
    if (cc && last?.cc !== cc) { if (last) last.to = d; out.push({ cc, from: d, to: d }); } else if (last) last.to = d;
    if (d >= route.line.length) break;
  }
  return out;
}

/** Prohibiciones generales de los países por los que pasa la ruta, y si se está dentro a esas horas. */
export function abroadAlong(route: Route, t: Truck, when: Date): CalendarHit[] {
  // Son para el transporte de mercancías con vehículos pesados. A una furgoneta de más de 2,5 t que cruza la frontera le toca,
  // desde el 1/7/2026, llevar tacógrafo si es transporte por cuenta ajena (Reglamento (CE) 561/2006)
  if (isLight(t)) {
    if (t.kind !== 'furgoneta' || t.mma <= 2.5 || new Set(countriesOn(route, 20000).map((x) => x.cc)).size < 2) return [];
    return [{ row: { r: '*', h: [], w: 'mma7.5', d: [], m: '' }, d: null, active: false, at: when.getTime(), text: msg('camion.viaje_a_otro_pais_con_mas_de_2_5_t_de') }];
  }
  const out: CalendarHit[] = [], start = when.getTime(), unknown = new Set<string>();
  const row = (cc: string) => ({ r: countryName(cc), h: [], w: 'mma7.5' as const, d: [], m: '' });
  for (const s of countriesOn(route)) {
    if (s.cc === 'ES' || s.to - s.from < 1000) continue;
    const b = BANS[s.cc];
    if (!b) { if (!NONE.has(s.cc) && t.mma > 3.5) unknown.add(s.cc); continue; }
    if (t.mma <= b.over) continue;
    const a = start + secondsAt(route, s.from) * 1000, z = start + secondsAt(route, s.to) * 1000, year = new Date(a).getFullYear();
    // Se mira cada diez minutos mientras se está en el país
    let hit = 0;
    for (let q = a; q <= z && !hit; q += 6e5) if (banned(s.cc, q)) hit = q;
    const later = !hit && [12, 24].some((h) => banned(s.cc, a + h * 36e5));
    const more = b.yearly && !b.extra?.[year] ? ` ${msg('camion.consulta_el_calendario_de', { motivo: b.yearly, ano: year })}` : '';
    if (hit) {
      let d = s.from;
      while (d < s.to && start + secondsAt(route, d) * 1000 < hit) d += 2000;
      out.push({ row: row(s.cc), d: Math.min(d, s.to), active: true, at: hit, text: msg('camion.prohibido_circular_a_camiones_de_mas', { pais: countryName(s.cc), valor: dec(b.over), texto: b.text, resto: more }) });
    } else if (later || (b.yearly && !b.extra?.[year] && [5, 6, 7].includes(new Date(a).getMonth()))) out.push({ row: row(s.cc), d: s.from, active: false, at: a, text: msg('camion.a_esa_hora_puedes_circular_pero_esta', { pais: countryName(s.cc), valor: dec(b.over), texto: b.text, resto: more }) });
  }
  if (unknown.size) out.push({ row: { r: '*', h: [], w: 'mma7.5', d: [], m: '' }, d: null, active: false, at: start, text: msg('camion.no_tenemos_el_calendario_de', { x: [...unknown].map(countryName).join(', ') }) });
  return out;
}
