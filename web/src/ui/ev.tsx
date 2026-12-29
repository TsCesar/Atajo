/** Batería en la ruta: con cuánto se llega y dónde cargar. Solo si en Ajustes se ha dicho que el coche es eléctrico. */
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
  if (!p) return <Row lead={<i class="dot"><Icon n="lightning" s={18} /></i>} title="¿Llega la batería?" sub="Di la capacidad de tu coche en Ajustes y verás con cuánto llegas y dónde cargar" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'settings', tab: 'vehiculo' })} />;
  const fresh = p.stops.filter((x) => !charging.has(x.c.id)), put = p.stops.length - fresh.length, wait = p.stops.reduce((t, x) => t + x.minutes, 0) * 60, tone = p.ok ? (fresh.length ? 'doubt' : 'good') : 'bad';
  const head = p.ok
    ? fresh.length ? `Hace falta cargar ${fresh.length === 1 ? 'una vez' : `${fresh.length} veces`}` : `Llegas con un ${pct(p.arrive)} de batería`
    : list.value === undefined ? 'La batería no llega sin cargar' : list.value === null ? 'La batería no llega, y no se han podido consultar los cargadores' : 'No hay cargadores conocidos a tiempo en esta ruta';
  return (
    <div class={`truck-card ev ${tone}`}>
      <div class="truck-h"><Icon n="lightning" s={24} /><div><b>{head}</b>
        <p>{p.ok && p.stops.length > 0 ? `${put ? `${msg('ev.cargas_puestas', { n: put })} ` : ''}${msg('ev.con_carga', { dur: fmtDur(wait), hora: fmtClock(Date.now() + (r.duration + wait) * 1000), pct: pct(p.arrive) })}` : p.ok ? `Saliendo con un ${pct(ev.now)}.` : p.stuck ? `A partir del km ${Math.round(p.stuck / 1000)} no encuentro dónde cargar con lo que quedaría.` : `Saliendo con un ${pct(ev.now)} te quedarías antes de llegar.`}</p></div></div>
      <label class="field range"><span><Rich k="ev.bateria_salir" v={{ pct: pct(ev.now) }} /></span><input type="range" min={5} max={100} step={5} value={ev.now} aria-label="Batería al salir, en porcentaje" onInput={(e) => set({ ev: { ...settings.value.ev, now: +e.currentTarget.value } })} /></label>
      {short && <Spinner label="Buscando cargadores en la ruta" />}
      {p.stops.map((x) => <Row key={x.c.id} lead={<Icon n="charging-station" s={20} />} title={x.c.name} sub={`En el km ${Math.round(x.d / 1000)}${x.c.off > 150 ? `, a ${fmtDist(x.c.off)} de la ruta` : ''} · ${x.c.kw ? `${dec(x.c.kw)} kW` : 'potencia sin confirmar'}${x.c.fits === null && s.evConnector ? ' · conector sin confirmar' : ''}${CLOSED.test(x.c.name) && s.evConnector !== 'tesla' ? ' · comprueba que admite tu marca' : ''}`} end={<span class="ev-n">{pct(x.from)} → {pct(x.to)}<small>unos {x.minutes} min</small></span>} />)}
      {fresh.length > 0 && p.ok && <div class="dl-acts"><Btn n="plus" label={fresh.length === 1 ? 'Añadir la carga a la ruta' : 'Añadir las cargas a la ruta'} kind="main" onClick={() => addCharges(r, fresh)} /></div>}
      <p class="fine">Cálculo orientativo con tu consumo medio y la velocidad de cada tramo. No cuenta cuestas, frío, viento ni si el cargador estará libre: deja margen.</p>
    </div>
  );
}
