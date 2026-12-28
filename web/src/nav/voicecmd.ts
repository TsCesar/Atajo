import { fold } from '../search/text.ts';
import { typeOf } from '../search/words.ts';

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
const catOf = (s: string) => CATS.find(([re]) => re.test(s))?.[1];
/** Cualquier otro tipo de sitio que conozca el buscador, si es justo lo que se ha dicho: «una ferretería», «el veterinario». */
const anyKind = (s: string) => typeOf(s.replace(/^(un|una|unos|unas|el|la|los|las|algun|alguna|en un|en una|en el|en la)\s+/, ''))?.cat.id;

export function parseVoice(raw: string): VoiceCmd {
  const s = fold(raw).replace(/^(oye |atajo |por favor )+/, '').replace(/ por favor$/, '').trim();
  if (!s) return { kind: 'unknown', text: raw };
  if (/\b(cuanto (falta|queda|me queda)|a que hora llego|hora de llegada|cuando llego|cuantos kilometros)\b/.test(s)) return { kind: 'left' };
  if (/\b(repite|repitelo|repetir|otra vez la indicacion|que has dicho|que dijiste)\b/.test(s)) return { kind: 'repeat' };
  if (/\b(cancela|cancelar|termina|terminar|para|parar|deten|detener|quita|quitar) (la )?(ruta|navegacion|viaje)\b|\bfin de (la )?ruta\b/.test(s)) return { kind: 'cancel' };
  if (/\b(que (puedo )?(ver|visitar)|sitios (para )?visitar|que hay (para ver|interesante))\b/.test(s)) return { kind: 'sights' };
  if (/^(silencio|callate|calla)\b|\b(quita|apaga|desactiva|baja) la voz\b|\b(no hables|deja de hablar)\b/.test(s)) return { kind: 'mute' };
  if (/\b(activa|enciende|pon|vuelve a poner|sube) (de nuevo )?la voz\b|\b(vuelve a hablar|habla de nuevo)\b/.test(s)) return { kind: 'unmute' };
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
    const c = catOf(what);
    if (c && what.split(' ').length <= 3 && !/\b(de|del|en)\s+[a-zñ]{3,}/.test(what.replace(/^(estacion|area) de (servicio|descanso)/, ''))) return { kind: 'category', cat: c };
    // El texto original, sin la orden, conserva mayúsculas y tildes para el buscador
    const orig = raw.trim().replace(/^\s*(?:oye\s+|atajo\s+)?(?:b[uú]sca(?:me)?|buscar|encuentra|d[oó]nde (?:hay|est[aá])|ll[eé]vame a|ir a|navega a|vamos a)\s+/i, '').trim();
    return { kind: 'search', text: orig || what };
  }
  if (cat && s.split(' ').length <= 3) return { kind: 'category', cat };
  return { kind: 'unknown', text: raw };
}

/** Respuesta a «¿Terminar la ruta?»: solo un sí claro cuenta; cualquier otra cosa deja la ruta como está. */
export function isYes(raw: string): boolean {
  const s = fold(raw).replace(/[¡!¿?.,]/g, ' ').trim();
  return /^(si|vale|de acuerdo|confirmo|confirmar|si termina|si terminala|termina|terminala)\b/.test(s) && !/\bno\b/.test(s);
}
