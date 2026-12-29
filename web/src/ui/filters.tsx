import { unit } from '../i18n/units.ts';
import { msg } from '../i18n/index.ts';
import { signal } from '@preact/signals';
import { fmtPrice } from '../api/fuel.ts';
import { fmtClock, fmtDist } from '../nav/phrases.ts';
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
  return <span class="f-btn"><Btn n="sliders-horizontal" label={n ? msg('filtros.filtros', { n }) : msg('filtros.filtros_2')} hideLabel onClick={() => (panel.value = true)} />{n > 0 && <b aria-hidden="true">{n}</b>}</span>;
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
    <Modal title={msg('filtros.filtros_2')} onClose={onClose}>
      <p class="fine">{msg('filtros.de_sitio_lo_que_no_se_sabe_horario', { n: fmtN(r.list.length), n2: fmtN(r.all.length), n3: r.all.length })}</p>
      <Toggle on={f.open} label={msg('filtros.abierto_ahora')} sub={msg('filtros.solo_los_que_tienen_horario_y_esta')} onChange={(v) => set({ open: v })} />
      {/^(?:vet|dentist|clinic|pharmacy|optician)$/.test(cat) && <Toggle on={f.urgent} label={msg('filtros.atiende_urgencias')} sub={msg('filtros.lo_dice_su_ficha_o_su_nombre_o_abre')} onChange={(v) => set({ urgent: v })} />}
      {/^(?:fuel|pharmacy|market|gym|parking|charge|locksmith|tow|laundry)$/.test(cat) && <Toggle on={f.allday} label={msg('filtros.abierto_las_24_horas')} onChange={(v) => set({ allday: v })} />}
      {cat === 'hotel' && <Toggle on={f.simple} label={msg('filtros.alojamientos_sencillos')} sub={msg('filtros.hostales_pensiones_albergues_y_hoteles')} onChange={(v) => set({ simple: v })} />}
      {/^(?:food|bar|cafe|fastfood)$/.test(cat) && OFFERS.filter((o) => f.offers.includes(o.id) || r.all.some((p) => o.has(p.tags ?? {}))).map((o) => (
        <Toggle key={o.id} on={f.offers.includes(o.id)} label={o.label} onChange={(v) => set({ offers: v ? [...f.offers, o.id] : f.offers.filter((x) => x !== o.id) })} />
      ))}
      <Toggle on={f.access} label={msg('comun.accesible_en_silla_de_ruedas')} onChange={(v) => set({ access: v })} />
      <p class="flabel">{r.route ? msg('filtros.por_delante_como_mucho') : msg('filtros.distancia_como_mucho')}</p>
      <Choice label={r.route ? msg('filtros.por_delante_como_mucho') : msg('filtros.distancia_como_mucho')} value={f.maxKm} options={[{ v: 0, label: msg('filtros.cualquiera') }, ...(r.route ? [10, 30, 60] : [1, 5, 15]).map((v) => ({ v, label: fmtDist(v * 1000) }))]} onChange={(v) => set({ maxKm: v })} />
      {r.route && <p class="flabel">{msg('filtros.desvio_como_mucho')}</p>}
      {r.route && <Choice label={msg('filtros.desvio_como_mucho')} value={f.maxDetour} options={[{ v: 0, label: msg('filtros.cualquiera') }, ...[2, 5, 10].map((v) => ({ v, label: unit(v, 'minute') }))]} onChange={(v) => set({ maxDetour: v })} />}
      {r.route && <p class="flabel">{msg('filtros.llegar_antes_de')}</p>}
      {r.route && <Choice label={msg('filtros.llegar_antes_de')} value={f.before} options={[{ v: 0, label: msg('filtros.cuando_sea') }, ...soon.map((v) => ({ v, label: fmtClock(v) }))]} onChange={(v) => set({ before: v })} />}
      {fuel && cuts.length > 0 && <p class="flabel">{msg('filtros.precio_de_gasoleo_como_mucho', { gasoleo: s.fuel === 'diesel' })}</p>}
      {fuel && cuts.length > 0 && <Choice label={msg('filtros.precio_como_mucho')} value={f.maxPrice} options={[{ v: 0, label: msg('filtros.cualquiera') }, ...cuts.map((v) => ({ v, label: fmtPrice(v) }))]} onChange={(v) => set({ maxPrice: v })} />}
      {charge && (
        <>
          <Toggle
            on={f.connector}
            label={msg('filtros.con_el_conector_de_tu_coche')}
            sub={s.evConnector ? CONNECTORS.find((c) => c.id === s.evConnector)!.label : msg('filtros.elige_el_conector_en_ajustes_vehiculo')}
            onChange={(v) => s.evConnector && set({ connector: v })}
          />
          <p class="flabel">{msg('filtros.potencia_minima')}</p>
          <Choice label={msg('filtros.potencia_minima')} value={f.minKw} options={[{ v: 0, label: msg('filtros.cualquiera') }, ...[22, 50, 150].map((v) => ({ v, label: `${v} kW` }))]} onChange={(v) => set({ minKw: v })} />
        </>
      )}
      {services && (
        <>
          <h3 class="sec">{msg('filtros.servicios')}</h3>
          {svc('wc', msg('filtros.aseos'))}
          {svc('shop', msg('filtros.tienda'))}
          {svc('food', msg('filtros.restaurante_o_cafeteria'))}
          {svc('charge', msg('filtros.recarga_electrica'))}
        </>
      )}
      <div class="dl-acts pad">
        <Btn label={msg('filtros.quitar_filtros')} onClick={() => refilter(noFilters())} />
        <Btn label={msg('filtros.ver', { n: r.list.length })} kind="main" onClick={onClose} />
      </div>
    </Modal>
  );
}
