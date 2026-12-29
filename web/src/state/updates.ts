/**
 * Lo descargado, al día: qué hay más nuevo que lo que está en el teléfono y, si se quiere, se baja solo.
 *
 * Los lugares cambian cada semana o cada mes y pesan poco, porque solo baja lo que ha cambiado (atlas/layered.ts): por defecto se ponen al
 * día solos, siempre con wifi, con la aplicación abierta y sin una ruta en marcha. Los mapas pesan más y cambian despacio: se dice en
 * ajustes que hay otros más nuevos y los actualiza quien quiera, salvo que se elija que también vayan solos. Lo que está instalado sigue
 * sirviendo hasta que lo nuevo está entero y comprobado: de eso se ocupa el gestor de descargas.
 */
import { computed, signal } from '@preact/signals';
import { getPointer } from '../atlas/live.ts';
import { host } from '../native/bridge.ts';
import type { CatalogEntry } from '../offline/catalog.ts';
import { damaged, installed } from '../offline/regions.ts';
import { loadCountry, loadWorld, offer, placesEntry, type World } from '../offline/world.ts';
import { freeSpace, needed, pkgJobs, startPackage } from './downloads.ts';
import { power } from './graphics.ts';
import { session } from './nav.ts';
import { conn, netInfo } from './net.ts';
import { settings } from './settings.ts';

const seen = signal<CatalogEntry[]>([]), isNewer = (e: CatalogEntry) => installed.value.some((r) => r.id === e.id && (r.version ?? '') < e.version);
/** Lo que hay más nuevo que lo descargado, según la última vez que se miró. */
export const updates = computed(() => seen.value.filter(isNewer));

/** Lo publicado hoy de cada cosa descargada (`every`), y de ello lo que es más nuevo (`fresh`). */
export async function lookUpdates(world: World | null): Promise<{ every: CatalogEntry[]; fresh: CatalogEntry[] }> {
  const mine = installed.value, every: CatalogEntry[] = [], ptr = await getPointer();
  for (const r of mine) if (r.kind === 'lugares' && r.cc && ptr?.paises[r.cc]) every.push(placesEntry(r.cc, r.name.replace(/^Lugares de /, ''), ptr.paises[r.cc], r.bbox));
  for (const c of world?.paises ?? []) {
    const own = mine.filter((r) => r.cc === c.cc && r.kind !== 'lugares' && ((r.version ?? '') < c.v || damaged.value.has(r.id)));
    const d = own.length ? await loadCountry(c) : null;
    if (d) for (const e of (await offer(d, undefined, { places: false })).entries) if (own.some((r) => r.id === e.id)) every.push(e);
  }
  const fresh = every.filter(isNewer);
  seen.value = fresh;
  return { every, fresh };
}

const EVERY = 12 * 3600e3, KEY = 'al-dia';
const wifi = () => /^(wifi|ethernet)$/.test(netInfo.value.type ?? '') && !netInfo.value.metered;
const last = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch { return 0; } };
let looking = false;
/** Mira si hay algo más nuevo y baja lo que toque. Como mucho dos veces al día. */
export async function keepFresh(now = Date.now()): Promise<void> {
  if (looking || !host?.download || !installed.value.length || session.value || conn.value !== 'online' || !wifi() || power.value?.save) return;
  // Lo que se quedó a medias la vez anterior, al salir de la aplicación. Lo que ha parado la persona ya no cuenta como automático
  const half = pkgJobs.value.filter((j) => j.auto && j.state === 'paused');
  for (const j of half) host.download(JSON.stringify({ id: j.id, wifiOnly: true, auto: true }));
  if (pkgJobs.value.length) return;
  if (now - last() < EVERY && now >= last()) return;
  looking = true;
  try {
    const how = settings.value.keepFresh, { fresh } = await lookUpdates((await loadWorld().catch(() => null))?.world ?? null);
    try { localStorage.setItem(KEY, String(now)); } catch { /* sin espacio */ }
    // Lo dañado se repara cuando lo pide la persona: aquí solo se cambia lo que está bien por algo más nuevo
    const l = how === 'no' ? [] : fresh.filter((e) => (how === 'todo' || e.kind === 'lugares') && !damaged.value.has(e.id));
    for (const e of l) {
      const free = freeSpace();
      // Mientras se instala conviven lo viejo y lo nuevo
      if (session.value || !wifi() || (free !== null && free < Object.values(e.files).reduce((s, f) => s + f.size, 0) * 1.1 + 500e6)) break;
      startPackage(e, { wifiOnly: true, auto: true });
    }
  } catch { /* sin conexión o a medias: otra vez será */ } finally { looking = false; }
}
/** Cuánto hay que bajar para poner al día algo ya descargado. */
export const updateBytes = (l: CatalogEntry[]) => l.reduce((s, e) => s + needed(e), 0);
