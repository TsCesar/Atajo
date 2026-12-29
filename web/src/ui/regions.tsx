import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { host } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { loadCatalog, type CatalogEntry } from '../offline/catalog.ts';
import { loadWorld, type World } from '../offline/world.ts';
import { lookUpdates, updateBytes } from '../state/updates.ts';
import { mb, WorldPicker } from './world.tsx';
import { checkRegion, damaged, foreign, installed, refreshRegions, unload, type RegionManifest } from '../offline/regions.ts';
import { countryName } from '../api/world.ts';
import { deleteRegion, regions as tileZones, type Region } from '../offline/tiles.ts';
import { back, say } from '../state/app.ts';
import { netInfo } from '../state/net.ts';
import { cancelCombo, cancelGroup, cancelPackage, cancelTiles, comboState, dismissGroup, groupJobs, groupState, lastError, metered, pauseGroup, pauseCombo, pausePackage, pauseTiles, pkgJobs, repair, resumeCombo, resumeGroup, resumePackage, resumeTiles, startGroup, startPackage, tileJob, useData, type GroupJob, type PkgJob, type TileJob } from '../state/downloads.ts';
import { set, settings } from '../state/settings.ts';
import { Btn, Icon, Row, Toggle } from './kit.tsx';
import { Page } from './panels.tsx';

const speedOf = (b: number) => (b >= 1e6 ? `${(b / 1e6).toFixed(1).replace('.', ',')} MB/s` : `${Math.round(b / 1e3)} kB/s`);
const etaOf = (s: number) => (s < 0 ? '' : s < 60 ? 'menos de un minuto' : s < 3600 ? `unos ${Math.round(s / 60)} min` : `unas ${Math.round(s / 360) / 10} h`.replace('.', ','));
const STATE: Record<string, string> = {
  queued: 'En cola', downloading: 'Descargando', paused: 'En pausa', waiting: 'Esperando a una red wifi', verifying: 'Comprobando que está completa',
  done: 'Completa', error: 'Error', cancelled: 'Cancelada', capped: 'Parte completa hasta el tope de 50 MB',
};
const stateOf = (s: string) => (s === 'waiting' && !netInfo.value.online ? 'Esperando a tener conexión' : STATE[s] ?? s);
/** Espera a una wifi habiendo datos móviles: se puede seguir con ellos, solo esta descarga. */
const OnData = ({ state, ids }: { state: string; ids: string[] }) => (state === 'waiting' && netInfo.value.online && metered.value ? <Btn n="download-simple" label="Usar datos móviles" onClick={() => useData(ids)} /> : null);
/** Lo que hay que bajar para ponerlo al día. De los mapas no se sabe de antemano: se comparan por trozos al empezar. */
const asked = (l: CatalogEntry[]) => (l.every((e) => e.kind === 'lugares') ? ` (${mb(updateBytes(l))})` : '');
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : 'fecha desconocida');

function Progress({ name, state, done, total, speed, eta, bytes, error, actions }: { name: string; state: string; done: number; total: number; speed: number; eta: number; bytes?: number; error?: string; actions: preact.ComponentChildren }) {
  const pct = total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0;
  return (
    <div class="dl-card" role="group" aria-label={`Descarga de ${name}`}>
      <div class="dl-head"><b>{name}</b><span>{pct} %</span></div>
      <progress max={100} value={pct} aria-label={`${pct} por ciento`} />
      <p class="dl-meta">
        {stateOf(state)}
        {state === 'downloading' && speed > 0 && ` · ${speedOf(speed)}`}
        {state === 'downloading' && eta >= 0 && ` · quedan ${etaOf(eta)}`}
        {bytes !== undefined ? ` · ${mb(bytes)}` : total > 1000 ? ` · ${mb(done)} de ${mb(total)}` : ''}
      </p>
      {error && <p class="dl-error">{error}</p>}
      <div class="dl-acts">{actions}</div>
    </div>
  );
}

function PkgRow({ j }: { j: PkgJob }) {
  const active = j.state === 'downloading' || j.state === 'queued' || j.state === 'waiting' || j.state === 'verifying';
  return (
    <Progress name={j.name} state={j.state} done={j.done} total={j.total} speed={j.speed} eta={j.eta} error={j.error || undefined} actions={<>
      <OnData state={j.state} ids={[j.id]} />
      {active ? <Btn n="pause" label="Pausar" onClick={() => pausePackage(j.id)} /> : <Btn n="play" label="Reanudar" kind="main" onClick={() => resumePackage(j.id)} />}
      <Btn n="x" label="Cancelar" onClick={() => cancelPackage(j.id)} />
    </>} />
  );
}

function GroupRow({ g }: { g: GroupJob }) {
  const st = groupState(g);
  const active = st.state === 'downloading' || st.state === 'queued' || st.state === 'waiting' || st.state === 'verifying';
  return (
    <Progress name={g.name} state={st.state} done={st.done} total={st.total} speed={st.speed} eta={st.eta} error={st.error || undefined} actions={<>
      <OnData state={st.state} ids={g.members} />
      {st.state === 'done' ? <Btn n="check" label="Hecho" onClick={() => dismissGroup(g.id)} /> : active ? <Btn n="pause" label="Pausar" onClick={() => pauseGroup(g)} /> : <Btn n="play" label="Reanudar" kind="main" onClick={() => resumeGroup(g)} />}
      {st.state !== 'done' && <Btn n="x" label="Cancelar" onClick={() => cancelGroup(g)} />}
    </>} />
  );
}

function TileRow({ j }: { j: TileJob }) {
  const g = j.with ? groupJobs.value.find((x) => x.id === j.with) : undefined;
  if (g) {
    const s = comboState(j, g), going = ['downloading', 'queued', 'waiting', 'verifying'].includes(s.state);
    return (
      <Progress name={j.name} state={s.state} done={s.done} total={s.total} speed={s.speed} eta={s.eta} error={s.error || undefined} actions={<>
        <OnData state={s.state} ids={g.members} />
        {s.state === 'done' ? <Btn n="check" label="Hecho" onClick={() => { cancelTiles(); dismissGroup(g.id); }} /> : going ? <Btn n="pause" label="Pausar" onClick={() => pauseCombo(g)} /> : <Btn n="play" label="Reanudar" kind="main" onClick={() => resumeCombo(g)} />}
        {s.state !== 'done' && <Btn n="x" label="Cancelar" onClick={() => cancelCombo(g)} />}
      </>} />
    );
  }
  return (
    <Progress name={j.parts > 1 ? `Mapa de ${j.name} · parte ${j.part} de ${j.parts}` : `Mapa de ${j.name}`} state={j.state} done={j.done} total={j.total} speed={j.speed} eta={j.eta} bytes={j.bytes} error={j.error} actions={<>
      <OnData state={j.state} ids={[]} />
      {j.state === 'downloading' && <Btn n="pause" label="Pausar" onClick={pauseTiles} />}
      {(j.state === 'paused' || j.state === 'error' || j.state === 'capped') && <Btn n="play" label={j.state === 'capped' ? 'Seguir con lo que falta' : 'Reanudar'} kind="main" onClick={resumeTiles} />}
      {j.state !== 'done' ? <Btn n="x" label="Cancelar" onClick={cancelTiles} /> : <Btn n="check" label="Hecho" onClick={cancelTiles} />}
    </>} />
  );
}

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
          {bad ? (again && <Btn n="arrows-clockwise" label="Reparar" kind="main" onClick={() => { const why = repair(again); if (why) say(why); }} />)
            : update(r) ? <Btn n="arrows-clockwise" label={`Actualizar ${r.name}`} hideLabel kind="plain" onClick={() => { const why = startPackage(update(r)!); if (why) say(why); }} />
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

  return (
    <Page title="Mapas sin conexión">
      {space.value && space.value.total > 0 && (
        <div class="space" aria-label="Espacio de almacenamiento">
          <div class="space-bar"><i style={{ width: `${Math.min(100, (space.value.regions / Math.max(1, space.value.total)) * 100)}%` }} /></div>
          <p class="fine">Mapas: {mb(space.value.regions)} · Libre en el teléfono: {mb(space.value.free)}</p>
        </div>
      )}
      {lastError.value && <p class="dl-error">{lastError.value}</p>}
      {(pkgJobs.value.length > 0 || tileJob.value || groupJobs.value.length > 0) && <h3 class="sec">Descargas</h3>}
      {groupJobs.value.filter((g) => tileJob.value?.with !== g.id).map((g) => <GroupRow key={g.id} g={g} />)}
      {pkgJobs.value.filter((j) => !groupJobs.value.some((g) => g.members.includes(j.id))).map((j) => <PkgRow key={j.id} j={j} />)}
      {tileJob.value && <TileRow j={tileJob.value} />}

      <h3 class="sec">Descargado</h3>
      {!installed.value.length && !maps.value.length && <p class="empty">Todavía no has descargado nada.</p>}
      {[...groups].map(([cc, l]) => {
        if (l.length === 1) return one(l[0]);
        const parts = l.filter((r) => r.kind !== 'red' && r.kind !== 'lugares'), size = l.reduce((s, r) => s + (r.disk ?? 0), 0), ups = l.map(update).filter((e): e is CatalogEntry => !!e), key = `grupo:${cc}`, name = countryName(cc), on = open.value === cc, dates = parts.map((r) => r.version ?? '').sort();
        const what = [parts.length === 1 ? parts[0].name : parts.length ? `${parts.length} zonas` : '', l.some((r) => r.kind === 'lugares') ? 'lugares' : ''].filter(Boolean).join(' y ');
        return (
          <div key={cc} class="own-group">
            <Row lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={name} sub={`${what} · ${mb(size)}${dates[0] ? ` · datos del ${fmtDate(dates[0])}` : ''}${l.some((r) => damaged.value.has(r.id)) ? ' · hay un fichero dañado' : ups.length ? ` · hay una versión nueva${asked(ups)}` : ''}`}
              end={<>
                {ups.length > 0 && <Btn n="arrows-clockwise" label={`Actualizar ${name}`} hideLabel kind="plain" onClick={() => { const why = startGroup({ id: `actualizar-${cc.toLowerCase()}`, name: `Actualización de ${name}`, kind: 'pais', bbox: l[0].bbox, members: ups.map((e) => e.id) }, ups); if (why) say(why); }} />}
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
        <Row key={r.id} lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={r.name} sub={`Solo mapa · ${mb(r.bytes)}, del ${new Date(r.t).toLocaleDateString('es-ES')}${Date.now() - r.t > 21 * 864e5 ? ' · conviene actualizarlo' : ''}`}
          end={<Btn n="trash" label={`Borrar ${r.name}`} hideLabel kind="plain" onClick={() => deleteRegion(r.id).then(() => tileZones()).then((l) => (maps.value = l))} />}
          onClick={() => { back(); view.bounds(r.box); }} />
      ))}

      {fresh.value.length > 1 && <Btn n="arrows-clockwise" kind="main" label={`Actualizar todo (${mb(fresh.value.reduce((t, e) => t + Object.values(e.files).reduce((x, f) => x + f.size, 0), 0))} como mucho)`} onClick={() => { const why = startGroup({ id: 'actualizar', name: 'Actualización de mapas', kind: 'zona', bbox: fresh.value[0].bbox, members: fresh.value.map((e) => e.id) }, fresh.value); if (why) say(why); }} />}

      <h3 class="sec">Añadir</h3>
      <WorldPicker />
      <Toggle on={settings.value.offlineWifiOnly} label="Descargar solo con wifi" sub="Con datos móviles, las descargas esperan sin gastar" onChange={(v) => set({ offlineWifiOnly: v })} />
      <p class="fine">Con una zona descargada puedes ver el mapa, calcular y recalcular rutas, añadir paradas y buscar sin conexión. © OpenStreetMap, OpenMapTiles.</p>
    </Page>
  );
}
