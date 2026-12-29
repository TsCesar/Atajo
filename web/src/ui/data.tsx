import { catName, groupName, kindName } from '../i18n/kinds.ts';
import { msg, when } from '../i18n/index.ts';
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
  const list = CATEGORIES.filter((c) => c.id !== 'sights' && (f.length < 2 ? !c.hidden : fold(catName(c)).includes(f) || fold(c.es).includes(f) || (c.words ?? '').split('|').some((w) => w.startsWith(f) || w.includes(` ${f}`))));
  const groups = new Map<string, typeof CATEGORIES>();
  for (const g of GROUPS) { const l = list.filter((c) => groupOf(c) === g); if (l.length) groups.set(g, l); }
  return (
    <Page title={msg('datos.categorias')} wide>
      <div class="heroes">{enabled('explore') && <SightsHero />}{enabled('offline-maps') && <MapsHero />}</div>
      <label class="cat-find"><Icon n="magnifying-glass" s={20} /><input type="search" enterkeyhint="search" placeholder={msg('datos.busca_un_tipo_de_sitio')} aria-label={msg('datos.busca_un_tipo_de_sitio')} value={q.value} onInput={(e) => (q.value = e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && list[0]) openAnyCategory(typeOf(q.value)?.cat ?? list[0]); }} /></label>
      {[...groups].map(([g, l]) => (
        <section key={g}>
          <h3 class="sec">{groupName(g)}</h3>
          <div class="cat-grid">
            {l.map((c) => <button type="button" key={c.id} onClick={() => openAnyCategory(c)}><i class="dot"><PlaceIcon n={c.icon} s={20} /></i><span>{catName(c)}</span></button>)}
          </div>
        </section>
      ))}
      {!groups.size && <p class="hint">{msg('datos.ningun_tipo_de_sitio_se_llama_asi')}</p>}
      <p class="fine">{msg('datos.las_farmacias_de_guardia_no_aparecen')}</p>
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
    if (!host?.openFile) return say(msg('datos.importar_solo_esta_disponible_en_el'));
    host.openFile();
  };
  return (
    <>
      <div class="dl-acts pad">
        <Btn n="download-simple" label={msg('datos.exportar_mis_datos')} onClick={exportAll} />
        <Btn n="upload-simple" label={msg('datos.importar_una_copia')} onClick={importFavs} />
      </div>
      <p class="fine">{msg('datos.incluye_ajustes_sitios_viajes')}</p>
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
      <h3 class="sec">{msg('datos.permisos')}</h3>
      <div class="card">
      {row('gps-fix', msg('datos.ubicacion'), !!x.granted && x.fine !== false, !x.granted ? msg('datos.sin_permiso_atajo_no_puede_guiarte') : x.fine === false ? msg('datos.aproximada_para_guiarte_hace_falta_la') : msg('datos.precisa_solo_mientras_usas_la_app_o'), 'app')}
      {x.notify !== undefined && row('bell', msg('datos.notificaciones'), x.notify, x.notify ? msg('datos.permitidas_la_ruta_se_ve_con_la') : msg('datos.desactivadas_con_la_pantalla_apagada'), 'notifications')}
      {row('lightning', msg('datos.bateria'), x.battery !== false, x.battery === false ? msg('datos.con_ahorro_el_telefono_puede_cortar_la') : msg('comun.sin_restricciones_para_atajo'), 'battery')}
      <Row lead={<i class="dot"><Icon n="microphone" s={18} /></i>} title={msg('datos.microfono')} sub={msg('datos.atajo_no_lo_usa_al_hablarle_escucha_el')} />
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
    <Cards title={msg('comun.privacidad_y_permisos')}>
      <p class="lead">{msg('datos.lo_tuyo_se_guarda_solo_en_este')}</p>
      <Permissions />
      <h3 class="sec">{msg('datos.que_sale_del_telefono')}</h3>
      <ul class="tips">
        <li>{msg('datos.al_buscar_calcular_una_ruta_o_ver_el')}</li>
        <li>{msg('datos.con_un_mapa_descargado_las_rutas_y_las')}</li>
        <li>{msg('datos.los_avisos_y_las_correcciones_solo_se')}</li>
      </ul>
      <h3 class="sec">{msg('datos.lo_que_aprende_atajo')}</h3>
      <Toggle on={st.etaLearn} label={msg('datos.hora_de_llegada_segun_mis_viajes')} sub={etaModel.value.trips ? msg('datos.viajes_aprendidos', { n: etaModel.value.trips }) : msg('datos.compara_lo_previsto_con_lo_que_tardas')} onChange={(v) => set({ etaLearn: v })} />
      {enabled('trip-stats') && <Row lead={<i class="dot"><Icon n="chart-line" s={18} /></i>} title={msg('comun.como_aciertan_las_llegadas')} sub={msg('comun.por_tipo_de_via_y_hora_viaje_a_viaje')} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'etastats' })} />}
      <Toggle on={st.stopsLearn} label={msg('datos.paradas_segun_lo_que_acepto_o_descarto')} onChange={(v) => set({ stopsLearn: v })} />
      <div class="dl-acts pad"><Btn n="trash" label={sure.value === 'learn' ? msg('datos.toca_otra_vez_para_borrar') : msg('datos.borrar_lo_aprendido')} kind={sure.value === 'learn' ? 'danger' : 'soft'} onClick={() => confirm('learn', () => { forgetEta(); forgetStops(); }, msg('comun.aprendizaje_borrado'))} /></div>
      <h3 class="sec">{msg('datos.tus_sitios_y_viajes')}</h3>
      {([
        ['recents', 'clock-counter-clockwise', msg('datos.historial_de_busquedas'), msg('datos.sitio', { recientes: sv.recents.length }), sv.recents.length, () => save({ recents: [] }), msg('datos.historial_borrado')],
        ['favs', 'star', msg('datos.favoritos_casa_y_trabajo'), msg('datos.favorito', { favoritos: sv.favs.length }), sv.favs.length + +!!sv.home + +!!sv.work, () => save({ favs: [], home: null, work: null }), msg('datos.favoritos_borrados')],
        ['parked', 'car', msg('datos.donde_aparque'), sv.parked ? msg('datos.guardado') : msg('datos.nada_guardado'), +!!sv.parked, () => save({ parked: null }), msg('datos.borrado')],
        ['explore', 'binoculars', msg('datos.visitados_pendientes_y_colecciones'), msg('datos.sitio_2', { n: nMarks }), nMarks + collections.value.length, forgetExplore, msg('datos.tus_sitios_de_explore_borrados')],
        ['trips', 'suitcase-rolling', msg('datos.viajes_guardados'), msg('datos.viaje', { n: trips.value.length }), trips.value.length, () => trips.value.forEach((t) => dropTrip(t.id)), msg('datos.viajes_borrados')],
        ['trucks', 'truck', msg('datos.vehiculos_grandes_y_jornada'), msg('datos.guardados', { n: truckStore.value.list.length }), truckStore.value.list.length, () => putTruck({ list: [], active: '', driver: freshDriver() }), msg('datos.vehiculos_borrados')],
      ] as [string, IconName, string, string, number, () => void, string][]).map(([id, n, title, sub, has, wipeIt, done]) => <Row key={id} lead={<i class="dot"><Icon n={n} s={18} /></i>} title={title} sub={sub} end={has ? <Btn label={sure.value === id ? msg('datos.confirmar') : msg('comun.borrar')} kind={sure.value === id ? 'danger' : 'soft'} onClick={() => confirm(id, wipeIt, done)} /> : undefined} />)}
      <h3 class="sec">{msg('datos.empezar_de_cero')}</h3>
      <div class="dl-acts pad"><Btn n="trash" label={sure.value === 'all' ? msg('datos.toca_otra_vez_se_borra_todo') : msg('datos.restablecer_atajo')} kind="danger" onClick={() => confirm('all', wipe, msg('datos.atajo_restablecido'))} /></div>
      <p class="fine">{msg('datos.los_mapas_descargados_se_quitan_desde')}</p>
    </Cards>
  );
}

on('opened', (text: string | null) => {
  if (text === null) return;
  // Una ruta GPX abre el planificador; lo demás se trata como copia de Atajo
  if (/<gpx[\s>]/i.test(text.slice(0, 4000))) return importGpx(text);
  const b = readBackup(text);
  say(b ? restore(b) : msg('datos.ese_archivo_no_es_una_copia_de_atajo'));
});
on('saved', (ok: boolean) => say(ok ? msg('datos.archivo_guardado') : msg('datos.no_se_ha_guardado_el_archivo')));

/** Sitios que no estaban en los datos de Atajo y se han recuperado al buscarlos (state/found.ts). */
export function FoundPage() {
  const ok = foundPlaces.value, doubt = doubtful.value, day = (t: number) => when(t);
  useEffect(() => void loadFound(), []);
  const row = (p: Place, sure: boolean) => <Row key={p.id} lead={<i class="dot"><PlaceIcon n={p.icon} s={18} /></i>} title={p.name} sub={[kindName(p.kind), p.address, sure ? msg('datos.anadido_el', { dia: day(p.found!.t) }) : msg('datos.por_confirmar')].filter(Boolean).join(' · ')} end={<Btn n="trash" label={msg('datos.borrar', { nombre: p.name })} hideLabel kind="plain" onClick={() => dropFound(p.id)} />} onClick={() => openPlace(p)} />;
  return (
    <Cards title={msg('comun.encontrados_al_buscar')}>
      <p class="fine">{msg('datos.cuando_buscas_un_sitio_que_no_esta_en')}</p>
      {ok.map((p) => row(p, true))}
      {doubt.length > 0 && <><h3 class="sec">{msg('datos.por_confirmar_2')}</h3><p class="fine">{msg('datos.no_salen_en_las_busquedas_hasta_que_se')}</p>{doubt.map((p) => row(p, false))}</>}
      {!ok.length && !doubt.length && <p class="empty">{msg('datos.todavia_no_hay_ninguno')}</p>}
      {ok.length + doubt.length > 1 && <div class="dl-acts pad"><Btn n="trash" label={msg('datos.borrar_todos')} onClick={() => { forgetFound(); say(msg('datos.borrados')); }} /></div>}
    </Cards>
  );
}
