/**
 * Perfiles de camión: plantillas con las masas y dimensiones máximas legales en España y comprobación de que lo que
 * se escribe cabe en ellas. Norma: Reglamento General de Vehículos (RD 2822/1998), anexo IX, apartados 2 y 3, en su
 * redacción vigente desde el 24/07/2025. En la mayoría de la UE el tráfico internacional se queda en 40 t (Directiva
 * 96/53/CE). Pasar de estos valores exige autorización complementaria de circulación.
 */
import { dec } from '../i18n/index.ts';
import { isLight, type Truck, type TruckKind } from './rules.ts';

export const RULES_DATE = '24/07/2025';
export interface KindInfo { label: string; about: string; /** longitud máxima */ maxL: number; make: Omit<Truck, 'id' | 'name' | 'kind'> }
const base = { adr: { on: false, code: '' as const, water: false }, euro: 'euro6' };
export const KINDS: Record<TruckKind, KindInfo> = {
  rigido: { label: 'Camión rígido', about: 'Caja y cabina en un solo bastidor', maxL: 12, make: { height: 3.6, width: 2.55, length: 9, weight: 12, mma: 18, axle: 10, axles: 2, trailer: false, consumption: 22, ...base } },
  tractora: { label: 'Tractora sola', about: 'Cabeza tractora sin semirremolque', maxL: 12, make: { height: 3.9, width: 2.55, length: 6.1, weight: 8, mma: 18, axle: 6, axles: 2, trailer: false, consumption: 20, ...base } },
  articulado: { label: 'Articulado', about: 'Tractora con semirremolque', maxL: 16.5, make: { height: 4, width: 2.55, length: 16.5, weight: 40, mma: 40, axle: 11.5, axles: 5, trailer: true, consumption: 30, ...base } },
  trenCarretera: { label: 'Tren de carretera', about: 'Camión rígido con remolque', maxL: 18.75, make: { height: 4, width: 2.55, length: 18.75, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, consumption: 31, ...base } },
  remolque: { label: 'Rígido con remolque ligero', about: 'Camión pequeño o furgón con remolque', maxL: 18.75, make: { height: 3.4, width: 2.5, length: 12, weight: 9, mma: 12, axle: 6, axles: 4, trailer: true, consumption: 18, ...base } },
  cisterna: { label: 'Cisterna', about: 'Articulada, para líquidos o gases', maxL: 16.5, make: { height: 3.8, width: 2.55, length: 14, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, consumption: 31, euro: 'euro6', adr: { on: true, code: '', water: false } } },
  furgoneta: { label: 'Furgoneta', about: 'De reparto o de trabajo, hasta 3,5 t', maxL: 12, make: { height: 2.6, width: 2.1, length: 6, weight: 2.8, mma: 3.5, axle: 1.8, axles: 2, trailer: false, consumption: 9, ...base } },
  autocaravana: { label: 'Autocaravana o camper', about: 'Camper, perfilada, capuchina o integral', maxL: 12, make: { height: 3.1, width: 2.35, length: 7.2, weight: 3.4, mma: 3.5, axle: 2.1, axles: 2, trailer: false, consumption: 11, ...base } },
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
  const inside = (v: number, a: number, b: number, what: string) => { if (!(v >= a && v <= b)) bad(`${what}: escribe un valor entre ${n(a)} y ${n(b)}`); };
  const light = isLight(t);
  inside(t.height, 1.5, 6, 'Altura (m)'); inside(t.width, 1.5, 5, 'Anchura (m)'); inside(t.length, 3, 45, 'Longitud (m)'); inside(t.mma, light ? 1.5 : 3.5, light ? 20 : 120, 'Masa máxima autorizada (t)'); inside(t.weight, 1, 120, 'Masa real (t)'); inside(t.axle, light ? 0.5 : 1, 30, 'Eje más cargado (t)'); inside(t.axles, 2, 12, 'Ejes');
  if (out.length) return out;
  if (t.weight > t.mma) bad('La masa real no puede pasar de la máxima autorizada');
  if (t.axle > t.weight) bad('El eje más cargado no puede llevar más que el vehículo entero');
  if (t.axle * t.axles < t.weight - 0.5) bad(`Con ${t.axles} ejes, el más cargado lleva al menos ${n(Math.ceil((t.weight / t.axles) * 10) / 10)} t`);
  if (t.height > 4) warn(`Más de 4 m de alto: solo con autorización o en los transportes que la norma deja llegar a 4,5 m`);
  if (t.width > 2.6) warn('Más de 2,55 m de ancho (2,60 si es frigorífico): hace falta autorización');
  else if (t.width > 2.55) warn('Más de 2,55 m de ancho solo se admite en vehículos frigoríficos, hasta 2,60 m');
  if (t.length > k.maxL) warn(`Más de ${n(k.maxL)} m de largo para este tipo: hace falta autorización`);
  const m = maxMass(t.kind, t.axles);
  if (t.kind === 'furgoneta' && t.mma > 3.5) bad('Con más de 3,5 t de masa máxima ya es un camión: elige «Camión rígido»');
  if (t.kind === 'autocaravana' && t.mma > 3.5) warn('Más de 3,5 t de masa máxima: hace falta permiso C1 o C, y los límites son los de los vehículos pesados');
  if (light) return out;
  if (t.mma > m) warn(`Más de ${n(m)} t con ${t.axles} ejes: hace falta autorización`);
  else if (t.mma > 40 && t.trailer) warn('Hasta 44 t se admiten en España con 5 ejes o más. Fuera, el límite general en tráfico internacional es de 40 t');
  if (t.axle > 12) warn('Más de 12 t en un eje supera el máximo legal del eje motor (10 t si no es motor)');
  else if (t.axle > 11.5) warn('En tráfico internacional el eje motor se queda en 11,5 t');
  if (t.adr.on && !t.adr.code) warn('Indica el código de túnel de la carga (columna 15 del ADR o carta de porte) para comprobar los túneles');
  return out;
}
/** Nombre corto del modo de transporte */
export const modeName = (t: Pick<Truck, 'kind'> | null) => (t?.kind === 'furgoneta' ? 'Furgoneta' : t?.kind === 'autocaravana' ? 'Camper' : 'Camión');
/** «tu camión», «tu furgoneta», «tu autocaravana» */
export const yours = (t: Pick<Truck, 'kind'> | null) => (t?.kind === 'furgoneta' ? 'tu furgoneta' : t?.kind === 'autocaravana' ? 'tu autocaravana' : 'tu camión');
/** Límites generales en España según el vehículo (RGC art. 48, redacción vigente desde el 01/10/2026), en km/h. */
export const speedLimits = (t: Truck) => { const d = t.adr.on ? 10 : 0; return t.kind === 'autocaravana' && t.mma <= 3.5 ? { autopista: 120, convencional: 90, sinPavimentar: 30 } : { autopista: 90 - d, convencional: 80 - d, sinPavimentar: 30 }; };
