/**
 * Cómo se llaman las ciudades y las regiones en los demás idiomas: «Londra», «Mailand», «Creta» o «伦敦». Son cien mil nombres (public/nombres.json, de
 * tools/mundo/empaqueta_nombres.ts): solo se leen cuando con los de siempre no basta.
 */
import type { Gazetteer, Town } from './gazetteer.ts';
import type { Region } from './regions.ts';
import { fold } from './text.ts';

interface Raw { v: 1; para: [number, number]; c: { i: string; n: string }; r: { i: string; n: string } }
/** Un solo texto con una línea por sitio: buscar es un indexOf, sin montar un índice de cien mil claves. */
class Lines {
  private text: string;
  private ids: Int32Array;
  private start: Int32Array;
  constructor(j: Raw['c']) {
    const d = j.i.split(' '), n = d.length; this.ids = new Int32Array(n); this.start = new Int32Array(n);
    this.text = `\n|${j.n.replace(/\n/g, '|\n|')}|`;
    for (let k = 0, id = 0, at = 0; k < n; k++) { this.ids[k] = id += +d[k]; this.start[k] = at; at = this.text.indexOf('\n', at + 1); }
  }
  /** `rest`: cuántas letras más puede tener, y sin otra palabra detrás. */
  find(needle: string, max: number, rest = Infinity): number[] {
    const out = new Set<number>();
    for (let k = this.text.indexOf(needle); k >= 0 && out.size < max; k = this.text.indexOf(needle, k + 1)) {
      if (rest < Infinity) { const a = k + needle.length, e = this.text.indexOf('|', a); if (e - a > rest || this.text.slice(a, e).includes(' ')) continue; }
      let a = 0, b = this.start.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (this.start[m] <= k) a = m; else b = m - 1; }
      out.add(this.ids[a]);
    }
    return [...out];
  }
}
/** Lo que se escribe delante del nombre de una región: «Region of Tuscany», «provincia di Lucca». */
const TYPE = /^(?:region|regione|regiao|regio|provincia|provincie|provinz|province|state|estado|stato|etat|staat|land|departamento|departement|department|dipartimento|prefecture|prefectura|county|condado|comte|canton|kanton|oblast|voivodeship|governorate|municipality)(?: (?:of|de|di|von|del|della|do|da|du|des|d|van|la))* (?=\S{3})/;
export class OtherNames {
  private c: Lines;
  private r: Lines;
  readonly for: [number, number];
  constructor(j: Raw) { this.for = j.para; this.c = new Lines(j.c); this.r = new Lines(j.r); }
  /** Posiciones de lo que se llama así entero o, con `start`, empieza así (y, con `rest`, tiene como mucho esas letras más). */
  cities(text: string, start = false, max = 60, rest?: number) { const f = fold(text); return f.length < 2 ? [] : this.c.find(`|${f}${start ? '' : '|'}`, max, rest); }
  /** Las que empiezan por esas palabras enteras: «תל אביב» por «תל אביב יפו». */
  wider(text: string) { const f = fold(text); return f.length < 4 ? [] : this.c.find(`|${f} `, 40); }
  regions(text: string, start = false, max = 60) { const f = fold(text).replace(TYPE, ''); return f.length < 2 ? [] : this.r.find(`|${f}${start ? '' : '|'}`, max); }
}
let loading: Promise<OtherNames | null> | null = null;
export const otherNames = (get: () => Promise<Raw> = () => fetch('nombres.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))): Promise<OtherNames | null> =>
  (loading ??= get().then((j) => new OtherNames(j)).catch(() => { loading = null; return null; }));

/** Poblaciones y regiones que se llaman así, o empiezan así, en cualquier idioma: para elegirlas de una lista. */
export async function sitesCalled(g: Gazetteer, text: string, home: string, near: [number, number] | null, max = 6): Promise<{ towns: Town[]; regions: Region[] }> {
  const f = fold(text), towns = g.suggest(text, near, max), regions = f.length > 2 ? g.regions?.suggest(text, home, max) ?? [] : [];
  // Si lo de siempre ya da lo que se llama justo así, no hace falta mirar en otros idiomas
  if ((f.length < 3 && !/[^\x00-\u024f]/.test(text)) || towns.some((t) => fold(t.name) === f && t.pop > 100000)) return { towns, regions };
  const o = await otherNames();
  if (!o || o.for[0] !== g.size) return { towns, regions };
  for (const whole of [true, false]) {
    const c = o.cities(text, !whole, 40).map((i) => g.town(i)).sort((a, b) => b.links - a.links || b.pop - a.pop), r = g.regions ? o.regions(text, !whole, 40).map((i) => g.regions!.at(i)) : [];
    for (const t of c) if (!towns.some((x) => x.name === t.name && x.cc === t.cc)) whole ? towns.unshift(t) : towns.push(t);
    for (const x of r.sort((a, b) => +(b.cc === home) - +(a.cc === home))) if (!regions.some((y) => y.name === x.name && y.cc === x.cc)) whole ? regions.unshift(x) : regions.push(x);
  }
  return { towns: towns.slice(0, max), regions: regions.slice(0, max) };
}
