import { landOf, lang, locale, msg } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import { host, on } from '../native/bridge.ts';
import { settings } from './settings.ts';

export type Chime = 'alert' | 'speed' | 'arrive';
/** ¿Tiene el teléfono una voz en el idioma de la aplicación? Hasta que el motor de voz contesta se supone que sí. */
export const hasVoice = signal(true);
on('voicelang', (ok: boolean) => (hasVoice.value = ok));

/** Voz y pitidos. Con "Solo avisos" se callan las indicaciones pero no los radares ni el exceso de velocidad. */
export function say(u: { text: string; prio: 0 | 1 | 2; chime?: Chime }) {
  const { voice, voiceRate } = settings.value;
  if (voice === 'off') return;
  if (voice === 'alerts' && !u.chime) return;
  if (host) return host.speak(u.text, u.prio === 2, u.chime ?? '');
  const s = globalThis.speechSynthesis;
  if (!s || !u.text) return;
  if (u.prio === 2) s.cancel();
  const x = new SpeechSynthesisUtterance(u.text);
  x.lang = locale;
  x.rate = voiceRate;
  s.speak(x);
}

export const hush = () => (host ? host.hush() : globalThis.speechSynthesis?.cancel());

/** La región de siempre de este idioma: esa voz no hace falta decir de dónde es. */
let region: string | undefined;
const home = () => (region ??= (() => { try { return new Intl.Locale(locale.includes('-') ? locale : lang).maximize().region ?? ''; } catch { return ''; } })());
export interface VoiceInfo {
  id: string;
  label: string;
}
export function voices(): VoiceInfo[] {
  if (!host) return [];
  try {
    return (JSON.parse(host.voices()) as { id: string; region: string; net: boolean }[])
      .filter((v) => !v.net)
      .map((v, i) => ({ id: v.id, label: v.region && v.region !== home() ? msg('voz.n_region', { n: i + 1, region: landOf(v.region) }) : msg('voz.n', { n: i + 1 }) }));
  } catch {
    return [];
  }
}
