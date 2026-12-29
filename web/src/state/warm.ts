/**
 * Lo que hace falta para la primera búsqueda, a mano antes de que se pida. Leerlo en cadena al pulsar Buscar (qué hay publicado, el
 * directorio del país, sus municipios, las poblaciones del mundo) eran siete viajes seguidos y varios segundos en un teléfono modesto.
 *
 * Con la aplicación recién abierta y ya quieta, solo qué hay publicado (unos 90 KB, cada seis horas como mucho) y, si ya está guardado o la
 * red es wifi, el directorio del país donde se está. Lo demás, al abrir el buscador o las categorías, mientras se escribe.
 */
import { countriesAround } from '../api/world.ts';
import { getPointer, warmPack } from '../atlas/live.ts';
import { view } from '../map/view.ts';
import { fmtN } from '../nav/phrases.ts';
import { warmRules } from '../search/categories.ts';
import { gazetteer } from '../search/gazetteer.ts';
import { me } from './app.ts';
import { conn, netInfo } from './net.ts';

const calm = (fn: () => void) => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => fn(), { timeout: 3000 }); else setTimeout(fn, 150); };
const around = () => { const at = me() ?? (view.map && view.map.getZoom() > 5 ? view.center : null); return at ? countriesAround(at, 3000).slice(0, 2) : []; };
const packs = (spend: boolean) => { for (const cc of around()) void warmPack(cc, spend).catch(() => {}); };
const free = () => /^(wifi|ethernet)$/.test(netInfo.value.type ?? '') && !netInfo.value.metered;

/** Con la aplicación recién abierta y ya quieta. */
export function warmStart(): void {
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
