import { alsoThere } from '../util/zone.ts';
import { CATEGORIES } from '../search/catalog.ts';
import { host, on } from '../native/bridge.ts';
import { cap, lang, low, msg } from '../i18n/index.ts';
import { catName } from '../i18n/kinds.ts';
import { limitOf } from '../i18n/units.ts';
import { action, fmtClock, sayDist, sayDur } from '../nav/phrases.ts';
import { isYes, parseVoice, type VoiceCmd } from '../nav/voicecmd.ts';
import { directions, openCategory, openSights, push, say as toast, sheet } from './app.ts';
import { isKind, openAsk, readAsk, sayAsk } from './ask.ts';
import { gazetteer } from '../search/gazetteer.ts';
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
  if (!host?.dictate) return toast(msg('mando.solo_app'));
  expect('orden');
  host.dictate(msg('mando.que_necesitas'));
}

/** Botón de voz del coche o de los auriculares: contesta a lo que se esté proponiendo o escucha una orden. */
on('voiceButton', () => { if (prompt.peek()?.voice) listenAnswer(); else listenCommand(); });

on('dictated', (t: string) => {
  const was = Date.now() < until ? waiting : false;
  waiting = false;
  if (was === 'orden') { const go = () => void runCommand(parseVoice(String(t ?? ''))); if (lang === 'es') go(); else void gazetteer().then(go, go); } // en otro idioma hace falta su vocabulario
  else if (was === 'confirmar') confirmCancel(String(t ?? ''));
});

/** Terminar la ruta por voz pide un «sí»: un error de reconocimiento no debe dejarte sin indicaciones. */
export function confirmCancel(answer: string): string {
  if (session.value && isYes(answer)) {
    stop(false);
    toast(msg('mando.terminada_por_voz'));
    say({ text: msg('mando.terminada'), prio: 1 });
    return 'terminada';
  }
  say({ text: msg('mando.sigo'), prio: 1 });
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
      return s ? speak(msg('mando.cuanto_falta', { hora: fmtClock(s.eta) + (ses?.stops.length ? alsoThere(ses.stops[ses.stops.length - 1].at, s.eta) : ''), dist: sayDist(s.remaining), dur: sayDur(s.left) })) : speak(msg('mando.sin_ruta'));
    case 'repeat':
      return s?.next ? speak(cap(msg('guia.en', { dist: sayDist(s.toNext), accion: action(s.next) }))) : speak(msg('mando.sigue_via'));
    case 'cancel':
      if (!ses) return speak(msg('mando.sin_ruta'));
      if (!host?.dictate) return speak(msg('mando.toca_terminar'));
      expect('confirmar');
      // Primero la pregunta y luego el micrófono, para que el reconocimiento no se oiga a sí mismo
      setTimeout(() => host?.dictate?.(msg('mando.confirma')), 2200);
      return speak(msg('mando.confirma_voz'));
    case 'home':
    case 'work': {
      const p = c.kind === 'home' ? saved.value.home : saved.value.work, home = c.kind === 'home';
      if (!p) return speak(msg(home ? 'mando.sin_casa' : 'mando.sin_trabajo'));
      if (!ses) { directions(p); return speak(msg(home ? 'mando.ruta_casa' : 'mando.ruta_trabajo')); }
      // En plena ruta no se cambia el destino sin preguntar
      prompt.value = { id: `voz:${p.id}`, title: p.name, detail: p.address, yes: msg('mando.ir_ahora'), no: msg('mando.anadir_parada'), until: Date.now() + 30000, onYes: () => { stop(); directions(p); }, onNo: () => void addStop(p) };
      return speak(msg('mando.ya_en_ruta'));
    }
    case 'limit': {
      const v = s?.limit ?? limitHere(free.value?.road ?? null, fix.value ? [fix.value.lng, fix.value.lat] : null, settings.value.mode === 'truck').v;
      return speak(v ? msg(s?.limitOwn ? 'mando.limite_vehiculo' : 'mando.limite', { limite: limitOf(v) }) : msg('mando.limite_no_se'));
    }
    case 'battery':
      return speak(evNow.value ? msg(evNow.value.arrive > 0 ? 'mando.bateria' : 'mando.bateria_no_llega', { n: Math.round(evNow.value.now), fin: Math.round(evNow.value.arrive) }) : msg('mando.bateria_sin_datos'));
    case 'avoid': {
      const said = { tolls: c.on ? 'mando.evito_peajes' : 'mando.uso_peajes', motorways: c.on ? 'mando.evito_autopistas' : 'mando.uso_autopistas', ferries: c.on ? 'mando.evito_ferris' : 'mando.uso_ferris' } as const;
      set({ avoid: { ...settings.value.avoid, [c.what]: c.on } });
      // Con una ruta en marcha se calcula otra desde aquí; si no, vale para la siguiente
      if (ses && fix.value && ses.route.source !== 'sendero') void reroute(fix.value);
      return speak(`${msg(said[c.what])}${ses ? ` ${msg('mando.otra_ruta')}` : ''}`);
    }
    case 'report': {
      const k = REPORTS.find((x) => x.kind === c.what), f = fix.value;
      if (!k || !f) return speak(msg('mando.sin_posicion'));
      if (bannedHere(k.kind, [f.lng, f.lat])) return speak(msg('mando.no_se_puede_avisar'));
      const id = report(k.kind, [f.lng, f.lat]);
      toast(msg(settings.value.server ? 'mando.avisado' : 'mando.guardado', { que: k.label }), msg('comun.deshacer'), () => removeReport(id));
      return speak(msg('mando.anotado', { que: k.label }));
    }
    case 'mute':
      set({ voice: 'off' }); toast(msg('mando.en_silencio'));
      return msg('mando.en_silencio');
    case 'unmute':
      set({ voice: 'all' });
      return speak(msg('mando.voz_activada'));
    case 'sights':
      sheet.value = null;
      openSights();
      return speak(msg('mando.sitios_cerca'));
    case 'stop':
    case 'category': {
      const k = cat(c.cat);
      if (!k) return speak(msg('mando.no_se_buscar'));
      sheet.value = ses ? { id: 'navmenu' } : null;
      // En ruta: a pie de ruta, para añadirlo como parada; sin ruta: cerca
      void openCategory(k, ses ? { kind: 'route' } : { kind: 'near' });
      return speak(msg(ses ? 'mando.buscando_ruta' : 'mando.buscando_cerca', { que: low(catName(k)) }));
    }
    case 'search': {
      // «Busca farmacias abiertas en Astorga»: lo mismo que escribirlo en el buscador
      const i = await readAsk(c.text).catch(() => null);
      if (i && isKind(i)) {
        sheet.value = ses && !i.where ? { id: 'navmenu' } : null;
        void openAsk(i);
        return speak(msg('mando.buscando', { que: low(sayAsk(i)) || c.text }));
      }
      push({ id: 'search', for: ses ? 'detour' : 'go', text: c.text });
      return speak(msg('mando.buscando', { que: c.text }));
    }
    default:
      return speak(msg('mando.no_entendido'));
  }
}
