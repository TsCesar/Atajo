/**
 * Lo que hace falta para la primera búsqueda, a mano antes de que se pida. Leerlo en cadena al pulsar Buscar (qué hay publicado, el
 * directorio del país, sus municipios, las poblaciones del mundo) eran siete viajes seguidos y varios segundos en un teléfono modesto.
 *
 * Con la aplicación recién abierta y ya quieta, solo qué hay publicado (unos 90 KB, cada seis horas como mucho) y, si ya está guardado o la
 * red es wifi, el directorio del país donde se está. Lo demás, al abrir el buscador o las categorías, mientras se escribe.
 */
import { effect } from '@preact/signals';
import { countriesAround } from '../api/world.ts';
import { getPointer, warmPack } from '../atlas/live.ts';
import { view } from '../map/view.ts';
import { fmtN } from '../nav/phrases.ts';
import { regionsAt, warmOffline } from '../offline/regions.ts';
import { warmRules } from '../search/categories.ts';
import { gazetteer } from '../search/gazetteer.ts';
import { dist } from '../util/geo.ts';
import type { LngLat } from '../util/geo.ts';
import { me } from './app.ts';
import { warmTour } from './explore.ts';
import { fix } from './location.ts';
import { conn, netInfo } from './net.ts';

const calm = (fn: () => void) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => fn(), { timeout: 3000 }); else setTimeout(fn, 150); };
const around = () => { const at = me() ?? (view.map && view.map.getZoom() > 5 ? view.center : null); return at ? countriesAround(at, 3000).slice(0, 2) : []; };
const packs = (spend: boolean) => { for (const cc of around()) void warmPack(cc, spend).catch(() => {}); };
const free = () => /^(wifi|ethernet)$/.test(netInfo.value.type ?? '') && !netInfo.value.metered;

/** En cuanto se sabe dónde se está, la guía de allí si ya se ha visto otras veces. */
function lastGuide() {
  let off = () => {}, seen = false;
  off = effect(() => { const f = fix.value; if (!f || seen) return; seen = true; queueMicrotask(() => off()); calm(() => void warmTour([f.lng, f.lat])); });
}
/** Con la aplicación recién abierta y ya quieta. */
export function warmStart(): void {
  lastGuide();
  if (conn.value === 'offline') return calm(() => packs(false));
  void getPointer().then(() => calm(() => packs(free()))).catch(() => {});
}
let ready = false;
/** Al abrir el buscador o las categorías: se va a buscar. */
export function warmFind(): void {
  packs(true);
  calm(() => {
    void gazetteer();
    // Las primeras veces cuestan: las reglas de los nombres y los números en español
    if (!ready) { ready = true; calm(() => { fmtN(12345); warmRules(); }); }
  });
}

/**
 * Sin conexión o con la red floja, las calles y el índice de la zona descargada donde se está quedan leídos antes de que hagan falta: son
 * 40-70 MB que descomprimir, casi un segundo que si no paga la primera ruta. Con buena red no se gasta esa memoria.
 */
export function keepWarm(): () => void {
  let id = '', at: LngLat | null = null;
  return effect(() => {
    if (conn.value === 'online') { id = ''; at = null; return; }
    const f = fix.value;
    if (!f || (at && dist(at, [f.lng, f.lat]) < 1000)) return;
    at = [f.lng, f.lat];
    const r = regionsAt(at)[0]?.r.id ?? '';
    if (!r || r === id) return;
    id = r; const p = at; calm(() => warmOffline(p, { search: true }));
  });
}
