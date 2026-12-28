import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { CATEGORIES } from '../api/overpass.ts';
import { stationsIn } from '../api/fuel.ts';
import { provinceAt } from '../api/spain.ts';
import { timeAt } from '../api/routing.ts';
import { countryName } from '../api/world.ts';
import { closest } from '../explore/sights.ts';
import { fmtClock, fmtDist, fmtDur } from '../nav/phrases.ts';
import { back, openCategory, openPlace, plan, push, say } from '../state/app.ts';
import { activeTruck, dropTruck, newTruck, physical, putTruck, saveTruck, truckStore } from '../state/truck.ts';
import { freshDriver, planDriving, tripCost, type PlanItem } from '../truck/hours.ts';
import { KINDS, review, RULES_DATE, speedLimits, yours } from '../truck/profiles.ts';
import { isLight, type Truck, type TruckKind, type TunnelCode } from '../truck/rules.ts';
import type { Place, Route } from '../types.ts';
import { dist } from '../util/geo.ts';
import { Btn, Choice, Icon, Row, Toggle, type IconName } from './kit.tsx';
import { Page } from './panels.tsx';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const n = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',');
export const truckLine = (t: Truck) => `${n(t.height)} m de alto · ${n(t.length)} m · ${n(t.weight)} de ${n(t.mma)} t${t.adr.on ? ' · ADR' : ''}`;
export const VEHICLE_ICON: Record<TruckKind, IconName> = { rigido: 'truck', tractora: 'truck', remolque: 'truck', articulado: 'truck-trailer', trenCarretera: 'truck-trailer', cisterna: 'truck-trailer', furgoneta: 'van', autocaravana: 'van' };

/** Camiones, furgonetas y autocaravanas guardados. */
export function TrucksPage() {
  const st = truckStore.value, add = useSignal(!st.list.length), a = activeTruck.value;
  return (
    <Page title="Vehículos grandes">
      <p class="fine">Con estas medidas las rutas evitan puentes bajos, límites de peso, túneles y calles donde no puedes entrar. Mandan siempre las señales y la normativa.</p>
      {st.list.map((t) => <Row key={t.id} lead={<i class={`dot ${a?.id === t.id ? 'pink' : ''}`}><Icon n={VEHICLE_ICON[t.kind]} s={20} /></i>} title={t.name} sub={truckLine(t)} end={<Btn n="pencil-simple" label={`Cambiar ${t.name}`} hideLabel kind="plain" onClick={(e) => { e.stopPropagation(); push({ id: 'truckedit', truck: t }); }} />} onClick={() => { putTruck({ active: t.id }); say(`Usas ${t.name}`); }} />)}
      {add.value ? (
        <>
          <h3 class="sec">¿Qué llevas?</h3>
          {(Object.keys(KINDS) as TruckKind[]).map((k) => <Row key={k} lead={<i class="dot"><Icon n={VEHICLE_ICON[k]} s={20} /></i>} title={KINDS[k].label} sub={KINDS[k].about} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'truckedit', truck: newTruck(k), fresh: true })} />)}
        </>
      ) : <Btn n="plus" label="Añadir otro vehículo" class="more" onClick={() => (add.value = true)} />}
      <h3 class="sec">Paradas y servicios para camiones</h3>
      {CATEGORIES.filter((c) => c.id.startsWith('truck-') || c.id === 'industrial').map((c) => <Row key={c.id} title={c.label} end={<Icon n="caret-right" s={18} />} onClick={() => void openCategory(c)} />)}
    </Page>
  );
}

function Num({ label, unit, v, step, onChange }: { label: string; unit: string; v: number; step: number; onChange: (v: number) => void }) {
  return <label class="field"><span>{label}</span><span class="unit"><input type="number" inputmode="decimal" step={step} min="0" value={v} onInput={(e) => { const x = parseFloat(e.currentTarget.value.replace(',', '.')); if (Number.isFinite(x)) onChange(x); }} /><small>{unit}</small></span></label>;
}
const TUNNEL: { v: TunnelCode; label: string }[] = [{ v: '', label: 'No lo sé' }, { v: 'B', label: 'B' }, { v: 'C', label: 'C' }, { v: 'D', label: 'D' }, { v: 'E', label: 'E' }];

/** Medidas y carga de un camión, con lo que dice la norma sobre ellas. */
export function TruckEdit({ truck, fresh }: { truck: Truck; fresh?: boolean }) {
  const t = useSignal<Truck>(truck), set = (p: Partial<Truck>) => (t.value = { ...t.value, ...p }), v = t.value, l = review(v), bad = l.some((x) => x.bad), sp = speedLimits(v);
  return (
    <Page title={fresh ? KINDS[v.kind].label : v.name}>
      <label class="field"><span>Nombre</span><input type="text" maxLength={40} value={v.name} onInput={(e) => set({ name: e.currentTarget.value })} /></label>
      <label class="field"><span>Tipo</span><select value={v.kind} onChange={(e) => { const k = e.currentTarget.value as TruckKind; set({ kind: k, trailer: KINDS[k].make.trailer }); }}>{(Object.keys(KINDS) as TruckKind[]).map((k) => <option key={k} value={k}>{KINDS[k].label}</option>)}</select></label>
      <h3 class="sec">Medidas, con la carga puesta</h3>
      <Num label="Altura" unit="m" step={0.05} v={v.height} onChange={(x) => set({ height: x })} />
      <Num label="Anchura" unit="m" step={0.05} v={v.width} onChange={(x) => set({ width: x })} />
      <Num label="Longitud total" unit="m" step={0.1} v={v.length} onChange={(x) => set({ length: x })} />
      <h3 class="sec">Peso</h3>
      <Num label="Masa máxima autorizada del conjunto" unit="t" step={0.5} v={v.mma} onChange={(x) => set({ mma: x })} />
      <Num label="Masa real de este viaje" unit="t" step={0.5} v={v.weight} onChange={(x) => set({ weight: x })} />
      <Num label="Número de ejes" unit="" step={1} v={v.axles} onChange={(x) => set({ axles: Math.round(x) })} />
      <Num label="Eje más cargado" unit="t" step={0.1} v={v.axle} onChange={(x) => set({ axle: x })} />
      {v.kind !== 'autocaravana' && <>
      <h3 class="sec">Mercancía</h3>
      <Toggle on={v.adr.on} label="Mercancías peligrosas (ADR)" sub="Con paneles naranja" onChange={(on) => set({ adr: { ...v.adr, on } })} />
      {v.adr.on && <><Choice label="Código de restricción en túneles" value={v.adr.code} options={TUNNEL} onChange={(code) => set({ adr: { ...v.adr, code: code as TunnelCode } })} /><p class="fine">Es el código de túnel de la carga: está en la carta de porte y en la columna 15 de la tabla A del ADR.</p><Toggle on={v.adr.water} label="Puede contaminar el agua" onChange={(water) => set({ adr: { ...v.adr, water } })} /></>}
      </>}
      <h3 class="sec">Motor</h3>
      {v.euro !== 'cero' && <Choice show label="Combustible" value={v.fuel ?? 'diesel'} options={[{ v: 'diesel', label: 'Diésel' }, { v: 'gasolina', label: 'Gasolina' }, { v: 'gas', label: 'Gas' }, { v: 'hibrido', label: 'Híbrido' }]} onChange={(f) => set({ fuel: f as Truck['fuel'] })} />}
      <label class="field"><span>Norma de emisiones</span><select value={v.euro} onChange={(e) => set({ euro: e.currentTarget.value })}>{[['euro0', 'Anterior a Euro I'], ['euro1', 'Euro I'], ['euro2', 'Euro II'], ['euro3', 'Euro III'], ['euro4', 'Euro IV'], ['euro5', 'Euro V'], ['euro6', 'Euro VI'], ['cero', 'Cero emisiones']].map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select></label>
      <Num label="Consumo cada 100 km" unit="l" step={0.5} v={v.consumption} onChange={(x) => set({ consumption: x })} />
      {l.map((x) => <p key={x.text} class={`note ${x.bad ? 'warn' : ''}`}>{x.text}</p>)}
      <p class="fine">Límites generales en España para este vehículo: {sp.autopista} km/h en autopista y autovía, {sp.convencional} km/h en carretera convencional. Masas y dimensiones: Reglamento General de Vehículos, anexo IX, vigente desde el {RULES_DATE}.</p>
      <div class="dl-acts pad">
        <Btn n="check" label="Guardar" kind="main" disabled={bad} onClick={() => { saveTruck({ ...v, name: v.name.trim() || KINDS[v.kind].label }); putTruck({ active: v.id }); back(); say('Vehículo guardado'); }} />
        {!fresh && <Btn n="trash" label="Borrar" onClick={() => { dropTruck(v.id); back(); say('Vehículo borrado', 'Deshacer', () => saveTruck(truck)); }} />}
      </div>
    </Page>
  );
}

/** Qué se ha comprobado de una ruta de camión y qué hay que vigilar. */
export function TruckCard({ r }: { r: Route }) {
  const t = r.truck, open = useSignal(false), cal = r.cal ?? [], v = activeTruck.value;
  if (!t) return null;
  const rimp = r.rimp, now = cal.filter((c) => c.active), later = cal.filter((c) => !c.active), list = [...t.blocks, ...t.warnings];
  const date = t.data ? ` (datos del ${t.data.split('-').reverse().join('/')})` : '';
  const tone = t.blocks.length || now.length ? 'bad' : t.sparse || t.missing.length ? 'doubt' : 'good';
  return (
    <div class={`truck-card ${tone}`}>
      <div class="truck-h"><Icon n={tone === 'good' ? 'seal-check' : tone === 'bad' ? 'warning' : 'seal-question'} s={24} />
        <div><b>{t.blocks.length ? (physical(r) ? `${cap(yours(v))} no cabe por esta ruta` : `Esta ruta tiene tramos prohibidos para ${yours(v)}`) : now.length ? 'Hay restricciones de tráfico a la hora de paso' : tone === 'good' ? 'Cumple las restricciones registradas' : 'Comprobación incompleta'}</b>
          <p>{t.missing.length ? `Sin datos de restricciones en ${t.missing.map(countryName).join(', ')}. ` : ''}{t.checked ? `${t.checked} restricciones registradas en el recorrido, cruzadas con tu vehículo${date}.` : t.missing.length ? '' : `Ninguna restricción registrada en el recorrido${date}.`}{t.sparse && !t.missing.length ? ' Son pocas para esta distancia: puede haber señales que no estén en los datos.' : ''}</p></div></div>
      {t.blocks.map((w) => <Row key={`${w.d}b`} lead={<Icon n="x-circle" s={20} />} title={w.issues.filter((i) => i.hard).map((i) => i.text).join('. ')} sub={`${w.road || 'Vía sin nombre'} · en el km ${n(Math.round(w.d / 100) / 10)}`} />)}
      {now.map((c, i) => <Row key={`c${i}`} lead={<Icon n="clock" s={20} />} title={c.text} sub={c.d === null ? 'Vigente a tu hora de salida o de llegada' : `Pasarías hacia las ${fmtClock(c.at)}`} />)}
      {(t.warnings.length > 0 || later.length > 0) && <button type="button" class="link" aria-expanded={open.value} onClick={() => (open.value = !open.value)}>{open.value ? 'Ocultar los avisos' : t.warnings.length + later.length === 1 ? 'Ver un aviso' : `Ver ${t.warnings.length + later.length} avisos`}</button>}
      {open.value && t.warnings.map((w) => <Row key={`${w.d}w`} lead={<Icon n="info" s={20} />} title={w.issues.map((i) => i.text).join('. ')} sub={`${w.road || 'Vía sin nombre'} · en el km ${n(Math.round(w.d / 100) / 10)}`} />)}
      {open.value && later.map((c, i) => <Row key={`l${i}`} lead={<Icon n="calendar-blank" s={20} />} title={c.text} sub={c.d === null ? undefined : `Pasarías hacia las ${fmtClock(c.at)}, fuera de ese horario`} />)}
      {r.ends?.to && <Row lead={<Icon n="map-pin" s={20} />} title={`La ruta acaba a ${fmtDist(r.ends.to.m)} del destino`} sub={`${r.ends.to.road ? `En ${r.ends.to.road}. ` : ''}Las calles que quedan no admiten tu vehículo según el mapa. Pregunta por el acceso de mercancías.`} />}
      {r.ends?.from && <Row lead={<Icon n="map-pin" s={20} />} title={`La ruta empieza a ${fmtDist(r.ends.from.m)} de la salida`} sub={r.ends.from.road ? `En ${r.ends.from.road}` : undefined} />}
      {rimp && <Row lead={<Icon n="warning-diamond" s={20} />} title={`${Math.round((rimp.on / (rimp.on + rimp.off)) * 100)} % por la red de mercancías peligrosas`} sub={`${rimp.out.length ? `Fuera de ella: ${rimp.out.map((x) => `${x.road} (${fmtDist(x.m)})`).join(', ')}. ` : ''}Fuera de la red solo se puede ir por el recorrido más corto hasta su entrada o salida más próxima, salvo reparto. Comparado por número de carretera.`} />}
      {!list.length && !cal.length && t.checked === 0 ? null : <p class="fine">No sustituye a la señalización ni a las autorizaciones que necesite tu transporte.</p>}
    </div>
  );
}

/** Metros de la ruta donde se llega tras `s` segundos de conducción. */
function metersAfter(r: Route, s: number): number {
  let a = 0, b = r.line.length;
  for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (timeAt(r, m) < s) a = m; else b = m; }
  return a;
}
const HALT: Record<string, [IconName, string]> = { pausa: ['coffee', 'Pausa'], descanso: ['bed', 'Descanso diario'], semanal: ['house', 'Descanso semanal'], entrega: ['package', 'Entrega'], conducir: ['truck', 'Conducir'] };
const HourSel = ({ label, v, max, step = 0.5, onChange }: { label: string; v: number; max: number; step?: number; onChange: (s: number) => void }) => (
  <label class="field"><span>{label}</span><select value={String(v)} onChange={(e) => onChange(+e.currentTarget.value)}>{Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step * 3600).map((s) => <option key={s} value={s}>{s ? fmtDur(s) : 'Nada'}</option>)}</select></label>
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
  if (!r || !p || !t) return <Page title="Tiempos y costes"><p class="empty">Calcula antes una ruta con un vehículo grande.</p></Page>;
  const start = Date.now(), c = tripCost({ meters: r.distance, seconds: p.driving + st.work * Math.max(0, legs.length - 1), consumption: t.consumption, price: price.value, hour: st.hour, perKm: st.perKm, tolls: st.tolls });
  const eur = (x: number) => `${x.toLocaleString('es-ES', { maximumFractionDigits: 2, minimumFractionDigits: 2 })} €`;
  const item = (x: PlanItem, i: number) => {
    const [ic, name] = HALT[x.kind], l = spots.value[x.drive];
    return (
      <div key={i}>
        <Row lead={<span class="tl-h">{fmtClock(start + x.from * 1000)}</span>} title={<><Icon n={ic} s={18} class="inline-ic" /> {name}: {fmtDur(x.to - x.from)}</>} sub={x.kind === 'conducir' ? `${fmtDist(metersAfter(r, x.drive + x.to - x.from) - metersAfter(r, x.drive))}, hasta el km ${Math.round(metersAfter(r, x.drive + x.to - x.from) / 1000)}` : x.kind === 'entrega' ? plan.value.stops[x.stop!]?.name : x.why} />
        {l?.map((q) => <Row key={q.id} class="sub" lead={<Icon n="letter-circle-p" s={18} />} title={q.name || 'Aparcamiento'} sub={`A ${fmtDist(dist(q.at, r.line.at(metersAfter(r, Math.max(0, x.drive - 600))).p))} de ese punto${q.tags?.['capacity:hgv'] ? ` · ${q.tags['capacity:hgv']} plazas` : ''}${q.tags?.supervised === 'yes' ? ' · vigilado' : ''}`} onClick={() => openPlace(q)} />)}
        {l && !l.length && <p class="fine">No hay aparcamientos para camiones registrados cerca de ese punto.</p>}
      </div>
    );
  };
  return (
    <Page title="Tiempos y costes">
      {isLight(t) ? <p class="note">{t.kind === 'autocaravana' ? 'Las autocaravanas de uso particular no llevan tacógrafo: estos tiempos son una recomendación para descansar.' : 'En transporte internacional de mercancías, las furgonetas de más de 2,5 t también tienen que cumplir estos tiempos desde el 1 de julio de 2026. En los demás casos son una recomendación.'}</p> : <p class="note">Ayuda para planificar según el Reglamento (CE) 561/2006. No es un tacógrafo ni registra tus tiempos: manda el tuyo.</p>}
      <div class="trip-sum"><div><b>{fmtDur(p.driving)}</b><small>al volante</small></div><div><b>{fmtDur(p.total)}</b><small>en total</small></div><div><b>{fmtClock(start + p.total * 1000)}</b><small>{p.total > 86400 ? `dentro de ${Math.floor(p.total / 86400)} ${Math.floor(p.total / 86400) === 1 ? 'día' : 'días'}` : 'llegada'}</small></div></div>
      {p.notes.map((x) => <p class="note warn" key={x}>{x}</p>)}
      <h3 class="sec">Plan saliendo ahora</h3>
      {p.items.map(item)}
      <h3 class="sec">Lo que llevas conducido</h3>
      <HourSel label="Desde la última pausa de 45 minutos" v={d.block} max={4.5} onChange={(block) => set({ block })} />
      <HourSel label="Hoy" v={d.day} max={10} onChange={(day) => set({ day })} />
      <HourSel label="Desde que empezaste la jornada, en total" v={d.shift} max={15} onChange={(shift) => set({ shift })} />
      <HourSel label="Esta semana" v={d.week} max={56} step={1} onChange={(week) => set({ week })} />
      <HourSel label="La semana pasada" v={d.lastWeek} max={56} step={1} onChange={(lastWeek) => set({ lastWeek })} />
      <Choice label="Días de 10 horas que te quedan esta semana" value={d.extDays} options={[0, 1, 2].map((v) => ({ v, label: `${v} de 10 h` }))} onChange={(extDays) => set({ extDays })} />
      <Choice label="Descansos reducidos de 9 horas que te quedan" value={d.shortRests} options={[0, 1, 2, 3].map((v) => ({ v, label: `${v} de 9 h` }))} onChange={(shortRests) => set({ shortRests })} />
      <Btn n="arrows-clockwise" label="Empiezo descansado" class="more" onClick={() => putTruck({ driver: freshDriver() })} />
      {legs.length > 1 && <label class="field"><span>Tiempo en cada entrega</span><select value={String(st.work)} onChange={(e) => putTruck({ work: +e.currentTarget.value })}>{[0, 15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m * 60}>{m ? `${m} min` : 'No contar'}</option>)}</select></label>}
      <h3 class="sec">Costes del viaje</h3>
      <Row lead={<Icon n="gas-pump" s={20} />} title={c.fuel === null ? `${Math.round(c.liters)} litros` : `Gasóleo: ${eur(c.fuel)}`} sub={`${Math.round(c.liters)} l a ${n(t.consumption)} l/100 km${price.value ? ` y ${price.value.toFixed(3).replace('.', ',')} €/l, mediana de hoy en la provincia de salida` : '. No hay precio oficial en la zona de salida'}`} />
      <Num label="Conductor, por hora" unit="€" step={0.5} v={st.hour} onChange={(hour) => putTruck({ hour })} />
      <Num label="Mantenimiento y neumáticos, por km" unit="€" step={0.01} v={st.perKm} onChange={(perKm) => putTruck({ perKm })} />
      <Num label="Peajes de este viaje" unit="€" step={1} v={st.tolls} onChange={(tolls) => putTruck({ tolls })} />
      <Row lead={<Icon n="receipt" s={20} />} title={`Total: ${eur(c.total)}`} sub={`${eur(c.total / Math.max(1, r.distance / 1000))} por km${r.tolls.length ? '. La ruta tiene peajes: no hay tarifas abiertas, escríbelas tú' : ''}`} />
    </Page>
  );
}
