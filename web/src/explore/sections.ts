/** Secciones de la guía. Se calculan con lo que dicen los datos: sin precio conocido, un sitio no es «gratis». */
import { msg } from '../i18n/index.ts';
import type { Sight, SightKind } from '../api/explore.ts';

/** `pick` recibe la lista ya ordenada de más a menos destacados y conserva ese orden. */
export interface Section { id: string; label: string; about: string; pick: (l: Sight[]) => Sight[] }
const by = (f: (s: Sight) => boolean) => (l: Sight[]) => l.filter(f);
const kinds = (...k: SightKind[]) => by((s) => k.includes(s.kind));
export const isFree = (s: Sight) => s.fee === 'gratis' || s.price === 0;
const KIDS = /\b(ciencia|zool|acuario|planetario|tren|ferrocarril|juguete|dinosaur|granja|aventura|interactiv|infantil|ni[ñn]os|parque de (atracciones|animales))/i;
export const family = (s: Sight) => s.kind === 'ocio' || (s.kind === 'naturaleza' && !/pico|monte|cueva/i.test(s.name)) || KIDS.test(s.name);
export const SECTIONS: Section[] = [
  { id: 'imprescindibles', label: msg('guias.imprescindibles'), about: msg('guias.lo_mas_conocido_y_lo_protegido'), pick: (l) => { const v = l.filter((s) => !s.trail); return v.slice(0, Math.max(8, Math.min(24, Math.round(v.length * 0.15)))); } },
  { id: 'monumentos', label: msg('guias.monumentos_y_arquitectura'), about: msg('guias.castillos_murallas_palacios_plazas'), pick: kinds('historia', 'religioso') },
  { id: 'cultura', label: msg('guias.museos_y_cultura'), about: msg('guias.museos_galerias_teatros_y_arte_en_la'), pick: kinds('cultura') },
  { id: 'gratis', label: msg('guias.planes_gratuitos'), about: msg('guias.entrada_libre_confirmada_si_no_se_sabe'), pick: by(isFree) },
  { id: 'naturaleza', label: msg('guias.naturaleza_y_miradores'), about: msg('guias.parques_playas_cascadas_cuevas_y'), pick: kinds('naturaleza', 'mirador') },
  { id: 'senderos', label: msg('guias.rutas_a_pie'), about: msg('guias.senderos_senalizados_desde_su_inicio'), // Primero las que se andan en un día; las grandes travesías, detrás
    pick: (l) => { const v = l.filter((s) => s.trail); return [...v.filter((s) => s.trail!.km <= 25), ...v.filter((s) => s.trail!.km > 25)]; } },
  { id: 'familia', label: msg('guias.en_familia'), about: msg('guias.para_ir_con_ninos'), pick: by(family) },
  { id: 'gastronomia', label: msg('guias.gastronomia'), about: msg('guias.mercados_bodegas_y_cocina_de_la_zona'), pick: kinds('gastronomia') },
  { id: 'joyas', label: msg('guias.joyas_ocultas'), about: msg('guias.menos_conocidos_pero_protegidos_o_con'), pick: by((s) => s.importance < 0.42 && s.importance > 0.12 && (!!s.heritage || (!!s.image && !!(s.summary || s.description || s.article)))) },
  { id: 'patrimonio', label: msg('guias.patrimonio_mundial'), about: msg('guias.reconocido_por_la_unesco'), pick: by((s) => !!s.heritage?.includes('UNESCO')) },
];

/** Un tipo concreto: por la categoría de los datos o, si es genérica, por el nombre. Nunca de otra clase de visita. */
const is = (k: SightKind[], cat: RegExp, name?: RegExp) => by((s) => !s.trail && k.includes(s.kind) && (cat.test(s.cat ?? '') || (!!name && name.test(s.name))));
/**
 * Lo que se busca por su tipo, sin pasar por las secciones: «castillos», «playas», «yacimientos». Solo se ofrecen los tipos de los que
 * hay algo en la zona.
 */
export const TYPES: Section[] = [
  { id: 't-castillos', label: msg('guias.castillos_y_murallas'), about: msg('guias.castillos_fortalezas_murallas_y_torres'), pick: is(['historia'], /castle$|:fort$|citywalls|city_gate/, /\b(castillo|fortaleza|alc[aá]zar|alcazaba|muralla|murallas|ciudadela|torre[oó]n)\b/i) },
  { id: 't-iglesias', label: msg('guias.iglesias_y_catedrales'), about: msg('guias.catedrales_iglesias_ermitas_y_otros'), pick: by((s) => s.kind === 'religioso' && !/monaster|convent/.test(s.cat ?? '') && !/\b(monasterio|convento|cartuja|abad[ií]a)\b/i.test(s.name)) },
  { id: 't-monasterios', label: msg('guias.monasterios'), about: msg('guias.monasterios_conventos_y_abadias'), pick: is(['religioso', 'historia'], /monaster|convent/, /\b(monasterio|convento|cartuja|abad[ií]a|mosteiro|abbaye|abbey)\b/i) },
  { id: 't-museos', label: msg('guias.museos'), about: msg('guias.museos_galerias_y_centros_de'), pick: is(['cultura', 'historia', 'gastronomia'], /museum|gallery/, /\b(museo|museu|mus[eé]e|museum|pinacoteca|galer[ií]a de arte|centro de interpretaci[oó]n)\b/i) },
  { id: 't-cascos', label: msg('guias.cascos_historicos'), about: msg('guias.centros_historicos_y_barrios_antiguos'), pick: is(['historia', 'otro'], /historic:district/, /\b(casco (antiguo|hist[oó]rico|viejo)|conjunto hist[oó]rico|centro hist[oó]rico|ciudad vieja|barrio (g[oó]tico|jud[ií]o)|juder[ií]a)\b/i) },
  { id: 't-palacios', label: msg('guias.palacios'), about: msg('guias.palacios_y_casas_senoriales'), pick: is(['historia', 'cultura'], /palace|manor/, /\b(palacio|palau|pazo|casa se[nñ]orial|palais|palazzo)\b/i) },
  { id: 't-yacimientos', label: msg('guias.yacimientos_y_ruinas'), about: msg('guias.restos_romanos_prehistoricos_y'), pick: is(['historia', 'cultura', 'otro'], /archaeolog|ruins|amphitheatre|tomb$/, /\b(yacimiento|ruinas|dolmen|castro|villa romana|teatro romano|anfiteatro|termas romanas|necr[oó]polis|pinturas rupestres)\b/i) },
  { id: 't-naturales', label: msg('guias.espacios_naturales'), about: msg('guias.parques_naturales_reservas_cascadas_y'), pick: is(['naturaleza'], /nature_reserve|national_park|protected|waterfall|cave|gorge|volcano|peak|geological|hot_spring|glacier/, /\b(parque (natural|nacional|regional)|reserva|paraje|monumento natural|cascada|cueva|desfiladero|hoces)\b/i) },
  { id: 't-parques', label: msg('guias.parques_y_jardines'), about: msg('guias.parques_urbanos_y_jardines'), pick: is(['naturaleza'], /leisure:(park|garden)/, /\b(jard[ií]n|jardines|jard[ií]n bot[aá]nico)\b/i) },
  { id: 't-playas', label: msg('guias.playas'), about: msg('guias.playas_de_mar_de_rio_y_de_lago'), pick: is(['naturaleza'], /beach/, /\b(playa|cala|praia|plage)\b/i) },
  { id: 't-miradores', label: msg('guias.miradores'), about: msg('guias.sitios_con_vistas'), pick: kinds('mirador') },
  { id: 't-ocio', label: msg('guias.ocio_y_animales'), about: msg('guias.zoos_acuarios_y_parques_de_ocio'), pick: kinds('ocio') },
];
