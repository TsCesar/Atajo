/**
 * Un trozo del mapa publicado (un municipio, lo que se ve o el corredor de una ruta) sin bajar la zona entera:
 * se leen del fichero publicado solo las teselas que hacen falta, juntando las que van seguidas.
 */
import { findTile, zxyToTileId, PMTiles, type Entry, type RangeResponse, type Source } from 'pmtiles';
import { gunzipSync } from 'fflate';
import { range } from '../atlas/live.ts';
import { merge } from '../atlas/reader.ts';
import type { CountryDetail, WorldZone } from './world.ts';

/** El mapa de una zona dentro de su fichero publicado. */
class ZoneSource implements Source {
  private f: string;
  private base: string;
  private off: number;
  private len: number;
  constructor(f: string, base: string, off: number, len: number) { this.f = f; this.base = base; this.off = off; this.len = len; }
  getKey() { return `${this.base}${this.f}#${this.off}`; }
  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    const n = Math.min(length, this.len - offset), b = await range(this.f, this.off + offset, n, signal, this.base);
    return { data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer };
  }
  bytes(offset: number, length: number, signal?: AbortSignal) { return range(this.f, this.off + offset, length, signal, this.base); }
}
export function zoneMap(d: Pick<CountryDetail, 'base'>, z: WorldZone): { map: PMTiles; src: ZoneSource } | null {
  const m = z.files['map.pmtiles'];
  if (!m) return null;
  const src = new ZoneSource(z.f, d.base, m[0], m[1]);
  return { map: new PMTiles(src), src };
}

export interface TilePlan { key: string; off: number; len: number }
/** Dónde está cada tesela dentro del fichero (las que no existen, como el mar abierto, no salen). */
export async function planTiles(z: { map: PMTiles; src: ZoneSource }, keys: string[], signal?: AbortSignal): Promise<TilePlan[]> {
  const h = await z.map.getHeader(), out: TilePlan[] = [], dirs = new Map<string, Promise<Entry[]>>();
  const dir = (o: number, l: number) => { const k = `${o}:${l}`; let p = dirs.get(k); if (!p) { p = z.map.cache.getDirectory(z.src, o, l, h); dirs.set(k, p); } return p; };
  const list = keys.map((key) => { const [zz, x, y] = key.split('/').map(Number); return { key, z: zz, id: zz >= h.minZoom && zz <= h.maxZoom ? zxyToTileId(zz, x, y) : -1 }; }).filter((t) => t.id >= 0).sort((a, b) => a.id - b.id);
  for (const t of list) {
    if (signal?.aborted) break;
    let o = h.rootDirectoryOffset, l = h.rootDirectoryLength;
    for (let depth = 0; depth < 4; depth++) {
      const e = findTile(await dir(o, l), t.id);
      if (!e) break;
      if (e.runLength > 0) { out.push({ key: t.key, off: h.tileDataOffset + e.offset, len: e.length }); break; }
      o = h.leafDirectoryOffset + e.offset; l = e.length;
    }
  }
  return out;
}
/** Baja las teselas del plan y las entrega ya descomprimidas. `done` avisa de los bytes que llevan. */
export async function readTiles(z: { src: ZoneSource }, plan: TilePlan[], each: (key: string, b: ArrayBuffer) => Promise<void>, done: (n: number, bytes: number) => void, signal?: AbortSignal): Promise<{ failed: number }> {
  const groups = merge(plan, 60_000, 3_000_000);
  let i = 0, n = 0, bytes = 0, failed = 0;
  const run = async () => {
    while (i < groups.length && !signal?.aborted) {
      const g = groups[i++];
      try {
        const b = await z.src.bytes(g.off, g.len, signal);
        for (const k of g.items) {
          const t = plan[k], raw = b.subarray(t.off - g.off, t.off - g.off + t.len), x = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
          await each(t.key, x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength) as ArrayBuffer);
          n++;
        }
        bytes += g.len;
      } catch (e) {
        if (signal?.aborted) return;
        failed += g.items.length;
        void e;
      }
      done(n, bytes);
    }
  };
  await Promise.all([run(), run(), run()]);
  return { failed };
}
export const planBytes = (p: TilePlan[]) => p.reduce((s, t) => s + t.len, 0);
