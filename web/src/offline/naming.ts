/**
 * Los mapas publicados llevan sus nombres en español («Baviera sur este», «Carreteras de España, Portugal…»). Aquí se dicen en el idioma de la
 * interfaz: los países, por su código; las regiones, como las llama el buscador, y los puntos cardinales, traducidos. El nombre de origen se
 * guarda al lado (es, rEs), que es con el que se reconoce una región pedida por su nombre.
 */
import { countryName } from '../api/world.ts';
import { lang, listAnd, maybe, msg } from '../i18n/index.ts';
import { slug } from '../i18n/kinds.ts';
import { gazetteer, type Gazetteer } from '../search/gazetteer.ts';
import { regionNamed } from '../search/regions.ts';
import type { CountryDetail, World, WorldNet, WorldZone } from './world.ts';

export const continentName = (k: string): string => maybe(`continente.${slug(k)}`) ?? k;

const SIDES = /(?: (?:norte|sur|este|oeste))+$/, ROUND = / y alrededores$/, ODD = /[^\x00-\u024f\u1e00-\u1eff\u2000-\u206f]/;
/** En español se quedan como vienen, salvo los que la fuente trae con otro alfabeto. */
const asIs = (n: string) => lang === 'es' && !ODD.test(n);
function one(n: string, cc: string, g: Gazetteer): string {
  const own = cc === 'ES' ? regionNamed(n) : null; if (own) return own.name;
  const r = g.regions?.named(n, cc, cc)[0]; if (r && !ODD.test(r.name)) return r.name;
  return g.named(n).find((t) => t.cc === cc)?.name ?? n;
}
/** «Provincia de Kabul y Provincia de Nangarhar y alrededores», «Escocia norte sur». */
export function zoneName(n: string, cc: string, g: Gazetteer | null, country: string): string {
  if (n === country) return countryName(cc);
  if (!g || asIs(n)) return n;
  let s = n, side = '', round = false;
  for (let i = 0; i < 2; i++) { const m = SIDES.exec(s); if (m) { side = m[0].trim() + (side ? ` ${side}` : ''); s = s.slice(0, m.index); } if (ROUND.test(s)) { round = true; s = s.replace(ROUND, ''); } }
  const whole = one(s, cc, g), parts = whole === s && s.includes(' y ') ? s.split(' y ').map((x) => one(x, cc, g)) : [whole];
  let out = listAnd(parts);
  if (round) out = msg('zona.y_alrededores', { sitio: out });
  return side ? msg('zona.parte', { sitio: out, lado: side.split(' ').map((x) => msg(`zona.${x}` as 'zona.norte')).join(' ') }) : out;
}
/** Una red entre países, por los más grandes de los que une. */
export function netName(n: Pick<WorldNet, 'n' | 'ccs'>, size: (cc: string) => number): string {
  if (lang === 'es') return n.n;
  const l = [...n.ccs].sort((a, b) => size(b) - size(a)), first = l.slice(0, l.length > 4 ? 3 : 4).map(countryName);
  return msg('zona.carreteras_de', { paises: listAnd(l.length > first.length ? [...first, msg('zona.y_mas', { n: l.length - first.length })] : first) });
}
export function worldHere(w: World): World {
  if (lang === 'es') return w;
  const t = new Map(w.paises.map((p) => [p.cc, p.t]));
  return { ...w, paises: w.paises.map((p) => ({ ...p, n: countryName(p.cc) })), redes: w.redes.map((n) => ({ ...n, n: netName(n, (cc) => t.get(cc) ?? 0) })) };
}
export async function detailHere(d: CountryDetail): Promise<CountryDetail> {
  if (d.zonas.every((z) => asIs(z.n) && asIs(z.r ?? ''))) return d;
  const g = await gazetteer().catch(() => null), name = (n: string) => zoneName(n, d.cc, g, d.n), own = countryName(d.cc);
  const zone = (z: WorldZone): WorldZone => ({ ...z, es: z.n, n: name(z.n), ...(z.r ? { rEs: z.r, r: name(z.r) } : {}) });
  return { ...d, n: own, zonas: d.zonas.map(zone), ...(d.red ? { red: { ...d.red, es: d.red.n, n: msg('zona.carreteras_de', { paises: own }) } } : {}) };
}
/** Algo ya descargado: el nombre que se le guardó puede ser de otro idioma. */
export function packName(r: { id: string; name: string; kind?: string; cc?: string; es?: string }, g: Gazetteer | null): string {
  const cc = r.cc ?? '', was = r.es ?? r.name;
  if (lang === 'es') return r.es && r.kind === 'zona' ? r.es : r.kind === 'lugares' && cc ? msg('mapas.lugares_de', { nombre: countryName(cc) }) : was;
  if (r.kind === 'lugares' && cc) return msg('mapas.lugares_de', { nombre: countryName(cc) });
  if (r.kind === 'red') return cc ? msg('zona.carreteras_de', { paises: countryName(cc) }) : r.name;
  return cc ? zoneName(was, cc, g, '') : r.name;
}
