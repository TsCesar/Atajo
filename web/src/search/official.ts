/**
 * Geocodificadores oficiales de direcciones de otros países, abiertos y sin clave. Cada uno solo se usa
 * dentro del suyo. España usa CartoCiudad (engine.ts). Condiciones y licencias, en docs/proveedores.md.
 */
import { countryName } from '../api/world.ts';
import { fromCartoCiudad } from './parse.ts';
import { fold } from './text.ts';
import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import type { GetOpts } from './engine.ts';

type Get = (url: string, o?: GetOpts) => Promise<any>;
export type Geocoder = (get: Get, text: string, near: LngLat | null, signal?: AbortSignal) => Promise<Place[]>;
const e = encodeURIComponent;
const place = (id: string, name: string, address: string, at: LngLat, house: boolean): Place => ({ id: `of:${id}`, name, kind: house ? 'Dirección' : 'Calle', icon: house ? 'marker' : 'road', address, at, src: ['oficial'] });
const ok = (p: Place) => Number.isFinite(p.at[0]) && Number.isFinite(p.at[1]) && !!p.name;

const PARSE: Record<string, { url: (t: string, near: LngLat | null) => string; read: (j: any) => Place[] }> = {
  // Géoplateforme (IGN y Base Adresse Nationale), licencia abierta Etalab 2.0
  FR: {
    url: (t, n) => `https://data.geopf.fr/geocodage/search?q=${e(t)}&limit=6${n ? `&lon=${n[0].toFixed(3)}&lat=${n[1].toFixed(3)}` : ''}`,
    read: (j) => (j?.features ?? []).map((f: any) => { const p = f.properties ?? {}; return place(p.id ?? p.label, p.type === 'municipality' ? p.city : p.name ?? p.label, [p.postcode, p.city, countryName('FR')].filter(Boolean).join(', '), f.geometry?.coordinates ?? [NaN, NaN], p.type === 'housenumber'); }),
  },
  // PDOK (Kadaster), CC0
  NL: {
    url: (t) => `https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=${e(t)}&rows=6&fl=id,weergavenaam,type,centroide_ll`,
    read: (j) => (j?.response?.docs ?? []).map((d: any) => { const m = /POINT\(([-\d.]+) ([-\d.]+)\)/.exec(d.centroide_ll ?? ''), [name, ...rest] = String(d.weergavenaam ?? '').split(', '); return place(d.id, name, [...rest, countryName('NL')].join(', '), m ? [+m[1], +m[2]] : [NaN, NaN], d.type === 'adres'); }),
  },
  // swisstopo (geo.admin.ch), datos abiertos
  CH: {
    url: (t) => `https://api3.geo.admin.ch/rest/services/api/SearchServer?searchText=${e(t)}&type=locations&origins=address&sr=4326&limit=6`,
    read: (j) => (j?.results ?? []).map((r: any) => { const a = r.attrs ?? {}, [name, rest] = String(a.label ?? '').replace(/<b>/g, '|').replace(/<\/b>/g, '').split('|'); return place(String(r.id), name.trim(), [rest?.trim(), countryName('CH')].filter(Boolean).join(', '), [a.lon, a.lat], true); }),
  },
  // Kartverket, CC BY 4.0
  NO: {
    url: (t) => `https://ws.geonorge.no/adresser/v1/sok?sok=${e(t)}&treffPerSide=6&fuzzy=true`,
    read: (j) => (j?.adresser ?? []).map((a: any) => place(`${a.kommunenummer}-${a.adressekode}-${a.nummer}${a.bokstav ?? ''}`, a.adressetekst, [a.postnummer, a.poststed, countryName('NO')].filter(Boolean).join(', '), [a.representasjonspunkt?.lon, a.representasjonspunkt?.lat], true)),
  },
  // Oficina del Censo de Estados Unidos, dominio público
  US: {
    url: (t) => `https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=${e(t)}&benchmark=Public_AR_Current&format=json`,
    read: (j) => (j?.result?.addressMatches ?? []).map((m: any) => { const [name, ...rest] = String(m.matchedAddress ?? '').split(', '); return place(m.tigerLine?.tigerLineId ?? m.matchedAddress, name, [...rest, countryName('US')].join(', '), [m.coordinates?.x, m.coordinates?.y], true); }),
  },
  // postcodes.io (Ordnance Survey, Open Government Licence): solo códigos postales
  GB: {
    url: (t) => { const m = /\b([A-Z]{1,2}\d[A-Z\d]?)\s*(\d[A-Z]{2})\b/i.exec(t); return m ? `https://api.postcodes.io/postcodes/${e(`${m[1]} ${m[2]}`.toUpperCase())}` : ''; },
    read: (j) => (j?.result ? [place(j.result.postcode, j.result.postcode, [j.result.admin_ward, j.result.admin_district, countryName('GB')].filter(Boolean).join(', '), [j.result.longitude, j.result.latitude], false)].map((p) => ({ ...p, kind: 'Código postal', icon: 'marker' })) : []),
  },
};
export function officialGeocoder(cc: string): Geocoder | null {
  const g = PARSE[cc];
  if (!g) return null;
  return async (get, text, near, signal) => { const u = g.url(text, near); return u ? g.read(await get(u, { signal, timeout: 8000 })).filter(ok) : []; };
}
export const OFFICIAL_COUNTRIES = Object.keys(PARSE);

/** Callejero oficial de España (IGN, CC BY 4.0). */
export const CARTO = 'https://www.cartociudad.es/geocoder/api/geocoder';
/**
 * Los tipos de sitio que salen en el mapa topográfico del IGN: cómo se llaman aquí, cómo los clasifica él y con qué palabras se le piden. La clase importa tanto como el
 * nombre: «Cortijo de la Cueva» es una casa, y «Casa del Puerto», un refugio. Los que no están aquí (un bar, una tienda) no los tiene, y no se le preguntan.
 */
const MAPPED: Record<string, [kind: string, is: RegExp, ...words: string[]]> = {
  karting: ['Karting', /^circuito/, 'karting', 'kart'], pool: ['Piscina', /deportiv/, 'piscina'], sport: ['Polideportivo', /deportiv/, 'polideportivo'], golf: ['Campo de golf', /golf/, 'golf'],
  stadium: ['Estadio', /deportiv|futbol|estadio/, 'estadio'], football: ['Pista deportiva', /futbol/, 'futbol'], bowling: ['Bolera', /deportiv/, 'bolera'], riding: ['Hípica', /deportiv/, 'hipica'],
  camping: ['Camping', /^camping/, 'camping'], cemetery: ['Cementerio', /^cementerio/, 'cementerio'], church: ['Iglesia', /^(iglesia|ermita)/, 'iglesia'], monastery: ['Monasterio', /^(convento|monasterio)/, 'monasterio'],
  castle: ['Castillo', /castillo/, 'castillo'], viewpoint: ['Mirador', /^mirador/, 'mirador'], cave: ['Cueva', /^cueva/, 'cueva'], library: ['Biblioteca', /biblioteca/, 'biblioteca'], fire: ['Bomberos', /^emergencias/, 'bomberos'],
};
export const onTheMap = (cat: string) => cat in MAPPED;
/**
 * Los sitios de un tipo que tiene el callejero oficial de España en un municipio y en su provincia. Algunos no están en ningún otro dato abierto: «Karting GP León», en
 * Valdesogo, solo consta ahí. No deja preguntar por una zona y contesta con cuatro como mucho, así que se le pregunta por el municipio y por la provincia.
 */
export async function sitesOfKind(get: Get, cat: { id: string; icon: string }, muni: string, prov: string | null, signal?: AbortSignal): Promise<Place[]> {
  const m = MAPPED[cat.id];
  if (!m) return [];
  const [kind, is, ...w] = m, u = (q: string, by: string, v: string) => `${CARTO}/candidates?q=${e(q)}&${by}_filter=${e(v)}&limit=15`;
  let heard = false, sorry: unknown;
  const l = await Promise.all([u(w[0], 'municipio', muni), ...(prov ? w.map((x) => u(x, 'provincia', prov)) : [])].map((x) => get(x, { signal, timeout: 6000 }).then((j) => { heard = true; return j; }, (err) => { sorry = err; return []; })));
  // Que no conteste no es que no haya: quien lo pide no tiene que recordarlo como si fuera la respuesta
  if (!heard) throw sorry;
  const says = new RegExp(`(^|[^\\p{L}])(${w.join('|')})`, 'u'), out = new Map<string, Place>();
  for (const c of l.flatMap((j) => (Array.isArray(j) ? j : []))) {
    if (c?.type !== 'toponimo' || !is.test(fold(String(c.tip_via ?? '')))) continue;
    for (const p of fromCartoCiudad([c])) if (says.test(fold(p.name))) out.set(p.id, { ...p, kind, icon: cat.icon, ...(c.muni ? { town: c.muni } : {}) });
  }
  return [...out.values()];
}
