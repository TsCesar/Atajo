import { importGpx } from '../state/app.ts';
import { enabled } from '../state/features.ts';
import { useSignal } from '@preact/signals';
import { CATEGORIES, GROUPS, groupOf } from '../search/catalog.ts';
import { fold } from '../search/text.ts';
import { typeOf } from '../search/words.ts';
import { host, on } from '../native/bridge.ts';
import { openAnyCategory, push, say } from '../state/app.ts';
import { SightsHero } from './explore.tsx';
import { etaModel, forgetEta } from '../state/eta.ts';
import { save, saved, set, settings } from '../state/settings.ts';
import { forgetStops } from '../state/smartstops.ts';
import { makeBackup, readBackup, restore, wipe } from '../state/backup.ts';
import { collections, forgetExplore, marks } from '../state/explore.ts';
import { dropTrip, trips } from '../state/trip.ts';
import { putTruck, truckStore } from '../state/truck.ts';
import { freshDriver } from '../truck/hours.ts';
import { Btn, Icon, PlaceIcon, Row, Toggle, type IconName } from './kit.tsx';
import { Page } from './panels.tsx';

/** Todos los tipos de sitio, por grupos y con un buscador: son los mismos que entiende el buscador principal. */
export function AllCategories() {
  const q = useSignal(''), f = fold(q.value);
  const list = CATEGORIES.filter((c) => c.id !== 'sights' && (f.length < 2 ? !c.hidden : fold(c.label).includes(f) || (c.words ?? '').split('|').some((w) => w.startsWith(f) || w.includes(` ${f}`))));
  const groups = new Map<string, typeof CATEGORIES>();
  for (const g of GROUPS) { const l = list.filter((c) => groupOf(c) === g); if (l.length) groups.set(g, l); }
  return (
    <Page title="Categorías" wide>
      {enabled('explore') && <SightsHero />}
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

export function Privacy() {
  const st = settings.value, sv = saved.value, sure = useSignal(''), nMarks = marks.value.length;
  const confirm = (id: string, f: () => void, done: string) => {
    if (sure.value !== id) return void (sure.value = id);
    sure.value = '';
    f();
    say(done);
  };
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
    <Page title="Privacidad">
      <p class="lead">Lo tuyo se guarda solo en este teléfono. Atajo no tiene cuentas, anuncios ni analítica.</p>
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
      <h3 class="sec">Copia de seguridad</h3>
      <div class="dl-acts pad">
        <Btn n="download-simple" label="Exportar mis datos" onClick={exportAll} />
        <Btn n="upload-simple" label="Importar una copia" onClick={importFavs} />
      </div>
      <p class="fine">Incluye ajustes, sitios, viajes, vehículos y lo aprendido. No incluye claves, mapas ni guías descargadas. Al importar se añade a lo que ya tienes.</p>
      <h3 class="sec">Empezar de cero</h3>
      <div class="dl-acts pad"><Btn n="trash" label={sure.value === 'all' ? 'Toca otra vez: se borra todo' : 'Restablecer Atajo'} kind="danger" onClick={() => confirm('all', wipe, 'Atajo restablecido')} /></div>
      <p class="fine">Los mapas descargados se quitan desde «Mapas offline».</p>
    </Page>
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
