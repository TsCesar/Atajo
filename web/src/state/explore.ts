import { signal } from '@preact/signals';
import type { Sight } from '../api/explore.ts';
import { dist, type LngLat } from '../util/geo.ts';

/**
 * Atajo Explore, lo que se guarda en el teléfono: la selección libre de sitios (en el orden elegido)
 * y una guía para usar sin conexión (la lista de sitios con sus textos, sin fotos).
 */
const PICKS = 'explore-seleccion', GUIDE = 'explore-guia';
/** Sitios guardados como mucho en la guía sin conexión (unos 1-2 kB cada uno con su texto) */
export const GUIDE_MAX = 80;

function read<T>(k: string, def: T): T {
  try {
    return JSON.parse(localStorage.getItem(k) ?? 'null') ?? def;
  } catch {
    return def;
  }
}
const write = (k: string, v: unknown) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
};

export const picks = signal<Sight[]>(read<Sight[]>(PICKS, []).filter((s) => s && s.id && Array.isArray(s.at)));
export const setPicks = (l: Sight[]) => {
  picks.value = l;
  write(PICKS, l);
};
export const isPicked = (s: Sight) => picks.value.some((x) => x.id === s.id);
export const togglePick = (s: Sight) => setPicks(isPicked(s) ? picks.value.filter((x) => x.id !== s.id) : [...picks.value, s]);
export function movePick(i: number, by: -1 | 1) {
  const l = [...picks.value], j = i + by;
  if (j < 0 || j >= l.length) return;
  [l[i], l[j]] = [l[j], l[i]];
  setPicks(l);
}

export interface SavedGuide { at: LngLat; saved: number; list: Sight[] }
export const savedGuide = signal<SavedGuide | null>(read<SavedGuide | null>(GUIDE, null));

/** Guarda la lista para usarla sin conexión (los más conocidos primero; sin fotos). */
export function saveGuide(at: LngLat, list: Sight[]): boolean {
  const g: SavedGuide = { at, saved: Date.now(), list: list.slice(0, GUIDE_MAX).map((s) => ({ ...s, image: undefined })) };
  if (!write(GUIDE, g)) return false;
  savedGuide.value = g;
  return true;
}
export function forgetGuide() {
  localStorage.removeItem(GUIDE);
  savedGuide.value = null;
}
/** La guía guardada sirve si se guardó a menos de 20 km de aquí. */
export const guideFor = (at: LngLat): SavedGuide | null => {
  const g = savedGuide.value;
  return g && dist(g.at, at) < 20000 ? g : null;
};
