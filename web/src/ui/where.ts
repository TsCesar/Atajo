import type { Trouble } from '../nav/where.ts';
import type { NavState } from '../nav/engine.ts';
import { TELL_MS } from '../nav/engine.ts';
import { fmtDist, fmtDur } from '../nav/phrases.ts';

/** Qué se lee cuando falla la posición: qué pasa, qué se puede hacer y, si lo arregla un botón, cuál. */
export interface WhereText { b: string; t: string; act?: string; go?: 'ask' | 'location' | 'battery' }

const ago = (ms: number) => (ms < 60e3 ? `${Math.round(ms / 1000)} s` : fmtDur(ms / 1000));

/** Lo que impide situarte del todo, se vaya en ruta o no. */
function stopped(k: Trouble | null, offline: boolean): WhereText | null {
  switch (k) {
    case 'denied': return { b: 'Atajo no tiene permiso de ubicación', t: 'Sin él no se te puede guiar', act: 'Permitir', go: 'ask' };
    case 'off': return { b: 'La ubicación del móvil está apagada', t: 'Sin ella no se te puede guiar', act: 'Encender', go: 'ask' };
    case 'nets': return { b: 'El receptor GPS está apagado', t: offline ? 'Solo quedan wifi y antenas, y sin internet no sitúan' : 'Con wifi y antenas el error es de cientos de metros', act: 'Encender', go: 'location' };
    case 'saver': return { b: 'El ahorro de batería corta la ubicación', t: 'Quítaselo a Atajo durante el viaje', act: 'Quitar', go: 'battery' };
    default: return null;
  }
}

/**
 * Lo que se dice en ruta. Que no lleguen los satélites y que no haya internet son dos avisos distintos, y un hueco de unos segundos entre dos
 * posiciones no es ninguno de los dos: se sigue calculando sin alarmar.
 */
export function navTrouble(s: NavState | undefined, k: Trouble | null, offline: boolean): WhereText | null {
  const hard = k === 'denied' || k === 'off' ? stopped(k, offline) : null;
  if (hard) return hard;
  if (!s || s.gps === 'ok') return null;
  const cause = stopped(k, offline);
  if (s.gps === 'waiting') return cause ?? { b: 'Buscando satélites', t: offline ? 'Sin internet tarda más: hasta unos minutos, a cielo abierto' : 'Se empieza en cuanto se sepa dónde estás' };
  const how = s.gps === 'estimated' ? `Posición calculada, ±${fmtDist(s.uncertainty)}` : `Última posición, de hace ${ago(s.silent)}`;
  if (s.gps === 'estimated' && s.silent <= TELL_MS && s.uncertainty < 80) return null;
  if (cause) return { ...cause, t: how };
  return { b: k === 'weak' ? 'Señal GPS floja' : k === 'old' ? 'El GPS no da posiciones nuevas' : k === 'rough' ? 'Posición GPS imprecisa' : 'Sin señal GPS', t: how };
}

/** Por qué no se sabe dónde estás ahora mismo, mirando el mapa. */
export function exploreTrouble(k: Trouble | null, offline: boolean): WhereText | null {
  const x = stopped(k, offline);
  if (x) return x;
  if (k === 'sky') return { b: '', t: offline ? 'Sin internet solo te sitúan los satélites, y aquí no llegan: sal a cielo abierto' : 'Aquí no llegan los satélites' };
  if (k === 'weak') return { b: '', t: 'Llegan pocos satélites: a cielo abierto entran más' };
  if (k === 'old') return { b: '', t: 'El GPS lleva un rato sin contestar' };
  return null;
}
