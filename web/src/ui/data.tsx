import { importGpx } from '../state/app.ts';
import { enabled } from '../state/features.ts';
import { useSignal } from '@preact/signals';
import { CATEGORIES, groupOf } from '../api/overpass.ts';
import { serviceName } from '../api/health.ts';
import { usage } from '../api/http.ts';
import { host, on } from '../native/bridge.ts';
import { openAnyCategory, openSights, push, say } from '../state/app.ts';
import { etaModel, forgetEta } from '../state/eta.ts';
import { save, saved, set, settings } from '../state/settings.ts';
import { forgetStops, stopsMemory } from '../state/smartstops.ts';
import type { Place } from '../types.ts';
import { Btn, Icon, PlaceIcon, Row, Toggle } from './kit.tsx';
import { Page } from './panels.tsx';

/** Todas las categorías de lugares, por grupos. */
export function AllCategories() {
  const groups = new Map<string, typeof CATEGORIES>();
  for (const c of CATEGORIES) if (c.id !== 'sights') groups.set(groupOf(c), [...(groups.get(groupOf(c)) ?? []), c]);
  return (
    <Page title="Categorías">
      {enabled('explore') && (
        <button type="button" class="hero-sights" onClick={() => openSights()}>
          <i><Icon n="binoculars" s={26} /></i>
          <span><b>Qué ver cerca</b><small>Monumentos, museos, naturaleza, planes en familia y rutas de un día</small></span>
          <Icon n="caret-right" s={20} />
        </button>
      )}
      {[...groups].map(([g, list]) => (
        <section key={g}>
          <h3 class="sec">{g}</h3>
          {list.map((c) => <Row key={c.id} lead={<i class="dot"><PlaceIcon n={c.icon} s={20} /></i>} title={c.label} onClick={() => openAnyCategory(c)} />)}
        </section>
      ))}
      <p class="fine">Datos de © colaboradores de OpenStreetMap. Las farmacias de guardia no aparecen: no hay una fuente abierta y fiable con los turnos de toda España.</p>
    </Page>
  );
}

/** Peticiones a cada servicio desde este teléfono: hoy y los últimos 30 días. */
export function UsagePage() {
  const today = usage.total(1), month = usage.total(30);
  return (
    <Page title="Datos y servicios">
      <p>Cuántas veces ha consultado Atajo cada servicio desde este teléfono. Sirve para conocer el uso real; no se envía a nadie.</p>
      <h3 class="sec">Hoy</h3>
      {today.length ? today.map(([h, n]) => <Row key={h} title={serviceName(h)} end={<b>{n}</b>} />) : <p class="empty">Ninguna consulta todavía.</p>}
      <h3 class="sec">Últimos 30 días</h3>
      {month.map(([h, n]) => <Row key={h} title={serviceName(h)} sub={h} end={<b>{n}</b>} />)}
    </Page>
  );
}

const MAX_IMPORT = 2000;
/** Lee una copia exportada: solo sitios con nombre y coordenadas válidas; lo demás se ignora. */
export function parseBackup(text: string): Partial<ReturnType<typeof saved.peek>> | null {
  let j: any;
  try {
    j = JSON.parse(text);
  } catch {
    return null;
  }
  if (!j || typeof j !== 'object' || j.app !== 'atajo') return null;
  const place = (p: any): Place | null => {
    if (!p || typeof p.name !== 'string' || !Array.isArray(p.at)) return null;
    const [lng, lat] = p.at.map(Number);
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { id: String(p.id ?? `pt:${lng},${lat}`).slice(0, 80), name: p.name.slice(0, 120), kind: typeof p.kind === 'string' ? p.kind.slice(0, 60) : undefined, icon: typeof p.icon === 'string' && /^[a-z-]{1,30}$/.test(p.icon) ? p.icon : 'marker', address: typeof p.address === 'string' ? p.address.slice(0, 200) : undefined, at: [lng, lat] };
  };
  const s = j.saved ?? {};
  return {
    home: place(s.home), work: place(s.work),
    favs: Array.isArray(s.favs) ? s.favs.slice(0, MAX_IMPORT).map(place).filter(Boolean) : [],
  } as any;
}

export function Privacy() {
  const st = settings.value, sv = saved.value, sure = useSignal('');
  const confirm = (id: string, f: () => void, done: string) => {
    if (sure.value !== id) return void (sure.value = id);
    sure.value = '';
    f();
    say(done);
  };
  const exportAll = () => {
    const data = JSON.stringify({ app: 'atajo', version: 2, date: new Date().toISOString(), settings: { ...st, trafficKey: st.trafficKey ? '(oculta)' : '' }, saved: sv, learning: { eta: etaModel.value, stops: stopsMemory.value } }, null, 1);
    if (host?.saveFile) host.saveFile(`atajo-${new Date().toISOString().slice(0, 10)}.json`, 'application/json', data);
    else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      a.download = 'atajo.json';
      a.click();
    }
  };
  const importFavs = () => {
    if (!host?.openFile) return say('Importar solo está disponible en el teléfono');
    host.openFile();
  };
  return (
    <Page title="Privacidad y datos">
      <p>Todo lo tuyo (favoritos, historial, ajustes y lo aprendido) se guarda solo en este teléfono. Atajo no tiene cuentas ni servidor propio obligatorio.</p>
      <h3 class="sec">Lo que aprende Atajo</h3>
      <Toggle on={st.etaLearn} label="Llegada estimada según mis viajes" sub={etaModel.value.trips ? `${etaModel.value.trips} viajes aprendidos` : 'Compara lo previsto con lo que tardas de verdad'} onChange={(v) => set({ etaLearn: v })} />
      {enabled('trip-stats') && <Row lead={<Icon n="chart-line" s={20} />} title="Cómo aciertan las llegadas" sub="Por tipo de vía y hora, viaje a viaje" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'etastats' })} />}
      <Toggle on={st.stopsLearn} label="Paradas según lo que acepto o descarto" onChange={(v) => set({ stopsLearn: v })} />
      <Btn n="trash" label={sure.value === 'learn' ? 'Toca otra vez para borrar' : 'Borrar lo aprendido'} kind={sure.value === 'learn' ? 'danger' : 'soft'} onClick={() => confirm('learn', () => { forgetEta(); forgetStops(); }, 'Aprendizaje borrado')} />
      <h3 class="sec">Tus sitios</h3>
      <Row lead={<Icon n="clock-counter-clockwise" s={20} />} title="Historial de búsquedas" sub={`${sv.recents.length} sitios`} end={<Btn label={sure.value === 'recents' ? 'Confirmar' : 'Borrar'} kind={sure.value === 'recents' ? 'danger' : 'soft'} onClick={() => confirm('recents', () => save({ recents: [] }), 'Historial borrado')} />} />
      <Row lead={<Icon n="star" s={20} />} title="Favoritos, casa y trabajo" sub={`${sv.favs.length} favoritos`} end={<Btn label={sure.value === 'favs' ? 'Confirmar' : 'Borrar'} kind={sure.value === 'favs' ? 'danger' : 'soft'} onClick={() => confirm('favs', () => save({ favs: [], home: null, work: null }), 'Favoritos borrados')} />} />
      <Row lead={<Icon n="car" s={20} />} title="Dónde aparqué" sub={sv.parked ? 'Guardado' : 'Nada guardado'} end={sv.parked ? <Btn label="Borrar" onClick={() => save({ parked: null })} /> : undefined} />
      <h3 class="sec">Copia de seguridad</h3>
      <Btn n="download-simple" label="Exportar mis datos" onClick={exportAll} />
      <Btn n="upload-simple" label="Importar favoritos" onClick={importFavs} />
      <p class="fine">La copia incluye ajustes, sitios y lo aprendido; la clave de TomTom no se exporta.</p>
      <h3 class="sec">Empezar de cero</h3>
      <Btn n="trash" label={sure.value === 'all' ? 'Toca otra vez: se borra todo' : 'Restablecer Atajo'} kind="danger" onClick={() => confirm('all', () => { try { localStorage.clear(); indexedDB.deleteDatabase('atajo'); } catch { /* nada */ } location.reload(); }, 'Restableciendo')} />
    </Page>
  );
}

on('opened', (text: string | null) => {
  if (text === null) return;
  // Una ruta GPX abre el planificador; lo demás se trata como copia de Atajo
  if (/<gpx[\s>]/i.test(text.slice(0, 4000))) return importGpx(text);
  const b = parseBackup(text);
  if (!b) return say('Ese archivo no es una copia de Atajo');
  const cur = saved.peek(), ids = new Set(cur.favs.map((f) => f.id));
  const favs = [...cur.favs, ...(b.favs ?? []).filter((f: Place) => !ids.has(f.id))];
  save({ favs, home: cur.home ?? b.home ?? null, work: cur.work ?? b.work ?? null });
  say(`Importados ${favs.length - cur.favs.length} favoritos`);
});
on('saved', (ok: boolean) => say(ok ? 'Archivo guardado' : 'No se ha guardado el archivo'));
