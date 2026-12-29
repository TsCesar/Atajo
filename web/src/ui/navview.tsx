import { money, msg, num } from '../i18n/index.ts';
import { catName } from '../i18n/kinds.ts';
import { limitOf, speed, speedUnit, velocity } from '../i18n/units.ts';
import { useComputed, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { CATEGORIES } from '../api/overpass.ts';
import { host } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { hazardName } from '../nav/hazards.ts';
import { bannedHere } from '../nav/radars.ts';
import { fmtClock, fmtDist, fmtDur, heading, target } from '../nav/phrases.ts';
import { clearResults, endTrip, online, openCategory, push, results, resort, say, sheet } from '../state/app.ts';
import { fix, fixIt, wrong } from '../state/location.ts';
import { conn } from '../state/net.ts';
import { navTrouble, type WhereText } from './where.ts';
import type { NavState } from '../nav/engine.ts';
import { bearing, dist as metres } from '../util/geo.ts';
import { addStop, arrived, canReroute, free, nav, prompt, rerouting, session, simSpeed } from '../state/nav.ts';
import { evNow } from '../state/ev.ts';
import { trafficHour, trafficState } from '../state/traffic.ts';
import { limitHere } from '../state/truck.ts';
import { removeReport, report, REPORTS } from '../state/reports.ts';
import { set, settings } from '../state/settings.ts';
import { hush } from '../state/speaker.ts';
import { CAT_SHORT, listenAnswer, stopDetail, stopsPaused } from '../state/smartstops.ts';
import { FilterButton } from './filters.tsx';
import { fmtPrice } from '../api/fuel.ts';
import { alsoThere, openAt } from '../util/zone.ts';
import { facts } from '../util/facts.ts';
import { motorized, type Maneuver } from '../types.ts';
import { outing } from '../state/outing.ts';
import { outingMenu } from './visit.tsx';
import { Btn, Fab, HazardSign, Icon, landscape, Modal, Row, safe, Shield, size, Spinner, Toggle, type IconName } from './kit.tsx';
import { listenCommand } from '../state/voicecmd.ts';
import { laneSvg, maneuverSvg } from './maneuver.ts';
import { ResultRow } from './results.tsx';
import { Steps } from './plan.tsx';

/** Señal de límite de velocidad, como la R-301. */
/** `own`: es el límite del vehículo (un camión a 90 en una autovía a 120), no el de la señal. */
export const Limit = ({ v, own }: { v: number; own?: boolean }) => <span class={`limit ${limitOf(v) > 99 ? 'three' : ''}`} aria-label={msg(own ? 'ruta.limite_de_tu_vehiculo' : 'ruta.limite', { v: limitOf(v) })}>{num(limitOf(v))}{own && <i><Icon n="truck" s={15} /></i>}</span>;

/**
 * El cartel: se ve como el que hay en la carretera. Azul en autovía, blanco en carretera y
 * ciudad, con el filete interior, los cajetines de color y las flechas de carril de verdad.
 */
function Sign({ m, dist, blue, children }: { m: Maneuver; dist: number; blue: boolean; children?: preact.ComponentChildren }) {
  const t = target(m), main = t.hacia ?? m.name ?? (m.refs.length ? '' : heading(m));
  const long = main.length > 26;
  return (
    <div class={`sign ${blue ? 'blue' : 'white'}`} role="status" aria-live="polite">
      <div class="sign-row">
        <i class="sign-arrow" dangerouslySetInnerHTML={{ __html: maneuverSvg(m) }} />
        <div class="sign-text">
          <div class="sign-top">
            <b>{dist < 15 ? msg('ruta.ahora') : fmtDist(dist)}</b>
            {m.exitRef && <span class="sign-exit">{msg('ruta.salida', { n: m.exitRef })}</span>}
          </div>
          <div class={`sign-road ${long ? 'long' : ''}`}>
            {m.refs.slice(0, 2).map((r) => <Shield key={r} r={r} motorway={m.motorway} />)}
            {main && <span>{main}</span>}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

/**
 * Qué falla, si falla algo: que no lleguen los satélites y que no haya internet son dos cosas distintas y se dicen por separado, cada
 * una con lo que se sigue pudiendo hacer.
 */
function NavStatus({ s, sim, offline }: { s?: NavState; sim: boolean; offline: boolean }) {
  if (sim) return null;
  const out: (WhereText & { n: IconName })[] = [], bad = navTrouble(s, wrong.value, conn.value === 'offline');
  if (bad) out.push({ n: 'gps-slash', ...bad });
  if (conn.value === 'offline') out.push({ n: 'wifi-slash', b: msg('ruta.sin_internet'), t: s ? (offline ? msg('ruta.ruta_calculada_en_el_movil_sin_trafico') : canReroute.value ? msg('ruta.si_te_desvias_el_movil_calcula_otra') : msg('ruta.sigues_con_la_ruta_y_los_mapas')) : msg('ruta.avisos_y_mapas_guardados_sin_trafico') });
  if (!out.length) return null;
  return (
    <div class="nav-status" role="status">
      {out.map((x) => (
        <div key={x.n + x.b}><Icon n={x.n} s={20} /><span><b>{x.b}</b><i>{x.t}</i></span>{x.act && <button type="button" onClick={() => fixIt(x.go)}>{x.act}</button>}</div>
      ))}
    </div>
  );
}

/** Fuera de la ruta y sin poder recalcular: a cuánto y hacia qué lado queda la línea. */
function wayBack(s: NavState, line: { project(p: [number, number], from?: number): { d: number; off: number } | null; at(d: number): { p: [number, number] } }) {
  const hit = line.project(s.at, s.d);
  if (!hit) return '';
  const p = line.at(hit.d).p, turn = ((bearing(s.at, p) - s.brg + 540) % 360) - 180, side = Math.abs(turn) < 45 ? msg('ruta.delante') : Math.abs(turn) > 135 ? msg('ruta.detras') : turn > 0 ? msg('ruta.a_tu_derecha') : msg('ruta.a_tu_izquierda');
  return msg('ruta.la_ruta_esta_a', { dist: fmtDist(metres(s.at, p)), lado: side });
}

export function NavView() {
  const s = nav.value, ses = session.value;
  const top = useRef<HTMLDivElement>(null), bottom = useRef<HTMLDivElement>(null);
  const side = landscape();
  // La cámara necesita saber cuánto mapa queda libre entre el cartel y la barra
  useEffect(() => {
    const upd = () => {
      const t = top.current?.offsetHeight ?? 120, b = bottom.current?.offsetHeight ?? 90;
      document.documentElement.style.setProperty('--barh', `${b}px`);
      view.insets = side ? { top: safe.value.top + 10, right: safe.value.right + 76, bottom: safe.value.bottom + 16, left: Math.min(430, size.value.w * 0.44) + safe.value.left + (size.value.h < 480 ? 110 : 0) } : { top: safe.value.top + t + 8, right: 10, bottom: b + 12, left: 10 };
    };
    upd();
    const ro = new ResizeObserver(upd);
    if (top.current) ro.observe(top.current);
    if (bottom.current) ro.observe(bottom.current);
    return () => ro.disconnect();
  }, [side, !!s]);
  if (!s || !ses) return null;
  const m = s.next, off = s.status === 'off';
  const blue = !!m && (m.motorway || (!!s.road?.motorway && ['offramp', 'fork', 'merge'].includes(m.type)));
  const a = s.alert, showAlert = a && (a.x.h.kind === 'radar' || a.x.h.kind === 'tramo' ? settings.value.alertRadars : settings.value.alertIncidents) && !(s.zone && a.x.h.kind === 'tramo');
  return (
    <div class={`nav ${side ? 'side' : ''}`}>
      <div class="nav-top" ref={top}>
        {off || rerouting.value || !m ? (
          <div class="sign white"><div class="sign-row"><Spinner label={rerouting.value ? msg('ruta.recalculando_la_ruta') : online.value && ses.route.source !== 'sendero' ? msg('ruta.te_has_salido_de_la_ruta') : wayBack(s, ses.route.line) || msg('ruta.vuelve_a_la_linea_rosa')} /></div></div>
        ) : (
          <Sign m={m} dist={s.toNext} blue={blue}>
            {s.lanes && (
              <div class="lanes" aria-label={msg('ruta.carriles')}>
                {s.lanesBefore && <span>{msg('ruta.antes')}</span>}
                {s.lanes.map((l, i) => <i key={i} class={l.ok ? (l.best ? 'ok best' : 'ok') : ''} dangerouslySetInnerHTML={{ __html: laneSvg(l) }} />)}
              </div>
            )}
          </Sign>
        )}
        <NavStatus s={s} sim={ses.sim} offline={ses.route.source === 'offline'} />
        {s.then && !off && <div class={`then ${blue ? 'blue' : 'white'}`}>{msg('ruta.luego')}<i dangerouslySetInnerHTML={{ __html: maneuverSvg(s.then) }} /></div>}
        {s.zone && (
          <div class="alert">
            <HazardSign h={{ kind: 'tramo' }} s={46} />
            <div class="alert-t"><b>{msg('ruta.media_km_h', { media: velocity(s.zone.avg) })}</b><span>{msg('ruta.radar_de_tramo_quedan', { dist: fmtDist(s.zone.left) })}</span></div>
            {!!s.zone.limit && <Limit v={s.zone.limit} />}
          </div>
        )}
        {showAlert && (
          <div class="alert" key={a.x.h.id}>
            <HazardSign h={{ kind: a.x.h.kind }} s={46} />
            <div class="alert-t"><b>{a.x.h.label || hazardName(a.x.h.kind)}</b><span>{a.left < 20 ? msg('ruta.aqui') : msg('donde.a_dist', { dist: fmtDist(a.left) })}{a.x.h.detail ? `. ${a.x.h.detail}` : ''}</span></div>
            {(a.x.h.kind === 'radar' || a.x.h.kind === 'tramo') && !!(a.x.h.limit ?? s.limit) && <Limit v={s.limitOwn ? Math.min(a.x.h.limit ?? s.limit, s.limit) : a.x.h.limit ?? s.limit} />}
          </div>
        )}
      </div>

      <Speed v={s.speed * 3.6} limit={off ? 0 : s.limit} own={s.limitOwn} over={!off && s.speeding} hide={ses.route.mode === 'foot'} road={off ? undefined : s.road?.refs[0] ?? s.road?.name} motorway={s.road?.motorway} />
      <NavFabs />

      <div class="nav-bottom" ref={bottom}>
        {prompt.value && <PromptCard />}
        {stopDetail.value && <StopDetailSheet />}
        {ses.sim && (
          <div class="sim">
            <span>{msg('ruta.simulacion')}</span>
            {[1, 2, 4].map((k) => <button type="button" key={k} class={simSpeed.value === k ? 'on' : ''} onClick={() => (simSpeed.value = k)}>×{k}</button>)}
          </div>
        )}
        <div class="bar">
          <button type="button" class="bar-x" aria-label={msg('ruta.terminar_la_navegacion')} onClick={endTrip}><Icon n="x" s={26} /></button>
          <button type="button" class="bar-eta" aria-label={msg('ruta.mas_opciones_del_viaje')} onClick={() => (sheet.value = { id: 'navmenu' })}>
            <b>{fmtClock(s.eta)}{s.learned && <i class="learned" title={msg('ruta.ajustada_a_como_conduces_tus_viajes')} aria-label={msg('ruta.segun_tus_viajes')}><Icon n="sparkle" s={13} /></i>}</b>
            <span>{fmtDur(s.left)}</span>
            <span>{fmtDist(s.remaining)}</span>
            <Icon n="caret-up" s={20} />
          </button>
          {session.value?.route.source === 'offline' && conn.value !== 'offline' && <span class="offline-route" role="status"><Icon n="wifi-slash" s={14} />{msg('ruta.ruta_sin_conexion_sin_trafico')}</span>}
        </div>
      </div>
    </div>
  );
}

function Speed({ v, limit, own, over, hide, road, motorway }: { v: number; limit: number; own?: boolean; over: boolean; hide?: boolean; road?: string; motorway?: boolean }) {
  if (hide) return null;
  return (
    <div class="speed-box">
      <div class={`speed ${over ? 'over' : ''} ${speed(v) > 99 ? 'wide' : ''}`} aria-label={velocity(v, 'long')}><b>{num(speed(v))}</b><span>{speedUnit()}</span></div>
      {limit > 0 && <Limit v={limit} own={own} />}
      {road && <div class="here">{/^[A-Z]{1,3}-?\d/.test(road) ? <Shield r={road} motorway={motorway} /> : road}</div>}
    </div>
  );
}

const VOICE = { all: ['speaker-high', msg('ruta.voz_activada')], alerts: ['bell', msg('ruta.solo_avisos')], off: ['speaker-slash', msg('ruta.en_silencio')] } as const;

function NavFabs() {
  const v = settings.value.voice;
  const next = () => {
    const n = v === 'all' ? 'alerts' : v === 'alerts' ? 'off' : 'all';
    set({ voice: n });
    if (n !== 'all') hush();
    say(VOICE[n][1], undefined, undefined, 1600);
  };
  return (
    <div class="fabs nav-fabs">
      <Fab n={VOICE[v][0]} label={VOICE[v][1]} onClick={next} />
      {session.value && <Fab n="path" label={msg('ruta.ver_toda_la_ruta')} onClick={() => (view.follow === 'nav' ? view.overview() : view.startFollow())} />}
      <Fab n="warning" label={msg('ruta.avisar_de_algo_en_la_carretera')} class="report" onClick={() => (sheet.value = { id: 'report' })} />
    </div>
  );
}

function PromptCard() {
  const p = prompt.value!;
  const end = (f?: () => void) => {
    prompt.value = null;
    f?.();
  };
  return (
    <div class={`prompt ${p.icons ? 'stop' : ''}`} role="alertdialog" aria-label={p.title} key={p.id}>
      {p.hazard && <HazardSign h={p.hazard} s={44} />}
      {p.icons && <div class="stop-icons" aria-hidden="true">{p.icons.slice(0, 4).map((n, i) => <Icon key={i} n={n as IconName} s={22} />)}</div>}
      <div class="alert-t"><b>{p.title}</b>{p.detail && p.detail.split('\n').map((l, i) => <span key={i}>{l}</span>)}</div>
      {(p.voice || p.more) && (
        <div class="prompt-more">
          {p.more && <Btn n="info" label={msg('ruta.ver_detalles')} kind="plain" onClick={p.more} />}
          {p.voice && <Btn n="microphone" label={msg('ruta.responder_de_palabra')} kind="plain" onClick={listenAnswer} />}
        </div>
      )}
      <div class="prompt-acts">
        <Btn label={p.no} onClick={() => end(p.onNo)} />
        <Btn label={p.yes} kind="main" onClick={() => end(p.onYes)} />
      </div>
    </div>
  );
}

/** «Ver detalles» de una parada propuesta: lo que se sabe del sitio, en letra grande y pocas líneas. */
export function StopDetailSheet() {
  const d = stopDetail.value;
  if (!d) return null;
  const c = d.pick.c, close = () => (stopDetail.value = null);
  const act = (f: () => void) => {
    close();
    if (prompt.value?.id === `parada:${c.id}`) prompt.value = null;
    f();
  };
  const o = d.tags.opening_hours ? openAt(d.tags.opening_hours, c.at) : null;
  return (
    <Modal title={c.name} onClose={close} class="stop-detail">
      <Row lead={<Icon n="path" s={22} />} title={msg('ruta.min_de_desvio', { x: d.real ? '' : '≈ ', x2: Math.max(1, Math.round(d.pick.detour / 60)) })} sub={msg('ruta.a_por_delante_calculado_con_la_ruta', { dist: fmtDist(d.distance), real: !!(d.real) })} />
      <Row lead={<Icon n="info" s={22} />} title={d.why} sub={c.cats.map((k) => CAT_SHORT[k]).join(', ')} />
      {c.price && <Row lead={<Icon n="gas-pump" s={22} />} title={`${fmtPrice(c.price)}/l`} sub={c.saving && c.saving >= 0.5 ? msg('ruta.unos_menos_que_la_media_de_la_ruta_con', { precio: money(c.saving), litros: settings.value.fuelLiters }) : msg('ruta.precio_del_ministerio_para_la')} />}
      {o ? <Row lead={<Icon n="clock" s={22} />} title={o.text} sub={o.note} /> : <Row lead={<Icon n="clock" s={22} />} title={msg('comun.horario_sin_confirmar')} />}
      {facts(d.tags, settings.value.evConnector).map((f, i) => <Row key={i} lead={<Icon n={f.icon as IconName} s={22} />} title={f.title} sub={f.sub} />)}
      <p class="fine">{msg('ruta.los_datos_pueden_no_estar_al_dia')}</p>
      <div class="prompt-acts">
        <Btn label={msg('ruta.descartar')} onClick={() => act(d.dismiss)} />
        <Btn label={msg('ruta.anadir_parada')} kind="main" onClick={() => act(d.accept)} />
      </div>
    </Modal>
  );
}

/** Avisar en dos toques: botón y tipo. Se puede deshacer. */
export function ReportSheet() {
  const send = (k: (typeof REPORTS)[number]) => {
    sheet.value = null;
    const f = fix.value;
    if (!f) return say(msg('ruta.todavia_no_se_donde_estas_espera_a'));
    const id = report(k.kind, [f.lng, f.lat]);
    host?.vibrate(25);
    say(settings.value.server ? msg('ruta.avisado', { que: k.label }) : msg('ruta.guardado_en_tu_mapa', { que: k.label }), msg('comun.deshacer'), () => removeReport(id));
  };
  return (
    <Modal title={msg('ruta.que_hay_en_la_carretera')} onClose={() => (sheet.value = null)}>
      <div class="reports">
        {REPORTS.filter((k) => !fix.value || !bannedHere(k.kind, [fix.value.lng, fix.value.lat])).map((k) => (
          <button type="button" key={k.kind} onClick={() => send(k)}>
            <HazardSign h={{ kind: k.kind }} s={58} />
            {k.label}
          </button>
        ))}
      </div>
    </Modal>
  );
}

const ON_WAY = ['fuel', 'cafe', 'food', 'parking', 'charge', 'wc', 'sights'];

/** Opciones durante el viaje: parar por el camino, compartir la llegada, pasos. */
export function NavMenu() {
  const s = nav.value, ses = session.value;
  const steps = useSignal(false);
  const r = results.value;
  if (!s || !ses) return null;
  const close = () => {
    clearResults();
    sheet.value = null;
  };
  const jump = outingMenu(outing.value);
  const share = () => {
    const dest = ses.stops[ses.stops.length - 1], [x, y] = s.at;
    const text = msg('ruta.voy_hacia_llego_sobre_las_quedan_y', { nombre: dest.name, hora: fmtClock(s.eta), alli: alsoThere(dest.at, s.eta), dur: fmtDur(s.left), dist: fmtDist(s.remaining), y: y.toFixed(5), x: x.toFixed(5) });
    if (host) host.share(msg('ruta.mi_hora_de_llegada'), text);
    else navigator.share?.({ text }).catch(() => {});
  };
  if (r?.route)
    return (
      <Modal title={msg('ruta.en_tu_ruta', { que: catName(r.cat) })} onClose={close} class="tall">
        <div class="acts">{r.all.length > 0 && <FilterButton />}</div>
        {r.list.some((p) => p.fuel) && (
          <div class="choice"><button type="button" class={r.sort === 'cheap' ? 'on' : ''} onClick={() => resort('cheap')}>{msg('ruta.mas_baratas')}</button><button type="button" class={r.sort === 'near' ? 'on' : ''} onClick={() => resort('near')}>{msg('ruta.mas_cerca')}</button></div>
        )}
        <div class="modal-scroll">
          {r.loading && <Spinner label={msg('ruta.buscando_a_pie_de_ruta')} />}
          {r.error && <p class="hint">{r.error}</p>}
          {!r.loading && !r.error && !r.all.length && <p class="hint">{msg('ruta.no_hay_nada_de_esto_cerca_de_lo_que_te')}</p>}
          {!r.loading && !r.error && r.all.length > 0 && !r.list.length && <p class="hint">{msg('comun.ningun_sitio_cumple_los_filtros')}</p>}
          {r.list.slice(0, 40).map((p) => <ResultRow key={p.id} p={p} at={null} onClick={() => { close(); say(msg('comun.parada_anadida', { nombre: p.name })); addStop(p); }} />)}
        </div>
      </Modal>
    );
  return (
    <Modal title={ses.stops[ses.stops.length - 1].name} onClose={close} class={steps.value ? 'tall' : ''}>
      {steps.value ? (
        <div class="modal-scroll"><Steps r={ses.route} from={s.d} /></div>
      ) : (
        <>
          <div class="modal-scroll">
          {jump && <Row lead={<i class="dot pink"><Icon n="skip-forward" s={18} /></i>} title={jump.title} sub={jump.sub} end={<Icon n="caret-right" s={18} />} onClick={() => { close(); jump.run(); }} />}
          <h3 class="sec">{msg('comun.parar_por_el_camino')}</h3>
          <div class="cats">
            {CATEGORIES.filter((c) => ON_WAY.includes(c.id)).map((c) => (
              <button type="button" key={c.id} onClick={() => openCategory(c)}><i><Icon n={({ fuel: 'gas-pump', cafe: 'coffee', food: 'fork-knife', parking: 'letter-circle-p', charge: 'charging-station', wc: 'toilet', sights: 'binoculars' } as const)[c.id as 'fuel']} s={24} /></i>{catName(c)}</button>
            ))}
          </div>
          {settings.value.stopsFreq !== 'off' && (
            <Toggle on={!stopsPaused.value} label={msg('ruta.proponer_paradas_en_este_viaje')} sub={msg('ruta.paradas_inteligentes_descansos_comida')} onChange={(v) => (stopsPaused.value = !v)} />
          )}
          {trafficState.value !== 'live' && motorized(ses.route.mode) && <Row lead={<i class="dot"><Icon n="traffic-signal" s={18} /></i>} title={trafficState.value === 'old' ? msg('ruta.incidencias_de_las', { hora: trafficHour() }) : msg('ruta.sin_datos_de_trafico_ahora')} sub={trafficState.value === 'old' ? msg('ruta.no_se_han_podido_leer_otras_mas') : msg('ruta.la_hora_de_llegada_sale_de_los_tiempos')} />}
          {evNow.value && <Row lead={<i class="dot"><Icon n="lightning" s={18} /></i>} title={msg('ruta.bateria', { x: Math.max(0, Math.round(evNow.value.now)) })} sub={evNow.value.arrive > 0 ? msg('ruta.llegarias_con_un_segun_el_calculo', { pct: Math.round(evNow.value.arrive) }) : msg('ruta.segun_el_calculo_no_llega_al_destino')} />}
          </div>
          <div class="menu-acts">
            <Btn n="plus" label={msg('ruta.anadir_parada')} onClick={() => { close(); push({ id: 'search', for: 'detour' }); }} />
            {host?.dictate && <Btn n="microphone" label={msg('ruta.pedir_por_voz')} onClick={() => { close(); listenCommand(); }} />}
            <Btn n="share-network" label={msg('ruta.compartir_llegada')} onClick={share} />
            <Btn n="list" label={msg('ruta.indicaciones')} onClick={() => (steps.value = true)} />
            <Btn n="x" label={msg('ruta.terminar')} kind="danger" onClick={endTrip} />
          </div>
        </>
      )}
    </Modal>
  );
}

/** Conducir sin destino: velocidad, límite y avisos. */
export function FreeView() {
  const f = free.value, v = (fix.value?.speed ?? 0) * 3.6;
  const bottom = useRef<HTMLDivElement>(null), side = landscape();
  useEffect(() => {
    document.documentElement.style.setProperty('--barh', `${bottom.current?.offsetHeight ?? 90}px`);
    view.insets = side ? { top: safe.value.top + 10, right: safe.value.right + 76, bottom: safe.value.bottom + 16, left: safe.value.left + 300 } : { top: safe.value.top + 60, right: 10, bottom: (bottom.current?.offsetHeight ?? 90) + 12, left: 10 };
  }, [side]);
  const here = useComputed(() => limitHere(free.value?.road ?? null, fix.value ? [fix.value.lng, fix.value.lat] : null, settings.value.mode === 'truck')), lim = useComputed(() => here.value.v);
  if (!f) return null;
  const over = lim.value > 0 && v > lim.value + settings.value.tolerance;
  return (
    <div class={`nav ${side ? 'side' : ''}`}>
      <div class="nav-top">
        {f.alert && (
          <div class="alert first" key={f.alert.h.id}>
            <HazardSign h={{ kind: f.alert.h.kind }} s={46} />
            <div class="alert-t"><b>{f.alert.h.label || hazardName(f.alert.h.kind)}</b><span>{msg('donde.a_dist', { dist: fmtDist(f.alert.d) })}</span></div>
            {f.alert.h.limit && <Limit v={f.alert.h.limit} />}
          </div>
        )}
        <NavStatus sim={false} offline={false} />
      </div>
      <Speed v={v} limit={lim.value} own={here.value.own} over={over} road={f.road?.name} />
      <NavFabs />
      <div class="nav-bottom" ref={bottom}>
        <div class="bar">
          <button type="button" class="bar-x" aria-label={msg('ruta.salir_del_modo_conduccion')} onClick={endTrip}><Icon n="x" s={26} /></button>
          <button type="button" class="bar-eta free" onClick={() => push({ id: 'search', for: 'go' })}><Icon n="magnifying-glass" s={22} /><span>{msg('ruta.adonde_vamos')}</span></button>
        </div>
      </div>
    </div>
  );
}

export function ArrivedCard() {
  const a = arrived.value;
  if (!a) return null;
  const done = () => (arrived.value = null);
  return (
    <Modal onClose={done}>
      <div class="arrived">
        <i><Icon n="flag-checkered" s={40} /></i>
        <h1>{msg('ruta.has_llegado')}</h1>
        <p>{a.place.name}{a.place.address ? `, ${a.place.address}` : ''}</p>
        <div class="menu-acts">
          {!a.sim && <Btn n="letter-circle-p" label={msg('ruta.buscar_parking')} onClick={() => { done(); openCategory(CATEGORIES.find((c) => c.id === 'parking')!); }} />}
          <Btn n="check" label={msg('ruta.hecho')} kind="main" onClick={done} />
        </div>
      </div>
    </Modal>
  );
}
