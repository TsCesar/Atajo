import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { FUELS } from '../api/fuel.ts';
import { host } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { fmtDist } from '../nav/phrases.ts';
import { deleteRegion, fetchTiles, regions, saveRegion, tilesIn, type Region } from '../offline/tiles.ts';
import { back, me, push, say, sheet } from '../state/app.ts';
import { removeReport } from '../state/reports.ts';
import { set, settings } from '../state/settings.ts';
import { netInfo } from '../state/net.ts';
import { gfx, graphics } from '../state/graphics.ts';
import { PROFILES } from '../map/quality.ts';
import { STOP_CATS, freqGap, type Frequency } from '../nav/smartstops.ts';
import { say as speak, voices } from '../state/speaker.ts';
import { incidentsAt } from '../state/traffic.ts';
import type { Camera, Hazard } from '../types.ts';
import { dist } from '../util/geo.ts';
import { Btn, Choice, HazardSign, Icon, Modal, Row, Shield, Toggle } from './kit.tsx';
import { openUrl } from './place.tsx';

export function LayersSheet() {
  const s = settings.value;
  return (
    <Modal title="Mapa" onClose={() => (sheet.value = null)}>
      <Choice label="Tipo de mapa" value={s.satellite ? 'sat' : 'map'} options={[{ v: 'map', label: 'Calles', n: 'map-trifold' }, { v: 'sat', label: 'Satélite', n: 'planet' }]} onChange={(v) => set({ satellite: v === 'sat' })} />
      <Toggle on={s.showIncidents} label="Incidencias de tráfico" sub={incidentsAt.value ? `DGT y Trànsit, leídas a las ${new Date(incidentsAt.value).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}` : 'Accidentes, obras y cortes'} onChange={(v) => set({ showIncidents: v })} />
      <Toggle on={s.showRadars} label="Radares" sub="Fijos y de tramo" onChange={(v) => set({ showRadars: v })} />
      <Toggle on={s.showCameras} label="Cámaras de tráfico" sub="Toca una para ver la carretera en directo" onChange={(v) => set({ showCameras: v })} />
      <Toggle on={s.buildings3d} label="Edificios en 3D" sub={gfx.value.extras ? undefined : `Pausado por el perfil ${profileName(graphics.value.profile)}`} onChange={(v) => set({ buildings3d: v })} />
      <Toggle on={s.relief} label="Relieve" sub={gfx.value.extras ? undefined : `Pausado por el perfil ${profileName(graphics.value.profile)}`} onChange={(v) => set({ relief: v })} />
    </Modal>
  );
}

export function HazardSheet({ h }: { h: Hazard }) {
  const m = me();
  const where = [h.km !== undefined && `km ${h.km.toFixed(1).replace('.', ',')}${h.kmTo !== undefined && Math.abs(h.kmTo - h.km) > 0.2 ? ` a ${h.kmTo.toFixed(1).replace('.', ',')}` : ''}`, m && `a ${fmtDist(dist(m, h.at))}`].filter(Boolean).join(', ');
  return (
    <Modal onClose={() => (sheet.value = null)}>
      <div class="hz-card">
        <HazardSign h={h} s={64} />
        <div>
          <h1>{h.label}</h1>
          <p>{h.road && <Shield r={h.road} />} {where}</p>
          {h.detail && <p>{h.detail}</p>}
          {h.since && <p class="dim">Desde {new Date(h.since).toLocaleString('es-ES', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</p>}
          <p class="dim">{{ dgt: 'Fuente: DGT', sct: 'Fuente: Servei Català de Trànsit', osm: 'Fuente: OpenStreetMap', user: 'Lo has avisado tú', shared: 'Avisado por otro conductor' }[h.src]}</p>
        </div>
      </div>
      <div class="menu-acts">
        {(h.src === 'user' || h.src === 'shared') && <Btn n="trash" label="Ya no está" onClick={() => { removeReport(h.id); sheet.value = null; }} />}
        <Btn n="x" label="Cerrar" onClick={() => (sheet.value = null)} />
      </div>
    </Modal>
  );
}

export function CameraSheet({ c }: { c: Camera }) {
  const t = useSignal(Date.now()), bad = useSignal(false);
  return (
    <Modal onClose={() => (sheet.value = null)}>
      <div class="cam">
        <p><Shield r={c.road} /> {c.km !== undefined && `km ${c.km.toFixed(1).replace('.', ',')}`}</p>
        {bad.value ? <p class="hint">Esta cámara no envía imagen ahora mismo.</p> : <img key={t.value} src={`${c.img}?t=${t.value}`} alt={`Cámara de tráfico en ${c.road}`} onError={() => (bad.value = true)} />}
        <div class="menu-acts">
          <Btn n="arrows-clockwise" label="Actualizar" onClick={() => { bad.value = false; t.value = Date.now(); }} />
          <Btn n="x" label="Cerrar" onClick={() => (sheet.value = null)} />
        </div>
        <p class="dim">Imagen de la DGT. Se renueva cada pocos minutos.</p>
      </div>
    </Modal>
  );
}

export const Page = ({ title, children }: { title: string; children: preact.ComponentChildren }) => (
  <div class="page">
    <div class="page-head"><Btn n="arrow-left" label="Volver" hideLabel kind="plain" onClick={back} /><h1>{title}</h1></div>
    <div class="page-body">{children}<div class="sab" /></div>
  </div>
);

const profileName = (id: string) => PROFILES.find((p) => p.id === id)?.name ?? id;

/** Perfil gráfico: cada opción dice qué hace; en automático, cuál ha elegido y por qué. */
function Graphics() {
  const cur = settings.value.graphics, d = graphics.value;
  return (
    <div class="radios" role="radiogroup" aria-label="Gráficos del mapa">
      <span class="radios-title">Gráficos del mapa</span>
      {PROFILES.map((p) => (
        <button type="button" key={p.id} role="radio" aria-checked={cur === p.id} class={`row radio ${cur === p.id ? 'on' : ''}`} onClick={() => set({ graphics: p.id })}>
          <span class="row-main">
            <span class="row-title">{p.name}</span>
            <span class="row-sub">{p.id === 'auto' && cur === 'auto' ? `Ahora: ${profileName(d.profile)}. ${d.why}` : p.about}</span>
          </span>
          <span class="radio-dot" />
        </button>
      ))}
    </div>
  );
}

export function Settings() {
  const s = settings.value;
  const list = useSignal(voices());
  const key = useRef<HTMLInputElement>(null), srv = useRef<HTMLInputElement>(null);
  return (
    <Page title="Ajustes">
      <h3 class="sec">Voz</h3>
      <Choice label="Voz" value={s.voice} options={[{ v: 'all', label: 'Todo', n: 'speaker-high' }, { v: 'alerts', label: 'Solo avisos', n: 'bell' }, { v: 'off', label: 'Nada', n: 'speaker-slash' }]} onChange={(v) => set({ voice: v as 'all' })} />
      {list.value.length > 1 && (
        <label class="field">
          <span>Quién habla</span>
          <select value={s.voiceName} onChange={(e) => { set({ voiceName: e.currentTarget.value }); host?.setVoice(e.currentTarget.value, s.voiceRate); speak({ text: 'En 300 metros, gira a la derecha.', prio: 2, chime: undefined }); }}>
            <option value="">La del sistema</option>
            {list.value.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </label>
      )}
      <label class="field">
        <span>Velocidad de la voz</span>
        <input type="range" min="0.8" max="1.4" step="0.1" value={s.voiceRate} onChange={(e) => { const r = +e.currentTarget.value; set({ voiceRate: r }); host?.setVoice(s.voiceName, r); speak({ text: 'Sigue recto durante 2 kilómetros.', prio: 2 }); }} />
      </label>

      <h3 class="sec">Avisos en marcha</h3>
      <Toggle on={s.alertRadars} label="Radares" sub="En Alemania, Francia y Suiza la ley no permite usarlos conduciendo: desactívalos allí" onChange={(v) => set({ alertRadars: v })} />
      <Toggle on={s.alertIncidents} label="Incidencias" sub="Accidentes, obras, cortes y vehículos detenidos" onChange={(v) => set({ alertIncidents: v })} />
      <label class="field">
        <span>Avisar al pasar del límite en</span>
        <select value={s.tolerance} onChange={(e) => set({ tolerance: +e.currentTarget.value })}>
          {[0, 5, 10, 15].map((k) => <option key={k} value={k}>{k ? `${k} km/h` : 'En cuanto lo supere'}</option>)}
        </select>
      </label>
      <Toggle on={s.rememberParking} label="Recordar dónde aparco" sub="Guarda el sitio al llegar en coche" onChange={(v) => set({ rememberParking: v })} />

      <h3 class="sec">Vehículo</h3>
      <Choice label="Icono en el mapa" value={s.cursor} options={[{ v: 'arrow', label: 'Flecha', n: 'navigation-arrow' }, { v: 'car', label: 'Coche', n: 'car-profile' }]} onChange={(v) => set({ cursor: v as 'arrow' })} />
      <label class="field">
        <span>Combustible</span>
        <select value={s.fuel} onChange={(e) => set({ fuel: e.currentTarget.value as 'g95' })}>{FUELS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
      </label>
      <label class="field">
        <span>Consumo cada 100 km</span>
        <select value={s.consumption} onChange={(e) => set({ consumption: +e.currentTarget.value })}>
          <option value={0}>No calcular el gasto</option>
          {[4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8, 9, 10, 12].map((k) => <option key={k} value={k}>{String(k).replace('.', ',')} litros</option>)}
        </select>
      </label>

      <h3 class="sec">Aspecto</h3>
      <Choice label="Tema" value={s.theme} options={[{ v: 'auto', label: 'Automático', n: 'clock' }, { v: 'light', label: 'Día', n: 'sun' }, { v: 'dark', label: 'Noche', n: 'moon' }]} onChange={(v) => set({ theme: v as 'auto' })} />
      <Choice label="Tamaño del texto" value={s.textScale} options={[{ v: 1, label: 'Normal' }, { v: 1.15, label: 'Grande' }, { v: 1.3, label: 'Muy grande' }]} onChange={(v) => set({ textScale: v })} />
      <Toggle on={s.contrast} label="Contraste alto" sub="Textos y bordes más marcados, para ver mejor al sol" onChange={(v) => set({ contrast: v })} />
      <Graphics />

      <h3 class="sec">Recomendaciones inteligentes</h3>
      <StopsFrequency value={s.stopsFreq} onChange={(v) => set({ stopsFreq: v })} />
      <p class="fine">Atajo solo propone una parada cuando tiene sentido (descanso tras dos horas, hora de comer en un viaje largo…), nunca en mitad de una maniobra. Aunque elijas un intervalo, sin una necesidad real no propone nada.</p>
      {s.stopsFreq !== 'off' && (
        <>
          <label class="field">
            <span>Desvío máximo</span>
            <select value={String(s.stopsMaxDetour)} onChange={(e) => set({ stopsMaxDetour: +e.currentTarget.value })}>
              <option value="0">Según el sitio (8 a 12 min)</option>
              {[2, 5, 10].map((m) => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
          <Toggle on={s.stopsVoice} label="Decir las propuestas en voz alta" sub="Con la voz en «Todo», después de las indicaciones y nunca cerca de una maniobra" onChange={(v) => set({ stopsVoice: v })} />
          {STOP_CATS.map((c) => <Toggle key={c.id} on={s.stopsCats[c.id]} label={c.name} onChange={(v) => set({ stopsCats: { ...s.stopsCats, [c.id]: v } })} />)}
        </>
      )}

      <h3 class="sec">Privacidad y datos</h3>
      <Row title="Privacidad y datos" sub="Lo aprendido, historial, favoritos, copia de seguridad" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'privacy' })} />
      <Row title="Datos y servicios" sub="Cuántas consultas hace Atajo a cada servicio" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'usage' })} />

      <h3 class="sec">Servicios opcionales</h3>
      <form class="field col" onSubmit={(e) => { e.preventDefault(); set({ trafficKey: key.current!.value.trim() }); key.current!.blur(); say(key.current!.value.trim() ? 'Tráfico en directo activado' : 'Tráfico en directo desactivado'); }}>
        <span>Clave de TomTom, para ver los atascos en directo. Se pide en developer.tomtom.com</span>
        <div class="inline"><input ref={key} type="text" autocomplete="off" spellcheck={false} defaultValue={s.trafficKey} placeholder="Pega aquí la clave" /><Btn label="Guardar" onClick={() => key.current!.form!.requestSubmit()} /></div>
      </form>
      <form class="field col" onSubmit={(e) => { e.preventDefault(); const v = srv.current!.value.trim(); if (v && !/^https:\/\//.test(v)) return say('La dirección tiene que empezar por https://'); set({ server: v }); srv.current!.blur(); say(v ? 'Avisos compartidos activados' : 'Los avisos se quedan en tu teléfono'); }}>
        <span>Servidor de avisos, para compartirlos con otros conductores</span>
        <div class="inline"><input ref={srv} type="url" autocomplete="off" spellcheck={false} defaultValue={s.server} placeholder="https://avisos.tudominio.com" /><Btn label="Guardar" onClick={() => srv.current!.form!.requestSubmit()} /></div>
      </form>
      <Row title="De dónde salen los datos" sub="Mapas, rutas, radares y precios" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'about' })} />
    </Page>
  );
}

const SOURCES: [string, string, string][] = [
  ['Mapa', '© OpenStreetMap, OpenMapTiles y OpenFreeMap', 'https://www.openstreetmap.org/copyright'],
  ['Rutas', 'Valhalla y OSRM, servidores de FOSSGIS', 'https://valhalla.openstreetmap.de'],
  ['Búsqueda', 'Photon, Nominatim y CartoCiudad (IGN)', 'https://photon.komoot.io'],
  ['Incidencias, radares y cámaras', 'Dirección General de Tráfico y Servei Català de Trànsit', 'https://nap.dgt.es'],
  ['Precios de carburante', 'Geoportal de Gasolineras, Gobierno de España', 'https://geoportalgasolineras.es'],
  ['Satélite', 'PNOA © Instituto Geográfico Nacional. Fuera de España, Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', 'https://pnoa.ign.es'],
  ['Relieve', 'Terrain Tiles, Mapzen', 'https://registry.opendata.aws/terrain-tiles/'],
  ['El tiempo', 'Open-Meteo', 'https://open-meteo.com'],
  ['Fichas de lugares', 'Wikipedia', 'https://es.wikipedia.org'],
  ['Programa', 'MapLibre GL JS, Preact, iconos Phosphor y Maki, letra Overpass', 'https://maplibre.org'],
];
export const About = () => (
  <Page title="De dónde salen los datos">
    <p class="hint">Atajo funciona con servicios públicos y datos abiertos. Los radares y límites pueden estar desactualizados: manda siempre la señal de la carretera.</p>
    {SOURCES.map(([a, b, u]) => <Row key={a} title={a} sub={b} end={<Icon n="arrow-square-out" s={18} />} onClick={() => openUrl(u)} />)}
    <Row title="Licencias del software" sub="Textos completos" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'licenses' })} />
  </Page>
);

export function Licenses() {
  const t = useSignal('');
  useEffect(() => void fetch('licencias.txt').then((r) => r.text()).then((x) => (t.value = x)).catch(() => {}), []);
  return <Page title="Licencias"><pre class="lic">{t.value}</pre></Page>;
}

const mb = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(0)} MB` : `${Math.max(1, Math.round(b / 1e3))} kB`);

export function Offline() {
  const list = useSignal<Region[]>([]), run = useSignal<{ done: number; all: number; bytes: number; name: string } | null>(null), ctl = useRef<AbortController | null>(null);
  const space = useSignal<{ used: number; quota: number } | null>(null);
  const load = () => regions().then((r) => (list.value = r));
  useEffect(() => {
    void load();
    navigator.storage?.estimate?.().then((e) => (space.value = { used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {});
  }, []);
  const box = view.box, tiles = tilesIn(box), n = tiles.length, big = n > 3000;
  /** Descarga (o actualiza) una zona. Con datos móviles se pregunta antes. */
  const grab = async (r: { name: string; box: typeof box; id?: string }, anyway = false) => {
    const net = netInfo.value;
    if (!anyway && (net.metered || net.type === 'cell')) return say('Estás con datos móviles: la descarga puede ocupar decenas de MB', 'Descargar igualmente', () => void grab(r, true), 9000);
    const list2 = tilesIn(r.box), c = (ctl.current = new AbortController());
    run.value = { done: 0, all: list2.length, bytes: 0, name: r.name };
    const res = await fetchTiles(list2, 1, (done, bytes) => (run.value = { done, all: list2.length, bytes, name: r.name }), c.signal);
    run.value = null;
    if (c.signal.aborted) return say('Descarga cancelada: lo descargado se conserva');
    if (res.failed > list2.length * 0.02) return say(`Faltan ${res.failed} de ${list2.length} partes del mapa. Vuelve a intentarlo con conexión: lo que ya está no se repite.`);
    await saveRegion({ id: r.id ?? String(Date.now()), name: r.name, box: r.box, tiles: list2.length, bytes: res.bytes, t: Date.now() });
    say(r.id ? `${r.name}: completa y al día` : `${r.name}: descargada`);
    void load();
    navigator.storage?.estimate?.().then((e) => (space.value = { used: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {});
  };
  return (
    <Page title="Mapas sin conexión">
      <p class="hint">Se guarda la parte del mapa que estabas viendo. Además, el mapa de cada ruta se guarda solo al empezar a navegar, por si te quedas sin cobertura.</p>
      <p class="fine">Sin conexión funcionan el mapa guardado, la ruta en curso con sus indicaciones y lo último que se supo del tráfico (marcado como antiguo). Buscar, calcular rutas nuevas y recalcular necesitan conexión.</p>
      {space.value && space.value.quota > 0 && <p class="fine">Espacio de Atajo en el teléfono: {mb(space.value.used)} usados de {mb(space.value.quota)} disponibles.</p>}
      {run.value ? (
        <div class="field col">
          <span>{run.value.name}: {Math.round((run.value.done / Math.max(1, run.value.all)) * 100)} % ({mb(run.value.bytes)})</span>
          <progress max={run.value.all} value={run.value.done} />
          <Btn label="Cancelar" onClick={() => ctl.current?.abort()} />
        </div>
      ) : (
        <div class="field col">
          <span>{big ? 'La zona es demasiado grande: acerca el mapa y vuelve a entrar aquí.' : `Ocupará unos ${mb(n * 26000)}.`}</span>
          <div class="inline"><input id="zona" type="text" placeholder="Nombre de la zona" maxLength={40} /><Btn n="download-simple" label="Descargar" kind="main" disabled={big} onClick={() => void grab({ name: document.querySelector<HTMLInputElement>('#zona')?.value.trim() || 'Zona guardada', box })} /></div>
        </div>
      )}
      {list.value.length > 0 && <h3 class="sec">Zonas guardadas</h3>}
      {list.value.map((r) => (
        <Row key={r.id} lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={r.name} sub={`${mb(r.bytes)}, del ${new Date(r.t).toLocaleDateString('es-ES')}${Date.now() - r.t > 21 * 864e5 ? ' · conviene actualizarla' : ''}`} end={<>
          <Btn n="arrows-clockwise" label={`Comprobar y actualizar ${r.name}`} hideLabel kind="plain" disabled={!!run.value} onClick={(e) => { e.stopPropagation(); void grab(r); }} />
          <Btn n="trash" label={`Borrar ${r.name}`} hideLabel kind="plain" onClick={(e) => { e.stopPropagation(); deleteRegion(r.id).then(load); }} />
        </>} onClick={() => { back(); view.bounds(r.box); }} />
      ))}
    </Page>
  );
}

const FREQS: { v: Frequency; name: string; about?: string }[] = [
  { v: 'off', name: 'Nunca' },
  { v: 'relevant', name: 'Solo si hace falta', about: 'Recomendado' },
  { v: 15, name: 'Cada 15 minutos como mucho' },
  { v: 30, name: 'Cada 30 minutos como mucho' },
  { v: 60, name: 'Cada hora como mucho' },
];
const CUSTOM_MIN = [10, 20, 45, 90, 120, 180, 240];

/** Frecuencia de las paradas inteligentes: lista vertical para que quepa en cualquier pantalla. */
function StopsFrequency({ value, onChange }: { value: Frequency; onChange: (v: Frequency) => void }) {
  const custom = typeof value === 'number' && !FREQS.some((f) => f.v === value);
  return (
    <div class="radios" role="radiogroup" aria-label="Proponer paradas">
      <span class="radios-title">Proponer paradas</span>
      {FREQS.map((f) => (
        <button type="button" key={String(f.v)} role="radio" aria-checked={value === f.v} class={`row radio ${value === f.v ? 'on' : ''}`} onClick={() => onChange(f.v)}>
          <span class="row-main"><span class="row-title">{f.name}</span>{f.about && <span class="row-sub">{f.about}</span>}</span>
          <span class="radio-dot" />
        </button>
      ))}
      <button type="button" role="radio" aria-checked={custom} class={`row radio ${custom ? 'on' : ''}`} onClick={() => !custom && onChange(45)}>
        <span class="row-main"><span class="row-title">A medida</span><span class="row-sub">{custom ? `Cada ${freqGap(value)} minutos como mucho` : 'Elige cada cuántos minutos'}</span></span>
        <span class="radio-dot" />
      </button>
      {custom && (
        <label class="field">
          <span>Minutos entre propuestas</span>
          <select value={String(freqGap(value))} onChange={(e) => onChange(+e.currentTarget.value)}>
            {CUSTOM_MIN.map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
      )}
    </div>
  );
}
