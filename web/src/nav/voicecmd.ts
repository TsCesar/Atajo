import { lang } from '../i18n/index.ts';
import { parseIntent } from '../search/intent.ts';
import { fold } from '../search/text.ts';
import { typeOf } from '../search/words.ts';
import { plain, saying, says, starts } from './orders.ts';
import type { HazardKind } from '../types.ts';

/**
 * Órdenes de voz durante la conducción: se pulsa el micrófono o el botón de voz del coche, se dicta y se hace. Sin escucha
 * continua (el reconocimiento es el del sistema, con su permiso y su aviso). Solo órdenes claras: lo que
 * no se entiende se dice, no se adivina.
 */
export type VoiceCmd =
  | { kind: 'search'; text: string }
  | { kind: 'category'; cat: string }
  | { kind: 'stop'; cat: string }
  | { kind: 'left' }
  | { kind: 'repeat' }
  | { kind: 'cancel' }
  | { kind: 'sights' }
  | { kind: 'home' | 'work' }
  | { kind: 'mute' | 'unmute' }
  | { kind: 'limit' }
  | { kind: 'battery' }
  | { kind: 'avoid'; what: 'tolls' | 'motorways' | 'ferries'; on: boolean }
  | { kind: 'report'; what: HazardKind }
  | { kind: 'unknown'; text: string };

/** Categorías que se pueden pedir de palabra → categoría de la app. */
const CATS: [RegExp, string][] = [
  [/\b(gasolinera|gasolina|gasoil|diesel|repostar|estacion de servicio)\b/, 'fuel'],
  [/\b(cargador|cargar el coche|punto de carga|electrolinera)\b/, 'charge'],
  [/\b(aparcamiento|aparcar|parking|aparcar el coche)\b/, 'parking'],
  [/\b(comer|restaurante|almorzar|cenar)\b/, 'food'],
  [/\b(cafe|cafeteria|desayunar)\b/, 'cafe'],
  [/\b(farmacia)\b/, 'pharmacy'],
  [/\b(hospital|urgencias)\b/, 'hospital'],
  [/\b(aseo|bano|servicio)\b/, 'wc'],
  [/\b(area de servicio|area de descanso|descansar)\b/, 'services'],
  [/\b(supermercado|super)\b/, 'market'],
  [/\b(hotel|dormir|alojamiento)\b/, 'hotel'],
  [/\b(cajero)\b/, 'atm'],
];
/** Lo que se puede avisar de palabra: hace falta decir que se avisa o que lo hay («hay un accidente», «avisa de un atasco»). */
const SEEN: [RegExp, HazardKind][] = [
  [/\b(radar movil|radar)\b/, 'radar'], [/\b(control|policia|guardia civil)\b/, 'police'], [/\b(accidente|choque|siniestro)\b/, 'accident'], [/\b(atasco|caravana|retencion|trafico parado)\b/, 'jam'],
  [/\b(calle|carretera) cortada\b|\bcorte\b/, 'closed'], [/\b(obstaculo|objeto|peligro|animal|coche parado|mancha de aceite)\b/, 'object'],
];
const catOf = (s: string) => CATS.find(([re]) => re.test(s))?.[1];
/** Cualquier otro tipo de sitio que conozca el buscador, si es justo lo que se ha dicho: «una ferretería», «el veterinario». */
const anyKind = (s: string) => typeOf(s.replace(/^(un|una|unos|unas|el|la|los|las|algun|alguna|en un|en una|en el|en la)\s+/, ''))?.cat.id;

// ---- En los demás idiomas: las formas de decir cada orden están en sus textos (orden.*), y los tipos de sitio los conoce el buscador ----
/** El tipo de sitio que se pide, si es justo eso: «a petrol station», «eine Tankstelle». */
const kindSaid = (t: string): string | undefined => { const i = parseIntent(t); return i.kind === 'category' && !i.visit && (!i.where || i.where.kind === 'me') && !i.cuisine && !i.open && !i.cheap ? i.category : undefined; };
/** El texto sin la orden de delante, con sus mayúsculas y sus tildes. */
function without(raw: string, p: string): string {
  const w = raw.trim().split(/\s+/); let n = 0, f = '';
  while (n < w.length && f.length < p.length) f = `${f} ${plain(w[n++])}`.trim();
  return f === p ? w.slice(n).join(' ').replace(/[.?!]+$/, '') : raw;
}
function parseElsewhere(raw: string): VoiceCmd {
  const s = plain(raw).replace(/^(?:hey |ok )?atajo /, '').trim();
  if (!s) return { kind: 'unknown', text: raw };
  for (const [k, kind] of [['falta', 'left'], ['repite', 'repeat'], ['cancela', 'cancel'], ['calla', 'mute'], ['habla', 'unmute'], ['limite', 'limit'], ['bateria', 'battery']] as const) if (says(s, k)) return { kind };
  // «Avoid tolls», «ohne Autobahn», «allow ferries»
  const off = starts(s, 'evitar') ?? saying('evitar').find((p) => s.endsWith(` ${p}`)), on = off ? undefined : starts(s, 'permitir') ?? saying('permitir').find((p) => s.endsWith(` ${p}`));
  if (off || on) for (const [k, what] of [['peajes', 'tolls'], ['autopistas', 'motorways'], ['ferris', 'ferries']] as const) if (says(s, k)) return { kind: 'avoid', what, on: !!off };
  if (starts(s, 'hay') || saying('hay').some((p) => s.endsWith(` ${p}`))) for (const [k, what] of [['radar', 'radar'], ['policia', 'police'], ['accidente', 'accident'], ['atasco', 'jam'], ['cortada', 'closed'], ['objeto', 'object']] as const) if (says(s, k)) return { kind: 'report', what };
  for (const [k, kind] of [['casa', 'home'], ['trabajo', 'work']] as const) if (saying(k).includes(s)) return { kind };
  if (says(s, 'ver')) return { kind: 'sights' };
  const stop = starts(s, 'parada'), lead = stop ?? starts(s, 'busca');
  if (lead) {
    const what = without(raw.trim().replace(/['’ʼ`´]/g, ' '), lead).trim(), cat = what && kindSaid(what);
    if (cat) return { kind: stop ? 'stop' : 'category', cat };
    return what && !stop ? { kind: 'search', text: what } : { kind: 'unknown', text: raw };
  }
  const cat = s.split(' ').length <= 5 ? kindSaid(raw) : undefined;
  return cat ? { kind: 'category', cat } : { kind: 'unknown', text: raw };
}

export function parseVoice(raw: string): VoiceCmd {
  if (lang !== 'es') { const c = parseElsewhere(raw); if (c.kind !== 'unknown' || !/^(ca|gl|eu|ast|an)/.test(lang)) return c; } // quien usa Atajo en gallego puede dictar en castellano
  const s = fold(raw).replace(/^(oye |atajo |por favor )+/, '').replace(/ por favor$/, '').trim();
  if (!s) return { kind: 'unknown', text: raw };
  if (/\b(cuanto (falta|queda|me queda)|a que hora llego|hora de llegada|cuando llego|cuantos kilometros)\b/.test(s)) return { kind: 'left' };
  if (/\b(repite|repitelo|repetir|otra vez la indicacion|que has dicho|que dijiste)\b/.test(s)) return { kind: 'repeat' };
  if (/\b(cancela|cancelar|termina|terminar|para|parar|deten|detener|quita|quitar) (la )?(ruta|navegacion|viaje)\b|\bfin de (la )?ruta\b/.test(s)) return { kind: 'cancel' };
  if (/\b(que (puedo )?(ver|visitar)|sitios (para )?visitar|que hay (para ver|interesante))\b/.test(s)) return { kind: 'sights' };
  if (/^(silencio|callate|calla)\b|\b(quita|apaga|desactiva|baja) la voz\b|\b(no hables|deja de hablar)\b/.test(s)) return { kind: 'mute' };
  if (/\b(activa|enciende|pon|vuelve a poner|sube) (de nuevo )?la voz\b|\b(vuelve a hablar|habla de nuevo)\b/.test(s)) return { kind: 'unmute' };
  if (/\b(que|cual es el) (limite|velocidad maxima)\b|\ba cuanto (se )?puedo ir\b|\blimite de velocidad\b/.test(s)) return { kind: 'limit' };
  if (/\bcuanta bateria\b|\bcomo va la bateria\b|\bllega la bateria\b/.test(s)) return { kind: 'battery' };
  const av = /^(?:(evita|evitar|sin|no quiero|quita)|(vuelve a usar|usa|permite|con)) (?:los |las |el |la )?(peajes?|autopistas?|autovias?|ferris?|ferrys?|barcos?)$/.exec(s);
  if (av) return { kind: 'avoid', what: /^peaje/.test(av[3]) ? 'tolls' : /^auto/.test(av[3]) ? 'motorways' : 'ferries', on: !!av[1] };
  if (/^(hay|avisa|avisar|aviso|informa|informar|reporta|marca|acabo de ver)\b/.test(s)) { const k = SEEN.find(([re]) => re.test(s)); if (k) return { kind: 'report', what: k[1] }; }
  const go = /^(?:llevame|vamos|volver|vuelve|navega|ir|quiero ir)(?: de vuelta)? (?:a |al |a mi )?(casa|trabajo|curro|oficina)$/.exec(s);
  if (go) return { kind: go[1] === 'casa' ? 'home' : 'work' };
  // «Añade una parada para comer», «para en una gasolinera»
  const stop = /\b(anade|anadir|pon|haz|hacer|quiero hacer|para en|parar en|parada (en|para))\b/.test(s) && /\b(parada|para|parar)\b/.test(s);
  const cat = catOf(s) ?? (stop ? anyKind(s.replace(/^.*\b(?:parada|para|parar) (?:en |para |a )?/, '')) : undefined);
  if (stop && cat) return { kind: 'stop', cat };
  // «Busca una gasolinera» / «busca aparcamiento»: categoría; «busca Karting GP de León»: nombre
  const m = /^(?:busca(?:me)?|buscar|encuentra|donde (?:hay|esta)|llevame a|ir a|navega a|vamos a)\s+(.+)$/.exec(s);
  if (m) {
    const what = m[1].replace(/^(un|una|unos|unas|el|la|los|las|algun|alguna)\s+/, '').trim();
    // Solo si no queda nada más por decir: «un hotel» es un tipo de sitio; «Hotel Infanta Leonor», un sitio, y «hoteles baratos en Astorga» lo entiende el buscador
    const c = catOf(what), left = c && CATS.find(([re]) => re.test(what))![0], more = left ? what.replace(new RegExp(left.source, 'g'), ' ').replace(/\b(de|del|la|el|lo|los|las|un|una|para|mi|cerca|cercan[oa]|mas|aqui|por|servicio|descanso)\b/g, ' ').trim() : '';
    if (c && !more) return { kind: 'category', cat: c };
    // El texto original, sin la orden, conserva mayúsculas y tildes para el buscador
    const orig = raw.trim().replace(/^\s*(?:oye\s+|atajo\s+)?(?:b[uú]sca(?:me)?|buscar|encuentra|d[oó]nde (?:hay|est[aá])|ll[eé]vame a|ir a|navega a|vamos a)\s+/i, '').trim();
    return { kind: 'search', text: orig || what };
  }
  if (cat && s.split(' ').length <= 3) return { kind: 'category', cat };
  return { kind: 'unknown', text: raw };
}

/** Respuesta a «¿Terminar la ruta?»: solo un sí claro cuenta; cualquier otra cosa deja la ruta como está. */
export function isYes(raw: string): boolean {
  if (lang !== 'es') { const t = plain(raw); if (starts(t, 'si') && !says(t, 'no')) return true; if (!/^(ca|gl|eu|ast|an)/.test(lang)) return false; }
  const s = fold(raw).replace(/[¡!¿?.,]/g, ' ').trim();
  return /^(si|vale|de acuerdo|confirmo|confirmar|si termina|si terminala|termina|terminala)\b/.test(s) && !/\bno\b/.test(s);
}
