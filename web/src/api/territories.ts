/**
 * Todos los países y territorios del mundo, para encontrarlos se llamen como se llamen: el nombre de allí, el internacional y el de medio centenar de
 * idiomas los pone el propio teléfono (Intl), sin llevarlos en la aplicación.
 */
import { fold } from '../search/text.ts';
import type { LngLat } from '../util/geo.ts';
import { lang } from '../i18n/index.ts';
import { countryAbroad, countryCodes, countryName } from './world.ts';

/**
 * Los que no tienen una lista de mapas a su nombre. Unos van dentro de la de otro país (Åland, el Vaticano, Svalbard) y de otros no se ha generado
 * la cartografía (Bonaire, la Antártida): cuál de las dos cosas se mira en el momento, por un punto suyo, y así cambia solo cuando se publican.
 */
export const OTHERS: [cc: string, continent: string, at: LngLat][] = [
  ['AX', 'Europa', [19.94, 60.1]], ['VA', 'Europa', [12.453, 41.903]], ['SJ', 'Europa', [15.63, 78.22]], ['EH', 'África', [-13.2, 27.15]],
  ['CX', 'Oceanía', [105.68, -10.42]], ['CC', 'Oceanía', [96.83, -12.19]], ['NF', 'Oceanía', [167.95, -29.05]], ['UM', 'Oceanía', [-177.38, 28.2]],
  ['BQ', 'América Central y Caribe', [-68.27, 12.15]], ['IO', 'Asia', [72.41, -7.31]], ['GS', 'Antártida', [-36.5, -54.28]], ['TF', 'Antártida', [70.22, -49.35]],
  ['HM', 'Antártida', [73.5, -53.1]], ['BV', 'Antártida', [3.35, -54.42]], ['AQ', 'Antártida', [166.67, -77.85]],
];
/** Cómo los llama la gente y no la lista oficial. */
const ALSO: Record<string, string> = {
  BQ: 'Bonaire|Saba|San Eustaquio|Sint Eustatius', CI: 'Costa de Marfil|Ivory Coast', GB: 'Inglaterra|Escocia|Gales|Gran Bretaña|England|Scotland|Wales|Great Britain', NL: 'Holanda|Holland', MM: 'Birmania|Burma', CZ: 'República Checa|Czech Republic',
  SZ: 'Suazilandia|Swaziland', US: 'EEUU|USA|Estados Unidos de América', AE: 'Dubái|Abu Dabi|Dubai|Abu Dhabi', TR: 'Turkey', MK: 'Macedonia', CV: 'Cabo Verde|Cape Verde', TL: 'Timor Oriental|East Timor', CD: 'Congo Kinshasa|Zaire', CG: 'Congo Brazzaville', KR: 'Corea', PS: 'Palestina|Gaza|Cisjordania', VA: 'Vaticano|Santa Sede',
  SJ: 'Svalbard|Jan Mayen|Spitsbergen', IO: 'Diego García|Chagos', TF: 'Kerguelen', GS: 'Georgia del Sur', UM: 'Midway|Wake', SH: 'Santa Helena|Ascensión|Tristán de Acuña', FM: 'Micronesia', FK: 'Malvinas|Falkland',
};
const LOCALES = 'es en fr de it pt ca gl eu nl pl cs sk hu ro bg hr sr sl el tr ru uk lt lv et fi sv da nb is ga ar he fa ur hi bn zh-Hans zh-Hant ja ko th vi id ms sw af'.split(' ');
const namesIn = (l: string) => { try { const d = new Intl.DisplayNames([l], { type: 'region', fallback: 'none' }); return (cc: string) => { try { return d.of(cc) ?? ''; } catch { return ''; } }; } catch { return () => ''; } };
let own: ((cc: string) => string) | null = null;
/** El nombre de un territorio en el idioma de la aplicación. */
export const landName = (cc: string): string => { const n = countryName(cc); return n !== cc ? n : (own ??= namesIn(lang))(cc) || cc; };
/** El de allí: Deutschland, 日本, Ελλάδα. */
export function localName(cc: string): string { try { return namesIn(new Intl.Locale(`und-${cc}`).maximize().language)(cc); } catch { return ''; } }

let all: Promise<Map<string, Set<string>>> | null = null;
/** Se hace la primera vez que se busca, a ratos: son doce mil nombres. */
const index = () => (all ??= (async () => {
  const codes = [...new Set([...countryCodes(), ...OTHERS.map(([cc]) => cc)])], m = new Map(codes.map((cc) => [cc, new Set([landName(cc), localName(cc), ...(ALSO[cc]?.split('|') ?? [])].map(fold))]));
  let t = performance.now();
  for (const l of LOCALES) {
    const of = namesIn(l);
    for (const cc of codes) { const n = of(cc); if (n) m.get(cc)!.add(fold(n)); }
    if (performance.now() - t > 8) { await new Promise((ok) => setTimeout(ok)); t = performance.now(); }
  }
  return m;
})());
/** Los que se llaman así, o empiezan así, en cualquier idioma; primero los que coinciden enteros. */
export async function territoriesCalled(text: string): Promise<string[]> {
  const f = fold(text), exact = countryAbroad(text), out: { cc: string; w: number }[] = [];
  if (f.length < 2 && !/[^\x00-\u024f]/.test(text)) return [];
  for (const [cc, names] of await index()) {
    let w = cc === exact ? 0 : 9;
    for (const n of names) if (n) w = Math.min(w, n === f ? 0 : n.startsWith(f) ? 1 : f.length > 2 && n.includes(` ${f}`) ? 2 : 9);
    // Lo que se escribe suele ser en el idioma de uno: a igualdad, antes el que se llama así aquí
    if (w < 9) out.push({ cc, w: w * 2 + (fold(landName(cc)).startsWith(f) ? 0 : 1) });
  }
  return out.sort((a, b) => a.w - b.w || landName(a.cc).length - landName(b.cc).length).map((x) => x.cc);
}
