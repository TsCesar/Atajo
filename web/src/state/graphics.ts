import { GL1 } from '../util/gl1.ts';
import { computed, signal } from '@preact/signals';
import { on } from '../native/bridge.ts';
import { decide, qualityFor, type Decision, type Power, type Quality } from '../map/quality.ts';
import { settings } from './settings.ts';

/** Batería y temperatura que manda Android (null en el navegador o hasta saberlo). */
export const power = signal<Power | null>(null);
/**
 * El mapa va a tirones medidos de verdad (ver Smoothness). Se recuerda hasta la próxima versión de la app: volver a empezar cada vez por el
 * perfil pesado era sufrir los mismos tirones en cada arranque.
 */
const SLOW = 'mapa-lento';
const knew = () => { try { return localStorage.getItem(SLOW) === __VERSION__; } catch { return false; } };
export const mapSlow = signal(knew());
export function mapIsSlow(slow: boolean) {
  mapSlow.value = slow;
  try { if (slow) localStorage.setItem(SLOW, __VERSION__); else localStorage.removeItem(SLOW); } catch { /* sin espacio */ }
}

on('power', (p: Power) => (power.value = p));

const screenPx = () => (typeof window === 'undefined' ? 0 : window.innerWidth * window.innerHeight);
/** Tamaño de la ventana en píxeles CSS (cambia al girar o al dividir la pantalla). */
const area = signal(screenPx());
if (typeof window !== 'undefined') addEventListener('resize', () => (area.value = screenPx()));
const device = {
  memory: typeof navigator !== 'undefined' ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? undefined) : undefined,
  cores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || undefined : undefined,
  pixels: typeof window !== 'undefined' ? screenPx() * (window.devicePixelRatio || 1) ** 2 : undefined,
};

/** Perfil gráfico en uso y, en automático, por qué. */
export const graphics = computed<Decision>(() => decide(settings.value.graphics, device, power.value, mapSlow.value, GL1));
/** Lo que significa ese perfil para el mapa. */
export const gfx = computed<Quality>(() => qualityFor(graphics.value.profile, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, area.value));
