import { locale, msg, rtl } from './i18n/index.ts';
import { review } from './state/found.ts';
import { keepSkyLog } from './state/skylog.ts';
import { keepWarm, warmStart } from './state/warm.ts';
import './styles/app.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { host, on } from './native/bridge.ts';
import { view } from './map/view.ts';
import { dark, directions, editPlan, go, home, loadAround, mapUp, me, openCategory, openPlace, plan, push, say, screen, sheet, startMap, takeUpTrip, toast } from './state/app.ts';
import { set } from './state/settings.ts';
import { CATEGORIES } from './api/overpass.ts';
import { parseCoords, reverse, search } from './api/search.ts';
import type { Place } from './types.ts';
import { request } from './api/http.ts';
import { batteryFree, compass, darkOff, locStatus, precise, requestLocation, useCompass } from './state/location.ts';
import { power } from './state/graphics.ts';
import { addStop, arrived, free, prompt, session, stop } from './state/nav.ts';
import { loadReports } from './state/reports.ts';
import { saved, settings } from './state/settings.ts';
import { ArrivedCard, FreeView, NavMenu, NavView, ReportSheet } from './ui/navview.tsx';
import { FilterLayer } from './ui/filters.tsx';
import { Credit, Explore, LocationCard, MapControls, TopChips } from './ui/explore.tsx';
import { Icon, landscape, pip, safe, size, upd as measure } from './ui/kit.tsx';
import { afterPaint } from './util/paint.ts';
import { mountLayers } from './ui/layers.tsx';
import { exitsIn, move } from './ui/motion.ts';
import { CameraSheet, HazardSheet, LayersSheet } from './ui/panels.tsx';
import './state/downloads.ts';
import { PlaceSheet } from './ui/place.tsx';
import { HereButton, Results } from './ui/results.tsx';
import { Planner } from './ui/plan.tsx';
import { SightsMap, TrailMap } from './ui/sights.tsx';
import { truckLine } from './ui/truck.tsx';
import { putTruck, saveTruck } from './state/truck.ts';
import type { Truck } from './truck/rules.ts';
import { parseLink, type AvoidKey, type LinkAction, type Target } from './api/links.ts';
import { conn, netInfo, netIs } from './state/net.ts';
import { keepFresh } from './state/updates.ts';
import { forgetScreens, keepScreens, reopenScreens } from './state/reopen.ts';
import { refreshFlags } from './state/features.ts';
import { getJson } from './api/http.ts';
import './state/eta.ts';
import './offline/regions.ts';
import './state/smartstops.ts';

function Toast() {
  const t = toast.value;
  if (!t) return null;
  return (
    <div class="toast" role="status" key={t.t}>
      <span>{t.text}</span>
      {t.action && <button type="button" onClick={() => { toast.value = null; t.run?.(); }}>{t.action}</button>}
    </div>
  );
}

function App() {
  const s = screen.value, o = sheet.value;
  // Conduciendo sin destino se puede buscar y elegir ruta sin dejar de recibir avisos
  const driving = !!session.value || (!!free.value && s.id === 'explore');
  // Al preparar una ruta lo dice cada ruta: arriba está el cuadro con la salida y el destino
  const cut = conn.value !== 'online' && !driving && s.id !== 'plan';
  const pages = useRef<HTMLDivElement>(null), exits = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { exitsIn(exits.current); return mountLayers(pages.current!); }, []);
  return (
    <div class={`app ${landscape() ? 'land' : ''} ${driving ? 'driving' : ''} ${cut ? 'cut' : ''}`}>
      <div id="map" />
      {cut && <div class={`offline ${conn.value}`} role="status"><Icon n={conn.value === 'offline' ? 'wifi-slash' : 'wifi-low'} s={18} />{conn.value === 'offline' ? msg('app.sin_conexion_uso_lo_descargado') : msg('app.conexion_debil')}</div>}
      <TopChips />
      <MapControls />
      <HereButton />
      <Credit />
      {driving && s.id !== 'search' ? (session.value ? <NavView /> : <FreeView />) : (
        <>
          {s.id === 'explore' && <Explore />}
          {s.id === 'place' && <PlaceSheet p={s.place} loading={s.loading} />}
          {s.id === 'results' && <Results />}
          {s.id === 'plan' && <Planner />}
          {s.id === 'sightsmap' && <SightsMap />}
          {s.id === 'trail' && <TrailMap s={s.sight} />}
        </>
      )}
      <LocationCard />
      <div class="exits" ref={exits} />
      <div class="pages" ref={pages} />
      {o?.id === 'layers' && <LayersSheet />}
      {o?.id === 'report' && <ReportSheet />}
      {o?.id === 'hazard' && <HazardSheet h={o.h} />}
      {o?.id === 'camera' && <CameraSheet c={o.c} />}
      {o?.id === 'navmenu' && <NavMenu />}
      <FilterLayer />
      {arrived.value && <ArrivedCard />}
      <Toast />
    </div>
  );
}

// --- sistema ----------------------------------------------------------------------------------------------

const root = document.documentElement;
function insets(i: { top: number; right: number; bottom: number; left: number }) {
  safe.value = i;
  for (const k of ['top', 'right', 'bottom', 'left'] as const) root.style.setProperty(`--sa${k[0]}`, `${i[rtl && k === 'left' ? 'right' : rtl && k === 'right' ? 'left' : k]}px`); // en los idiomas que se leen al revés, --sal es el lado por el que se empieza
}
on('insets', insets);
// La ventana ha cambiado: de forma (flotante, partida), de tamaño o de sitio. Android avisa varias veces mientras se coloca; se mira lo que mide y,
// si el mapa no encaja, se ajusta. Sin esperar a que nadie toque la pantalla
const window_ = () => { measure(); view.refit(); };
on('pip', (b: boolean) => { root.classList.toggle('pip', b); pip.value = b; window_(); });
on('window', window_);
// La ventana ha cambiado de forma: lo que se recoloca aparece en su sitio nuevo, en vez de dar un salto
let shape = '';
effect(() => {
  const s = `${landscape()}|${Math.round(size.value.w / 90)}`, was = shape;
  shape = s;
  if (was && was !== s) requestAnimationFrame(() => { for (const el of document.querySelectorAll('.app > :is(.sheet, .fabs, .nav, .plan-top), .layer:last-child .page-body')) void move(el, [{ opacity: 0.2 }, { opacity: 1 }], 200, { easing: 'linear' }); });
});

effect(() => {
  const st = settings.value;
  root.style.setProperty('--ts', String(Math.min(1.4, Math.max(0.9, st.textScale || 1))));
  if (st.contrast) root.dataset.contrast = 'alto';
  else delete root.dataset.contrast;
});
effect(() => {
  root.dataset.theme = dark.value ? 'dark' : 'light';
  host?.bars(!dark.value && !settings.value.satellite);
});
effect(() => view.heading(compass.value));
effect(() => host?.motion?.(settings.value.motion ?? 'auto'));

/** Abre un sitio que llega de fuera. En plena ruta se pregunta qué hacer con él, sin tapar el mapa. */
function offer(p: Place, go = false) {
  if (!session.value) return go ? directions(p) : openPlace(p);
  prompt.value = {
    id: `link:${p.id}`, title: p.name, detail: p.address, yes: msg('app.ir_ahora'), no: msg('app.anadir_parada'), until: Date.now() + 30000,
    onYes: () => { stop(); directions(p); },
    onNo: () => void addStop(p),
  };
}

/** Sitio a partir de un destino de la Navigation API: coordenadas (con su nombre) o una dirección. */
async function resolveTarget(t: Target, quiet = false): Promise<Place | null> {
  if ('at' in t) {
    const p = await reverse(t.at).catch(() => null);
    return { ...(p ?? { icon: 'marker' }), name: t.name ?? p?.name ?? msg('app.destino'), id: `pt:${t.at.join()}`, at: t.at };
  }
  const [p] = await search(t.address, me()).catch(() => [] as Place[]);
  // Solo coincide en parte: no se navega a ciegas, la persona elige en el buscador
  if (p && p.quality === 'partial') {
    if (quiet) return null;
    push({ id: 'search', for: 'go', text: t.address });
    return null;
  }
  return p ? { ...p, name: t.name ?? p.name } : null;
}

/** Petición de la Navigation API en curso: si llega otra, la anterior deja de valer (gana la última). */
let linkSeq = 0;

/** Arranca la navegación en cuanto la ruta esté calculada (o se rinde si hay un error). */
function startWhenReady(seq: number) {
  const t0 = Date.now();
  const dispose = effect(() => {
    const p = plan.value;
    const done = (p.routes.length && !p.loading) || !!p.error || Date.now() - t0 > 30000 || seq !== linkSeq;
    if (!done) return;
    queueMicrotask(() => {
      dispose();
      if (seq !== linkSeq || !p.routes.length || screen.value.id !== 'plan' || session.value) return;
      // Una ruta con tramos por los que no se cabe no arranca sola: la persona la revisa
      if (p.routes[p.sel]?.truck?.blocks.length) return say(msg('app.la_ruta_tiene_tramos_no_aptos_para_tu'), undefined, undefined, 8000);
      go();
    });
  });
}

/**
 * Atajo Navigation API (docs/api-navegacion.md). Todo llega validado por parseLink. En plena ruta,
 * nada la interrumpe sin preguntar.
 */
async function runLink(a: Exclude<LinkAction, null>) {
  const seq = ++linkSeq, stale = () => seq !== linkSeq;
  if (a.kind === 'error') return say(msg('app.enlace_de_atajo_no_valido', { motivo: a.why }), undefined, undefined, 7000);
  if (a.kind === 'search') {
    if (!session.value) home();
    return push({ id: 'search', for: 'go', text: a.q });
  }
  const need = async (t: Target) => {
    const p = await resolveTarget(t);
    // Mientras se buscaba el destino ha llegado otra petición: esta ya no vale
    if (stale()) return null;
    // Si se ha abierto el buscador para elegir (coincidencia parcial), no hace falta el aviso
    if (!p && screen.value.id !== 'search') say(msg('app.no_encuentro_ese_destino'));
    return p;
  };
  // Preferencias de la ruta que pide la otra app: se aplican a esta ruta y quedan como ajustes visibles
  const prefer = (av?: AvoidKey[]) => av && set({ avoid: { tolls: av.includes('tolls'), motorways: av.includes('motorways'), ferries: av.includes('ferries'), unpaved: av.includes('unpaved') || settings.value.avoid.unpaved } });
  // El vehículo de la otra app se queda en «Vehículos grandes» y se usa en esta ruta: se ve cuál es
  const load = (t?: Truck) => { if (!t) return; saveTruck(t); putTruck({ active: t.id }); say(msg('app.ruta_para', { nombre: t.name, datos: truckLine(t) }), undefined, undefined, 6000); };
  if (a.kind === 'navigate') {
    const p = await need(a.to);
    if (!p) return;
    load(a.truck);
    if (a.mode) set({ mode: a.mode });
    prefer(a.avoid);
    if (session.value) return offer(p, true);
    home();
    directions(p);
    startWhenReady(seq);
    return;
  }
  if (a.kind === 'add-stop') {
    const p = await need(a.stop);
    if (!p) return;
    if (!session.value) {
      home();
      return openPlace(p);
    }
    prompt.value = { id: `api:${p.id}`, title: msg('app.anadir_parada_en', { nombre: p.name }), detail: msg('app.te_lo_pide_otra_app'), yes: msg('app.anadir_parada'), no: msg('app.ahora_no'), until: Date.now() + 30000, onYes: () => void addStop(p) };
    return;
  }
  // plan: se muestra la ruta, no se arranca
  const to = await need(a.to);
  if (!to) return;
  const via: Place[] = [], lost: string[] = [];
  for (const t of [...a.via.map((at): Target => ({ at })), ...(a.stops ?? [])]) { const p = await resolveTarget(t, true); if (stale()) return; if (p) via.push(p); else lost.push('address' in t ? t.address : ''); }
  if (lost.length) say(msg('app.no_encuentro', { n: lost.length === 1 ? msg('app.la_parada', { n: lost[0] }) : msg('app.n_paradas', { n: lost.length }) }), undefined, undefined, 7000);
  const from = a.from ? await resolveTarget({ at: a.from }) : null;
  if (stale()) return;
  prefer(a.avoid);
  const show = () => {
    load(a.truck);
    home();
    directions(to, from);
    editPlan({ stops: [...via, to], ...(a.mode ? { mode: a.mode } : {}) });
  };
  if (!session.value) return show();
  prompt.value = { id: `api-plan:${to.id}`, title: msg('app.ver_otra_ruta_hacia', { nombre: to.name }), detail: msg('app.terminara_la_navegacion_actual'), yes: msg('app.ver_la_ruta'), no: msg('app.seguir'), until: Date.now() + 30000, onYes: () => { stop(); show(); } };
}

/** Enlaces atajo://, geo:, google.navigation: y texto compartido desde otras apps. */
async function openLink(raw: string) {
  const s = raw.trim();
  const api = parseLink(s);
  if (api) return runLink(api);
  if (s === 'atajo:casa' || s === 'atajo:trabajo') {
    const p = s.endsWith('casa') ? saved.value.home : saved.value.work;
    return p ? offer(p, true) : push({ id: 'search', for: s.endsWith('casa') ? 'home' : 'work' });
  }
  if (s === 'atajo:gasolineras') {
    if (session.value) sheet.value = { id: 'navmenu' };
    return void openCategory(CATEGORIES[0]);
  }
  const q = /[?&](?:q|daddr)=([^&]+)/.exec(s)?.[1] ?? /^google\.navigation:q=([^&]+)/.exec(s)?.[1];
  const text = q ? decodeURIComponent(q.replace(/\+/g, ' ')) : s;
  const label = /^-?[\d.]+,\s*-?[\d.]+\s*\((.+)\)$/.exec(text)?.[1];
  let at = parseCoords(text.replace(/\s*\(.+\)$/, '')) ?? parseCoords(s);
  const url = /https?:\/\/\S+/.exec(s)?.[0];
  if (!at && url && host) {
    // Enlace corto de otra app de mapas: las coordenadas están en la dirección a la que redirige
    try {
      const r = await request(url, { timeout: 12000, headers: { 'X-Atajo-Final-Url': '1' } });
      const body = await r.text();
      at = parseCoords(body.split('\n', 1)[0]);
    } catch { /* sin red: se busca el texto */ }
  }
  home();
  if (at) {
    const id = `pt:${at.join()}`, base: Place = { name: label ?? msg('app.punto_compartido'), icon: 'marker', id, at };
    // Fuera de ruta, la ficha sale ya; la dirección llega después (Nominatim admite una petición por segundo)
    if (!session.value) openPlace(base);
    const p = await reverse(at).catch(() => null);
    const full: Place = { ...(p ?? base), name: label ?? p?.name ?? base.name, id, at };
    if (!session.value) {
      const top = screen.value;
      if (top.id === 'place' && top.place.id === id) openPlace(full, { replace: true, fly: false });
      return;
    }
    return offer(full);
  }
  const words = text.replace(/https?:\/\/\S+/g, '').trim();
  if (!words) return;
  const [p] = await search(words, null).catch(() => []);
  if (p) offer(p);
  else if (!session.value) push({ id: 'search', for: 'go' });
}
on('link', openLink);

/**
 * El mapa normal necesita WebGL 2. Algunas tablets y radios de coche baratas tienen gráficos que no lo admiten: si MapLibre no
 * puede crear el mapa, se apunta y se arranca la compilación con el motor anterior, que dibuja con WebGL 1 (arranque.js). Aquí no
 * se crea un contexto de prueba: costaba un contexto gráfico de más en cada arranque de todos los demás.
 */
const fatal = (text: string) => { const p = document.createElement('p'); p.className = 'fatal'; p.textContent = text; document.body.replaceChildren(p); };
export function gpuFail() {
  try {
    if (!__GL1__) {
      localStorage.setItem('motor', 'gl1');
      return void location.reload();
    }
  } catch { /* sin almacenamiento no se puede recordar: se explica */ }
  fatal(msg('app.sin_graficos'));
}
// Con el motor anterior, si una actualización ha traído WebGL 2 se vuelve al normal en el próximo arranque
// Para las pruebas automáticas del navegador, que miran qué hay dibujado y no esperan a que toque mirar si hay datos nuevos
if (navigator.webdriver) Object.assign(window, { __mapa: view, __al_dia: keepFresh });
if (__GL1__) try { if (document.createElement('canvas').getContext('webgl2')) localStorage.removeItem('motor'); } catch { /* sigue igual */ }
const gl: 'ok' | 'old' = typeof WebGL2RenderingContext === 'undefined' ? 'old' : 'ok';
if (gl !== 'ok') {
  fatal(msg('app.webview_antigua'));
} else {
  /** El sistema cerró la página en plena ruta y la parte nativa sigue en marcha */
  let midway = false;
  /** Es la ventana de antes, que cerró Android: se vuelve a la pantalla en la que se estaba */
  let before = false;
  if (host) try {
    const i = JSON.parse(host.info());
    if (i.insets) insets(i.insets);
    if (i.granted) locStatus.value = 'searching'; // la parte nativa empieza a enviar posiciones con ready()
    if (i.fine === false) precise.value = false;
    if (i.battery === false) batteryFree.value = false;
    if (i.darkOff) darkOff.value = true;
    midway = !!i.resume;
    before = !!i.again && !midway;
    if (i.power) power.value = i.power;
    if (i.net) netIs(i.net);
    host.speaks?.(locale);
    if (settings.value.voiceName || settings.value.voiceRate !== 1) host.setVoice(settings.value.voiceName, settings.value.voiceRate);
  } catch (e) {
    console.error(e);
  }
  try { if (sessionStorage.getItem('idioma')) { sessionStorage.removeItem('idioma'); before = !midway; } } catch { /* al inicio */ }
  render(<App />, document.getElementById('app')!);
  performance.mark('interfaz'); // para medir el arranque (tools/emulador/entrada.mjs, web/test/perf)
  // Primero se ve la interfaz y justo después se crea el mapa, que es lo más lento de todo el arranque. Lo que llega de
  // fuera (posición, enlaces, avisos) empieza cuando ya hay mapa: es lo que hace ready()
  afterPaint(() => {
    try {
      startMap(document.getElementById('map')!);
      mapUp.value = true;
    } catch (e) {
      // MapLibre no ha podido crear el contexto WebGL 2: el equipo no puede dibujar el mapa
      console.warn(e);
      gpuFail();
    }
    loadReports();
    if (host) {
      useCompass(true);
      host.ready();
      performance.mark('mapa');
      const c = view.map?.project(view.map.getCenter()), k = devicePixelRatio || 1;
      host.opened?.(Math.round((c?.x ?? innerWidth / 2) * k), Math.round((c?.y ?? innerHeight / 2) * k));
    } else if (__DEV__) requestLocation();
    void takeUpTrip(midway);
    if (before) void reopenScreens().catch(() => {}); else forgetScreens();
    document.addEventListener('visibilitychange', () => document.hidden && keepScreens());
    setInterval(() => !session.value && view.map && document.visibilityState === 'visible' && loadAround(), 60e3);
    // Ajustes remotos de funciones: como mucho una vez al día, en segundo plano, para el próximo arranque
    setTimeout(() => void refreshFlags((u) => getJson(u, { timeout: 8000 })), 15000);
    setTimeout(() => { if (!session.value) warmStart(); }, 2500);
    setTimeout(keepWarm, 1500);
    setTimeout(keepSkyLog, 1200);
    // Lo descargado, al día: con la app ya en marcha, y al volver a una wifi
    setTimeout(() => { void keepFresh(); netInfo.subscribe((n) => { if (n.type === 'wifi') setTimeout(() => void keepFresh(), 8000); }); }, 20000);
    // Los sitios recuperados en búsquedas anteriores: unos pocos cada vez, con la app ya en marcha y sin estorbar a una ruta
    setTimeout(() => { if (!session.value) void review().catch(() => {}); }, 45000);
  });
}
