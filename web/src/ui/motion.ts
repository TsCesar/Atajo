/**
 * El movimiento de Atajo. Una pantalla entra por la derecha, como avanzar, y se va por donde vino; lo que sale de un botón crece desde él. Solo
 * transformaciones y opacidad, que las hace el compositor sin volver a colocar nada, y nunca se espera a que acaben: lo que haya que calcular va
 * a la vez, y se puede tocar lo de debajo desde el primer momento.
 */
import { effect, signal } from '@preact/signals';
import { gfx } from '../state/graphics.ts';
import { settings } from '../state/settings.ts';

const less = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
const sys = signal(!!less?.matches);
less?.addEventListener?.('change', () => (sys.value = less.matches));

export type Motion = 'full' | 'short' | 'none';
/** Cuánto se mueve la aplicación: lo que diga la persona; si no ha dicho nada, lo que diga el sistema, y en un aparato modesto, lo justo. */
export const level = (): Motion => {
  const m = settings.value.motion;
  if (m === 'none' || m === 'short' || m === 'full') return m;
  return sys.value ? 'none' : gfx.value.extras ? 'full' : 'short';
};
/** Milisegundos de verdad para algo que con todo dura `ms`. */
export const ms = (n: number): number => (level() === 'none' ? 0 : level() === 'short' ? Math.round(n * 0.6) : n);

if (typeof document !== 'undefined') effect(() => { document.documentElement.dataset.motion = level(); });

export const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)', EASE_IN = 'cubic-bezier(0.4, 0, 1, 1)';
/** Mueve algo y avisa al acabar, aunque se quite antes o no haya animaciones. */
export function move(el: Element | null | undefined, frames: Keyframe[], n: number, o: KeyframeAnimationOptions = {}): Promise<void> {
  const t = ms(n);
  if (!el || !t || typeof el.animate !== 'function') return Promise.resolve();
  const a = el.animate(frames, { duration: t, easing: EASE, ...o });
  return a.finished.then(() => {}, () => {});
}

/**
 * Lo que se abre crece desde donde se ha tocado: un círculo de color que sale del botón y llena la pantalla mientras lo que hay detrás ya está
 * cargando. Devuelve cómo quitarlo.
 */
export function burst(from: DOMRect | null, color: string, n = 340): { full: Promise<void>; off: (n?: number) => Promise<void> } {
  const t = ms(n);
  if (!from || !t) return { full: Promise.resolve(), off: () => Promise.resolve() };
  const x = from.left + from.width / 2, y = from.top + from.height / 2, r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 8, d = Math.max(24, Math.min(from.width, from.height));
  const box = document.createElement('div'), c = document.createElement('i');
  box.className = 'burst'; box.setAttribute('aria-hidden', 'true');
  c.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px;background:${color}`;
  box.append(c); document.body.append(box);
  const full = c.animate([{ transform: 'scale(1)', opacity: 0.4 }, { opacity: 1, offset: 0.25 }, { transform: `scale(${((r * 2) / d).toFixed(2)})`, opacity: 1 }], { duration: t, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'forwards' }).finished.then(() => {}, () => {});
  let gone: Promise<void> | null = null;
  return { full, off: (k = 220) => (gone ??= box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: Math.max(1, ms(k)), easing: 'linear', fill: 'forwards' }).finished.then(() => {}, () => {}).then(() => box.remove())) };
}

/** Unas cuantas cosas que aparecen seguidas, cada una un pelo después que la anterior. Solo las que se ven; las demás ya están. */
export function cascade(l: ArrayLike<Element>, n = 260, gap = 34): void {
  if (level() !== 'full') return;
  let k = 0;
  for (const e of Array.from(l)) { if (k > 9 || e.getBoundingClientRect().top > innerHeight) break; void move(e, [{ transform: 'translate3d(0, 16px, 0)', opacity: 0 }, { transform: 'none', opacity: 1 }], n, { delay: k++ * gap, fill: 'backwards' }); }
}
