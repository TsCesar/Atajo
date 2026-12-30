import { miles, unit, velocity } from '../i18n/units.ts';
import { clock, clockOf, compare, landOf, lang, langName, listAnd, low, msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { FUELS } from '../api/fuel.ts';
import { usage } from '../api/http.ts';
import { serviceKind, type ServiceKind } from '../api/health.ts';
import { host } from '../native/bridge.ts';
import { PROFILES } from '../map/quality.ts';
import { STOP_CATS, freqGap, type Frequency } from '../nav/smartstops.ts';
import { push, say } from '../state/app.ts';
import { trafficError, incidentsAt } from '../state/traffic.ts';
import { batteryFree, locStatus, openBatterySettings } from '../state/location.ts';
import { canShare, fixes } from '../state/corrections.ts';
import { etaModel } from '../state/eta.ts';
import { enabled, LAUNCH_FREE } from '../state/features.ts';
import { gfx, graphics } from '../state/graphics.ts';
import { conn } from '../state/net.ts';
import { save, saved, set, settings } from '../state/settings.ts';
import { foundPlaces } from '../state/found.ts';
import { freeUp, space, type Space } from '../state/storage.ts';
import { guides } from '../explore/guides.ts';
import { forgetStops } from '../state/smartstops.ts';
import { hasVoice, say as speak, voices } from '../state/speaker.ts';
import { trips } from '../state/trip.ts';
import { activeTruck } from '../state/truck.ts';
import { getPointer, pointer } from '../atlas/live.ts';
import { updates } from '../state/updates.ts';
import { change, chosen, LANGS, ownName, reviewed } from '../state/language.ts';
import { land } from '../state/units.ts';
import { installed } from '../offline/regions.ts';
import { CONNECTORS, type Connector } from '../util/facts.ts';
import type { Mode } from '../types.ts';
import { Btn, Choice, Icon, Row, Toggle, type IconName } from './kit.tsx';
import { MODES } from './plan.tsx';
import { Backup, Privacy } from './data.tsx';
import { Cards, Page } from './panels.tsx';
import { mb } from './world.tsx';
import { critair, dgtLabel } from '../nav/lez.ts';
import { emitter } from '../state/zones.ts';
import { modeName } from '../truck/profiles.ts';
import { truckLine, VEHICLE_ICON } from './truck.tsx';
import { fmtDay, fmtDur } from '../nav/phrases.ts';

export type SettingsTab = 'general' | 'navegacion' | 'vehiculo' | 'mapas' | 'trafico' | 'voz' | 'paradas' | 'explore' | 'apariencia' | 'privacidad' | 'almacenamiento' | 'acerca' | 'conexiones';
const go = <Icon n="caret-right" s={18} />;
const Link = ({ n, title, sub, onClick }: { n: IconName; title: string; sub?: string; onClick: () => void }) => <Row lead={<i class="dot"><Icon n={n} s={19} /></i>} title={title} sub={sub} end={go} onClick={onClick} />;
const profileName = (id: string) => PROFILES.find((p) => p.id === id)?.name ?? id;

/** Las doce categorías. Lo que se ve debajo de cada una es cómo está ahora, no una explicación. */
const AREAS: { id: SettingsTab; title: string; n: IconName; now: () => string }[] = [
  { id: 'general', title: msg('ajustes.general'), n: 'gear-six', now: () => msg('ajustes.casa_trabajo_copia_de_seguridad_y_tu') },
  { id: 'navegacion', title: msg('ajustes.navegacion'), n: 'navigation-arrow', now: () => { const l = AVOID.filter(([k]) => settings.value.avoid[k]).map(([, x]) => low(x)); return l.length ? msg('ajustes.evitar', { l: l.join(', ') }) : msg('ajustes.rutas_hora_de_llegada_y_ubicacion'); } },
  { id: 'vehiculo', title: msg('ajustes.vehiculo'), n: 'car-profile', now: () => { const s = settings.value, t = activeTruck.value; return [s.mode === 'truck' ? modeName(t) : MODES.find((m) => m.v === s.mode)?.label, t?.name].filter(Boolean).join(' · '); } },
  { id: 'mapas', title: msg('ajustes.mapas_y_descargas'), n: 'download-simple', now: () => (updates.value.length ? msg('ajustes.hay_datos_mas_nuevos_de_lo_que_has') : installed.value.length ? msg('ajustes.descarga_en_el_telefono', { n: installed.value.length }) : msg('ajustes.paises_regiones_y_zonas_sin_conexion')) },
  { id: 'trafico', title: msg('ajustes.trafico_y_alertas'), n: 'traffic-signal', now: () => { const s = settings.value, l = [s.alertRadars && low(msg('ajustes.radares')), s.alertIncidents && low(msg('ajustes.incidencias'))].filter(Boolean); return l.length ? msg('ajustes.avisa_de', { l: listAnd(l as string[]) }) : msg('ajustes.sin_avisos_en_marcha'); } },
  { id: 'voz', title: msg('ajustes.voz_y_sonidos'), n: 'speaker-high', now: () => ({ all: msg('ajustes.indicaciones_y_avisos'), alerts: msg('ajustes.solo_avisos'), off: msg('ajustes.en_silencio') })[settings.value.voice] },
  { id: 'paradas', title: msg('comun.paradas_inteligentes'), n: 'coffee', now: () => (settings.value.stopsFreq === 'off' ? msg('ajustes.desactivadas') : settings.value.stopsFreq === 'relevant' ? msg('ajustes.solo_si_hacen_falta') : msg('ajustes.cada_minutos_como_mucho', { dur: settings.value.stopsFreq })) },
  { id: 'explore', title: msg('ajustes.atajo_explore'), n: 'binoculars', now: () => msg('ajustes.que_ver_fotos_y_como_te_gusta_viajar') },
  { id: 'apariencia', title: msg('ajustes.apariencia'), n: 'sun', now: () => msg('ajustes.satelite', { x: { auto: msg('ajustes.tema_automatico'), light: msg('ajustes.tema_de_dia'), dark: msg('ajustes.tema_de_noche') }[settings.value.theme], satelite: !!(settings.value.satellite) }) },
  { id: 'privacidad', title: msg('comun.privacidad_y_permisos'), n: 'shield-check', now: () => (locStatus.value === 'denied' ? msg('comun.sin_permiso_de_ubicacion') : msg('ajustes.todo_se_guarda_en_este_telefono')) },
  { id: 'almacenamiento', title: msg('ajustes.almacenamiento_y_rendimiento'), n: 'database', now: () => msg('ajustes.graficos', { perfil: low(profileName(graphics.value.profile)) }) },
  { id: 'acerca', title: msg('ajustes.informacion_de_la_aplicacion'), n: 'info', now: () => msg('ajustes.atajo', { version: __VERSION__ }) },
];
/** Las doce, en tres apartados: lo que se usa al volante, lo de viajar y lo de la propia aplicación. Cada uno, del color de las señales de lo suyo. */
const GROUPS: { id: 'drive' | 'travel' | 'app'; title: string; areas: SettingsTab[] }[] = [
  { id: 'drive', title: msg('ajustes.conducir'), areas: ['navegacion', 'vehiculo', 'trafico', 'voz', 'paradas'] },
  { id: 'travel', title: msg('ajustes.viajar'), areas: ['explore', 'mapas'] },
  { id: 'app', title: 'Atajo', areas: ['general', 'apariencia', 'privacidad', 'almacenamiento', 'acerca'] },
];
/** Ajustes: doce categorías; cada una tiene su propia pantalla. */
export function Settings({ tab }: { tab?: SettingsTab }) {
  if (tab) return TABS[tab]();
  return (
    <Page title={msg('comun.ajustes')} wide ground>
      <nav class="areas" aria-label={msg('ajustes.categorias_de_ajustes')}>
        {GROUPS.map((g) => (
          <section class={`set g-${g.id}`} key={g.id}>
            <h3 class="sec">{g.title}</h3>
            <div class="card">{g.areas.map((id) => { const x = AREAS.find((a) => a.id === id)!; return <Row key={id} class="area" lead={<i class={`dot g-${g.id}`}><Icon n={x.n} s={21} /></i>} title={x.title} sub={x.now()} end={go} onClick={() => push({ id: 'settings', tab: id })} />; })}</div>
          </section>
        ))}
      </nav>
    </Page>
  );
}

const Select = ({ label, v, options, onChange }: { label: string; v: string | number; options: [string | number, string][]; onChange: (v: string) => void }) => (
  <label class="field"><span>{label}</span><select value={String(v)} onChange={(e) => onChange(e.currentTarget.value)}>{options.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
);
const POWERS: [string, string][] = [['gasolina', msg('ajustes.gasolina')], ['diesel', msg('ajustes.diesel')], ['gas', msg('ajustes.gas_glp_o_gnc')], ['hibrido', msg('ajustes.hibrido')], ['enchufable', msg('ajustes.hibrido_enchufable')], ['electrico', msg('ajustes.electrico')]];
const AVOID: [keyof ReturnType<typeof settings.peek>['avoid'], string, string?][] = [['tolls', msg('ajustes.peajes')], ['motorways', msg('ajustes.autovias_y_autopistas')], ['ferries', msg('ajustes.ferris')], ['unpaved', msg('ajustes.caminos_sin_asfaltar')]];

function General() {
  const s = settings.value, sv = saved.value;
  const place = (k: 'home' | 'work', title: string, n: IconName) => <Row lead={<i class="dot"><Icon n={n} s={19} /></i>} title={title} sub={sv[k] ? [sv[k]!.name, sv[k]!.address].filter(Boolean).join(', ') : msg('ajustes.sin_guardar')}
    end={sv[k] ? <Btn n="trash" label={msg('ajustes.quitar', { titulo: low(title) })} hideLabel kind="plain" onClick={() => { save({ [k]: null }); say(msg('ajustes.quitado', { titulo: title })); }} /> : go} onClick={() => push({ id: 'search', for: k })} />;
  return (
    <Cards title={msg('ajustes.general')}>
      <h3 class="sec">{msg('ajustes.idioma_y_unidades')}</h3>
      <Select label={msg('ajustes.idioma')} v={chosen()} options={[['', msg('ajustes.idioma_del_telefono')], ...LANGS.map((l): [string, string] => [l, ownName(l)]).sort((a, b) => compare(a[1], b[1]))]} onChange={change} />
      <p class="fine">{reviewed(lang) ? msg('ajustes.idioma_para_buscar') : msg('ajustes.idioma_sin_revisar')}</p>
      <Select label={msg('ajustes.unidades')} v={s.units} options={[['auto', land.value ? msg('ajustes.unidades_auto_en', { pais: landOf(land.value) }) : msg('ajustes.unidades_auto')], ['km', msg('ajustes.unidades_km')], ['mi', msg('ajustes.unidades_mi')]]} onChange={(v) => set({ units: v as 'auto' })} />
      <h3 class="sec">{msg('ajustes.tus_sitios_de_siempre')}</h3>
      {place('home', msg('ajustes.casa'), 'house')}
      {place('work', msg('ajustes.trabajo'), 'briefcase')}
      <Toggle on={s.rememberParking} label={msg('ajustes.recordar_donde_aparco')} sub={msg('ajustes.guarda_el_sitio_al_llegar_en_coche')} onChange={(v) => set({ rememberParking: v })} />
      <h3 class="sec">{msg('ajustes.sitios_que_has_anadido_o_corregido')}</h3>
      <Link n="pencil-simple" title={msg('comun.tus_correcciones')} sub={fixes.value.length ? msg('ajustes.sugerencia', { n: fixes.value.length, comparte: !!(canShare()) }) : msg('ajustes.cambios_que_has_sugerido_en_los')} onClick={() => push({ id: 'fixes' })} />
      <Link n="magnifying-glass" title={msg('comun.encontrados_al_buscar')} sub={foundPlaces.value.length ? msg('ajustes.sitio_que_no_estaban_en_los_datos', { n: foundPlaces.value.length }) : msg('ajustes.ninguno_por_ahora')} onClick={() => push({ id: 'found' })} />
      <h3 class="sec">{msg('ajustes.copia_de_seguridad')}</h3>
      <Backup />
      <h3 class="sec">{msg('ajustes.tu_plan')}</h3>
      <Link n="user-circle" title={msg('ajustes.cuenta_y_plan')} sub={LAUNCH_FREE ? msg('ajustes.todo_incluido_sin_cobros') : undefined} onClick={() => push({ id: 'myplan' })} />
    </Cards>
  );
}

function Navegacion() {
  const s = settings.value, m = etaModel.value;
  return (
    <Cards title={msg('ajustes.navegacion')}>
      <h3 class="sec">{msg('ajustes.evitar_siempre')}</h3>
      {AVOID.map(([k, l]) => <Toggle key={k} on={s.avoid[k]} label={l} onChange={(v) => set({ avoid: { ...s.avoid, [k]: v } })} />)}
      <h3 class="sec">{msg('ajustes.hora_de_llegada')}</h3>
      <Toggle on={s.etaLearn} label={msg('comun.aprender_de_mis_viajes')} sub={m.trips ? msg('ajustes.viaje_aprendido_solo_en_este_telefono', { n: m.trips }) : msg('ajustes.compara_lo_previsto_con_lo_que_tardas')} onChange={(v) => set({ etaLearn: v })} />
      {enabled('trip-stats') && <Link n="chart-line" title={msg('comun.como_aciertan_las_llegadas')} sub={msg('comun.por_tipo_de_via_y_hora_viaje_a_viaje')} onClick={() => push({ id: 'etastats' })} />}
      <h3 class="sec">{msg('ajustes.ubicacion')}</h3>
      {!batteryFree.value && <Row lead={<i class="dot"><Icon n="lightning" s={18} /></i>} title={msg('ajustes.el_ahorro_de_bateria_puede_cortar_la')} sub={msg('ajustes.quitaselo_a_atajo_para_que_siga')} end={go} onClick={openBatterySettings} />}
      <Link n="gps-fix" title={msg('comun.diagnostico_de_ubicacion')} sub={msg('ajustes.precision_satelites_y_ahorro_de')} onClick={() => push({ id: 'gpsdiag' })} />
    </Cards>
  );
}

/** Distintivos que le corresponden al coche con lo que se ha dicho de él. */
function badge(): string | null {
  const e = emitter(settings.value.mode === 'moto' ? 'moto' : 'car')!, l = dgtLabel(e), c = critair(e);
  if (l === null || c === null) return null;
  return msg('ajustes.le_corresponde_y_en_francia_es', { l: l ? msg('ajustes.la_etiqueta_en_espana', { l }) : msg('ajustes.circular_sin_etiqueta_ambiental_en'), x: c === 'NC' ? msg('ajustes.ninguna_vineta_crit_air') : msg('ajustes.la_vineta_crit_air', { x: c === 'EL' ? 'E' : c.slice(1) }) });
}

/** Lo que hace falta para saber si llega la batería y qué cargadores sirven. */
function Electrico() {
  const s = settings.value, e = s.ev, put = (p: Partial<typeof e>) => set({ ev: { ...settings.value.ev, ...p } });
  const num = (label: string, unit: string, v: number, max: number, on: (x: number) => void, step = 1) => <label class="field"><span>{label}</span><span class="unit"><input type="number" inputmode="decimal" min="0" max={max} step={step} value={v || ''} placeholder="—" onChange={(x) => { const n = parseFloat(x.currentTarget.value.replace(',', '.')); on(Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0); }} /><small>{unit}</small></span></label>;
  return (
    <>
      {num(msg('ajustes.bateria_util'), 'kWh', e.kwh, 250, (x) => put({ kwh: x }), 0.5)}
      {num(msg('ajustes.consumo_medio'), 'kWh/100 km', e.use, 80, (x) => put({ use: x || 17 }), 0.5)}
      {num(msg('ajustes.potencia_maxima_de_carga'), 'kW', e.kw, 400, (x) => put({ kw: x || 50 }))}
      <Select label={msg('ajustes.conector')} v={s.evConnector} options={CONNECTORS.map((c) => [c.id, c.id ? c.label : msg('ajustes.no_lo_se')])} onChange={(v) => set({ evConnector: v as Connector })} />
      <Select label={msg('ajustes.llegar_a_cada_cargador_con')} v={e.min} options={[5, 10, 15, 20, 25].map((k) => [k, msg('ajustes.o_mas', { k })])} onChange={(v) => put({ min: +v })} />
      <Select label={msg('ajustes.llegar_al_destino_con')} v={e.end} options={[5, 10, 15, 20, 30, 50].map((k) => [k, msg('ajustes.o_mas', { k })])} onChange={(v) => put({ end: +v })} />
      <p class="fine">{msg('ajustes.con_esto_al_planificar_una_ruta_veras', { distintivo: badge() })}</p>
    </>
  );
}

function Vehiculo() {
  const s = settings.value, t = activeTruck.value;
  return (
    <Cards title={msg('ajustes.vehiculo')}>
      <h3 class="sec">{msg('ajustes.como_sueles_moverte')}</h3>
      <Choice label={msg('ajustes.modo_por_defecto')} value={s.mode} options={MODES.map((m) => (m.v === 'truck' && t ? { ...m, label: modeName(t), n: VEHICLE_ICON[t.kind] } : m))} onChange={(v) => set({ mode: v as Mode })} />
      <h3 class="sec">{msg('ajustes.coche_o_moto')}</h3>
      <Select label={msg('ajustes.tipo_de_motor')} v={s.motor} options={[['', msg('ajustes.el_del_combustible_elegido')], ...POWERS]} onChange={(v) => set({ motor: v as typeof s.motor })} />
      {s.motor === 'electrico' ? <Electrico /> : <>
      <Select label={msg('ajustes.combustible')} v={s.fuel} options={FUELS.map((f) => [f.id, f.label])} onChange={(v) => set({ fuel: v as 'g95' })} />
      <Select label={msg('comun.norma_de_emisiones')} v={s.euro} options={[[0, msg('ajustes.no_lo_se')], ...[1, 2, 3, 4, 5, 6].map((k): [number, string] => [k, msg('ajustes.euro', { k })])]} onChange={(v) => set({ euro: +v })} />
      <p class="fine">{badge() ?? msg('ajustes.la_norma_euro_esta_en_la_ficha_tecnica')}</p>
      <Select label={msg('comun.consumo_cada_100_km')} v={s.consumption} options={[[0, msg('ajustes.no_calcular_el_gasto')], ...[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 12].map((k): [number, string] => [k, unit(k, 'liter', 1, 'long')])]} onChange={(v) => set({ consumption: +v })} />
      {s.motor === 'enchufable' && <Select label={msg('ajustes.conector')} v={s.evConnector} options={CONNECTORS.map((c) => [c.id, c.label])} onChange={(v) => set({ evConnector: v as Connector })} />}
      </>}
      <h3 class="sec">{msg('ajustes.camion_autocaravana_o_furgoneta')}</h3>
      <Link n="truck" title={t ? t.name : msg('ajustes.anadir_un_vehiculo_grande')} sub={t ? truckLine(t) : msg('ajustes.para_evitar_puentes_bajos_limites_de')} onClick={() => push({ id: 'trucks' })} />
    </Cards>
  );
}

function Mapas() {
  const s = settings.value, n = installed.value.length, p = pointer.value;
  useEffect(() => void getPointer(), []);
  return (
    <Cards title={msg('ajustes.mapas_y_descargas')}>
      <h3 class="sec">{msg('ajustes.para_usar_sin_conexion')}</h3>
      <Link n="download-simple" title={msg('comun.mapas_sin_conexion')} sub={updates.value.length ? msg('ajustes.hay_datos_mas_nuevos_de_descarga', { n: updates.value.length }) : n ? msg('ajustes.descarga_en_el_telefono_2', { n }) : msg('ajustes.descarga_paises_regiones_provincias_o')} onClick={() => push({ id: 'offline' })} />
      <Link n="binoculars" title={msg('ajustes.guias_guardadas')} sub={guides.value.length ? msg('ajustes.guia', { n: guides.value.length }) : msg('ajustes.que_ver_en_un_sitio_con_textos_y_fotos')} onClick={() => push({ id: 'mysights' })} />
      <Toggle on={s.offlineWifiOnly} label={msg('comun.descargar_solo_con_wifi')} sub={msg('ajustes.con_datos_moviles_la_descarga_espera')} onChange={(v) => set({ offlineWifiOnly: v })} />
      <Choice show label={msg('ajustes.poner_al_dia_lo_descargado')} value={s.keepFresh} options={[{ v: 'lugares', label: msg('ajustes.los_lugares') }, { v: 'todo', label: msg('ajustes.todo') }, { v: 'no', label: msg('ajustes.a_mano') }]} onChange={(v) => set({ keepFresh: v as 'todo' })} />
      <p class="fine">{{ lugares: msg('ajustes.comercios_horarios_y_sitios_para'), todo: msg('ajustes.mapas_y_lugares_se_renuevan_solos_con'), no: msg('ajustes.se_te_avisa_cuando_hay_datos_mas') }[s.keepFresh]}</p>
      <h3 class="sec">{msg('ajustes.de_cuando_son_los_datos')}</h3>
      {p ? <Row lead={<Icon n="storefront" s={20} />} title={msg('ajustes.lugares')} sub={msg('ajustes.paises_actualizados_el', { n: Object.keys(p.paises).filter((c) => c !== 'ZZ').length, dia: fmtDay(p.actualizado, true) })} /> : <Row lead={<Icon n="storefront" s={20} />} title={msg('ajustes.lugares')} sub={msg('ajustes.se_consulta_al_buscar')} />}
      {n > 0 && <Row lead={<Icon n="download-simple" s={20} />} title={msg('ajustes.mapas_descargados')} sub={msg('ajustes.el_mas_antiguo_del', { dia: fmtDay([...installed.value].map((r) => r.version ?? '').filter(Boolean).sort()[0] ?? Date.now(), true) })} />}
      <p class="fine">{msg('ajustes.sin_conexion_funcionan_el_mapa_las')}</p>
    </Cards>
  );
}

/** Perfil gráfico: cada opción dice qué hace; en automático, cuál ha elegido y por qué. */
function Graphics() {
  const cur = settings.value.graphics, d = graphics.value;
  return (
    <div class="radios" role="radiogroup" aria-label={msg('ajustes.graficos_del_mapa')}>
      <span class="radios-title">{msg('ajustes.graficos_del_mapa')}</span>
      {PROFILES.map((p) => (
        <button type="button" key={p.id} role="radio" aria-checked={cur === p.id} class={`row radio ${cur === p.id ? 'on' : ''}`} onClick={() => set({ graphics: p.id })}>
          <span class="row-main"><span class="row-title">{p.name}</span><span class="row-sub">{p.id === 'auto' && cur === 'auto' ? msg('ajustes.ahora', { perfil: profileName(d.profile), motivo: d.why }) : p.about}</span></span>
          <span class="radio-dot" />
        </button>
      ))}
    </div>
  );
}
function Apariencia() {
  const s = settings.value, off = gfx.value.extras ? undefined : msg('comun.pausado_por_el_perfil', { perfil: profileName(graphics.value.profile) });
  return (
    <Cards title={msg('ajustes.apariencia')}>
      <Choice show label={msg('ajustes.tema')} value={s.theme} options={[{ v: 'auto', label: msg('ajustes.automatico'), n: 'clock' }, { v: 'light', label: msg('ajustes.dia'), n: 'sun' }, { v: 'dark', label: msg('ajustes.noche'), n: 'moon' }]} onChange={(v) => set({ theme: v as 'auto' })} />
      <Choice show label={msg('ajustes.tamano_del_texto')} value={s.textScale} options={[{ v: 1, label: msg('ajustes.normal') }, { v: 1.15, label: msg('ajustes.grande') }, { v: 1.3, label: msg('ajustes.muy_grande') }]} onChange={(v) => set({ textScale: v })} />
      <Toggle on={s.contrast} label={msg('ajustes.contraste_alto')} sub={msg('ajustes.textos_y_bordes_mas_marcados_para_ver')} onChange={(v) => set({ contrast: v })} />
      <Choice show label={msg('ajustes.animaciones')} value={s.motion} options={[{ v: 'auto', label: msg('ajustes.como_el_telefono') }, { v: 'full', label: msg('ajustes.todas') }, { v: 'short', label: msg('ajustes.las_justas') }, { v: 'none', label: msg('ajustes.ninguna') }]} onChange={(v) => set({ motion: v as 'auto' })} />
      <h3 class="sec">{msg('ajustes.mapa')}</h3>
      <Choice label={msg('ajustes.tipo_de_mapa')} value={s.satellite ? 'sat' : 'map'} options={[{ v: 'map', label: msg('ajustes.calles'), n: 'map-trifold' }, { v: 'sat', label: msg('ajustes.satelite_2'), n: 'planet' }]} onChange={(v) => set({ satellite: v === 'sat' })} />
      <Choice show label={msg('ajustes.tu_icono')} value={s.cursor} options={[{ v: 'arrow', label: msg('ajustes.flecha'), n: 'navigation-arrow' }, { v: 'car', label: msg('ajustes.coche'), n: 'car-profile' }]} onChange={(v) => set({ cursor: v as 'arrow' })} />
      <Toggle on={s.buildings3d} label={msg('comun.edificios_en_3d')} sub={off} onChange={(v) => set({ buildings3d: v })} />
      <Toggle on={s.relief} label={msg('ajustes.relieve')} sub={off} onChange={(v) => set({ relief: v })} />
    </Cards>
  );
}

function Almacenamiento() {
  const x = useSignal<Space | null>(null), busy = useSignal(false), load = () => void space().then((v) => (x.value = v));
  useEffect(load, [installed.value.length]);
  const v = x.value, used = v ? v.maps + v.rest : 0, pct = (n: number) => `${Math.max(n > 0 ? 1.5 : 0, Math.min(100, (n / Math.max(1, used + v!.free)) * 100))}%`;
  return (
    <Cards title={msg('ajustes.almacenamiento_y_rendimiento')}>
      <h3 class="sec">{msg('ajustes.espacio_en_el_telefono')}</h3>
      {v && <div class="space" aria-label={msg('ajustes.espacio_que_ocupa_atajo')}><div class="space-bar two"><i style={{ width: pct(v.maps) }} /><i class="b" style={{ width: pct(v.rest) }} /></div></div>}
      {v && <Row lead={<i class="key" />} title={msg('ajustes.mapas_y_lugares_descargados')} sub={v.maps ? mb(v.maps) : msg('ajustes.nada_descargado')} end={go} onClick={() => push({ id: 'offline' })} />}
      {v && <Row lead={<i class="key b" />} title={msg('ajustes.lo_demas')} sub={msg('ajustes.mapa_ya_visto_lugares_consultados', { tam: mb(v.rest) })} />}
      {v && <Row lead={<i class="key c" />} title={msg('ajustes.libre')} sub={mb(v.free)} />}
      <div class="dl-acts pad"><Btn n="trash" label={busy.value ? msg('ajustes.vaciando') : msg('ajustes.vaciar_lo_guardado_de_paso')} disabled={busy.value} onClick={() => { busy.value = true; void freeUp().then((n) => { say(n && n > 5e5 ? msg('ajustes.liberados', { tam: mb(n) }) : msg('ajustes.no_habia_casi_nada_que_vaciar')); load(); }).finally(() => (busy.value = false)); }} /></div>
      <p class="fine">{msg('ajustes.quita_el_mapa_ya_visto_los_lugares')}</p>
      {enabled('graphics-profiles') && <><h3 class="sec">{msg('ajustes.fluidez_y_bateria')}</h3><Graphics /></>}
    </Cards>
  );
}

function Voz() {
  const s = settings.value, list = useSignal(voices());
  return (
    <Cards title={msg('ajustes.voz_y_sonidos')}>
      <Choice label={msg('ajustes.voz')} value={s.voice} options={[{ v: 'all', label: msg('ajustes.todo'), n: 'speaker-high' }, { v: 'alerts', label: msg('ajustes.solo_avisos'), n: 'bell' }, { v: 'off', label: msg('ajustes.nada'), n: 'speaker-slash' }]} onChange={(v) => set({ voice: v as 'all' })} />
      {!hasVoice.value && <Row lead={<i class="dot"><Icon n="warning" s={18} /></i>} title={msg('voz.sin_voz', { idioma: langName(lang) })} end={host?.settings ? go : undefined} onClick={() => host?.settings?.('tts')} />}
      {list.value.length > 1 && <Select label={msg('ajustes.quien_habla')} v={s.voiceName} options={[['', msg('ajustes.la_del_sistema')], ...list.value.map((v): [string, string] => [v.id, v.label])]} onChange={(v) => { set({ voiceName: v }); host?.setVoice(v, s.voiceRate); speak({ text: msg('ajustes.en_300_metros_gira_a_la_derecha'), prio: 2, chime: undefined }); }} />}
      <label class="field"><span>{msg('ajustes.velocidad_de_la_voz')}</span><input type="range" min="0.8" max="1.4" step="0.1" value={s.voiceRate} onChange={(e) => { const r = +e.currentTarget.value; set({ voiceRate: r }); host?.setVoice(s.voiceName, r); speak({ text: msg('ajustes.sigue_recto_durante_2_kilometros'), prio: 2 }); }} /></label>
      <Btn n="play" label={msg('ajustes.probar_la_voz')} class="more" onClick={() => speak({ text: msg('ajustes.en_la_rotonda_toma_la_segunda_salida'), prio: 2 })} />
      <p class="fine">{msg('ajustes.en_ruta_puedes_hablarle_a_atajo_con_el')}</p>
      {host?.dictate && <p class="fine">{msg('ajustes.tambien_con_el_boton_de_voz_del_manos')}</p>}
    </Cards>
  );
}

function Trafico() {
  const s = settings.value;
  return (
    <Cards title={msg('ajustes.trafico_y_alertas')}>
      <h3 class="sec">{msg('ajustes.avisos_en_marcha')}</h3>
      <Toggle on={s.alertRadars} label={msg('ajustes.radares')} sub={msg('ajustes.en_alemania_francia_y_suiza_no_salen')} onChange={(v) => set({ alertRadars: v })} />
      <Toggle on={s.alertIncidents} label={msg('ajustes.incidencias')} sub={msg('ajustes.accidentes_obras_cortes_y_vehiculos')} onChange={(v) => set({ alertIncidents: v })} />
      <Select label={msg('ajustes.avisar_al_pasar_del_limite_en')} v={s.tolerance} options={[...new Set([...(miles.value ? [0, 5, 8, 16] : [0, 5, 10, 15]), s.tolerance])].sort((a, b) => a - b).map((k) => [k, k ? velocity(k) : msg('ajustes.en_cuanto_lo_supere')])} onChange={(v) => set({ tolerance: +v })} />
      <h3 class="sec">{msg('ajustes.en_el_mapa')}</h3>
      <Toggle on={s.showIncidents} label={msg('ajustes.incidencias')} sub={incidentsAt.value ? msg('comun.actualizadas_a_las', { hora: clock(incidentsAt.value) }) : msg('comun.accidentes_obras_y_cortes')} onChange={(v) => set({ showIncidents: v })} />
      <Toggle on={s.showRadars} label={msg('ajustes.radares')} sub={msg('comun.fijos_y_de_tramo')} onChange={(v) => set({ showRadars: v })} />
      <Toggle on={s.showCameras} label={msg('ajustes.camaras')} sub={msg('comun.toca_una_para_ver_la_carretera_en')} onChange={(v) => set({ showCameras: v })} />
      <p class="fine">{msg('ajustes.donde_una_autoridad_de_carreteras')}</p>
      <h3 class="sec">{msg('ajustes.atascos_y_otros_conductores')}</h3>
      <Link n="plugs-connected" title={msg('ajustes.conexiones_opcionales')} sub={s.trafficKey || s.server ? [s.trafficKey && msg('ajustes.atascos_en_directo'), s.server && msg('ajustes.avisos_compartidos')].filter(Boolean).join(' y ') : msg('ajustes.sin_conectar_no_se_ven_atascos_en')} onClick={() => push({ id: 'settings', tab: 'conexiones' })} />
    </Cards>
  );
}

/** Claves y servidores propios: solo para quien los tenga. Aquí sí hay que decir de quién es la clave. */
function Conexiones() {
  const s = settings.value, key = useRef<HTMLInputElement>(null), srv = useRef<HTMLInputElement>(null);
  return (
    <Cards title={msg('ajustes.conexiones_opcionales')}>
      <p class="fine">{msg('ajustes.atajo_funciona_sin_nada_de_esto')}</p>
      <h3 class="sec">{msg('ajustes.atascos_en_directo')}</h3>
      <p class="fine">{msg('ajustes.hace_falta_una_clave_gratuita_de_un')}</p>
      <form class="field col" onSubmit={(e) => { e.preventDefault(); set({ trafficKey: key.current!.value.trim() }); key.current!.blur(); say(key.current!.value.trim() ? msg('ajustes.trafico_en_directo_activado') : msg('ajustes.trafico_en_directo_desactivado')); }}>
        <span>{msg('ajustes.clave_de_tomtom_developer_tomtom_com')}</span>
        <div class="inline"><input ref={key} type="text" autocomplete="off" spellcheck={false} defaultValue={s.trafficKey} placeholder={msg('ajustes.pega_aqui_la_clave')} /><Btn label={msg('comun.guardar')} onClick={() => key.current!.form!.requestSubmit()} /></div>
      </form>
      <h3 class="sec">{msg('ajustes.avisos_de_conductores')}</h3>
      <form class="field col" onSubmit={(e) => { e.preventDefault(); const v = srv.current!.value.trim(); if (v && !/^https:\/\//.test(v)) return say(msg('ajustes.la_direccion_tiene_que_empezar_por')); set({ server: v }); srv.current!.blur(); say(v ? msg('ajustes.avisos_compartidos_activados') : msg('ajustes.los_avisos_se_quedan_en_tu_telefono')); }}>
        <span>{msg('ajustes.servidor_para_compartirlos_con_otros')}</span>
        <div class="inline"><input ref={srv} type="url" autocomplete="off" spellcheck={false} defaultValue={s.server} placeholder="https://avisos.tudominio.com" /><Btn label={msg('comun.guardar')} onClick={() => srv.current!.form!.requestSubmit()} /></div>
      </form>
    </Cards>
  );
}

function ExploreTab() {
  const p = settings.value.trip, up = (x: Partial<typeof p>) => set({ trip: { ...p, ...x } });
  return (
    <Cards title={msg('ajustes.atajo_explore')}>
      <Link n="binoculars" title={msg('ajustes.que_ver_cerca')} onClick={() => push({ id: 'sights' })} />
      <Link n="bookmark-simple" title={msg('ajustes.mis_sitios')} sub={msg('comun.pendientes_visitados_colecciones_y')} onClick={() => push({ id: 'mysights' })} />
      <Link n="suitcase-rolling" title={msg('comun.preparar_un_viaje')} sub={trips.value.length ? msg('ajustes.viaje_guardado', { n: trips.value.length }) : msg('ajustes.itinerarios_con_horas_visitas_y')} onClick={() => push({ id: 'itinerary' })} />
      <Toggle on={settings.value.photosWifi} label={msg('ajustes.fotos_solo_con_wifi')} sub={msg('ajustes.con_datos_moviles_se_ensenan_dibujos')} onChange={(v) => set({ photosWifi: v })} />
      <h3 class="sec">{msg('ajustes.como_te_gusta_viajar')}</h3>
      <p class="fine">{msg('ajustes.con_esto_empieza_cada_viaje_nuevo_se')}</p>
      <Choice show label={msg('ajustes.ritmo')} value={p.pace} options={[{ v: 'tranquilo', label: msg('ajustes.tranquilo') }, { v: 'normal', label: msg('ajustes.normal') }, { v: 'intenso', label: msg('ajustes.intenso') }]} onChange={(v) => up({ pace: v as 'normal' })} />
      <Select label={msg('ajustes.horas_al_dia')} v={p.minutes} options={[180, 300, 480, 660].map((m) => [m, fmtDur(m * 60)])} onChange={(v) => up({ minutes: +v })} />
      <Select label={msg('ajustes.salir_a_las')} v={p.leave} options={[480, 540, 600, 660].map((m) => [m, clockOf(m)])} onChange={(v) => up({ leave: +v })} />
      <Select label={msg('ajustes.personas')} v={p.people} options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])} onChange={(v) => up({ people: +v })} />
      <Toggle on={p.rest !== false} label={msg('comun.descansar_entre_visitas')} onChange={(v) => up({ rest: v })} />
      <Toggle on={!!p.access} label={msg('comun.accesible_en_silla_de_ruedas')} sub={msg('comun.quita_lo_que_consta_como_no_accesible')} onChange={(v) => up({ access: v })} />
      <h3 class="sec">{msg('ajustes.lo_que_sueles_gastar')}</h3>
      <Select label={msg('ajustes.en_cada_comida_por_persona')} v={p.meal} options={[[0, msg('ajustes.no_lo_cuentes')], ...[8, 12, 15, 20, 30, 45].map((n): [number, string] => [n, `${n} €`])]} onChange={(v) => up({ meal: +v })} />
      <Select label={msg('ajustes.en_alojamiento_por_noche')} v={p.night} options={[[0, msg('ajustes.no_lo_cuentes')], ...[30, 45, 60, 80, 100, 130, 180].map((n): [number, string] => [n, `${n} €`])]} onChange={(v) => up({ night: +v })} />
      <Select label={msg('ajustes.en_aparcar_por_dia')} v={p.parking} options={[[0, msg('ajustes.no_lo_cuentes')], ...[3, 5, 10, 15, 20, 30].map((n): [number, string] => [n, `${n} €`])]} onChange={(v) => up({ parking: +v })} />
    </Cards>
  );
}

const FREQS: { v: Frequency; name: string; about?: string }[] = [{ v: 'off', name: msg('ajustes.nunca') }, { v: 'relevant', name: msg('ajustes.solo_si_hace_falta'), about: msg('ajustes.recomendado') }, { v: 15, name: msg('ajustes.cada_15_minutos_como_mucho') }, { v: 30, name: msg('ajustes.cada_30_minutos_como_mucho') }, { v: 60, name: msg('ajustes.cada_hora_como_mucho') }];
/** Frecuencia de las paradas inteligentes: lista vertical para que quepa en cualquier pantalla. */
function StopsFrequency({ value, onChange }: { value: Frequency; onChange: (v: Frequency) => void }) {
  const custom = typeof value === 'number' && !FREQS.some((f) => f.v === value);
  return (
    <div class="radios" role="radiogroup" aria-label={msg('ajustes.proponer_paradas')}>
      <span class="radios-title">{msg('ajustes.proponer_paradas')}</span>
      {FREQS.map((f) => (
        <button type="button" key={String(f.v)} role="radio" aria-checked={value === f.v} class={`row radio ${value === f.v ? 'on' : ''}`} onClick={() => onChange(f.v)}>
          <span class="row-main"><span class="row-title">{f.name}</span>{f.about && <span class="row-sub">{f.about}</span>}</span><span class="radio-dot" />
        </button>
      ))}
      <button type="button" role="radio" aria-checked={custom} class={`row radio ${custom ? 'on' : ''}`} onClick={() => !custom && onChange(45)}>
        <span class="row-main"><span class="row-title">{msg('ajustes.a_medida')}</span><span class="row-sub">{custom ? msg('ajustes.cada_minutos_como_mucho_2', { dur: freqGap(value) }) : msg('ajustes.elige_cada_cuantos_minutos')}</span></span><span class="radio-dot" />
      </button>
      {custom && <Select label={msg('ajustes.minutos_entre_propuestas')} v={freqGap(value)} options={[10, 20, 45, 90, 120, 180, 240].map((m) => [m, unit(m, 'minute')])} onChange={(v) => onChange(+v)} />}
    </div>
  );
}
export const FOODS: [string, string][] = [['regional', msg('ajustes.de_la_zona')], ['tapas', msg('ajustes.tapas')], ['grill', msg('ajustes.asador')], ['seafood', msg('ajustes.marisco')], ['italian', msg('ajustes.italiana')], ['burger', msg('ajustes.hamburguesas')], ['kebab', msg('ajustes.kebab')], ['chinese', msg('ajustes.china')], ['japanese', msg('ajustes.japonesa')], ['mexican', msg('ajustes.mexicana')], ['indian', msg('ajustes.india')], ['vegetarian', msg('ajustes.vegetariana')]];
function Paradas() {
  const s = settings.value;
  return (
    <Cards title={msg('comun.paradas_inteligentes')}>
      <StopsFrequency value={s.stopsFreq} onChange={(v) => set({ stopsFreq: v })} />
      <p class="fine">{msg('ajustes.solo_propone_una_parada_cuando_tiene')}</p>
      {s.stopsFreq !== 'off' && (
        <>
          <h3 class="sec">{msg('ajustes.tus_limites')}</h3>
          <Select label={msg('ajustes.desvio_maximo')} v={s.stopsMaxDetour} options={[[0, msg('ajustes.segun_el_sitio_8_a_12_min')], [2, '2 min'], [5, '5 min'], [10, '10 min']]} onChange={(v) => set({ stopsMaxDetour: +v })} />
          <Select label={msg('ajustes.tiempo_que_quieres_parar')} v={s.stopsMinutes} options={[[0, msg('ajustes.me_da_igual')], [15, msg('ajustes.hasta_15_min')], [30, msg('ajustes.hasta_30_min')], [60, msg('ajustes.hasta_una_hora')]]} onChange={(v) => set({ stopsMinutes: +v })} />
          <Select label={msg('ajustes.para_comer')} v={s.stopsBudget} options={[['', msg('ajustes.cualquier_sitio')], ['bajo', msg('ajustes.solo_sitios_economicos')]]} onChange={(v) => set({ stopsBudget: v as '' })} />
          <h3 class="sec">{msg('ajustes.que_te_gusta_comer')}</h3>
          <div class="chips-row" role="group" aria-label={msg('ajustes.cocinas_preferidas')}>{FOODS.map(([k, l]) => { const on = s.foodLikes.includes(k); return <button type="button" key={k} aria-pressed={on} class={`pill ${on ? 'on' : ''}`} onClick={() => set({ foodLikes: on ? s.foodLikes.filter((x) => x !== k) : [...s.foodLikes, k] })}>{l}</button>; })}</div>
          <h3 class="sec">{msg('ajustes.que_puede_proponer')}</h3>
          {STOP_CATS.map((c) => <Toggle key={c.id} on={s.stopsCats[c.id]} label={c.name} onChange={(v) => set({ stopsCats: { ...s.stopsCats, [c.id]: v } })} />)}
          <Select label={msg('ajustes.litros_que_sueles_repostar_para')} v={s.fuelLiters} options={[20, 30, 40, 50, 60, 80].map((l) => [l, unit(l, 'liter', 0, 'long')])} onChange={(v) => set({ fuelLiters: +v })} />
          <h3 class="sec">{msg('ajustes.como')}</h3>
          <Toggle on={s.stopsVoice} label={msg('ajustes.decirlas_en_voz_alta')} sub={msg('ajustes.con_la_voz_en_todo_despues_de_las')} onChange={(v) => set({ stopsVoice: v })} />
          {host?.dictate && s.stopsVoice && <Toggle on={s.stopsReply} label={msg('ajustes.contestar_sin_tocar_la_pantalla')} sub={msg('ajustes.despues_de_proponer_una_parada_escucha')} onChange={(v) => set({ stopsReply: v })} />}
          <Toggle on={s.stopsLearn} label={msg('ajustes.aprender_de_lo_que_acepto_o_descarto')} sub={msg('comun.solo_en_este_telefono')} onChange={(v) => set({ stopsLearn: v })} />
          <Btn n="trash" label={msg('ajustes.olvidar_lo_aprendido')} class="more" onClick={() => { forgetStops(); say(msg('ajustes.olvidado')); }} />
        </>
      )}
    </Cards>
  );
}
function Acerca() {
  return (
    <Cards title={msg('ajustes.informacion_de_la_aplicacion')}>
      <div class="about"><b>{msg('ajustes.atajo', { version: __VERSION__ })}</b><p>{msg('ajustes.navegador_guia_de_viaje_y_planificador')}</p></div>
      <Link n="database" title={msg('ajustes.datos_y_servicios')} sub={msg('ajustes.que_funciona_ahora_y_de_cuando_son_los')} onClick={() => push({ id: 'usage' })} />
      <Link n="receipt" title={msg('ajustes.atribuciones_y_licencias_de_los_datos')} sub={msg('ajustes.de_donde_salen_los_mapas_los_lugares_y')} onClick={() => push({ id: 'about' })} />
      <Link n="book-open" title={msg('ajustes.licencias_del_software')} onClick={() => push({ id: 'licenses' })} />
      <h3 class="sec">{msg('ajustes.diagnostico')}</h3>
      <Link n="gps-fix" title={msg('ajustes.ubicacion')} sub={msg('ajustes.precision_satelites_y_permisos')} onClick={() => push({ id: 'gpsdiag' })} />
      <Link n="wrench" title={msg('ajustes.diagnostico_avanzado')} sub={msg('ajustes.consultas_tecnicas_de_los_ultimos_dias')} onClick={() => push({ id: 'advanced' })} />
    </Cards>
  );
}
const TABS: Record<SettingsTab, () => preact.JSX.Element> = { general: () => <General />, navegacion: () => <Navegacion />, vehiculo: () => <Vehiculo />, mapas: () => <Mapas />, trafico: () => <Trafico />, voz: () => <Voz />, paradas: () => <Paradas />, explore: () => <ExploreTab />, apariencia: () => <Apariencia />, privacidad: () => <Privacy />, almacenamiento: () => <Almacenamiento />, acerca: () => <Acerca />, conexiones: () => <Conexiones /> };

const KINDS: [ServiceKind, string, IconName][] = [['mapa', msg('ajustes.mapa'), 'map-trifold'], ['rutas', msg('ajustes.rutas'), 'path'], ['busqueda', msg('comun.busqueda_y_direcciones'), 'magnifying-glass'], ['lugares', msg('ajustes.lugares_y_horarios'), 'storefront'], ['trafico', msg('ajustes.trafico'), 'traffic-signal'], ['combustible', msg('comun.precios_de_carburante'), 'gas-pump'], ['fichas', msg('ajustes.fichas_y_fotos'), 'images'], ['tiempo', msg('ajustes.el_tiempo'), 'cloud-sun']];
/** Qué funciona ahora mismo, en claro: sin nombres de proveedores ni detalles técnicos. */
export function UsagePage() {
  const today = usage.total(1), by = (k: ServiceKind) => today.filter(([h]) => serviceKind(h) === k), off = conn.value === 'offline', p = pointer.value;
  const state = (k: ServiceKind) => { if (off) return installed.value.length && /mapa|rutas|busqueda|lugares/.test(k) ? msg('ajustes.sin_conexion_con_lo_descargado') : msg('ajustes.sin_conexion'); const l = by(k); if (!l.length) return msg('ajustes.disponible_sin_usar_hoy'); return k === 'trafico' && trafficError.value ? msg('ajustes.con_problemas_ahora_mismo') : msg('ajustes.funcionando'); };
  return (
    <Cards title={msg('ajustes.datos_y_servicios')}>
      {KINDS.map(([k, l, n]) => <Row key={k} lead={<i class="dot"><Icon n={n} s={18} /></i>} title={l} sub={state(k)} />)}
      <h3 class="sec">{msg('ajustes.antiguedad_de_los_datos')}</h3>
      {p ? <Row lead={<Icon n="storefront" s={20} />} title={msg('ajustes.catalogo_de_lugares')} sub={msg('ajustes.paises_actualizado_el', { n: Object.keys(p.paises).filter((c) => c !== 'ZZ').length, dia: fmtDay(p.actualizado, true) })} /> : <Row lead={<Icon n="storefront" s={20} />} title={msg('ajustes.catalogo_de_lugares')} sub={msg('ajustes.se_consulta_al_buscar')} />}
      {incidentsAt.value > 0 && <Row lead={<Icon n="traffic-signal" s={20} />} title={msg('comun.incidencias_de_trafico')} sub={msg('ajustes.leidas_a_las', { hora: clock(incidentsAt.value) })} />}
      {installed.value.length > 0 && <Row lead={<Icon n="download-simple" s={20} />} title={msg('ajustes.mapas_descargados')} sub={msg('ajustes.el_mas_antiguo_del_2', { n: installed.value.length, dia: fmtDay([...installed.value].map((r) => r.version ?? '').filter(Boolean).sort()[0] ?? Date.now(), true) })} end={go} onClick={() => push({ id: 'offline' })} />}
      <p class="fine">{msg('ajustes.no_todos_los_establecimientos_del')}</p>
    </Cards>
  );
}
/** Consultas por dominio: para quien necesite el detalle técnico. */
export function Advanced() {
  const today = usage.total(1), month = usage.total(30);
  return (
    <Cards title={msg('ajustes.diagnostico_avanzado')}>
      <p class="fine">{msg('ajustes.cuantas_veces_ha_consultado_atajo_cada')}</p>
      <h3 class="sec">{msg('ajustes.hoy')}</h3>
      {today.length ? today.map(([h, n]) => <Row key={h} title={h} end={<b>{n}</b>} />) : <p class="empty">{msg('ajustes.ninguna_consulta_todavia')}</p>}
      <h3 class="sec">{msg('ajustes.ultimos_30_dias')}</h3>
      {month.map(([h, n]) => <Row key={h} title={h} end={<b>{n}</b>} />)}
      <Btn n="copy" label={msg('ajustes.copiar')} class="more" onClick={() => void navigator.clipboard?.writeText(month.map(([h, n]) => `${h}\t${n}`).join('\n')).then(() => say(msg('ajustes.copiado'))).catch(() => {})} />
    </Cards>
  );
}
