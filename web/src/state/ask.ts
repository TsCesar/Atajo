/**
 * Hace lo que pide una frase, venga del buscador, de la voz o de otra app: «veterinarios», «farmacias abiertas en Astorga»,
 * «cargadores en Francia», «gasolineras de camino a Madrid». Por aquí pasan todos para que den siempre lo mismo.
 */
import { effect } from '@preact/signals';
import { findPlace, search } from '../api/search.ts';
import { view } from '../map/view.ts';
import { CATEGORIES } from '../search/catalog.ts';
import { understand } from '../search/engine.ts';
import { gazetteer } from '../search/gazetteer.ts';
import type { Intent } from '../search/intent.ts';
import { title } from '../search/parse.ts';
import { typeOf } from '../search/words.ts';
import type { Place } from '../types.ts';
import { fold } from '../search/text.ts';
import { nearestOf, titleOf } from './nearby.ts';
import { directions, me, openCategory, openSights, plan, preOf, say, scopeOf } from './app.ts';
import { session } from './nav.ts';

/** Lo escrito, ya entendido, con la posición y el nomenclátor de la app. */
export const readAsk = (text: string): Promise<Intent> => understand(text, me() ?? (view.map?.getZoom() > 8 ? view.center : null), gazetteer);

/** ¿Pide un tipo de sitio (y no un nombre o una dirección)? */
export const isKind = (i: Intent) => i.kind === 'category' && (i.visit || CATEGORIES.some((c) => c.id === i.category));

const OPENED: Record<string, string> = { m: 'abiertos ahora', f: 'abiertas ahora' };
/** «Veterinarios cerca de ti», «Restaurantes italianos en León, abiertos ahora». */
export function sayAsk(i: Intent): string {
  const cat = CATEGORIES.find((c) => c.id === i.category);
  if (!cat) return '';
  const w = i.where, what = titleOf(cat, preOf(i));
  const where = !w || w.kind === 'me' ? 'cerca de ti' : w.kind === 'view' ? 'en la zona visible' : w.kind === 'muni' ? 'en todo el municipio' : w.kind === 'route' ? 'en tu ruta' : w.kind === 'dest' ? 'alrededor del destino'
    : w.kind === 'landmark' ? `cerca de ${w.name}` : w.kind === 'along' ? `de camino a ${title(w.to)}` : w.kind === 'region' ? (w.name ? `en ${w.name}` : 'en tu provincia') : `en ${w.kind === 'place' && !w.at ? title(w.name) : w.name}`;
  // «Farmacias abiertas», «Restaurantes abiertos»
  const fem = /(as|ones|ITV|dades)$/.test(what.split(/[ ,:]/)[0]) && !/^(Fisioterapeut|Dentist|Pediatr|Psiquiatr|Electricist|Nutricionist)as$/.test(what.split(' ')[0]);
  return [`${what} ${where}`, i.allday && (fem ? 'abiertas 24 horas' : 'abiertos 24 horas'), i.open && OPENED[fem ? 'f' : 'm'], i.cheap && cat.id === 'fuel' && 'más baratas primero', i.maxKm && `a menos de ${i.maxKm} km`].filter(Boolean).join(', ');
}

/** El sitio de referencia: «la catedral» es la más cercana; «Plaza Mayor» o «Madrid», lo que encuentre el buscador. */
async function reference(name: string, town: boolean): Promise<Place | null> {
  const at = me() ?? view.center, kind = town ? null : typeOf(fold(name).replace(/^(el|la|los|las|un|una) /, ''));
  if (kind) { const [p] = await nearestOf(kind.cat.id, at, 1, new AbortController().signal).catch(() => []); if (p) return p; }
  if (town) { const t = await findPlace(name, at).catch(() => null); if (t) return { id: `pt:${t.at.join()}`, name: t.name, at: t.at }; }
  const [h] = await search(name, at).catch(() => [] as Place[]);
  if (h && h.quality !== 'partial') return h;
  const t = await findPlace(name, at).catch(() => null);
  return t ? { id: `pt:${t.at.join()}`, name: t.name, at: t.at } : null;
}

/** Abre los resultados en el mapa y en la lista. Devuelve false si lo escrito no pide un tipo de sitio. */
export async function openAsk(i: Intent): Promise<boolean> {
  if (!isKind(i)) return false;
  if (i.visit || i.category === 'sights') { openSights({ family: i.family }); return true; }
  const cat = CATEGORIES.find((c) => c.id === i.category)!, pre = preOf(i), scope = scopeOf(i);
  // En plena ruta, sin decir dónde, lo que interesa es lo que queda por delante
  if (scope) { void openCategory(cat, scope.kind === 'near' && !i.where && session.value ? { kind: 'route' } : scope, pre); return true; }
  const w = i.where!, name = w.kind === 'landmark' ? w.name : w.kind === 'along' ? w.to : '';
  const p = await reference(name, w.kind === 'along');
  if (!p) { say(`No encuentro «${name}»: te enseño lo de cerca`); void openCategory(cat, { kind: 'near' }, pre); return true; }
  if (w.kind === 'landmark') { void openCategory(cat, { kind: 'place', name: p.name, at: p.at }, pre); return true; }
  // «De camino a Madrid»: hace falta la ruta para saber qué queda en ella
  directions(p);
  const stop = effect(() => {
    const x = plan.value;
    if (x.loading && !x.routes.length) return;
    queueMicrotask(() => stop());
    if (x.routes.length) queueMicrotask(() => void openCategory(cat, { kind: 'route' }, pre));
  });
  return true;
}
