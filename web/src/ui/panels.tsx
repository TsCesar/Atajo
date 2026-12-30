import { clock, dec, msg, when } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { Fragment, isValidElement, toChildArray, type ComponentChildren, type VNode } from 'preact';
import { useEffect } from 'preact/hooks';
import { fmtDist } from '../nav/phrases.ts';
import { back, me, sheet } from '../state/app.ts';
import { removeReport } from '../state/reports.ts';
import { set, settings } from '../state/settings.ts';
import { gfx, graphics } from '../state/graphics.ts';
import { PROFILES } from '../map/quality.ts';
import { incidentsAt } from '../state/traffic.ts';
import type { Camera, Hazard } from '../types.ts';
import { dist } from '../util/geo.ts';
import { Btn, Choice, HazardSign, Icon, Modal, Row, Shield, Toggle } from './kit.tsx';
import { openUrl } from './place.tsx';

export function LayersSheet() {
  const s = settings.value;
  return (
    <Modal title={msg('paneles.mapa')} onClose={() => (sheet.value = null)}>
      <Choice label={msg('paneles.tipo_de_mapa')} value={s.satellite ? 'sat' : 'map'} options={[{ v: 'map', label: msg('paneles.calles'), n: 'map-trifold' }, { v: 'sat', label: msg('paneles.satelite'), n: 'planet' }]} onChange={(v) => set({ satellite: v === 'sat' })} />
      <Toggle on={s.showIncidents} label={msg('comun.incidencias_de_trafico')} sub={incidentsAt.value ? msg('comun.actualizadas_a_las', { hora: clock(incidentsAt.value) }) : msg('comun.accidentes_obras_y_cortes')} onChange={(v) => set({ showIncidents: v })} />
      <Toggle on={s.showRadars} label={msg('paneles.radares')} sub={msg('comun.fijos_y_de_tramo')} onChange={(v) => set({ showRadars: v })} />
      <Toggle on={s.showCameras} label={msg('paneles.camaras_de_trafico')} sub={msg('comun.toca_una_para_ver_la_carretera_en')} onChange={(v) => set({ showCameras: v })} />
      <Toggle on={s.buildings3d} label={msg('comun.edificios_en_3d')} sub={gfx.value.extras ? undefined : msg('comun.pausado_por_el_perfil', { perfil: profileName(graphics.value.profile) })} onChange={(v) => set({ buildings3d: v })} />
      <Toggle on={s.relief} label={msg('paneles.relieve')} sub={gfx.value.extras ? undefined : msg('comun.pausado_por_el_perfil', { perfil: profileName(graphics.value.profile) })} onChange={(v) => set({ relief: v })} />
    </Modal>
  );
}

export function HazardSheet({ h }: { h: Hazard }) {
  const m = me();
  const where = [h.km !== undefined && (h.kmTo !== undefined && Math.abs(h.kmTo - h.km) > 0.2 ? msg('paneles.km_a', { desde: dec(h.km, 1, 1), hasta: dec(h.kmTo, 1, 1) }) : msg('paneles.km', { km: dec(h.km, 1, 1) })), m && msg('donde.a_distancia', { dist: fmtDist(dist(m, h.at)) })].filter(Boolean).join(', ');
  return (
    <Modal onClose={() => (sheet.value = null)}>
      <div class="hz-card">
        <HazardSign h={h} s={64} />
        <div>
          <h1>{h.label}</h1>
          <p>{h.road && <Shield r={h.road} />} {where}</p>
          {h.detail && <p>{h.detail}</p>}
          {h.since && (h.kind === 'radar' || h.kind === 'tramo')
            ? <p class="dim">{msg('paneles.lista_oficial_de_radares_publicada_el', { cuando: when(h.since, { day: 'numeric', month: 'long', year: 'numeric' }), ahora: Date.now() - h.since > 180 * 864e5 })}</p>
            : h.since && <p class="dim">{msg('paneles.desde', { cuando: when(h.since, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) })}</p>}
          {(h.src === 'user' || h.src === 'shared') && <p class="dim">{h.src === 'user' ? msg('paneles.lo_has_avisado_tu') : msg('paneles.avisado_por_otro_conductor')}</p>}
        </div>
      </div>
      <div class="menu-acts">
        {(h.src === 'user' || h.src === 'shared') && <Btn n="trash" label={msg('paneles.ya_no_esta')} onClick={() => { removeReport(h.id); sheet.value = null; }} />}
        <Btn n="x" label={msg('comun.cerrar')} onClick={() => (sheet.value = null)} />
      </div>
    </Modal>
  );
}

export function CameraSheet({ c }: { c: Camera }) {
  const t = useSignal(Date.now()), bad = useSignal(false);
  return (
    <Modal onClose={() => (sheet.value = null)}>
      <div class="cam">
        <p><Shield r={c.road} /> {c.km !== undefined && msg('paneles.km', { km: dec(c.km, 1, 1) })}</p>
        {bad.value ? <p class="hint">{msg('paneles.esta_camara_no_envia_imagen_ahora')}</p> : <img key={t.value} src={`${c.img}?t=${t.value}`} alt={msg('paneles.camara_de_trafico_en', { via: c.road })} onError={() => (bad.value = true)} />}
        <div class="menu-acts">
          <Btn n="arrows-clockwise" label={msg('paneles.actualizar')} onClick={() => { bad.value = false; t.value = Date.now(); }} />
          <Btn n="x" label={msg('comun.cerrar')} onClick={() => (sheet.value = null)} />
        </div>
        <p class="dim">{msg('paneles.la_imagen_se_renueva_cada_pocos')}</p>
      </div>
    </Modal>
  );
}

/** `wide`: páginas de tarjetas, que en una tablet aprovechan el ancho; las de texto se quedan estrechas para leerse bien. */
export const Page = ({ title, wide, ground, children }: { title: string; wide?: boolean; ground?: boolean; children: preact.ComponentChildren }) => (
  <div class={`page${wide ? ' wide' : ''}${ground ? ' ground' : ''}`}>
    <div class="page-head"><Btn n="arrow-left" label={msg('paneles.volver')} hideLabel kind="plain" onClick={back} /><h1>{title}</h1></div>
    <div class="page-body">{children}<div class="sab" /></div>
  </div>
);

type Kid = VNode<any> | string | number;
const flat = (c: ComponentChildren): Kid[] => toChildArray(c).flatMap((x) => (isValidElement(x) && x.type === Fragment ? flat((x as VNode<any>).props.children) : [x as Kid]));
const has = (x: Kid, c: RegExp) => isValidElement(x) && typeof x.type === 'string' && c.test(String((x as VNode<any>).props.class ?? ''));
/**
 * Una página de ajustes: cada apartado con su nombre y sus opciones en una tarjeta, y las explicaciones fuera, debajo de aquello de lo que
 * hablan. Se le da la lista seguida, con los títulos (h3.sec) entre medias, y la reparte.
 */
export function Cards({ title, wide, children }: { title: string; wide?: boolean; children: ComponentChildren }) {
  const parts: { head: Kid | null; blocks: { card: boolean; kids: Kid[] }[] }[] = [];
  for (const x of flat(children)) {
    if (has(x, /^sec$/)) { parts.push({ head: x, blocks: [] }); continue; }
    // Los que ya traen sus propias tarjetas
    if (isValidElement(x) && (has(x, /^set\b/) || (x.type as { own?: boolean }).own)) { parts.push({ head: null, blocks: [{ card: false, kids: [x] }] }); parts.push({ head: null, blocks: [] }); continue; }
    if (!parts.length) parts.push({ head: null, blocks: [] });
    const b = parts[parts.length - 1].blocks, card = !has(x, /^(?:fine|hint|empty|about|lead)\b/), l = b[b.length - 1];
    if (l?.card && card) l.kids.push(x); else b.push({ card, kids: [x] });
  }
  return (
    <Page title={title} wide={wide} ground>
      {parts.map((p, i) => (!p.head && !p.blocks.length ? null : <section class="set" key={i}>{p.head}{p.blocks.map((b, k) => (b.card ? <div class="card" key={k}>{b.kids}</div> : <Fragment key={k}>{b.kids}</Fragment>))}</section>))}
    </Page>
  );
}

const profileName = (id: string) => PROFILES.find((p) => p.id === id)?.name ?? id;

const SOURCES: [string, string, string][] = [
  [msg('paneles.mapa'), msg('paneles.openstreetmap_openmaptiles_y'), 'https://www.openstreetmap.org/copyright'],
  [msg('paneles.rutas'), msg('paneles.valhalla_y_osrm_servidores_de_fossgis'), 'https://valhalla.openstreetmap.de'],
  [msg('paneles.lugares_y_establecimientos'), msg('paneles.base_de_datos_propia_con_licencia_odbl'), 'https://opendatacommons.org/licenses/odbl/'],
  [msg('comun.busqueda_y_direcciones'), msg('paneles.photon_nominatim_y_cartociudad'), 'https://photon.komoot.io'],
  [msg('paneles.registros_oficiales_de_espana_y'), msg('paneles.junta_de_castilla_y_leon_generalitat'), 'https://datos.gob.es'],
  [msg('paneles.registros_oficiales_de_otros_paises'), msg('paneles.francia_insee_base_sirene_licence'), 'https://github.com/TsCesar/Atajo'],
  [msg('comun.puntos_de_recarga'), msg('paneles.openstreetmap_odbl_francia_base'), 'https://www.data.gouv.fr'],
  [msg('paneles.overture_maps'), msg('paneles.overture_maps_foundation_overturemaps'), 'https://docs.overturemaps.org/attribution/'],
  [msg('paneles.incidencias_radares_y_camaras'), msg('paneles.direccion_general_de_trafico_servei'), 'https://nap.dgt.es'],
  [msg('paneles.incidencias_en_otros_paises'), msg('paneles.francia_bison_fute_licence_ouverte_2_0'), 'https://transport.data.gouv.fr'],
  [msg('paneles.restricciones_a_camiones'), msg('paneles.senales_registradas_en_openstreetmap'), 'https://www.boe.es'],
  [msg('paneles.zonas_de_bajas_emisiones'), msg('paneles.base_nacional_francesa_transport_data'), 'https://transport.data.gouv.fr'],
  [msg('comun.precios_de_carburante'), msg('paneles.geoportal_de_gasolineras_gobierno_de'), 'https://geoportalgasolineras.es'],
  [msg('paneles.satelite'), msg('paneles.pnoa_instituto_geografico_nacional'), 'https://pnoa.ign.es'],
  [msg('paneles.relieve'), msg('paneles.terrain_tiles_mapzen'), 'https://registry.opendata.aws/terrain-tiles/'],
  [msg('paneles.el_tiempo'), msg('paneles.open_meteo'), 'https://open-meteo.com'],
  [msg('paneles.textos_de_los_sitios'), msg('paneles.wikipedia_cc_by_sa_4_0'), 'https://es.wikipedia.org'],
  [msg('paneles.fotos'), msg('paneles.wikimedia_commons_el_autor_y_la'), 'https://commons.wikimedia.org'],
  [msg('paneles.agenda'), msg('paneles.junta_de_castilla_y_leon_open_data'), 'https://datos.gob.es'],
  [msg('paneles.fronteras_y_ciudades'), msg('paneles.natural_earth_dominio_publico_y'), 'https://www.naturalearthdata.com'],
  [msg('paneles.husos_horarios'), msg('paneles.iana_time_zone_database_dominio'), 'https://www.iana.org/time-zones'],
  [msg('paneles.palabras_del_buscador'), msg('paneles.fuentes_de_las_palabras'), 'https://github.com/openstreetmap/id-tagging-schema'],
  [msg('paneles.programa'), msg('paneles.maplibre_gl_js_pmtiles_preact_tz'), 'https://maplibre.org'],
];
export const About = () => (
  <Page title={msg('paneles.atribuciones_y_licencias')}>
    <p class="hint">{msg('paneles.atajo_funciona_con_servicios_publicos')}</p>
    {SOURCES.map(([a, b, u]) => <Row key={a} title={a} sub={b} end={<Icon n="arrow-square-out" s={18} />} onClick={() => openUrl(u)} />)}
  </Page>
);

export function Licenses() {
  const t = useSignal('');
  useEffect(() => void fetch('licencias.txt').then((r) => r.text()).then((x) => (t.value = x)).catch(() => {}), []);
  return <Page title={msg('paneles.licencias')}><pre class="lic">{t.value}</pre></Page>;
}

