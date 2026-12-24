import type { Entitlements, Tier } from '../state/features.ts';

/**
 * Preparación para Google Play Billing, SIN TRANSACCIONES. La app no incluye la biblioteca de
 * facturación de Google ni el permiso com.android.vending.BILLING, no muestra precios y no puede
 * cobrar: la única implementación es `NoBilling`, que dice que no hay compras disponibles.
 *
 * Cuando se autorice (precios, condiciones, cuenta de comerciante), el plan es: una implementación
 * nativa de esta interfaz con Play Billing Library, verificación de compras en un servidor propio
 * (nunca solo en el teléfono) y derechos guardados con caducidad y gracia (ver features.ts).
 * Ver docs/freemium.md.
 */
export interface Product {
  /** identificador del producto en Play Console (propuesto, no creado) */
  id: string;
  tier: Exclude<Tier, 'free'>;
  period: 'month' | 'year';
}

/** Productos previstos (sin precio: los precios no están aprobados y no se enseñan). */
export const PLANNED: Product[] = [
  { id: 'atajo_premium_mensual', tier: 'premium', period: 'month' },
  { id: 'atajo_premium_anual', tier: 'premium', period: 'year' },
  { id: 'atajo_truck_mensual', tier: 'truck', period: 'month' },
  { id: 'atajo_truck_anual', tier: 'truck', period: 'year' },
];

export type PurchaseResult = { ok: false; reason: 'unavailable' | 'cancelled' | 'error' } | { ok: true; ent: Entitlements };

export interface Billing {
  /** ¿Se puede comprar algo en este teléfono? */
  available(): Promise<boolean>;
  /** Productos a la venta con su precio local (de la tienda, nunca escrito en la app) */
  products(): Promise<(Product & { price: string })[]>;
  purchase(id: string): Promise<PurchaseResult>;
  /** Recupera compras hechas antes (otro teléfono, reinstalación) */
  restore(): Promise<Entitlements | null>;
}

/** Sin sistema de cobro: es lo que lleva la app mientras no se autorice otra cosa. */
export const NoBilling: Billing = {
  available: async () => false,
  products: async () => [],
  purchase: async () => ({ ok: false, reason: 'unavailable' }),
  restore: async () => null,
};

export const billing: Billing = NoBilling;
