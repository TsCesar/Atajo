import type { LngLat } from '../util/geo.ts';
import { fold } from './text.ts';

/**
 * Municipios: el término municipal real de OpenStreetMap (límite administrativo de nivel 8, que en
 * España viene del IGN) que contiene un punto o que se llama de una forma. Sirve para «Todo el
 * municipio» y «Buscar en otro municipio».
 */

export interface Muni {
  /** id del área de Overpass (3600000000 + id de la relación) */
  area: number;
  name: string;
  /** código INE si lo trae */
  ine?: string;
  /** recuadro [oeste, sur, este, norte] si se conoce */
  box?: [number, number, number, number];
}

type Raw = (q: string, signal?: AbortSignal) => Promise<any[]>;

const cache = new Map<string, Muni | null>();

/** Municipio que contiene un punto. */
export async function muniAt(raw: Raw, at: LngLat, signal?: AbortSignal): Promise<Muni | null> {
  const key = at.map((x) => x.toFixed(3)).join();
  if (cache.has(key)) return cache.get(key)!;
  const els = await raw(`[out:json][timeout:15];is_in(${at[1].toFixed(6)},${at[0].toFixed(6)})->.a;area.a[boundary=administrative][admin_level=8];out tags 1;`, signal);
  const a = els.find((e) => e.type === 'area' && e.tags?.name);
  let m: Muni | null = null;
  if (a) {
    m = { area: a.id, name: a.tags['name:es'] ?? a.tags.name, ine: a.tags['ine:municipio'] };
    // Recuadro de la relación, para el índice abierto
    try {
      const rel = a.id - 3600000000;
      const b = (await raw(`[out:json][timeout:10];rel(${rel});out bb;`, signal))[0]?.bounds;
      if (b) m.box = [b.minlon, b.minlat, b.maxlon, b.maxlat];
    } catch (e) {
      if (signal?.aborted) throw e;
    }
  }
  cache.set(key, m);
  return m;
}

/** «Ponferrada», «San Andrés del Rabanedo»: se busca el pueblo o ciudad y se toma su municipio. */
export async function muniNamed(raw: Raw, findPlace: (name: string) => Promise<{ name: string; at: LngLat } | null>, name: string, signal?: AbortSignal): Promise<Muni | null> {
  const p = await findPlace(name);
  if (!p) return null;
  const m = await muniAt(raw, p.at, signal);
  // Un núcleo de población dentro de otro municipio: se dice cuál es en la pantalla
  return m;
}

/** ¿Es del municipio? Para gasolineras del Ministerio (traen el municipio por su nombre). */
export const sameMuni = (a: string, b: string) => {
  const x = fold(a).replace(/^(el|la|los|las) /, ''), y = fold(b).replace(/^(el|la|los|las) /, '');
  // El Ministerio a veces pone el artículo detrás: «Bañeza (La)»
  const flip = (s: string) => s.replace(/^(.*) (el|la|los|las)$/, '$1');
  return x === y || flip(x) === flip(y);
};
