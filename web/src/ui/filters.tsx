import { signal } from '@preact/signals';
import { fmtPrice } from '../api/fuel.ts';
import { fmtClock } from '../nav/phrases.ts';
import { refilter, results } from '../state/app.ts';
import { settings } from '../state/settings.ts';
import { CONNECTORS, filterCount, noFilters, OFFERS, type Filters } from '../util/facts.ts';
import { fmtN } from '../nav/phrases.ts';
import { Btn, Choice, Modal, Toggle } from './kit.tsx';

/** El panel se pinta encima de todo (fuera de la hoja de resultados, que puede estar a media altura). */
const panel = signal(false);

/** Botón «Filtros (n)» de la lista de resultados. */
export function FilterButton() {
  const r = results.value;
  if (!r) return null;
  const n = filterCount(r.filters);
  return <span class="f-btn"><Btn n="sliders-horizontal" label={n ? `Filtros (${n})` : 'Filtros'} hideLabel onClick={() => (panel.value = true)} />{n > 0 && <b aria-hidden="true">{n}</b>}</span>;
}

/** Capa del panel de filtros (en la raíz de la app). */
export function FilterLayer() {
  if (!panel.value || !results.value) return null;
  return <FilterPanel onClose={() => (panel.value = false)} />;
}

function FilterPanel({ onClose }: { onClose: () => void }) {
  const r = results.value!;
  const f = r.filters, set = (p: Partial<Filters>) => refilter({ ...f, ...p });
  const cat = r.cat.id, s = settings.value;
  const fuel = r.all.some((p) => p.fuel);
  const charge = cat === 'charge';
  const services = cat === 'fuel' || cat === 'services';
  // Precios de lo encontrado: los cortes salen de los datos (la cuarta parte más barata, la mitad)
  const prices = r.all.flatMap((p) => p.fuel?.prices[s.fuel] ?? []).sort((a, b) => a - b);
  const cuts = [...new Set([0.25, 0.5].map((q) => prices[Math.floor((prices.length - 1) * q)]).filter(Boolean))];
  const now = Date.now(), soon = [30, 60, 120].map((m) => Math.round((now + m * 60e3) / 300e3) * 300e3);
  const svc = (k: Filters['services'][number], label: string) => (
    <Toggle on={f.services.includes(k)} label={label} onChange={(v) => set({ services: v ? [...f.services, k] : f.services.filter((x) => x !== k) })} />
  );
  return (
    <Modal title="Filtros" onClose={onClose}>
      <p class="fine">{fmtN(r.list.length)} de {fmtN(r.all.length)} {r.all.length === 1 ? 'sitio' : 'sitios'}. Lo que no se sabe (horario, accesos, conectores) no cuenta como cumplido.</p>
      <Toggle on={f.open} label="Abierto ahora" sub="Solo los que tienen horario y está abierto" onChange={(v) => set({ open: v })} />
      {/^(?:vet|dentist|clinic|pharmacy|optician)$/.test(cat) && <Toggle on={f.urgent} label="Atiende urgencias" sub="Lo dice su ficha o su nombre, o abre las 24 horas" onChange={(v) => set({ urgent: v })} />}
      {/^(?:fuel|pharmacy|market|gym|parking|charge|locksmith|tow|laundry)$/.test(cat) && <Toggle on={f.allday} label="Abierto las 24 horas" onChange={(v) => set({ allday: v })} />}
      {cat === 'hotel' && <Toggle on={f.simple} label="Alojamientos sencillos" sub="Hostales, pensiones, albergues y hoteles de una o dos estrellas. No hay precios abiertos" onChange={(v) => set({ simple: v })} />}
      {/^(?:food|bar|cafe|fastfood)$/.test(cat) && OFFERS.filter((o) => f.offers.includes(o.id) || r.all.some((p) => o.has(p.tags ?? {}))).map((o) => (
        <Toggle key={o.id} on={f.offers.includes(o.id)} label={o.label} onChange={(v) => set({ offers: v ? [...f.offers, o.id] : f.offers.filter((x) => x !== o.id) })} />
      ))}
      <Toggle on={f.access} label="Accesible en silla de ruedas" onChange={(v) => set({ access: v })} />
      <p class="flabel">{r.route ? 'Por delante, como mucho' : 'Distancia, como mucho'}</p>
      <Choice label={r.route ? 'Por delante, como mucho' : 'Distancia, como mucho'} value={f.maxKm} options={[{ v: 0, label: 'Cualquiera' }, ...(r.route ? [10, 30, 60] : [1, 5, 15]).map((v) => ({ v, label: `${v} km` }))]} onChange={(v) => set({ maxKm: v })} />
      {r.route && <p class="flabel">Desvío, como mucho</p>}
      {r.route && <Choice label="Desvío, como mucho" value={f.maxDetour} options={[{ v: 0, label: 'Cualquiera' }, ...[2, 5, 10].map((v) => ({ v, label: `${v} min` }))]} onChange={(v) => set({ maxDetour: v })} />}
      {r.route && <p class="flabel">Llegar antes de</p>}
      {r.route && <Choice label="Llegar antes de" value={f.before} options={[{ v: 0, label: 'Cuando sea' }, ...soon.map((v) => ({ v, label: fmtClock(v) }))]} onChange={(v) => set({ before: v })} />}
      {fuel && cuts.length > 0 && <p class="flabel">Precio de {s.fuel === 'diesel' ? 'gasóleo' : 'tu combustible'}, como mucho</p>}
      {fuel && cuts.length > 0 && <Choice label="Precio, como mucho" value={f.maxPrice} options={[{ v: 0, label: 'Cualquiera' }, ...cuts.map((v) => ({ v, label: fmtPrice(v) }))]} onChange={(v) => set({ maxPrice: v })} />}
      {charge && (
        <>
          <Toggle
            on={f.connector}
            label="Con el conector de tu coche"
            sub={s.evConnector ? CONNECTORS.find((c) => c.id === s.evConnector)!.label : 'Elige el conector en Ajustes › Vehículo'}
            onChange={(v) => s.evConnector && set({ connector: v })}
          />
          <p class="flabel">Potencia mínima</p>
          <Choice label="Potencia mínima" value={f.minKw} options={[{ v: 0, label: 'Cualquiera' }, ...[22, 50, 150].map((v) => ({ v, label: `${v} kW` }))]} onChange={(v) => set({ minKw: v })} />
        </>
      )}
      {services && (
        <>
          <h3 class="sec">Servicios</h3>
          {svc('wc', 'Aseos')}
          {svc('shop', 'Tienda')}
          {svc('food', 'Restaurante o cafetería')}
          {svc('charge', 'Recarga eléctrica')}
        </>
      )}
      <div class="dl-acts pad">
        <Btn label="Quitar filtros" onClick={() => refilter(noFilters())} />
        <Btn label={`Ver ${r.list.length}`} kind="main" onClick={onClose} />
      </div>
    </Modal>
  );
}
