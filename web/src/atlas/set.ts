/**
 * Varios paquetes de lugares a la vez (el país de aquí y los vecinos): por tipo alrededor de un punto, en una
 * zona, un municipio, una provincia, un país o una ruta, y por nombre. Va leyendo celdas de cerca a lejos,
 * así que enseña enseguida lo más próximo y sigue mientras haga falta. No depende del teléfono.
 */
import type { Place } from '../types.ts';
import type { Category } from '../api/overpass.ts';
import { countriesAround, countriesNear } from '../api/world.ts';
import { dist, type BBox, type Line, type LngLat } from '../util/geo.ts';
import { bare, fold, isTypeWord, match, pairOf, type Tokens, typedAs } from '../search/text.ts';
import type { AtlasPlace, Layer, MuniRow, NameRow } from './format.ts';
import { categoryTest, isOsmCat, kindOfCat, layersOfApp, tagsOf } from './kinds.ts';
import { readable } from './names.ts';
import { boxAround, type AtlasFile } from './reader.ts';

export interface Pack { cc: string; file: AtlasFile; ver: string }
/** Un municipio de un paquete. */
export interface AtlasMuni { cc: string; id: number; name: string; region: string; box: BBox; n: number; alt?: string }

export type Area =
  | { kind: 'near'; at: LngLat; max?: number }
  | { kind: 'box'; box: BBox; at: LngLat; /** solo de ese país: el recuadro de Toscana coge un trozo de otras regiones, pero no de Córcega */ cc?: string }
  | { kind: 'muni'; muni: AtlasMuni; at: LngLat }
  | { kind: 'region'; cc: string; region: string; munis: AtlasMuni[]; box: BBox; at: LngLat }
  | { kind: 'country'; cc: string; at: LngLat }
  | { kind: 'route'; line: Line; from: number; to: number; width: number };

const OSM = /^[nwr]\d+$/;
/** En otro alfabeto se enseña el nombre que se puede leer, si la ficha lo trae; el del cartel va aparte y sigue sirviendo para buscar. */
function named(name: string, alt?: string, brand?: string): { name: string; local?: string; alt?: string } {
  const n = readable(name, [brand, alt]);
  return n.local ? { ...n, alt: [name, ...(alt ?? '').split('|').filter((x) => x && x !== n.name)].join('|') } : { name, alt };
}
/** Un lugar del paquete como sitio de la app. */
export function toPlace(p: AtlasPlace, cc: string, ver: string, ref?: [Layer, number, number]): Place {
  const { kind, icon } = kindOfCat(p.cat, p.name), tags = tagsOf(p), n = named(p.name, p.alt, p.brand);
  if (n.local && n.alt) tags.alt_name = n.alt;
  if (!isOsmCat(p.cat) && p.cat) tags['atajo:cat'] = p.cat;
  const addr = p.addr?.trim();
  return {
    id: OSM.test(p.id) ? `osm:${p.id}` : `lp:${p.id}`,
    ...(OSM.test(p.id) ? { osm: p.id } : {}),
    name: n.name || p.brand || kind, ...(n.local ? { local: n.local } : {}), kind, icon, at: p.at, tags,
    address: [addr, p.town && !(addr && fold(addr).endsWith(fold(p.town))) ? p.town : ''].filter(Boolean).join(', ') || undefined,
    ...(p.town ? { town: p.town } : {}), ...(p.muni ? { muni: p.muni } : {}),
    src: ['atlas', ...(p.src & 1 ? ['osm'] : [])], conf: p.q / 100, ...(p.imp ? { imp: p.imp } : {}),
    live: { state: p.state, date: p.date, ver, cc, ...(p.since ? { since: p.since } : {}), ...(ref ? { ref } : {}) },
  };
}
const fromRow = (r: NameRow, cc: string, ver: string): Place => {
  const { kind, icon } = kindOfCat(r.cat, r.name), n = named(r.name, r.alt);
  return { id: `lp:${cc}:${r.layer}:${r.cell}:${r.i}`, name: n.name, ...(n.local ? { local: n.local } : {}), kind, icon, at: r.at, address: r.town || undefined, src: ['atlas'], conf: r.q / 100, imp: r.imp || undefined, tags: n.alt ? { alt_name: n.alt } : undefined, live: { state: r.state, date: 0, ver, cc, ref: [r.layer, r.cell, r.i] } };
};

interface Job { k: Pack; layer: Layer; i: number; d: number; n: number }

/** Resultados de un tipo en una zona, por entregas. */
export class Finder {
  private jobs: Job[] = [];
  private seen = new Map<string, Place>();
  private test: (p: AtlasPlace, k: Pack) => boolean;
  private inside: (p: AtlasPlace, cc: string) => boolean;
  /** hasta qué distancia está completo lo encontrado (metros); infinito al terminar */
  complete = 0;
  /** paquetes que han fallado */
  failed: string[] = [];
  read = 0;
  constructor(test: (p: AtlasPlace, k: Pack) => boolean, inside: (p: AtlasPlace, cc: string) => boolean, jobs: Job[]) {
    this.test = test; this.inside = inside; this.jobs = jobs.sort((a, b) => a.d - b.d);
    if (!jobs.length) this.complete = Infinity;
  }
  get done() { return !this.jobs.length; }
  get all(): Place[] { return [...this.seen.values()]; }

  /**
   * Lee celdas hasta tener `want` resultados más seguros (más cerca que la siguiente celda sin leer) o
   * hasta el tope de celdas por entrega. `keep` afina qué cuenta (marca, cocina).
   */
  async next(want: number, o: { signal?: AbortSignal; keep?: (p: Place) => boolean; dist?: (p: Place) => number; onPart?: () => void; budget?: number } = {}): Promise<Place[]> {
    const before = new Set(this.seen.keys());
    const good = () => { let n = 0; for (const [id, p] of this.seen) if (!before.has(id) && (!o.keep || o.keep(p)) && (!o.dist || o.dist(p) <= this.complete)) n++; return n; };
    let budget = o.budget ?? 40;
    while (this.jobs.length && budget > 0 && !o.signal?.aborted) {
      // De cuatro en cuatro celdas: la primera entrega sale con lo más cercano
      const lot = this.jobs.splice(0, Math.min(this.read ? 6 : 3, budget));
      budget -= lot.length; this.read += lot.length;
      const groups = new Map<string, Job[]>();
      for (const j of lot) { const k = j.k.cc + j.layer; (groups.get(k) ?? groups.set(k, []).get(k)!).push(j); }
      await Promise.all([...groups.values()].map(async (g) => {
        try {
          // Primero se piden todas (la fuente junta las que van seguidas) y después se leen una a una
          const { file } = g[0].k, { layer } = g[0];
          file.cells(layer, g.map((j) => j.i), o.signal).catch(() => {});
          await Promise.all(g.map(async (j) => this.take(await file.cells(layer, [j.i], o.signal), j)));
        } catch (e) {
          if (o.signal?.aborted) throw e;
          if (!this.failed.includes(g[0].k.cc)) this.failed.push(g[0].k.cc);
        }
      }));
      this.complete = this.jobs.length ? this.jobs[0].d : Infinity;
      o.onPart?.();
      if (good() >= want) break;
    }
    return [...this.seen.entries()].filter(([id]) => !before.has(id)).map(([, p]) => p);
  }
  private take(l: AtlasPlace[], j: Job) {
    l.forEach((p, i) => {
      if (!this.inside(p, j.k.cc) || !this.test(p, j.k)) return;
      const x = toPlace(p, j.k.cc, j.k.ver, [j.layer, j.i, i]);
      if (!this.seen.has(x.id)) this.seen.set(x.id, x);
    });
  }
}

export class AtlasSet {
  private open: (cc: string, signal?: AbortSignal) => Promise<Pack | null>;
  constructor(open: (cc: string, signal?: AbortSignal) => Promise<Pack | null>) {
    this.open = open;
  }

  /**
   * Paquetes disponibles de unos países. `missing`: los que no tienen paquete o no se han podido leer. Con `at`, si de ninguno
   * hay paquete publicado se miran los más cercanos: un territorio en disputa suele venir en los datos de otro país.
   */
  async packs(ccs: string[], signal?: AbortSignal, at?: LngLat | null): Promise<{ packs: Pack[]; missing: string[] }> {
    const read = (l: string[]) => Promise.all([...new Set(l)].map(async (cc) => { try { const p = await this.open(cc, signal); if (p) await p.file.dir(signal); return { cc, p, none: !p }; } catch (e) { if (signal?.aborted) throw e; return { cc, p: null, none: false }; } }));
    const l = await read(ccs);
    if (at && l.every((x) => x.none)) l.push(...(await read(countriesNear(at, 200000, 2).filter((c) => !ccs.includes(c)))).filter((x) => x.p));
    return { packs: l.flatMap((x) => (x.p ? [x.p] : [])), missing: l.filter((x) => !x.p).map((x) => x.cc) };
  }
  countriesOf(a: Area): string[] {
    if (a.kind === 'near') return countriesAround(a.at, 25000);
    if (a.kind === 'muni') return [a.muni.cc];
    if (a.kind === 'region' || a.kind === 'country') return [a.cc];
    if (a.kind === 'box') return a.cc ? [a.cc] : [...new Set([[a.box[0], a.box[1]], [a.box[2], a.box[1]], [a.box[0], a.box[3]], [a.box[2], a.box[3]], a.at].flatMap((p) => countriesNear(p as LngLat, 1000)))].slice(0, 5);
    const out = new Set<string>();
    for (let d = a.from; d <= a.to; d += 20000) for (const c of countriesNear(a.line.at(d).p, 500)) out.add(c);
    return out.size ? [...out].slice(0, 6) : countriesAround(a.line.at(a.from).p, 500);
  }

  /** Busca un tipo de sitio en una zona. */
  async find(cat: Pick<Category, 'id' | 'filter' | 'over' | 'say' | 'layers' | 'group'>, area: Area, signal?: AbortSignal, more?: (p: AtlasPlace) => boolean): Promise<{ finder: Finder; missing: string[] }> {
    const base = categoryTest(cat);
    return this.scan(cat.layers ?? layersOfApp(cat.id), (p) => p.state !== 'cerrado' && base(p) && (!more || more(p)), area, signal);
  }
  /** Recorre unas capas en una zona, de cerca a lejos, con la condición que sea. */
  async scan(layers: Layer[], test: (p: AtlasPlace, k: Pack) => boolean, area: Area, signal?: AbortSignal): Promise<{ finder: Finder; missing: string[] }> {
    const { packs, missing } = await this.packs(this.countriesOf(area), signal, area.kind === 'near' || area.kind === 'box' ? area.at : null);
    const jobs: Job[] = [];
    let inside: (p: AtlasPlace, cc: string) => boolean = () => true;
    for (const k of packs) for (const layer of layers) {
      if (area.kind === 'near') {
        const max = area.max ?? 60000;
        for (const c of await k.file.cellsIn(layer, boxAround(area.at, max), signal)) jobs.push({ k, layer, i: c.i, d: c.d, n: c.n });
        inside = (p) => dist(area.at, p.at) <= max;
      } else if (area.kind === 'route') {
        const seen = new Map<number, number>();
        for (let d = area.from; d <= area.to; d += 2500) for (const c of await k.file.cellsIn(layer, boxAround(area.line.at(d).p, area.width + 1300), signal)) if (!seen.has(c.i)) seen.set(c.i, d - area.from);
        for (const [i, d] of seen) jobs.push({ k, layer, i, d, n: 0 });
      } else {
        const dir = await k.file.dir(signal), box = area.kind === 'box' ? area.box : area.kind === 'country' ? dir.bbox : area.kind === 'muni' ? area.muni.box : area.box;
        // Desde el punto de referencia hacia fuera, como en «cerca»
        for (const c of await k.file.cellsIn(layer, box, signal)) { const b = dir.layers[layer]!.box, x = Math.min(Math.max(area.at[0], b[c.i * 4] / 1e4), b[c.i * 4 + 2] / 1e4), y = Math.min(Math.max(area.at[1], b[c.i * 4 + 1] / 1e4), b[c.i * 4 + 3] / 1e4); jobs.push({ k, layer, i: c.i, d: dist(area.at, [x, y]), n: c.n }); }
        if (area.kind === 'box') inside = (p) => p.at[0] >= box[0] && p.at[0] <= box[2] && p.at[1] >= box[1] && p.at[1] <= box[3];
        else if (area.kind === 'muni') inside = (p) => p.muni === area.muni.id;
        else if (area.kind === 'region') { const ids = new Set(area.munis.map((m) => m.id)); inside = (p) => p.muni !== undefined && ids.has(p.muni); }
      }
    }
    return { finder: new Finder(test, inside, jobs), missing };
  }

  async munis(cc: string, signal?: AbortSignal): Promise<AtlasMuni[]> {
    const { packs: [k] } = await this.packs([cc], signal);
    return k ? (await k.file.munis(signal)).map((m: MuniRow) => ({ cc, ...m })) : [];
  }
  /**
   * Municipio de un punto: el que tienen los lugares de alrededor (cada uno sabe el suyo por el contorno
   * oficial, calculado al generar el paquete).
   */
  async muniAt(at: LngLat, signal?: AbortSignal): Promise<AtlasMuni | null> {
    const { packs } = await this.packs(countriesAround(at, 3000), signal, at);
    let best: { id: number; cc: string; k: Pack; w: number } | null = null;
    for (const k of packs) {
      const near: { p: AtlasPlace; d: number }[] = [];
      for (const layer of ['poblaciones', 'servicios', 'comida', 'tiendas'] as Layer[]) {
        for (const c of k.file.nearest(await k.file.cellsIn(layer, boxAround(at, 6000), signal), 2, () => layer)) for (const p of await k.file.cells(layer, [c.i], signal)) if (p.muni) { const d = dist(at, p.at); if (d < 8000) near.push({ p, d }); }
        if (near.filter((x) => x.d < 1200).length >= 5) break;
      }
      near.sort((a, b) => a.d - b.d);
      const w = new Map<number, number>();
      for (const x of near.slice(0, 9)) w.set(x.p.muni!, (w.get(x.p.muni!) ?? 0) + 1 / (150 + x.d));
      for (const [id, v] of w) if (!best || v > best.w) best = { id, cc: k.cc, k, w: v };
    }
    if (!best) return null;
    const m = (await best.k.file.munis(signal)).find((x) => x.id === best!.id);
    return m ? { cc: best.cc, ...m } : null;
  }
  async muniNamed(name: string, cc: string, near: LngLat | null, signal?: AbortSignal): Promise<AtlasMuni | null> {
    const strip = (s: string) => fold(s).replace(/^(el|la|los|las|l|els|les|o|a|os|as) /, '');
    const w = strip(name), c = (l: AtlasMuni) => (near ? dist(near, [(l.box[0] + l.box[2]) / 2, (l.box[1] + l.box[3]) / 2]) : -l.n);
    const all = await this.munis(cc, signal);
    // «Vitoria-Gasteiz» o «Alacant / Alicante» valen por cualquiera de sus dos nombres
    const names = (m: AtlasMuni) => [m.name, m.alt ?? ''].flatMap((n) => (n ? [n, ...n.split(/\s*[/|]\s*|\s*-\s*/)] : [])).map(strip);
    return all.filter((m) => names(m).includes(w)).sort((a, b) => c(a) - c(b))[0] ?? null;
  }
  /** Todos los municipios de la misma provincia (o región) que uno. */
  async regionOf(m: AtlasMuni, signal?: AbortSignal): Promise<{ name: string; munis: AtlasMuni[]; box: BBox } | null> {
    if (!m.region) return null;
    const munis = (await this.munis(m.cc, signal)).filter((x) => x.region === m.region);
    const box: BBox = [180, 90, -180, -90];
    for (const x of munis) { box[0] = Math.min(box[0], x.box[0]); box[1] = Math.min(box[1], x.box[1]); box[2] = Math.max(box[2], x.box[2]); box[3] = Math.max(box[3], x.box[3]); }
    return munis.length ? { name: m.region, munis, box } : null;
  }

  /**
   * Por nombre. Mira el índice del país (donde esté) y, alrededor de `at`, las celdas de cerca: una palabra
   * muy común («farmacia») va recortada en el índice y lo cercano sale de las celdas.
   */
  async byName(q: Tokens, o: { ccs: string[]; at?: LngLat | null; radius?: number; signal?: AbortSignal; limit?: number; layers?: Layer[]; /** aunque alguien se llame justo así, mirar también lo que se escribe casi igual */ slip?: boolean; /** nada lleva todas las palabras: también vale lo que lleve alguna y nada que no se haya pedido */ loose?: boolean }): Promise<{ places: Place[]; missing: string[] }> {
    const { packs, missing } = await this.packs(o.ccs, o.signal, o.at), out: { mk: () => Place; s: number }[] = [], got = new Set<string>();
    await Promise.all(packs.map(async (k) => {
      const words = q.key.filter((w) => !/^\d+$/.test(w)), typed = q.key.some(isTypeWord), seen = new Set<string>();
      let whole = false;
      const add = (name: string, alt: string | undefined, extra: string, mk: () => Place, at: LngLat, imp: number, state: string) => {
        let m = match(q, name, extra);
        if (alt) for (const a of alt.split('|')) { const x = match(q, a, extra); if (x.score > m.score + 0.01) m = x; }
        for (const w of m.hit) seen.add(w);
        // «Edgware station»: la estación se llama «Edgware» a secas, y cien negocios de Edgware Road la tapaban
        // (con alguna palabra de más ya no puede ser: ni se mira de qué tipo es, que «Farmacia Gran» son siete mil)
        if (typed && !m.exact && m.inName && !m.spare.length && typedAs(q, name, mk().kind ?? '')) m = { ...m, score: Math.max(m.score, 0.97), complete: true };
        // De algo conocido vale con la mitad de su nombre: «Casa, talleres y museo Plantin» es el Museo Plantin-Moretus
        if (m.score < 0.5 && !(o.loose && m.hit.length && (m.spare.every(isTypeWord) || (imp >= 0.35 && m.spare.length < m.hit.length + 1 && m.hit.some((w) => !isTypeWord(w)))))) return;
        if (m.complete && state !== 'cerrado') whole = true;
        const d = o.at ? dist(o.at, at) : 0;
        const s = m.score * 4 + (m.exact ? 1.2 : 0) + (m.complete ? 1 : 0) + imp * 2 + (o.at ? 1.4 / (1 + d / 20000) + 0.5 / (1 + d / 150000) : 0) - (state === 'cerrado' ? 1.2 : 0);
        // La ficha se monta al final, y solo la de los primeros
        out.push({ mk, s });
      };
      const rows = (l: NameRow[]) => {
        for (const x of l) {
          const key = `${k.cc}:${x.layer}:${x.cell}:${x.i}`;
          if (got.has(key)) continue;
          got.add(key);
          add(x.name, x.alt, x.town, () => fromRow(x, k.cc, k.ver), x.at, x.imp, x.state);
        }
      };
      // Por la palabra más rara. Si nada lleva todas, esa palabra puede no estar en el nombre registrado («Karting GP de
      // León» consta como «Indoor Kart León»): se sigue con la siguiente
      let left = words.length ? [...words, ...words.flatMap((w) => pairOf(w) ?? [])] : q.key, complete = true;
      for (let n = 0, few = false; n < 3 && left.length && (!whole || (few && n < 2)); n++) {
        const r = await k.file.byName(left, { fuzzy: true, deep: o.loose, open: q.open, signal: o.signal });
        if (!n) complete = r.complete;
        // Una palabra que casi nadie lleva en el nombre puede ser una errata que también tiene alguna ficha («Sagrada Famila»)
        few = r.rows.length < 60;
        rows(r.rows);
        if (!r.word) break;
        const w = r.word;
        left = left.filter((x) => x !== w);
        // En su trozo del índice hay muchos nombres y ninguno la lleva: «Aabntos» cae junto a «Aabenraa», y no junto a «Abantos»
        if ((o.slip || (!whole && !seen.has(w))) && w.length >= 5) rows((await k.file.byName([w], { fuzzy: true, slip: true, signal: o.signal })).rows);
      }
      const look = async (layer: Layer, i: number) => (await k.file.cells(layer, [i], o.signal)).forEach((p, j) => {
        const key = `${k.cc}:${layer}:${i}:${j}`;
        if (got.has(key) || !p.name) return;
        got.add(key);
        add(p.name, p.alt, `${p.town ?? ''} ${p.addr ?? ''} ${p.brand ?? ''}`, () => toPlace(p, k.cc, k.ver, [layer, i, j]), p.at, p.imp ?? 0, p.state);
      });
      if (!complete && words.length > 1) {
        // Todas sus palabras son corrientes («Pizzeria da Michele»): las celdas donde hay alguno que las lleva juntas, de cerca a lejos
        const dir = await k.file.dir(o.signal), far = (l: Layer, i: number) => { const b = dir.layers[l]!.box; return o.at ? dist(o.at, [Math.min(Math.max(o.at[0], b[i * 4] / 1e4), b[i * 4 + 2] / 1e4), Math.min(Math.max(o.at[1], b[i * 4 + 1] / 1e4), b[i * 4 + 3] / 1e4)]) : 0; };
        const cells = k.file.nearest((await k.file.pairCells(words, o.signal)).map((c) => ({ ...c, d: far(c.layer, c.i) })).sort((a, b) => a.d - b.d), 8, (c) => c.layer);
        await Promise.all(cells.map((c) => look(c.layer, c.i)));
      }
      if (!complete && o.at) {
        // Todas las celdas a la vez: una detrás de otra eran veinticuatro viajes seguidos en «Farmacia Gran» o «Bar Manolo»
        const box = boxAround(o.at, o.radius ?? 12000);
        await Promise.all((o.layers ?? (['servicios', 'comida', 'tiendas', 'turismo', 'alojamiento', 'empresas'] as Layer[])).map(async (layer) => {
          await Promise.all(k.file.nearest(await k.file.cellsIn(layer, box, o.signal), 2, () => layer).map((c) => look(layer, c.i)));
        }));
      }
    }));
    out.sort((a, b) => b.s - a.s);
    return { places: out.slice(0, o.limit ?? 40).map((x) => x.mk()), missing };
  }

  /**
   * Lo que se llama casi así alrededor de un punto, aunque la errata esté al principio de la palabra: el índice de nombres va por sus
   * primeras letras y ahí no lo encuentra. Se leen los trozos del mapa de lo más cercano, que casi siempre ya están guardados.
   */
  async like(q: Tokens, at: LngLat, o: { radius?: number; cells?: number; signal?: AbortSignal } = {}): Promise<Place[]> {
    const radius = o.radius ?? 9000, { packs } = await this.packs(countriesAround(at, radius), o.signal, at), out: { p: Place; s: number }[] = [];
    const t: Tokens = { ...q, open: undefined }, want = q.key.filter((w) => w.length >= 3), seek = want.length ? want : q.key, all = seek.join('').length;
    if (!all) return [];
    // Cuáles son: primero comer, comprar y servicios; de lo demás, lo de al lado
    const share: [Layer, number][] = [['comida', 0.27], ['tiendas', 0.27], ['servicios', 0.22], ['alojamiento', 0.08], ['turismo', 0.08], ['empresas', 0.08]], budget = o.cells ?? 26;
    await Promise.all(packs.flatMap((k) => share.map(async ([layer, part]) => {
      const cells = (await k.file.cellsIn(layer, boxAround(at, radius), o.signal)).slice(0, Math.max(1, Math.round(budget * part)));
      await Promise.all(cells.map(async ({ i }) => (await k.file.cells(layer, [i], o.signal)).forEach((p, j) => {
        if (!p.name || p.state === 'cerrado' || !mayBe(seek, p.name, all)) return;
        const d = dist(at, p.at);
        if (d > radius) return;
        const m = match(t, p.name, `${p.town ?? ''} ${p.addr ?? ''} ${p.brand ?? ''}`), n = p.alt ? p.alt.split('|').map((a) => match(t, a)).reduce((a, b) => (b.score > a.score ? b : a), m) : m;
        if (n.score < 0.6 || n.lost.length || !n.hit.length && n.score < 0.65) return;
        out.push({ p: toPlace(p, k.cc, k.ver, [layer, i, j]), s: n.score * 4 - n.spare.length * 0.25 + 0.8 / (1 + d / 3000) });
      })));
    })));
    return out.sort((a, b) => b.s - a.s).slice(0, 12).map((x) => x.p);
  }

  /** Ficha completa de un resultado del índice de nombres. */
  async full(p: Place, signal?: AbortSignal): Promise<Place | null> {
    const l = p.live;
    if (!l?.ref) return null;
    const { packs: [k] } = await this.packs([l.cc], signal);
    if (!k || k.ver !== l.ver) return null;
    const x = await k.file.place(l.ref[0] as Layer, l.ref[1], l.ref[2], signal);
    return x?.id && dist(x.at, p.at) < 60 ? { ...toPlace(x, k.cc, k.ver, l.ref as [Layer, number, number]), ...(p.quality ? { quality: p.quality } : {}), ...(p.local ? { name: p.name, local: p.local } : {}) } : null;
  }
  /** El lugar con ese nombre en ese punto (al tocar un símbolo del mapa). */
  async at(name: string, at: LngLat, layers: Layer[], signal?: AbortSignal): Promise<Place | null> {
    const { packs } = await this.packs(countriesAround(at, 500), signal, at), want = fold(name);
    let best: { p: Place; s: number } | null = null;
    for (const k of packs) await Promise.all(layers.map(async (layer) => {
      for (const c of k.file.nearest(await k.file.cellsIn(layer, boxAround(at, 200), signal), 4, () => layer)) (await k.file.cells(layer, [c.i], signal)).forEach((p, i) => {
        const d = dist(at, p.at);
        if (d > 250) return;
        const n = fold(p.name), alt = (p.alt ?? '').split('|').some((x) => fold(x) === want), s = (n === want ? 3 : alt ? 2.5 : want && n && (n.includes(want) || want.includes(n)) ? 1.5 : 0) - d / 150;
        if (s > 0.8 && (!best || s > best.s)) best = { p: toPlace(p, k.cc, k.ver, [layer, c.i, i]), s };
      });
    }));
    return (best as { p: Place } | null)?.p ?? null;
  }
}

const mask = (s: string) => { let m = 0; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i) - 97; if (c >= 0 && c < 26) m |= 1 << c; } return m; };
const bits = (n: number) => { let c = 0; for (; n; n &= n - 1) c++; return c; };
/** Descarta sin comparar los nombres a los que les faltan más letras de las que explica una errata. */
function mayBe(words: string[], name: string, all: number): boolean {
  const n = bare(name);
  // En otra escritura no hay letras que contar
  if (/[^\x00-\x7fñ]/.test(n)) return true;
  return n.length >= all - 4 && bits(mask(words.join('')) & ~mask(n)) <= Math.min(3, 1 + words.length);
}
