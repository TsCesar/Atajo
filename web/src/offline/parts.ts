/**
 * Un trozo del mapa publicado (un municipio, lo que se ve o el corredor de una ruta) sin bajar la zona entera:
 * se leen del fichero publicado solo las teselas que hacen falta, juntando las que van seguidas.
 */
import { findTile, zxyToTileId, PMTiles, type Entry, type RangeResponse, type Source } from 'pmtiles';
import { gunzipSync } from 'fflate';
import { range } from '../atlas/live.ts';
import { merge } from '../atlas/reader.ts';
import { landsIn } from './pmtiles.ts';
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
export interface ZoneMap { map: PMTiles; src: ZoneSource; box?: WorldZone['b'] }
export function zoneMap(d: Pick<CountryDetail, 'base'>, z: WorldZone): ZoneMap | null {
  const m = z.files['map.pmtiles'];
  if (!m) return null;
  const src = new ZoneSource(z.f, d.base, m[0], m[1]);
  return { map: new PMTiles(src), src, box: z.b };
}

export interface TilePlan { key: string; off: number; len: number }
interface Tile { key: string; z: number; w: number; e: number; s: number; n: number; id: number }
/** La misma lista se mira una vez por cada zona que coge (una vista grande, decenas de miles de teselas y veinte zonas): se prepara una sola. */
const lists = new WeakMap<string[], Tile[]>();
function tilesIn(keys: string[]): Tile[] {
  const old = lists.get(keys);
  if (old) return old;
  const rows = new Map<number, number>(), lat = (z: number, y: number) => { const k = z * 1e6 + y; let v = rows.get(k); if (v === undefined) rows.set(k, (v = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI)); return v; };
  const l = keys.map((key): Tile => { const [z, x, y] = key.split('/').map(Number), n = 2 ** z; return { key, z, w: (x / n) * 360 - 180, e: ((x + 1) / n) * 360 - 180, n: lat(z, y), s: lat(z, y + 1), id: zxyToTileId(z, x, y) }; }).sort((a, b) => a.id - b.id);
  lists.set(keys, l);
  return l;
}
/** Dónde está cada tesela dentro del fichero (las que no existen, como el mar abierto, no salen). */
export async function planTiles(z: ZoneMap, keys: string[], signal?: AbortSignal): Promise<TilePlan[]> {
  const h = await z.map.getHeader(), out: TilePlan[] = [], dirs = new Map<string, Promise<Entry[]>>();
  const dir = (o: number, l: number) => { const k = `${o}:${l}`; let p = dirs.get(k); if (!p) { p = z.map.cache.getDirectory(z.src, o, l, h); dirs.set(k, p); } return p; };
  // Solo lo que toca el recuadro de la zona, con un margen
  const b = z.box, list = tilesIn(keys).filter((t) => t.z >= h.minZoom && t.z <= h.maxZoom && (!b || (t.e >= b[0] - 0.1 && t.w <= b[2] + 0.1 && t.n >= b[1] - 0.1 && t.s <= b[3] + 0.1)));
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
export interface PartPlan { z: ZoneMap; plan: TilePlan[]; /** teselas que ya trae el mapa de otro país: se juntan */ more: Set<string> }
/**
 * Qué se lee de cada zona. Las de un mismo país comparten teselas y cada una se baja una vez. En la frontera, el mapa de cada país solo trae lo
 * suyo: la misma tesela se lee de los dos. `half` son las que se quedan a medias porque el otro país no está publicado o no entra.
 */
export async function planZones(from: { base: string; zone: WorldZone }[], keys: string[], signal?: AbortSignal): Promise<{ parts: PartPlan[]; half: Set<string> }> {
  const got = new Map<string, Set<string>>(), parts: PartPlan[] = [];
  for (const f of from) {
    const z = zoneMap(f, f.zone), cc = f.zone.id.slice(0, 2).toUpperCase(), more = new Set<string>();
    if (!z) continue;
    const plan = (await planTiles(z, keys, signal)).filter((t) => {
      const has = got.get(t.key);
      if (!has) { got.set(t.key, new Set([cc])); return true; }
      if (has.has(cc) || landsOf(t.key)?.includes(cc) === false) return false;
      has.add(cc); more.add(t.key);
      return true;
    });
    parts.push({ z, plan, more });
  }
  return { parts, half: new Set([...got].filter(([k, has]) => landsOf(k)?.some((c) => !has.has(c)) ?? true).map(([k]) => k)) };
}
const landsOf = (k: string) => { const [z, x, y] = k.split('/').map(Number); return landsIn(z, x, y); };
export const planBytes = (p: TilePlan[]) => p.reduce((s, t) => s + t.len, 0);
