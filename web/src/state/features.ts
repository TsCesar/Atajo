/**
 * Registro único de funciones. Ninguna pantalla comprueba planes ni suscripciones por su cuenta:
 * todas preguntan aquí. Hoy `launchFree` está activo y todo está incluido para todos; no hay cobros.
 * Ver docs/freemium.md.
 */
export type Tier = 'free' | 'premium' | 'business';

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
  { id: 'smart-stops', name: 'Paradas inteligentes', tier: 'free', on: true, rollout: 100 },
  { id: 'smart-stops-learning', name: 'Paradas inteligentes que aprenden de ti', tier: 'premium', on: true, rollout: 100 },
  { id: 'smart-eta', name: 'Llegada estimada según tus viajes', tier: 'free', on: true, rollout: 100 },
  { id: 'explore', name: 'Qué ver cerca', tier: 'free', on: true, rollout: 100 },
  { id: 'explore-itinerary', name: 'Itinerarios de visita', tier: 'premium', on: true, rollout: 100 },
  { id: 'explore-voice', name: 'Guía por voz', tier: 'free', on: true, rollout: 100 },
  { id: 'offline-maps', name: 'Mapas sin conexión', tier: 'free', on: true, rollout: 100 },
  { id: 'graphics-profiles', name: 'Perfiles gráficos', tier: 'free', on: true, rollout: 100 },
  { id: 'trip-stats', name: 'Estadísticas de viaje', tier: 'premium', on: true, rollout: 100 },
  { id: 'offline-routing', name: 'Rutas y búsqueda sin conexión', tier: 'free', on: true, rollout: 100 },
  { id: 'explore-multiday', name: 'Itinerarios de varios días', tier: 'premium', on: true, rollout: 100 },
  { id: 'smart-stops-fuel', name: 'Gasolineras por ahorro en la ruta', tier: 'free', on: true, rollout: 100 },
];

/**
 * Límites por plan (propuesta futura, no aprobada). Mientras dure el lanzamiento gratuito no se aplica
 * ninguno: `limit()` devuelve Infinity.
 */
export const LIMITS: Record<string, Record<Tier, number>> = {
  'offline.regions': { free: 1, premium: 50, business: Infinity },
  'eta.history.days': { free: 30, premium: 365, business: 365 },
};

/** Mientras sea true, todo lo de pago está incluido para todos. Cambiarlo exige autorización expresa. */
export const LAUNCH_FREE = true;

/** Derechos de pago comprados (vacío: no hay sistema de cobro). Se guardarían con caducidad y gracia. */
export interface Entitlements {
  tiers: Tier[];
  /** hasta cuándo vale sin volver a comprobar (ms) */
  until: number;
}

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

/** Plan efectivo: durante el lanzamiento, todo incluido. */
export function tierOf(o: { launchFree?: boolean; ent?: Entitlements | null; now?: number } = {}): Tier | 'launch' {
  if (o.launchFree ?? LAUNCH_FREE) return 'launch';
  const e = o.ent;
  if (!e || (o.now ?? Date.now()) > e.until) return 'free';
  return e.tiers.includes('business') ? 'business' : e.tiers.includes('premium') ? 'premium' : 'free';
}

/** Cuánto se permite de algo (regiones descargadas, días de historial…). */
export function limit(id: string, o: { launchFree?: boolean; ent?: Entitlements | null; now?: number } = {}): number {
  const t = tierOf(o);
  if (t === 'launch') return Infinity;
  return LIMITS[id]?.[t] ?? Infinity;
}

/**
 * ¿Puede usarse esta función? Sin conexión sigue valiendo lo último que se supo (con su gracia),
 * para que nadie se quede sin una función en mitad de un viaje por una comprobación de licencia.
 */
export function enabled(id: string, o: { launchFree?: boolean; ent?: Entitlements | null; now?: number; bucket?: number; features?: Feature[] } = {}): boolean {
  const f = (o.features ?? FEATURES).find((x) => x.id === id);
  if (!f || !f.on) return false;
  if ((o.bucket ?? bucket()) >= f.rollout) return false;
  if (f.tier === 'free' || (o.launchFree ?? LAUNCH_FREE)) return true;
  const e = o.ent;
  if (!e || (o.now ?? Date.now()) > e.until) return false;
  return f.tier === 'premium' ? e.tiers.includes('premium') || e.tiers.includes('business') : e.tiers.includes('business');
}
