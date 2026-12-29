import { locale } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import { host, on } from '../native/bridge.ts';
import { settings } from './settings.ts';

/**
 * Guía por voz de Atajo Explore: lee el texto de un sitio frase a frase, con pausa, continuar y
 * repetir. Las indicaciones de conducir tienen prioridad: cortan la frase en curso y la guía la
 * repite después. Usa la voz del teléfono, sin servicios de pago.
 */
export const guide = signal<{ id: string; i: number; n: number; playing: boolean } | null>(null);
let parts: string[] = [];
let started = 0;
let waiting: (() => void) | null = null;

export function sentences(text: string): string[] {
  return text.replace(/\s+/g, ' ').split(/(?<=[.!?…])\s+(?=[A-ZÁÉÍÓÚÑ¿¡0-9])/).map((s) => s.trim()).filter((s) => s.length > 1);
}

on('voiceidle', () => {
  const w = waiting;
  waiting = null;
  w?.();
});

function speakOne(text: string, done: (cut: boolean) => void) {
  started = Date.now();
  // Si termina mucho antes de lo esperable (unos 14 caracteres por segundo), es que la ha cortado una indicación
  const expect = (text.length / 14) * 1000 * 0.5 / (settings.value.voiceRate || 1);
  const finish = () => done(Date.now() - started < expect);
  if (host) {
    waiting = finish;
    host.speak(text, false, '');
    return;
  }
  const s = globalThis.speechSynthesis;
  if (!s) return done(false);
  const u = new SpeechSynthesisUtterance(text);
  u.lang = locale;
  u.rate = settings.value.voiceRate || 1;
  u.onend = finish;
  u.onerror = () => done(false);
  s.speak(u);
}

function next() {
  const g = guide.value;
  if (!g || !g.playing) return;
  if (g.i >= parts.length) return void (guide.value = { ...g, i: 0, playing: false });
  speakOne(parts[g.i], (cut) => {
    const h = guide.value;
    if (!h || h.id !== g.id || !h.playing) return;
    guide.value = { ...h, i: cut ? h.i : h.i + 1 };
    next();
  });
}

export function play(id: string, text: string) {
  stopGuide();
  parts = sentences(text);
  if (!parts.length) return;
  guide.value = { id, i: 0, n: parts.length, playing: true };
  next();
}
export function pauseGuide() {
  const g = guide.value;
  if (!g) return;
  waiting = null;
  guide.value = { ...g, playing: false };
  host ? host.hush() : globalThis.speechSynthesis?.cancel();
}
export function resumeGuide() {
  const g = guide.value;
  if (!g || g.playing) return;
  guide.value = { ...g, playing: true };
  next();
}
export function repeatGuide() {
  const g = guide.value;
  if (!g) return;
  pauseGuide();
  guide.value = { ...g, i: Math.max(0, g.i - 1), playing: true };
  next();
}
export function stopGuide() {
  if (!guide.value) return;
  waiting = null;
  guide.value = null;
  host ? host.hush() : globalThis.speechSynthesis?.cancel();
}
