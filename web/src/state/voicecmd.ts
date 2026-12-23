import { CATEGORIES } from '../api/overpass.ts';
import { host, on } from '../native/bridge.ts';
import { fmtClock, fmtDist, fmtDur, heading, sayDist } from '../nav/phrases.ts';
import { isYes, parseVoice, type VoiceCmd } from '../nav/voicecmd.ts';
import { openCategory, openSights, push, say as toast, sheet } from './app.ts';
import { nav, session, stop } from './nav.ts';
import { say } from './speaker.ts';

/**
 * Asistente de voz en la conducción: el micrófono del menú del viaje (o el del coche, si el sistema
 * lo pasa a la app como dictado) escucha una orden y la hace. Solo se escucha tras un toque.
 */
let waiting: false | 'orden' | 'confirmar' = false, until = 0;
/** Lo que se espera del próximo dictado caduca: si no se contestó, otro dictado (el del buscador) no cuenta. */
const expect = (w: 'orden' | 'confirmar') => { waiting = w; until = Date.now() + 20000; };

export function listenCommand() {
  if (!host?.dictate) return toast('El dictado por voz necesita la app de Android');
  expect('orden');
  host.dictate('¿Qué necesitas? Por ejemplo: busca una gasolinera, ¿cuánto falta?');
}

on('dictated', (t: string) => {
  const was = Date.now() < until ? waiting : false;
  waiting = false;
  if (was === 'orden') void runCommand(parseVoice(String(t ?? '')));
  else if (was === 'confirmar') confirmCancel(String(t ?? ''));
});

/** Terminar la ruta por voz pide un «sí»: un error de reconocimiento no debe dejarte sin indicaciones. */
export function confirmCancel(answer: string): string {
  if (session.value && isYes(answer)) {
    stop(false);
    toast('Ruta terminada por voz');
    say({ text: 'Ruta terminada.', prio: 1 });
    return 'terminada';
  }
  say({ text: 'Sigo con la ruta.', prio: 1 });
  return 'sigue';
}

export async function runCommand(c: VoiceCmd): Promise<string> {
  const s = nav.value, ses = session.value, cat = (id: string) => CATEGORIES.find((x) => x.id === id);
  const speak = (text: string) => {
    say({ text, prio: 1 });
    return text;
  };
  switch (c.kind) {
    case 'left':
      return s ? speak(`Llegada a las ${fmtClock(s.eta)}. Quedan ${fmtDist(s.remaining)}, unos ${fmtDur(s.left)}.`) : speak('No hay ninguna ruta en marcha.');
    case 'repeat':
      return s?.next ? speak(`${sayDist(s.toNext)}, ${heading(s.next)}`) : speak('Sigue por esta vía.');
    case 'cancel':
      if (!ses) return speak('No hay ninguna ruta en marcha.');
      if (!host?.dictate) return speak('Para terminar la ruta, toca Terminar.');
      expect('confirmar');
      // Primero la pregunta y luego el micrófono, para que el reconocimiento no se oiga a sí mismo
      setTimeout(() => host?.dictate?.('¿Terminar la ruta? Di «sí» para confirmar'), 2200);
      return speak('¿Terminar la ruta? Di sí para confirmar.');
    case 'sights':
      sheet.value = null;
      openSights();
      return speak('Estos son los sitios para visitar cerca.');
    case 'stop':
    case 'category': {
      const k = cat(c.cat);
      if (!k) return speak('No sé buscar eso todavía.');
      sheet.value = ses ? { id: 'navmenu' } : null;
      // En ruta: a pie de ruta, para añadirlo como parada; sin ruta: cerca
      void openCategory(k, ses ? { kind: 'route' } : { kind: 'near' });
      return speak(ses ? `Buscando ${k.label.toLowerCase()} en tu ruta.` : `Buscando ${k.label.toLowerCase()} cerca.`);
    }
    case 'search':
      push({ id: 'search', for: ses ? 'detour' : 'go', text: c.text });
      return speak(`Buscando ${c.text}.`);
    default:
      return speak('No te he entendido. Puedes decir: busca una gasolinera, añade una parada para comer o cuánto falta.');
  }
}
