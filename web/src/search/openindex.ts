import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { dist } from '../util/geo.ts';
import { iconForOverture, kindForPlace } from './categories.ts';

/**
 * Índice abierto de lugares (Overture Maps: Meta, Microsoft, Foursquare, AllThePlaces…), generado por
 * tools/lugares y servido como ficheros estáticos. Se descarga el índice de celdas una vez y, al buscar,
 * solo las celdas de alrededor. Completa a OpenStreetMap con comercios y negocios que allí no están.
 */

export const OPEN_INDEX_BASE = 'https://raw.githubusercontent.com/TsCesar/Atajo/datos-lugares/es/';
export const OPEN_INDEX_SOURCE = 'Overture Maps Foundation (Meta, Microsoft, Foursquare y otras fuentes)';

type Get = (url: string, o?: { signal?: AbortSignal; timeout?: number }) => Promise<any>;
type BBox = [number, number, number, number];

interface Cell {
  id: string;
  box: BBox;
  n: number;
}
export interface IndexMeta {
  release: string;
  built: string;
  cells: Cell[];
}
/** Fila tal cual viene: [nombre, lon, lat, cat, conf, dir, localidad, cp, tel, web, marca, fuente, estado] */
type Row = [string, number, number, number, number?, string?, string?, string?, string?, string?, string?, string?, string?];
export interface OpenPlace {
  name: string;
  at: LngLat;
  cat: string;
  conf?: number;
  addr?: string;
  town?: string;
  pc?: string;
  phone?: string;
  web?: string;
  brand?: string;
  src?: string;
  cell: string;
  i: number;
  /** palabras del nombre, ya normalizadas (se calculan una vez por celda) */
  t?: string[];
}

const MAX_CELLS = 48;

export class OpenIndex {
  private meta: Promise<IndexMeta> | null = null;
  private cells = new Map<string, Promise<OpenPlace[]>>();
  private get: Get;
  private base: string;
  constructor(get: Get, base = OPEN_INDEX_BASE) {
    this.get = get;
    this.base = base;
  }

  index(signal?: AbortSignal): Promise<IndexMeta> {
    if (!this.meta) {
      this.meta = this.get(`${this.base}index.json`, { signal, timeout: 12000 }).then((j: any) => ({
        release: String(j.release ?? ''),
        built: String(j.built ?? ''),
        cells: (j.cells ?? []).map((c: any[]) => ({ id: String(c[0]), box: [c[1], c[2], c[3], c[4]] as BBox, n: c[5] })),
      }));
      // Si falla, se vuelve a intentar en la próxima búsqueda
      this.meta.catch(() => (this.meta = null));
    }
    return this.meta;
  }

  private cell(id: string, signal?: AbortSignal): Promise<OpenPlace[]> {
    let p = this.cells.get(id);
    if (p) {
      // Recién usada: al final de la cola
      this.cells.delete(id);
      this.cells.set(id, p);
      return p;
    }
    p = this.get(`${this.base}c/${id}.json`, { signal, timeout: 15000 }).then((j: any) => parseCell(id, j));
    p.catch(() => this.cells.delete(id));
    this.cells.set(id, p);
    while (this.cells.size > MAX_CELLS) this.cells.delete(this.cells.keys().next().value!);
    return p;
  }

  /**
   * Celdas que tocan un círculo (centro y radio en metros), de la más cercana a la más lejana, hasta
   * `maxPlaces` lugares: en una ciudad grande el radio real se queda en unos pocos km (ver limitaciones).
   */
  async around(at: LngLat, radius: number, signal?: AbortSignal, maxPlaces = 60000): Promise<OpenPlace[]> {
    const m = await this.index(signal);
    const dy = radius / 111320, dx = radius / (111320 * Math.cos((at[1] * Math.PI) / 180));
    const box: BBox = [at[0] - dx, at[1] - dy, at[0] + dx, at[1] + dy];
    const hit = m.cells
      .filter((c) => c.box[0] <= box[2] && c.box[2] >= box[0] && c.box[1] <= box[3] && c.box[3] >= box[1])
      .map((c) => ({ c, d: dist(at, [Math.min(Math.max(at[0], c.box[0]), c.box[2]), Math.min(Math.max(at[1], c.box[1]), c.box[3])]) }))
      .sort((a, b) => a.d - b.d);
    const take: typeof hit = [];
    let sum = 0;
    for (const h of hit) {
      if (take.length && sum + h.c.n > maxPlaces) break;
      take.push(h);
      sum += h.c.n;
    }
    const lists = await Promise.all(take.map(({ c }) => this.cell(c.id, signal).catch(() => [] as OpenPlace[])));
    return lists.flat().filter((p) => dist(at, p.at) <= radius);
  }

  /** Lugares dentro de un recuadro. */
  async within(box: BBox, signal?: AbortSignal, maxCells = 24): Promise<OpenPlace[]> {
    const m = await this.index(signal);
    const hit = m.cells.filter((c) => c.box[0] <= box[2] && c.box[2] >= box[0] && c.box[1] <= box[3] && c.box[3] >= box[1]).slice(0, maxCells);
    const lists = await Promise.all(hit.map((c) => this.cell(c.id, signal).catch(() => [] as OpenPlace[])));
    return lists.flat().filter((p) => p.at[0] >= box[0] && p.at[0] <= box[2] && p.at[1] >= box[1] && p.at[1] <= box[3]);
  }
}

export function parseCell(id: string, j: any): OpenPlace[] {
  const cats: string[] = Array.isArray(j?.cats) ? j.cats : [];
  const rows: Row[] = Array.isArray(j?.p) ? j.p : [];
  const out: OpenPlace[] = [];
  rows.forEach((r, i) => {
    if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'number' || typeof r[2] !== 'number') return;
    out.push({
      name: r[0], at: [r[1], r[2]], cat: cats[r[3]] ?? '', conf: r[4] ?? undefined, addr: r[5] || undefined, town: r[6] || undefined,
      pc: r[7] || undefined, phone: r[8] || undefined, web: r[9] || undefined, brand: r[10] || undefined, src: r[11] || undefined, cell: id, i,
    });
  });
  return out;
}

/** Un lugar del índice como sitio de la app, con su origen y su confianza a la vista. */
export function toPlace(o: OpenPlace): Place {
  const tags: Record<string, string> = { 'atajo:fuente': 'overture' };
  if (o.phone) tags.phone = o.phone;
  if (o.web) tags.website = /^https?:/i.test(o.web) ? o.web : `https://${o.web}`;
  if (o.brand) tags.brand = o.brand;
  if (o.pc) tags['addr:postcode'] = o.pc;
  return {
    id: `ov:${o.cell}:${o.i}`,
    name: o.name,
    kind: kindForPlace(o.cat, o.name),
    icon: iconForOverture(o.cat, o.name),
    address: [o.addr, o.town].filter((x, i, a) => x && a.indexOf(x) === i).join(', '),
    at: o.at,
    tags,
    src: ['overture'],
    conf: o.conf,
  };
}
