import { unit } from '../i18n/units.ts';
import { cap, dec, money, msg } from '../i18n/index.ts';
import { catName } from '../i18n/kinds.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { CATEGORIES } from '../api/overpass.ts';
import { stationsIn } from '../api/fuel.ts';
import { provinceAt } from '../api/spain.ts';
import { timeAt } from '../api/routing.ts';
import { countryName } from '../api/world.ts';
import { closest } from '../explore/sights.ts';
import { fmtClock, fmtDay, fmtDist, fmtDur } from '../nav/phrases.ts';
import { back, openCategory, openPlace, plan, push, say } from '../state/app.ts';
import { activeTruck, dropTruck, newTruck, physical, putTruck, saveTruck, truckStore } from '../state/truck.ts';
import { freshDriver, planDriving, tripCost, type PlanItem } from '../truck/hours.ts';
import { KINDS, review, RULES_DATE, speedLimits, yours } from '../truck/profiles.ts';
import { isLight, type Truck, type TruckKind, type TunnelCode } from '../truck/rules.ts';
import type { Place, Route } from '../types.ts';
import { dist } from '../util/geo.ts';
import { Btn, Choice, Icon, Row, Toggle, type IconName } from './kit.tsx';
import { Page } from './panels.tsx';

const n = (x: number) => dec(x, 2);
export const truckLine = (t: Truck) => msg('camion.m_de_alto_m_de_t_adr', { n: n(t.height), n2: n(t.length), n3: n(t.weight), n4: n(t.mma), on: !!(t.adr.on) });
export const VEHICLE_ICON: Record<TruckKind, IconName> = { rigido: 'truck', tractora: 'truck', remolque: 'truck', articulado: 'truck-trailer', trenCarretera: 'truck-trailer', cisterna: 'truck-trailer', furgoneta: 'van', autocaravana: 'van' };

/** Camiones, furgonetas y autocaravanas guardados. */
export function TrucksPage() {
  const st = truckStore.value, add = useSignal(!st.list.length), a = activeTruck.value;
  return (
    <Page title={msg('camion.vehiculos_grandes')}>
      <p class="fine">{msg('camion.con_estas_medidas_las_rutas_evitan')}</p>
      {st.list.map((t) => <Row key={t.id} lead={<i class={`dot ${a?.id === t.id ? 'pink' : ''}`}><Icon n={VEHICLE_ICON[t.kind]} s={20} /></i>} title={t.name} sub={truckLine(t)} end={<Btn n="pencil-simple" label={msg('camion.cambiar', { nombre: t.name })} hideLabel kind="plain" onClick={(e) => { e.stopPropagation(); push({ id: 'truckedit', truck: t }); }} />} onClick={() => { putTruck({ active: t.id }); say(msg('camion.usas', { nombre: t.name })); }} />)}
      {add.value ? (
        <>
          <h3 class="sec">{msg('camion.que_llevas')}</h3>
          {(Object.keys(KINDS) as TruckKind[]).map((k) => <Row key={k} lead={<i class="dot"><Icon n={VEHICLE_ICON[k]} s={20} /></i>} title={KINDS[k].label} sub={KINDS[k].about} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'truckedit', truck: newTruck(k), fresh: true })} />)}
        </>
      ) : <Btn n="plus" label={msg('camion.anadir_otro_vehiculo')} class="more" onClick={() => (add.value = true)} />}
      <h3 class="sec">{msg('camion.paradas_y_servicios_para_camiones')}</h3>
      {CATEGORIES.filter((c) => c.id.startsWith('truck-') || c.id === 'industrial').map((c) => <Row key={c.id} title={catName(c)} end={<Icon n="caret-right" s={18} />} onClick={() => void openCategory(c)} />)}
    </Page>
  );
}

function Num({ label, unit, v, step, onChange }: { label: string; unit: string; v: number; step: number; onChange: (v: number) => void }) {
  return <label class="field"><span>{label}</span><span class="unit"><input type="number" inputmode="decimal" step={step} min="0" value={v} onInput={(e) => { const x = parseFloat(e.currentTarget.value.replace(',', '.')); if (Number.isFinite(x)) onChange(x); }} /><small>{unit}</small></span></label>;
}
const TUNNEL: { v: TunnelCode; label: string }[] = [{ v: '', label: msg('camion.no_lo_se') }, { v: 'B', label: 'B' }, { v: 'C', label: 'C' }, { v: 'D', label: 'D' }, { v: 'E', label: 'E' }];

/** Medidas y carga de un camión, con lo que dice la norma sobre ellas. */
export function TruckEdit({ truck, fresh }: { truck: Truck; fresh?: boolean }) {
  const t = useSignal<Truck>(truck), set = (p: Partial<Truck>) => (t.value = { ...t.value, ...p }), v = t.value, l = review(v), bad = l.some((x) => x.bad), sp = speedLimits(v);
  return (
    <Page title={fresh ? KINDS[v.kind].label : v.name}>
      <label class="field"><span>{msg('camion.nombre')}</span><input type="text" maxLength={40} value={v.name} onInput={(e) => set({ name: e.currentTarget.value })} /></label>
      <label class="field"><span>{msg('camion.tipo')}</span><select value={v.kind} onChange={(e) => { const k = e.currentTarget.value as TruckKind; set({ kind: k, trailer: KINDS[k].make.trailer }); }}>{(Object.keys(KINDS) as TruckKind[]).map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}</select></label>
      <h3 class="sec">{msg('camion.medidas_con_la_carga_puesta')}</h3>
      <Num label={msg('camion.altura')} unit="m" step={0.05} v={v.height} onChange={(x) => set({ height: x })} />
      <Num label={msg('camion.anchura')} unit="m" step={0.05} v={v.width} onChange={(x) => set({ width: x })} />
      <Num label={msg('camion.longitud_total')} unit="m" step={0.1} v={v.length} onChange={(x) => set({ length: x })} />
      <h3 class="sec">{msg('camion.peso')}</h3>
      <Num label={msg('camion.masa_maxima_autorizada_del_conjunto')} unit="t" step={0.5} v={v.mma} onChange={(x) => set({ mma: x })} />
      <Num label={msg('camion.masa_real_de_este_viaje')} unit="t" step={0.5} v={v.weight} onChange={(x) => set({ weight: x })} />
      <Num label={msg('camion.numero_de_ejes')} unit="" step={1} v={v.axles} onChange={(x) => set({ axles: Math.round(x) })} />
      <Num label={msg('camion.eje_mas_cargado')} unit="t" step={0.1} v={v.axle} onChange={(x) => set({ axle: x })} />
      {v.kind !== 'autocaravana' && <>
      <h3 class="sec">{msg('camion.mercancia')}</h3>
      <Toggle on={v.adr.on} label={msg('camion.mercancias_peligrosas_adr')} sub={msg('camion.con_paneles_naranja')} onChange={(on) => set({ adr: { ...v.adr, on } })} />
      {v.adr.on && <><Choice label={msg('camion.codigo_de_restriccion_en_tuneles')} value={v.adr.code} options={TUNNEL} onChange={(code) => set({ adr: { ...v.adr, code: code as TunnelCode } })} /><p class="fine">{msg('camion.es_el_codigo_de_tunel_de_la_carga_esta')}</p><Toggle on={v.adr.water} label={msg('camion.puede_contaminar_el_agua')} onChange={(water) => set({ adr: { ...v.adr, water } })} /></>}
      </>}
      <h3 class="sec">{msg('camion.motor')}</h3>
      {v.euro !== 'cero' && <Choice show label={msg('camion.combustible')} value={v.fuel ?? 'diesel'} options={[{ v: 'diesel', label: msg('camion.diesel') }, { v: 'gasolina', label: msg('camion.gasolina') }, { v: 'gas', label: msg('camion.gas') }, { v: 'hibrido', label: msg('camion.hibrido') }]} onChange={(f) => set({ fuel: f as Truck['fuel'] })} />}
      <label class="field"><span>{msg('comun.norma_de_emisiones')}</span><select value={v.euro} onChange={(e) => set({ euro: e.currentTarget.value })}>{[['euro0', msg('camion.anterior_a_euro_i')], ['euro1', msg('camion.euro_i')], ['euro2', msg('camion.euro_ii')], ['euro3', msg('camion.euro_iii')], ['euro4', msg('camion.euro_iv')], ['euro5', msg('camion.euro_v')], ['euro6', msg('camion.euro_vi')], ['cero', msg('camion.cero_emisiones')]].map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
      <Num label={msg('comun.consumo_cada_100_km')} unit="l" step={0.5} v={v.consumption} onChange={(x) => set({ consumption: x })} />
      {l.map((x) => <p key={x.text} class={`note ${x.bad ? 'warn' : ''}`}>{x.text}</p>)}
      <p class="fine">{msg('camion.limites_generales_en_espana_para_este', { autopista: sp.autopista, convencional: sp.convencional, fecha: RULES_DATE })}</p>
      <div class="dl-acts pad">
        <Btn n="check" label={msg('comun.guardar')} kind="main" disabled={bad} onClick={() => { saveTruck({ ...v, name: v.name.trim() || KINDS[v.kind].label }); putTruck({ active: v.id }); back(); say(msg('camion.vehiculo_guardado')); }} />
        {!fresh && <Btn n="trash" label={msg('comun.borrar')} onClick={() => { dropTruck(v.id); back(); say(msg('camion.vehiculo_borrado'), msg('comun.deshacer'), () => saveTruck(truck)); }} />}
      </div>
    </Page>
  );
}

/** Qué se ha comprobado de una ruta de camión y qué hay que vigilar. */
export function TruckCard({ r }: { r: Route }) {
  const t = r.truck, open = useSignal(false), cal = r.cal ?? [], v = activeTruck.value;
  if (!t) return null;
  const rimp = r.rimp, now = cal.filter((c) => c.active), later = cal.filter((c) => !c.active), list = [...t.blocks, ...t.warnings];
  const date = t.data ? ` (${msg('camion.datos_del', { dia: fmtDay(t.data, true) })})` : '';
  const tone = t.blocks.length || now.length ? 'bad' : t.sparse || t.missing.length ? 'doubt' : 'good';
  return (
    <div class={`truck-card ${tone}`}>
      <div class="truck-h"><Icon n={tone === 'good' ? 'seal-check' : tone === 'bad' ? 'warning' : 'seal-question'} s={24} />
        <div><b>{t.blocks.length ? (physical(r) ? msg('camion.no_cabe_por_esta_ruta', { que: cap(yours(v)) }) : msg('camion.esta_ruta_tiene_tramos_prohibidos_para', { vehiculo: yours(v) })) : now.length ? msg('camion.hay_restricciones_de_trafico_a_la_hora') : tone === 'good' ? msg('camion.cumple_las_restricciones_registradas') : msg('comun.comprobacion_incompleta')}</b>
          <p>{t.missing.length ? `${msg('camion.sin_datos_de_restricciones_en', { faltan: t.missing.map(countryName).join(', ') })} ` : ''}{t.checked ? msg('camion.restricciones_registradas_en_el', { n: t.checked, fecha: date }) : t.missing.length ? '' : msg('camion.ninguna_restriccion_registrada_en_el', { fecha: date })}{t.sparse && !t.missing.length ? ` ${msg('camion.son_pocas_para_esta_distancia_puede')}` : ''}</p></div></div>
      {t.blocks.map((w) => <Row key={`${w.d}b`} lead={<Icon n="x-circle" s={20} />} title={w.issues.filter((i) => i.hard).map((i) => i.text).join('. ')} sub={msg('camion.en_el_km', { via: w.road || msg('camion.via_sin_nombre'), n: n(Math.round(w.d / 100) / 10) })} />)}
      {now.map((c, i) => <Row key={`c${i}`} lead={<Icon n="clock" s={20} />} title={c.text} sub={c.d === null ? msg('camion.vigente_a_tu_hora_de_salida_o_de') : msg('camion.pasarias_hacia_las', { hora: fmtClock(c.at) })} />)}
      {(t.warnings.length > 0 || later.length > 0) && <button type="button" class="link" aria-expanded={open.value} onClick={() => (open.value = !open.value)}>{open.value ? msg('camion.ocultar_los_avisos') : t.warnings.length + later.length === 1 ? msg('camion.ver_un_aviso') : msg('camion.ver_avisos', { n: t.warnings.length + later.length })}</button>}
      {open.value && t.warnings.map((w) => <Row key={`${w.d}w`} lead={<Icon n="info" s={20} />} title={w.issues.map((i) => i.text).join('. ')} sub={msg('camion.en_el_km', { via: w.road || msg('camion.via_sin_nombre'), n: n(Math.round(w.d / 100) / 10) })} />)}
      {open.value && later.map((c, i) => <Row key={`l${i}`} lead={<Icon n="calendar-blank" s={20} />} title={c.text} sub={c.d === null ? undefined : msg('camion.pasarias_hacia_las_fuera_de_ese', { hora: fmtClock(c.at) })} />)}
      {r.ends?.to && <Row lead={<Icon n="map-pin" s={20} />} title={msg('camion.la_ruta_acaba_a_del_destino', { dist: fmtDist(r.ends.to.m) })} sub={msg('camion.las_calles_que_quedan_no_admiten_tu', { via: r.ends.to.road ? `${msg('camion.en', { via: r.ends.to.road })} ` : '' })} />}
      {r.ends?.from && <Row lead={<Icon n="map-pin" s={20} />} title={msg('camion.la_ruta_empieza_a_de_la_salida', { dist: fmtDist(r.ends.from.m) })} sub={r.ends.from.road ? msg('camion.en_2', { via: r.ends.from.road }) : undefined} />}
      {rimp && <Row lead={<Icon n="warning-diamond" s={20} />} title={msg('camion.por_la_red_de_mercancias_peligrosas', { on: Math.round((rimp.on / (rimp.on + rimp.off)) * 100) })} sub={msg('camion.fuera_de_la_red_solo_se_puede_ir_por', { que: rimp.out.length ? `${msg('camion.fuera_de_ella', { que: rimp.out.map((x) => `${x.road} (${fmtDist(x.m)})`).join(', ') })} ` : '' })} />}
      {!list.length && !cal.length && t.checked === 0 ? null : <p class="fine">{msg('camion.no_sustituye_a_la_senalizacion_ni_a')}</p>}
    </div>
  );
}

/** Metros de la ruta donde se llega tras `s` segundos de conducción. */
function metersAfter(r: Route, s: number): number {
  let a = 0, b = r.line.length;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (timeAt(r, m) < s) a = m; else b = m; }
  return a;
}
const HALT: Record<string, [IconName, string]> = { pausa: ['coffee', msg('camion.pausa')], descanso: ['bed', msg('camion.descanso_diario')], semanal: ['house', msg('camion.descanso_semanal')], entrega: ['package', msg('camion.entrega')], conducir: ['truck', msg('camion.conducir')] };
const HourSel = ({ label, v, max, step = 0.5, onChange }: { label: string; v: number; max: number; step?: number; onChange: (s: number) => void }) => (
  <label class="field"><span>{label}</span><select value={String(v)} onChange={(e) => onChange(+e.currentTarget.value)}>{Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step * 3600).map((s) => <option key={s} value={s}>{s ? fmtDur(s) : msg('camion.nada')}</option>)}</select></label>
);

/** Reparto del viaje en conducción, pausas y descansos, con sitios para parar y lo que cuesta. */
export function TruckHours() {
  const r = plan.value.routes[plan.value.sel], st = truckStore.value, d = st.driver, t = activeTruck.value, spots = useSignal<Record<number, Place[]>>({}), price = useSignal<number | null>(null);
  const set = (p: Partial<typeof d>) => putTruck({ driver: { ...d, ...p } });
  const legs = r ? r.stops.map((s, i) => timeAt(r, s) - (i ? timeAt(r, r.stops[i - 1]) : 0)) : [], p = r ? planDriving(legs, st.work, d) : null, key = p ? p.items.map((x) => `${x.kind}${Math.round(x.drive)}`).join() : '';
  useEffect(() => {
    if (!r || !p) return;
    const c = new AbortController(), prov = provinceAt(r.line.coords[0])?.id;
    if (prov) void stationsIn(prov).then((l) => { const x = l.flatMap((s) => s.prices.diesel ?? []).sort((a, b) => a - b); if (x.length) price.value = x[Math.floor(x.length / 2)]; }).catch(() => {});
    spots.value = {};
    for (const x of p.items.filter((i) => i.kind !== 'conducir' && i.kind !== 'entrega').slice(0, 8)) {
      // Se busca un poco antes de agotar el tiempo: hay que llegar a tiempo de aparcar
      const at = r.line.at(metersAfter(r, Math.max(0, x.drive - 600))).p;
      void closest('truck-parking', at, 25000, 3, c.signal).then((l) => (spots.value = { ...spots.value, [x.drive]: l })).catch(() => {});
    }
    return () => c.abort();
  }, [r?.id, key]);
  if (!r || !p || !t) return <Page title={msg('camion.tiempos_y_costes')}><p class="empty">{msg('camion.calcula_antes_una_ruta_con_un_vehiculo')}</p></Page>;
  const start = Date.now(), c = tripCost({ meters: r.distance, seconds: p.driving + st.work * Math.max(0, legs.length - 1), consumption: t.consumption, price: price.value, hour: st.hour, perKm: st.perKm, tolls: st.tolls });
  const eur = (x: number) => money(x, 'EUR', { min: 2 });
  const item = (x: PlanItem, i: number) => {
    const [ic, name] = HALT[x.kind], l = spots.value[x.drive];
    return (
      <div key={i}>
        <Row lead={<span class="tl-h">{fmtClock(start + x.from * 1000)}</span>} title={<><Icon n={ic} s={18} class="inline-ic" /> {name}: {fmtDur(x.to - x.from)}</>} sub={x.kind === 'conducir' ? msg('camion.hasta_el_km', { dist: fmtDist(metersAfter(r, x.drive + x.to - x.from) - metersAfter(r, x.drive)), km: Math.round(metersAfter(r, x.drive + x.to - x.from) / 1000) }) : x.kind === 'entrega' ? plan.value.stops[x.stop!]?.name : x.why} />
        {l?.map((q) => <Row key={q.id} class="sub" lead={<Icon n="letter-circle-p" s={18} />} title={q.name || msg('camion.aparcamiento')} sub={msg('camion.a_de_ese_punto_vigilado', { dist: fmtDist(dist(q.at, r.line.at(metersAfter(r, Math.max(0, x.drive - 600))).p)), tags: q.tags?.['capacity:hgv'] ? ` · ${msg('camion.plazas', { n: +q.tags['capacity:hgv'] })}` : '', vigilado: q.tags?.supervised === 'yes' })} onClick={() => openPlace(q)} />)}
        {l && !l.length && <p class="fine">{msg('camion.no_hay_aparcamientos_para_camiones')}</p>}
      </div>
    );
  };
  return (
    <Page title={msg('camion.tiempos_y_costes')}>
      {isLight(t) ? <p class="note">{t.kind === 'autocaravana' ? msg('camion.las_autocaravanas_de_uso_particular_no') : msg('camion.en_transporte_internacional_de')}</p> : <p class="note">{msg('camion.ayuda_para_planificar_segun_el')}</p>}
      <div class="trip-sum"><div><b>{fmtDur(p.driving)}</b><small>{msg('camion.al_volante')}</small></div><div><b>{fmtDur(p.total)}</b><small>{msg('camion.en_total')}</small></div><div><b>{fmtClock(start + p.total * 1000)}</b><small>{p.total > 86400 ? msg('camion.dentro_de_dia', { total: Math.floor(p.total / 86400) }) : msg('camion.llegada')}</small></div></div>
      {p.notes.map((x) => <p class="note warn" key={x}>{x}</p>)}
      <h3 class="sec">{msg('camion.plan_saliendo_ahora')}</h3>
      {p.items.map(item)}
      <h3 class="sec">{msg('camion.lo_que_llevas_conducido')}</h3>
      <HourSel label={msg('camion.desde_la_ultima_pausa_de_45_minutos')} v={d.block} max={4.5} onChange={(block) => set({ block })} />
      <HourSel label={msg('camion.hoy')} v={d.day} max={10} onChange={(day) => set({ day })} />
      <HourSel label={msg('camion.desde_que_empezaste_la_jornada_en')} v={d.shift} max={15} onChange={(shift) => set({ shift })} />
      <HourSel label={msg('camion.esta_semana')} v={d.week} max={56} step={1} onChange={(week) => set({ week })} />
      <HourSel label={msg('camion.la_semana_pasada')} v={d.lastWeek} max={56} step={1} onChange={(lastWeek) => set({ lastWeek })} />
      <Choice label={msg('camion.dias_de_10_horas_que_te_quedan_esta')} value={d.extDays} options={[0, 1, 2].map((v) => ({ v, label: msg('camion.de_10_h', { v }) }))} onChange={(extDays) => set({ extDays })} />
      <Choice label={msg('camion.descansos_reducidos_de_9_horas_que_te')} value={d.shortRests} options={[0, 1, 2, 3].map((v) => ({ v, label: msg('camion.de_9_h', { v }) }))} onChange={(shortRests) => set({ shortRests })} />
      <Btn n="arrows-clockwise" label={msg('camion.empiezo_descansado')} class="more" onClick={() => putTruck({ driver: freshDriver() })} />
      {legs.length > 1 && <label class="field"><span>{msg('camion.tiempo_en_cada_entrega')}</span><select value={String(st.work)} onChange={(e) => putTruck({ work: +e.currentTarget.value })}>{[0, 15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m * 60}>{m ? unit(m, 'minute') : msg('camion.no_contar')}</option>)}</select></label>}
      <h3 class="sec">{msg('camion.costes_del_viaje')}</h3>
      <Row lead={<Icon n="gas-pump" s={20} />} title={c.fuel === null ? unit(Math.round(c.liters), 'liter', 0, 'long') : msg('camion.gasoleo', { precio: eur(c.fuel) })} sub={msg('camion.l_a_l_100_km', { litros: Math.round(c.liters), n: n(t.consumption), precio: price.value ? ` ${msg('camion.y_l_mediana_de_hoy_en_la_provincia_de', { precio: money(price.value, 'EUR', { min: 3, max: 3 }) })}` : `. ${msg('camion.no_hay_precio_oficial_en_la_zona_de')}` })} />
      <Num label={msg('camion.conductor_por_hora')} unit="€" step={0.5} v={st.hour} onChange={(hour) => putTruck({ hour })} />
      <Num label={msg('camion.mantenimiento_y_neumaticos_por_km')} unit="€" step={0.01} v={st.perKm} onChange={(perKm) => putTruck({ perKm })} />
      <Num label={msg('camion.peajes_de_este_viaje')} unit="€" step={1} v={st.tolls} onChange={(tolls) => putTruck({ tolls })} />
      <Row lead={<Icon n="receipt" s={20} />} title={msg('camion.total', { precio: eur(c.total) })} sub={msg('camion.por_km_la_ruta_tiene_peajes_no_hay', { precio: eur(c.total / Math.max(1, r.distance / 1000)), peajes: !!(r.tolls.length) })} />
    </Page>
  );
}
