import { FetchSource, PMTiles } from 'pmtiles';
import type { RegionManifest } from './regions.ts';

/**
 * Mapa de las regiones descargadas (map.pmtiles, generado con Planetiler en el flujo «Regiones de
 * España»). Mismo esquema OpenMapTiles que OpenFreeMap, así que el estilo no cambia: la tesela sale del
 * fichero del teléfono si una región la tiene y, si no, de la caché o de la red como siempre.
 *
 * El fichero lo sirve la parte nativa con peticiones por rangos (Regions.java), sin cargarlo entero.
 */

const archives = new Map<string, PMTiles>();
let open = (id: string) => new PMTiles(new FetchSource(`regiones/${encodeURIComponent(id)}/map.pmtiles`));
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

/**
 * La tesela z/x/y de alguna región descargada, ya descomprimida, o null. Una tesela vacía en una región
 * (mar, o fuera de su contorno) no cuenta: se prueba la siguiente.
 */
export async function regionTile(list: RegionManifest[], z: number, x: number, y: number, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  for (const r of mapsFor(list, z, x, y)) {
    try {
      const t = await archive(r.id).getZxy(z, x, y, signal);
      if (t?.data && t.data.byteLength > 0) return t.data;
    } catch (e) {
      if (signal?.aborted) throw e;
      // Fichero dañado o a medio borrar: se sigue con la red
    }
  }
  return null;
}
