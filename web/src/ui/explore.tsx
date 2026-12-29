import { catName, kindName } from '../i18n/kinds.ts';
import { msg, when } from '../i18n/index.ts';
import { degrees } from '../i18n/units.ts';
import { host } from '../native/bridge.ts';
import { enabled } from '../state/features.ts';
import { computed, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { OutingCard } from './visit.tsx';
import { CATEGORIES } from '../api/overpass.ts';
import { weather, type Weather } from '../api/extras.ts';
import { view, type Follow } from '../map/view.ts';
import { fmtDist, fmtDur } from '../nav/phrases.ts';
import { directions, drive, mapUp, me, openAnyCategory, openPlace, openSights, parkedPlace, push, screen, sheet } from '../state/app.ts';
import { clock, fix, fixIt, gnss, locStatus, precise, quality, requestLocation, wrong } from '../state/location.ts';
import { save, saved, settings } from '../state/settings.ts';
import { free, session } from '../state/nav.ts';
import { trafficError, trafficHour, trafficState } from '../state/traffic.ts';
import { dist } from '../util/geo.ts';
import { conn } from '../state/net.ts';
import { exploreTrouble } from './where.ts';
import { discover } from './discover.tsx';
import { downloadLine, DownloadStrip } from './download.tsx';
import { Btn, Fab, Icon, PlaceIcon, Row, Sheet } from './kit.tsx';
import type { Place } from '../types.ts';

const ago = (p: Place) => {
  const m = me();
  return m ? fmtDist(dist(m, p.at)) : undefined;
};

/** Categorías a mano: las de siempre o, si se conduce un camión, las suyas. */
const TRUCK_FIRST = ['truck-parking', 'truck-fuel', 'truck-adblue', 'truck-repair', 'truck-shower', 'truck-food', 'truck-scale', 'industrial', 'services', 'wc', 'market'];
export const quickCats = (n: number) => (settings.value.mode === 'truck' ? TRUCK_FIRST.map((id) => CATEGORIES.find((c) => c.id === id)!) : CATEGORIES.filter((c) => c.id !== 'sights')).slice(0, n);

/** «Qué ver cerca»: el mismo botón en la pantalla principal, el buscador y la lista de categorías. */
export const SightsHero = () => (
  <button type="button" class="hero-sights" onClick={(e) => discover(e.currentTarget, openSights)}>
    <i><Icon n="binoculars" s={24} /></i>
    <span><b>{msg('inicio.que_ver_cerca')}</b><small>{msg('inicio.monumentos_museos_naturaleza_y_planes')}</small></span>
    <Icon n="caret-right" s={20} />
  </button>
);

/** «Mapas sin conexión», igual de a mano en el menú completo que en el desplegable: abre el mismo gestor. */
export const MapsHero = () => (
  <button type="button" class="hero-sights maps" onClick={() => push({ id: 'offline' })}>
    <i><Icon n="download-simple" s={24} /></i>
    <span><b>{msg('comun.mapas_sin_conexion')}</b><small>{downloadLine() || msg('inicio.descarga_un_pais_una_region_o_una')}</small></span>
    <Icon n="caret-right" s={20} />
  </button>
);

/** Pantalla principal: buscar, sitios guardados y recientes. */
export function Explore() {
  const s = saved.value;
  const go = (p: Place | null, kind: 'home' | 'work') => (p ? directions(p) : push({ id: 'search', for: kind }));
  return (
    <>
      <Sheet
        id="explore"
        head={
          <>
            <div class="find">
              <button type="button" class="find-box" onClick={() => push({ id: 'search', for: 'go' })}>
                <Icon n="magnifying-glass" s={22} />
                <span>{msg('inicio.adonde_vamos')}</span>
              </button>
              <Btn n="gear-six" label={msg('comun.ajustes')} hideLabel onClick={() => push({ id: 'settings' })} />
            </div>
            <OutingCard />
            <DownloadStrip />
            <div class="quick">
              {s.parked && <button type="button" class="pill" onClick={() => openPlace(parkedPlace()!)}><PlaceIcon n="car" s={18} /><span>{msg('inicio.tu_coche')}</span></button>}
              <button type="button" class="pill" onClick={() => go(s.home, 'home')}><Icon n="house" s={19} /><span>{s.home ? msg('inicio.casa') : msg('inicio.anadir_casa')}</span></button>
              <button type="button" class="pill" onClick={() => go(s.work, 'work')}><Icon n="briefcase" s={19} /><span>{s.work ? msg('inicio.trabajo') : msg('inicio.anadir_trabajo')}</span></button>
              <button type="button" class="pill" onClick={drive}><Icon n="car-profile" s={19} /><span>{msg('inicio.conducir_sin_destino')}</span></button>
              {s.favs.slice(0, 8).map((f) => (
                <button type="button" class="pill" key={f.id} onClick={() => openPlace(f)}><Icon n="star" s={18} /><span>{f.name}</span></button>
              ))}
            </div>
            {enabled('explore') && <SightsHero />}
          </>
        }
      >
        <div class="cats">
          {quickCats(7).map((c) => (
            <button type="button" key={c.id} onClick={() => openAnyCategory(c)}>
              <i><PlaceIcon n={c.icon} s={20} /></i>
              {catName(c)}
            </button>
          ))}
          <button type="button" onClick={() => push({ id: 'categories' })}>
            <i><Icon n="dots-three-vertical" s={20} /></i>{msg('inicio.mas')}</button>
        </div>
        {s.parked && (
          <Row
            lead={<i class="dot blue"><PlaceIcon n="parking" /></i>}
            title={msg('inicio.tu_coche')}
            sub={msg('inicio.aparcado', { cuando: when(s.parked.t, { weekday: 'long', hour: '2-digit', minute: '2-digit' }) })}
            end={<Btn n="x" label={msg('inicio.olvidar_el_aparcamiento')} hideLabel kind="plain" onClick={(e) => { e.stopPropagation(); save({ parked: null }); }} />}
            onClick={() => openPlace(parkedPlace()!)}
          />
        )}
        {s.recents.length > 0 && <h3 class="sec">{msg('inicio.recientes')}</h3>}
        {s.recents.slice(0, 12).map((p) => (
          <Row key={p.id} lead={<i class="dot"><Icon n="clock-counter-clockwise" s={18} /></i>} title={p.name} sub={p.address || kindName(p.kind)} end={ago(p)} onClick={() => openPlace(p)} />
        ))}
        {!s.recents.length && <p class="hint">{msg('inicio.aqui_apareceran_los_sitios_a_los_que')}</p>}
        {enabled('offline-maps') && <Row lead={<i class="dot"><Icon n="download-simple" s={18} /></i>} title={msg('comun.mapas_sin_conexion')} sub={downloadLine() || msg('inicio.descarga_una_zona_antes_de_viajar')} onClick={() => push({ id: 'offline' })} />}
        {host?.openFile && <Row lead={<i class="dot"><Icon n="upload-simple" s={18} /></i>} title={msg('inicio.abrir_una_ruta_gpx')} sub={msg('inicio.de_otra_app_de_mapas_un_gps_o_una_web')} onClick={() => host!.openFile!()} />}
      </Sheet>
    </>
  );
}

/** Controles que flotan sobre el mapa. */
export function MapControls() {
  const f = useSignal<Follow>('none'), rot = useSignal(0);
  useEffect(() => {
    f.value = view.follow;
    view.onFollow = (x) => (f.value = x);
    const upd = () => (rot.value = Math.round(view.map.getBearing()));
    if (!mapUp.value) return; // la interfaz se enseña un instante antes de crear el mapa
    view.map.on('rotate', upd);
    return () => void view.map.off('rotate', upd);
  }, [mapUp.value]);
  const inNav = !!session.value || (!!free.value && screen.value.id === 'explore');
  const locate = () => {
    if (locStatus.value !== 'ok' || !fix.value) return requestLocation();
    if (inNav) return view.startFollow();
    view.setFollow(f.value === 'center' ? 'heading' : 'center');
  };
  if (['search', 'settings', 'offline', 'about', 'licenses'].includes(screen.value.id)) return null;
  if (inNav) return f.value === 'nav' ? null : (
    <button type="button" class="recenter" onClick={locate}><Icon n="navigation-arrow" s={22} />{msg('inicio.centrar')}</button>
  );
  return (
    <div class={`fabs ${asking.value ? 'up' : ''}`}>
      {Math.abs(rot.value) > 2 && (
        <button type="button" class="fab north" aria-label={msg('inicio.orientar_al_norte')} onClick={() => view.map.easeTo({ bearing: 0, pitch: 0 })}>
          <svg viewBox="0 0 32 32" width="30" height="30" style={{ transform: `rotate(${-rot.value}deg)` }}><path d="M16 3 22 16H10Z" fill="#C8102E" /><path d="M16 29 10 16h12Z" fill="currentColor" opacity=".45" /></svg>
        </button>
      )}
      <Fab n="stack" label={msg('inicio.capas_del_mapa')} onClick={() => (sheet.value = { id: 'layers' })} />
      {/* La tarjeta de la ubicación hace lo mismo que este botón */}
      {!asking.value && <button type="button" class={`fab ${f.value === 'center' || f.value === 'heading' ? 'on' : ''}`} aria-label={msg('comun.mi_ubicacion')} onClick={locate}>
        <Icon n={f.value === 'heading' ? 'navigation-arrow' : 'gps-fix'} s={25} />
      </button>}
    </div>
  );
}

/** De quién es el mapa que se está viendo. Lo piden las licencias de los datos. */
export function Credit() {
  const id = screen.value.id, { satellite, trafficKey } = settings.value;
  if (session.value || free.value || !['explore', 'place', 'results', 'plan'].includes(id)) return null;
  return (
    <button type="button" class={`credit ${satellite ? 'sat' : ''}`} onClick={() => push({ id: 'about' })}>{msg('inicio.openstreetmap_ign_eox_tomtom', { satelite: !!(satellite), clave: !!(trafficKey) })}</button>
  );
}

/** Temperatura y estado del tráfico, arriba a la izquierda. */
export function TopChips() {
  const w = useSignal<Weather | null>(null);
  const f = fix.value, k = f ? `${f.lng.toFixed(1)},${f.lat.toFixed(1)}` : '';
  useEffect(() => {
    if (!f) return;
    weather([f.lng, f.lat]).then((x) => (w.value = x)).catch(() => {});
  }, [k]);
  if (screen.value.id !== 'explore' || session.value || free.value) return null;
  return (
    <div class="chips-top">
      <LocChip />
      {w.value && <span class="chip-w" aria-label={`${degrees(w.value.temp)}, ${w.value.text}`}><Icon n={w.value.icon as any} s={20} />{degrees(w.value.temp)}</span>}
      {trafficError.value && trafficState.value === 'none' ? <span class="chip-w warn">{msg('inicio.sin_datos_de_trafico')}</span> : trafficState.value === 'old' && <span class="chip-w warn">{msg('inicio.trafico_de_las', { hora: trafficHour() })}</span>}
    </div>
  );
}

/**
 * Lo que se sabe de la posición, dicho claro: nunca se presenta una posición vieja o aproximada como
 * si fuera una medida exacta del GPS.
 */
function LocChip() {
  const q = quality.value, f = fix.value, g = gnss.value;
  if (q === 'gps' || !f) {
    const hunting = locStatus.value === 'searching' && (!f || q === 'old') && g && g.used === 0 && g.view > 0;
    return hunting ? <span class="chip-w loc"><i class="pulse" />{msg('inicio.buscando_satelites', { vistos: g!.view })}</span> : null;
  }
  if (q === 'old') {
    const m = Math.round((clock.value - f.t) / 60000), why = exploreTrouble(wrong.value, conn.value === 'offline');
    return (
      <span class="chip-w loc old">
        <span>{msg('inicio.ultima_posicion', { hace: m < 1 ? msg('hace.momento') : msg('hace.rato', { dur: fmtDur(m * 60) }) })}{why && <i>{why.b || why.t}</i>}</span>
        {why?.act && <button type="button" onClick={() => fixIt(why.go)}>{why.act}</button>}
      </span>
    );
  }
  return (
    <span class="chip-w loc approx">{msg('inicio.ubicacion_aproximada', { dist: fmtDist(f.acc) })}{!precise.value && <button type="button" onClick={requestLocation}>{msg('comun.usar_la_precisa')}</button>}
    </span>
  );
}

/** ¿Se enseña la tarjeta de la ubicación? En ruta lo dice la pantalla de navegación, junto al cartel. */
const asking = computed(() => ['idle', 'denied', 'off'].includes(locStatus.value) && screen.value.id === 'explore' && !session.value && !free.value);
/** Aviso cuando falta el permiso o el GPS está apagado. */
export function LocationCard() {
  const s = locStatus.value, box = useRef<HTMLDivElement>(null), on = asking.value;
  useEffect(() => {
    if (!on || !box.current) return;
    // El alto lo dice el observador cuando ya está todo colocado: preguntarlo aquí obliga a colocar la pantalla dos veces al arrancar
    const ro = new ResizeObserver(([e]) => document.documentElement.style.setProperty('--card', `${Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.target.clientHeight)}px`));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [on]);
  if (!on) return null;
  return (
    <div class="card-loc" role="status" ref={box}>
      <i class="dot pink"><Icon n="navigation-arrow" s={20} /></i>
      <div>
        <b>{s === 'off' ? msg('comun.la_ubicacion_del_movil_esta_apagada') : msg('inicio.activa_la_ubicacion_para_guiarte')}</b>
        <p>{s === 'off' ? msg('inicio.enciendela_y_veras_donde_estas_en_el') : msg('inicio.solo_se_usa_en_tu_telefono_para')}</p>
        <Btn label={s === 'off' ? msg('inicio.encender') : msg('inicio.permitir_ubicacion')} kind="main" onClick={requestLocation} />
      </div>
    </div>
  );
}
