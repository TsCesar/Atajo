import { host } from '../native/bridge.ts';

/**
 * La hora con la que van fechadas las posiciones. En el teléfono la da un reloj que no salta aunque cambie la hora del sistema (al volver la red, o a
 * mano): con Date.now(), si la hora iba hacia atrás, las posiciones nuevas parecían viejas y se descartaban todas (RC4-033). Solo sirve para contar
 * cuánto hace que llegó algo; para enseñar una hora, Date.now().
 */
export const gpsNow = (): number => host?.clock?.() ?? Date.now();
/** Pasa una hora del reloj de las posiciones a la hora que se lee en el teléfono. */
export const toWall = (t: number): number => t + (Date.now() - gpsNow());
