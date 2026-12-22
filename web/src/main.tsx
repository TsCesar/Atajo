import './styles/app.css';
import { effect } from '@preact/signals';
import { render } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { host, on } from './native/bridge.ts';
import { view } from './map/view.ts';
import { dark, directions, home, loadAround, online, openCategory, openPlace, push, screen, sheet, startMap, toast } from './state/app.ts';
import { CATEGORIES } from './api/overpass.ts';
import { parseCoords, reverse, search } from './api/search.ts';
import type { Place } from './types.ts';
import { request } from './api/http.ts';
import { batteryFree, compass, locStatus, precise, requestLocation, useCompass } from './state/location.ts';
import { power } from './state/graphics.ts';
import { addStop, arrived, free, prompt, session, stop } from './state/nav.ts';
import { loadReports } from './state/reports.ts';
import { saved, settings } from './state/settings.ts';
import { ArrivedCard, FreeView, NavMenu, NavView, ReportSheet } from './ui/navview.tsx';
import { Credit, Explore, LocationCard, MapControls, TopChips } from './ui/explore.tsx';
import { Icon, landscape, safe } from './ui/kit.tsx';
import { About, CameraSheet, HazardSheet, LayersSheet, Licenses, Offline, Settings } from './ui/panels.tsx';
import { PlaceSheet, Results } from './ui/place.tsx';
import { Planner } from './ui/plan.tsx';
import { SearchScreen } from './ui/search.tsx';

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
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => startMap(el.current!), []);
  const s = screen.value, o = sheet.value;
  // Conduciendo sin destino se puede buscar y elegir ruta sin dejar de recibir avisos
  const driving = !!session.value || (!!free.value && s.id === 'explore');
  return (
    <div class={`app ${landscape() ? 'land' : ''} ${driving ? 'driving' : ''}`}>
      <div id="map" ref={el} />
      {!online.value && !driving && <div class="offline"><Icon n="wifi-slash" s={18} />Sin conexión</div>}
      <TopChips />
      <MapControls />
      <Credit />
      {driving && s.id !== 'search' ? (session.value ? <NavView /> : <FreeView />) : (
        <>
          {s.id === 'explore' && <Explore />}
          {s.id === 'place' && <PlaceSheet p={s.place} loading={s.loading} />}
          {s.id === 'results' && <Results />}
          {s.id === 'plan' && <Planner />}
        </>
      )}
      <LocationCard />
      {s.id === 'search' && <SearchScreen why={s.for} />}
      {s.id === 'settings' && <Settings />}
      {s.id === 'offline' && <Offline />}
      {s.id === 'about' && <About />}
      {s.id === 'licenses' && <Licenses />}
      {o?.id === 'layers' && <LayersSheet />}
      {o?.id === 'report' && <ReportSheet />}
      {o?.id === 'hazard' && <HazardSheet h={o.h} />}
      {o?.id === 'camera' && <CameraSheet c={o.c} />}
      {o?.id === 'navmenu' && <NavMenu />}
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
on('pip', (b: boolean) => root.classList.toggle('pip', b));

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

/** Enlaces geo:, google.navigation: y texto compartido desde otras apps. */
async function openLink(raw: string) {
  const s = raw.trim();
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
    const p = await reverse(at).catch(() => null);
    return offer({ ...(p ?? { name: 'Punto compartido', icon: 'marker' }), name: label ?? p?.name ?? 'Punto compartido', id: `pt:${at.join()}`, at });
  }
  const words = text.replace(/https?:\/\/\S+/g, '').trim();
  if (!words) return;
  const [p] = await search(words, null).catch(() => []);
  if (p) offer(p);
  else if (!session.value) push({ id: 'search', for: 'go' });
}
on('link', openLink);

/** El mapa necesita WebGL 2. Algunas tablets y radios de coche baratas tienen gráficos que no lo admiten. */
function webgl(): 'ok' | 'old' | 'gpu' {
  if (typeof WebGL2RenderingContext === 'undefined') return 'old';
  try {
    const c = document.createElement('canvas').getContext('webgl2');
    if (!c) return 'gpu';
    c.getExtension('WEBGL_lose_context')?.loseContext();
    return 'ok';
  } catch {
    return 'gpu';
  }
}
const gl = webgl();
if (gl !== 'ok') {
  document.body.innerHTML =
    gl === 'old'
      ? '<p class="fatal">Tu móvil tiene una versión antigua de Android System WebView. Actualízala en Play Store y vuelve a abrir Atajo.</p>'
      : '<p class="fatal">Este equipo no puede dibujar el mapa: su procesador gráfico no admite WebGL 2. Actualiza Android System WebView en Play Store; si ya está al día, el equipo no es compatible con Atajo.</p>';
} else {
  render(<App />, document.getElementById('app')!);
  loadReports();
  if (host) {
    try {
      const i = JSON.parse(host.info());
      if (i.insets) insets(i.insets);
      if (i.granted) locStatus.value = 'searching'; // la parte nativa empieza a enviar posiciones con ready()
      if (i.fine === false) precise.value = false;
      if (i.battery === false) batteryFree.value = false;
      if (i.power) power.value = i.power;
      if (settings.value.voiceName || settings.value.voiceRate !== 1) host.setVoice(settings.value.voiceName, settings.value.voiceRate);
    } catch (e) {
      console.error(e);
    }
    useCompass(true);
    host.ready();
  } else if (__DEV__) requestLocation();
  setInterval(() => !session.value && view.map && document.visibilityState === 'visible' && loadAround(), 60e3);
}
