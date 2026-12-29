import { listAnd, low, money, msg } from '../i18n/index.ts';
import { degrees } from '../i18n/units.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { weather, type Weather } from '../api/extras.ts';
import { stationsIn } from '../api/fuel.ts';
import { provinceAt } from '../api/spain.ts';
import { fmtClock, fmtDist, fmtDur, heading } from '../nav/phrases.ts';
import { back, choose, compute, editPlan, go, me, plan, push, say } from '../state/app.ts';
import { host } from '../native/bridge.ts';
import { toGpx } from '../api/gpx.ts';
import { matrixOf } from '../api/matrix.ts';
import { bestOrder, lineMeters, orderMinutes, orderStops } from '../util/order.ts';
import { set, settings } from '../state/settings.ts';
import { motorized, type Maneuver, type Mode, type Route } from '../types.ts';
import { activeTruck, physical } from '../state/truck.ts';
import { countryName } from '../api/world.ts';
import { modeName } from '../truck/profiles.ts';
import { zonesOf } from '../state/zones.ts';
import { Zones } from './zones.tsx';
import { EvCard } from './ev.tsx';
import { TruckCard, truckLine, VEHICLE_ICON } from './truck.tsx';
import { enabled } from '../state/features.ts';
import { Btn, Icon, landscape, Row, Shield, Sheet, Spinner, Toggle, type IconName } from './kit.tsx';
import { maneuverSvg } from './maneuver.ts';
import { shortcut } from './motion.ts';
import { view } from '../map/view.ts';
import { session } from '../state/nav.ts';
import { alsoThere } from '../util/zone.ts';

const ALL_MODES: { v: Mode; label: string; n: IconName }[] = [
  { v: 'car', label: msg('plan.coche'), n: 'car' }, { v: 'moto', label: msg('plan.moto'), n: 'motorcycle' }, { v: 'bike', label: msg('plan.bici'), n: 'bicycle' }, { v: 'foot', label: msg('comun.a_pie'), n: 'person-simple-walk' }, { v: 'truck', label: msg('plan.camion'), n: 'truck' },
];
/** Con Atajo Truck retirado a distancia (un fallo grave en las restricciones, por ejemplo) no se ofrece ir en camión. */
export const MODES = ALL_MODES.filter((m) => m.v !== 'truck' || enabled('truck'));

/** Origen, paradas y destino. */
function Stops() {
  const p = plan.value;
  const drop = (i: number) => editPlan({ stops: p.stops.filter((_, k) => k !== i) });
  const move = (i: number, by: -1 | 1) => {
    const l = [...p.stops], j = i + by;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    editPlan({ stops: l });
  };
  // Ordenar las paradas intermedias para tardar menos (el destino sigue siendo el último), con tiempos por carretera
  const sorting = useSignal(false);
  const optimize = async () => {
    const start = p.from?.at ?? me();
    if (!start) return say(msg('plan.hace_falta_saber_donde_estas_o_elegir'));
    sorting.value = true;
    const mx = await matrixOf([start, ...p.stops.map((s) => s.at)], p.mode, activeTruck.value).catch(() => null), b = mx && bestOrder(mx.min);
    sorting.value = false;
    if (plan.value.stops !== p.stops) return;
    if (b) {
      const now = orderMinutes(mx.min, p.stops.map((_, i) => i)), saved = now - b.minutes;
      if (saved < 1) return say(msg('plan.las_paradas_ya_estan_en_el_mejor_orden'));
      editPlan({ stops: b.order.map((i) => p.stops[i]) });
      return say(Number.isFinite(saved) ? msg('plan.paradas_ordenadas_menos', { real: !!(mx.real), dur: fmtDur(saved * 60) }) : msg('plan.paradas_ordenadas'));
    }
    const l = orderStops(start, p.stops, true);
    if (lineMeters(start, l) >= lineMeters(start, p.stops) - 1) return say(msg('plan.las_paradas_ya_estan_en_el_mejor_orden'));
    editPlan({ stops: l });
    say(msg('plan.paradas_ordenadas_por_cercania_sin'));
  };
  return (
    <div class="stops">
      <Btn n="arrow-left" label={msg('plan.volver')} hideLabel kind="plain" onClick={back} />
      <div class="stops-list">
        <button type="button" class="stop" onClick={() => push({ id: 'search', for: 'from' })}><i class="s-from" /><span>{p.from?.name ?? msg('comun.mi_ubicacion')}</span></button>
        {p.stops.map((s, i) => (
          <div class="stop" key={s.id + i}>
            <i class={i === p.stops.length - 1 ? 's-to' : 's-mid'} />
            <span>{s.name}</span>
            {p.stops.length > 1 && i > 0 && <button type="button" class="stop-x" aria-label={msg('plan.subir', { nombre: s.name })} onClick={() => move(i, -1)}><Icon n="caret-up" s={16} /></button>}
            {p.stops.length > 1 && <button type="button" class="stop-x" aria-label={msg('plan.quitar', { nombre: s.name })} onClick={() => drop(i)}><Icon n="x" s={16} /></button>}
          </div>
        ))}
      </div>
      <div class="stops-acts">
        {p.stops.length < 8 && <Btn n="plus" label={msg('plan.anadir_parada')} hideLabel kind="plain" onClick={() => push({ id: 'search', for: 'stop' })} />}
        {p.stops.length === 1 && p.from && <Btn n="arrows-down-up" label={msg('plan.invertir')} hideLabel kind="plain" onClick={() => editPlan({ from: p.stops[0], stops: [p.from!] })} />}
        {p.stops.length >= 3 && <Btn n="path" label={msg('plan.ordenar_paradas')} hideLabel kind="plain" disabled={sorting.value} onClick={() => void optimize()} />}
      </div>
    </div>
  );
}

const count = (r: Route) => {
  const h = plan.value.hazards[r.id];
  if (!h) return null;
  const radars = h.filter((x) => x.h.kind === 'radar' || x.h.kind === 'tramo').length;
  const closed = h.find((x) => x.h.kind === 'closed');
  const jams = h.filter((x) => ['accident', 'jam', 'stopped', 'object', 'weather', 'police'].includes(x.h.kind)).length;
  const works = h.filter((x) => x.h.kind === 'works' || x.h.kind === 'lane').length;
  return { radars, closed, jams, works };
};

function RouteCard({ r, on, onClick }: { r: Route; on: boolean; onClick: () => void }) {
  const c = count(r), ev = r.mode === 'car' && settings.value.motor === 'electrico', motor = motorized(r.mode) && !ev, truck = r.mode === 'truck' ? activeTruck.value : null, fuel = truck ? 'diesel' : settings.value.fuel, use = truck ? truck.consumption : settings.value.consumption;
  const cost = useSignal<number | null>(null);
  const prov = provinceAt(r.line.coords[0])?.id;
  useEffect(() => {
    if (!motor || !prov || !use) return;
    stationsIn(prov).then((l) => {
      const p = l.flatMap((s) => s.prices[fuel] ?? []).sort((a, b) => a - b);
      if (p.length) cost.value = (r.distance / 1e5) * use * p[Math.floor(p.length / 2)];
    }).catch(() => {});
  }, [r.id]);
  return (
    <button type="button" class={`route-card ${on ? 'on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span class="rc-time">{fmtDur(r.duration)}</span>
      <span class="rc-eta">{msg('plan.llegas_a_las', { hora: fmtClock(Date.now() + r.duration * 1000), alli: alsoThere(r.line.coords[r.line.coords.length - 1], Date.now() + r.duration * 1000) })}</span>
      <span class="rc-dist">{fmtDist(r.distance)}</span>
      <span class="rc-by">{r.avoids ? msg('plan.esquiva_el_corte_de', { n: r.avoids }) : r.summary ? msg('plan.por', { resumen: r.summary }) : r.tag}</span>
      <span class="rc-tags">
        {r.source === 'offline' && <em class="warn">{msg('plan.sin_conexion')}</em>}
        {r.tag && <em class="good">{r.tag}</em>}
        {r.live && r.delay > 60 && <em class="bad">{msg('plan.de_atasco', { dur: fmtDur(r.delay) })}</em>}
        {c?.closed && <em class="bad">{msg('plan.corte_en', { via: c.closed.h.road ?? msg('plan.la_ruta') })}</em>}
        {r.tolls.length > 0 && <em title={msg('plan.el_importe_no_se_conoce_no_hay_datos')}>{msg('plan.peaje_km', { x: Math.max(1, Math.round(r.tolls.reduce((s, [a, b]) => s + b - a, 0) / 1000)) })}</em>}
        {r.ferry && <em>{msg('plan.con_ferry')}</em>}
        {r.truck && (r.truck.blocks.length ? <em class="bad">{msg('plan.no_apta_para_tu_vehiculo')}</em> : r.truck.sparse || r.truck.missing.length ? <em class="warn">{msg('comun.comprobacion_incompleta')}</em> : <em class="good">{msg('plan.restricciones_comprobadas')}</em>)}
        {zonesOf(r).some((x) => x.v.can === 'no') && <em class="bad">{msg('plan.entra_donde_no_puedes_circular')}</em>}
        {r.restricted && <em class="warn">{msg('plan.acceso_restringido')}</em>}
        {!!c?.radars && <em>{c.radars} {msg('plan.radar', { n: c.radars })}</em>}
        {!!c?.jams && <em class="warn">{c.jams} {msg('plan.incidencia', { n: c.jams })}</em>}
        {!!c?.works && <em>{c.works} {msg('plan.obra', { n: c.works })}</em>}
        {cost.value !== null && <em>{msg('plan.de_combustible', { precio: money(cost.value) })}</em>}
      </span>
    </button>
  );
}

const AVOID: [keyof typeof settings.value.avoid, string][] = [['tolls', msg('plan.peajes')], ['motorways', msg('plan.autovias')], ['ferries', msg('plan.ferris')], ['unpaved', msg('plan.caminos_de_tierra')]];

/** Empieza ya, y del botón sale el trazo hasta donde está el vehículo en cuanto el mapa sabe dónde lo pone. */
function begin(e: Event, simulate = false) {
  const from = (e.currentTarget as Element | null)?.getBoundingClientRect();
  go(simulate);
  if (session.value) requestAnimationFrame(() => requestAnimationFrame(() => shortcut(from, view.spot)));
}

export function Planner() {
  const p = plan.value, r = p.routes[p.sel], s = settings.value;
  const wx = useSignal<Weather | null>(null), more = useSignal(false);
  const dest = p.stops[p.stops.length - 1];
  useEffect(() => {
    wx.value = null;
    if (r && dest) weather(dest.at, Date.now() + r.duration * 1000).then((w) => (wx.value = w)).catch(() => {});
  }, [r?.id]);
  const motor = motorized(p.mode), truck = activeTruck.value, sure = useSignal(false);
  useEffect(() => { sure.value = false; }, [r?.id]);
  // Una ruta por la que el camión no cabe no se puede iniciar; con una prohibición, solo si se tiene permiso
  const blocked = !!r?.truck?.blocks.length && (physical(r) || !sure.value);
  return (
    <>
      <div class={`plan-top ${landscape() ? 'side' : ''}`}><Stops /></div>
      <Sheet
        id="plan"
        above={24 + 44 * (p.stops.length + 1)}
        start={1}
        half={0.5}
        head={
          <div class="modes" role="tablist">
            {MODES.map((m) => (
              <button type="button" role="tab" key={m.v} aria-selected={p.mode === m.v} class={p.mode === m.v ? 'on' : ''} onClick={() => p.mode !== m.v && editPlan({ mode: m.v })}>
                <Icon n={m.v === 'truck' && truck ? VEHICLE_ICON[truck.kind] : m.n} s={24} />
                <span>{m.v === 'truck' ? modeName(truck) : m.label}</span>
              </button>
            ))}
          </div>
        }
      >
        {p.mode === 'truck' && (truck ? <Row lead={<i class="dot"><Icon n={VEHICLE_ICON[truck.kind]} s={20} /></i>} title={truck.name} sub={truckLine(truck)} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'trucks' })} /> : <div class="fail"><p>{msg('plan.camion_furgoneta_o_autocaravana_para')}</p><Btn n="truck" label={msg('plan.anadir_mi_camion')} kind="main" onClick={() => push({ id: 'trucks' })} /></div>)}
        {p.loading && <Spinner label={p.mode === 'truck' ? msg('plan.calculando_y_comprobando_la_ruta') : msg('plan.calculando_la_ruta')} />}
        {p.error && (
          <div class="fail">
            <p>{p.error}</p>
            <Btn n="arrows-clockwise" label={msg('comun.volver_a_intentarlo')} onClick={compute} />
          </div>
        )}
        {p.routes.map((x, i) => <RouteCard key={x.id} r={x} on={i === p.sel} onClick={() => choose(i)} />)}
        {r && (
          <>
            {r.truck && <TruckCard r={r} />}
            <Zones r={r} />
            {r.mode === 'car' && s.motor === 'electrico' && <EvCard r={r} />}
            {!!r.truck?.blocks.length && !physical(r) && <Toggle on={sure.value} label={msg('plan.tengo_autorizacion_para_esos_tramos')} sub={msg('plan.o_voy_a_cargar_descargar_o_a_mi_base')} onChange={(b) => (sure.value = b)} />}
            <div class="start">
              {p.from ? <Btn n="play" label={msg('comun.ver_el_recorrido')} kind="main" onClick={(e) => begin(e, true)} /> : <Btn n="navigation-arrow" label={msg('plan.iniciar')} kind="main" disabled={blocked} onClick={(e) => begin(e)} />}
              {!p.from && <Btn n="play" label={msg('plan.simular')} onClick={(e) => begin(e, true)} />}
            </div>
            {r.mode === 'truck' && enabled('truck-plan') && <Row lead={<i class="dot"><Icon n="steering-wheel" s={18} /></i>} title={msg('plan.tiempos_de_conduccion_y_costes')} sub={msg('plan.pausas_descansos_donde_parar_y_gasto')} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'truckhours' })} />}
            {wx.value && <p class={`wx ${wx.value.bad ? 'bad' : ''}`}><Icon n={wx.value.icon as IconName} s={20} />{msg('plan.a_tu_llegada', { temp: degrees(wx.value.temp), texto: low(wx.value.text) })}</p>}
            {r.restricted && <p class="note">{msg('plan.la_ruta_pasa_por_calles_de_acceso')}</p>}
            {r.ferry && <p class="note">{msg('plan.con_ferry_el_tiempo_cuenta_la_travesia')}</p>}
            {r.gaps && <p class="note warn">{msg('plan.sin_carreteras', { paises: listAnd(r.gaps.map(countryName)) })}</p>}
            {r.source === 'offline' && <p class="note">{msg('plan.ruta_calculada_en_el_telefono_con_la')}</p>}
            {motor && !r.live && r.source !== 'offline' && <p class="note">{msg('plan.los_tiempos_no_incluyen_atascos_puedes')}</p>}
          </>
        )}
        {motor && (
          <>
            <h3 class="sec">{msg('plan.evitar')}</h3>
            <div class="avoid">
              {AVOID.map(([k, label]) => (
                <button type="button" key={k} class={`pill ${s.avoid[k] ? 'on' : ''}`} aria-pressed={s.avoid[k]} onClick={() => { set({ avoid: { ...s.avoid, [k]: !s.avoid[k] } }); compute(); }}>
                  {s.avoid[k] && <Icon n="check" s={16} />}{label}
                </button>
              ))}
            </div>
          </>
        )}
        {r && (
          <>
            <button type="button" class="sec fold" aria-expanded={more.value} onClick={() => (more.value = !more.value)}>{msg('plan.indicaciones_paso_a_paso')}<Icon n={more.value ? 'caret-up' : 'caret-down'} s={18} /></button>
            {more.value && <Steps r={r} />}
            <Row lead={<Icon n="download-simple" s={20} />} title={msg('plan.guardar_la_ruta_como_gpx')} sub={msg('plan.para_otra_app_de_mapas_o_un_gps')} onClick={() => exportGpx(r)} />
          </>
        )}
      </Sheet>
    </>
  );
}

export function Steps({ r, from = 0 }: { r: Route; from?: number }) {
  const l = r.steps.filter((m) => m.type !== 'exitroundabout' && m.d >= from);
  return (
    <div class="steps">
      {l.map((m: Maneuver, i) => (
        <Row
          key={m.d + m.type}
          lead={<i class="step-ic" dangerouslySetInnerHTML={{ __html: maneuverSvg(m) }} />}
          title={<>{m.type === 'depart' ? msg('plan.salida') : m.type === 'arrive' ? msg('plan.llegada_a_tu_destino') : heading(m)}</>}
          sub={<>{m.refs.slice(0, 2).map((x) => <Shield key={x} r={x} motorway={m.motorway} />)} {m.dest ?? m.name}</>}
          end={l[i + 1] ? fmtDist(l[i + 1].d - m.d) : ''}
        />
      ))}
    </div>
  );
}

/** La ruta elegida como GPX: paradas (puntos de ruta) y trazado (track). */
export function exportGpx(r: Route) {
  const p = plan.value, dest = p.stops[p.stops.length - 1];
  const start = p.from ?? { name: msg('plan.salida'), at: r.line.coords[0] };
  const name = msg('plan.atajo', { x: start.name === 'Salida' ? '' : start.name + ' → ', nombre: dest?.name ?? msg('plan.ruta') });
  const text = toGpx(name, [{ name: start.name, at: start.at }, ...p.stops.map((x) => ({ name: x.name, at: x.at }))], r.line.coords);
  const file = `atajo-${(dest?.name ?? 'ruta').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ruta'}.gpx`;
  if (host?.saveFile) host.saveFile(file, 'application/gpx+xml', text);
  else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/gpx+xml' }));
    a.download = file;
    a.click();
  }
}
