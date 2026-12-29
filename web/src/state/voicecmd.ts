import { alsoThere } from '../util/zone.ts';
import { CATEGORIES } from '../search/catalog.ts';
import { host, on } from '../native/bridge.ts';
import { fmtClock, fmtDist, fmtDur, heading, sayDist } from '../nav/phrases.ts';
import { isYes, parseVoice, type VoiceCmd } from '../nav/voicecmd.ts';
import { directions, openCategory, openSights, push, say as toast, sheet } from './app.ts';
import { isKind, openAsk, readAsk, sayAsk } from './ask.ts';
import { bannedHere } from '../nav/radars.ts';
import { evNow } from './ev.ts';
import { fix } from './location.ts';
import { addStop, free, nav, prompt, reroute, session, stop } from './nav.ts';
import { removeReport, report, REPORTS } from './reports.ts';
import { saved, set, settings } from './settings.ts';
import { limitHere } from './truck.ts';
import { listenAnswer } from './smartstops.ts';
import { say } from './speaker.ts';

/**
 * Asistente de voz en la conducción: el micrófono del menú del viaje, o el botón de voz del manos libres y de los
 * auriculares, escucha una orden y la hace. Nunca se escucha sin haber pulsado algo, salvo la respuesta a una parada
 * propuesta, y solo si se ha activado en los ajustes.
 */
let waiting: false | 'orden' | 'confirmar' = false, until = 0;
/** Lo que se espera del próximo dictado caduca: si no se contestó, otro dictado (el del buscador) no cuenta. */
const expect = (w: 'orden' | 'confirmar') => { waiting = w; until = Date.now() + 20000; };

export function listenCommand() {
  if (!host?.dictate) return toast('El dictado por voz necesita la app de Android');
  expect('orden');
  host.dictate('¿Qué necesitas? Por ejemplo: busca una gasolinera, ¿cuánto falta?');
}

/** Botón de voz del coche o de los auriculares: contesta a lo que se esté proponiendo o escucha una orden. */
on('voiceButton', () => { if (prompt.peek()?.voice) listenAnswer(); else listenCommand(); });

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
      return s ? speak(`Llegada a las ${fmtClock(s.eta)}${ses?.stops.length ? alsoThere(ses.stops[ses.stops.length - 1].at, s.eta) : ''}. Quedan ${fmtDist(s.remaining)}, unos ${fmtDur(s.left)}.`) : speak('No hay ninguna ruta en marcha.');
    case 'repeat':
      return s?.next ? speak(`${sayDist(s.toNext)}, ${heading(s.next)}`) : speak('Sigue por esta vía.');
    case 'cancel':
      if (!ses) return speak('No hay ninguna ruta en marcha.');
      if (!host?.dictate) return speak('Para terminar la ruta, toca Terminar.');
      expect('confirmar');
      // Primero la pregunta y luego el micrófono, para que el reconocimiento no se oiga a sí mismo
      setTimeout(() => host?.dictate?.('¿Terminar la ruta? Di «sí» para confirmar'), 2200);
      return speak('¿Terminar la ruta? Di sí para confirmar.');
    case 'home':
    case 'work': {
      const p = c.kind === 'home' ? saved.value.home : saved.value.work, name = c.kind === 'home' ? 'casa' : 'el trabajo';
      if (!p) return speak(`No tienes guardad${c.kind === 'home' ? 'a tu casa' : 'o tu trabajo'}. Puedes añadir${c.kind === 'home' ? 'la' : 'lo'} en la pantalla de inicio.`);
      if (!ses) { directions(p); return speak(`Calculando la ruta a ${name}.`); }
      // En plena ruta no se cambia el destino sin preguntar
      prompt.value = { id: `voz:${p.id}`, title: p.name, detail: p.address, yes: 'Ir ahora', no: 'Añadir parada', until: Date.now() + 30000, onYes: () => { stop(); directions(p); }, onNo: () => void addStop(p) };
      return speak('Ya tienes una ruta en marcha. Elige si vas ahora o lo añades como parada.');
    }
    case 'limit': {
      const v = s?.limit ?? limitHere(free.value?.road ?? null, fix.value ? [fix.value.lng, fix.value.lat] : null, settings.value.mode === 'truck').v;
      return speak(v ? `${s?.limitOwn ? 'El límite para tu vehículo es' : 'El límite aquí es'} ${v}.` : 'No sé el límite de esta vía: fíjate en la señal.');
    }
    case 'battery':
      return speak(evNow.value ? `Según el cálculo, te queda un ${Math.round(evNow.value.now)} por ciento y ${evNow.value.arrive > 0 ? `llegarías con un ${Math.round(evNow.value.arrive)}` : 'no te llega hasta el destino'}.` : 'No tengo los datos de tu batería. Puedes ponerlos en Ajustes, Vehículo.');
    case 'avoid': {
      const what = { tolls: 'los peajes', motorways: 'las autopistas', ferries: 'los ferris' }[c.what];
      set({ avoid: { ...settings.value.avoid, [c.what]: c.on } });
      // Con una ruta en marcha se calcula otra desde aquí; si no, vale para la siguiente
      if (ses && fix.value && ses.route.source !== 'sendero') void reroute(fix.value);
      return speak(`${c.on ? 'Evitando' : 'Vuelvo a usar'} ${what}.${ses ? ' Calculo otra ruta.' : ''}`);
    }
    case 'report': {
      const k = REPORTS.find((x) => x.kind === c.what), f = fix.value;
      if (!k || !f) return speak('Todavía no sé dónde estás.');
      if (bannedHere(k.kind, [f.lng, f.lat])) return speak('En este país no se puede avisar de eso.');
      const id = report(k.kind, [f.lng, f.lat]);
      toast(settings.value.server ? `${k.label}: avisado` : `${k.label}: guardado en tu mapa`, 'Deshacer', () => removeReport(id));
      return speak(`${k.label}, anotado.`);
    }
    case 'mute':
      set({ voice: 'off' }); toast('En silencio');
      return 'En silencio';
    case 'unmute':
      set({ voice: 'all' });
      return speak('Voz activada.');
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
    case 'search': {
      // «Busca farmacias abiertas en Astorga»: lo mismo que escribirlo en el buscador
      const i = await readAsk(c.text).catch(() => null);
      if (i && isKind(i)) {
        sheet.value = ses && !i.where ? { id: 'navmenu' } : null;
        void openAsk(i);
        return speak(`Buscando ${sayAsk(i).replace(/^./, (x) => x.toLowerCase()) || c.text}.`);
      }
      push({ id: 'search', for: ses ? 'detour' : 'go', text: c.text });
      return speak(`Buscando ${c.text}.`);
    }
    default:
      return speak('No te he entendido. Puedes decir: busca una gasolinera, añade una parada para comer, hay un accidente o cuánto falta.');
  }
}
