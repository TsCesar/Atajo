import { when } from '../i18n/index.ts';
import { importGpx } from '../state/app.ts';
import { enabled } from '../state/features.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { CATEGORIES, GROUPS, groupOf } from '../search/catalog.ts';
import { fold } from '../search/text.ts';
import { typeOf } from '../search/words.ts';
import { host, on } from '../native/bridge.ts';
import { openAnyCategory, openPlace, push, say } from '../state/app.ts';
import { doubtful, dropFound, forgetFound, foundPlaces, loadFound } from '../state/found.ts';
import type { Place } from '../types.ts';
import { MapsHero, SightsHero } from './explore.tsx';
import { etaModel, forgetEta } from '../state/eta.ts';
import { save, saved, set, settings } from '../state/settings.ts';
import { forgetStops } from '../state/smartstops.ts';
import { makeBackup, readBackup, restore, wipe } from '../state/backup.ts';
import { collections, forgetExplore, marks } from '../state/explore.ts';
import { dropTrip, trips } from '../state/trip.ts';
import { warmFind } from '../state/warm.ts';
import { putTruck, truckStore } from '../state/truck.ts';
import { freshDriver } from '../truck/hours.ts';
import { Btn, Icon, PlaceIcon, Row, Toggle, type IconName } from './kit.tsx';
import { Cards, Page } from './panels.tsx';

/** Todos los tipos de sitio, por grupos y con un buscador: son los mismos que entiende el buscador principal. */
export function AllCategories() {
  const q = useSignal(''), f = fold(q.value);
  useEffect(warmFind, []);
  const list = CATEGORIES.filter((c) => c.id !== 'sights' && (f.length < 2 ? !c.hidden : fold(c.label).includes(f) || (c.words ?? '').split('|').some((w) => w.startsWith(f) || w.includes(` ${f}`))));
  const groups = new Map<string, typeof CATEGORIES>();
  for (const g of GROUPS) { const l = list.filter((c) => groupOf(c) === g); if (l.length) groups.set(g, l); }
  return (
    <Page title="Categorías" wide>
      <div class="heroes">{enabled('explore') && <SightsHero />}{enabled('offline-maps') && <MapsHero />}</div>
      <label class="cat-find"><Icon n="magnifying-glass" s={20} /><input type="search" enterkeyhint="search" placeholder="Busca un tipo de sitio" aria-label="Busca un tipo de sitio" value={q.value} onInput={(e) => (q.value = e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && list[0]) openAnyCategory(typeOf(q.value)?.cat ?? list[0]); }} /></label>
      {[...groups].map(([g, l]) => (
        <section key={g}>
          <h3 class="sec">{g}</h3>
          <div class="cat-grid">
            {l.map((c) => <button type="button" key={c.id} onClick={() => openAnyCategory(c)}><i class="dot"><PlaceIcon n={c.icon} s={20} /></i><span>{c.label}</span></button>)}
          </div>
        </section>
      ))}
      {!groups.size && <p class="hint">Ningún tipo de sitio se llama así. Prueba a escribirlo en el buscador principal: también busca por nombre.</p>}
      <p class="fine">Las farmacias de guardia no aparecen: no hay una fuente abierta y fiable con los turnos de toda España.</p>
    </Page>
  );
}

/** Guardar y recuperar todo lo de uno en un fichero. */
export function Backup() {
  const exportAll = () => {
    const data = makeBackup();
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
    <>
      <div class="dl-acts pad">
        <Btn n="download-simple" label="Exportar mis datos" onClick={exportAll} />
        <Btn n="upload-simple" label="Importar una copia" onClick={importFavs} />
      </div>
      <p class="fine">Incluye ajustes, sitios, viajes, vehículos y lo aprendido. No incluye claves, mapas ni guías descargadas. Al importar se añade a lo que ya tienes.</p>
    </>
  );
}

/** Lo que Android deja hacer a Atajo ahora mismo. Se vuelve a leer al volver de los ajustes del sistema. */
interface Grants { granted?: boolean; fine?: boolean; battery?: boolean; notify?: boolean }
const grants = (): Grants | null => { try { return host ? JSON.parse(host.info()) : null; } catch { return null; } };
function Permissions() {
  const g = useSignal(grants());
  useEffect(() => { const f = () => { if (!document.hidden) g.value = grants(); }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  const x = g.value;
  if (!x) return null;
  const row = (n: IconName, title: string, ok: boolean, sub: string, which: string) => <Row lead={<i class={`dot ${ok ? '' : 'warn'}`}><Icon n={n} s={18} /></i>} title={title} sub={sub} end={<Icon n="caret-right" s={18} />} onClick={() => host?.settings?.(which)} />;
  return (
    <section class="set">
      <h3 class="sec">Permisos</h3>
      <div class="card">
      {row('gps-fix', 'Ubicación', !!x.granted && x.fine !== false, !x.granted ? 'Sin permiso: Atajo no puede guiarte' : x.fine === false ? 'Aproximada: para guiarte hace falta la precisa' : 'Precisa, solo mientras usas la app o navegas', 'app')}
      {x.notify !== undefined && row('bell', 'Notificaciones', x.notify, x.notify ? 'Permitidas: la ruta se ve con la pantalla apagada' : 'Desactivadas: con la pantalla apagada no verás la siguiente maniobra', 'notifications')}
      {row('lightning', 'Batería', x.battery !== false, x.battery === false ? 'Con ahorro: el teléfono puede cortar la ruta con la pantalla apagada' : 'Sin restricciones para Atajo', 'battery')}
      <Row lead={<i class="dot"><Icon n="microphone" s={18} /></i>} title="Micrófono" sub="Atajo no lo usa: al hablarle, escucha el dictado del teléfono" />
      </div>
    </section>
  );
}
Permissions.own = true;

export function Privacy() {
  const st = settings.value, sv = saved.value, sure = useSignal(''), nMarks = marks.value.length;
  const confirm = (id: string, f: () => void, done: string) => {
    if (sure.value !== id) return void (sure.value = id);
    sure.value = '';
    f();
    say(done);
  };
  return (
    <Cards title="Privacidad y permisos">
      <p class="lead">Lo tuyo se guarda solo en este teléfono. Atajo no tiene cuentas, anuncios ni analítica.</p>
      <Permissions />
      <h3 class="sec">Qué sale del teléfono</h3>
      <ul class="tips">
        <li>Al buscar, calcular una ruta o ver el mapa, el servicio que lo hace recibe esa búsqueda o ese recorrido, sin tu nombre ni un identificador.</li>
        <li>Con un mapa descargado, las rutas y las búsquedas de esa zona no salen del teléfono si no hay conexión.</li>
        <li>Los avisos y las correcciones solo se envían si configuras un servidor para compartirlos.</li>
      </ul>
      <h3 class="sec">Lo que aprende Atajo</h3>
      <Toggle on={st.etaLearn} label="Hora de llegada según mis viajes" sub={etaModel.value.trips ? `${etaModel.value.trips} viajes aprendidos` : 'Compara lo previsto con lo que tardas de verdad'} onChange={(v) => set({ etaLearn: v })} />
      {enabled('trip-stats') && <Row lead={<i class="dot"><Icon n="chart-line" s={18} /></i>} title="Cómo aciertan las llegadas" sub="Por tipo de vía y hora, viaje a viaje" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'etastats' })} />}
      <Toggle on={st.stopsLearn} label="Paradas según lo que acepto o descarto" onChange={(v) => set({ stopsLearn: v })} />
      <div class="dl-acts pad"><Btn n="trash" label={sure.value === 'learn' ? 'Toca otra vez para borrar' : 'Borrar lo aprendido'} kind={sure.value === 'learn' ? 'danger' : 'soft'} onClick={() => confirm('learn', () => { forgetEta(); forgetStops(); }, 'Aprendizaje borrado')} /></div>
      <h3 class="sec">Tus sitios y viajes</h3>
      {([
        ['recents', 'clock-counter-clockwise', 'Historial de búsquedas', `${sv.recents.length} ${sv.recents.length === 1 ? 'sitio' : 'sitios'}`, sv.recents.length, () => save({ recents: [] }), 'Historial borrado'],
        ['favs', 'star', 'Favoritos, casa y trabajo', `${sv.favs.length} ${sv.favs.length === 1 ? 'favorito' : 'favoritos'}`, sv.favs.length + +!!sv.home + +!!sv.work, () => save({ favs: [], home: null, work: null }), 'Favoritos borrados'],
        ['parked', 'car', 'Dónde aparqué', sv.parked ? 'Guardado' : 'Nada guardado', +!!sv.parked, () => save({ parked: null }), 'Borrado'],
        ['explore', 'binoculars', 'Visitados, pendientes y colecciones', `${nMarks} ${nMarks === 1 ? 'sitio' : 'sitios'}`, nMarks + collections.value.length, forgetExplore, 'Tus sitios de Explore, borrados'],
        ['trips', 'suitcase-rolling', 'Viajes guardados', `${trips.value.length} ${trips.value.length === 1 ? 'viaje' : 'viajes'}`, trips.value.length, () => trips.value.forEach((t) => dropTrip(t.id)), 'Viajes borrados'],
        ['trucks', 'truck', 'Vehículos grandes y jornada', `${truckStore.value.list.length} guardados`, truckStore.value.list.length, () => putTruck({ list: [], active: '', driver: freshDriver() }), 'Vehículos borrados'],
      ] as [string, IconName, string, string, number, () => void, string][]).map(([id, n, title, sub, has, wipeIt, done]) => <Row key={id} lead={<i class="dot"><Icon n={n} s={18} /></i>} title={title} sub={sub} end={has ? <Btn label={sure.value === id ? 'Confirmar' : 'Borrar'} kind={sure.value === id ? 'danger' : 'soft'} onClick={() => confirm(id, wipeIt, done)} /> : undefined} />)}
      <h3 class="sec">Empezar de cero</h3>
      <div class="dl-acts pad"><Btn n="trash" label={sure.value === 'all' ? 'Toca otra vez: se borra todo' : 'Restablecer Atajo'} kind="danger" onClick={() => confirm('all', wipe, 'Atajo restablecido')} /></div>
      <p class="fine">Los mapas descargados se quitan desde «Mapas y descargas».</p>
    </Cards>
  );
}

on('opened', (text: string | null) => {
  if (text === null) return;
  // Una ruta GPX abre el planificador; lo demás se trata como copia de Atajo
  if (/<gpx[\s>]/i.test(text.slice(0, 4000))) return importGpx(text);
  const b = readBackup(text);
  say(b ? restore(b) : 'Ese archivo no es una copia de Atajo');
});
on('saved', (ok: boolean) => say(ok ? 'Archivo guardado' : 'No se ha guardado el archivo'));

/** Sitios que no estaban en los datos de Atajo y se han recuperado al buscarlos (state/found.ts). */
export function FoundPage() {
  const ok = foundPlaces.value, doubt = doubtful.value, day = (t: number) => when(t);
  useEffect(() => void loadFound(), []);
  const row = (p: Place, sure: boolean) => <Row key={p.id} lead={<i class="dot"><PlaceIcon n={p.icon} s={18} /></i>} title={p.name} sub={[p.kind, p.address, sure ? `añadido el ${day(p.found!.t)}` : 'por confirmar'].filter(Boolean).join(' · ')} end={<Btn n="trash" label={`Borrar ${p.name}`} hideLabel kind="plain" onClick={() => dropFound(p.id)} />} onClick={() => openPlace(p)} />;
  return (
    <Cards title="Encontrados al buscar">
      <p class="fine">Cuando buscas un sitio que no está en los datos, Atajo lo busca en fuentes abiertas y lo comprueba. Los que encuentra se quedan aquí, para que la próxima vez salgan también sin conexión.</p>
      {ok.map((p) => row(p, true))}
      {doubt.length > 0 && <><h3 class="sec">Por confirmar</h3><p class="fine">No salen en las búsquedas hasta que se confirmen. Atajo los vuelve a mirar cada cierto tiempo.</p>{doubt.map((p) => row(p, false))}</>}
      {!ok.length && !doubt.length && <p class="empty">Todavía no hay ninguno.</p>}
      {ok.length + doubt.length > 1 && <div class="dl-acts pad"><Btn n="trash" label="Borrar todos" onClick={() => { forgetFound(); say('Borrados'); }} /></div>}
    </Cards>
  );
}
