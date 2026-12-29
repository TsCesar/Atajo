import { unit } from '../i18n/units.ts';
import { Rich } from './rich.tsx';
import { money, msg, when } from '../i18n/index.ts';
import { signal, useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { INTERESTS, KIND_NAMES, type SightKind } from '../api/explore.ts';
import { toGpx } from '../api/gpx.ts';
import { countryName } from '../api/world.ts';
import { saveGuide } from '../explore/guides.ts';
import { tripText, type DayCost, type Pace, type TripDay, type TripEvent, type TripMode } from '../explore/planner.ts';
import { view } from '../map/view.ts';
import { host } from '../native/bridge.ts';
import { fmtClock, fmtDay, fmtDist, fmtDur } from '../nav/phrases.ts';
import { gazetteer, type Town } from '../search/gazetteer.ts';
import { me, openCategory, openPlace, push, say, visitTarget } from '../state/app.ts';
import { picks, togglePick, tour } from '../state/explore.ts';
import { conn } from '../state/net.ts';
import { planDay } from '../state/outing.ts';
import { addAny, addVisit, buildTrip, building, defaultForm, dropTrip, isKept, keepTrip, KM, moveVisit, openKept, placeVisit, priceVisit, removeVisit, restoreOrder, tidyDay, totals, trip, trips, visitOf, visitToDay, type SavedTrip, type TripForm } from '../state/trip.ts';
import { isAbort } from '../api/http.ts';
import { CATEGORIES } from '../api/overpass.ts';
import { Btn, Choice, Icon, Row, Toggle } from './kit.tsx';
import { startDrag } from './drag.ts';
import { prepare } from './prepare.tsx';
import { Page } from './panels.tsx';
import { Pic } from './sights.tsx';

const eur = (x: number) => money(x);
const longDay = (t: number) => when(t, { weekday: 'long', day: 'numeric', month: 'long' });
const GO: Record<TripMode, string> = { foot: msg('viaje.a_pie'), bike: msg('viaje.en_bici'), car: msg('viaje.en_coche'), moto: msg('viaje.en_moto') };
/** El borrador sigue ahí al ir a ver un sitio y volver. */
let draft: TripForm | null = null;

function Stepper({ v, min, max, onChange, label }: { v: number; min: number; max: number; onChange: (v: number) => void; label: string }) {
  return <span class="stepper"><Btn n="minus" label={msg('viaje.menos', { que: label })} hideLabel kind="plain" disabled={v <= min} onClick={() => onChange(v - 1)} /><b>{v}</b><Btn n="plus" label={msg('viaje.mas', { que: label })} hideLabel kind="plain" disabled={v >= max} onClick={() => onChange(v + 1)} /></span>;
}
const Money = ({ label, v, options, onChange }: { label: string; v: number; options: number[]; onChange: (v: number) => void }) => (
  <label class="field"><span>{label}</span><select value={String(v)} onChange={(e) => onChange(+e.currentTarget.value)}><option value="0">{msg('viaje.no_lo_cuentes')}</option>{options.map((x) => <option key={x} value={x}>{x} €</option>)}</select></label>
);

/** Los viajes guardados: se abren también sin conexión. */
export function KeptTrips() {
  return trips.value.length > 0 ? <><h3 class="sec">{msg('viaje.tus_viajes')}</h3>{trips.value.map((t) => <Row key={t.id} lead={<i class="dot"><Icon n="suitcase-rolling" s={18} /></i>} title={t.name} sub={`${msg('viaje.dias', { n: t.form.stages.reduce((n, s) => n + s.days, 0) })} · ${msg('viaje.desde_el', { fecha: fmtDay(t.form.date, true) })}`} end={<Btn n="trash" label={msg('viaje.borrar', { nombre: t.name })} hideLabel kind="plain" onClick={(e) => { e.stopPropagation(); dropTrip(t.id); say(msg('viaje.viaje_borrado'), msg('comun.deshacer'), () => keepTrip(t)); }} />} onClick={() => { trip.value = openKept(t); push({ id: 'trip' }); }} />)}</> : null;
}

/** Preparar un viaje: dónde, cuántos días, cómo y con cuánto dinero. */
export function ItineraryPage() {
  const start = (): TripForm => draft ?? defaultForm([{ name: tour.value?.area || (me() ? msg('comun.mi_ubicacion') : msg('viaje.centro_del_mapa')), at: tour.value?.at ?? me() ?? view.center, days: 1 }]);
  const f = useSignal<TripForm>(start()), q = useSignal<string | null>(null), towns = useSignal<Town[]>([]), err = useSignal('');
  const set = (p: Partial<TripForm>) => { f.value = draft = { ...f.value, ...p }; };
  const v = f.value, busy = building.value, sel = picks.value;
  const type = (x: string) => { q.value = x; void gazetteer().then((g) => { if (g && q.value === x) towns.value = x.trim().length > 1 ? g.suggest(x, me(), 5) : []; }); };
  const btn = useRef<HTMLButtonElement | null>(null);
  const go = async () => {
    err.value = '';
    btn.current = document.querySelector('.page-body > .btn.sticky');
    try { await prepare(btn.current, () => buildTrip(v), () => push({ id: 'trip' })); } catch (e) { if (!isAbort(e)) err.value = conn.value === 'offline' ? msg('viaje.sin_conexion_solo_se_pueden_preparar') : (e as Error).message || msg('viaje.no_se_ha_podido_preparar_el_viaje'); }
  };
  const kinds = (k: SightKind[]) => k.every((x) => v.kinds.includes(x));
  return (
    <Page title={msg('comun.preparar_un_viaje')}>
      <KeptTrips />
      <h3 class="sec">{msg('viaje.donde')}</h3>
      {v.stages.map((s, i) => (
        <div class="stage" key={`${s.name}${i}`}>
          <Icon n="map-pin" s={20} /><b>{s.name}</b>
          <Stepper v={s.days} min={1} max={14} label={msg('viaje.dias_2')} onChange={(d) => set({ stages: v.stages.map((x, k) => (k === i ? { ...x, days: d } : x)) })} /><small>{msg('viaje.dia', { n: s.days })}</small>
          {v.stages.length > 1 && <Btn n="x" label={msg('viaje.quitar', { nombre: s.name })} hideLabel kind="plain" onClick={() => set({ stages: v.stages.filter((_, k) => k !== i) })} />}
        </div>
      ))}
      {q.value === null ? (
        <div class="dl-acts pad">{v.stages.length < 8 && <Btn n="plus" label={msg('viaje.anadir_otra_ciudad')} onClick={() => (q.value = '')} />}<Btn n="pencil-simple" label={msg('viaje.cambiar_el_lugar')} onClick={() => { set({ stages: [] }); q.value = ''; }} /></div>
      ) : (
        <div class="other"><div class="other-muni"><input type="search" placeholder={msg('viaje.ciudad_o_pueblo_de_cualquier_pais')} aria-label={msg('viaje.ciudad_del_viaje')} value={q.value} onInput={(e) => type(e.currentTarget.value)} autoFocus /></div>
          {me() && !q.value && <Row lead={<Icon n="gps-fix" s={20} />} title={msg('comun.mi_ubicacion')} onClick={() => { set({ stages: [...v.stages, { name: msg('comun.mi_ubicacion'), at: me()!, days: 1 }] }); q.value = null; }} />}
          {towns.value.map((x) => <Row key={`${x.name}${x.at}`} lead={<Icon n="map-pin-area" s={20} />} title={x.name} sub={countryName(x.cc)} onClick={() => { set({ stages: [...v.stages, { name: x.name, at: x.at, days: 1 }] }); q.value = null; towns.value = []; }} />)}</div>
      )}
      <h3 class="sec">{msg('viaje.cuando')}</h3>
      <label class="field"><span>{msg('viaje.primer_dia')}</span><input type="date" value={v.date} onChange={(e) => e.currentTarget.value && set({ date: e.currentTarget.value })} /></label>
      <label class="field"><span>{msg('viaje.salir_cada_manana_a_las')}</span><select value={String(v.leave)} onChange={(e) => set({ leave: +e.currentTarget.value })}>{[480, 510, 540, 570, 600, 630, 660, 720, 900, 960, 1020].map((m) => <option key={m} value={m}>{`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`}</option>)}</select></label>
      <Choice label={msg('viaje.horas_al_dia')} value={v.minutes} options={[{ v: 180, label: '3 h' }, { v: 300, label: '5 h' }, { v: 480, label: '8 h' }, { v: 660, label: '11 h' }]} onChange={(m) => set({ minutes: m })} />
      <h3 class="sec">{msg('viaje.como')}</h3>
      <Choice label={msg('viaje.como_te_mueves')} value={v.mode} options={[{ v: 'foot', label: 'A pie', n: 'person-simple-walk' }, { v: 'bike', label: msg('viaje.bici'), n: 'bicycle' }, { v: 'car', label: msg('viaje.coche'), n: 'car' }]} onChange={(m) => set({ mode: m as TripMode, maxKm: KM[m as TripMode] })} />
      <label class="field"><span>{msg('viaje.como_mucho_a')}</span><select value={String(v.maxKm)} onChange={(e) => set({ maxKm: +e.currentTarget.value })}>{[2, 4, 8, 12, 25, 40, 60, 100].map((k) => <option key={k} value={k}>{msg('viaje.km_de_la_salida', { k })}</option>)}</select></label>
      <Choice label={msg('viaje.ritmo')} value={v.pace} options={[{ v: 'tranquilo', label: msg('viaje.tranquilo') }, { v: 'normal', label: msg('viaje.normal') }, { v: 'intenso', label: msg('viaje.intenso') }]} onChange={(p) => set({ pace: p as Pace })} />
      <h3 class="sec">{msg('viaje.que_te_interesa')}</h3>
      <div class="chips-row" role="group" aria-label={msg('viaje.que_te_interesa')}>
        <button type="button" aria-pressed={!v.kinds.length} class={`pill ${!v.kinds.length ? 'on' : ''}`} onClick={() => set({ kinds: [] })}>{msg('viaje.de_todo')}</button>
        {INTERESTS.map((i) => { const on = v.kinds.length > 0 && kinds(i.kinds); return <button type="button" key={i.id} aria-pressed={on} class={`pill ${on ? 'on' : ''}`} onClick={() => set({ kinds: on ? v.kinds.filter((k) => !i.kinds.includes(k)) : [...new Set([...v.kinds, ...i.kinds])] })}>{i.label}</button>; })}
      </div>
      {sel.length > 0 && <Toggle on={v.usePicks} label={msg('viaje.incluir_los_sitios_que_has_elegido', { n: sel.length })} sub={sel.slice(0, 3).map((s) => s.name).join(', ') + (sel.length > 3 ? '…' : '')} onChange={(b) => set({ usePicks: b })} />}
      {sel.length > 0 && v.usePicks && <div class="chips-row">{sel.map((s) => <button type="button" class="pill" key={s.id} aria-label={msg('viaje.quitar', { nombre: s.name })} onClick={() => togglePick(s)}><span>{s.name}</span><Icon n="x" s={14} /></button>)}</div>}
      <h3 class="sec">{msg('viaje.dinero_por_persona')}</h3>
      <label class="field"><span>{msg('viaje.presupuesto_para_todo_el_viaje')}</span><input type="number" inputmode="numeric" min="0" step="10" placeholder={msg('viaje.sin_limite')} value={v.budget ?? ''} onInput={(e) => set({ budget: e.currentTarget.value === '' ? null : Math.max(0, +e.currentTarget.value) })} /></label>
      <Toggle on={v.freeOnly} label={msg('viaje.solo_sitios_gratuitos')} sub={msg('viaje.los_que_se_sabe_que_lo_son')} onChange={(b) => set({ freeOnly: b })} />
      <Toggle on={v.knownPrice} label={msg('viaje.solo_sitios_con_precio_conocido')} sub={msg('viaje.asi_el_presupuesto_es_completo')} onChange={(b) => set({ knownPrice: b })} />
      <Toggle on={v.lunch} label={msg('viaje.parar_a_comer')} sub={msg('viaje.hacia_las_dos_unos_70_minutos')} onChange={(b) => set({ lunch: b })} />
      <Toggle on={v.dinner} label={msg('viaje.parar_a_cenar')} sub={msg('viaje.si_el_dia_llega_a_las_nueve_de_la')} onChange={(b) => set({ dinner: b })} />
      <Toggle on={!!v.rest} label={msg('comun.descansar_entre_visitas')} sub={msg('viaje.un_rato_cada_dos_o_tres_horas_en_pie')} onChange={(b) => set({ rest: b })} />
      <Toggle on={!!v.access} label={msg('comun.accesible_en_silla_de_ruedas')} sub={msg('comun.quita_lo_que_consta_como_no_accesible')} onChange={(b) => set({ access: b })} />
      <Money label={msg('viaje.cada_comida')} v={v.meal} options={[8, 12, 15, 20, 30, 45]} onChange={(x) => set({ meal: x })} />
      <div class="field"><span>{msg('viaje.personas')}</span><Stepper v={v.people} min={1} max={9} label="personas" onChange={(x) => set({ people: x })} /></div>
      {v.stages.reduce((n, s) => n + s.days, 0) > 1 && <Money label={msg('viaje.alojamiento_por_noche_y_entre_todos')} v={v.night} options={[30, 45, 60, 80, 100, 130, 180]} onChange={(x) => set({ night: x })} />}
      {(v.mode === 'car' || v.mode === 'moto') && <Money label={msg('viaje.aparcar_por_dia_y_entre_todos')} v={v.parking} options={[3, 5, 10, 15, 20, 30]} onChange={(x) => set({ parking: x })} />}
      {err.value && <p class="note warn">{err.value}</p>}
      <Btn n="sparkle" label={msg('viaje.preparar_el_viaje')} kind="main" class="sticky" disabled={!v.stages.length || !!busy} onClick={() => void go()} />
    </Page>
  );
}

const COST: [keyof DayCost, string][] = [['entradas', msg('viaje.entradas')], ['comidas', msg('viaje.comidas')], ['transporte', msg('viaje.combustible')], ['aparcamiento', msg('viaje.aparcar')], ['alojamiento', msg('viaje.alojamiento')]];
const dayCost = (c: DayCost) => Object.values(c).reduce((a, b) => a + b, 0);

/** Lo que se está tocando de una visita: preguntar si se quita, o las demás formas de cambiarla. */
type Doing = { id: string; what: 'quitar' | 'cambiar' } | null;
/**
 * Una parada del día. A la derecha, la papelera, que pregunta antes, y bien separada el asa: se mantiene pulsada y se arrastra. Tocar el asa sin
 * arrastrar da lo mismo con botones (antes, después, otro día), y con teclado se mueve con las flechas.
 */
function Event({ e, k, day, at, of, s, doing, onDo }: { e: TripEvent; k: number; /** día dentro de la etapa */ day: number; /** qué puesto tiene entre las visitas del día, y cuántas hay */ at: number; of: number; s: SavedTrip; doing: Doing; onDo: (d: Doing) => void }) {
  if (e.kind === 'vuelta') return <Row class="tl-leg" lead={<span class="tl-h">{fmtClock(e.to)}</span>} title={msg('viaje.vuelta_a', { nombre: s.parts[k].stage.name })} sub={`${msg('viaje.dur_modo', { dur: unit(e.travel, 'minute'), modo: GO[s.form.mode] })} · ${fmtDist(e.meters)}`} />;
  const spot = e.place ? msg('viaje.horario_sin_confirmar', { nombre: e.place.name, dudoso: !!(e.unknown) }) : msg('viaje.hasta_las', { hora: fmtClock(e.to) }), go = e.place ? () => openPlace({ id: `comer:${e.place!.name}`, name: e.place!.name, at: e.place!.at, icon: e.kind === 'descanso' ? 'cafe' : 'restaurant' }) : undefined;
  if (e.kind !== 'visita') return <Row lead={<span class="tl-h">{fmtClock(e.from)}</span>} title={e.kind === 'descanso' ? msg('viaje.descanso') : e.kind === 'comida' ? msg('viaje.comida') : msg('viaje.cena')} sub={spot} end={e.cost ? eur(e.cost) : undefined} onClick={go} />;
  const x = e.sight!, un = e.unknown ?? [], asking = doing?.what === 'quitar', open = doing?.what === 'cambiar';
  const drop = () => { const before = s.parts[k].order.map((d) => [...d]); removeVisit(k, x.id); onDo(null); say(msg('viaje.fuera_del_viaje', { nombre: x.name }), msg('comun.deshacer'), () => restoreOrder(k, before), 7000); };
  const grip = (p: PointerEvent) => {
    const row = (p.currentTarget as HTMLElement).closest<HTMLElement>('.tl-visit')!, scroller = row.closest<HTMLElement>('.page-body')!, q = (c: string) => () => [...scroller.querySelectorAll<HTMLElement>(`${c}[data-k="${k}"]`)];
    startDrag(p, { row, scroller, rows: q('.tl-visit'), days: q('.trip-day'), onDrop: (t) => { onDo(null); placeVisit(k, x.id, t.day, t.at); told(x.id, x.name, k); } });
  };
  const keys = (q: KeyboardEvent) => { const by = q.key === 'ArrowUp' ? -1 : q.key === 'ArrowDown' ? 1 : 0; if (!by) return; q.preventDefault(); moveVisit(k, x.id, by); told(x.id, x.name, k); };
  return (
    <div class={`tl-visit ${asking ? 'asking' : ''}`} data-k={k} data-day={day} data-at={at} data-id={x.id}>
      {e.travel > 0 && <p class="tl-go">{msg('viaje.dur_modo', { dur: unit(e.travel, 'minute'), modo: GO[s.form.mode] })} · {fmtDist(e.meters)}{e.wait ? ` · ${msg('viaje.espera_min_a_que_abra', { dur: e.wait })}` : ''}</p>}
      <div class="tl-row">
        <button type="button" class="tl-card" onClick={() => push({ id: 'sight', sight: x })}>
          <Pic s={x} css={108} />
          <span class="sight-t"><b>{x.name}</b><span>{msg('horas.de_hasta', { desde: fmtClock(e.from), hasta: fmtClock(e.to) })} · {KIND_NAMES[x.kind]}</span><span class={e.cost === 0 ? 'why' : 'dim'}>{e.cost === undefined ? msg('comun.precio_sin_confirmar') : e.cost ? eur(e.cost) : msg('viaje.gratis_2')}{un.includes('horario') ? ` · ${msg('viaje.horario_sin_confirmar_2')}` : ''}{x.wheelchair === 'sí' && s.form.access ? ` · ${msg('viaje.accesible')}` : un.includes('acceso') ? ` · ${msg('viaje.no_consta_accesible')}` : ''}</span></span>
        </button>
        <Btn n="trash" label={msg('viaje.quitar', { nombre: x.name })} hideLabel kind="plain" class="tl-bin" aria-expanded={asking} onClick={() => onDo(asking ? null : { id: x.id, what: 'quitar' })} />
        <button type="button" class="tl-grip" aria-label={msg('viaje.mover_puesto_de_manten_pulsado_y', { nombre: x.name, puesto: at + 1, total: of })} aria-expanded={open} onPointerDown={grip} onKeyDown={keys} onClick={() => onDo(open ? null : { id: x.id, what: 'cambiar' })}><Icon n="equals" s={24} /></button>
      </div>
      {asking && <div class="tl-ask" role="alertdialog" aria-label={msg('viaje.quitar', { nombre: x.name })}><p><Rich k="viaje.quitar_del_viaje" v={{ nombre: x.name }} /></p><div><Btn label={msg('comun.no')} onClick={() => onDo(null)} /><Btn n="trash" label={msg('comun.quitar')} kind="danger" onClick={drop} /></div></div>}
      {open && <div class="tl-more">
        <div class="dl-acts pad"><Btn n="caret-up" label={msg('viaje.antes')} disabled={at === 0 && day === 0} onClick={() => { moveVisit(k, x.id, -1); told(x.id, x.name, k); }} /><Btn n="caret-down" label={msg('viaje.despues')} disabled={at === of - 1 && day === s.parts[k].order.length - 1} onClick={() => { moveVisit(k, x.id, 1); told(x.id, x.name, k); }} /></div>
        {s.parts[k].order.length > 1 && <label class="field tl-price"><span>{msg('viaje.pasarla_a_otro_dia')}</span><select value={String(day)} onChange={(i) => visitToDay(k, x.id, +i.currentTarget.value)}>{s.parts[k].order.map((_, d) => <option key={d} value={d}>{msg('viaje.dia_2', { d: d + 1 })}</option>)}</select></label>}
        <label class="field tl-price"><span>{msg('viaje.entrada_por_persona_si_la_sabes')}</span><input type="number" inputMode="decimal" min={0} max={999} step={0.5} placeholder={msg('viaje.sin_confirmar')} value={e.cost ?? ''} onChange={(i) => { const t = i.currentTarget.value.trim(), v = Number(t.replace(',', '.')); priceVisit(k, x.id, t && Number.isFinite(v) ? Math.max(0, v) : null); }} /></label>
      </div>}
    </div>
  );
}
/** Dice dónde ha quedado una visita y a qué hora, para quien no lo ve. */
const moved = signal('');
function told(id: string, name: string, k: number) {
  const p = trip.value?.parts[k];
  p?.trip.days.forEach((d, j) => { const v = d.events.filter((e) => e.sight), i = v.findIndex((e) => e.sight!.id === id); if (i >= 0) moved.value = msg('viaje.puesto_de_dia_de_a', { nombre: name, i: i + 1, v: v.length, j: j + 1, hora: fmtClock(v[i].from), hora2: fmtClock(v[i].to) }); });
}

/** El viaje por días, con sus horas, trayectos y gastos; se puede cambiar todo. */
export function TripPage() {
  const s = trip.value, doing = useSignal<Doing>(null), add = useSignal('');
  useEffect(() => { add.value = ''; }, [s?.id]);
  if (!s) return <Page title={msg('viaje.tu_viaje')}><p class="empty">{msg('viaje.no_hay_ningun_viaje_abierto')}</p></Page>;
  const t = totals(s), title = msg('viaje.viaje_a', { nombre: s.name }), all: { d: TripDay; k: number; j: number }[] = s.parts.flatMap((p, k) => p.trip.days.map((d, j) => ({ d, k, j })));
  const share = () => { const x = s.parts.map((p) => tripText(p.trip, p.stage.name)).join('\n\n'), txt = `${title}\n${t.total ? `${msg('viaje.unos_por_persona', { precio: eur(t.total) })}
` : ''}\n${x}`; if (host) host.share(title, txt); else navigator.share?.({ title, text: txt }).catch(() => {}); };
  const gpx = () => { const l = all.flatMap(({ d }) => d.events.filter((e) => e.sight).map((e) => ({ name: e.sight!.name, at: e.sight!.at }))), file = 'atajo-viaje.gpx', txt = toGpx(title, l, l.map((x) => x.at)); if (host?.saveFile) host.saveFile(file, 'application/gpx+xml', txt); };
  const off = async () => {
    const l = s.parts.flatMap((p) => p.pool), ok = keepTrip(s);
    try { const g = await saveGuide(`viaje-${s.id}`, s.name, s.parts[0].stage.at, l, l.find((x) => x.live)?.live?.ver ?? ''); say(ok ? msg('viaje.guardado_sitios_con_sus_textos_y_fotos', { n: g.n, fotos: g.photos }) : msg('viaje.no_hay_espacio_para_guardar_el_viaje'), msg('viaje.mapas'), () => push({ id: 'offline' }), 9000); } catch { say(ok ? msg('viaje.viaje_guardado_sin_textos_ni_fotos_no') : msg('viaje.no_hay_espacio_para_guardar_el_viaje')); }
  };
  /** Cualquier sitio del buscador, puesto donde menos estorba. */
  const find = (k: number, j: number) => {
    const st = s.parts[k].stage;
    visitTarget.value = { at: st.at, pick: (x) => void visitOf(x).then((v) => addAny(k, j, v)).then((ok) => { add.value = ''; say(ok ? msg('viaje.anadido_al_dia', { nombre: x.name, j: j + 1 }) : msg('viaje.no_se_ha_podido_anadir_vuelve_a')); }).catch(() => say(msg('viaje.no_se_ha_podido_anadir_vuelve_a'))) };
    push({ id: 'search', for: 'visit' });
  };
  let acc = 0;
  return (
    <Page title={title}>
      <div class="trip-sum">
        <div><b>{all.length}</b><small>{msg('viaje.dia_3', { n: all.length })}</small></div>
        <div><b>{all.reduce((n, x) => n + x.d.events.filter((e) => e.sight).length, 0)}</b><small>visitas</small></div>
        <div><b>{t.km}</b><small>km</small></div>
        <div><b>{t.total ? eur(Math.round(t.total)) : t.unpriced ? '—' : '0 €'}</b><small>{t.unpriced ? (t.total ? msg('viaje.minimo') : msg('viaje.sin_confirmar_2')) : msg('viaje.en_total')}</small></div>
      </div>
      {s.form.budget !== null && <div class="budget"><div class="space-bar"><i class={t.total > s.form.budget ? 'over' : ''} style={{ width: `${Math.min(100, (t.total / Math.max(1, s.form.budget)) * 100)}%` }} /></div><p class="fine">{msg('viaje.de', { precio: eur(Math.round(t.total)), precio2: eur(s.form.budget) })}{t.total <= s.form.budget ? `. ${msg('viaje.quedan', { precio: eur(Math.round(s.form.budget - t.total)) })}` : ''}</p></div>}
      {t.total > 0 && <p class="fine">{msg('viaje.por_persona')}{' '}{COST.filter(([k]) => t.cost[k] > 0).map(([k, l]) => `${l}: ${eur(Math.round(t.cost[k] * 100) / 100)}`).join(' · ')}{s.fuel ? `. ${msg('viaje.combustible_a', { gasoleo: s.fuel })}` : ''}</p>}
      {t.warnings.map((w) => <p class="note" key={w}>{w}</p>)}
      <div class="acts wrap">
        <Btn n={isKept(s.id) ? 'check' : 'bookmark-simple'} label={isKept(s.id) ? msg('viaje.guardado') : msg('comun.guardar')} kind={isKept(s.id) ? 'soft' : 'main'} onClick={() => say(keepTrip(s) ? msg('viaje.viaje_guardado_en_el_telefono') : msg('viaje.no_hay_espacio_para_guardar_el_viaje'))} />
        <Btn n="share-network" label={msg('viaje.compartir')} onClick={share} />
        <Btn n="download-simple" label={msg('viaje.llevar_sin_conexion')} onClick={() => void off()} />
        {host?.saveFile && <Btn n="path" label="GPX" onClick={gpx} />}
      </div>
      {all.map(({ d, k, j }, n) => {
        const p = s.parts[k], c = dayCost(d.cost) + (j === 0 ? p.move?.cost ?? 0 : 0), left = p.trip.left.slice(0, 40), key = `${k}.${j}`;
        acc += c;
        return (
          <section class="trip-day" key={key} data-k={k} data-day={j}>
            {j === 0 && p.move && <p class="note">{msg('viaje.traslado_desde_km_por_carretera', { nombre: s.parts[k - 1].stage.name, km: p.move.km, real: !!(p.move.real), dur: fmtDur(p.move.min * 60) })}{p.move.cost ? `, ${msg('viaje.de_combustible', { precio: eur(Math.round(p.move.cost)) })}` : ''}.{s.form.mode === 'foot' || s.form.mode === 'bike' ? ` ${msg('viaje.si_vas_en_tren_avion_o_autobus_el')}` : ''}</p>}
            <div class="trip-day-h"><div><h2>{msg('viaje.dia_4', { n: n + 1 })}{s.parts.length > 1 ? `: ${p.stage.name}` : ''}</h2><p>{longDay(d.date)}{c ? <> · <span class="nb">{eur(Math.round(c))}</span></> : ''}{acc && n ? <> · <span class="nb">{eur(Math.round(acc))}</span> acumulados</> : ''}</p></div>{d.events.some((e) => e.sight) && <Btn n="navigation-arrow" label={msg('viaje.empezar')} onClick={() => planDay(s, k, j, n + 1)} />}</div>
            {d.events.map((e, i) => <Event key={`${e.kind}${e.sight?.id ?? i}`} e={e} k={k} day={j} at={d.events.slice(0, i).filter((y) => y.sight).length} of={d.events.filter((y) => y.sight).length} s={s} doing={doing.value?.id === e.sight?.id ? doing.value : null} onDo={(x) => (doing.value = x)} />)}
            {!d.events.some((e) => e.sight) && <p class="empty">{msg('viaje.dia_libre_anade_lo_que_quieras')}</p>}
            {add.value === key ? <div class="other">
              <Row lead={<i class="dot"><Icon n="magnifying-glass" s={18} /></i>} title={msg('viaje.buscar_otro_sitio')} sub={msg('viaje.cualquier_lugar_por_su_nombre_o_su')} end={<Icon n="caret-right" s={18} />} onClick={() => find(k, j)} />{left.map((x) => <Row key={x.id} lead={<span class="mini"><Pic s={x} css={108} /></span>} title={x.name} sub={KIND_NAMES[x.kind]} end={<Icon n="plus" s={18} />} onClick={() => { addVisit(k, j, x.id); add.value = ''; }} />)}<Btn label={msg('comun.cerrar')} class="more" onClick={() => (add.value = '')} /></div> : <div class="dl-acts pad"><Btn n="plus" label={msg('viaje.anadir_una_visita')} onClick={() => (add.value = key)} />{d.events.filter((e) => e.sight).length > 2 && <Btn n="arrows-down-up" label={msg('viaje.ordenar_el_dia')} onClick={() => { const was = d.travel, o = p.order[j]?.join(); tidyDay(k, j); const now = trip.value!.parts[k]; say(now.order[j]?.join() === o ? msg('viaje.ya_esta_en_el_mejor_orden') : was - now.trip.days[j].travel >= 1 ? msg('viaje.ordenado_min_menos_de_camino', { dur: Math.round(was - now.trip.days[j].travel) }) : msg('viaje.ordenado_para_llegar_a_todo_abierto')); }} />}</div>}
            {j < p.stage.days - 1 && <Row lead={<Icon n="bed" s={20} />} title={msg('viaje.alojamiento_cerca')} sub={msg('viaje.hoteles_y_hostales_en', { nombre: p.stage.name })} end={<Icon n="caret-right" s={18} />} onClick={() => void openCategory(CATEGORIES.find((x) => x.id === 'hotel')!, { kind: 'place', name: p.stage.name, at: p.stage.at })} />}
          </section>
        );
      })}
      <p class="sr" role="status">{moved.value}</p>
      <p class="fine">{msg('viaje.los_trayectos_son_por_calles_y_caminos', { dur: s.parts.every((p) => p.mx.real) })}</p>
    </Page>
  );
}
