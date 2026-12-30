/**
 * Medidas escritas como en cada sitio: «1,2 km», «1.2 km», «٣٠٠ م», «0.4 mi». Los nombres de las unidades los pone el teléfono en su idioma (Intl).
 *
 * Kilómetros o millas no depende del idioma, sino de por dónde se va: en el Reino Unido y en Estados Unidos las señales están en millas, también para quien
 * lleva Atajo en español. Lo decide state/units.ts (el país, o lo que se haya elegido en Ajustes) y aquí solo se lee.
 */
import { signal } from '@preact/signals-core';
import { figures, locale, shaped } from './index.ts';

/** '' = kilómetros y metros; si no, millas, con pies (América) o yardas (Reino Unido) para lo de cerca. */
export const miles = signal<'' | 'ft' | 'yd'>('');
export const MILE = 1609.344;

const made = new Map<string, Intl.NumberFormat>();
/** Un número con su unidad de Intl (kilometer, meter, minute, hour, mile, foot, yard, megabyte, percent, celsius…). */
export function unit(n: number, name: string, max = 0, display: 'short' | 'narrow' | 'long' = 'short'): string {
  const own = shaped(n, `${name} ${display}`, max); if (own) return own.replace(/[\u00a0\u202f]/g, ' ');
  const k = `${name}${max}${display}`; let f = made.get(k);
  if (!f) { try { f = new Intl.NumberFormat(figures, { style: 'unit', unit: name, unitDisplay: display, maximumFractionDigits: max, useGrouping: n >= 10000 || undefined }); } catch { f = new Intl.NumberFormat(figures, { maximumFractionDigits: max }); } made.set(k, f); }
  // El espacio que no se parte, como uno normal: los rótulos ya cuidan dónde se cortan
  return f.format(n).replace(/[\u00a0\u202f]/g, ' ');
}
export const pct = (n: number): string => { const own = shaped(n, 'pct', 0); if (own) return own.replace(/[\u00a0\u202f]/g, ' '); const k = 'pct'; let f = made.get(k); if (!f) made.set(k, (f = new Intl.NumberFormat(figures, { style: 'percent', maximumFractionDigits: 0 }))); return f.format(n / 100).replace(/[\u00a0\u202f]/g, ' '); };

/** Grados: Celsius en casi todas partes, Fahrenheit para quien los usa a diario (va con la región del teléfono, no con el sitio). */
const warm = (() => { try { return /^(US|PR|VI|GU|MP|AS|BS|BZ|KY|PW|LR|FM|MH)$/.test(new Intl.Locale(locale).region ?? ''); } catch { return false; } })();
export const degrees = (c: number): string => (warm ? unit(c * 1.8 + 32, 'fahrenheit', 0, 'narrow') : unit(c, 'celsius', 0, 'narrow'));

/** Kilómetros por hora → lo que marca la señal de allí. */
export const speed = (kmh: number): number => Math.round(miles.value ? kmh / 1.609344 : kmh);
/** Un límite: en millas los hay de cinco en cinco, y el que se guardó en km/h puede venir con decimales. */
export const limitOf = (kmh: number): number => (miles.value ? Math.round(kmh / 1.609344 / 5) * 5 || speed(kmh) : Math.round(kmh));
export const speedUnit = (): string => (miles.value ? 'mph' : 'km/h');
/** Una velocidad con su unidad: «97 km/h», «60 mph»; o dicha entera, para quien la oye. */
export const velocity = (kmh: number, display: 'short' | 'long' = 'short'): string => unit(speed(kmh), miles.value ? 'mile-per-hour' : 'kilometer-per-hour', 0, display);
