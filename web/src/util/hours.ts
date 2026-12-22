/** Lector de los horarios más corrientes de OpenStreetMap ("Mo-Fr 09:00-14:00,17:00-20:00; Sa 10:00-14:00"). */
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const ES: Record<string, string> = { Mo: 'L', Tu: 'M', We: 'X', Th: 'J', Fr: 'V', Sa: 'S', Su: 'D', PH: 'festivos', off: 'cerrado', closed: 'cerrado' };
type Week = [number, number][][];

function parse(oh: string): Week | null {
  const s = oh.trim();
  if (/^24\/7$/.test(s)) return DAYS.map(() => [[0, 1440]]);
  const week: Week = DAYS.map(() => []);
  let any = false;
  for (const rule of s.split(/\s*;\s*/)) {
    if (!rule) continue;
    const m = /^((?:(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?(?:\s*,\s*)?)+)?\s*(off|closed|[\d:,\s+-]+)?$/.exec(rule);
    if (!m || (!m[1] && !m[2])) return null;
    const days = new Set<number>();
    for (const part of (m[1] ?? 'Mo-Su').split(',').map((x) => x.trim()).filter(Boolean)) {
      if (part === 'PH' || part === 'SH') continue;
      const [a, b] = part.split('-').map((d) => DAYS.indexOf(d));
      if (a < 0) return null;
      for (let i = a; ; i = (i + 1) % 7) {
        days.add(i);
        if (b === undefined || i === b) break;
      }
    }
    const spans: [number, number][] = [];
    if (m[2] && !/off|closed/.test(m[2])) {
      for (const t of m[2].split(',')) {
        const x = /^\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\+?\s*$/.exec(t);
        if (!x) return null;
        const a = +x[1] * 60 + +x[2];
        let b = +x[3] * 60 + +x[4];
        if (b <= a) b += 1440;
        spans.push([a, b]);
      }
    } else if (!m[2]) spans.push([0, 1440]);
    for (const d of days) week[d] = spans;
    any = true;
  }
  return any ? week : null;
}

const hm = (m: number) => `${Math.floor((m % 1440) / 60)}:${String(m % 60).padStart(2, '0')}`;

export interface OpenState {
  open: boolean;
  /** "Abierto, cierra a las 20:00" */
  text: string;
}

export function openState(oh: string, now = new Date()): OpenState | null {
  const w = parse(oh);
  if (!w) return null;
  const day = (now.getDay() + 6) % 7, min = now.getHours() * 60 + now.getMinutes();
  if (w.every((d) => d.length === 1 && d[0][0] === 0 && d[0][1] === 1440)) return { open: true, text: 'Abierto 24 horas' };
  for (const [d, off] of [[day, 0], [(day + 6) % 7, 1440]] as const)
    for (const [a, b] of w[d]) if (min + off >= a && min + off < b) return { open: true, text: b - a >= 1440 ? 'Abierto todo el día' : `Abierto, cierra a las ${hm(b)}` };
  for (let i = 0; i < 8; i++) {
    const next = w[(day + i) % 7].map(([a]) => a).filter((a) => i > 0 || a > min).sort((x, y) => x - y)[0];
    if (next !== undefined) return { open: false, text: `Cerrado, abre ${i === 0 ? 'hoy' : i === 1 ? 'mañana' : 'el ' + ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'][(day + i) % 7]} a las ${hm(next)}` };
  }
  return { open: false, text: 'Cerrado' };
}

/** Horario legible, una línea por regla. */
export const prettyHours = (oh: string): string[] =>
  oh === '24/7' ? ['Todos los días, 24 horas'] : oh.split(/\s*;\s*/).filter(Boolean).map((r) => r.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH|off|closed)\b/g, (x) => ES[x]).replace(/\b0(\d):/g, '$1:').replace(/,(?=\d)/g, ' y '));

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
