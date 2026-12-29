/**
 * Registro único de funciones. Ninguna pantalla comprueba planes ni suscripciones por su cuenta:
 * todas preguntan aquí. Hoy `launchFree` está activo y todo está incluido para todos; no hay cobros.
 * Ver docs/freemium.md.
 */
import { msg } from '../i18n/index.ts';
export type Tier = 'free' | 'premium' | 'truck' | 'business';
/**
 * Modalidades previstas: Free (navegación y búsqueda), Premium (turismo y funciones avanzadas), Truck (transporte
 * profesional) y Business (integraciones y flotas). Qué funciones trae cada una además de las suyas.
 */
export const INCLUDES: Record<Tier, Tier[]> = { free: ['free'], premium: ['free', 'premium'], truck: ['free', 'truck'], business: ['free', 'premium', 'truck', 'business'] };

export interface Feature {
  id: string;
  name: string;
  /** en qué plan estaría si algún día se cobrara (propuesta, no aprobada) */
  tier: Tier;
  /** interruptor general para retirar una función con problemas */
  on: boolean;
  /** despliegue gradual, 0-100 % de teléfonos */
  rollout: number;
}

export const FEATURES: Feature[] = [
  { id: 'smart-stops', name: msg('comun.paradas_inteligentes'), tier: 'free', on: true, rollout: 100 },
  { id: 'smart-stops-learning', name: msg('cuenta.paradas_inteligentes_que_aprenden_de'), tier: 'premium', on: true, rollout: 100 },
  { id: 'smart-eta', name: msg('cuenta.llegada_estimada_segun_tus_viajes'), tier: 'free', on: true, rollout: 100 },
  { id: 'explore', name: msg('cuenta.que_ver_cerca'), tier: 'free', on: true, rollout: 100 },
  { id: 'explore-itinerary', name: msg('cuenta.itinerarios_de_visita'), tier: 'premium', on: true, rollout: 100 },
  { id: 'explore-voice', name: msg('cuenta.guia_por_voz'), tier: 'free', on: true, rollout: 100 },
  { id: 'offline-maps', name: msg('comun.mapas_sin_conexion'), tier: 'free', on: true, rollout: 100 },
  { id: 'graphics-profiles', name: msg('cuenta.perfiles_graficos'), tier: 'free', on: true, rollout: 100 },
  { id: 'trip-stats', name: msg('cuenta.estadisticas_de_viaje'), tier: 'premium', on: true, rollout: 100 },
  { id: 'offline-routing', name: msg('cuenta.rutas_y_busqueda_sin_conexion'), tier: 'free', on: true, rollout: 100 },
  { id: 'explore-multiday', name: msg('cuenta.itinerarios_de_varios_dias'), tier: 'premium', on: true, rollout: 100 },
  { id: 'smart-stops-fuel', name: msg('cuenta.gasolineras_por_ahorro_en_la_ruta'), tier: 'free', on: true, rollout: 100 },
  { id: 'guides', name: msg('cuenta.guias_turisticas_descargables'), tier: 'premium', on: true, rollout: 100 },
  { id: 'truck', name: msg('cuenta.rutas_para_camion_furgon_y'), tier: 'truck', on: true, rollout: 100 },
  { id: 'truck-plan', name: msg('cuenta.jornadas_descansos_costes_y_varias'), tier: 'truck', on: true, rollout: 100 },
  { id: 'business-links', name: msg('cuenta.rutas_con_paradas_y_vehiculo_desde'), tier: 'business', on: true, rollout: 100 },
];

/**
 * Límites por plan (propuesta futura, no aprobada). Mientras dure el lanzamiento gratuito no se aplica
 * ninguno: `limit()` devuelve Infinity.
 */
export const LIMITS: Record<string, Record<Tier, number>> = {
  'offline.regions': { free: 1, premium: 50, truck: 50, business: Infinity },
  'eta.history.days': { free: 30, premium: 365, truck: 365, business: 365 },
};

/** Mientras sea true, todo lo de pago está incluido para todos. Cambiarlo exige autorización expresa. */
export const LAUNCH_FREE = true;

/** Derechos de pago comprados (vacío: no hay sistema de cobro). Se guardan con caducidad y gracia. */
export interface Entitlements {
  tiers: Tier[];
  /** hasta cuándo vale sin volver a comprobar (ms) */
  until: number;
}

/** Días de gracia tras caducar sin poder comprobar (sin conexión): nadie pierde una función de viaje. */
export const GRACE_DAYS = 7;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
const LS: Store = typeof localStorage !== 'undefined' ? localStorage : null;

/** Derechos guardados en el teléfono (hoy siempre vacío: no hay cobros). */
export function storedEntitlements(store: Store = LS): Entitlements | null {
  try {
    const e = JSON.parse(store?.getItem('derechos') ?? 'null');
    if (!e || !Array.isArray(e.tiers) || typeof e.until !== 'number') return null;
    const tiers = e.tiers.filter((t: unknown): t is Tier => t === 'premium' || t === 'truck' || t === 'business');
    return tiers.length ? { tiers, until: e.until + GRACE_DAYS * 86400e3 } : null;
  } catch {
    return null;
  }
}
export function saveEntitlements(e: Entitlements | null, store: Store = LS) {
  try {
    if (e) store?.setItem('derechos', JSON.stringify(e));
    else store?.removeItem('derechos');
  } catch { /* sin espacio */ }
}

/**
 * Ajustes remotos de funciones (kill switch y despliegue gradual), leídos de un JSON público del
 * repositorio y guardados para la próxima vez. Solo pueden apagar una función o cambiar su
 * porcentaje de despliegue: nunca cambiar de plan ni activar cobros. Lo desconocido se ignora.
 */
export interface FlagOverride { on?: boolean; rollout?: number }
export function validFlags(j: unknown, known: Feature[] = FEATURES): Record<string, FlagOverride> {
  const out: Record<string, FlagOverride> = {};
  const f = (j as { v?: number; features?: Record<string, unknown> } | null)?.features;
  if (!f || typeof f !== 'object' || (j as { v?: number }).v !== 1) return out;
  for (const [id, raw] of Object.entries(f)) {
    if (!known.some((x) => x.id === id) || !raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>, o: FlagOverride = {};
    if (typeof r.on === 'boolean') o.on = r.on;
    if (typeof r.rollout === 'number' && Number.isFinite(r.rollout)) o.rollout = Math.min(100, Math.max(0, Math.round(r.rollout)));
    if (Object.keys(o).length) out[id] = o;
  }
  return out;
}
/** Funciones con los ajustes remotos guardados aplicados (si los hay). */
export function featureList(store: Store = LS, base: Feature[] = FEATURES): Feature[] {
  let o: Record<string, FlagOverride> = {};
  try {
    o = validFlags(JSON.parse(store?.getItem('funciones') ?? 'null'), base);
  } catch { /* nada */ }
  return base.map((f) => (o[f.id] ? { ...f, ...o[f.id] } : f));
}
export const FLAGS_URL = 'https://raw.githubusercontent.com/TsCesar/Atajo/develop/v2.0/flags.json';
/**
 * Descarga los ajustes remotos (como mucho una vez al día) y los guarda para el próximo arranque: así
 * una función no cambia en mitad de un viaje. Sin conexión o con un JSON raro, se queda lo que había.
 */
export async function refreshFlags(fetcher: (u: string) => Promise<unknown>, store: Store = LS, now = Date.now()): Promise<boolean> {
  try {
    const last = +(store?.getItem('funciones-t') ?? 0);
    if (now - last < 86400e3) return false;
    const j = await fetcher(FLAGS_URL);
    if (!Object.keys(validFlags(j)).length && (j as { v?: number } | null)?.v !== 1) return false;
    store?.setItem('funciones', JSON.stringify(j));
    store?.setItem('funciones-t', String(now));
    return true;
  } catch {
    return false;
  }
}
/** Las funciones de este arranque (con los ajustes remotos de la vez anterior). */
const SESSION_FEATURES = featureList();

/** Cubo estable 0-99 de este teléfono para despliegues graduales (aleatorio, no identifica a nadie). */
export function bucket(store: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null): number {
  try {
    const v = store?.getItem('cubo');
    if (v !== null && v !== undefined && /^\d{1,2}$/.test(v)) return +v;
    const b = Math.floor(Math.random() * 100);
    store?.setItem('cubo', String(b));
    return b;
  } catch {
    return 0;
  }
}

/** Modalidades en vigor: durante el lanzamiento, todas. Se pueden tener varias a la vez (Premium y Truck). */
export function tiersOf(o: { launchFree?: boolean; ent?: Entitlements | null; now?: number } = {}): Tier[] {
  if (o.launchFree ?? LAUNCH_FREE) return ['free', 'premium', 'truck', 'business'];
  const e = o.ent === undefined ? storedEntitlements() : o.ent;
  return !e || (o.now ?? Date.now()) > e.until ? ['free'] : ['free', ...e.tiers];
}

/** Cuánto se permite de algo (regiones descargadas, días de historial…). */
export function limit(id: string, o: { launchFree?: boolean; ent?: Entitlements | null; now?: number } = {}): number {
  if (o.launchFree ?? LAUNCH_FREE) return Infinity;
  return Math.max(...tiersOf(o).map((t) => LIMITS[id]?.[t] ?? Infinity));
}

/**
 * ¿Puede usarse esta función? Sin conexión sigue valiendo lo último que se supo (con su gracia),
 * para que nadie se quede sin una función en mitad de un viaje por una comprobación de licencia.
 */
export function enabled(id: string, o: { launchFree?: boolean; ent?: Entitlements | null; now?: number; bucket?: number; features?: Feature[] } = {}): boolean {
  const f = (o.features ?? SESSION_FEATURES).find((x) => x.id === id);
  if (!f || !f.on) return false;
  if ((o.bucket ?? bucket()) >= f.rollout) return false;
  return tiersOf(o).some((t) => INCLUDES[t].includes(f.tier));
}
