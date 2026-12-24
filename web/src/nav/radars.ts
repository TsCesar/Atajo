import { whereOf } from '../api/world.ts';
import type { HazardKind } from '../types.ts';
import type { LngLat } from '../util/geo.ts';

/**
 * Países donde la ley no deja que una aplicación diga a quien conduce dónde hay un radar: Alemania (StVO, § 23, 1c), Suiza (ley de
 * circulación, art. 98a) y Francia (código de la ruta, R413-15). Allí no salen en el mapa, ni se cantan, ni se pueden marcar, como
 * tampoco los controles policiales que avisan otros conductores. Los textos alemán y suizo se han leído en su publicación oficial
 * (tools/sondas/radares_ley.py); el francés no, porque su web no admite la lectura automática. En España no está en la lista: allí
 * la app solo canta radares fijos con su posición publicada, y no detecta ni inhibe nada.
 */
const BANNED = new Set(['DE', 'CH', 'FR']);
const CONTROLS = new Set<HazardKind>(['radar', 'tramo', 'police']);
export const bannedHere = (kind: HazardKind, at: LngLat) => CONTROLS.has(kind) && BANNED.has(whereOf(at).cc ?? '');
