/** Resultados repartidos por países: primero los de aquí, después los de cada uno de los demás, sin mezclarlos ni grupos vacíos. */
import { whereOf } from '../api/world.ts';
import type { Place } from '../types.ts';

/** `cc` va vacío si no se sabe de qué país es: una fosa del océano, la Antártida o un islote perdido. */
export interface Group { cc: string; home: boolean; hits: Place[] }

/** País de un sitio. Los más conocidos del mundo van juntos en un paquete, «ZZ», que no es ningún país: el suyo sale de dónde están. */
export const landOf = (p: Place): string | undefined => (p.live?.cc && p.live.cc !== 'ZZ' ? p.live.cc : whereOf(p.at).cc);

/**
 * `hits` viene en el orden del buscador. El país de aquí va primero, salvo que lo mejor de todo esté fuera y sea justo lo que se ha
 * escrito («Torre Eiffel», «León, México»): lo que se pide manda sobre dónde se está.
 */
export function byCountry(hits: Place[], home: string, ccOf = landOf): Group[] {
  const m = new Map<string, Place[]>();
  for (const p of hits) { const cc = ccOf(p) ?? '', l = m.get(cc); if (l) l.push(p); else m.set(cc, [p]); }
  const first = hits[0], top = first && ccOf(first);
  const lead = top && top !== home && first.quality === 'exact' ? top : null;
  // Map conserva el orden en que aparece cada país, que es el de su mejor resultado
  return [...m].map(([cc, l]) => ({ cc, home: cc === home, hits: l })).sort((a, b) => Number(b.cc === lead) - Number(a.cc === lead) || Number(b.home) - Number(a.home));
}
