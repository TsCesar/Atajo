/**
 * Sitios que no constan en ningún paquete. Se pregunta a fuentes que lo permiten sin cuenta ni coste y cuyos datos se pueden guardar
 * (Wikipedia, el registro de establecimientos de Francia y el de higiene alimentaria del Reino Unido), se comprueba lo que contestan
 * y se dice cuánto se puede fiar uno. Coincidir en el nombre no basta: tiene que haber un punto, estar en el país que toca, dentro de
 * la población escrita y, si no lo dice un registro oficial, que lo confirme otra fuente.
 *
 * No depende del teléfono: la red se inyecta, y así lo usa también el banco de pruebas. Lo que se guarda y lo que queda por confirmar
 * está en state/found.ts.
 */
import { countryAt } from '../api/world.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import type { Env, TailPlace } from './engine.ts';
import { fold, match, tokens } from './text.ts';

/** De dónde ha salido un sitio, con qué licencia y cuánto se puede fiar uno (0-1). `ok`: comprobado; si no, queda por confirmar. */
export interface Origin { src: 'wikipedia' | 'sirene' | 'fsa' | 'osm'; lic: string; ref: string; conf: number; ok: boolean; t: number }
export const LICENSE: Record<Origin['src'], string> = { wikipedia: 'CC BY-SA 4.0', sirene: 'Licence Ouverte 2.0', fsa: 'Open Government Licence 3.0', osm: 'ODbL 1.0' };

interface Raw { name: string; alt?: string[]; at: LngLat; cc: string | null; addr?: string; town?: string; kind: string; icon: string; src: Origin['src']; ref: string; wd?: string }

/** Idioma en el que escribir a Wikipedia para un país. */
const LANG: Record<string, string> = { FR: 'fr', BE: 'fr', CH: 'de', DE: 'de', AT: 'de', IT: 'it', PT: 'pt', BR: 'pt', NL: 'nl', PL: 'pl', CZ: 'cs', SE: 'sv', NO: 'no', DK: 'da', FI: 'fi', HU: 'hu', RO: 'ro', TR: 'tr', JP: 'ja', AD: 'ca' };
const SPANISH = new Set(['ES', 'MX', 'AR', 'CO', 'CL', 'PE', 'VE', 'EC', 'GT', 'CU', 'BO', 'DO', 'HN', 'PY', 'SV', 'NI', 'CR', 'PA', 'UY', 'PR', 'GQ']);
/** Lo que dice Wikipedia que es un punto → cómo se enseña. */
const WIKI_KIND: Record<string, [string, string]> = { city: ['Ciudad', 'city'], adm3rd: ['Municipio', 'town'], mountain: ['Cumbre', 'mountain'], airport: ['Aeropuerto', 'airport'], railwaystation: ['Estación de tren', 'rail'], waterbody: ['Lago', 'water'], river: ['Río', 'water'], isle: ['Isla', 'marker'], forest: ['Bosque', 'park'], edu: ['Centro educativo', 'school'] };

export function fromWikipedia(j: any, lang: string): Raw[] {
  const redirects = new Map<string, string[]>();
  for (const s of j?.query?.search ?? []) if (s.redirecttitle) redirects.set(s.title, [s.redirecttitle]);
  return (Object.values(j?.query?.pages ?? {}) as any[]).sort((a, b) => (a.index ?? 99) - (b.index ?? 99)).flatMap((p): Raw[] => {
    const c = (p.coordinates ?? []).find((x: any) => x.primary !== false) ?? p.coordinates?.[0];
    if (!p.title || !c || !Number.isFinite(c.lat) || !Number.isFinite(c.lon) || (c.globe && c.globe !== 'earth')) return [];
    // Lo del paréntesis solo distingue artículos: «Petra (Baleares)»
    const name = p.title.replace(/\s*\([^)]*\)$/, ''), [kind, icon] = WIKI_KIND[String(c.type ?? '').split('(')[0]] ?? ['Lugar de interés', 'attraction'], at: LngLat = [+c.lon, +c.lat];
    return [{ name, alt: redirects.get(p.title), at, cc: countryAt(at) ?? (c.country ? String(c.country).toUpperCase() : null), kind, icon, src: 'wikipedia', ref: `https://${lang}.wikipedia.org/?curid=${p.pageid}`, ...(p.pageprops?.wikibase_item ? { wd: p.pageprops.wikibase_item } : {}) }];
  });
}
const up = (s: string) => s.toLowerCase().replace(/(^|[\s'’(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
/** Sector de actividad de Francia (NAF) → tipo de sitio. */
const NAF: [RegExp, string, string][] = [[/^56\.1/, 'Restaurante', 'restaurant'], [/^56\.3/, 'Bar', 'bar'], [/^55\.1/, 'Hotel', 'lodging'], [/^55/, 'Alojamiento', 'lodging'], [/^47\.73/, 'Farmacia', 'pharmacy'], [/^47\.24|^10\.71/, 'Panadería', 'bakery'], [/^47\.11/, 'Supermercado', 'grocery'], [/^96\.02|^96\.2/, 'Peluquería', 'hairdresser'], [/^45\.2/, 'Taller', 'car-repair'], [/^47/, 'Tienda', 'shop'], [/^86/, 'Centro médico', 'doctor'], [/^93\.1/, 'Deporte', 'pitch'], [/^9[013]/, 'Ocio y cultura', 'attraction']];
export function fromSirene(j: any): Raw[] {
  return (j?.results ?? []).flatMap((r: any): Raw[] => {
    const l = r.matching_etablissements?.length ? r.matching_etablissements : r.siege ? [r.siege] : [];
    return l.flatMap((e: any): Raw[] => {
      const at: LngLat = [+e.longitude, +e.latitude], own = (e.liste_enseignes ?? []).filter(Boolean) as string[];
      if (e.etat_administratif !== 'A' || !at[0] || !at[1]) return [];
      const names = [...own, e.nom_commercial, r.nom_raison_sociale, r.sigle, r.nom_complet].filter((x, i, a): x is string => !!x && a.indexOf(x) === i), naf = String(e.activite_principale ?? r.activite_principale ?? '');
      const [, kind, icon] = NAF.find(([x]) => x.test(naf)) ?? [null, 'Empresa', 'commercial'], town = up(String(e.libelle_commune ?? '')), addr = up(String(e.adresse ?? '').replace(/\s*\d{5}\s.*$/, ''));
      return names[0] ? [{ name: up(names[0]), alt: names.slice(1), at, cc: 'FR', kind, icon, ...(addr ? { addr } : {}), ...(town ? { town } : {}), src: 'sirene', ref: String(e.siret ?? '') }] : [];
    });
  });
}
const FSA_KIND: [RegExp, string, string][] = [[/pub|bar|nightclub/i, 'Bar', 'bar'], [/takeaway|sandwich/i, 'Comida para llevar', 'fast-food'], [/restaurant|cafe|canteen/i, 'Restaurante', 'restaurant'], [/hotel|bed|guest/i, 'Hotel', 'lodging'], [/supermarket|hypermarket/i, 'Supermercado', 'grocery'], [/retail/i, 'Tienda', 'shop'], [/school|college|universit/i, 'Centro educativo', 'school'], [/hospital|care/i, 'Centro médico', 'hospital']];
export function fromFsa(j: any): Raw[] {
  return (j?.establishments ?? []).flatMap((e: any): Raw[] => {
    const at: LngLat = [+e.geocode?.longitude, +e.geocode?.latitude];
    if (!e.BusinessName || !at[0] || !at[1]) return [];
    const [, kind, icon] = FSA_KIND.find(([x]) => x.test(e.BusinessType ?? '')) ?? [null, 'Tienda', 'shop'], lines = [e.AddressLine1, e.AddressLine2, e.AddressLine3, e.AddressLine4].map((x) => String(x ?? '').trim()).filter(Boolean);
    return [{ name: e.BusinessName.trim(), at, cc: 'GB', kind, icon, ...(lines.length ? { addr: lines.slice(0, -1).join(', ') || lines[0], town: lines[lines.length - 1] } : {}), src: 'fsa', ref: String(e.FHRSID ?? '') }];
  });
}

export interface DiscoverOpts { near: LngLat | null; tail?: TailPlace; /** países donde es más probable que esté */ ccs: string[]; signal?: AbortSignal }
/**
 * Pregunta, comprueba y puntúa. Devuelve lo que encaja del todo con lo escrito: con `found.ok`, para enseñarlo y guardarlo; sin él,
 * para enseñarlo como dudoso y volver a mirarlo más adelante.
 */
export async function discover(env: Pick<Env, 'get' | 'resting' | 'log'>, head: string, o: DiscoverOpts): Promise<Place[]> {
  const q = tokens(head), where = o.tail ? `${head} ${o.tail.name}` : head, ccs = new Set([...(o.tail?.cc ? [o.tail.cc] : []), ...o.ccs]), sig = o.signal;
  if (q.key.join('').length < 4) return [];
  const ask = async (id: string, url: string, read: (j: any) => Raw[], headers?: Record<string, string>): Promise<Raw[]> => {
    if (env.resting?.(new URL(url).hostname)) return [];
    const t0 = Date.now();
    try { const l = read(await env.get(url, { signal: sig, timeout: 7000, ...(headers ? { headers } : {}) })); env.log?.(id, Date.now() - t0, l.length); return l; }
    catch (e) { if (sig?.aborted) throw e; env.log?.(id, Date.now() - t0, 0, String((e as Error)?.message ?? e)); return []; }
  };
  const wiki = (lang: string) => ask('wikipedia', `https://${lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&generator=search&gsrsearch=${encodeURIComponent(where)}&gsrlimit=6&list=search&srsearch=${encodeURIComponent(where)}&srlimit=6&srprop=redirecttitle&prop=coordinates%7Cpageprops&colimit=max&coprop=type%7Ccountry%7Cglobe&ppprop=wikibase_item`, (j) => fromWikipedia(j, lang));
  // En español y en el idioma de allí
  const first = o.tail?.cc ?? o.ccs[0], other = first && !SPANISH.has(first) ? LANG[first] ?? 'en' : 'en';
  const asks = [wiki('es'), wiki(other)];
  if (ccs.has('FR')) asks.push(ask('sirene', `https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(where)}&etat_administratif=A&per_page=10`, fromSirene));
  if (ccs.has('GB')) asks.push(ask('fsa', `https://api.ratings.food.gov.uk/Establishments?name=${encodeURIComponent(head)}${o.tail ? `&address=${encodeURIComponent(o.tail.name)}` : ''}&pageNumber=1&pageSize=15`, fromFsa, { 'x-api-version': '2', Accept: 'application/json' }));
  const raws = (await Promise.all(asks)).flat(), now = Date.now(), out: Place[] = [];
  for (const r of raws) {
    const fits = [r.name, ...(r.alt ?? [])].map((n) => match(q, n, `${r.addr ?? ''} ${r.town ?? ''}`)), m = fits.reduce((a, b) => (b.score > a.score || (b.exact && !a.exact) ? b : a));
    if (!m.complete || m.guess || m.missing.length) continue;
    // Un registro no sitúa en su país algo que cae en otro
    const cc = countryAt(r.at);
    if (r.src !== 'wikipedia' && cc && cc !== r.cc) continue;
    if (o.tail && !(o.tail.inside?.(r.at) || (!o.tail.wide && dist(o.tail.at, r.at) < Math.max(30000, o.tail.r ?? 0)))) continue;
    const twin = raws.some((x) => x !== r && x.src !== r.src && dist(x.at, r.at) < 400 && (match(tokens(x.name), r.name).complete || match(tokens(r.name), x.name).complete));
    // Un artículo de Wikipedia con su punto, o un registro oficial en activo, y que el nombre sea ese
    const conf = Math.min(0.99, (m.exact ? 0.5 : m.fuzzy ? 0.2 : 0.35) + (r.src === 'wikipedia' ? 0.25 : 0.3) + (o.tail ? 0.1 : 0) + (twin ? 0.2 : 0));
    const alt = [...(r.alt ?? [])].filter((n) => fold(n) !== fold(r.name));
    const found: Origin = { src: r.src, lic: LICENSE[r.src], ref: r.ref, conf: Math.round(conf * 100) / 100, ok: conf >= 0.7, t: now };
    out.push({ id: `des:${r.src}:${r.ref.replace(/\W+/g, '').slice(-24)}`, name: r.name, kind: r.kind, icon: r.icon, at: r.at, address: [r.addr, r.town].filter(Boolean).join(', ') || undefined, ...(r.town ? { town: r.town } : {}), tags: { ...(alt.length ? { alt_name: alt.join('|') } : {}), ...(r.wd ? { wikidata: r.wd } : {}) }, src: ['descubierto'], conf, ...(r.src === 'wikipedia' ? { imp: 0.36 } : {}), found });
  }
  // El mismo sitio por dos caminos: el más fiable
  return out.sort((a, b) => b.found!.conf - a.found!.conf).filter((p, i, a) => a.findIndex((x) => dist(x.at, p.at) < 400 && match(tokens(x.name), p.name).complete) === i).slice(0, 8);
}
