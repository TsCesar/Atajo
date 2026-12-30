import { unit } from '../i18n/units.ts';
import { msg } from '../i18n/index.ts';
import type { Trouble } from '../nav/where.ts';
import type { NavState } from '../nav/engine.ts';
import { TELL_MS } from '../nav/engine.ts';
import { fmtDist, fmtDur } from '../nav/phrases.ts';

/** Qué se lee cuando falla la posición: qué pasa, qué se puede hacer y, si lo arregla un botón, cuál. */
export interface WhereText { b: string; t: string; act?: string; go?: 'ask' | 'location' | 'battery' }

const ago = (ms: number) => (ms < 60e3 ? unit(Math.round(ms / 1000), 'second') : fmtDur(ms / 1000));

/** Lo que impide situarte del todo, se vaya en ruta o no. */
function stopped(k: Trouble | null, offline: boolean): WhereText | null {
  switch (k) {
    case 'denied': return { b: msg('posicion.atajo_no_tiene_permiso_de_ubicacion'), t: msg('posicion.sin_el_no_se_te_puede_guiar'), act: msg('posicion.permitir'), go: 'ask' };
    case 'off': return { b: msg('comun.la_ubicacion_del_movil_esta_apagada'), t: msg('posicion.sin_ella_no_se_te_puede_guiar'), act: msg('posicion.encender'), go: 'ask' };
    case 'nets': return { b: msg('posicion.el_receptor_gps_esta_apagado'), t: offline ? msg('posicion.solo_quedan_wifi_y_antenas_y_sin') : msg('posicion.con_wifi_y_antenas_el_error_es_de'), act: msg('posicion.encender'), go: 'location' };
    case 'saver': return { b: msg('posicion.el_ahorro_de_bateria_corta_la'), t: msg('posicion.quitaselo_a_atajo_durante_el_viaje'), act: msg('comun.quitar'), go: 'battery' };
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
  if (s.gps === 'waiting') return cause ?? { b: msg('posicion.buscando_satelites'), t: offline ? msg('posicion.sin_internet_tarda_mas_hasta_unos') : msg('posicion.se_empieza_en_cuanto_se_sepa_donde') };
  const how = s.gps === 'estimated' ? msg('posicion.posicion_calculada', { dist: fmtDist(s.uncertainty) }) : msg('posicion.ultima_posicion_de_hace', { hace: ago(s.silent) });
  if (s.gps === 'estimated' && s.silent <= TELL_MS && s.uncertainty < 80) return null;
  if (cause) return { ...cause, t: how };
  return { b: k === 'weak' ? msg('posicion.senal_gps_floja') : k === 'old' ? msg('posicion.el_gps_no_da_posiciones_nuevas') : k === 'rough' ? msg('posicion.posicion_gps_imprecisa') : msg('posicion.sin_senal_gps'), t: how };
}

/** La causa, en pocas palabras (diagnóstico). */
export const causeOf = (k: Trouble): string => stopped(k, false)?.b ?? (k === 'weak' ? msg('posicion.senal_gps_floja') : k === 'old' ? msg('posicion.el_gps_no_da_posiciones_nuevas') : k === 'rough' || k === 'approx' ? msg('posicion.posicion_gps_imprecisa') : msg('posicion.sin_senal_gps'));

/** Por qué no se sabe dónde estás ahora mismo, mirando el mapa. */
export function exploreTrouble(k: Trouble | null, offline: boolean): WhereText | null {
  const x = stopped(k, offline);
  if (x) return x;
  if (k === 'sky') return { b: '', t: offline ? msg('posicion.sin_internet_solo_te_situan_los') : msg('posicion.aqui_no_llegan_los_satelites') };
  if (k === 'weak') return { b: '', t: msg('posicion.llegan_pocos_satelites_a_cielo_abierto') };
  if (k === 'old') return { b: '', t: msg('posicion.el_gps_lleva_un_rato_sin_contestar') };
  return null;
}
