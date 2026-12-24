/**
 * Festivos nacionales. Sirven para saber si vale la regla «PH» de un horario, para avisar al preparar un viaje y para las
 * prohibiciones de circular de otros países. Solo los de todo el país: los autonómicos y locales no están.
 */
const iso = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Domingo de Pascua (calendario gregoriano). */
export function easter(y: number): Date {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1, 12);
}
const NAMES: Record<string, string> = { '01-01': 'Año Nuevo', '01-06': 'Reyes', '05-01': 'Día del Trabajo', '08-15': 'la Asunción', '11-01': 'Todos los Santos', '12-08': 'la Inmaculada', '12-25': 'Navidad', '12-26': 'San Esteban', e0: 'Pascua', 'e-2': 'Viernes Santo', e1: 'Lunes de Pascua', e39: 'la Ascensión', e50: 'Lunes de Pentecostés', e60: 'Corpus Christi' };
/** Días fijos (MM-DD) y los que dependen de la Pascua (días desde el domingo). */
const LIST: Record<string, { fixed: string; easter: number[] }> = {
  ES: { fixed: '01-01 01-06 05-01 08-15 10-12 11-01 12-06 12-08 12-25', easter: [-2] },
  PT: { fixed: '01-01 04-25 05-01 06-10 08-15 10-05 11-01 12-01 12-08 12-25', easter: [-2, 0, 60] },
  FR: { fixed: '01-01 05-01 05-08 07-14 08-15 11-01 11-11 12-25', easter: [1, 39, 50] },
  DE: { fixed: '01-01 05-01 10-03 12-25 12-26', easter: [-2, 1, 39, 50] },
  IT: { fixed: '01-01 01-06 04-25 05-01 06-02 08-15 11-01 12-08 12-25 12-26', easter: [0, 1] },
  CH: { fixed: '01-01 08-01 12-25 12-26', easter: [-2, 1, 39, 50] },
  AT: { fixed: '01-01 01-06 05-01 08-15 10-26 11-01 12-08 12-25 12-26', easter: [1, 39, 50, 60] },
  BE: { fixed: '01-01 05-01 07-21 08-15 11-01 11-11 12-25', easter: [1, 39, 50] },
  AD: { fixed: '01-01 01-06 03-14 05-01 08-15 09-08 11-01 12-08 12-25 12-26', easter: [-2, 1, 50] },
};
/** Donde no tenemos la lista, al menos lo que cierra casi en todas partes. */
const COMMON = { fixed: '01-01 12-25', easter: [] as number[] };

/** Nombre del festivo de ese día en ese país, o null. */
export function holidayOf(cc: string, d: Date): string | null {
  const l = LIST[cc] ?? COMMON, k = iso(d);
  if (l.fixed.split(' ').includes(k)) return NAMES[k] ?? 'fiesta nacional';
  const e = easter(d.getFullYear());
  const n = l.easter.find((x) => iso(new Date(e.getFullYear(), e.getMonth(), e.getDate() + x, 12)) === k);
  return n === undefined ? null : NAMES[`e${n}`] ?? 'fiesta nacional';
}
export const isHoliday = (cc: string, d: Date) => holidayOf(cc, d) !== null;
