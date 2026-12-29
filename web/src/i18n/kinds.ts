/**
 * Los tipos de sitio en el idioma de la interfaz. Dentro de la aplicación un tipo se reconoce por su nombre en español («Farmacia»), que es también lo que
 * llevan los datos y lo que la gente tiene guardado: es su clave, no un rótulo. Lo que se enseña pasa por aquí.
 */
import { lang, maybe } from './index.ts';

export const slug = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const known = new Map<string, string>();
/** «Farmacia» → «Pharmacy». Si no está traducido, como venga. */
export function kindName(kind: string | undefined): string {
  if (!kind || lang === 'es') return kind ?? '';
  let k = known.get(kind); if (k === undefined) known.set(kind, (k = maybe(`tipo.${slug(kind)}`) ?? kind));
  return k;
}
type Cat = { id: string; es: string; uno?: string };
const pair = (c: Cat) => (lang === 'es' ? undefined : maybe(`cat.${c.id}`)?.split('|'));
/** «Farmacias», para el título de una lista o un botón. */
export const catName = (c: Cat): string => pair(c)?.[0] ?? c.es;
/** «Farmacia», para una fila. */
export const catOne = (c: Cat): string => { const p = pair(c); return p ? p[1] ?? p[0] : c.uno ?? c.es; };
/** «Salud y emergencias»: los grupos de la lista de categorías. */
export const groupName = (g: string): string => maybe(`grupo.${slug(g)}`) ?? g;
export const cuisineName = (c: { id: string; label: string }): string => (lang === 'es' ? c.label : maybe(`cocina.${c.id}`) ?? c.label);
