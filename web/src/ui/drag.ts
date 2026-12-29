/**
 * Arrastrar una visita por su asa. Se mantiene pulsada (o se empieza a mover) y la fila se levanta; una raya dice dónde va a caer, la lista se
 * desplaza sola al llegar al borde y, al soltar, cada fila va de donde estaba a su sitio nuevo. Todo son transformaciones: hasta que se suelta no
 * cambia nada del viaje.
 */
import { host } from '../native/bridge.ts';
import { move, ms } from './motion.ts';

export interface Spot { day: number; at: number }
export interface DragOptions {
  /** la fila que se mueve y el cajón que se desplaza */
  row: HTMLElement; scroller: HTMLElement;
  /** las filas entre las que puede caer, en orden, con `data-day` y `data-at`; y los días, para poder soltar en uno vacío */
  rows: () => HTMLElement[]; days: () => HTMLElement[];
  onDrop: (to: Spot) => void;
}
const HOLD = 180, EDGE = 96;
let live: (() => void) | null = null;
/** Suelta lo que se esté arrastrando, dejándolo donde estaba. */
export const dropAll = () => { live?.(); };

/** Se llama desde el `pointerdown` del asa. */
export function startDrag(e: PointerEvent, o: DragOptions): void {
  if (e.button || live) return;
  const grip = e.currentTarget as HTMLElement, { row, scroller } = o, id = e.pointerId, y0 = e.clientY;
  let on = false, y = y0, top0 = 0, raf = 0, line: HTMLElement | null = null, to: Spot | null = null, timer = 0;
  const lift = () => {
    if (on) return;
    on = true; top0 = scroller.scrollTop; row.classList.add('lift'); scroller.classList.add('dragging');
    host?.vibrate(14);
    line = document.createElement('i'); line.className = 'drop-line'; scroller.append(line);
    aim(); raf = requestAnimationFrame(tick);
  };
  const aim = () => {
    row.style.transform = `translate3d(0, ${y - y0 + scroller.scrollTop - top0}px, 0)`;
    const box = scroller.getBoundingClientRect(), mid = y, l = o.rows().filter((r) => r !== row);
    // Encima de la primera fila cuya mitad quede por debajo del dedo; si no hay ninguna en ese día, al final
    let best: { y: number; d: number; to: Spot } | null = null;
    for (const s of o.days()) {
      const day = +s.dataset.day!, mine = l.filter((r) => r.dataset.day === s.dataset.day), sb = s.getBoundingClientRect();
      const spots = [...mine.map((r, i) => ({ y: r.getBoundingClientRect().top, at: i })), { y: mine.length ? mine[mine.length - 1].getBoundingClientRect().bottom : Math.min(sb.bottom, sb.top + 74), at: mine.length }];
      for (const p of spots) { const d = Math.abs(p.y - mid); if (!best || d < best.d) best = { y: p.y, d, to: { day, at: p.at } }; }
    }
    if (!best || !line) return;
    to = best.to; line.style.transform = `translate3d(0, ${best.y - box.top + scroller.scrollTop - 1.5}px, 0)`; line.classList.add('see');
  };
  const tick = () => {
    if (!on) return;
    const b = scroller.getBoundingClientRect(), up = b.top + EDGE - y, down = y - (b.bottom - EDGE), k = up > 0 ? -up : down > 0 ? down : 0;
    if (k) { const was = scroller.scrollTop; scroller.scrollTop += Math.max(-16, Math.min(16, k * 0.16)); if (scroller.scrollTop !== was) aim(); }
    raf = requestAnimationFrame(tick);
  };
  const end = (ok: boolean) => {
    clearTimeout(timer); cancelAnimationFrame(raf); live = null;
    grip.removeEventListener('pointermove', onMove); grip.removeEventListener('pointerup', onUp); grip.removeEventListener('pointercancel', onCancel); document.removeEventListener('keydown', onKey, true);
    if (!on) return;
    // Un arrastre no es también una pulsación del asa
    const mute = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
    grip.addEventListener('click', mute, true); setTimeout(() => grip.removeEventListener('click', mute, true), 60);
    const rows = o.rows(), before = new Map(rows.map((r) => [r.dataset.id, r.getBoundingClientRect().top]));
    row.style.transform = ''; row.classList.remove('lift'); scroller.classList.remove('dragging'); line?.remove();
    const moved = ok && to && (to.day !== +row.dataset.day! || to.at !== +row.dataset.at!);
    if (moved) { host?.vibrate(10); o.onDrop(to!); }
    // Cada una, de donde se veía a donde ha quedado
    requestAnimationFrame(() => { if (!ms(1)) return; for (const r of o.rows()) { const was = before.get(r.dataset.id), now = r.getBoundingClientRect().top; if (was !== undefined && Math.abs(was - now) > 1) void move(r, [{ transform: `translate3d(0, ${was - now}px, 0)` }, { transform: 'none' }], 260); } });
  };
  const onMove = (m: PointerEvent) => { if (m.pointerId !== id) return; y = m.clientY; if (on) aim(); else if (Math.abs(y - y0) > 6) { clearTimeout(timer); lift(); } };
  const onUp = (m: PointerEvent) => { if (m.pointerId === id) end(true); };
  const onCancel = () => end(false);
  const onKey = (k: KeyboardEvent) => { if (k.key === 'Escape') { k.preventDefault(); end(false); } };
  live = onCancel;
  grip.setPointerCapture(id);
  grip.addEventListener('pointermove', onMove); grip.addEventListener('pointerup', onUp); grip.addEventListener('pointercancel', onCancel); document.addEventListener('keydown', onKey, true);
  timer = window.setTimeout(lift, HOLD);
}
