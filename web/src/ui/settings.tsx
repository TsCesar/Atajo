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
import { say as speak, voices } from '../state/speaker.ts';
import { trips } from '../state/trip.ts';
import { activeTruck } from '../state/truck.ts';
import { getPointer, pointer } from '../atlas/live.ts';
import { updates } from '../state/updates.ts';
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
import { fmtDay } from '../nav/phrases.ts';

export type SettingsTab = 'general' | 'navegacion' | 'vehiculo' | 'mapas' | 'trafico' | 'voz' | 'paradas' | 'explore' | 'apariencia' | 'privacidad' | 'almacenamiento' | 'acerca' | 'conexiones';
const go = <Icon n="caret-right" s={18} />;
const Link = ({ n, title, sub, onClick }: { n: IconName; title: string; sub?: string; onClick: () => void }) => <Row lead={<i class="dot"><Icon n={n} s={19} /></i>} title={title} sub={sub} end={go} onClick={onClick} />;
const profileName = (id: string) => PROFILES.find((p) => p.id === id)?.name ?? id;
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Las doce categorías. Lo que se ve debajo de cada una es cómo está ahora, no una explicación. */
const AREAS: { id: SettingsTab; title: string; n: IconName; now: () => string }[] = [
  { id: 'general', title: 'General', n: 'gear-six', now: () => 'Casa, trabajo, copia de seguridad y tu plan' },
  { id: 'navegacion', title: 'Navegación', n: 'navigation-arrow', now: () => { const l = AVOID.filter(([k]) => settings.value.avoid[k]).map(([, x]) => x.toLowerCase()); return l.length ? `Evitar ${l.join(', ')}` : 'Rutas, hora de llegada y ubicación'; } },
  { id: 'vehiculo', title: 'Vehículo', n: 'car-profile', now: () => { const s = settings.value, t = activeTruck.value; return [s.mode === 'truck' ? modeName(t) : MODES.find((m) => m.v === s.mode)?.label, t?.name].filter(Boolean).join(' · '); } },
  { id: 'mapas', title: 'Mapas y descargas', n: 'download-simple', now: () => (updates.value.length ? 'Hay datos más nuevos de lo que has descargado' : installed.value.length ? `${count(installed.value.length, 'descarga', 'descargas')} en el teléfono` : 'Países, regiones y zonas sin conexión') },
  { id: 'trafico', title: 'Tráfico y alertas', n: 'traffic-signal', now: () => { const s = settings.value, l = [s.alertRadars && 'radares', s.alertIncidents && 'incidencias'].filter(Boolean); return l.length ? `Avisa de ${l.join(' e ')}` : 'Sin avisos en marcha'; } },
  { id: 'voz', title: 'Voz y sonidos', n: 'speaker-high', now: () => ({ all: 'Indicaciones y avisos', alerts: 'Solo avisos', off: 'En silencio' })[settings.value.voice] },
  { id: 'paradas', title: 'Paradas inteligentes', n: 'coffee', now: () => (settings.value.stopsFreq === 'off' ? 'Desactivadas' : settings.value.stopsFreq === 'relevant' ? 'Solo si hacen falta' : `Cada ${settings.value.stopsFreq} minutos como mucho`) },
  { id: 'explore', title: 'Atajo Explore', n: 'binoculars', now: () => 'Qué ver, fotos y cómo te gusta viajar' },
  { id: 'apariencia', title: 'Apariencia', n: 'sun', now: () => `${{ auto: 'Tema automático', light: 'Tema de día', dark: 'Tema de noche' }[settings.value.theme]} · ${settings.value.satellite ? 'satélite' : 'mapa de calles'}` },
  { id: 'privacidad', title: 'Privacidad y permisos', n: 'shield-check', now: () => (locStatus.value === 'denied' ? 'Sin permiso de ubicación' : 'Todo se guarda en este teléfono') },
  { id: 'almacenamiento', title: 'Almacenamiento y rendimiento', n: 'database', now: () => `Gráficos: ${profileName(graphics.value.profile).toLowerCase()}` },
  { id: 'acerca', title: 'Información de la aplicación', n: 'info', now: () => `Atajo ${__VERSION__}` },
];
/** Las doce, en tres apartados: lo que se usa al volante, lo de viajar y lo de la propia aplicación. Cada uno, del color de las señales de lo suyo. */
const GROUPS: { id: 'drive' | 'travel' | 'app'; title: string; areas: SettingsTab[] }[] = [
  { id: 'drive', title: 'Conducir', areas: ['navegacion', 'vehiculo', 'trafico', 'voz', 'paradas'] },
  { id: 'travel', title: 'Viajar', areas: ['explore', 'mapas'] },
  { id: 'app', title: 'Atajo', areas: ['general', 'apariencia', 'privacidad', 'almacenamiento', 'acerca'] },
];
/** Ajustes: doce categorías; cada una tiene su propia pantalla. */
export function Settings({ tab }: { tab?: SettingsTab }) {
  if (tab) return TABS[tab]();
  return (
    <Page title="Ajustes" wide ground>
      <nav class="areas" aria-label="Categorías de ajustes">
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
const POWERS: [string, string][] = [['gasolina', 'Gasolina'], ['diesel', 'Diésel'], ['gas', 'Gas (GLP o GNC)'], ['hibrido', 'Híbrido'], ['enchufable', 'Híbrido enchufable'], ['electrico', 'Eléctrico']];
const AVOID: [keyof ReturnType<typeof settings.peek>['avoid'], string, string?][] = [['tolls', 'Peajes'], ['motorways', 'Autovías y autopistas'], ['ferries', 'Ferris'], ['unpaved', 'Caminos sin asfaltar']];

function General() {
  const s = settings.value, sv = saved.value;
  const place = (k: 'home' | 'work', title: string, n: IconName) => <Row lead={<i class="dot"><Icon n={n} s={19} /></i>} title={title} sub={sv[k] ? [sv[k]!.name, sv[k]!.address].filter(Boolean).join(', ') : 'Sin guardar'}
    end={sv[k] ? <Btn n="trash" label={`Quitar ${title.toLowerCase()}`} hideLabel kind="plain" onClick={() => { save({ [k]: null }); say(`${title}: quitado`); }} /> : go} onClick={() => push({ id: 'search', for: k })} />;
  return (
    <Cards title="General">
      <h3 class="sec">Tus sitios de siempre</h3>
      {place('home', 'Casa', 'house')}
      {place('work', 'Trabajo', 'briefcase')}
      <Toggle on={s.rememberParking} label="Recordar dónde aparco" sub="Guarda el sitio al llegar en coche" onChange={(v) => set({ rememberParking: v })} />
      <h3 class="sec">Sitios que has añadido o corregido</h3>
      <Link n="pencil-simple" title="Tus correcciones" sub={fixes.value.length ? `${count(fixes.value.length, 'sugerencia', 'sugerencias')}${canShare() ? '' : ', en este teléfono'}` : 'Cambios que has sugerido en los lugares'} onClick={() => push({ id: 'fixes' })} />
      <Link n="magnifying-glass" title="Encontrados al buscar" sub={foundPlaces.value.length ? `${count(foundPlaces.value.length, 'sitio', 'sitios')} que no estaban en los datos` : 'Ninguno por ahora'} onClick={() => push({ id: 'found' })} />
      <h3 class="sec">Copia de seguridad</h3>
      <Backup />
      <h3 class="sec">Tu plan</h3>
      <Link n="user-circle" title="Cuenta y plan" sub={LAUNCH_FREE ? 'Todo incluido, sin cobros' : undefined} onClick={() => push({ id: 'myplan' })} />
    </Cards>
  );
}

function Navegacion() {
  const s = settings.value, m = etaModel.value;
  return (
    <Cards title="Navegación">
      <h3 class="sec">Evitar siempre</h3>
      {AVOID.map(([k, l]) => <Toggle key={k} on={s.avoid[k]} label={l} onChange={(v) => set({ avoid: { ...s.avoid, [k]: v } })} />)}
      <h3 class="sec">Hora de llegada</h3>
      <Toggle on={s.etaLearn} label="Aprender de mis viajes" sub={m.trips ? `${count(m.trips, 'viaje aprendido', 'viajes aprendidos')}, solo en este teléfono` : 'Compara lo previsto con lo que tardas tú y corrige la hora. Solo en este teléfono'} onChange={(v) => set({ etaLearn: v })} />
      {enabled('trip-stats') && <Link n="chart-line" title="Cómo aciertan las llegadas" sub="Por tipo de vía y hora, viaje a viaje" onClick={() => push({ id: 'etastats' })} />}
      <h3 class="sec">Ubicación</h3>
      {!batteryFree.value && <Row lead={<i class="dot"><Icon n="lightning" s={18} /></i>} title="El ahorro de batería puede cortar la ruta" sub="Quítaselo a Atajo para que siga guiando con la pantalla apagada" end={go} onClick={openBatterySettings} />}
      <Link n="gps-fix" title="Diagnóstico de ubicación" sub="Precisión, satélites y ahorro de energía" onClick={() => push({ id: 'gpsdiag' })} />
    </Cards>
  );
}

/** Distintivos que le corresponden al coche con lo que se ha dicho de él. */
function badge(): string | null {
  const e = emitter(settings.value.mode === 'moto' ? 'moto' : 'car')!, l = dgtLabel(e), c = critair(e);
  if (l === null || c === null) return null;
  return `Le corresponde ${l ? `la etiqueta ${l} en España` : 'circular sin etiqueta ambiental en España'} y ${c === 'NC' ? 'ninguna viñeta Crit’Air' : `la viñeta Crit’Air ${c === 'EL' ? 'E' : c.slice(1)}`} en Francia. Es orientativo: manda la que tenga tu vehículo.`;
}

/** Lo que hace falta para saber si llega la batería y qué cargadores sirven. */
function Electrico() {
  const s = settings.value, e = s.ev, put = (p: Partial<typeof e>) => set({ ev: { ...settings.value.ev, ...p } });
  const num = (label: string, unit: string, v: number, max: number, on: (x: number) => void, step = 1) => <label class="field"><span>{label}</span><span class="unit"><input type="number" inputmode="decimal" min="0" max={max} step={step} value={v || ''} placeholder="—" onChange={(x) => { const n = parseFloat(x.currentTarget.value.replace(',', '.')); on(Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0); }} /><small>{unit}</small></span></label>;
  return (
    <>
      {num('Batería útil', 'kWh', e.kwh, 250, (x) => put({ kwh: x }), 0.5)}
      {num('Consumo medio', 'kWh/100 km', e.use, 80, (x) => put({ use: x || 17 }), 0.5)}
      {num('Potencia máxima de carga', 'kW', e.kw, 400, (x) => put({ kw: x || 50 }))}
      <Select label="Conector" v={s.evConnector} options={CONNECTORS.map((c) => [c.id, c.id ? c.label : 'No lo sé'])} onChange={(v) => set({ evConnector: v as Connector })} />
      <Select label="Llegar a cada cargador con" v={e.min} options={[5, 10, 15, 20, 25].map((k) => [k, `${k} % o más`])} onChange={(v) => put({ min: +v })} />
      <Select label="Llegar al destino con" v={e.end} options={[5, 10, 15, 20, 30, 50].map((k) => [k, `${k} % o más`])} onChange={(v) => put({ end: +v })} />
      <p class="fine">Con esto, al planificar una ruta verás con cuánta batería llegas y dónde cargar. {badge()}</p>
    </>
  );
}

function Vehiculo() {
  const s = settings.value, t = activeTruck.value;
  return (
    <Cards title="Vehículo">
      <h3 class="sec">Cómo sueles moverte</h3>
      <Choice label="Modo por defecto" value={s.mode} options={MODES.map((m) => (m.v === 'truck' && t ? { ...m, label: modeName(t), n: VEHICLE_ICON[t.kind] } : m))} onChange={(v) => set({ mode: v as Mode })} />
      <h3 class="sec">Coche o moto</h3>
      <Select label="Tipo de motor" v={s.motor} options={[['', 'El del combustible elegido'], ...POWERS]} onChange={(v) => set({ motor: v as typeof s.motor })} />
      {s.motor === 'electrico' ? <Electrico /> : <>
      <Select label="Combustible" v={s.fuel} options={FUELS.map((f) => [f.id, f.label])} onChange={(v) => set({ fuel: v as 'g95' })} />
      <Select label="Norma de emisiones" v={s.euro} options={[[0, 'No lo sé'], ...[1, 2, 3, 4, 5, 6].map((k): [number, string] => [k, `Euro ${k}`])]} onChange={(v) => set({ euro: +v })} />
      <p class="fine">{badge() ?? 'La norma Euro está en la ficha técnica y en el permiso de circulación, en el apartado V.9. Con ella te avisamos de las zonas de bajas emisiones donde no puedes entrar.'}</p>
      <Select label="Consumo cada 100 km" v={s.consumption} options={[[0, 'No calcular el gasto'], ...[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 12].map((k): [number, string] => [k, `${String(k).replace('.', ',')} litros`])]} onChange={(v) => set({ consumption: +v })} />
      {s.motor === 'enchufable' && <Select label="Conector" v={s.evConnector} options={CONNECTORS.map((c) => [c.id, c.label])} onChange={(v) => set({ evConnector: v as Connector })} />}
      </>}
      <h3 class="sec">Camión, autocaravana o furgoneta</h3>
      <Link n="truck" title={t ? t.name : 'Añadir un vehículo grande'} sub={t ? truckLine(t) : 'Para evitar puentes bajos, límites de peso y zonas prohibidas'} onClick={() => push({ id: 'trucks' })} />
    </Cards>
  );
}

function Mapas() {
  const s = settings.value, n = installed.value.length, p = pointer.value;
  useEffect(() => void getPointer(), []);
  return (
    <Cards title="Mapas y descargas">
      <h3 class="sec">Para usar sin conexión</h3>
      <Link n="download-simple" title="Mapas sin conexión" sub={updates.value.length ? `Hay datos más nuevos de ${count(updates.value.length, 'descarga', 'descargas')}` : n ? `${count(n, 'descarga', 'descargas')} en el teléfono` : 'Descarga países, regiones, provincias o la zona que quieras'} onClick={() => push({ id: 'offline' })} />
      <Link n="binoculars" title="Guías guardadas" sub={guides.value.length ? count(guides.value.length, 'guía', 'guías') : 'Qué ver en un sitio, con textos y fotos'} onClick={() => push({ id: 'mysights' })} />
      <Toggle on={s.offlineWifiOnly} label="Descargar solo con wifi" sub="Con datos móviles, la descarga espera" onChange={(v) => set({ offlineWifiOnly: v })} />
      <Choice show label="Poner al día lo descargado" value={s.keepFresh} options={[{ v: 'lugares', label: 'Los lugares' }, { v: 'todo', label: 'Todo' }, { v: 'no', label: 'A mano' }]} onChange={(v) => set({ keepFresh: v as 'todo' })} />
      <p class="fine">{{ lugares: 'Comercios, horarios y sitios para visitar se renuevan solos con wifi, sin ruta en marcha. Suele ser poco: baja solo lo que ha cambiado. De los mapas nuevos se te avisa.', todo: 'Mapas y lugares se renuevan solos con wifi, sin ruta en marcha. Los mapas pueden ocupar cientos de megas.', no: 'Se te avisa cuando hay datos más nuevos y los descargas tú en «Mapas sin conexión».' }[s.keepFresh]}</p>
      <h3 class="sec">De cuándo son los datos</h3>
      {p ? <Row lead={<Icon n="storefront" s={20} />} title="Lugares" sub={`${Object.keys(p.paises).filter((c) => c !== 'ZZ').length} países, actualizados el ${fmtDay(p.actualizado, true)}`} /> : <Row lead={<Icon n="storefront" s={20} />} title="Lugares" sub="Se consulta al buscar" />}
      {n > 0 && <Row lead={<Icon n="download-simple" s={20} />} title="Mapas descargados" sub={`El más antiguo, del ${fmtDay([...installed.value].map((r) => r.version ?? '').filter(Boolean).sort()[0] ?? Date.now(), true)}`} />}
      <p class="fine">Sin conexión funcionan el mapa, las rutas, la búsqueda y los lugares de lo que hayas descargado. El tráfico, los precios de carburante y las fotos necesitan conexión.</p>
    </Cards>
  );
}

/** Perfil gráfico: cada opción dice qué hace; en automático, cuál ha elegido y por qué. */
function Graphics() {
  const cur = settings.value.graphics, d = graphics.value;
  return (
    <div class="radios" role="radiogroup" aria-label="Gráficos del mapa">
      <span class="radios-title">Gráficos del mapa</span>
      {PROFILES.map((p) => (
        <button type="button" key={p.id} role="radio" aria-checked={cur === p.id} class={`row radio ${cur === p.id ? 'on' : ''}`} onClick={() => set({ graphics: p.id })}>
          <span class="row-main"><span class="row-title">{p.name}</span><span class="row-sub">{p.id === 'auto' && cur === 'auto' ? `Ahora: ${profileName(d.profile)}. ${d.why}` : p.about}</span></span>
          <span class="radio-dot" />
        </button>
      ))}
    </div>
  );
}
function Apariencia() {
  const s = settings.value, off = gfx.value.extras ? undefined : `Pausado por el perfil ${profileName(graphics.value.profile)}`;
  return (
    <Cards title="Apariencia">
      <Choice show label="Tema" value={s.theme} options={[{ v: 'auto', label: 'Automático', n: 'clock' }, { v: 'light', label: 'Día', n: 'sun' }, { v: 'dark', label: 'Noche', n: 'moon' }]} onChange={(v) => set({ theme: v as 'auto' })} />
      <Choice show label="Tamaño del texto" value={s.textScale} options={[{ v: 1, label: 'Normal' }, { v: 1.15, label: 'Grande' }, { v: 1.3, label: 'Muy grande' }]} onChange={(v) => set({ textScale: v })} />
      <Toggle on={s.contrast} label="Contraste alto" sub="Textos y bordes más marcados, para ver mejor al sol" onChange={(v) => set({ contrast: v })} />
      <Choice show label="Animaciones" value={s.motion} options={[{ v: 'auto', label: 'Como el teléfono' }, { v: 'full', label: 'Todas' }, { v: 'short', label: 'Las justas' }, { v: 'none', label: 'Ninguna' }]} onChange={(v) => set({ motion: v as 'auto' })} />
      <h3 class="sec">Mapa</h3>
      <Choice label="Tipo de mapa" value={s.satellite ? 'sat' : 'map'} options={[{ v: 'map', label: 'Calles', n: 'map-trifold' }, { v: 'sat', label: 'Satélite', n: 'planet' }]} onChange={(v) => set({ satellite: v === 'sat' })} />
      <Choice show label="Tu icono" value={s.cursor} options={[{ v: 'arrow', label: 'Flecha', n: 'navigation-arrow' }, { v: 'car', label: 'Coche', n: 'car-profile' }]} onChange={(v) => set({ cursor: v as 'arrow' })} />
      <Toggle on={s.buildings3d} label="Edificios en 3D" sub={off} onChange={(v) => set({ buildings3d: v })} />
      <Toggle on={s.relief} label="Relieve" sub={off} onChange={(v) => set({ relief: v })} />
    </Cards>
  );
}

function Almacenamiento() {
  const x = useSignal<Space | null>(null), busy = useSignal(false), load = () => void space().then((v) => (x.value = v));
  useEffect(load, [installed.value.length]);
  const v = x.value, used = v ? v.maps + v.rest : 0, pct = (n: number) => `${Math.max(n > 0 ? 1.5 : 0, Math.min(100, (n / Math.max(1, used + v!.free)) * 100))}%`;
  return (
    <Cards title="Almacenamiento y rendimiento">
      <h3 class="sec">Espacio en el teléfono</h3>
      {v && <div class="space" aria-label="Espacio que ocupa Atajo"><div class="space-bar two"><i style={{ width: pct(v.maps) }} /><i class="b" style={{ width: pct(v.rest) }} /></div></div>}
      {v && <Row lead={<i class="key" />} title="Mapas y lugares descargados" sub={v.maps ? mb(v.maps) : 'Nada descargado'} end={go} onClick={() => push({ id: 'offline' })} />}
      {v && <Row lead={<i class="key b" />} title="Lo demás" sub={`${mb(v.rest)}: mapa ya visto, lugares consultados, guías y viajes`} />}
      {v && <Row lead={<i class="key c" />} title="Libre" sub={mb(v.free)} />}
      <div class="dl-acts pad"><Btn n="trash" label={busy.value ? 'Vaciando' : 'Vaciar lo guardado de paso'} disabled={busy.value} onClick={() => { busy.value = true; void freeUp().then((n) => { say(n && n > 5e5 ? `Liberados ${mb(n)}` : 'No había casi nada que vaciar'); load(); }).finally(() => (busy.value = false)); }} /></div>
      <p class="fine">Quita el mapa ya visto, los lugares consultados y las fotos, que se vuelven a guardar al usarlos. No toca tus descargas, tus sitios ni tus viajes.</p>
      {enabled('graphics-profiles') && <><h3 class="sec">Fluidez y batería</h3><Graphics /></>}
    </Cards>
  );
}

function Voz() {
  const s = settings.value, list = useSignal(voices());
  return (
    <Cards title="Voz y sonidos">
      <Choice label="Voz" value={s.voice} options={[{ v: 'all', label: 'Todo', n: 'speaker-high' }, { v: 'alerts', label: 'Solo avisos', n: 'bell' }, { v: 'off', label: 'Nada', n: 'speaker-slash' }]} onChange={(v) => set({ voice: v as 'all' })} />
      {list.value.length > 1 && <Select label="Quién habla" v={s.voiceName} options={[['', 'La del sistema'], ...list.value.map((v): [string, string] => [v.id, v.label])]} onChange={(v) => { set({ voiceName: v }); host?.setVoice(v, s.voiceRate); speak({ text: 'En 300 metros, gira a la derecha.', prio: 2, chime: undefined }); }} />}
      <label class="field"><span>Velocidad de la voz</span><input type="range" min="0.8" max="1.4" step="0.1" value={s.voiceRate} onChange={(e) => { const r = +e.currentTarget.value; set({ voiceRate: r }); host?.setVoice(s.voiceName, r); speak({ text: 'Sigue recto durante 2 kilómetros.', prio: 2 }); }} /></label>
      <Btn n="play" label="Probar la voz" class="more" onClick={() => speak({ text: 'En la rotonda, toma la segunda salida.', prio: 2 })} />
      <p class="fine">En ruta puedes hablarle a Atajo con el botón del micrófono: «busca una gasolinera», «cuánto falta», «llévame a casa», «silencio».</p>
      {host?.dictate && <p class="fine">También con el botón de voz del manos libres o de los auriculares. La primera vez, Android pregunta con qué aplicación abrirlo.</p>}
    </Cards>
  );
}

function Trafico() {
  const s = settings.value;
  return (
    <Cards title="Tráfico y alertas">
      <h3 class="sec">Avisos en marcha</h3>
      <Toggle on={s.alertRadars} label="Radares" sub="En Alemania, Francia y Suiza no salen: allí la ley no lo permite" onChange={(v) => set({ alertRadars: v })} />
      <Toggle on={s.alertIncidents} label="Incidencias" sub="Accidentes, obras, cortes y vehículos detenidos" onChange={(v) => set({ alertIncidents: v })} />
      <Select label="Avisar al pasar del límite en" v={s.tolerance} options={[0, 5, 10, 15].map((k) => [k, k ? `${k} km/h` : 'En cuanto lo supere'])} onChange={(v) => set({ tolerance: +v })} />
      <h3 class="sec">En el mapa</h3>
      <Toggle on={s.showIncidents} label="Incidencias" sub={incidentsAt.value ? `Actualizadas a las ${new Date(incidentsAt.value).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : 'Accidentes, obras y cortes'} onChange={(v) => set({ showIncidents: v })} />
      <Toggle on={s.showRadars} label="Radares" sub="Fijos y de tramo" onChange={(v) => set({ showRadars: v })} />
      <Toggle on={s.showCameras} label="Cámaras" sub="Toca una para ver la carretera en directo" onChange={(v) => set({ showCameras: v })} />
      <p class="fine">Donde una autoridad de carreteras publica sus incidencias, salen en el mapa y en las rutas. Donde no hay datos abiertos, que no aparezca nada no quiere decir que no haya incidencias.</p>
      <h3 class="sec">Atascos y otros conductores</h3>
      <Link n="plugs-connected" title="Conexiones opcionales" sub={s.trafficKey || s.server ? [s.trafficKey && 'Atascos en directo', s.server && 'Avisos compartidos'].filter(Boolean).join(' y ') : 'Sin conectar: no se ven atascos en directo'} onClick={() => push({ id: 'settings', tab: 'conexiones' })} />
    </Cards>
  );
}

/** Claves y servidores propios: solo para quien los tenga. Aquí sí hay que decir de quién es la clave. */
function Conexiones() {
  const s = settings.value, key = useRef<HTMLInputElement>(null), srv = useRef<HTMLInputElement>(null);
  return (
    <Cards title="Conexiones opcionales">
      <p class="fine">Atajo funciona sin nada de esto.</p>
      <h3 class="sec">Atascos en directo</h3>
      <p class="fine">Hace falta una clave gratuita de un proveedor de tráfico. Con ella, las rutas y la hora de llegada cuentan los atascos.</p>
      <form class="field col" onSubmit={(e) => { e.preventDefault(); set({ trafficKey: key.current!.value.trim() }); key.current!.blur(); say(key.current!.value.trim() ? 'Tráfico en directo activado' : 'Tráfico en directo desactivado'); }}>
        <span>Clave de TomTom (developer.tomtom.com)</span>
        <div class="inline"><input ref={key} type="text" autocomplete="off" spellcheck={false} defaultValue={s.trafficKey} placeholder="Pega aquí la clave" /><Btn label="Guardar" onClick={() => key.current!.form!.requestSubmit()} /></div>
      </form>
      <h3 class="sec">Avisos de conductores</h3>
      <form class="field col" onSubmit={(e) => { e.preventDefault(); const v = srv.current!.value.trim(); if (v && !/^https:\/\//.test(v)) return say('La dirección tiene que empezar por https://'); set({ server: v }); srv.current!.blur(); say(v ? 'Avisos compartidos activados' : 'Los avisos se quedan en tu teléfono'); }}>
        <span>Servidor para compartirlos con otros conductores</span>
        <div class="inline"><input ref={srv} type="url" autocomplete="off" spellcheck={false} defaultValue={s.server} placeholder="https://avisos.tudominio.com" /><Btn label="Guardar" onClick={() => srv.current!.form!.requestSubmit()} /></div>
      </form>
    </Cards>
  );
}

function ExploreTab() {
  const p = settings.value.trip, up = (x: Partial<typeof p>) => set({ trip: { ...p, ...x } });
  return (
    <Cards title="Atajo Explore">
      <Link n="binoculars" title="Qué ver cerca" onClick={() => push({ id: 'sights' })} />
      <Link n="bookmark-simple" title="Mis sitios" sub="Pendientes, visitados, colecciones y guías guardadas" onClick={() => push({ id: 'mysights' })} />
      <Link n="suitcase-rolling" title="Preparar un viaje" sub={trips.value.length ? count(trips.value.length, 'viaje guardado', 'viajes guardados') : 'Itinerarios con horas, visitas y comidas'} onClick={() => push({ id: 'itinerary' })} />
      <Toggle on={settings.value.photosWifi} label="Fotos solo con wifi" sub="Con datos móviles se enseñan dibujos en vez de fotos" onChange={(v) => set({ photosWifi: v })} />
      <h3 class="sec">Cómo te gusta viajar</h3>
      <p class="fine">Con esto empieza cada viaje nuevo. Se puede cambiar en cada uno.</p>
      <Choice show label="Ritmo" value={p.pace} options={[{ v: 'tranquilo', label: 'Tranquilo' }, { v: 'normal', label: 'Normal' }, { v: 'intenso', label: 'Intenso' }]} onChange={(v) => up({ pace: v as 'normal' })} />
      <Select label="Horas al día" v={p.minutes} options={[[180, '3 horas'], [300, '5 horas'], [480, '8 horas'], [660, '11 horas']]} onChange={(v) => up({ minutes: +v })} />
      <Select label="Salir a las" v={p.leave} options={[[480, '8:00'], [540, '9:00'], [600, '10:00'], [660, '11:00']]} onChange={(v) => up({ leave: +v })} />
      <Select label="Personas" v={p.people} options={[1, 2, 3, 4, 5, 6].map((n) => [n, String(n)])} onChange={(v) => up({ people: +v })} />
      <Toggle on={p.rest !== false} label="Descansar entre visitas" onChange={(v) => up({ rest: v })} />
      <Toggle on={!!p.access} label="Accesible en silla de ruedas" sub="Quita lo que consta como no accesible y avisa de lo que no se sabe" onChange={(v) => up({ access: v })} />
      <h3 class="sec">Lo que sueles gastar</h3>
      <Select label="En cada comida, por persona" v={p.meal} options={[[0, 'No lo cuentes'], ...[8, 12, 15, 20, 30, 45].map((n): [number, string] => [n, `${n} €`])]} onChange={(v) => up({ meal: +v })} />
      <Select label="En alojamiento, por noche" v={p.night} options={[[0, 'No lo cuentes'], ...[30, 45, 60, 80, 100, 130, 180].map((n): [number, string] => [n, `${n} €`])]} onChange={(v) => up({ night: +v })} />
      <Select label="En aparcar, por día" v={p.parking} options={[[0, 'No lo cuentes'], ...[3, 5, 10, 15, 20, 30].map((n): [number, string] => [n, `${n} €`])]} onChange={(v) => up({ parking: +v })} />
    </Cards>
  );
}

const FREQS: { v: Frequency; name: string; about?: string }[] = [{ v: 'off', name: 'Nunca' }, { v: 'relevant', name: 'Solo si hace falta', about: 'Recomendado' }, { v: 15, name: 'Cada 15 minutos como mucho' }, { v: 30, name: 'Cada 30 minutos como mucho' }, { v: 60, name: 'Cada hora como mucho' }];
/** Frecuencia de las paradas inteligentes: lista vertical para que quepa en cualquier pantalla. */
function StopsFrequency({ value, onChange }: { value: Frequency; onChange: (v: Frequency) => void }) {
  const custom = typeof value === 'number' && !FREQS.some((f) => f.v === value);
  return (
    <div class="radios" role="radiogroup" aria-label="Proponer paradas">
      <span class="radios-title">Proponer paradas</span>
      {FREQS.map((f) => (
        <button type="button" key={String(f.v)} role="radio" aria-checked={value === f.v} class={`row radio ${value === f.v ? 'on' : ''}`} onClick={() => onChange(f.v)}>
          <span class="row-main"><span class="row-title">{f.name}</span>{f.about && <span class="row-sub">{f.about}</span>}</span><span class="radio-dot" />
        </button>
      ))}
      <button type="button" role="radio" aria-checked={custom} class={`row radio ${custom ? 'on' : ''}`} onClick={() => !custom && onChange(45)}>
        <span class="row-main"><span class="row-title">A medida</span><span class="row-sub">{custom ? `Cada ${freqGap(value)} minutos como mucho` : 'Elige cada cuántos minutos'}</span></span><span class="radio-dot" />
      </button>
      {custom && <Select label="Minutos entre propuestas" v={freqGap(value)} options={[10, 20, 45, 90, 120, 180, 240].map((m) => [m, `${m} min`])} onChange={(v) => onChange(+v)} />}
    </div>
  );
}
export const FOODS: [string, string][] = [['regional', 'De la zona'], ['tapas', 'Tapas'], ['grill', 'Asador'], ['seafood', 'Marisco'], ['italian', 'Italiana'], ['burger', 'Hamburguesas'], ['kebab', 'Kebab'], ['chinese', 'China'], ['japanese', 'Japonesa'], ['mexican', 'Mexicana'], ['indian', 'India'], ['vegetarian', 'Vegetariana']];
function Paradas() {
  const s = settings.value;
  return (
    <Cards title="Paradas inteligentes">
      <StopsFrequency value={s.stopsFreq} onChange={(v) => set({ stopsFreq: v })} />
      <p class="fine">Solo propone una parada cuando tiene sentido (descanso tras dos horas, hora de comer en un viaje largo…), nunca en mitad de una maniobra ni el mismo sitio dos veces. Si aceptas, la añade y recalcula la ruta.</p>
      {s.stopsFreq !== 'off' && (
        <>
          <h3 class="sec">Tus límites</h3>
          <Select label="Desvío máximo" v={s.stopsMaxDetour} options={[[0, 'Según el sitio (8 a 12 min)'], [2, '2 min'], [5, '5 min'], [10, '10 min']]} onChange={(v) => set({ stopsMaxDetour: +v })} />
          <Select label="Tiempo que quieres parar" v={s.stopsMinutes} options={[[0, 'Me da igual'], [15, 'Hasta 15 min'], [30, 'Hasta 30 min'], [60, 'Hasta una hora']]} onChange={(v) => set({ stopsMinutes: +v })} />
          <Select label="Para comer" v={s.stopsBudget} options={[['', 'Cualquier sitio'], ['bajo', 'Solo sitios económicos']]} onChange={(v) => set({ stopsBudget: v as '' })} />
          <h3 class="sec">Qué te gusta comer</h3>
          <div class="chips-row" role="group" aria-label="Cocinas preferidas">{FOODS.map(([k, l]) => { const on = s.foodLikes.includes(k); return <button type="button" key={k} aria-pressed={on} class={`pill ${on ? 'on' : ''}`} onClick={() => set({ foodLikes: on ? s.foodLikes.filter((x) => x !== k) : [...s.foodLikes, k] })}>{l}</button>; })}</div>
          <h3 class="sec">Qué puede proponer</h3>
          {STOP_CATS.map((c) => <Toggle key={c.id} on={s.stopsCats[c.id]} label={c.name} onChange={(v) => set({ stopsCats: { ...s.stopsCats, [c.id]: v } })} />)}
          <Select label="Litros que sueles repostar, para calcular el ahorro" v={s.fuelLiters} options={[20, 30, 40, 50, 60, 80].map((l) => [l, `${l} litros`])} onChange={(v) => set({ fuelLiters: +v })} />
          <h3 class="sec">Cómo</h3>
          <Toggle on={s.stopsVoice} label="Decirlas en voz alta" sub="Con la voz en «Todo», después de las indicaciones" onChange={(v) => set({ stopsVoice: v })} />
          {host?.dictate && s.stopsVoice && <Toggle on={s.stopsReply} label="Contestar sin tocar la pantalla" sub="Después de proponer una parada, escucha tu respuesta con el dictado del teléfono" onChange={(v) => set({ stopsReply: v })} />}
          <Toggle on={s.stopsLearn} label="Aprender de lo que acepto o descarto" sub="Solo en este teléfono" onChange={(v) => set({ stopsLearn: v })} />
          <Btn n="trash" label="Olvidar lo aprendido" class="more" onClick={() => { forgetStops(); say('Olvidado'); }} />
        </>
      )}
    </Cards>
  );
}
function Acerca() {
  return (
    <Cards title="Información de la aplicación">
      <div class="about"><b>Atajo {__VERSION__}</b><p>Navegador, guía de viaje y planificador, sin cuentas ni anuncios.</p></div>
      <Link n="database" title="Datos y servicios" sub="Qué funciona ahora y de cuándo son los datos" onClick={() => push({ id: 'usage' })} />
      <Link n="receipt" title="Atribuciones y licencias de los datos" sub="De dónde salen los mapas, los lugares y las fotos" onClick={() => push({ id: 'about' })} />
      <Link n="book-open" title="Licencias del software" onClick={() => push({ id: 'licenses' })} />
      <h3 class="sec">Diagnóstico</h3>
      <Link n="gps-fix" title="Ubicación" sub="Precisión, satélites y permisos" onClick={() => push({ id: 'gpsdiag' })} />
      <Link n="wrench" title="Diagnóstico avanzado" sub="Consultas técnicas de los últimos días" onClick={() => push({ id: 'advanced' })} />
    </Cards>
  );
}
const TABS: Record<SettingsTab, () => preact.JSX.Element> = { general: () => <General />, navegacion: () => <Navegacion />, vehiculo: () => <Vehiculo />, mapas: () => <Mapas />, trafico: () => <Trafico />, voz: () => <Voz />, paradas: () => <Paradas />, explore: () => <ExploreTab />, apariencia: () => <Apariencia />, privacidad: () => <Privacy />, almacenamiento: () => <Almacenamiento />, acerca: () => <Acerca />, conexiones: () => <Conexiones /> };

const KINDS: [ServiceKind, string, IconName][] = [['mapa', 'Mapa', 'map-trifold'], ['rutas', 'Rutas', 'path'], ['busqueda', 'Búsqueda y direcciones', 'magnifying-glass'], ['lugares', 'Lugares y horarios', 'storefront'], ['trafico', 'Tráfico', 'traffic-signal'], ['combustible', 'Precios de carburante', 'gas-pump'], ['fichas', 'Fichas y fotos', 'images'], ['tiempo', 'El tiempo', 'cloud-sun']];
/** Qué funciona ahora mismo, en claro: sin nombres de proveedores ni detalles técnicos. */
export function UsagePage() {
  const today = usage.total(1), by = (k: ServiceKind) => today.filter(([h]) => serviceKind(h) === k), off = conn.value === 'offline', p = pointer.value;
  const state = (k: ServiceKind) => { if (off) return installed.value.length && /mapa|rutas|busqueda|lugares/.test(k) ? 'Sin conexión: con lo descargado' : 'Sin conexión'; const l = by(k); if (!l.length) return 'Disponible, sin usar hoy'; return k === 'trafico' && trafficError.value ? 'Con problemas ahora mismo' : 'Funcionando'; };
  return (
    <Cards title="Datos y servicios">
      {KINDS.map(([k, l, n]) => <Row key={k} lead={<i class="dot"><Icon n={n} s={18} /></i>} title={l} sub={state(k)} />)}
      <h3 class="sec">Antigüedad de los datos</h3>
      {p ? <Row lead={<Icon n="storefront" s={20} />} title="Catálogo de lugares" sub={`${Object.keys(p.paises).filter((c) => c !== 'ZZ').length} países, actualizado el ${fmtDay(p.actualizado, true)}`} /> : <Row lead={<Icon n="storefront" s={20} />} title="Catálogo de lugares" sub="Se consulta al buscar" />}
      {incidentsAt.value > 0 && <Row lead={<Icon n="traffic-signal" s={20} />} title="Incidencias de tráfico" sub={`Leídas a las ${new Date(incidentsAt.value).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`} />}
      {installed.value.length > 0 && <Row lead={<Icon n="download-simple" s={20} />} title="Mapas descargados" sub={`${installed.value.length}, el más antiguo del ${fmtDay([...installed.value].map((r) => r.version ?? '').filter(Boolean).sort()[0] ?? Date.now(), true)}`} end={go} onClick={() => push({ id: 'offline' })} />}
      <p class="fine">No todos los establecimientos del mundo están en los datos, y algunos pueden haber cambiado. En cada ficha se dice de cuándo es la información.</p>
    </Cards>
  );
}
/** Consultas por dominio: para quien necesite el detalle técnico. */
export function Advanced() {
  const today = usage.total(1), month = usage.total(30);
  return (
    <Cards title="Diagnóstico avanzado">
      <p class="fine">Cuántas veces ha consultado Atajo cada servicio desde este teléfono. No se envía a nadie.</p>
      <h3 class="sec">Hoy</h3>
      {today.length ? today.map(([h, n]) => <Row key={h} title={h} end={<b>{n}</b>} />) : <p class="empty">Ninguna consulta todavía.</p>}
      <h3 class="sec">Últimos 30 días</h3>
      {month.map(([h, n]) => <Row key={h} title={h} end={<b>{n}</b>} />)}
      <Btn n="copy" label="Copiar" class="more" onClick={() => void navigator.clipboard?.writeText(month.map(([h, n]) => `${h}\t${n}`).join('\n')).then(() => say('Copiado')).catch(() => {})} />
    </Cards>
  );
}
