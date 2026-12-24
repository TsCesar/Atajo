import { whereOf } from '../api/world.ts';
import type { HazardKind } from '../types.ts';
import type { LngLat } from '../util/geo.ts';

/**
 * Países donde la ley no deja que una aplicación diga a quien conduce dónde hay un radar: Alemania (StVO, § 23, 1c), Suiza (ley de
 * circulación, art. 98a) y Francia (código de la ruta, R413-15). Allí no salen en el mapa, ni se cantan, ni se pueden marcar, como
 * tampoco los controles policiales que avisan otros conductores. En España están permitidos los avisos de posición (RDL 6/2015,
 * art. 13). Textos comprobados: tools/sondas/radares_ley.py.
 */
const BANNED = new Set(['DE', 'CH', 'FR']);
const CONTROLS = new Set<HazardKind>(['radar', 'tramo', 'police']);
export const bannedHere = (kind: HazardKind, at: LngLat) => CONTROLS.has(kind) && BANNED.has(whereOf(at).cc ?? '');
