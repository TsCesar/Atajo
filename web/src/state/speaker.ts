import { host } from '../native/bridge.ts';
import { settings } from './settings.ts';

export type Chime = 'alert' | 'speed' | 'arrive';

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
  x.lang = 'es-ES';
  x.rate = voiceRate;
  s.speak(x);
}

export const hush = () => (host ? host.hush() : globalThis.speechSynthesis?.cancel());

export interface VoiceInfo {
  id: string;
  label: string;
}
export function voices(): VoiceInfo[] {
  if (!host) return [];
  try {
    return (JSON.parse(host.voices()) as { id: string; region: string; net: boolean }[])
      .filter((v) => !v.net)
      .map((v, i) => ({ id: v.id, label: `Voz ${i + 1}${v.region === 'ES' ? '' : v.region === 'US' ? ' (EE. UU.)' : v.region === 'MX' ? ' (México)' : v.region ? ` (${v.region})` : ''}` }));
  } catch {
    return [];
  }
}
