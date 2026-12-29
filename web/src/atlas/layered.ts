/**
 * Un paquete de lugares y, encima, lo que ha cambiado desde que se generó. De una semana a otra cambia uno de cada cuatrocientos sitios:
 * en vez de volver a publicar y a bajar el país entero, sale un paquete pequeño («mas») con los nuevos y los cambiados enteros y con la
 * lista de los que dejan de valer en el grande. Para quien lo lee es un solo paquete: las celdas del pequeño van numeradas detrás.
 *
 * Los que dejan de valer no se quitan de su celda, que movería de sitio a los demás: se quedan en blanco, sin identificador y como
 * cerrados, que es lo que nadie enseña ni encuentra. Lo hace tools/atlas/mas.ts y comprueba que, leídos juntos, dan lo mismo que el país entero.
 */
import { LAYERS, type AtlasDir, type AtlasPlace, type Layer, type MuniRow, type NameRow } from './format.ts';
import { AtlasFile, type ByteSource } from './reader.ts';

/** Lo que deja de valer en el paquete grande: por capa, celdas y, de cada una, posiciones. `top`: identificadores que estaban entre los destacados. */
export interface Over { base: string; gone: Partial<Record<Layer, { c: number[]; i: number[][] }>>; top: string[] }

/** `n`: celdas del grande en cada capa (vacío si se lee solo). `gone`: posiciones en blanco de cada celda. */
interface Both { dir: AtlasDir; n: Record<string, number>; gone: Map<string, Set<number>>; top: Set<string> }

export class LayeredFile extends AtlasFile {
  private low: AtlasFile;
  private more: AtlasFile;
  /** el pequeño no se ha podido leer: se sigue solo con el grande, que es algo más antiguo, y al rato se vuelve a intentar */
  private alone = false;
  private again = 0;
  private both: Both | null = null;
  constructor(base: ByteSource, more: ByteSource) {
    super(base);
    this.low = new AtlasFile(base);
    this.more = new AtlasFile(more);
  }

  private async open(signal?: AbortSignal): Promise<Both> {
    if (this.both && (!this.alone || Date.now() < this.again)) return this.both;
    const [a, b] = await Promise.all([this.low.dir(signal), this.more.dir(signal).catch((e) => { if (signal?.aborted) throw e; return null; })]);
    // Otro que lo pidió a la vez ya lo tiene
    if (this.both && !this.alone) return this.both;
    const over = (b as (AtlasDir & { over?: Over }) | null)?.over;
    if (!b || !over) { this.alone = true; this.again = Date.now() + 60e3; return (this.both ??= { dir: a, n: {}, gone: new Map(), top: new Set() }); }
    const layers: AtlasDir['layers'] = {}, n: Record<string, number> = {}, gone = new Map<string, Set<number>>();
    for (const l of LAYERS) {
      const x = a.layers[l], y = b.layers[l];
      n[l] = x?.id.length ?? 0;
      if (x || y) layers[l] = { id: [...(x?.id ?? []), ...(y?.id ?? [])], box: [...(x?.box ?? []), ...(y?.box ?? [])], n: [...(x?.n ?? []), ...(y?.n ?? [])], len: [...(x?.len ?? []), ...(y?.len ?? [])], off: x?.off ?? 0 };
      over.gone[l]?.c.forEach((c, k) => gone.set(`${l}:${c}`, new Set(over.gone[l]!.i[k])));
    }
    const bbox = a.bbox.map((v, i) => (i < 2 ? Math.min(v, b.bbox[i]) : Math.max(v, b.bbox[i]))) as AtlasDir['bbox'];
    // Las celdas del grande se numeran igual con el pequeño y sin él: pasar de lo uno a lo otro no descoloca nada
    this.alone = false;
    return (this.both = { dir: { ...a, layers, bbox, version: b.version, data: b.data, n: b.n }, n, gone, top: new Set(over.top) });
  }
  override async dir(signal?: AbortSignal): Promise<AtlasDir> {
    return (await this.open(signal)).dir;
  }

  private blank = new Map<string, AtlasPlace[]>();
  private async cell(layer: Layer, i: number, signal?: AbortSignal): Promise<AtlasPlace[]> {
    const { n, gone } = await this.open(signal), N = n[layer] ?? Infinity;
    if (i >= N) return this.more.cells(layer, [i - N], signal);
    const key = `${layer}:${i}`, out = gone.get(key), l = await this.low.cells(layer, [i], signal);
    if (!out) return l;
    let b = this.blank.get(key);
    if (!b || b.length !== l.length) {
      b = l.map((p, k) => (out.has(k) ? { ...p, id: '', name: '', brand: undefined, alt: undefined, tags: undefined, imp: undefined, state: 'cerrado' as const } : p));
      this.blank.set(key, b); while (this.blank.size > 60) this.blank.delete(this.blank.keys().next().value!);
    }
    return b;
  }
  override async cells(layer: Layer, ids: number[], signal?: AbortSignal, onPart?: (l: AtlasPlace[]) => void): Promise<AtlasPlace[]> {
    const { n } = await this.open(signal), N = n[layer] ?? Infinity, a = ids.filter((i) => i < N), b = ids.filter((i) => i >= N).map((i) => i - N);
    // Todas de una vez, para que la fuente junte las que van seguidas; después se cogen una a una, en su orden
    if (a.length > 1) this.low.cells(layer, a, signal).catch(() => {});
    if (b.length > 1) this.more.cells(layer, b, signal).catch(() => {});
    return (await Promise.all(ids.map(async (i) => { const l = await this.cell(layer, i, signal); onPart?.(l); return l; }))).flat();
  }
  override async place(layer: Layer, cell: number, i: number, signal?: AbortSignal): Promise<AtlasPlace | null> {
    return (await this.cell(layer, cell, signal))[i] ?? null;
  }
  /** Las del pequeño tienen pocos sitios y abarcan media España: estarían siempre entre las más cercanas y taparían a las de al lado. Van además, sin contar. */
  override nearest<T extends { i: number }>(l: T[], n: number, layer: (c: T) => Layer): T[] {
    const big = (c: T) => c.i < (this.both?.n[layer(c)] ?? Infinity);
    return [...l.filter(big).slice(0, n), ...l.filter((c) => !big(c)).slice(0, n)];
  }
  /** Los del pequeño son los que no estaban: siguen la numeración del grande. */
  override async munis(signal?: AbortSignal): Promise<MuniRow[]> {
    await this.open(signal);
    const l = await this.low.munis(signal);
    return this.alone ? l : [...l, ...(await this.more.munis(signal))];
  }
  override async top(signal?: AbortSignal): Promise<AtlasPlace[]> {
    const { top, n } = await this.open(signal), l = await this.low.top(signal);
    return this.alone || !Object.keys(n).length ? l : [...l.filter((p) => !top.has(p.id)), ...(await this.more.top(signal))].sort((x, y) => (y.imp ?? 0) - (x.imp ?? 0));
  }
  override async pairCells(words: string[], signal?: AbortSignal): Promise<{ layer: Layer; i: number }[]> {
    const { n } = await this.open(signal), l = await this.low.pairCells(words, signal);
    return this.alone ? l : [...l, ...(await this.more.pairCells(words, signal)).map((c) => ({ ...c, i: c.i + (n[c.layer] ?? 0) }))];
  }
  override async byName(words: string[], o: Parameters<AtlasFile['byName']>[1] = {}): Promise<{ rows: NameRow[]; complete: boolean; word?: string }> {
    const { n, gone } = await this.open(o.signal), [a, b] = await Promise.all([this.low.byName(words, o), this.alone ? null : this.more.byName(words, o)]);
    if (!b) return a;
    return {
      rows: [...a.rows.filter((r) => !gone.get(`${r.layer}:${r.cell}`)?.has(r.i)), ...b.rows.map((r) => ({ ...r, cell: r.cell + (n[r.layer] ?? 0) }))],
      complete: a.complete && b.complete, word: a.word ?? b.word,
    };
  }
}

/** Un paquete por su clave: «fichero», o «fichero+cambios» si encima va lo que ha cambiado. */
export const keyOf = (base: string, more?: string) => (more ? `${base}+${more}` : base);
export const partsOf = (key: string) => key.split('+') as [string, string?];
export function fileOf(key: string, source: (part: string, i: number) => ByteSource): AtlasFile {
  const [base, more] = partsOf(key);
  return more ? new LayeredFile(source(base, 0), source(more, 1)) : new AtlasFile(source(base, 0));
}
