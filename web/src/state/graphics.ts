import { computed, signal } from '@preact/signals';
import { on } from '../native/bridge.ts';
import { decide, qualityFor, type Decision, type Power, type Quality } from '../map/quality.ts';
import { settings } from './settings.ts';

/** Batería y temperatura que manda Android (null en el navegador o hasta saberlo). */
export const power = signal<Power | null>(null);
/** El mapa va a tirones medidos de verdad (ver Smoothness). */
export const mapSlow = signal(false);

on('power', (p: Power) => (power.value = p));

const device = {
  memory: typeof navigator !== 'undefined' ? ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? undefined) : undefined,
  cores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || undefined : undefined,
};

/** Perfil gráfico en uso y, en automático, por qué. */
export const graphics = computed<Decision>(() => decide(settings.value.graphics, device, power.value, mapSlow.value));
/** Lo que significa ese perfil para el mapa. */
export const gfx = computed<Quality>(() => qualityFor(graphics.value.profile, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1));
