/**
 * Nomenclátor de la app: 47.000 poblaciones (las de 15.000 habitantes o más de todo el mundo y todos los
 * municipios de España; Wikidata, CC0, y las que allí faltaban, de los paquetes de lugares, ODbL). Reconoce sin red «… de Córdoba», «Burger King Astorga» u «hoteles en
 * Lisboa», y sirve para proponer otro municipio u otro país al escribir.
 */
import { countryAbroad, countryAt, countryBox, countryName, countryNamed } from '../api/world.ts';
import { lang, maybe } from '../i18n/index.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { callRegions, inRegion, regionNamed, WorldRegions as Regions, type RawRegions, type Region, type WorldRegions } from './regions.ts';
import { slug } from '../i18n/kinds.ts';
import { bare, edits, fold, STOP } from './text.ts';
import { learnTongues, tonguesReady } from './tongues.ts';

/** Cómo se llaman en el idioma de la interfaz las ciudades y las regiones que allí se dicen de otra forma: sitios/<idioma>.json (tools/mundo/empaqueta_nombres.ts). */
export interface LocalNames { c: Record<string, string>; r: Record<string, string> }
/** Ese nombre, delante de los de siempre: «London», y «Londres» sigue valiendo para buscarla. */
export function called(raw: { n: string[] }, l: Record<string, string> | undefined): void { for (const i in l) if (raw.n[+i]) raw.n[+i] = [l[i], ...raw.n[+i].split('|').filter((x) => x !== l[i])].join('|'); }
/** Las comunidades, provincias e islas de España, que van aparte (regions.ts): como la región de ese nombre o como su capital; cuatro no son ni lo uno ni lo otro. */
export function callSpain(towns: Raw, regions: RawRegions | null, l: LocalNames): void {
  const by = new Map<string, string>(), add = (raw: { n: string[] }, cc: string[], names: Record<string, string> | undefined, tidy = (s: string) => s) => { for (const i in names) if (cc[+i] === 'ES') for (const n of raw.n[+i].split('|')) if (!by.has(fold(n))) by.set(fold(n), tidy(names[i])); };
  if (regions) add(regions, regions.c.split(' '), l.r);
  add(towns, towns.c.split(' '), l.c, (s) => s.replace(/ de la Plana$/, ''));
  callRegions((name, keys) => maybe(`region.${slug(name)}`) ?? by.get(fold(name)) ?? keys.map((k) => by.get(k)).find(Boolean));
}
/** El fichero con esos nombres, o nada si la interfaz va en español. */
export const LOCAL_NAMES = lang === 'es' ? '' : `sitios/${lang.split('-')[0]}.json`;

interface Raw { n: string[]; x: number[]; y: number[]; c: string; p: number[]; l: number[] }
export interface Town { name: string; at: LngLat; cc: string; /** habitantes */ pop: number; /** en cuántas Wikipedias está */ links: number; /** otros nombres: Donostia, Napoli */ alt?: string[]; /** no es una población, sino una región o un país entero: «Springfield, Illinois», «León, México» */ whole?: Region; /** se ha dicho solo la primera parte de su nombre: «Pozuelo» */ short?: boolean }
export interface Tail { town: Town; /** lo buscado sin la población */ head: string; /** con «de» o «en» delante */ prep: boolean; country?: string }

const squash = (s: string) => bare(s).replace(/[^a-z0-9ñ|\n]+/g, ' ');
const ARTICLES = ['', 'la ', 'el ', 'los ', 'las ', 'a ', 'o ', 'l '];

/** Palabras por las que empiezan muchos nombres y que solas no son el de ninguna: «Puerto» no es Puerto de la Cruz. */
const NOUN = new Set('puerto villa pueblo campo casa casas castro costa real rio sierra pena fuente fuentes banos cabeza santo santa nuestra nueva nuevo gran alto alta barrio plaza parque centro estacion mercado torre torres castillo puente playa monte montes isla islas valle lago cueva cuevas hospital iglesia colegio museo palacio teatro estadio molino molinos huerta huertas camino carretera calle avenida paseo venta ventas cabo punta bahia'.split(' '));
/** Lo que va detrás es el nombre de un santo, y no una ciudad. */
const SAINT = /^(san|santa|santo|sant|sao|saint|sainte|sankt|sveti|sveta|ste?)$/;
export class Gazetteer {
  private r: Raw;
  private cc: string[];
  private text: string;
  private start: Int32Array;
  readonly regions: WorldRegions | null;
  constructor(r: Raw, regions: WorldRegions | null = null, text = '\n|' + squash(r.n.join('|\n|')) + '|') {
    this.r = r; this.regions = regions;
    this.cc = r.c.split(' ');
    // Un solo texto normalizado: buscar un nombre es un indexOf, sin montar un índice de 80.000 claves
    this.text = text;
    this.start = new Int32Array(r.n.length);
    let at = 0;
    for (let i = 0; i < r.n.length; i++) { this.start[i] = at; at = this.text.indexOf('\n', at + 1); }
  }
  /** Lo mismo, a trozos: preparar 47.000 nombres de una vez para la pantalla un momento en un teléfono modesto. */
  static async build(r: Raw, regions: WorldRegions | null): Promise<Gazetteer> {
    const parts: string[] = [];
    for (let i = 0; i < r.n.length; i += 4000) { parts.push(squash(r.n.slice(i, i + 4000).join('|\n|'))); await new Promise((ok) => setTimeout(ok)); }
    return new Gazetteer(r, regions, '\n|' + parts.join('|\n|') + '|');
  }
  private row(pos: number): number {
    let a = 0, b = this.start.length - 1;
    while (a < b) { const m = (a + b + 1) >> 1; if (this.start[m] <= pos) a = m; else b = m - 1; }
    return a;
  }
  get size() { return this.r.n.length; }
  town(i: number): Town {
    const [name, ...alt] = this.r.n[i].split('|');
    return { name, ...(alt.length ? { alt } : {}), at: [this.r.x[i] / 1000, this.r.y[i] / 1000], cc: this.cc[i], pop: this.r.p[i] * 1000, links: this.r.l[i] };
  }
  /** Poblaciones de un país dentro de un recuadro. */
  within(cc: string, b: [number, number, number, number]): Town[] {
    const out: Town[] = [];
    for (let i = 0; i < this.cc.length; i++) if (this.cc[i] === cc && this.r.x[i] >= b[0] * 1000 && this.r.x[i] <= b[2] * 1000 && this.r.y[i] >= b[1] * 1000 && this.r.y[i] <= b[3] * 1000) out.push(this.town(i));
    return out;
  }
  /**
   * Dónde empieza cada nombre, repartidos por sus cuatro primeras letras: buscar uno mira unas decenas, y no los 1,7 MB. Interpretar lo escrito en
   * cualquier idioma pregunta por cientos de trozos. Se hace una vez, la primera que hace falta (dos pasadas al texto).
   */
  private index: { from: Uint32Array; at: Uint32Array } | null = null;
  private heads() {
    if (this.index) return this.index;
    const t = this.text, from = new Uint32Array(65538); let n = 0;
    const key = (i: number) => ((((t.charCodeAt(i) * 31 + t.charCodeAt(i + 1)) * 31 + t.charCodeAt(i + 2)) * 31 + t.charCodeAt(i + 3)) & 0xffff);
    for (let i = t.indexOf('|'); i >= 0 && i + 4 < t.length; i = t.indexOf('|', i + 1)) if (t.charCodeAt(i + 1) !== 10) { from[key(i + 1) + 2]++; n++; }
    for (let i = 2; i < from.length; i++) from[i] += from[i - 1];
    const at = new Uint32Array(n);
    for (let i = t.indexOf('|'); i >= 0 && i + 4 < t.length; i = t.indexOf('|', i + 1)) if (t.charCodeAt(i + 1) !== 10) at[from[key(i + 1) + 1]++] = i + 1;
    return (this.index = { from, at });
  }
  /** Las filas con un nombre que empieza así («|león|», entero; «|leó», a medias), en el orden del fichero. */
  private scan(needle: string, max: number): number[] {
    const out = new Set<number>(), t = this.text;
    if (needle.length > 4) {
      const s = needle.slice(1), { from, at } = this.heads(), k = (((s.charCodeAt(0) * 31 + s.charCodeAt(1)) * 31 + s.charCodeAt(2)) * 31 + s.charCodeAt(3)) & 0xffff;
      for (let i = from[k]; i < from[k + 1] && out.size < max; i++) if (t.startsWith(s, at[i])) out.add(this.row(at[i]));
    } else for (let k = t.indexOf(needle); k >= 0 && out.size < max; k = t.indexOf(needle, k + 1)) out.add(this.row(k));
    return [...out];
  }
  /** Poblaciones que se llaman así (con o sin artículo). */
  named(name: string): Town[] {
    const w = fold(name).replace(/^(la|el|los|las) /, '');
    if (w.length < 2) return [];
    const ids = new Set(ARTICLES.flatMap((a) => this.scan(`|${a}${w}|`, 60)));
    return [...ids].map((i) => this.town(i));
  }
  /** Las que empiezan así, de más a menos conocidas (al escribir). */
  suggest(text: string, near: LngLat | null, max = 8): Town[] {
    const w = fold(text);
    if (w.length < 2) return [];
    const ids = new Set(['', 'la ', 'el ', 'los ', 'las '].flatMap((a) => this.scan(`|${a}${w}`, 400)));
    return [...ids].map((i) => this.town(i)).map((t) => ({ t, s: weight(t, near) + (fold(t.name) === w ? 2 : 0) })).sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.t);
  }
  /** Las ciudades de un país a las que casi nadie llama por su nombre entero: «Castellón» (de la Plana), «Jerez» (de la Frontera), «Talavera» (de la Reina). */
  private short(name: string, cc: string): Town[] {
    const w = fold(name).replace(/^(la|el|los|las) /, '');
    if (w.length < 4 || NOUN.has(w)) return [];
    const ids = new Set(ARTICLES.flatMap((a) => [' de ', ' del ', ' d '].flatMap((d) => this.scan(`|${a}${w}${d}`, 120))));
    return [...ids].filter((i) => this.cc[i] === cc && this.r.p[i] >= 20).map((i) => this.town(i));
  }
  /** La población más probable con ese nombre: la conocida, la grande o la de cerca; antes, la del país de quien busca. */
  best(name: string, near: LngLat | null, cc?: string | null): Town | null {
    const home = cc ?? (near ? countryAt(near) : null), w = (t: Town) => weight(t, near) + (t.cc === home ? 1 : 0), top = (l: Town[]) => l.sort((a, b) => w(b) - w(a))[0] ?? null;
    const a = top(this.named(name).filter((t) => !cc || t.cc === cc)), s = home ? top(this.short(name, home)) : null;
    // …salvo que haya otra que se llama justo así y no sea un pueblo a su lado: San Sebastián no es San Sebastián de los Reyes
    return s && (!a || (w(s) > w(a) && (a.cc !== home || s.pop > 6 * a.pop))) ? { ...s, short: true } : a;
  }
  /**
   * «Krakowie», «Praze», «Helsingissä», «Vilniuje»: en muchas lenguas el nombre de una ciudad cambia de final dentro de la frase. La ciudad conocida que
   * empieza igual y solo se distingue en las últimas `cut` letras. `home`: el país donde valen también las pequeñas; con `min` 0, solo las de allí.
   */
  bent(f: string, cut: number, home: string, min: number): Town | null {
    const head = f.slice(0, f.length - cut), n = head.length; if (n < 3) return null;
    // Con pocas letras seguras, solo una ciudad del propio país: «Turussa» es Turku en Finlandia
    // (y de fuera, con menos de siete, el nombre entero y una terminación o una muy conocida: «Hotel Central» no está en Centro, un barrio de Madrid, ni «Park Royal» en Royan)
    const great = (t: Town) => t.links >= 150 || t.pop >= 1e6, big = (t: Town, g: string) => (n >= min ? (t.links >= 80 || (t.pop >= 100000 && t.links >= 60)) && (n >= 7 || g === head || great(t)) : min === 4 && t.pop >= 1e6 && t.links >= 150);
    const ok = this.scan(`|${head}`, 300).map((i) => this.town(i)).filter((t) => (t.cc === home ? t.pop >= 20000 : !!min) && [t.name, ...(t.alt ?? [])].some((x) => { const g = fold(x); return g.startsWith(head) && g.length - n <= (n < 5 ? 2 : 3) && !g.slice(n).includes(' ') && (t.cc === home || big(t, g)); }));
    return ok.sort((a, b) => +(b.cc === home) - +(a.cc === home) || weight(b, null) - weight(a, null))[0] ?? null;
  }
  /** «Granada» es antes la ciudad de aquí que el país del Caribe. */
  private known(name: string, home: string, country: string): boolean {
    return country !== home && this.named(name).some((t) => t.cc === home && t.pop >= 20000);
  }
  /**
   * ¿Acaba lo escrito en una población? Se prueba de más a menos palabras: «restaurante San Andrés del
   * Rabanedo», «hoteles en Nueva York», «museo Oporto Portugal». Sin preposición se exige que sea conocida o de cerca.
   */
  tail(text: string, near: LngLat | null, nearCc?: string | null): Tail | null {
    const parts = [...text.trim().matchAll(/[^\s,;()]+/g)], words = parts.map((m) => m[0]);
    /** ¿Hay una coma o un paréntesis justo antes de las `n` últimas? */
    const cut = (n: number) => { const a = parts[words.length - n - 1], b = parts[words.length - n]; return !!a && !!b && /[,;(]/.test(text.trim().slice(a.index! + a[0].length, b.index)); };
    // «Santiago de Compostela» o «Mansilla de las Mulas» son la población entera, no algo «de» otra
    if (words.length > 1 && this.named(text).length) return null;
    let country: string | undefined, whole: Region | undefined;
    // «… (España)», «… Portugal»
    // (con una sola palabra delante, si hay una coma o es una población de allí: «León, México», pero no «Restaurante México»)
    for (const n of [3, 2, 1]) if (words.length > n) { const last = words.slice(-n).join(' '), c = countryNamed(last) ?? (cut(n) || this.named(words.slice(0, -n).join(' ')).length ? countryAbroad(last) : null); if (c && !this.known(words.slice(-n).join(' '), nearCc ?? 'ES', c) && (words.length > n + 1 || (cut(n) && !this.named(words.slice(-n).join(' ')).some((t) => t.cc === (nearCc ?? 'ES'))) || this.named(words[0]).some((t) => t.cc === c))) { country = c; words.splice(-n, n); while (words.length > 1 && /^(de|en|del)$/i.test(words[words.length - 1])) words.pop(); break; } }
    const r = this.region(words, cut, country, nearCc ?? 'ES');
    if (r) { whole = r.region; country = whole.cc; words.splice(r.from); }
    else if (country) { const box = countryBox(country); if (box) whole = { name: countryName(country), cc: country, box }; }
    // «Springfield, Illinois», «León, México», «Lion Crep, Francia»: el sitio es toda la región o todo el país
    const all = (): Tail | null => (whole && fold(words.join('')).length >= 2 ? { town: { name: whole.name, at: whole.box ? [(whole.box[0] + whole.box[2]) / 2, (whole.box[1] + whole.box[3]) / 2] : near ?? [0, 0], cc: whole.cc, pop: 1e6, links: 100, whole }, head: words.join(' '), prep: true, country: whole.cc } : null);
    if (whole && this.named(words.join(' ')).some((t) => t.cc === whole!.cc && (!r || inRegion(r.region, t.at)))) return all();
    for (let n = Math.min(5, words.length - 1); n >= 1; n--) {
      const tail = words.slice(-n), first = fold(tail[0]);
      if (STOP.has(first) && !/^(la|el|los|las)$/.test(first)) continue;
      const name = tail.join(' '), before = words.slice(0, -n), prep = /^(en|de|del)$/i.test(before[before.length - 1] ?? '');
      const head = (prep ? before.slice(0, -1) : before).join(' ').replace(/[,;]+$/, '');
      if (fold(head).replace(/[^a-z0-9ñ]/g, '').length < 2) continue;
      // «Catedral de Santa Sofía» no es una catedral de Sofía
      if (!prep && SAINT.test(fold(before[before.length - 1] ?? ''))) continue;
      const town = r ? this.named(name).filter((t) => t.cc === country && inRegion(r.region, t.at)).sort((a, b) => weight(b, near) - weight(a, near))[0] : this.best(name, near, country);
      if (!town) continue;
      // «Restaurante México» no es uno de México, un pueblo de Filipinas
      const land = country ? null : countryNamed(name);
      if (land && land !== town.cc && town.cc !== (nearCc ?? 'ES')) continue;
      const home = town.cc === (nearCc ?? 'ES');
      // Un pueblo pequeño y lejano que se llama como una palabra corriente («Campo», «Mora») no es una pista
      if (!prep && !country && (home ? town.pop < 2000 && town.links < 45 : town.pop < 100000 && town.links < 70)) continue;
      if (prep && !country && !home && town.pop < 50000 && town.links < 50) continue;
      return { town, head, prep, ...(country ? { country } : {}) };
    }
    return all();
  }
  /**
   * ¿Acaban esas palabras en una región? Casi todas se llaman como otra cosa («Hotel Florida», «Bar Asturias»): vale si va tras una
   * coma o un «en», si delante hay una población de allí («Austin TX») o si es de aquí y no es también una población.
   */
  private region(words: string[], cut: (n: number) => boolean, cc: string | undefined, home: string): { region: Region; from: number } | null {
    for (let n = Math.min(4, words.length - 1); n >= 1; n--) {
      const phrase = words.slice(-n).join(' '), before = words.slice(0, -n), prep = /^(en|in|de|del|da|do|di)$/i.test(before[before.length - 1] ?? ''), rest = prep ? before.slice(0, -1) : before, comma = cut(n);
      if (!rest.length || (phrase.length <= 3 && !comma && !/^[A-Z]{2,3}$/.test(phrase))) continue;
      const own = home === 'ES' && (!cc || cc === 'ES') && phrase.length > 3 ? regionNamed(phrase) : null, l = [...(this.regions?.named(phrase, home, cc) ?? []), ...(own ? [own] : [])];
      if (!l.length) continue;
      // «Prosperidad Madrid» es la ciudad y uno de sus barrios; «Albany, New York», con la coma, el estado
      const town = this.named(phrase).some((t) => t.cc === home || t.pop >= 100000);
      if (!town || comma) for (const region of l) for (let k = Math.min(5, rest.length); k >= 1; k--) if (this.named(rest.slice(-k).join(' ')).some((t) => t.cc === region.cc && inRegion(region, t.at) && (comma || k === rest.length || t.pop >= 20000))) return { region, from: rest.length };
      // «Valsalobre, Cuenca»: si también es una población, se queda con ella, que ya se sabe que da nombre a su provincia
      if (town) continue;
      if (comma || /^(en|in)$/i.test(before[before.length - 1] ?? '') || l[0].cc === home) return { region: l[0], from: rest.length };
    }
    return null;
  }
  /** Otra con el mismo nombre que también podría ser la que se quiere decir, a más de 30 km. */
  other(t: Town, near: LngLat | null, home: string): Town | null {
    return this.named(t.name).filter((x) => dist(x.at, t.at) > 30000 && (x.cc === home || x.cc === t.cc || x.pop >= 200000)).sort((a, b) => weight(b, near) - weight(a, near)).filter((x) => weight(x, null) > 2.8)[0] ?? null;
  }
  /**
   * La población que se está terminando de escribir al final («Las Andaluzas Mad», «Sagrada Familia Barce»): solo una
   * de por aquí, porque tres letras empiezan muchas.
   */
  unfinished(text: string, near: LngLat | null): Tail | null {
    const words = text.trim().split(/[\s,;()]+/).filter(Boolean);
    if (!near) return null;
    for (let n = Math.min(3, words.length - 1); n >= 1; n--) {
      const w = fold(words.slice(-n).join(' ')), head = words.slice(0, -n).join(' ').replace(/[,;]+$/, '').replace(/\s+(de|en|del)$/i, '');
      if (w.replace(/ /g, '').length < 3 || fold(head).length < 3) continue;
      const t = this.suggest(w, near, 1)[0];
      if (t && fold(t.name) !== w && dist(t.at, near) < 60000) return { town: t, head, prep: false };
    }
    return null;
  }
  /** Poblaciones de un país que se llaman casi así, con una errata («Borx» → Borox). `big`: y las de cualquier otro con esos habitantes. */
  like(name: string, cc: string, ok: (at: LngLat) => boolean = () => true, big = Infinity): Town[] {
    const w = fold(name), out: Town[] = [];
    if (w.length < 4) return out;
    for (let i = 0; i < this.cc.length; i++) {
      if (this.cc[i] !== cc && this.r.p[i] * 1000 < big) continue;
      // Con cualquiera de sus nombres: «Llieda» es Lleida, que aquí se llama Lérida
      if (!this.r.n[i].split('|').some((t) => Math.abs(t.length - w.length) <= 1 && edits(fold(t), w, 1) <= 1)) continue;
      const x = this.town(i);
      if (ok(x.at)) out.push(x);
    }
    return out.sort((a, b) => +(b.cc === cc) - +(a.cc === cc) || b.pop - a.pop).slice(0, 5);
  }
  /** Ciudad más conocida de un país. */
  capital(cc: string): Town | null {
    let b = -1;
    for (let i = 0; i < this.cc.length; i++) if (this.cc[i] === cc && (b < 0 || this.r.l[i] * 1e6 + this.r.p[i] > this.r.l[b] * 1e6 + this.r.p[b])) b = i;
    return b < 0 ? null : this.town(b);
  }
  /**
   * La población en la que se está, para «en el centro»: la más cercana, pero en un distrito de Madrid, Madrid. Cuanto más grande, hasta más lejos llega
   * (León, cuatro kilómetros; Madrid, trece). Si no se está en ninguna, la que haya a menos de veinte.
   */
  mine(p: LngLat): Town | null {
    const k = Math.cos((p[1] * Math.PI) / 180); let b = -1, bd = Infinity, any = -1, ad = 20;
    for (let i = 0; i < this.start.length; i++) {
      const d = Math.hypot((this.r.x[i] / 1000 - p[0]) * k, this.r.y[i] / 1000 - p[1]) * 111.2; if (d > 30) continue;
      if (d < ad) { ad = d; any = i; }
      if (d < 2 + 0.19 * Math.sqrt(this.r.p[i]) && (this.r.l[i] >= 45 || d < 2) && (this.r.l[i] >= 45 ? d : d + 20) < bd) { bd = this.r.l[i] >= 45 ? d : d + 20; b = i; }
    }
    return b >= 0 ? this.town(b) : any >= 0 ? this.town(any) : null;
  }
  /** Población conocida más cercana a un punto. */
  nearest(p: LngLat, minPop = 0): Town | null {
    let b = -1, bd = Infinity;
    const k = Math.cos((p[1] * Math.PI) / 180);
    for (let i = 0; i < this.start.length; i++) { if (this.r.p[i] * 1000 < minPop) continue; const d = Math.hypot((this.r.x[i] / 1000 - p[0]) * k, this.r.y[i] / 1000 - p[1]); if (d < bd) { bd = d; b = i; } }
    return b < 0 ? null : this.town(b);
  }
}
/** Peso de una población: habitantes y fama, y mucho la cercanía o que esté en el mismo país. */
function weight(t: Town, near: LngLat | null): number {
  let s = Math.log10(t.pop + 500) * 0.8 + Math.min(2.5, t.links / 60);
  if (near) { const d = dist(near, t.at); s += 2.2 / (1 + d / 60000) + 1.6 / (1 + d / 600000); }
  return s;
}
export const townLabel = (t: Town) => `${t.name}, ${countryName(t.cc)}`;

let loading: Promise<Gazetteer | null> | null = null;
let ready: Gazetteer | null = null;
/** Se cargan la primera vez que se busca: las poblaciones y las regiones de todo el mundo, y cómo se piden las cosas en otros idiomas (1 MB dentro del APK). */
export function gazetteer(): Promise<Gazetteer | null> {
  const get = (f: string) => fetch(f).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  return (loading ??= Promise.all([get('ciudades.json'), get('regiones.json').catch(() => null), LOCAL_NAMES ? get(LOCAL_NAMES).catch(() => null) as Promise<LocalNames | null> : null, tonguesReady() ? '' : fetch('vocabulario.txt').then((x) => (x.ok ? x.text() : '')).catch(() => '')]).then(async ([j, r, l, words]) => { if (words) learnTongues(words); if (l) { callSpain(j, r, l); called(j, l.c); if (r) called(r, l.r); } return (ready = await Gazetteer.build(j, r ? new Regions(r) : null)); }).catch(() => { loading = null; return null; }));
}
export const gazetteerNow = () => ready;
