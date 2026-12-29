import { review } from './state/found.ts';
import { keepWarm, warmStart } from './state/warm.ts';
import { MyPlan } from './ui/myplan.tsx';
import './styles/app.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { useLayoutEffect } from 'preact/hooks';
import { host, on } from './native/bridge.ts';
import { view } from './map/view.ts';
import { CorrectScreen, FixesScreen, MissingScreen } from './ui/correct.tsx';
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
import { Icon, landscape, pip, safe, upd as measure } from './ui/kit.tsx';
import { afterPaint } from './util/paint.ts';
import { About, CameraSheet, HazardSheet, LayersSheet, Licenses } from './ui/panels.tsx';
import { Advanced, Settings, UsagePage } from './ui/settings.tsx';
import { Offline } from './ui/regions.tsx';
import { GpsDiagnostics } from './ui/diagnostics.tsx';
import { EtaStats } from './ui/etastats.tsx';
import './state/downloads.ts';
import { PlaceSheet } from './ui/place.tsx';
import { HereButton, Results } from './ui/results.tsx';
import { Planner } from './ui/plan.tsx';
import { SearchScreen } from './ui/search.tsx';
import { MySights, SightListPage, SightPage, SightsMap, SightsPage, TrailMap } from './ui/sights.tsx';
import { ItineraryPage, TripPage } from './ui/trip.tsx';
import { TruckEdit, TruckHours, truckLine, TrucksPage } from './ui/truck.tsx';
import { putTruck, saveTruck } from './state/truck.ts';
import type { Truck } from './truck/rules.ts';
import { AllCategories, FoundPage } from './ui/data.tsx';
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
  // Con una pantalla que lo tapa entero, el mapa descansa (cuando ha terminado de entrar: hasta entonces se ve por detrás)
  useLayoutEffect(() => {
    const p = document.querySelector('.app > .page');
    // En la ventana flotante las pantallas se quitan y se ve el mapa, aunque se minimizara con los ajustes abiertos
    if (!p || pip.value) return view.cover(false);
    const t = setTimeout(() => { const r = p.getBoundingClientRect(); view.cover(p.isConnected && r.width >= innerWidth - 1 && r.height >= innerHeight - 1); }, 280);
    return () => clearTimeout(t);
  }, [s.id, pip.value]);
  return (
    <div class={`app ${landscape() ? 'land' : ''} ${driving ? 'driving' : ''} ${cut ? 'cut' : ''}`}>
      <div id="map" />
      {cut && <div class={`offline ${conn.value}`} role="status"><Icon n={conn.value === 'offline' ? 'wifi-slash' : 'wifi-low'} s={18} />{conn.value === 'offline' ? 'Sin conexión: uso lo descargado' : 'Conexión débil'}</div>}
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
      {s.id === 'search' && <SearchScreen why={s.for} text={s.text} />}
      {s.id === 'settings' && <Settings key={s.tab ?? ''} tab={s.tab} />}
      {s.id === 'advanced' && <Advanced />}
      {s.id === 'offline' && <Offline />}
      {s.id === 'about' && <About />}
      {s.id === 'licenses' && <Licenses />}
      {s.id === 'sights' && <SightsPage scope={s.scope} />}
      {s.id === 'sightlist' && <SightListPage section={s.section} />}
      {s.id === 'mysights' && <MySights />}
      {s.id === 'sight' && <SightPage key={s.sight.id} s={s.sight} />}
      {s.id === 'itinerary' && <ItineraryPage />}
      {s.id === 'trip' && <TripPage />}
      {s.id === 'trucks' && <TrucksPage />}
      {s.id === 'truckedit' && <TruckEdit key={s.truck.id} truck={s.truck} fresh={s.fresh} />}
      {s.id === 'truckhours' && <TruckHours />}
      {s.id === 'found' && <FoundPage />}
      {s.id === 'usage' && <UsagePage />}
      {s.id === 'gpsdiag' && <GpsDiagnostics />}
      {s.id === 'etastats' && <EtaStats />}
      {s.id === 'myplan' && <MyPlan />}
      {s.id === 'categories' && <AllCategories />}
      {s.id === 'correct' && <CorrectScreen p={s.place} />}
      {s.id === 'missing' && <MissingScreen name={s.name} />}
      {s.id === 'fixes' && <FixesScreen />}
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
  for (const k of ['top', 'right', 'bottom', 'left'] as const) root.style.setProperty(`--sa${k[0]}`, `${i[k]}px`);
}
on('insets', insets);
// La ventana ha cambiado: de forma (flotante, partida), de tamaño o de sitio. Android avisa varias veces mientras se coloca; se mira lo que mide y,
// si el mapa no encaja, se ajusta. Sin esperar a que nadie toque la pantalla
const window_ = () => { measure(); view.refit(); };
on('pip', (b: boolean) => { root.classList.toggle('pip', b); pip.value = b; window_(); });
on('window', window_);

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

/** Abre un sitio que llega de fuera. En plena ruta se pregunta qué hacer con él, sin tapar el mapa. */
function offer(p: Place, go = false) {
  if (!session.value) return go ? directions(p) : openPlace(p);
  prompt.value = {
    id: `link:${p.id}`, title: p.name, detail: p.address, yes: 'Ir ahora', no: 'Añadir parada', until: Date.now() + 30000,
    onYes: () => { stop(); directions(p); },
    onNo: () => void addStop(p),
  };
}

/** Sitio a partir de un destino de la Navigation API: coordenadas (con su nombre) o una dirección. */
async function resolveTarget(t: Target, quiet = false): Promise<Place | null> {
  if ('at' in t) {
    const p = await reverse(t.at).catch(() => null);
    return { ...(p ?? { icon: 'marker' }), name: t.name ?? p?.name ?? 'Destino', id: `pt:${t.at.join()}`, at: t.at };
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
      if (p.routes[p.sel]?.truck?.blocks.length) return say('La ruta tiene tramos no aptos para tu vehículo: revísala antes de empezar', undefined, undefined, 8000);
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
  if (a.kind === 'error') return say(`Enlace de Atajo no válido: ${a.why}`, undefined, undefined, 7000);
  if (a.kind === 'search') {
    if (!session.value) home();
    return push({ id: 'search', for: 'go', text: a.q });
  }
  const need = async (t: Target) => {
    const p = await resolveTarget(t);
    // Mientras se buscaba el destino ha llegado otra petición: esta ya no vale
    if (stale()) return null;
    // Si se ha abierto el buscador para elegir (coincidencia parcial), no hace falta el aviso
    if (!p && screen.value.id !== 'search') say('No encuentro ese destino');
    return p;
  };
  // Preferencias de la ruta que pide la otra app: se aplican a esta ruta y quedan como ajustes visibles
  const prefer = (av?: AvoidKey[]) => av && set({ avoid: { tolls: av.includes('tolls'), motorways: av.includes('motorways'), ferries: av.includes('ferries'), unpaved: av.includes('unpaved') || settings.value.avoid.unpaved } });
  // El vehículo de la otra app se queda en «Vehículos grandes» y se usa en esta ruta: se ve cuál es
  const load = (t?: Truck) => { if (!t) return; saveTruck(t); putTruck({ active: t.id }); say(`Ruta para ${t.name}: ${truckLine(t)}`, undefined, undefined, 6000); };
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
    prompt.value = { id: `api:${p.id}`, title: `¿Añadir parada en ${p.name}?`, detail: 'Te lo pide otra app', yes: 'Añadir parada', no: 'Ahora no', until: Date.now() + 30000, onYes: () => void addStop(p) };
    return;
  }
  // plan: se muestra la ruta, no se arranca
  const to = await need(a.to);
  if (!to) return;
  const via: Place[] = [], lost: string[] = [];
  for (const t of [...a.via.map((at): Target => ({ at })), ...(a.stops ?? [])]) { const p = await resolveTarget(t, true); if (stale()) return; if (p) via.push(p); else lost.push('address' in t ? t.address : ''); }
  if (lost.length) say(`No encuentro ${lost.length === 1 ? `la parada «${lost[0]}»` : `${lost.length} paradas`}`, undefined, undefined, 7000);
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
  prompt.value = { id: `api-plan:${to.id}`, title: `¿Ver otra ruta hacia ${to.name}?`, detail: 'Terminará la navegación actual', yes: 'Ver la ruta', no: 'Seguir', until: Date.now() + 30000, onYes: () => { stop(); show(); } };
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
    const id = `pt:${at.join()}`, base: Place = { name: label ?? 'Punto compartido', icon: 'marker', id, at };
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
const GPU_FAIL = '<p class="fatal">Este equipo no puede dibujar el mapa. Actualiza Android System WebView en Play Store y vuelve a abrir Atajo. Si ya está al día, sus gráficos no son compatibles.</p>';
export function gpuFail() {
  try {
    if (!__GL1__) {
      localStorage.setItem('motor', 'gl1');
      return void location.reload();
    }
  } catch { /* sin almacenamiento no se puede recordar: se explica */ }
  document.body.innerHTML = GPU_FAIL;
}
// Con el motor anterior, si una actualización ha traído WebGL 2 se vuelve al normal en el próximo arranque
// Para las pruebas automáticas del navegador, que miran qué hay dibujado y no esperan a que toque mirar si hay datos nuevos
if (navigator.webdriver) Object.assign(window, { __mapa: view, __al_dia: keepFresh });
if (__GL1__) try { if (document.createElement('canvas').getContext('webgl2')) localStorage.removeItem('motor'); } catch { /* sigue igual */ }
const gl: 'ok' | 'old' = typeof WebGL2RenderingContext === 'undefined' ? 'old' : 'ok';
if (gl !== 'ok') {
  document.body.innerHTML = '<p class="fatal">Tu móvil tiene una versión antigua de Android System WebView. Actualízala en Play Store y vuelve a abrir Atajo.</p>';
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
    if (settings.value.voiceName || settings.value.voiceRate !== 1) host.setVoice(settings.value.voiceName, settings.value.voiceRate);
  } catch (e) {
    console.error(e);
  }
  render(<App />, document.getElementById('app')!);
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
    } else if (__DEV__) requestLocation();
    void takeUpTrip(midway);
    if (before) void reopenScreens().catch(() => {}); else forgetScreens();
    document.addEventListener('visibilitychange', () => document.hidden && keepScreens());
    setInterval(() => !session.value && view.map && document.visibilityState === 'visible' && loadAround(), 60e3);
    // Ajustes remotos de funciones: como mucho una vez al día, en segundo plano, para el próximo arranque
    setTimeout(() => void refreshFlags((u) => getJson(u, { timeout: 8000 })), 15000);
    setTimeout(() => { if (!session.value) warmStart(); }, 2500);
    setTimeout(keepWarm, 1500);
    // Lo descargado, al día: con la app ya en marcha, y al volver a una wifi
    setTimeout(() => { void keepFresh(); netInfo.subscribe((n) => { if (n.type === 'wifi') setTimeout(() => void keepFresh(), 8000); }); }, 20000);
    // Los sitios recuperados en búsquedas anteriores: unos pocos cada vez, con la app ya en marcha y sin estorbar a una ruta
    setTimeout(() => { if (!session.value) void review().catch(() => {}); }, 45000);
  });
}
