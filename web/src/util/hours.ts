/**
 * Lector de horarios de OpenStreetMap («Mo-Fr 09:00-14:00,17:00-20:00; Sa 10:00-14:00; PH off»): días, meses y fechas
 * («Oct-Apr: …», «Dec 24 off», «Jun 15-Sep 15»), festivos nacionales, «primer domingo» (Su[1]) y salida o puesta del sol.
 * Lo que no se entiende da null: antes no saberlo que decir «abierto» sin estarlo.
 */
import { listAnd, msg, several, weekdays, when } from '../i18n/index.ts';
import { holidayOf } from './holidays.ts';
import type { LngLat } from './geo.ts';

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export interface Where { /** país, para los festivos */ cc?: string; at?: LngLat; /** minutos que el reloj de allí va por delante de la hora universal, para la salida del sol; sin él, los del teléfono */ off?: number }

type Clock = { m: number } | { sun: 'rise' | 'set'; off: number };
interface Span { a: Clock; b: Clock | null }
interface Rule {
  /** se suma a la anterior (separadas por coma) en vez de sustituirla */
  add: boolean;
  dates: { from: [number, number]; to: [number, number] }[];
  days: { from: number; to: number; nth?: number[] }[];
  ph: boolean; sh: boolean;
  /** null = todo el día; [] = cerrado */
  spans: Span[] | null;
}

const MON = MONTHS.join('|'), DAY = DAYS.join('|');
const DATE1 = `(?:\\d{4}\\s+)?(?:${MON})(?:\\s+\\d{1,2}(?!\\d|:\\d))?`, DAYNO = '\\d{1,2}(?!\\d|:\\d)', TO = `(?:\\s*-\\s*(?:${DATE1}|${DAYNO}))?`, DATES = `${DATE1}${TO}(?:\\s*,\\s*(?:${DATE1}|${DAYNO})${TO})*`;
const DAY1 = `(?:PH|SH|(?:${DAY})(?:\\[[\\d,\\s-]+\\])?(?:\\s*-\\s*(?:${DAY}))?)`, DAYSEL = `${DAY1}(?:\\s*,\\s*${DAY1})*`;
const T = '(?:\\d{1,2}:\\d{2}|\\(?(?:sunrise|sunset|dawn|dusk)(?:\\s*[+-]\\s*\\d{1,2}:\\d{2})?\\)?)', SPAN = `${T}(?:\\s*-\\s*${T})?\\+?`, TIMES = `${SPAN}(?:\\s*,\\s*${SPAN})*`;
const RULE = new RegExp(`^(?:(${DATES})\\s*:?\\s*)?(?:(${DAYSEL})\\s*:?\\s*)?(?:(24/7|${TIMES})|(off|closed))?\\s*(?:open)?$`, 'i');

const clock = (t: string): Clock => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (m) return { m: +m[1] * 60 + +m[2] };
  const s = /(sunrise|sunset|dawn|dusk)(?:\s*([+-])\s*(\d{1,2}):(\d{2}))?/i.exec(t)!, k = s[1].toLowerCase(), extra = s[2] ? (s[2] === '-' ? -1 : 1) * (+s[3] * 60 + +s[4]) : 0;
  return { sun: k === 'sunrise' || k === 'dawn' ? 'rise' : 'set', off: extra + (k === 'dawn' ? -30 : k === 'dusk' ? 30 : 0) };
};
const idx = (l: string[], x: string) => l.findIndex((y) => y.toLowerCase() === x.toLowerCase());

/** Días de un mes a partir de «Jun 15-Sep 15», «Dec 24,25», «Apr-Oct»… */
function dates(s: string): Rule['dates'] {
  const out: Rule['dates'] = [];
  let month = 0;
  for (const part of s.split(',').map((x) => x.trim()).filter(Boolean)) {
    const [a, b] = part.split(/\s*-\s*/), rd = (x: string): [number, number] => { const m = new RegExp(`(?:(${MON})\\s*)?(\\d{1,2})?$`, 'i').exec(x.replace(/^\d{4}\s+/, ''))!; if (m[1]) month = idx(MONTHS, m[1]); return [month, m[2] ? +m[2] : 0]; };
    const from = rd(a), to = b === undefined ? from : rd(b);
    out.push({ from: [from[0], from[1] || 1], to: [to[0], to[1] || 31] });
  }
  return out;
}

const seen = new Map<string, Rule[] | null>();
function parse(oh: string): Rule[] | null {
  let r = seen.get(oh);
  if (r === undefined) { r = read(oh); if (seen.size > 3000) seen.clear(); seen.set(oh, r); }
  return r;
}
function read(oh: string): Rule[] | null {
  const out: Rule[] = [];
  // Los comentarios entre comillas no cambian el horario; «||» es una alternativa para cuando no se sabe
  const s = oh.replace(/"[^"]*"/g, '').split('||')[0].trim();
  for (const [i, group] of s.split(/\s*;\s*/).entries()) {
    if (!group.trim()) continue;
    // «Mo-Fr 09:00-14:00, Sa 10:00-13:00»: la coma seguida de un día (o fecha) con hora detrás de una hora abre otra regla
    const parts = group.split(new RegExp(`(?<=\\d\\+?|off|closed)\\s*,\\s*(?=(?:${DAY}|PH|SH|${MON})\\b)`, 'i')), joined: string[] = [];
    for (const p of parts) { const last = joined[joined.length - 1]; if (last !== undefined && !/:\d{2}|off|closed|sun|dusk|dawn/i.test(last)) joined[joined.length - 1] = `${last},${p}`; else joined.push(p); }
    for (const [k, p] of joined.entries()) {
      const m = RULE.exec(p.trim());
      if (!m || (!m[1] && !m[2] && !m[3] && !m[4])) return null;
      const days: Rule['days'] = [];
      let ph = false, sh = false;
      for (const d of (m[2] ?? '').match(new RegExp(DAY1, 'gi')) ?? []) {
        if (/^PH$/i.test(d)) { ph = true; continue; }
        if (/^SH$/i.test(d)) { sh = true; continue; }
        const x = /^(\w\w)(?:\[([\d,\s-]+)\])?(?:\s*-\s*(\w\w))?$/.exec(d)!, from = idx(DAYS, x[1]);
        days.push({ from, to: x[3] ? idx(DAYS, x[3]) : from, ...(x[2] ? { nth: x[2].split(',').flatMap((n) => { const r = /^\s*(\d)-(\d)\s*$/.exec(n); return r ? Array.from({ length: +r[2] - +r[1] + 1 }, (_, q) => +r[1] + q) : [+n]; }) } : {}) });
      }
      const spans = m[4] ? [] : !m[3] || m[3] === '24/7' ? null : m[3].split(/\s*,\s*/).map((t): Span => { const plus = /\+$/.test(t), [a, b] = t.replace(/\+$/, '').match(new RegExp(T, 'gi'))!; return { a: clock(a), b: b ? clock(b) : plus ? null : null }; });
      // Una hora suelta sin «+» no es un horario
      if (spans?.some((x) => !x.b) && !/\+/.test(m[3] ?? '')) return null;
      out.push({ add: k > 0 && i >= 0, dates: m[1] ? dates(m[1]) : [], days, ph, sh, spans });
    }
  }
  return out.length ? out : null;
}

/** Salida y puesta del sol en minutos del día (en la hora de `zone`; sin ella, la del teléfono), con error de pocos minutos. */
export function sunTimes(d: Date, at: LngLat, zone?: number): [number, number] {
  const day = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5), g = (2 * Math.PI * (day - 1)) / 365;
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)), dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g);
  const la = (at[1] * Math.PI) / 180, c = Math.cos((90.833 * Math.PI) / 180) / (Math.cos(la) * Math.cos(dec)) - Math.tan(la) * Math.tan(dec), h = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI, off = zone ?? -d.getTimezoneOffset();
  return [Math.round(720 - 4 * (at[0] + h) - eq + off), Math.round(720 - 4 * (at[0] - h) - eq + off)];
}

const inDates = (l: Rule['dates'], m: number, d: number) => l.some(({ from: [a, b], to: [c, e] }) => { const x = m * 40 + d, s = a * 40 + b, t = c * 40 + e; return s <= t ? x >= s && x <= t : x >= s || x <= t; });
type Open = { a: number; b: number; /** no se sabe a qué hora cierra */ end?: boolean };
/** Tramos abiertos de un día (minutos; pueden pasar de medianoche) y si lo dice una regla de festivos. */
function dayOf(rules: Rule[], date: Date, w: Where): { spans: Open[]; ph: boolean } {
  const wd = (date.getDay() + 6) % 7, m = date.getMonth(), d = date.getDate(), hol = w.cc ? holidayOf(w.cc, date) !== null : false;
  let spans: Open[] = [], ph = false;
  for (const r of rules) {
    if (r.dates.length && !inDates(r.dates, m, d)) continue;
    const byDay = r.days.some((x) => (x.from <= x.to ? wd >= x.from && wd <= x.to : wd >= x.from || wd <= x.to) && (!x.nth || x.nth.includes(Math.ceil(d / 7)))), any = !r.days.length && !r.ph && !r.sh;
    if (!any && !byDay && !(r.ph && hol)) continue;
    // Una regla de días de la semana no deshace lo que ya se ha dicho para el festivo («PH off; Mo-Fr …» escrito al revés)
    if (hol && ph && !r.ph) continue;
    if (r.ph && hol) ph = true;
    const sun = (c: Clock) => ('m' in c ? c.m : sunTimes(date, w.at!, w.off)[c.sun === 'rise' ? 0 : 1] + c.off);
    const mine: Open[] = r.spans === null ? [{ a: 0, b: 1440 }] : r.spans.map((s) => { const a = sun(s.a), b = s.b ? sun(s.b) : 1440; return { a, b: b <= a ? b + 1440 : b, ...(s.b ? {} : { end: true }) }; });
    spans = r.add && mine.length ? [...spans, ...mine] : mine;
  }
  return { spans: spans.sort((x, y) => x.a - y.a), ph };
}

/** «9:00», o «9:00 AM» donde se dice así */
const hm = (m: number) => when(new Date(2024, 0, 1, Math.floor((m % 1440) / 60), m % 60), { hour: 'numeric', minute: '2-digit' });

export interface OpenState {
  open: boolean;
  /** "Abierto, cierra a las 20:00" */
  text: string;
  /** hoy es fiesta nacional y el horario no dice qué pasa los festivos: lo que diga es de un día normal */
  holiday?: string;
  /** para la ficha: el festivo de hoy o el del día en que dice que abre */
  note?: string;
}
/** ¿Está abierto? null si no se sabe, también en una fiesta de la que el horario no habla: casi todo cierra. */
export const openNow = (o: OpenState | null | undefined): boolean | null => (!o || (o.open && o.holiday) ? null : o.open);

/** `now` es la hora y el día del sitio. Para saber si algo está abierto ahora, openAt() (zone.ts): lee el reloj de allí. */
export function openState(oh: string, now = new Date(), w: Where = {}): OpenState | null {
  const rules = parse(oh.trim());
  // Sin saber dónde está no se puede calcular la hora del sol
  if (!rules || (!w.at && rules.some((r) => r.spans?.some((s) => 'sun' in s.a || (s.b && 'sun' in s.b))))) return null;
  const on = (i: number) => dayOf(rules, new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12), w), min = now.getHours() * 60 + now.getMinutes(), today = on(0);
  /** Fiesta nacional de ese día, si el horario no dice nada de ella. */
  const feast = (i: number) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 12), n = w.cc ? holidayOf(w.cc, d) : null; return n && !rules.some((r) => r.ph || (r.dates.length && inDates(r.dates, d.getMonth(), d.getDate()))) ? n : null; };
  const name = feast(0), holiday = name ? { holiday: name, note: msg('horas.festivo_hoy', { fiesta: name }) } : {};
  if (rules.every((r) => r.spans === null && !r.dates.length && !r.days.length)) return { open: true, text: msg('horas.abierto_24') };
  for (const [l, off] of [[today.spans, 0], [on(-1).spans, 1440]] as const)
    for (const s of l) if (min + off >= s.a && min + off < s.b) { const desde = hm(s.a), hasta = hm(s.b), all = s.b - s.a >= 1440; return { open: true, text: name ? msg(s.end ? 'horas.normal_desde' : all ? 'horas.normal_todo' : 'horas.normal_hasta', { desde, hasta }) : msg(s.end ? 'horas.abierto_desde' : all ? 'horas.abierto_todo' : 'horas.abierto_hasta', { desde, hasta }), ...holiday }; }
  for (let i = 0; i < 8; i++) {
    const next = (i ? on(i).spans : today.spans).map((s) => s.a).filter((a) => i > 0 || a > min)[0];
    if (next !== undefined) { const f = i ? feast(i) : null; return { open: false, text: msg(i === 0 ? 'horas.abre_hoy' : i === 1 ? 'horas.abre_manana' : 'horas.abre_dia', { hora: hm(next), dia: weekdays()[(((now.getDay() + 6) % 7) + i) % 7] }), ...holiday, ...(f ? { note: msg(i === 1 ? 'horas.festivo_manana' : 'horas.festivo_dia', { fiesta: f }) } : {}) }; }
  }
  return { open: false, text: msg('horas.cerrado'), ...holiday };
}

const SAY: Record<string, 'horas.festivos' | 'horas.vacaciones' | 'horas.no_abre' | 'horas.amanecer' | 'horas.anochecer' | 'horas.alba' | 'horas.ocaso'> = { ph: 'horas.festivos', sh: 'horas.vacaciones', off: 'horas.no_abre', closed: 'horas.no_abre', sunrise: 'horas.amanecer', sunset: 'horas.anochecer', dawn: 'horas.alba', dusk: 'horas.ocaso' };
const nice = (h: string, m: string) => (+h > 23 ? `${+h}:${m}` : hm(+h * 60 + +m));
const monthOf = (x: string) => MONTHS.findIndex((y) => y.toLowerCase() === x.toLowerCase());
/** Horario legible, una línea por regla. */
export const prettyHours = (oh: string): string[] =>
  oh === '24/7' ? [msg('horas.siempre')] : oh.split(/\s*;\s*/).filter(Boolean).map((r) => r
    // Primero las horas, que son lo que lleva comas: «9:00-14:00 y 17:00-20:00»
    .replace(new RegExp(TIMES, 'g'), (l) => listAnd(l.split(/\s*,\s*/).map((x) => { const t = x.replace(/\b(\d{1,2}):(\d\d)\b/g, (_, h: string, m: string) => nice(h, m)); return t.endsWith('+') ? msg('horas.en_adelante', { hora: t.slice(0, -1) }) : t; })))
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su)\[(\d)\]/g, (_, d: string, n: string) => msg('horas.enesimo', { n: +n, dia: weekdays()[DAYS.indexOf(d)] }))
    .replace(new RegExp(`\\b(${MON}) (\\d{1,2})\\b(?!:)`, 'gi'), (_, m: string, d: string) => when(new Date(2024, monthOf(m), +d, 12), { day: 'numeric', month: 'short' }))
    .replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|SH|off|closed|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|sunrise|sunset|dawn|dusk)\b/gi, (x) => {
      const d = DAYS.findIndex((y) => y.toLowerCase() === x.toLowerCase()), k = SAY[x.toLowerCase()];
      return k ? msg(k) : d >= 0 ? several('horas.dias')[d] : when(new Date(2024, monthOf(x), 15, 12), { month: 'short' });
    }).replace(/,(?=\S)/g, ', '));

/**
 * Horario del Ministerio («L-D: 24H», «L-V: 07:00-22:00; S: 08:00-14:00») en el formato de OpenStreetMap,
 * para saber si una gasolinera está abierta. null si no se entiende.
 */
export function ministryHours(h: string): string | null {
  const D: Record<string, string> = { L: 'Mo', M: 'Tu', X: 'We', J: 'Th', V: 'Fr', S: 'Sa', D: 'Su' };
  const out: string[] = [];
  for (const rule of h.split(';').map((r) => r.trim()).filter(Boolean)) {
    const m = /^([LMXJVSD])(?:-([LMXJVSD]))?\s*:\s*(24H|[\d:\s,y-]+)$/i.exec(rule);
    if (!m) return null;
    const days = D[m[1].toUpperCase()] + (m[2] ? `-${D[m[2].toUpperCase()]}` : '');
    const times = /^24H$/i.test(m[3]) ? '00:00-24:00' : m[3].replace(/\s*y\s*/g, ',').replace(/\s+/g, '');
    out.push(`${days} ${times}`);
  }
  if (!out.length) return null;
  return out.join('; ') === 'Mo-Su 00:00-24:00' ? '24/7' : out.join('; ');
}
