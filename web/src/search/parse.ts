import type { Place } from '../types.ts';
import type { LngLat } from '../util/geo.ts';
import { kindOf } from '../api/kinds.ts';
import { own } from '../util/own.ts';
import { iconForOverture, kindForPlace } from './categories.ts';

/**
 * Lectores de las respuestas de cada servicio de búsqueda. Sin red ni dependencias del teléfono: los usan
 * la app, las pruebas y el banco de pruebas de búsqueda (tools/search-bench).
 */

const SMALL = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'con', 'a']);
export const title = (s: string) =>
  s.toLowerCase().replace(/\s+/g, ' ').trim().split(' ')
    .map((w, i) => (/\d/.test(w) && /^[a-z]{1,3}-?\d/.test(w) ? w.toUpperCase() : i && SMALL.has(w) ? w : w.replace(/^([("«]*)(\p{L})/u, (_, a, b) => a + b.toUpperCase())))
    .join(' ');
const uniq = (a: (string | undefined)[]) => a.filter((x, i): x is string => !!x && a.indexOf(x) === i);

// --- --------------------------------------------------------------------

/** En OpenStreetMap también son `highway` cosas que no son calles. */
const ON_ROAD = /^(bus_stop|services|rest_area)$/;

export function fromPhoton(j: any): Place[] {
  return (j?.features ?? []).map((f: any) => {
    const p = f.properties ?? {}, street = (p.osm_key === 'highway' && !ON_ROAD.test(p.osm_value ?? '')) || (p.osm_key !== 'highway' && p.type === 'street');
    const k = p.housenumber && !p.name ? { kind: 'Dirección', icon: 'marker' } : street ? { kind: 'Calle', icon: 'road' } : kindOf(p.osm_key ?? '', p.osm_value ?? '');
    const line = p.street ? (p.housenumber ? `${p.street}, ${p.housenumber}` : p.street) : undefined;
    const name = p.name ?? line ?? p.city ?? 'Sin nombre';
    const town = p.city ?? p.town ?? p.village ?? p.locality;
    return {
      id: `osm:${(p.osm_type ?? 'N').toLowerCase()}${p.osm_id}`,
      osm: p.osm_id ? `${(p.osm_type ?? 'N').toLowerCase()}${p.osm_id}` : undefined,
      name,
      ...k,
      address: uniq([name === line ? undefined : line, town === name ? undefined : town, p.state !== town ? p.state : undefined, p.countrycode !== 'ES' ? p.country : undefined]).join(', '),
      at: f.geometry.coordinates as LngLat,
      src: ['osm'],
    };
  });
}

const CC_KIND: Record<string, string> = { Municipio: 'Municipio', municipio: 'Municipio', poblacion: 'Pueblo', provincia: 'Provincia', comunidad: 'Comunidad autónoma', codpost: 'Código postal', ngbe: 'Lugar', toponimo: 'Lugar', punto_recarga_electrica: 'Cargador eléctrico', expendeduria: 'Estanco' };

export function fromCartoCiudad(j: any): Place[] {
  return (Array.isArray(j) ? j : []).flatMap((c: any) => {
    if (!c.lat || !c.lng) return [];
    const portal = c.type === 'portal';
    const [via] = String(c.address ?? '').split(', ');
    const street = title(portal && c.portalNumber ? via.replace(new RegExp(`\\s${c.portalNumber}(\\s.*)?$`), '') : via);
    const t = String(c.type ?? '');
    const name = t === 'codpost' ? `Código postal ${c.postalCode ?? c.address}` : portal && c.portalNumber ? `${street}, ${c.portalNumber}${c.extension ? ` ${c.extension}` : ''}` : street;
    const base = portal ? 'Dirección' : own(CC_KIND, t) ?? (t === 'callejero' || t === 'carretera' ? 'Calle' : 'Lugar');
    // El callejero oficial no dice qué es cada lugar con nombre, pero el nombre sí: «Karting Gp León»
    const kind = base === 'Lugar' ? kindForPlace('', name) : base;
    return [{
      id: `cc:${c.id}`,
      name,
      kind,
      icon: kind === 'Calle' ? 'road' : kind === 'Pueblo' || kind === 'Municipio' ? 'village' : kind === 'Cargador eléctrico' ? 'charging-station' : base === 'Lugar' ? iconForOverture('', name) : 'marker',
      src: ['cartociudad'],
      address: uniq([c.postalCode, c.poblacion ?? c.muni, c.province !== c.muni ? c.province : undefined]).join(', '),
      at: [c.lng, c.lat] as LngLat,
    }];
  });
}

export function fromNominatim(j: any): Place[] {
  return (Array.isArray(j) ? j : j?.lat ? [j] : []).map((r: any) => {
    const a = r.address ?? {}, street = a.road ?? a.pedestrian ?? a.footway ?? a.path;
    const line = street ? (a.house_number ? `${street}, ${a.house_number}` : street) : undefined;
    const town = a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet;
    const name = r.name || line || town || String(r.display_name ?? '').split(',')[0];
    return {
      id: `osm:${r.osm_type?.[0] ?? 'n'}${r.osm_id}`,
      osm: r.osm_id ? `${r.osm_type[0]}${r.osm_id}` : undefined,
      name,
      ...((r.category === 'highway' && !ON_ROAD.test(r.type ?? '')) || r.category === 'building' ? { kind: 'Dirección', icon: 'marker' } : kindOf(r.category ?? '', r.type ?? '')),
      address: uniq([name === line ? undefined : line, town === name ? undefined : town, a.province ?? a.state]).join(', '),
      at: [+r.lon, +r.lat] as LngLat,
      tags: r.extratags ?? undefined,
      src: ['osm'],
      ...(typeof r.importance === 'number' && r.importance > 0 ? { imp: Math.min(1, r.importance) } : {}),
    };
  });
}

/** "40.4168, -3.7038", "40,4168 -3,7038" o un enlace de mapa con coordenadas. */
export function parseCoords(q: string): LngLat | null {
  const s = decodeURIComponent(q.trim().replace(/%(?![0-9a-f]{2})/gi, '%25'));
  const link =
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(s) ?? /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s) ??
    /[?&](?:q|query|ll|daddr|destination|center|mlat)=(?:loc:)?(-?\d+\.\d+)(?:,\s*|.*?mlon=)(-?\d+\.\d+)/.exec(s) ??
    /^geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(s);
  const m = link ?? /^(-?\d{1,2}[.,]\d{2,})\s*[,;\s]\s*(-?\d{1,3}[.,]\d{2,})$/.exec(s);
  if (!m) return null;
  const lat = parseFloat(m[1].replace(',', '.')), lng = parseFloat(m[2].replace(',', '.'));
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng) ? [lng, lat] : null;
}
