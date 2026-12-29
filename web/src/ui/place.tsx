import { msg } from '../i18n/index.ts';
import { kindName } from '../i18n/kinds.ts';
import { Rich } from './rich.tsx';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { wiki, type Wiki } from '../api/extras.ts';
import type { Sight } from '../api/explore.ts';
import { FUELS, fmtPrice } from '../api/fuel.ts';
import { sightOfPlace } from '../explore/sights.ts';
import { host } from '../native/bridge.ts';
import { matrixOf } from '../api/matrix.ts';
import { fmtDist, fmtDur } from '../nav/phrases.ts';
import { back, checkNow, clearResults, directions, editPlan, home, me, online, plan, push, say, setHome, setWork, stack } from '../state/app.ts';
import { fixesOf } from '../state/corrections.ts';
import { enabled } from '../state/features.ts';
import { addStop, session } from '../state/nav.ts';
import { activeTruck } from '../state/truck.ts';
import { isWeak, monthText, recent, stateOf, placedBy } from '../util/live.ts';
import { facts } from '../util/facts.ts';
import { isFav, saved, settings, toggleFav } from '../state/settings.ts';
import type { Place } from '../types.ts';
import { dist } from '../util/geo.ts';
import { openNow, prettyHours } from '../util/hours.ts';
import { openAt } from '../util/zone.ts';
import { Btn, Icon, Row, Sheet, Spinner, type IconName } from './kit.tsx';

export const openUrl = (u: string) => (host ? host.open(u) : void window.open(u, '_blank'));

export function sharePlace(p: Place) {
  const [x, y] = p.at;
  const text = `${p.name}${p.address ? `\n${p.address}` : ''}\nhttps://www.openstreetmap.org/?mlat=${y.toFixed(6)}&mlon=${x.toFixed(6)}#map=17/${y.toFixed(5)}/${x.toFixed(5)}`;
  if (host) host.share(p.name, text);
  else navigator.share?.({ title: p.name, text }).catch(() => {});
}

/** Lo pone como parada antes del destino y vuelve al planificador. */
function toPlan(p: Place) {
  const s = plan.value.stops;
  clearResults();
  stack.value = stack.value.slice(0, stack.value.findIndex((x) => x.id === 'plan') + 1);
  editPlan({ stops: s.length ? [...s.slice(0, -1), p, s[s.length - 1]] : [p] });
}

/** Ficha de un sitio. */
export function PlaceSheet({ p, loading }: { p: Place; loading: boolean }) {
  void saved.value;
  const t = p.tags ?? {}, m = me();
  const info = useSignal<Wiki | null>(null);
  useEffect(() => {
    info.value = null;
    if (t.wikipedia) wiki(t).then((w) => (info.value = w)).catch(() => {});
  }, [t.wikipedia]);
  const phone = t.phone ?? t['contact:phone'], web = t.website ?? t['contact:website'], oh = t.opening_hours;
  const open = oh ? openAt(oh, p.at) : null, live = p.live ? stateOf(p.live, undefined, isWeak(p)) : null;
  // Un sitio cerrado o en duda no se anuncia como «Abierto»
  const shut = live && (live.tone === 'bad' || live.tone === 'doubt') ? live.text : '';
  const checking = useSignal(false), mine = fixesOf(p), sight = useSignal<Sight | null>(null);
  // Lo que se visita tiene además su ficha de la guía: historia, fotos, por qué ir y cuánto se tarda
  useEffect(() => { const c = new AbortController(); sight.value = null; if (/^(turismo|senderos)$/.test(String(p.live?.ref?.[0] ?? ''))) void sightOfPlace(p, c.signal).then((s) => { if (!c.signal.aborted) sight.value = s; }).catch(() => {}); return () => c.abort(); }, [p.id, p.live?.ver]);
  const fromPlan = stack.value.some((s) => s.id === 'plan');
  const fuel = p.fuel;
  // Por carretera: una sola consulta, si la ficha se queda abierta y el sitio no está en la otra punta del país
  const road = useSignal<{ min: number; m: number } | null>(null), far = m ? dist(m, p.at) : 0, mode = settings.value.mode;
  useEffect(() => {
    road.value = null;
    if (!m || session.value || far < 200 || far > 250e3) return;
    const c = new AbortController(), t = setTimeout(() => void matrixOf([m, p.at], mode, activeTruck.value, c.signal).then((x) => { if (!c.signal.aborted && x?.real && Number.isFinite(x.min[0][1])) road.value = { min: x.min[0][1], m: x.m[0][1] }; }).catch(() => {}), 700);
    return () => { clearTimeout(t); c.abort(); };
  }, [p.id, mode]);
  const placed = placedBy(p), by = { car: msg('ficha.en_coche'), moto: msg('ficha.en_moto'), bike: msg('ficha.en_bici'), foot: 'andando', truck: msg('ficha.con_tu_vehiculo') }[mode];
  return (
    <Sheet
      id={p.id}
      head={
        <div class="place">
          <div class="place-top">
            <div>
              <h1>{p.name}</h1>
              <p class="place-kind">{[kindName(p.kind), m && (road.value ? msg('ficha.a_por_calles_y_caminos', { dist: fmtDist(road.value.m), andando: mode === 'foot', dur: fmtDur(road.value.min * 60), desde: by }) : msg('comun.a_en_linea_recta', { dist: fmtDist(far) }))].filter(Boolean).join(', ')}</p>
              {p.local && <p class="place-kind"><Rich k="ficha.cartel" v={{ nombre: p.local }} /></p>}
            </div>
            <Btn n="x" label={msg('comun.cerrar')} hideLabel onClick={back} />
          </div>
          <div class="acts">
            {/* En plena ruta o preparando un viaje, lo primero es añadirlo; ir directamente cambiaría el destino */}
            {session.value ? (
              <Btn n="plus" label={msg('ficha.anadir_parada')} kind="main" onClick={() => { home(); void addStop(p).then((ok) => ok && say(msg('comun.parada_anadida', { nombre: p.name }))); }} />
            ) : fromPlan ? (
              <Btn n="plus" label={msg('ficha.anadir_parada')} kind="main" onClick={() => toPlan(p)} />
            ) : (
              <>
                <Btn n="navigation-arrow" label={msg('comun.como_llegar')} kind="main" onClick={() => directions(p)} />
                <Btn n="plus-circle" label={msg('ficha.anadir_como_parada')} hideLabel onClick={() => { directions(p); push({ id: 'search', for: 'last' }); }} />
              </>
            )}
            <button type="button" class={`btn soft only ${isFav(p) ? 'fav' : ''}`} aria-label={isFav(p) ? msg('ficha.quitar_de_favoritos') : msg('ficha.guardar_en_favoritos')} aria-pressed={isFav(p)} onClick={() => { const was = isFav(p); toggleFav(p); say(was ? msg('ficha.quitado_de_favoritos') : msg('ficha.guardado_en_favoritos')); }}>
              <Icon n="star" s={24} />
            </button>
            {phone && <Btn n="phone" label={msg('ficha.llamar')} hideLabel onClick={() => (host ? host.dial(phone.split(';')[0]) : openUrl(`tel:${phone}`))} />}
            <Btn n="share-network" label={msg('ficha.compartir')} hideLabel onClick={() => sharePlace(p)} />
          </div>
          {sight.value && enabled('explore') && <button type="button" class="place-guide" onClick={() => push({ id: 'sight', sight: sight.value! })}><Icon n={sight.value.trail ? 'person-simple-walk' : 'binoculars'} s={18} /><span>{sight.value.trail ? msg('ficha.ver_la_ruta_recorrido_y_tiempo_andando') : msg('ficha.ver_en_la_guia_historia_fotos_y_visita')}</span><Icon n="caret-right" s={16} /></button>}
          {shut ? <p class="open no">{shut}</p> : open && <p class={`open ${openNow(open) === null ? '' : open.open ? 'yes' : 'no'}`}>{open.text}{open.note && <small>. {open.note}</small>}</p>}
          {fuel && (
            <div class="prices">
              {FUELS.filter((f) => fuel.prices[f.id]).map((f) => (
                <span key={f.id} class={f.id === settings.value.fuel ? 'on' : ''}><b>{fmtPrice(fuel.prices[f.id]!)}</b>{f.short}</span>
              ))}
            </div>
          )}
          {fuel && <p class="fine">{msg('ficha.precios_del_ministerio_para_la')}{fuel.updated ? `, ${msg('ficha.actualizados_el', { cuando: fuel.updated })}` : ''}.</p>}
        </div>
      }
    >
      {info.value?.image && <img class="place-img" src={info.value.image} alt="" loading="lazy" />}
      {info.value && <p class="place-text">{info.value.text} {info.value.url && <a onClick={() => openUrl(info.value!.url)}>Wikipedia</a>}</p>}
      {loading && <Spinner label={msg('ficha.buscando_horario_y_telefono')} />}
      {p.address && <Row lead={<Icon n="map-pin" s={22} />} title={p.address} />}
      {(oh || fuel?.hours) && <Row lead={<Icon n="clock" s={22} />} title={<>{(oh ? prettyHours(oh) : [fuel!.hours]).map((l) => <div key={l}>{l}</div>)}</>} />}
      {web && <Row lead={<Icon n="globe" s={22} />} title={web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} onClick={() => openUrl(web)} />}
      {phone && <Row lead={<Icon n="phone" s={22} />} title={phone.split(';')[0]} onClick={() => (host ? host.dial(phone.split(';')[0]) : openUrl(`tel:${phone}`))} />}
      {!oh && !fuel?.hours && live && !shut && /comida|tiendas|servicios|alojamiento/.test(p.live?.ref?.[0] ?? '') && <Row lead={<Icon n="clock" s={22} />} title={msg('comun.horario_sin_confirmar')} sub={web || phone ? msg('comun.consultalo_antes_de_ir') : undefined} />}
      {facts(t, settings.value.evConnector).map((f, i) => <Row key={i} lead={<Icon n={f.icon as IconName} s={22} />} title={f.title} sub={f.sub} />)}
      <Row
        lead={<Icon n="crosshair-simple" s={22} />}
        title={`${p.at[1].toFixed(5)}, ${p.at[0].toFixed(5)}`}
        sub={msg('ficha.toca_para_copiar_las_coordenadas')}
        onClick={() => navigator.clipboard?.writeText(`${p.at[1].toFixed(6)}, ${p.at[0].toFixed(6)}`).then(() => say(msg('ficha.coordenadas_copiadas'))).catch(() => {})}
      />
      {placed && <Row lead={<Icon n="map-pin" s={22} />} title={placed.title} sub={placed.sub} />}
      {p.found && <Row lead={<Icon n={p.found.ok ? 'seal-check' : 'seal-question'} s={22} />} title={p.found.ok ? msg('ficha.posicion_comprobada') : msg('ficha.sin_confirmar')} sub={p.found.ok ? msg('ficha.no_estaba_en_los_datos_de_atajo_y_se') : msg('ficha.solo_lo_dice_una_fuente_y_no_del_todo')} />}
      {live && (
        <Row
          lead={<Icon n={live.icon} s={22} />}
          title={live.title}
          sub={<>{live.sub}{p.live && recent(p.live) && <div>{msg('ficha.sitio_nuevo_aparece_desde', { mes: monthText(p.live.since!) })}</div>}</>}
          end={online.value && (p.osm || web) ? <button type="button" class="btn soft small" disabled={checking.value} onClick={async (e) => { e.stopPropagation(); checking.value = true; await checkNow(p).finally(() => (checking.value = false)); }}>{checking.value ? msg('ficha.comprobando') : msg('ficha.comprobar')}</button> : undefined}
        />
      )}
      {mine.length > 0 && <Row lead={<Icon n="pencil-simple" s={22} />} title={msg('ficha.has_sugerido_un_cambio')} sub={mine.map((f) => f.text || ({ cerrado: msg('ficha.ha_cerrado'), ubicacion: msg('ficha.ubicacion_corregida') } as Record<string, string>)[f.kind] || msg('ficha.pendiente')).join(' · ')} onClick={() => push({ id: 'fixes' })} />}
      {p.kind !== 'Dirección' && p.kind !== 'Calle' && !p.id.startsWith('pt:') && !fuel && <Row lead={<Icon n="pencil-simple" s={22} />} title={msg('comun.sugerir_un_cambio')} sub={msg('ficha.ha_cerrado_se_ha_trasladado_horario_o')} onClick={() => push({ id: 'correct', place: p })} />}
      <Row lead={<Icon n="house" s={22} />} title={msg('ficha.guardar_como_casa')} onClick={() => setHome(p)} />
      <Row lead={<Icon n="briefcase" s={22} />} title={msg('ficha.guardar_como_trabajo')} onClick={() => setWork(p)} />
    </Sheet>
  );
}
