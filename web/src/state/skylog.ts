import { signal } from '@preact/signals';
import { SkyLog, type SkyBook, type Where } from '../nav/skylog.ts';
import { on } from '../native/bridge.ts';
import { gpsNow } from '../util/clock.ts';
import { fix, gnss, locStatus, muted, onFix, onRefused, wrong } from './location.ts';
import { session } from './nav.ts';
import { conn } from './net.ts';

const KEY = 'senal';
/** Cambia cuando hay algo nuevo que enseñar en el diagnóstico (nav/skylog.ts). */
export const skyBook = signal<SkyBook>({ legs: [], holes: [] });
let log: SkyLog | null = null, dirty = false;

const where = (): Where => {
  const g = gnss.value, now = gpsNow(), known = g && now - g.t < 20_000 && g.used >= 0;
  return { online: conn.value !== 'offline', nav: !!session.value, used: known ? g.used : -1, view: known ? g.view : -1, why: wrong.value };
};
const save = () => {
  if (!log || !dirty) return;
  dirty = false;
  try { localStorage.setItem(KEY, JSON.stringify(log.book, (_, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))); } catch { /* sin espacio: se queda en memoria */ }
};
const show = () => { if (log) skyBook.value = { legs: [...log.book.legs], holes: [...log.book.holes] }; };

/** Se llama con la aplicación ya abierta (main.tsx). */
export function keepSkyLog() {
  if (log) return;
  let had: Partial<SkyBook> | null = null;
  try { had = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* dañado: se empieza de nuevo */ }
  const l = (log = new SkyLog(had));
  // Una simulación no dice nada del receptor
  onFix((f) => { if (muted.real || f.src === 'sim' || f.old) return; l.fix(f.t, Date.now(), f.acc, where()); dirty = true; });
  onRefused(() => { l.refused(Date.now(), where()); dirty = true; });
  on('nudge', () => { l.poke(); dirty = true; });
  setInterval(() => {
    if (muted.real || (document.hidden && !session.value)) return l.rest();
    // La última conocida es de otro rato: mientras solo haya esa, se sigue esperando la primera
    const st = locStatus.value, asking = st === 'searching' || st === 'ok';
    l.asked(asking || (fix.value && !fix.value.old) ? gpsNow() : null);
    if (l.beat(gpsNow(), Date.now(), where())) dirty = true;
  }, 3000);
  setInterval(() => { save(); if (!document.hidden) show(); }, 15_000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { save(); if (!session.value) l.rest(); } else show(); });
  addEventListener('pagehide', save);
  show();
}
export function clearSkyLog() { log?.clear(); try { localStorage.removeItem(KEY); } catch { /* nada que quitar */ } show(); }
/** Al abrir el diagnóstico, lo de ahora mismo. */
export const readSkyLog = show;
