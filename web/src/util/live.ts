/** Cómo se cuenta en pantalla la vigencia de un sitio: en claro, sin proveedores ni porcentajes. */
import type { LiveInfo, Place } from '../types.ts';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** 202611 → «noviembre de 2026» */
export const monthText = (ym: number) => (ym > 190000 ? `${MONTHS[(ym % 100) - 1] ?? ''} de ${Math.floor(ym / 100)}`.trim() : '');
export interface LiveText { tone: 'ok' | 'plain' | 'doubt' | 'bad'; /** en lugar de «Abierto» */ text: string; /** etiqueta corta en las listas */ short: string; title: string; sub: string; icon: 'seal-check' | 'seal-question' | 'warning-circle' | 'x-circle' }
export function stateOf(l: LiveInfo, now = Date.now(), weak = false): LiveText {
  const when = monthText(l.date), checked = l.checked && now - l.checked < 86400e3 ? 'Comprobado ahora' : '';
  const sub = checked || (when ? `Última actualización: ${when}` : '');
  switch (l.state) {
    case 'cerrado': return { tone: 'bad', text: 'Cerrado definitivamente', short: 'Cerrado definitivamente', title: 'Consta como cerrado', sub, icon: 'x-circle' };
    case 'temporal': return { tone: 'bad', text: 'Cerrado temporalmente', short: 'Cerrado temporalmente', title: 'Consta como cerrado temporalmente', sub, icon: 'x-circle' };
    case 'contradictorio': return { tone: 'doubt', text: 'Puede haber cerrado', short: 'Puede haber cerrado', title: 'Información contradictoria', sub: 'Confírmalo antes de ir', icon: 'warning-circle' };
    case 'antiguo': return { tone: 'plain', text: '', short: 'Información antigua', title: 'Información antigua', sub: when ? `De ${when}: puede haber cambiado` : 'Puede haber cambiado', icon: 'warning-circle' };
    case 'confirmado': return { tone: 'ok', text: '', short: '', title: 'Información contrastada', sub, icon: 'seal-check' };
    default: return weak
      ? { tone: 'plain', text: '', short: 'Sin confirmar', title: 'Sin confirmar', sub: checked || 'Lo da una sola fuente y puede que ya no exista: compruébalo antes de ir', icon: 'seal-question' }
      : { tone: 'plain', text: '', short: '', title: 'Información sin contrastar', sub: checked || 'Confírmala si vas expresamente', icon: 'seal-question' };
  }
}
/** Cómo de bien se sabe dónde está, si quien lo da solo dice la dirección o el pueblo. null: tiene su punto en el mapa. */
export function placedBy(p: Pick<Place, 'tags'>): { short: string; title: string; sub: string } | null {
  switch (p.tags?.['atajo:pos']) {
    case 'portal': return { short: '', title: 'Situado por su dirección', sub: 'La puerta puede estar a unos metros' };
    case 'calle': return { short: 'ubicación aproximada', title: 'Ubicación aproximada', sub: 'Se sabe la calle, no el punto exacto' };
    case 'pueblo': return { short: 'ubicación aproximada', title: 'Ubicación aproximada', sub: 'Consta en este pueblo, sin el punto exacto' };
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
