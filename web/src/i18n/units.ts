/**
 * Medidas escritas como en cada sitio: «1,2 km», «1.2 km», «٣٠٠ م», «0.4 mi». Los nombres de las unidades los pone el teléfono en su idioma (Intl).
 *
 * Kilómetros o millas no depende del idioma, sino de por dónde se va: en el Reino Unido y en Estados Unidos las señales están en millas, también para quien
 * lleva Atajo en español. Lo decide state/units.ts (el país, o lo que se haya elegido en Ajustes) y aquí solo se lee.
 */
import { signal } from '@preact/signals-core';
import { locale } from './index.ts';

/** '' = kilómetros y metros; si no, millas, con pies (América) o yardas (Reino Unido) para lo de cerca. */
export const miles = signal<'' | 'ft' | 'yd'>('');
export const MILE = 1609.344;

const made = new Map<string, Intl.NumberFormat>();
/** Un número con su unidad de Intl (kilometer, meter, minute, hour, mile, foot, yard, megabyte, percent, celsius…). */
export function unit(n: number, name: string, max = 0, display: 'short' | 'narrow' | 'long' = 'short'): string {
  const k = `${name}${max}${display}`; let f = made.get(k);
  if (!f) { try { f = new Intl.NumberFormat(locale, { style: 'unit', unit: name, unitDisplay: display, maximumFractionDigits: max, useGrouping: n >= 10000 || undefined }); } catch { f = new Intl.NumberFormat(locale, { maximumFractionDigits: max }); } made.set(k, f); }
  // El espacio que no se parte, como uno normal: los rótulos ya cuidan dónde se cortan
  return f.format(n).replace(/[\u00a0\u202f]/g, ' ');
}
export const pct = (n: number): string => { const k = 'pct'; let f = made.get(k); if (!f) made.set(k, (f = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }))); return f.format(n / 100).replace(/[\u00a0\u202f]/g, ' '); };

/** Kilómetros por hora → lo que marca la señal de allí. */
export const speed = (kmh: number): number => Math.round(miles.value ? kmh / 1.609344 : kmh);
/** Un límite: en millas los hay de cinco en cinco, y el que se guardó en km/h puede venir con decimales. */
export const limitOf = (kmh: number): number => (miles.value ? Math.round(kmh / 1.609344 / 5) * 5 || speed(kmh) : Math.round(kmh));
export const speedUnit = (): string => (miles.value ? 'mph' : 'km/h');
