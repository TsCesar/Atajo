/**
 * Aldeas y barrios: el nomenclátor de la app solo trae municipios y ciudades, pero la gente pide «el bar de Barrillos» o «la farmacia de
 * Las Ventas». Están en los paquetes de lugares, con todos los demás sitios.
 */
import type { AtlasSet } from '../atlas/set.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { PLAIN, type Intent, type Where } from './intent.ts';
import { match, tokens, wordScore } from './text.ts';
import { CATEGORIES } from './catalog.ts';
import { centreOf, isSide } from './centre.ts';

export interface Hamlet { name: string; at: LngLat; cc: string }
const LIVED = /^(?:Ciudad|Municipio|Pueblo|Aldea|Barrio|Distrito)$/;

/**
 * La población con ese nombre más a mano. Entera, la de aquí cerca, o la única del país si el nombre dice bastante; con una parte
 * («Valdesogo», de Valdesogo de Abajo) o con una errata, solo por aquí.
 */
export async function hamletNamed(atlas: Pick<AtlasSet, 'byName'>, name: string, near: LngLat | null, cc: string, signal?: AbortSignal): Promise<Hamlet | null> {
  const q = tokens(name);
  if (!q.key.some((w) => w.length >= 3) || q.key.length > 5) return null;
  const { places } = await atlas.byName(q, { ccs: [cc], at: near, signal, limit: 60, layers: ['poblaciones'] });
  const l = places.filter((p) => LIVED.test(p.kind ?? '')).map((p) => {
    const m = [p.name, ...(p.tags?.alt_name?.split('|') ?? [])].map((n) => match({ ...q, open: undefined }, n)).reduce((a, b) => (b.exact && !a.exact ? b : b.score > a.score + 0.01 ? b : a));
    return { p, m, d: near ? dist(near, p.at) : 0 };
  }).sort((a, b) => a.d - b.d);
  // De «Barrillos de Curueño» se dice «Barrillos», no «Curueño»: vale su primera palabra
  const starts = (n: string) => wordScore(q.key[0], tokens(n).key[0] ?? '', false) >= 0.75;
  const exact = l.filter((x) => x.m.exact && !x.m.fuzzy), whole = l.filter((x) => x.m.complete && !x.m.fuzzy && !x.m.guess && starts(x.p.name));
  const pick = exact.find((x) => x.d < 150000) ?? whole.find((x) => x.d < 80000) ?? l.find((x) => x.m.complete && !x.m.guess && x.d < 60000 && x.m.score > 0.7 && starts(x.p.name) && x.m.spare.length <= 1) ?? (exact.length === 1 && q.key.length > 1 ? exact[0] : undefined);
  return pick ? { name: pick.p.name, at: pick.p.at, cc } : null;
}

/**
 * «Bar de Barrillos de Curueño», «Karting de Valdesogo»: si lo que sigue al tipo de sitio es una aldea, se piden los de allí. Con «de» o
 * «en», o en plural, no hay duda; «Bar Valdesogo» puede ser su nombre, y se busca primero como tal.
 */
export async function withHamlet(i: Intent, near: LngLat | null, home: string, atlas: Pick<AtlasSet, 'byName'> | null | undefined, signal?: AbortSignal): Promise<Intent> {
  const w = i.where?.kind === 'place' && !i.where.at ? i.where : null, t = i.typed;
  if (!atlas || i.visit || !(w || (i.kind === 'name' && t?.rest && i.also?.loose && !i.also.where))) return i;
  // «Hotel Sur», «gasolineras en el norte»: no es la aldea de El Norte
  const name = w?.name ?? t!.rest; if (isSide(name) || centreOf(name)) return i;
  const seek = (n: string) => hamletNamed(atlas, n, near, w?.cc ?? home, signal).catch((e) => { if (signal?.aborted) throw e; return null; });
  const h = await seek(name);
  if (!h) {
    // «Bar El Gato Negro de Barrillos»: la aldea, al final. Solo sirve para saber dónde buscar los de ese tipo si nada se llama así
    if (w || !near) return i;
    const l = name.split(' ');
    for (let n = Math.min(3, l.length - 1); n >= 1; n--) {
      const tail = l.slice(-n).join(' ').replace(/^(?:de|del|en) (?:la |el |los |las )?/, '');
      const v = tail.replace(/ /g, '').length >= 5 && !CATEGORIES.some((c) => c.id === t!.category && c.words?.split('|').includes(tail)) ? await seek(tail) : null;
      if (v && dist(v.at, near) < 60000) return { ...i, also: { ...i.also!, where: { kind: 'place', name: v.name, cc: v.cc, at: v.at, small: true } } };
    }
    return i;
  }
  const where: Where = { kind: 'place', name: h.name, cc: h.cc, at: h.at, small: true };
  if (i.kind === 'category') return { ...i, where };
  const also: Intent = { ...i.also!, where, loose: undefined };
  // «Iglesia de Valdesogo», «Castillo de Alba»: lo que lleva nombre propio se busca por él
  const named = CATEGORIES.find((c) => c.id === t!.category)?.named;
  return t!.prep && (!named || t!.plural || PLAIN.test(t!.words)) ? { ...i, ...also, raw: i.raw, kind: 'category', also: undefined, tail: undefined } : { ...i, also };
}
