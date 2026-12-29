/** Cómo se cuenta en pantalla la vigencia de un sitio: en claro, sin proveedores ni porcentajes. */
import { msg, when } from '../i18n/index.ts';
import type { LiveInfo, Place } from '../types.ts';

/** 202611 → «noviembre de 2026» */
export const monthText = (ym: number) => (ym > 190000 ? when(new Date(Math.floor(ym / 100), (ym % 100) - 1, 15), { month: 'long', year: 'numeric' }) : '');
export interface LiveText { tone: 'ok' | 'plain' | 'doubt' | 'bad'; /** en lugar de «Abierto» */ text: string; /** etiqueta corta en las listas */ short: string; title: string; sub: string; icon: 'seal-check' | 'seal-question' | 'warning-circle' | 'x-circle' }
export function stateOf(l: LiveInfo, now = Date.now(), weak = false): LiveText {
  const month = monthText(l.date), checked = l.checked && now - l.checked < 86400e3 ? msg('vigencia.comprobado_ahora') : '';
  const sub = checked || (month ? msg('vigencia.ultima_actualizacion', { mes: month }) : '');
  switch (l.state) {
    case 'cerrado': return { tone: 'bad', text: msg('vigencia.cerrado_definitivamente'), short: msg('vigencia.cerrado_definitivamente'), title: msg('vigencia.consta_como_cerrado'), sub, icon: 'x-circle' };
    case 'temporal': return { tone: 'bad', text: msg('vigencia.cerrado_temporalmente'), short: msg('vigencia.cerrado_temporalmente'), title: msg('vigencia.consta_como_cerrado_temporalmente'), sub, icon: 'x-circle' };
    case 'contradictorio': return { tone: 'doubt', text: msg('vigencia.puede_haber_cerrado'), short: msg('vigencia.puede_haber_cerrado'), title: msg('vigencia.informacion_contradictoria'), sub: msg('vigencia.confirmalo_antes_de_ir'), icon: 'warning-circle' };
    case 'antiguo': return { tone: 'plain', text: '', short: msg('vigencia.informacion_antigua'), title: msg('vigencia.informacion_antigua'), sub: month ? msg('vigencia.de_puede_haber_cambiado', { mes: month }) : msg('vigencia.puede_haber_cambiado'), icon: 'warning-circle' };
    case 'confirmado': return { tone: 'ok', text: '', short: '', title: msg('vigencia.informacion_contrastada'), sub, icon: 'seal-check' };
    default: return weak
      ? { tone: 'plain', text: '', short: msg('vigencia.sin_confirmar'), title: msg('vigencia.sin_confirmar'), sub: checked || msg('vigencia.lo_da_una_sola_fuente_y_puede_que_ya'), icon: 'seal-question' }
      : { tone: 'plain', text: '', short: '', title: msg('vigencia.informacion_sin_contrastar'), sub: checked || msg('vigencia.confirmala_si_vas_expresamente'), icon: 'seal-question' };
  }
}
/** Cómo de bien se sabe dónde está, si quien lo da solo dice la dirección o el pueblo. null: tiene su punto en el mapa. */
export function placedBy(p: Pick<Place, 'tags'>): { short: string; title: string; sub: string } | null {
  switch (p.tags?.['atajo:pos']) {
    case 'portal': return { short: '', title: msg('vigencia.situado_por_su_direccion'), sub: msg('vigencia.la_puerta_puede_estar_a_unos_metros') };
    case 'calle': return { short: msg('vigencia.ubicacion_aproximada'), title: msg('vigencia.ubicacion_aproximada_2'), sub: msg('vigencia.se_sabe_la_calle_no_el_punto_exacto') };
    case 'pueblo': return { short: msg('vigencia.ubicacion_aproximada'), title: msg('vigencia.ubicacion_aproximada_2'), sub: msg('vigencia.consta_en_este_pueblo_sin_el_punto') };
    default: return null;
  }
}
/** Apareció por primera vez en los datos hace tres meses o menos. */
export const recent = (l: LiveInfo, now = new Date()) => { if (!l.since) return false; const m = (now.getFullYear() - Math.floor(l.since / 100)) * 12 + now.getMonth() + 1 - (l.since % 100); return m >= 0 && m <= 3; };
/**
 * Pendiente de confirmar: lo da una sola fuente de las que más se equivocan. Medido con el censo de locales de Madrid, de estos
 * existe más o menos uno de cada tres. No se borran: se apartan de las listas por tipo y se siguen encontrando por su nombre.
 */
export const isWeak = (p: Pick<Place, 'live' | 'conf' | 'src'>) => !!p.live && (p.live.state === 'unico' || p.live.state === 'antiguo') && (p.conf ?? 1) < 0.4 && !p.src?.includes('osm');
/** Separa los que se enseñan de los pendientes. Donde apenas hay nada (un pueblo pequeño), se enseña todo. */
export function split<T extends Pick<Place, 'live' | 'conf' | 'src'>>(l: T[], all = false): { sure: T[]; weak: T[] } {
  const sure = all ? l : l.filter((p) => !isWeak(p));
  return sure.length < 3 || sure.length === l.length ? { sure: l, weak: [] } : { sure, weak: l.filter(isWeak) };
}
