/**
 * Perfiles de camión: plantillas con las masas y dimensiones máximas legales en España y comprobación de que lo que
 * se escribe cabe en ellas. Norma: Reglamento General de Vehículos (RD 2822/1998), anexo IX, apartados 2 y 3, en su
 * redacción vigente desde el 24/07/2025. En la mayoría de la UE el tráfico internacional se queda en 40 t (Directiva
 * 96/53/CE). Pasar de estos valores exige autorización complementaria de circulación.
 */
import { dec, msg } from '../i18n/index.ts';
import { isLight, type Truck, type TruckKind } from './rules.ts';

export const RULES_DATE = '24/07/2025';
export interface KindInfo { label: string; about: string; /** longitud máxima */ maxL: number; make: Omit<Truck, 'id' | 'name' | 'kind'> }
const base = { adr: { on: false, code: '' as const, water: false }, euro: 'euro6' };
export const KINDS: Record<TruckKind, KindInfo> = {
  rigido: { label: msg('camion.camion_rigido'), about: msg('camion.caja_y_cabina_en_un_solo_bastidor'), maxL: 12, make: { height: 3.6, width: 2.55, length: 9, weight: 12, mma: 18, axle: 10, axles: 2, trailer: false, consumption: 22, ...base } },
  tractora: { label: msg('camion.tractora_sola'), about: msg('camion.cabeza_tractora_sin_semirremolque'), maxL: 12, make: { height: 3.9, width: 2.55, length: 6.1, weight: 8, mma: 18, axle: 6, axles: 2, trailer: false, consumption: 20, ...base } },
  articulado: { label: msg('camion.articulado'), about: msg('camion.tractora_con_semirremolque'), maxL: 16.5, make: { height: 4, width: 2.55, length: 16.5, weight: 40, mma: 40, axle: 11.5, axles: 5, trailer: true, consumption: 30, ...base } },
  trenCarretera: { label: msg('camion.tren_de_carretera'), about: msg('camion.camion_rigido_con_remolque'), maxL: 18.75, make: { height: 4, width: 2.55, length: 18.75, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, consumption: 31, ...base } },
  remolque: { label: msg('camion.rigido_con_remolque_ligero'), about: msg('camion.camion_pequeno_o_furgon_con_remolque'), maxL: 18.75, make: { height: 3.4, width: 2.5, length: 12, weight: 9, mma: 12, axle: 6, axles: 4, trailer: true, consumption: 18, ...base } },
  cisterna: { label: msg('camion.cisterna'), about: msg('camion.articulada_para_liquidos_o_gases'), maxL: 16.5, make: { height: 3.8, width: 2.55, length: 14, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, consumption: 31, euro: 'euro6', adr: { on: true, code: '', water: false } } },
  furgoneta: { label: msg('camion.furgoneta'), about: msg('camion.de_reparto_o_de_trabajo_hasta_3_5_t'), maxL: 12, make: { height: 2.6, width: 2.1, length: 6, weight: 2.8, mma: 3.5, axle: 1.8, axles: 2, trailer: false, consumption: 9, ...base } },
  autocaravana: { label: msg('camion.autocaravana_o_camper'), about: msg('camion.camper_perfilada_capuchina_o_integral'), maxL: 12, make: { height: 3.1, width: 2.35, length: 7.2, weight: 3.4, mma: 3.5, axle: 2.1, axles: 2, trailer: false, consumption: 11, ...base } },
};
/** Masa máxima autorizada según tipo y ejes (tabla 2 del anexo IX, el valor más alto de cada configuración). */
export function maxMass(kind: TruckKind, axles: number): number {
  if (kind === 'furgoneta') return 3.5;
  if (kind === 'rigido' || kind === 'tractora' || kind === 'autocaravana') return axles <= 2 ? 18 : axles === 3 ? 26 : 32;
  if (kind === 'trenCarretera' || kind === 'remolque') return axles <= 4 ? 36 : axles === 5 ? 44 : 44;
  return axles <= 4 ? 38 : 44;
}
export interface Check { text: string; /** no se puede guardar así */ bad: boolean }
const n = (x: number) => dec(x, 3);
/** Repasa un perfil: errores (no tiene sentido) y avisos (hace falta autorización o conviene mirarlo). */
export function review(t: Truck): Check[] {
  const out: Check[] = [], k = KINDS[t.kind], bad = (text: string) => out.push({ text, bad: true }), warn = (text: string) => out.push({ text, bad: false });
  const inside = (v: number, a: number, b: number, what: string) => { if (!(v >= a && v <= b)) bad(msg('camion.escribe_un_valor_entre_y', { que: what, n: n(a), n2: n(b) })); };
  const light = isLight(t);
  inside(t.height, 1.5, 6, msg('camion.altura_m')); inside(t.width, 1.5, 5, msg('camion.anchura_m')); inside(t.length, 3, 45, msg('camion.longitud_m')); inside(t.mma, light ? 1.5 : 3.5, light ? 20 : 120, msg('camion.masa_maxima_autorizada_t')); inside(t.weight, 1, 120, msg('camion.masa_real_t')); inside(t.axle, light ? 0.5 : 1, 30, msg('camion.eje_mas_cargado_t')); inside(t.axles, 2, 12, msg('camion.ejes'));
  if (out.length) return out;
  if (t.weight > t.mma) bad(msg('camion.la_masa_real_no_puede_pasar_de_la'));
  if (t.axle > t.weight) bad(msg('camion.el_eje_mas_cargado_no_puede_llevar_mas'));
  if (t.axle * t.axles < t.weight - 0.5) bad(msg('camion.con_ejes_el_mas_cargado_lleva_al_menos', { ejes: t.axles, n: n(Math.ceil((t.weight / t.axles) * 10) / 10) }));
  if (t.height > 4) warn(msg('camion.mas_de_4_m'));
  if (t.width > 2.6) warn(msg('camion.mas_de_260'));
  else if (t.width > 2.55) warn(msg('camion.mas_de_255'));
  if (t.length > k.maxL) warn(msg('camion.mas_largo', { n: n(k.maxL) }));
  const m = maxMass(t.kind, t.axles);
  if (t.kind === 'furgoneta' && t.mma > 3.5) bad(msg('camion.con_mas_de_3_5_t_de_masa_maxima_ya_es'));
  if (t.kind === 'autocaravana' && t.mma > 3.5) warn(msg('camion.permiso_c1'));
  if (light) return out;
  if (t.mma > m) warn(msg('camion.mas_masa', { n: n(m), ejes: t.axles }));
  else if (t.mma > 40 && t.trailer) warn(msg('camion.hasta_44'));
  if (t.axle > 12) warn(msg('camion.eje_12'));
  else if (t.axle > 11.5) warn(msg('camion.eje_115'));
  if (t.adr.on && !t.adr.code) warn(msg('camion.falta_tunel'));
  return out;
}
/** Nombre corto del modo de transporte */
export const modeName = (t: Pick<Truck, 'kind'> | null) => (t?.kind === 'furgoneta' ? msg('camion.furgoneta') : t?.kind === 'autocaravana' ? msg('camion.camper') : msg('camion.camion'));
/** «tu camión», «tu furgoneta», «tu autocaravana» */
export const yours = (t: Pick<Truck, 'kind'> | null) => (t?.kind === 'furgoneta' ? msg('camion.tu_furgoneta') : t?.kind === 'autocaravana' ? msg('camion.tu_autocaravana') : msg('camion.tu_camion'));
/** Límites generales en España según el vehículo (RGC art. 48, redacción vigente desde el 01/10/2026), en km/h. */
export const speedLimits = (t: Truck) => { const d = t.adr.on ? 10 : 0; return t.kind === 'autocaravana' && t.mma <= 3.5 ? { autopista: 120, convencional: 90, sinPavimentar: 30 } : { autopista: 90 - d, convencional: 80 - d, sinPavimentar: 30 }; };
