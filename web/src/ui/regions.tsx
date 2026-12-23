import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { host } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { chunk, groupSize, loadCatalog, planParts, searchZones, spainZones, tileCount, tilesOf, TILE_BYTES, zonesAt, type BBox, type CatalogEntry, type CatalogGroup, type Zone } from '../offline/catalog.ts';
import { installed, refreshRegions, unload, type RegionManifest } from '../offline/regions.ts';
import { deleteRegion, regions as tileZones, tilesAlong, type Region } from '../offline/tiles.ts';
import { back, me, plan, say } from '../state/app.ts';
import { cancelGroup, cancelPackage, cancelTiles, dismissGroup, groupJobs, groupState, lastError, pauseGroup, pausePackage, pauseTiles, pkgJobs, resumeGroup, resumeTiles, startGroup, startPackage, startTiles, tileJob, type GroupJob, type PkgJob, type TileJob } from '../state/downloads.ts';
import { session } from '../state/nav.ts';
import { set, settings } from '../state/settings.ts';
import { Btn, Icon, Row, Toggle } from './kit.tsx';
import { Page } from './panels.tsx';

/** Tamaño legible; el número y la unidad no se separan al partir la línea. */
const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')}\u00a0GB` : b >= 1e6 ? `${Math.round(b / 1e6)}\u00a0MB` : `${Math.max(1, Math.round(b / 1e3))}\u00a0kB`);
const speedOf = (b: number) => (b >= 1e6 ? `${(b / 1e6).toFixed(1).replace('.', ',')} MB/s` : `${Math.round(b / 1e3)} kB/s`);
const etaOf = (s: number) => (s < 0 ? '' : s < 60 ? 'menos de un minuto' : s < 3600 ? `unos ${Math.round(s / 60)} min` : `unas ${Math.round(s / 360) / 10} h`.replace('.', ','));
const STATE: Record<string, string> = {
  queued: 'En cola', downloading: 'Descargando', paused: 'En pausa', waiting: 'Esperando a una red wifi', verifying: 'Comprobando que está completa',
  done: 'Completa', error: 'Error', cancelled: 'Cancelada', capped: 'Parte completa hasta el tope de 50 MB',
};
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : 'fecha desconocida');

function Progress({ name, state, done, total, speed, eta, bytes, error, actions }: { name: string; state: string; done: number; total: number; speed: number; eta: number; bytes?: number; error?: string; actions: preact.ComponentChildren }) {
  const pct = total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0;
  return (
    <div class="dl-card" role="group" aria-label={`Descarga de ${name}`}>
      <div class="dl-head"><b>{name}</b><span>{pct} %</span></div>
      <progress max={100} value={pct} aria-label={`${pct} por ciento`} />
      <p class="dl-meta">
        {STATE[state] ?? state}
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
      {active ? <Btn n="pause" label="Pausar" onClick={() => pausePackage(j.id)} /> : <Btn n="play" label="Reanudar" kind="main" onClick={() => host?.download?.(JSON.stringify({ id: j.id, wifiOnly: settings.value.offlineWifiOnly }))} />}
      <Btn n="x" label="Cancelar" onClick={() => cancelPackage(j.id)} />
    </>} />
  );
}

function GroupRow({ g }: { g: GroupJob }) {
  const st = groupState(g);
  const active = st.state === 'downloading' || st.state === 'queued' || st.state === 'waiting' || st.state === 'verifying';
  return (
    <Progress name={g.name} state={st.state} done={st.done} total={st.total} speed={st.speed} eta={st.eta} error={st.error || undefined} actions={<>
      {st.state === 'done' ? <Btn n="check" label="Hecho" onClick={() => dismissGroup(g.id)} /> : active ? <Btn n="pause" label="Pausar" onClick={() => pauseGroup(g)} /> : <Btn n="play" label="Reanudar" kind="main" onClick={() => resumeGroup(g)} />}
      {st.state !== 'done' && <Btn n="x" label="Cancelar" onClick={() => cancelGroup(g)} />}
    </>} />
  );
}

function TileRow({ j }: { j: TileJob }) {
  return (
    <Progress name={j.parts > 1 ? `Mapa de ${j.name} · parte ${j.part} de ${j.parts}` : `Mapa de ${j.name}`} state={j.state} done={j.done} total={j.total} speed={j.speed} eta={j.eta} bytes={j.bytes} error={j.error} actions={<>
      {j.state === 'downloading' && <Btn n="pause" label="Pausar" onClick={pauseTiles} />}
      {(j.state === 'paused' || j.state === 'error' || j.state === 'capped') && <Btn n="play" label={j.state === 'capped' ? 'Seguir con lo que falta' : 'Reanudar'} kind="main" onClick={resumeTiles} />}
      {j.state !== 'done' ? <Btn n="x" label="Cancelar" onClick={cancelTiles} /> : <Btn n="check" label="Hecho" onClick={cancelTiles} />}
    </>} />
  );
}

/** «A, B y C» */
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0] ?? '');

const latest = (g: CatalogGroup, entries: CatalogEntry[]) => g.members.map((m) => entries.find((e) => e.id === m)?.version ?? '').sort().pop() || null;

/** Comunidad o España: mapa, rutas y búsqueda en una sola descarga. */
function GroupDetail({ g, entries, onClose }: { g: CatalogGroup; entries: CatalogEntry[]; onClose: () => void }) {
  const size = groupSize(g, entries, installed.value);
  const provs = g.members.filter((m) => entries.find((e) => e.id === m)?.kind === 'provincia').length;
  const map = g.members.filter((m) => entries.find((e) => e.id === m)?.files['map.pmtiles']).length;
  const red = g.members.includes('espana-red-principal');
  const running = groupJobs.value.some((x) => x.id === g.id && groupState(x).state !== 'done');
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{g.name}</b><Btn n="x" label="Cerrar" hideLabel kind="plain" onClick={onClose} /></div>
      <p class="fine">Una sola descarga con todo lo necesario para usar Atajo sin conexión: {[map ? (map > 1 ? `el mapa de ${map} comunidades` : 'el mapa') : '', provs ? `rutas y búsqueda de ${provs} ${provs === 1 ? 'provincia' : 'provincias'}` : '', red ? 'la red principal de España para rutas entre regiones' : ''].filter(Boolean).join(', ')}. Datos de OpenStreetMap del {fmtDate(latest(g, entries))}.</p>
      {!!g.missing?.length && <p class="fine warn">Todavía no están publicadas las rutas y la búsqueda sin conexión de {list(g.missing)}: allí verás el mapa, pero sin internet no se podrán calcular rutas nuevas.</p>}
      <p class="fine">{size.missing < size.total ? `Ya tienes parte: faltan ${mb(size.missing)} de ${mb(size.total)}.` : `Tamaño: ${mb(size.total)}.`} {settings.value.offlineWifiOnly ? 'Se descargará con wifi.' : ''}</p>
      {size.missing === 0 ? <p class="fine"><Icon n="check" s={16} /> Ya está descargada y al día.</p> : (
        <Btn n="download-simple" label={running ? 'Descargando…' : size.missing < size.total ? `Completar ${g.name} (${mb(size.missing)})` : `Descargar ${g.name} (${mb(size.total)})`} kind="main" disabled={running} onClick={() => { const why = startGroup(g, entries); if (why) say(why); else onClose(); }} />
      )}
    </div>
  );
}

/** Lo que se puede descargar de una zona: paquete con rutas (si lo hay) y el mapa por partes. */
function ZoneDetail({ z, pkg, group, onGroup, onClose }: { z: { name: string; box: BBox | null; tiles?: string[]; kind: string }; pkg?: CatalogEntry; group?: CatalogGroup; onGroup: (g: CatalogGroup) => void; onClose: () => void }) {
  const parts = z.tiles ? chunk(z.tiles).map((list) => ({ box: null as BBox | null, list })) : planParts(z.box!).map((box) => ({ box, list: tilesOf(box) }));
  const total = z.tiles ? z.tiles.length : tileCount(z.box!);
  const busy = tileJob.value && tileJob.value.state !== 'done';
  const pkgSize = pkg ? Object.values(pkg.files).reduce((s, f) => s + f.size, 0) : 0;
  const have = pkg && installed.value.find((r) => r.id === pkg.id);
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{z.name}</b><Btn n="x" label="Cerrar" hideLabel kind="plain" onClick={onClose} /></div>
      <h4>Rutas y búsqueda sin conexión</h4>
      {pkg ? (
        <>
          <p class="fine">Paquete «{pkg.name}», datos de OpenStreetMap del {fmtDate(pkg.version)}: {mb(pkgSize)}. Calcula rutas nuevas, recalcula y busca direcciones y sitios sin internet.</p>
          {have && have.version === pkg.version ? <p class="fine"><Icon n="check" s={16} /> Ya está descargada y al día.</p> : (
            <Btn n="download-simple" label={have ? 'Actualizar la región' : `Descargar la región (${mb(pkgSize)})`} kind="main" onClick={() => { const why = startPackage(pkg); if (why) say(why); }} />
          )}
        </>
      ) : <p class="fine">Todavía no hay un paquete publicado para esta zona. Sin conexión verás el mapa y seguirás la ruta que ya tengas, pero no se podrán calcular rutas nuevas. Cómo se publican: docs/regiones.md.</p>}
      {group && (
        <>
          <h4>Con el mapa, en una sola descarga</h4>
          <p class="fine">{z.name} está en {group.name}: su descarga trae de una vez {group.missing?.length ? 'lo publicado de la comunidad (falta parte, ver detalles)' : 'el mapa, las rutas y la búsqueda de toda la comunidad'}.</p>
          <Btn n="map-trifold" label={`Ver la descarga de ${group.name}`} onClick={() => onGroup(group)} />
        </>
      )}
      {/* El mapa de OpenFreeMap por partes solo para lo que no está en las regiones publicadas (sus condiciones piden partes que empiece la persona) */}
      {(!group || parts.length === 1) && <h4>{group ? 'Solo el mapa de esta zona' : 'Solo el mapa'}</h4>}
      {(!group || parts.length === 1) && <p class="fine">{total.toLocaleString('es-ES')} teselas (unos {mb(total * TILE_BYTES)}) de OpenFreeMap. {parts.length > 1 ? `Esta zona no tiene región publicada; OpenFreeMap admite descargas de hasta 3.000 teselas y 50 MB, así que va en ${parts.length} partes que empiezas tú.` : 'Cabe en una sola descarga.'}</p>}
      {(!group || parts.length === 1) && <div class="parts">
        {parts.map((p, i) => (
          <Btn key={i} n="download-simple" label={parts.length > 1 ? `Parte ${i + 1} de ${parts.length}` : 'Descargar el mapa'} disabled={!!busy} onClick={() => void startTiles({ key: `${z.kind}:${z.name}:${i}`, name: z.name, part: i + 1, parts: parts.length, box: p.box, list: p.list })} />
        ))}
      </div>}
    </div>
  );
}

export function Offline() {
  const zones = useSignal<Zone[]>([]), q = useSignal(''), catalog = useSignal<CatalogEntry[]>([]), catalogNote = useSignal(''), groups = useSignal<CatalogGroup[]>([]);
  const pickGroup = useSignal<CatalogGroup | null>(null);
  const maps = useSignal<Region[]>([]), space = useSignal<{ free: number; total: number; regions: number } | null>(null);
  const pick = useSignal<{ name: string; box: BBox | null; tiles?: string[]; kind: string; pkg?: CatalogEntry } | null>(null);
  const confirm = useSignal('');
  const loadSpace = () => {
    if (host?.storage) try { space.value = JSON.parse(host.storage()); } catch { /* nada */ }
    else navigator.storage?.estimate?.().then((e) => (space.value = { free: (e.quota ?? 0) - (e.usage ?? 0), total: e.quota ?? 0, regions: e.usage ?? 0 })).catch(() => {});
  };
  useEffect(() => {
    void refreshRegions();
    tileZones().then((r) => (maps.value = r));
    spainZones().then((z) => (zones.value = z)).catch(() => {});
    loadCatalog().then((c) => {
      catalog.value = c.entries;
      groups.value = c.groups;
      catalogNote.value = c.cached ? 'Catálogo guardado (sin conexión)' : c.failed && !c.entries.length ? 'No se ha podido leer el catálogo de regiones' : '';
    });
    loadSpace();
  }, [installed.value.length, tileJob.value?.state]);

  const here = me();
  const local = here ? zonesAt(zones.value, here) : [];
  const route = session.value?.route ?? plan.value.routes[plan.value.sel];
  const hits = q.value.trim().length >= 2 ? searchZones(zones.value, q.value) : [];
  const pkgHits = q.value.trim().length >= 2 ? catalog.value.filter((e) => e.name.toLowerCase().includes(q.value.trim().toLowerCase())) : catalog.value;
  const center = (b: BBox): [number, number] => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const within = (b: BBox, p: [number, number]) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
  const areaOf = (b: BBox) => (b[2] - b[0]) * (b[3] - b[1]);
  /** La comunidad que corresponde a una zona (o España si la zona es mayor que cualquier comunidad). */
  const groupFor = (z: { box: BBox | null; kind: string }) => {
    if (!z.box) return undefined;
    const c = center(z.box);
    return groups.value.filter((g) => g.kind === 'comunidad' && within(g.bbox, c)).sort((a, b) => areaOf(a.bbox) - areaOf(b.bbox))[0];
  };
  const espana = groups.value.find((g) => g.id === 'espana');
  const pkgFor = (box: BBox) => catalog.value.filter((e) => e.bbox[0] <= box[0] && e.bbox[1] <= box[1] && e.bbox[2] >= box[2] && e.bbox[3] >= box[3]).sort((a, b) => (a.bbox[2] - a.bbox[0]) - (b.bbox[2] - b.bbox[0]))[0];
  const del = async (r: RegionManifest) => {
    if (confirm.value !== r.id) { confirm.value = r.id; return; }
    confirm.value = '';
    unload(r.id);
    if (host?.regionDelete?.(r.id)) say(`${r.name}: borrada`);
    void refreshRegions();
    loadSpace();
  };
  const update = (r: RegionManifest) => catalog.value.find((e) => e.id === r.id && (e.version ?? '') > (r.version ?? ''));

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
      {groupJobs.value.map((g) => <GroupRow key={g.id} g={g} />)}
      {pkgJobs.value.filter((j) => !groupJobs.value.some((g) => g.members.includes(j.id))).map((j) => <PkgRow key={j.id} j={j} />)}
      {tileJob.value && <TileRow j={tileJob.value} />}

      <h3 class="sec">Descargado</h3>
      {!installed.value.length && !maps.value.length && <p class="empty">Todavía no has descargado nada.</p>}
      {installed.value.map((r) => (
        <Row key={r.id} lead={<i class="dot"><Icon n="path" s={18} /></i>} title={r.name}
          sub={`${r.kind === 'mapa' ? 'Mapa' : r.kind === 'red' ? 'Rutas entre regiones' : `Rutas, búsqueda${r.files['map.pmtiles'] ? ' y mapa' : ''}`} sin conexión · ${r.disk ? mb(r.disk) : ''} · datos del ${fmtDate(r.version)}${r.kind === 'prueba' ? ' · datos de prueba: no sirven para navegar' : ''}${update(r) ? ' · hay una versión nueva' : ''}`}
          end={<>
            {update(r) && <Btn n="arrows-clockwise" label={`Actualizar ${r.name}`} hideLabel kind="plain" onClick={() => { const why = startPackage(update(r)!); if (why) say(why); }} />}
            <Btn n="trash" label={confirm.value === r.id ? `Confirmar: borrar ${r.name}` : `Borrar ${r.name}`} hideLabel={confirm.value !== r.id} kind={confirm.value === r.id ? 'main' : 'plain'} onClick={() => void del(r)} />
          </>}
          onClick={() => { back(); view.bounds(r.bbox); }} />
      ))}
      {maps.value.map((r) => (
        <Row key={r.id} lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={r.name} sub={`Solo mapa · ${mb(r.bytes)}, del ${new Date(r.t).toLocaleDateString('es-ES')}${Date.now() - r.t > 21 * 864e5 ? ' · conviene actualizarlo' : ''}`}
          end={<Btn n="trash" label={`Borrar ${r.name}`} hideLabel kind="plain" onClick={() => deleteRegion(r.id).then(() => tileZones()).then((l) => (maps.value = l))} />}
          onClick={() => { back(); view.bounds(r.box); }} />
      ))}

      <h3 class="sec">Añadir</h3>
      {pickGroup.value ? <GroupDetail g={pickGroup.value} entries={catalog.value} onClose={() => (pickGroup.value = null)} /> : pick.value ? <ZoneDetail z={pick.value} pkg={pick.value.pkg} group={groupFor(pick.value)} onGroup={(g) => { pick.value = null; pickGroup.value = g; }} onClose={() => (pick.value = null)} /> : (
        <>
          <label class="search-field">
            <Icon n="magnifying-glass" s={20} />
            <input type="search" placeholder="Comunidad, provincia, municipio o región" value={q.value} onInput={(e) => (q.value = e.currentTarget.value)} aria-label="Buscar una zona para descargar" />
          </label>
          {!q.value && espana && <Row lead={<i class="dot pink"><Icon n="map-trifold" s={18} /></i>} title="España entera" sub={`${espana.missing?.length ? 'Mapa de todas las comunidades y lo publicado de rutas y búsqueda' : 'Mapa, rutas y búsqueda de todas las comunidades'} · ${mb(groupSize(espana, catalog.value).total)}`} onClick={() => (pickGroup.value = espana)} />}
          {!q.value && local.map((z) => { const g = z.kind === 'Comunidad' ? groupFor(z) : undefined; return <Row key={z.id} lead={<i class="dot"><Icon n="gps-fix" s={18} /></i>} title={`Donde estás: ${z.name}`} sub={g ? `${z.kind} · ${g.missing?.length ? 'mapa y parte de las rutas' : 'mapa, rutas y búsqueda'} en una descarga · ${mb(groupSize(g, catalog.value).total)}` : z.kind} onClick={() => (g ? (pickGroup.value = g) : (pick.value = { name: z.name, box: z.box, kind: z.kind, pkg: pkgFor(z.box) }))} />; })}
          {!q.value && route && <Row lead={<i class="dot"><Icon n="road-horizon" s={18} /></i>} title="El corredor de tu ruta" sub="El mapa a lo largo del recorrido planificado" onClick={() => (pick.value = { name: 'Corredor de la ruta', box: null, tiles: tilesAlong(route.line.coords), kind: 'Corredor' })} />}
          {!q.value && <Row lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title="Lo que se ve en el mapa" sub="Acerca o aleja el mapa antes de entrar" onClick={() => (pick.value = { name: 'Zona del mapa', box: view.box as BBox, kind: 'Zona' })} />}
          {pkgHits.map((e) => <Row key={e.id} lead={<i class="dot"><Icon n="path" s={18} /></i>} title={e.name} sub={`${e.kind === 'mapa' ? 'Mapa' : e.kind === 'red' ? 'Red principal para rutas entre regiones' : e.kind === 'prueba' ? 'Prueba (datos antiguos, no sirven para navegar)' : 'Rutas y búsqueda'} · ${mb(Object.values(e.files).reduce((s, f) => s + f.size, 0))}`} onClick={() => (pick.value = { name: e.name, box: e.bbox, kind: 'Región', pkg: e })} />)}
          {hits.map((z) => { const g = z.kind === 'Comunidad' ? groupFor(z) : undefined; return <Row key={z.id} lead={<i class="dot"><Icon n="map-pin" s={18} /></i>} title={z.name} sub={g ? `Comunidad · ${g.missing?.length ? 'mapa y parte de las rutas' : 'mapa, rutas y búsqueda'} en una descarga · ${mb(groupSize(g, catalog.value).total)}` : z.parent ? `${z.kind} · ${z.parent}` : z.kind} onClick={() => (g ? (pickGroup.value = g) : (pick.value = { name: z.name, box: z.box, kind: z.kind, pkg: pkgFor(z.box) }))} />; })}
          {catalogNote.value && <p class="fine">{catalogNote.value}</p>}
        </>
      )}
      <Toggle on={settings.value.offlineWifiOnly} label="Descargar solo con wifi" sub="Con datos móviles, las descargas esperan sin gastar" onChange={(v) => set({ offlineWifiOnly: v })} />
      <p class="fine">Sin conexión funcionan el mapa descargado, la ruta en curso con sus indicaciones y lo último que se supo del tráfico. Con una región descargada, además, se calculan y recalculan rutas y se busca. Datos © colaboradores de OpenStreetMap (ODbL); mapa de OpenFreeMap.</p>
    </Page>
  );
}
