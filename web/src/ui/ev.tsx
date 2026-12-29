/** Batería en la ruta: con cuánto se llega y dónde cargar. Solo si en Ajustes se ha dicho que el coche es eléctrico. */
import { unit } from '../i18n/units.ts';
import { Rich } from './rich.tsx';
import { dec, msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect, useMemo } from 'preact/hooks';
import type { Charger } from '../nav/ev.ts';
import { fmtClock, fmtDist, fmtDur } from '../nav/phrases.ts';
import { plan, push } from '../state/app.ts';
import { addCharges, chargersOn, charging, evPlanOf } from '../state/ev.ts';
import { set, settings } from '../state/settings.ts';
import type { Route } from '../types.ts';
import { Btn, Icon, Row, Spinner } from './kit.tsx';

/** Redes que en algunos sitios solo cargan los coches de su marca, aunque el conector sea el mismo: los datos no dicen en cuáles. */
const CLOSED = /supercharger|\btesla\b/i;
const pct = (x: number) => `${Math.max(0, Math.round(x))} %`;
export function EvCard({ r }: { r: Route }) {
  const s = settings.value, ev = s.ev, list = useSignal<Charger[] | null | undefined>(undefined), stops = plan.value.stops;
  const p = useMemo(() => (ev.kwh ? evPlanOf(r, stops, list.value ?? []) : null), [r.id, list.value, JSON.stringify(ev), s.evConnector, stops]);
  // Solo se buscan cargadores si la batería no llega
  const short = !!p && !p.ok && list.value === undefined;
  useEffect(() => { list.value = undefined; }, [r.id, s.evConnector]);
  useEffect(() => {
    if (!short) return;
    const c = new AbortController();
    void chargersOn(r, c.signal).then((l) => { if (!c.signal.aborted) list.value = l; });
    return () => c.abort();
  }, [short, r.id]);
  if (!p) return <Row lead={<i class="dot"><Icon n="lightning" s={18} /></i>} title={msg('ev.llega_la_bateria')} sub={msg('ev.di_la_capacidad_de_tu_coche_en_ajustes')} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'settings', tab: 'vehiculo' })} />;
  const fresh = p.stops.filter((x) => !charging.has(x.c.id)), put = p.stops.length - fresh.length, wait = p.stops.reduce((t, x) => t + x.minutes, 0) * 60, tone = p.ok ? (fresh.length ? 'doubt' : 'good') : 'bad';
  const head = p.ok
    ? fresh.length ? msg('ev.hace_falta_cargar', { x: fresh.length === 1 ? msg('ev.una_vez') : `${fresh.length} veces` }) : msg('ev.llegas_con_un_de_bateria', { pct: pct(p.arrive) })
    : list.value === undefined ? msg('ev.la_bateria_no_llega_sin_cargar') : list.value === null ? msg('ev.la_bateria_no_llega_y_no_se_han_podido') : msg('ev.no_hay_cargadores_conocidos_a_tiempo');
  return (
    <div class={`truck-card ev ${tone}`}>
      <div class="truck-h"><Icon n="lightning" s={24} /><div><b>{head}</b>
        <p>{p.ok && p.stops.length > 0 ? `${put ? `${msg('ev.cargas_puestas', { n: put })} ` : ''}${msg('ev.con_carga', { dur: fmtDur(wait), hora: fmtClock(Date.now() + (r.duration + wait) * 1000), pct: pct(p.arrive) })}` : p.ok ? msg('ev.saliendo_con_un', { pct: pct(ev.now) }) : p.stuck ? msg('ev.a_partir_del_km_no_encuentro_donde', { km: Math.round(p.stuck / 1000) }) : msg('ev.saliendo_con_un_te_quedarias_antes_de', { pct: pct(ev.now) })}</p></div></div>
      <label class="field range"><span><Rich k="ev.bateria_salir" v={{ pct: pct(ev.now) }} /></span><input type="range" min={5} max={100} step={5} value={ev.now} aria-label={msg('ev.bateria_al_salir_en_porcentaje')} onInput={(e) => set({ ev: { ...settings.value.ev, now: +e.currentTarget.value } })} /></label>
      {short && <Spinner label={msg('ev.buscando_cargadores_en_la_ruta')} />}
      {p.stops.map((x) => <Row key={x.c.id} lead={<Icon n="charging-station" s={20} />} title={x.c.name} sub={msg('ev.en_el_km_conector_sin_confirmar', { d: Math.round(x.d / 1000), dist: x.c.off > 150 ? `, ${msg('ev.a_de_la_ruta', { dist: fmtDist(x.c.off) })}` : '', valor: x.c.kw ? `${dec(x.c.kw)} kW` : msg('ev.potencia_sin_confirmar'), sinConector: !!(x.c.fits === null && s.evConnector), comprueba: !!(CLOSED.test(x.c.name) && s.evConnector !== 'tesla') })} end={<span class="ev-n">{pct(x.from)} → {pct(x.to)}<small>{msg('descarga.unos', { dur: unit(x.minutes, 'minute') })}</small></span>} />)}
      {fresh.length > 0 && p.ok && <div class="dl-acts"><Btn n="plus" label={msg('ev.anadir_la_carga_a_la_ruta', { nuevas: fresh.length })} kind="main" onClick={() => addCharges(r, fresh)} /></div>}
      <p class="fine">{msg('ev.calculo_orientativo_con_tu_consumo')}</p>
    </div>
  );
}
