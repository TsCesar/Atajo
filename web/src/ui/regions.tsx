import { listAnd, msg, when } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { host } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { loadCatalog, type CatalogEntry } from '../offline/catalog.ts';
import { loadWorld, type World } from '../offline/world.ts';
import { lookUpdates, updateBytes } from '../state/updates.ts';
import { bornFrom, DownloadCard, mb } from './download.tsx';
import { WorldPicker } from './world.tsx';
import { checkRegion, damaged, foreign, installed, refreshRegions, unload, type RegionManifest } from '../offline/regions.ts';
import { countryName } from '../api/world.ts';
import { deleteRegion, regions as tileZones, type Region } from '../offline/tiles.ts';
import { back, say } from '../state/app.ts';
import { downloads, lastError, repair, startGroup, startPackage, tileJob } from '../state/downloads.ts';
import { set, settings } from '../state/settings.ts';
import { Btn, Icon, Row, Toggle } from './kit.tsx';
import { Page } from './panels.tsx';
import { fmtDay } from '../nav/phrases.ts';

/** Lo que hay que bajar para ponerlo al día. De los mapas no se sabe de antemano: se comparan por trozos al empezar. */
const asked = (l: CatalogEntry[]) => (l.every((e) => e.kind === 'lugares') ? ` (${mb(updateBytes(l))})` : '');
const fmtDate = (s?: string | null) => (s ? fmtDay(s) : 'fecha desconocida');

export function Offline() {
  const maps = useSignal<Region[]>([]), space = useSignal<{ free: number; total: number; regions: number } | null>(null), world = useSignal<World | null>(null), old = useSignal<CatalogEntry[]>([]), fresh = useSignal<CatalogEntry[]>([]);
  const confirm = useSignal(''), open = useSignal(''), checking = useSignal(''), every = useSignal<CatalogEntry[]>([]);
  const loadSpace = () => {
    if (host?.storage) try { space.value = JSON.parse(host.storage()); } catch { /* nada */ }
    else navigator.storage?.estimate?.().then((e) => (space.value = { free: (e.quota ?? 0) - (e.usage ?? 0), total: e.quota ?? 0, regions: e.usage ?? 0 })).catch(() => {});
  };
  useEffect(() => {
    void refreshRegions();
    tileZones().then((r) => (maps.value = r));
    void loadWorld().then((w) => (world.value = w.world));
    loadSpace();
  }, [installed.value.length, tileJob.value?.state]);

  // Versiones nuevas de lo descargado: mapas mundiales y lugares; los paquetes de la RC2, con su catálogo
  useEffect(() => {
    void (async () => {
      const mine = installed.value, l = await lookUpdates(world.value);
      every.value = l.every;
      fresh.value = l.fresh;
      if (mine.some((r) => !r.cc)) old.value = (await loadCatalog()).entries;
    })();
  }, [installed.value, world.value, damaged.value]);
  const del = async (r: RegionManifest) => {
    if (confirm.value !== r.id) { confirm.value = r.id; return; }
    confirm.value = '';
    unload(r.id);
    if (host?.regionDelete?.(r.id)) say(`${r.name}: borrada`);
    void refreshRegions();
    loadSpace();
  };
  const update = (r: RegionManifest) => fresh.value.find((e) => e.id === r.id) ?? (r.cc ? undefined : old.value.find((e) => e.id === r.id && (e.version ?? '') > (r.version ?? '')));
  /** Una zona, la red de carreteras o los lugares de un país. */
  const one = (r: RegionManifest, sub = false) => {
    const bad = damaged.value.has(r.id), again = update(r) ?? every.value.find((e) => e.id === r.id);
    return (
      <Row key={r.id} class={sub ? 'sub' : ''} lead={<i class="dot"><Icon n={bad ? 'warning-circle' : r.kind === 'lugares' ? 'storefront' : r.kind === 'red' ? 'road-horizon' : 'path'} s={18} /></i>} title={r.name}
        sub={bad ? 'Dañado: hay que volver a descargarlo' : `${KIND[r.kind] ?? `Rutas, búsqueda${r.files['map.pmtiles'] ? ' y mapa' : ''}`} · ${r.disk ? mb(r.disk) : ''}${r.version ? ` · datos del ${fmtDate(r.version)}` : ""}${update(r) ? ` · hay una versión nueva${asked([update(r)!])}` : ''}`}
        end={<>
          {bad ? (again && <Btn n="arrows-clockwise" label="Reparar" kind="main" onClick={(e) => { const why = repair(again); if (why) say(why); else bornFrom(e.currentTarget as Element); }} />)
            : update(r) ? <Btn n="arrows-clockwise" label={`Actualizar ${r.name}`} hideLabel kind="plain" onClick={(e) => { const why = startPackage(update(r)!); if (why) say(why); else bornFrom(e.currentTarget as Element); }} />
              : sub && host?.regionCheck && <Btn n="shield-check" label={checking.value === r.id ? 'Comprobando' : `Comprobar ${r.name}`} hideLabel={checking.value !== r.id} kind="plain" disabled={!!checking.value} onClick={() => { checking.value = r.id; void checkRegion(r.id).then((ok) => { checking.value = ''; say(ok ? `${r.name}: todo en orden` : ok === false ? `${r.name}: hay un fichero dañado. Pulsa «Reparar»` : 'No se ha podido comprobar'); }); }} />}
          <Btn n="trash" label={confirm.value === r.id ? `Confirmar: borrar ${r.name}` : `Borrar ${r.name}`} hideLabel={confirm.value !== r.id} kind={confirm.value === r.id ? 'main' : 'plain'} onClick={() => void del(r)} />
        </>}
        onClick={() => { back(); view.bounds(r.bbox); }} />
    );
  };
  // Lo de un mismo país va junto: las nueve provincias de Castilla y León y sus carreteras no son diez cosas para quien las usa
  const groups = new Map<string, RegionManifest[]>();
  for (const r of installed.value) { const k = r.cc && !(r.ccs && r.ccs.length > 1) ? r.cc : `:${r.id}`, l = groups.get(k); if (l) l.push(r); else groups.set(k, [r]); }
  const KIND: Record<string, string> = { mapa: 'Mapa', red: 'Carreteras principales para unir zonas', lugares: 'Lugares, con sus horarios', prueba: 'Datos de prueba: no sirven para navegar' };

  const any = installed.value.length > 0 || maps.value.length > 0 || foreign.value.length > 0, sum = fresh.value.reduce((t, e) => t + Object.values(e.files).reduce((x, f) => x + f.size, 0), 0);
  const own = (
    <section class="set">
      <h3 class="sec">En el teléfono</h3>
      <div class="card">
        {space.value && space.value.total > 0 && (
          <div class="space" aria-label="Espacio de almacenamiento">
            <div class="space-bar"><i style={{ width: `${Math.min(100, (space.value.regions / Math.max(1, space.value.total)) * 100)}%` }} /></div>
            <p class="fine">Mapas: {mb(space.value.regions)} · Libre en el teléfono: {mb(space.value.free)}</p>
          </div>
        )}
        {!any && <p class="empty">Todavía no has descargado nada.</p>}
        {[...groups].map(([cc, l]) => {
          if (l.length === 1) return one(l[0]);
          const parts = l.filter((r) => r.kind !== 'red' && r.kind !== 'lugares'), size = l.reduce((s, r) => s + (r.disk ?? 0), 0), ups = l.map(update).filter((e): e is CatalogEntry => !!e), key = `grupo:${cc}`, name = countryName(cc), on = open.value === cc, dates = parts.map((r) => r.version ?? '').sort();
          const what = listAnd([parts.length === 1 ? parts[0].name : parts.length ? msg('mapas.zonas', { n: parts.length }) : '', l.some((r) => r.kind === 'lugares') ? msg('mapas.lugares') : ''].filter(Boolean));
          return (
            <div key={cc} class="own-group">
              <Row lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={name} sub={`${what} · ${mb(size)}${dates[0] ? ` · datos del ${fmtDate(dates[0])}` : ''}${l.some((r) => damaged.value.has(r.id)) ? ' · hay un fichero dañado' : ups.length ? ` · hay una versión nueva${asked(ups)}` : ''}`}
                end={<>
                  {ups.length > 0 && <Btn n="arrows-clockwise" label={`Actualizar ${name}`} hideLabel kind="plain" onClick={(e) => { const why = startGroup({ id: `actualizar-${cc.toLowerCase()}`, name: `Actualización de ${name}`, kind: 'pais', bbox: l[0].bbox, members: ups.map((e) => e.id) }, ups); if (why) say(why); else bornFrom(e.currentTarget as Element); }} />}
                  <Btn n={on ? 'caret-up' : 'caret-down'} label={on ? `Plegar ${name}` : `Ver qué hay de ${name}`} hideLabel kind="plain" onClick={() => (open.value = on ? '' : cc)} />
                  <Btn n="trash" label={confirm.value === key ? `Confirmar: borrar todo ${name}` : `Borrar todo ${name}`} hideLabel={confirm.value !== key} kind={confirm.value === key ? 'main' : 'plain'} onClick={() => { if (confirm.value !== key) return void (confirm.value = key); confirm.value = ''; for (const r of l) { unload(r.id); host?.regionDelete?.(r.id); } say(`${name}: borrado`); void refreshRegions(); loadSpace(); }} />
                </>}
                onClick={() => (open.value = on ? '' : cc)} />
              {on && l.map((r) => one(r, true))}
            </div>
          );
        })}
        {foreign.value.map((r) => <Row key={r.id} lead={<i class="dot"><Icon n="warning-circle" s={18} /></i>} title={r.name ?? r.id} sub="Hecho para otra versión de Atajo: no se puede usar en esta" end={<Btn n="trash" label={`Borrar ${r.name ?? r.id}`} hideLabel kind="plain" onClick={() => { host?.regionDelete?.(r.id); void refreshRegions(); loadSpace(); }} />} />)}
        {maps.value.map((r) => (
          <Row key={r.id} lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={r.name} sub={`Solo mapa · ${mb(r.bytes)}, del ${when(r.t)}${Date.now() - r.t > 21 * 864e5 ? ' · conviene actualizarlo' : ''}`}
            end={<Btn n="trash" label={`Borrar ${r.name}`} hideLabel kind="plain" onClick={() => deleteRegion(r.id).then(() => tileZones()).then((l) => (maps.value = l))} />}
            onClick={() => { back(); view.bounds(r.box); }} />
        ))}
        <Toggle on={settings.value.offlineWifiOnly} label="Descargar solo con wifi" sub="Con datos móviles, las descargas esperan sin gastar" onChange={(v) => set({ offlineWifiOnly: v })} />
      </div>
      {fresh.value.length > 1 && <Btn n="arrows-clockwise" kind="main" class="more" label={`Actualizar todo (${mb(sum)} como mucho)`} onClick={(e) => { const why = startGroup({ id: 'actualizar', name: 'Actualización de mapas', kind: 'zona', bbox: fresh.value[0].bbox, members: fresh.value.map((x) => x.id) }, fresh.value); if (why) say(why); else bornFrom(e.currentTarget as Element); }} />}
      <p class="fine">Con una zona descargada puedes ver el mapa, calcular y recalcular rutas, añadir paradas y buscar sin conexión. © OpenStreetMap, OpenMapTiles.</p>
    </section>
  );
  return (
    <Page title="Mapas sin conexión" ground>
      {(lastError.value || downloads.value.length > 0) && (
        <section class="set dl-set">
          {lastError.value && <p class="dl-error">{lastError.value}</p>}
          {downloads.value.map((d) => <DownloadCard key={d.key} d={d} />)}
        </section>
      )}
      <WorldPicker>{own}</WorldPicker>
    </Page>
  );
}
