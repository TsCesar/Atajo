/**
 * El idioma de la aplicación: el del teléfono o el que se elija en Ajustes. Los textos se leen una sola vez, al arrancar (public/arranque.js), así que
 * cambiar de idioma es volver a cargar la página; con una ruta en marcha se espera a que acabe, para no quedarse sin indicaciones.
 */
import { effect } from '@preact/signals';
import { cap, lang, msg } from '../i18n/index.ts';
import { host, on } from '../native/bridge.ts';
import { say } from './app.ts';
import { session } from './nav.ts';
import { keepScreens } from './reopen.ts';

declare const __IDIOMAS__: string[];
/** Los que hay traducidos (web/i18n/*.json). */
export const LANGS: string[] = typeof __IDIOMAS__ === 'undefined' ? ['es'] : __IDIOMAS__;
/** De estos, el español es el de origen; los demás no los ha revisado todavía nadie que los hable. */
export const reviewed = (l: string) => l === 'es';

/** El nombre de un idioma escrito en ese idioma: Deutsch, euskara, العربية. */
export function ownName(l: string): string {
  try { return cap(new Intl.DisplayNames([l], { type: 'language' }).of(l) ?? l, l); } catch { return l; }
}
/** Lo elegido en Ajustes; '' = el del teléfono. */
export function chosen(): string {
  if (host?.locale) return host.locale().split('|')[0];
  try { return localStorage.getItem('idioma') ?? ''; } catch { return ''; }
}

/** Al volver a cargar se sigue en la misma pantalla (main.tsx). */
const reload = () => { keepScreens(); try { sessionStorage.setItem('idioma', '1'); } catch { /* se vuelve al inicio */ } location.reload(); };
export function change(l: string) {
  if (session.value) return say(msg('ajustes.idioma_en_ruta'));
  if (host?.language) host.language(l);
  else try { if (l) localStorage.setItem('idioma', l); else localStorage.removeItem('idioma'); } catch { return say(msg('ajustes.idioma_no_se_guarda')); }
  reload();
}

// El teléfono ha cambiado de idioma con la aplicación abierta, o lo han hecho por ella en los ajustes del sistema (Android 13)
const due = () => { const f = (globalThis as { __elige?: () => string }).__elige; return !!f && f() !== lang; };
on('locale', () => {
  if (!due()) return;
  if (!session.value) return reload();
  const stop = effect(() => { if (!session.value) setTimeout(() => { stop(); if (due()) reload(); }, 1500); });
});
