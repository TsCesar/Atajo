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
  { id: 'imprescindibles', label: 'Imprescindibles', about: 'Lo más conocido y lo protegido', pick: (l) => { const v = l.filter((s) => !s.trail); return v.slice(0, Math.max(8, Math.min(24, Math.round(v.length * 0.15)))); } },
  { id: 'monumentos', label: 'Monumentos y arquitectura', about: 'Castillos, murallas, palacios, plazas, catedrales e iglesias', pick: kinds('historia', 'religioso') },
  { id: 'cultura', label: 'Museos y cultura', about: 'Museos, galerías, teatros y arte en la calle', pick: kinds('cultura') },
  { id: 'gratis', label: 'Planes gratuitos', about: 'Entrada libre confirmada. Si no se sabe el precio, el sitio no sale aquí', pick: by(isFree) },
  { id: 'naturaleza', label: 'Naturaleza y miradores', about: 'Parques, playas, cascadas, cuevas y vistas', pick: kinds('naturaleza', 'mirador') },
  { id: 'senderos', label: 'Rutas a pie', about: 'Senderos señalizados, desde su inicio', // Primero las que se andan en un día; las grandes travesías, detrás
    pick: (l) => { const v = l.filter((s) => s.trail); return [...v.filter((s) => s.trail!.km <= 25), ...v.filter((s) => s.trail!.km > 25)]; } },
  { id: 'familia', label: 'En familia', about: 'Para ir con niños', pick: by(family) },
  { id: 'gastronomia', label: 'Gastronomía', about: 'Mercados, bodegas y cocina de la zona', pick: kinds('gastronomia') },
  { id: 'joyas', label: 'Joyas ocultas', about: 'Menos conocidos, pero protegidos o con historia', pick: by((s) => s.importance < 0.42 && s.importance > 0.12 && (!!s.heritage || (!!s.image && !!(s.summary || s.description || s.article)))) },
  { id: 'patrimonio', label: 'Patrimonio Mundial', about: 'Reconocido por la UNESCO', pick: by((s) => !!s.heritage?.includes('UNESCO')) },
];

/** Un tipo concreto: por la categoría de los datos o, si es genérica, por el nombre. Nunca de otra clase de visita. */
const is = (k: SightKind[], cat: RegExp, name?: RegExp) => by((s) => !s.trail && k.includes(s.kind) && (cat.test(s.cat ?? '') || (!!name && name.test(s.name))));
/**
 * Lo que se busca por su tipo, sin pasar por las secciones: «castillos», «playas», «yacimientos». Solo se ofrecen los tipos de los que
 * hay algo en la zona.
 */
export const TYPES: Section[] = [
  { id: 't-castillos', label: 'Castillos y murallas', about: 'Castillos, fortalezas, murallas y torres defensivas', pick: is(['historia'], /castle$|:fort$|citywalls|city_gate/, /\b(castillo|fortaleza|alc[aá]zar|alcazaba|muralla|murallas|ciudadela|torre[oó]n)\b/i) },
  { id: 't-iglesias', label: 'Iglesias y catedrales', about: 'Catedrales, iglesias, ermitas y otros templos', pick: by((s) => s.kind === 'religioso' && !/monaster|convent/.test(s.cat ?? '') && !/\b(monasterio|convento|cartuja|abad[ií]a)\b/i.test(s.name)) },
  { id: 't-monasterios', label: 'Monasterios', about: 'Monasterios, conventos y abadías', pick: is(['religioso', 'historia'], /monaster|convent/, /\b(monasterio|convento|cartuja|abad[ií]a|mosteiro|abbaye|abbey)\b/i) },
  { id: 't-museos', label: 'Museos', about: 'Museos, galerías y centros de interpretación', pick: is(['cultura', 'historia', 'gastronomia'], /museum|gallery/, /\b(museo|museu|mus[eé]e|museum|pinacoteca|galer[ií]a de arte|centro de interpretaci[oó]n)\b/i) },
  { id: 't-cascos', label: 'Cascos históricos', about: 'Centros históricos y barrios antiguos protegidos', pick: is(['historia', 'otro'], /historic:district/, /\b(casco (antiguo|hist[oó]rico|viejo)|conjunto hist[oó]rico|centro hist[oó]rico|ciudad vieja|barrio (g[oó]tico|jud[ií]o)|juder[ií]a)\b/i) },
  { id: 't-palacios', label: 'Palacios', about: 'Palacios y casas señoriales', pick: is(['historia', 'cultura'], /palace|manor/, /\b(palacio|palau|pazo|casa se[nñ]orial|palais|palazzo)\b/i) },
  { id: 't-yacimientos', label: 'Yacimientos y ruinas', about: 'Restos romanos, prehistóricos y medievales', pick: is(['historia', 'cultura', 'otro'], /archaeolog|ruins|amphitheatre|tomb$/, /\b(yacimiento|ruinas|dolmen|castro|villa romana|teatro romano|anfiteatro|termas romanas|necr[oó]polis|pinturas rupestres)\b/i) },
  { id: 't-naturales', label: 'Espacios naturales', about: 'Parques naturales, reservas, cascadas y cuevas', pick: is(['naturaleza'], /nature_reserve|national_park|protected|waterfall|cave|gorge|volcano|peak|geological|hot_spring|glacier/, /\b(parque (natural|nacional|regional)|reserva|paraje|monumento natural|cascada|cueva|desfiladero|hoces)\b/i) },
  { id: 't-parques', label: 'Parques y jardines', about: 'Parques urbanos y jardines', pick: is(['naturaleza'], /leisure:(park|garden)/, /\b(jard[ií]n|jardines|jard[ií]n bot[aá]nico)\b/i) },
  { id: 't-playas', label: 'Playas', about: 'Playas de mar, de río y de lago', pick: is(['naturaleza'], /beach/, /\b(playa|cala|praia|plage)\b/i) },
  { id: 't-miradores', label: 'Miradores', about: 'Sitios con vistas', pick: kinds('mirador') },
  { id: 't-ocio', label: 'Ocio y animales', about: 'Zoos, acuarios y parques de ocio', pick: kinds('ocio') },
];
