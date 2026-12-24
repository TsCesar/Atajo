/** Secciones de la guía. Se calculan con lo que dicen los datos: sin precio conocido, un sitio no es «gratis». */
import type { Sight, SightKind } from '../api/explore.ts';

/** `pick` recibe la lista ya ordenada de más a menos destacados y conserva ese orden. */
export interface Section { id: string; label: string; about: string; pick: (l: Sight[]) => Sight[] }
const by = (f: (s: Sight) => boolean) => (l: Sight[]) => l.filter(f);
const kinds = (...k: SightKind[]) => by((s) => k.includes(s.kind));
export const isFree = (s: Sight) => s.fee === 'gratis' || s.price === 0;
const KIDS = /\b(ciencia|zool|acuario|planetario|tren|ferrocarril|juguete|dinosaur|granja|aventura|interactiv|infantil|ni[ñn]os|parque de (atracciones|animales))/i;
export const family = (s: Sight) => s.kind === 'ocio' || (s.kind === 'naturaleza' && !/pico|monte|cueva/i.test(s.name)) || KIDS.test(s.name);
export const SECTIONS: Section[] = [
  { id: 'imprescindibles', label: 'Imprescindibles', about: 'Lo más conocido y lo protegido', pick: (l) => l.slice(0, Math.max(8, Math.min(24, Math.round(l.length * 0.15)))) },
  { id: 'monumentos', label: 'Monumentos y arquitectura', about: 'Castillos, murallas, palacios, plazas, catedrales e iglesias', pick: kinds('historia', 'religioso') },
  { id: 'cultura', label: 'Museos y cultura', about: 'Museos, galerías, teatros y arte en la calle', pick: kinds('cultura') },
  { id: 'gratis', label: 'Planes gratuitos', about: 'Entrada libre confirmada. Si no se sabe el precio, el sitio no sale aquí', pick: by(isFree) },
  { id: 'naturaleza', label: 'Naturaleza y miradores', about: 'Parques, playas, cascadas, cuevas y vistas', pick: kinds('naturaleza', 'mirador') },
  { id: 'familia', label: 'En familia', about: 'Para ir con niños', pick: by(family) },
  { id: 'gastronomia', label: 'Gastronomía', about: 'Mercados, bodegas y cocina de la zona', pick: kinds('gastronomia') },
  { id: 'joyas', label: 'Joyas ocultas', about: 'Menos conocidos, pero protegidos o con historia', pick: by((s) => s.importance < 0.42 && s.importance > 0.12 && (!!s.heritage || (!!s.image && !!(s.summary || s.description || s.article)))) },
  { id: 'patrimonio', label: 'Patrimonio Mundial', about: 'Reconocido por la UNESCO', pick: by((s) => !!s.heritage?.includes('UNESCO')) },
];
