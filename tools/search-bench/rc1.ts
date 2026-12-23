/**
 * La búsqueda de la RC1, tal cual, para comparar (web/src/api/search.ts en 702d520): Photon con sesgo de
 * posición, CartoCiudad solo si hay número de portal y Nominatim solo si lo demás no devuelve nada.
 */
import type { Place } from '../../web/src/types.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';
import { fromCartoCiudad, fromNominatim, fromPhoton } from '../../web/src/search/parse.ts';
import { provinceAt } from '../../web/src/api/spain.ts';

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const STOP = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'en', 'a', 'y', 'calle', 'c', 'avenida', 'avda', 'plaza']);

/** Mezcla los resultados: manda que encaje lo escrito, después que esté cerca y que sea conocido. */
function rank(q: string, lists: Place[][], near: LngLat | null): Place[] {
  const words = plain(q).split(/[\s,.;/]+/).filter(Boolean);
  const key = words.filter((w) => !STOP.has(w)), want = key.length ? key : words;
  const full = plain(q).trim(), nums = words.filter((w) => /^\d+$/.test(w));
  const all = lists.flatMap((l) =>
    l.map((p, i) => {
      const name = plain(p.name), text = name + ' ' + plain(p.address ?? '') + ' ' + plain(p.kind ?? ''), toks = text.split(/[\s,]+/);
      const hit = want.filter((w) => toks.some((t) => t.startsWith(w))).length / want.length;
      const d = near ? dist(near, p.at) : 0;
      let s = hit * 4 + (near ? 1.6 / (1 + d / 4000) + 0.6 / (1 + d / 60000) : 0) + 0.9 * (1 - i / Math.max(8, l.length));
      if (name === full) s += 1.4;
      else if (name.startsWith(full)) s += 0.6;
      if (/^(Ciudad|Municipio|Aeropuerto|Estación)/.test(p.kind ?? '') && name.startsWith(full)) s += 0.8;
      if (nums.length && new RegExp(`(^|\\D)${nums[nums.length - 1]}(\\D|$)`).test(name)) s += 1.2;
      return { p, s };
    }),
  );
  all.sort((a, b) => b.s - a.s);
  const out: Place[] = [];
  for (const { p } of all) {
    const twin = out.some((o) => dist(o.at, p.at) < 120 && (plain(o.name) === plain(p.name) || plain(o.name).includes(plain(p.name)) || plain(p.name).includes(plain(o.name))));
    if (!twin) out.push(p);
  }
  return out.slice(0, 12);
}


export async function searchRc1(get: (url: string) => Promise<any>, nominatimTurn: () => Promise<void>, text: string, near: LngLat | null): Promise<Place[]> {
  const PHOTON = 'https://photon.komoot.io', CARTO = 'https://www.cartociudad.es/geocoder/api/geocoder', NOMINATIM = 'https://nominatim.openstreetmap.org';
  const bias = near ? `&lat=${near[1].toFixed(3)}&lon=${near[0].toFixed(3)}&location_bias_scale=0.3` : '';
  const asks: Promise<Place[]>[] = [get(`${PHOTON}/api/?q=${encodeURIComponent(text)}&limit=10${bias}`).then(fromPhoton)];
  const province = near ? provinceAt(near) : null;
  if (province && /[a-zà-ü]{3,}.*\d/i.test(text)) {
    const u = `${CARTO}/candidates?q=${encodeURIComponent(text)}&limit=4`;
    asks.push(get(`${u}&provincia_filter=${encodeURIComponent(province.name)}`).then(fromCartoCiudad));
    asks.push(get(u).then(fromCartoCiudad));
  }
  const res = await Promise.allSettled(asks);
  let lists = res.map((r) => (r.status === 'fulfilled' ? r.value : []));
  if (!lists.some((l) => l.length)) {
    try {
      await nominatimTurn();
      lists = [fromNominatim(await get(`${NOMINATIM}/search?q=${encodeURIComponent(text)}&format=jsonv2&limit=8&addressdetails=1&accept-language=es${near ? `&viewbox=${near[0] - 1},${near[1] + 1},${near[0] + 1},${near[1] - 1}` : ''}`))];
    } catch {
      /* igual que la RC1: sin resultados */
    }
  }
  return rank(text, lists, near);
}
