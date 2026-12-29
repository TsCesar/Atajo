import { PMTiles, type Source } from 'pmtiles';
import { countriesIn } from '../api/world.ts';
import { joinTiles } from './mvt.ts';
import { slice } from '../util/slice.ts';
import type { RegionManifest } from './regions.ts';
import { zoneHas } from './world.ts';

/**
 * Mapa de las regiones descargadas (map.pmtiles, generado con Planetiler en el flujo «Regiones de
 * España»). Mismo esquema OpenMapTiles que OpenFreeMap, así que el estilo no cambia: la tesela sale del
 * fichero del teléfono si una región la tiene y, si no, de la caché o de la red como siempre.
 *
 * El fichero lo sirve la parte nativa a trozos (Regions.java), sin cargarlo entero.
 */

const archives = new Map<string, PMTiles>();
const file = (id: string): Source => { const url = `regiones/${encodeURIComponent(id)}/map.pmtiles`; return { getKey: () => url, getBytes: async (off, len, signal) => ({ data: (await slice(url, off, len, signal)).buffer as ArrayBuffer }) }; };
let open = (id: string) => new PMTiles(file(id));
/** Para las pruebas: de dónde se leen los ficheros. */
export const setOpener = (fn: (id: string) => PMTiles) => {
  open = fn;
  archives.clear();
};

function archive(id: string): PMTiles {
  let a = archives.get(id);
  if (!a) {
    a = open(id);
    archives.set(id, a);
  }
  return a;
}

/** Olvida los ficheros abiertos (al borrar o actualizar regiones). */
export const closeMaps = () => archives.clear();

const lon = (x: number, z: number) => (x / 2 ** z) * 360 - 180;
const lat = (y: number, z: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI;

/** Regiones con mapa que tocan la tesela, de la más pequeña a la más grande. */
export function mapsFor(list: RegionManifest[], z: number, x: number, y: number): RegionManifest[] {
  const w = lon(x, z), e = lon(x + 1, z), n = lat(y, z), s = lat(y + 1, z);
  return list
    .filter((r) => r.files?.['map.pmtiles'] && r.bbox[0] <= e && r.bbox[2] >= w && r.bbox[1] <= n && r.bbox[3] >= s)
    .sort((a, b) => (a.bbox[2] - a.bbox[0]) * (a.bbox[3] - a.bbox[1]) - (b.bbox[2] - b.bbox[0]) * (b.bbox[3] - b.bbox[1]));
}

const lands = new Map<string, string[]>();
/**
 * Países con tierra en una tesela, mirando puntos repartidos por ella. Si la que la contiene es de uno solo, esta también: así solo se mira de
 * cerca junto a las fronteras. De lejos (menos de 7) no se mira: casi siempre coge varios. Entonces, null.
 */
export function landsIn(z: number, x: number, y: number): string[] | null {
  if (z < 7) return null;
  const k = `${z}/${x}/${y}`, old = lands.get(k);
  if (old) return old;
  let l = landsIn(z - 1, x >> 1, y >> 1);
  if (!l || l.length > 1) l = countriesIn([lon(x, z), lat(y + 1, z), lon(x + 1, z), lat(y, z)], z < 8 ? 9 : 6);
  if (lands.size > 20000) lands.clear();
  lands.set(k, l);
  return l;
}
/** Los mapas de la RC2 no decían su país: solo los había de España. */
const landOf = (r: RegionManifest) => r.cc ?? 'ES';
/** ¿Está toda la tesela dentro de una región descargada con mapa? Entonces no hay nada que pedir a la red. */
export const covered = (list: RegionManifest[], z: number, x: number, y: number) => mapsFor(list, z, x, y).some((r) => r.outline && [[0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98]].every(([i, j]) => zoneHas({ p: r.outline, b: r.bbox }, [lon(x + i, z), lat(y + j, z)])));

export interface RegionTile { b: ArrayBuffer; /** trae lo de todos los países que coge; si no, falta el del otro lado de la frontera */ whole: boolean }
/**
 * La tesela z/x/y de las regiones descargadas, ya descomprimida, o null. Una tesela vacía en una región (mar, o fuera de su contorno) no
 * cuenta: se prueba la siguiente. El mapa de un país solo trae ese país, así que en una tesela que coge dos se juntan los de los dos.
 */
export async function regionTile(list: RegionManifest[], z: number, x: number, y: number, signal?: AbortSignal): Promise<RegionTile | null> {
  const got = new Map<string, ArrayBuffer>(), whole = () => landsIn(z, x, y)?.every((c) => got.has(c)) ?? false;
  for (const r of mapsFor(list, z, x, y)) {
    if (got.has(landOf(r))) continue;
    if (got.size && whole()) break;
    try {
      const t = await archive(r.id).getZxy(z, x, y, signal);
      if (t?.data && t.data.byteLength > 0) got.set(landOf(r), t.data);
    } catch (e) {
      if (signal?.aborted) throw e;
      // Fichero dañado o a medio borrar: se sigue con la red
    }
  }
  return got.size ? { b: joinTiles([...got.values()]), whole: whole() } : null;
}
