/**
 * Catálogo propio de sitios recuperados: los que no constaban en ningún paquete, se han encontrado al buscarlos y están comprobados
 * (search/discover.ts). Se guardan en el teléfono con su origen, licencia, fecha y confianza, así que la próxima vez salen al momento,
 * también sin conexión y sin volver a depender de quien los dio. Los dudosos van a una cola: se vuelven a mirar pasado un tiempo y, si
 * los paquetes ya los traen, dejan de hacer falta.
 */
import { signal } from '@preact/signals';
import { atlas } from '../atlas/live.ts';
import { getJson } from '../api/http.ts';
import { whereOf } from '../api/world.ts';
import { kvGet, kvSet } from '../offline/db.ts';
import { discover } from '../search/discover.ts';
import { match, tokens, type Tokens } from '../search/text.ts';
import type { Place } from '../types.ts';
import { dist } from '../util/geo.ts';
import { conn } from './net.ts';

const KEY = 'descubiertos', MAX = 600, DAY = 86400e3;
/** Cada cuánto se vuelven a mirar, y cuánto espera uno dudoso antes de olvidarlo. */
const AGAIN = 20 * DAY, FORGET = 120 * DAY;
export const foundPlaces = signal<Place[]>([]);
/** Por confirmar. */
export const doubtful = signal<Place[]>([]);
let loaded: Promise<void> | null = null;
const load = () => (loaded ??= kvGet<{ ok: Place[]; doubt: Place[] }>(KEY).then((x) => { foundPlaces.value = [...foundPlaces.value, ...(x?.v.ok ?? [])]; doubtful.value = [...doubtful.value, ...(x?.v.doubt ?? [])]; }));
const save = () => void kvSet(KEY, { ok: foundPlaces.value, doubt: doubtful.value });
const same = (a: Place, b: Place) => a.id === b.id || (dist(a.at, b.at) < 300 && match(tokens(a.name), b.name).complete);
/** Lo que se guarda: ni la calidad de esa búsqueda ni a cuánto quedaba. */
const bare = ({ quality: _q, away: _a, as: _s, ...p }: Place): Place => p;

export async function remember(l: Place[]) {
  if (!l.some((p) => p.found)) return;
  await load();
  const ok = l.filter((p) => p.found?.ok).map(bare), doubt = l.filter((p) => p.found && !p.found.ok).map(bare);
  foundPlaces.value = [...ok, ...foundPlaces.value.filter((p) => !ok.some((x) => same(x, p)))].slice(0, MAX);
  doubtful.value = [...doubt, ...doubtful.value.filter((p) => !doubt.some((x) => same(x, p)))].filter((p) => !foundPlaces.value.some((x) => same(x, p))).slice(0, MAX / 3);
  save();
}
/** Los que encajan con lo escrito. */
export async function known(q: Tokens): Promise<Place[]> {
  await load();
  return foundPlaces.value.filter((p) => [p.name, ...(p.tags?.alt_name?.split('|') ?? [])].some((n) => match(q, n, p.address).complete)).slice(0, 10);
}
export const loadFound = load;
export function dropFound(id: string) { foundPlaces.value = foundPlaces.value.filter((p) => p.id !== id); doubtful.value = doubtful.value.filter((p) => p.id !== id); save(); }
export function forgetFound() { foundPlaces.value = []; doubtful.value = []; save(); }

/** Repasa unos pocos cada día: el que ya esté en un paquete sobra; el dudoso se vuelve a preguntar. */
export async function review(now = Date.now(), max = 4) {
  await load();
  if (conn.value === 'offline') return;
  const old = (p: Place) => now - (p.found?.t ?? 0) > AGAIN, todo = [...doubtful.value.filter(old).map((p) => ({ p, doubt: true })), ...foundPlaces.value.filter(old).map((p) => ({ p, doubt: false }))].slice(0, max);
  for (const { p, doubt } of todo) {
    const list = doubt ? doubtful : foundPlaces, drop = () => { list.value = list.value.filter((x) => x.id !== p.id); }, later = () => { list.value = list.value.map((x) => (x.id === p.id ? { ...x, found: { ...x.found!, t: now } } : x)); };
    const inPack = await atlas.at(p.name, p.at, ['servicios', 'comida', 'alojamiento', 'tiendas', 'turismo', 'empresas']).catch(() => undefined);
    if (inPack === undefined) continue;
    if (inPack) { drop(); continue; }
    if (!doubt) { later(); continue; }
    const cc = whereOf(p.at).cc, again = await discover({ get: (u, o) => getJson(u, o) }, p.name, { near: p.at, ccs: cc ? [cc] : [] }).catch(() => []), better = again.find((x) => x.found?.ok && dist(x.at, p.at) < 400);
    if (better) { drop(); foundPlaces.value = [bare(better), ...foundPlaces.value]; } else if (now - Number(p.tags?.['atajo:visto'] ?? p.found!.t) > FORGET) drop();
    else list.value = list.value.map((x) => (x.id === p.id ? { ...x, tags: { ...x.tags, 'atajo:visto': x.tags?.['atajo:visto'] ?? String(x.found!.t) }, found: { ...x.found!, t: now } } : x));
  }
  if (todo.length) save();
}
