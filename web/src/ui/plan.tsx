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
  { v: 'car', label: 'Coche', n: 'car' }, { v: 'moto', label: 'Moto', n: 'motorcycle' }, { v: 'bike', label: 'Bici', n: 'bicycle' }, { v: 'foot', label: 'A pie', n: 'person-simple-walk' }, { v: 'truck', label: 'Camión', n: 'truck' },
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
    if (!start) return say('Hace falta saber dónde estás o elegir una salida');
    sorting.value = true;
    const mx = await matrixOf([start, ...p.stops.map((s) => s.at)], p.mode, activeTruck.value).catch(() => null), b = mx && bestOrder(mx.min);
    sorting.value = false;
    if (plan.value.stops !== p.stops) return;
    if (b) {
      const now = orderMinutes(mx.min, p.stops.map((_, i) => i)), saved = now - b.minutes;
      if (saved < 1) return say('Las paradas ya están en el mejor orden');
      editPlan({ stops: b.order.map((i) => p.stops[i]) });
      return say(Number.isFinite(saved) ? `Paradas ordenadas: ${mx.real ? '' : 'unos '}${fmtDur(saved * 60)} menos` : 'Paradas ordenadas');
    }
    const l = orderStops(start, p.stops, true);
    if (lineMeters(start, l) >= lineMeters(start, p.stops) - 1) return say('Las paradas ya están en el mejor orden');
    editPlan({ stops: l });
    say('Paradas ordenadas por cercanía: sin conexión no se conocen los tiempos');
  };
  return (
    <div class="stops">
      <Btn n="arrow-left" label="Volver" hideLabel kind="plain" onClick={back} />
      <div class="stops-list">
        <button type="button" class="stop" onClick={() => push({ id: 'search', for: 'from' })}><i class="s-from" /><span>{p.from?.name ?? 'Mi ubicación'}</span></button>
        {p.stops.map((s, i) => (
          <div class="stop" key={s.id + i}>
            <i class={i === p.stops.length - 1 ? 's-to' : 's-mid'} />
            <span>{s.name}</span>
            {p.stops.length > 1 && i > 0 && <button type="button" class="stop-x" aria-label={`Subir ${s.name}`} onClick={() => move(i, -1)}><Icon n="caret-up" s={16} /></button>}
            {p.stops.length > 1 && <button type="button" class="stop-x" aria-label={`Quitar ${s.name}`} onClick={() => drop(i)}><Icon n="x" s={16} /></button>}
          </div>
        ))}
      </div>
      <div class="stops-acts">
        {p.stops.length < 8 && <Btn n="plus" label="Añadir parada" hideLabel kind="plain" onClick={() => push({ id: 'search', for: 'stop' })} />}
        {p.stops.length === 1 && p.from && <Btn n="arrows-down-up" label="Invertir" hideLabel kind="plain" onClick={() => editPlan({ from: p.stops[0], stops: [p.from!] })} />}
        {p.stops.length >= 3 && <Btn n="path" label="Ordenar paradas" hideLabel kind="plain" disabled={sorting.value} onClick={() => void optimize()} />}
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
      <span class="rc-eta">Llegas a las {fmtClock(Date.now() + r.duration * 1000)}{alsoThere(r.line.coords[r.line.coords.length - 1], Date.now() + r.duration * 1000)}</span>
      <span class="rc-dist">{fmtDist(r.distance)}</span>
      <span class="rc-by">{r.avoids ? `Esquiva el corte de ${r.avoids}` : r.summary ? `Por ${r.summary}` : r.tag}</span>
      <span class="rc-tags">
        {r.source === 'offline' && <em class="warn">Sin conexión</em>}
        {r.tag && <em class="good">{r.tag}</em>}
        {r.live && r.delay > 60 && <em class="bad">{fmtDur(r.delay)} de atasco</em>}
        {c?.closed && <em class="bad">Corte en {c.closed.h.road ?? 'la ruta'}</em>}
        {r.tolls.length > 0 && <em title="El importe no se conoce: no hay datos abiertos de tarifas">Peaje: {Math.max(1, Math.round(r.tolls.reduce((s, [a, b]) => s + b - a, 0) / 1000))} km</em>}
        {r.ferry && <em>Con ferry</em>}
        {r.truck && (r.truck.blocks.length ? <em class="bad">No apta para tu vehículo</em> : r.truck.sparse || r.truck.missing.length ? <em class="warn">Comprobación incompleta</em> : <em class="good">Restricciones comprobadas</em>)}
        {zonesOf(r).some((x) => x.v.can === 'no') && <em class="bad">Entra donde no puedes circular</em>}
        {r.restricted && <em class="warn">Acceso restringido</em>}
        {!!c?.radars && <em>{c.radars} {c.radars === 1 ? 'radar' : 'radares'}</em>}
        {!!c?.jams && <em class="warn">{c.jams} {c.jams === 1 ? 'incidencia' : 'incidencias'}</em>}
        {!!c?.works && <em>{c.works} {c.works === 1 ? 'obra' : 'obras'}</em>}
        {cost.value !== null && <em>{cost.value.toFixed(2).replace('.', ',')} € de combustible</em>}
      </span>
    </button>
  );
}

const AVOID: [keyof typeof settings.value.avoid, string][] = [['tolls', 'Peajes'], ['motorways', 'Autovías'], ['ferries', 'Ferris'], ['unpaved', 'Caminos de tierra']];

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
        {p.mode === 'truck' && (truck ? <Row lead={<i class="dot"><Icon n={VEHICLE_ICON[truck.kind]} s={20} /></i>} title={truck.name} sub={truckLine(truck)} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'trucks' })} /> : <div class="fail"><p>Camión, furgoneta o autocaravana: para calcular rutas por las que quepa hacen falta sus medidas y su peso.</p><Btn n="truck" label="Añadir mi camión" kind="main" onClick={() => push({ id: 'trucks' })} /></div>)}
        {p.loading && <Spinner label={p.mode === 'truck' ? 'Calculando y comprobando la ruta' : 'Calculando la ruta'} />}
        {p.error && (
          <div class="fail">
            <p>{p.error}</p>
            <Btn n="arrows-clockwise" label="Volver a intentarlo" onClick={compute} />
          </div>
        )}
        {p.routes.map((x, i) => <RouteCard key={x.id} r={x} on={i === p.sel} onClick={() => choose(i)} />)}
        {r && (
          <>
            {r.truck && <TruckCard r={r} />}
            <Zones r={r} />
            {r.mode === 'car' && s.motor === 'electrico' && <EvCard r={r} />}
            {!!r.truck?.blocks.length && !physical(r) && <Toggle on={sure.value} label="Tengo autorización para esos tramos" sub="O voy a cargar, descargar o a mi base" onChange={(b) => (sure.value = b)} />}
            <div class="start">
              {p.from ? <Btn n="play" label="Ver el recorrido" kind="main" onClick={(e) => begin(e, true)} /> : <Btn n="navigation-arrow" label="Iniciar" kind="main" disabled={blocked} onClick={(e) => begin(e)} />}
              {!p.from && <Btn n="play" label="Simular" onClick={(e) => begin(e, true)} />}
            </div>
            {r.mode === 'truck' && enabled('truck-plan') && <Row lead={<i class="dot"><Icon n="steering-wheel" s={18} /></i>} title="Tiempos de conducción y costes" sub="Pausas, descansos, dónde parar y gasto del viaje" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'truckhours' })} />}
            {wx.value && <p class={`wx ${wx.value.bad ? 'bad' : ''}`}><Icon n={wx.value.icon as IconName} s={20} />A tu llegada: {wx.value.temp}°, {wx.value.text.toLowerCase()}</p>}
            {r.restricted && <p class="note">La ruta pasa por calles de acceso restringido (solo residentes, carga y descarga…). Comprueba si tu vehículo puede entrar.</p>}
            {r.ferry && <p class="note">Con ferry: el tiempo cuenta la travesía, no la espera ni el embarque. Mira horarios y billetes en la naviera antes de salir.</p>}
            {r.gaps && <p class="note warn">No tienes descargadas las carreteras de {r.gaps.map(countryName).join(' ni las de ')}: esta ruta puede dar un rodeo. Con conexión se calcula por todos los países.</p>}
            {r.source === 'offline' && <p class="note">Ruta calculada en el teléfono con la región descargada: sin tráfico ni cortes recientes. Al volver la conexión se pone al día.</p>}
            {motor && !r.live && r.source !== 'offline' && <p class="note">Los tiempos no incluyen atascos. Puedes verlos en directo desde Ajustes, Tráfico.</p>}
          </>
        )}
        {motor && (
          <>
            <h3 class="sec">Evitar</h3>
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
            <button type="button" class="sec fold" aria-expanded={more.value} onClick={() => (more.value = !more.value)}>Indicaciones paso a paso<Icon n={more.value ? 'caret-up' : 'caret-down'} s={18} /></button>
            {more.value && <Steps r={r} />}
            <Row lead={<Icon n="download-simple" s={20} />} title="Guardar la ruta como GPX" sub="Para otra app de mapas o un GPS" onClick={() => exportGpx(r)} />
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
          title={<>{m.type === 'depart' ? 'Salida' : m.type === 'arrive' ? 'Llegada a tu destino' : heading(m)}</>}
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
  const start = p.from ?? { name: 'Salida', at: r.line.coords[0] };
  const name = `Atajo: ${start.name === 'Salida' ? '' : start.name + ' → '}${dest?.name ?? 'ruta'}`;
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
