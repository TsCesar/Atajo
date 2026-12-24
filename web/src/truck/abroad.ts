/**
 * Prohibiciones generales de circular a camiones de mercancías fuera de España: la norma permanente de cada país (fines
 * de semana, festivos y, en Suiza, todas las noches). Solo están los países cuya regla se ha comprobado en una fuente
 * oficial (docs/camiones-normativa.md); de los demás se dice que no se sabe.
 *
 * No es el detalle por carreteras: cada país publica además un calendario anual con más días (sábados de verano, puentes).
 * Los de un año solo cuentan si está puesto aquí; si no, se avisa de que falta.
 */
import { countriesNear, countryName } from '../api/world.ts';
import type { Route } from '../types.ts';
import { secondsAt, type CalendarHit } from './calendar.ts';
import { isLight, type Truck } from './rules.ts';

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

/** Domingo de Pascua (calendario gregoriano). */
export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1, 12);
}
/** Festivos nacionales: días fijos (MM-DD) y los que dependen de la Pascua (días desde el domingo). */
const HOLIDAYS: Record<string, { fixed: string; easter: number[] }> = {
  FR: { fixed: '01-01 05-01 05-08 07-14 08-15 11-01 11-11 12-25', easter: [1, 39, 50] },
  DE: { fixed: '01-01 05-01 10-03 12-25 12-26', easter: [-2, 1, 39, 50] },
  IT: { fixed: '01-01 01-06 04-25 05-01 06-02 08-15 11-01 12-08 12-25 12-26', easter: [0, 1] },
  CH: { fixed: '01-01 08-01 12-25 12-26', easter: [-2, 1, 39, 50] },
};
export function isHoliday(cc: string, d: Date): boolean {
  const l = HOLIDAYS[cc];
  if (!l) return false;
  if (l.fixed.split(' ').includes(iso(d).slice(5))) return true;
  const e = easter(d.getFullYear());
  return l.easter.some((n) => iso(next(e, n)) === iso(d));
}

const BANS: Record<string, Ban> = {
  // Arrêté du 16 avril 2021 y, para 2026, arrêté du 26 décembre 2025
  FR: {
    over: 7.5, text: 'del sábado a las 22:00 al domingo a las 22:00, y en festivos desde las 22:00 de la víspera',
    on: (d, h) => { const free = d.getDay() !== 0 && !h(d), eve = d.getDay() === 6 || h(next(d)); return [...(free ? [] : [[0, 22 * H] as Span]), ...(eve ? [[22 * H, DAY] as Span] : [])]; },
    extra: { 2026: { days: ['2026-07-11', '2026-07-18', '2026-07-25', '2026-08-01', '2026-08-08'], h: [7 * H, 19 * H] } },
    yearly: 'Francia añade cada año varios sábados de verano de 7:00 a 19:00', url: 'https://www.bison-fute.gouv.fr/regime-general,10852.html',
  },
  DE: { over: 7.5, text: 'domingos y festivos de 0:00 a 22:00', on: (d, h) => (d.getDay() === 0 || h(d) ? [[0, 22 * H]] : []), yearly: 'En julio y agosto Alemania también lo prohíbe los sábados de 7:00 a 20:00 en algunas autopistas', url: 'https://www.bison-fute.gouv.fr/restrictions-pays-limitrophes.html' },
  // Decreto MIT n. 325 del 12/12/2025 (calendario de 2026)
  IT: { over: 7.5, text: 'domingos y festivos de 9:00 a 22:00 (desde las 7:00 de junio a septiembre)', on: (d, h) => (d.getDay() === 0 || h(d) ? [[d.getMonth() >= 5 && d.getMonth() <= 8 ? 7 * H : 9 * H, 22 * H]] : []), yearly: 'Italia añade cada año viernes y sábados de verano, Semana Santa y Navidad', url: 'https://mit.gov.it/node/21641' },
  CH: { over: 3.5, text: 'todas las noches de 22:00 a 5:00, y domingos y festivos todo el día', on: (d, h) => (d.getDay() === 0 || h(d) ? [[0, DAY]] : [[0, 5 * H], [22 * H, DAY]]), url: 'https://www.bison-fute.gouv.fr/restrictions-pays-limitrophes.html' },
};
/** Países sin prohibición general de fin de semana, comprobado. */
const NONE = new Set(['BE']);

/** ¿Hay prohibición general en ese país en ese momento? */
export function banned(cc: string, t: number): boolean {
  const b = BANS[cc], d = new Date(t), m = d.getHours() * 60 + d.getMinutes();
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
  // Son para el transporte de mercancías con vehículos pesados
  if (isLight(t)) return [];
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
    const more = b.yearly && !b.extra?.[year] ? ` ${b.yearly}: consulta el calendario de ${year}.` : '';
    if (hit) {
      let d = s.from;
      while (d < s.to && start + secondsAt(route, d) * 1000 < hit) d += 2000;
      out.push({ row: row(s.cc), d: Math.min(d, s.to), active: true, at: hit, text: `${countryName(s.cc)}: prohibido circular a camiones de más de ${String(b.over).replace('.', ',')} t, ${b.text}.${more}` });
    } else if (later || (b.yearly && !b.extra?.[year] && [5, 6, 7].includes(new Date(a).getMonth()))) out.push({ row: row(s.cc), d: s.from, active: false, at: a, text: `${countryName(s.cc)}: a esa hora puedes circular, pero está prohibido a camiones de más de ${String(b.over).replace('.', ',')} t ${b.text}.${more}` });
  }
  if (unknown.size) out.push({ row: { r: '*', h: [], w: 'mma7.5', d: [], m: '' }, d: null, active: false, at: start, text: `No tenemos el calendario de prohibiciones a camiones de ${[...unknown].map(countryName).join(', ')}: compruébalo antes de salir.` });
  return out;
}
