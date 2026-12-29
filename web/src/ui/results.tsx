import { kindName } from '../i18n/kinds.ts';
import { Rich } from './rich.tsx';
import { low, msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { cascade } from './motion.ts';
import { FUELS, fmtPrice } from '../api/fuel.ts';
import { countryName, whereOf } from '../api/world.ts';
import { isProvince, inRegion } from '../atlas/names.ts';
import { view } from '../map/view.ts';
import { fmtClock, fmtDist, fmtDur, fmtN } from '../nav/phrases.ts';
import { CATEGORIES } from '../search/catalog.ts';
import { gazetteer, type Town } from '../search/gazetteer.ts';
import { aheadOf, back, countriesWithPlaces, facetsOf, isHere, me, online, openCategory, openPlace, plan, refilter, resort, results, retry, screen, selectResult, showMore, showWeak, showWho, titleOf, type Scope } from '../state/app.ts';
import { mapMoved } from '../state/nearby.ts';
import { settings } from '../state/settings.ts';
import type { Place } from '../types.ts';
import { filterCount, noFilters } from '../util/facts.ts';
import { dist } from '../util/geo.ts';
import { isWeak, placedBy, recent, stateOf } from '../util/live.ts';
import { FilterButton } from './filters.tsx';
import { Btn, Choice, Icon, PlaceIcon, Row, Sheet, Spinner, type IconName } from './kit.tsx';

/** Dónde se busca, de lo más usado a lo menos. */
const SCOPES: { k: Scope['kind']; label: string; n: IconName }[] = [
  { k: 'near', label: msg('resultados.cerca_de_mi'), n: 'navigation-arrow' },
  { k: 'muni', label: msg('comun.todo_el_municipio'), n: 'buildings' },
  { k: 'region', label: msg('resultados.provincia'), n: 'map-trifold' },
  { k: 'view', label: msg('resultados.zona_visible'), n: 'frame-corners' },
  { k: 'route', label: msg('resultados.en_mi_ruta'), n: 'path' },
  { k: 'dest', label: msg('resultados.alrededor_del_destino'), n: 'flag-checkered' },
];

/** Elegir otro municipio o ciudad (sin red, del nomenclátor de la app) u otro país. */
function OtherPlace({ mode, onTown, onCountry }: { mode: 'town' | 'country'; onTown: (t: Town | string) => void; onCountry: (cc: string) => void }) {
  const q = useSignal(''), towns = useSignal<Town[]>([]), countries = useSignal<{ cc: string; name: string; n: number }[]>([]);
  useEffect(() => { if (mode === 'country') void countriesWithPlaces().then((l) => (countries.value = l)); q.value = ''; towns.value = []; }, [mode]);
  const type = (t: string) => { q.value = t; if (mode === 'town') void gazetteer().then((g) => { if (g && q.value === t) towns.value = g.suggest(t, me(), 6); }); };
  const low = q.value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const list = countries.value.filter((c) => c.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(low)).slice(0, low ? 12 : 60);
  return (
    <div class="other">
      <form class="other-muni" onSubmit={(e) => { e.preventDefault(); if (mode === 'town') { if (towns.value[0]) onTown(towns.value[0]); else if (q.value.trim()) onTown(q.value.trim()); } else if (list[0]) onCountry(list[0].cc); }}>
        <input type="search" enterkeyhint="search" placeholder={mode === 'town' ? msg('resultados.ciudad_o_municipio_de_cualquier_pais') : msg('resultados.pais')} aria-label={mode === 'town' ? msg('resultados.municipio_donde_buscar') : msg('resultados.pais_donde_buscar')} value={q.value} onInput={(e) => type(e.currentTarget.value)} autoFocus />
        <Btn label={msg('resultados.buscar')} kind="main" />
      </form>
      {mode === 'town' && towns.value.map((t) => <Row key={`${t.name}${t.at}`} lead={<Icon n="map-pin-area" s={20} />} title={t.name} sub={countryName(t.cc)} onClick={() => onTown(t)} />)}
      {mode === 'country' && list.map((c) => <Row key={c.cc} lead={<Icon n="globe" s={20} />} title={c.name} onClick={() => onCountry(c.cc)} />)}
    </div>
  );
}


/**
 * Resultados de un tipo de sitio: la misma lista que se ve en el mapa, de más cerca a más lejos. Lo que se elige en una se marca en
 * el otro, y los de los municipios de al lado van con su nombre delante.
 */
export function Results() {
  const r = results.value;
  const other = useSignal<'town' | 'country' | null>(null), box = useRef<HTMLDivElement>(null);
  const sel = r?.sel;
  // Al volver de una ficha o al tocar un marcador, su fila a la vista
  useEffect(() => { if (sel) box.current?.querySelector(`[data-id="${CSS.escape(sel)}"]`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);
  // Los primeros en llegar aparecen seguidos; los que se añaden después, sin más
  const fresh = r?.list.length ? `${r.cat.id}|${r.scope.kind}|${r.at?.join()}` : '';
  useLayoutEffect(() => { if (fresh) cascade(document.querySelectorAll('.app > .sheet .sheet-body .row')); }, [fresh]);
  if (!r) return null;
  const m = me(), f = settings.value.fuel, fl = FUELS.find((x) => x.id === f)!;
  const priced = r.list.some((p) => p.fuel), title = titleOf(r.cat, r.pre), what = low(title);
  const sc = r.scope, land = whereOf(r.at ?? m).cc, n = r.list.length, total = r.all.length;
  const inPlace = (sitio: string) => msg('donde.en', { sitio }), inLand = (sitio: string) => msg('donde.en_region', { sitio });
  const where = sc.kind === 'muni' ? (r.area ? inPlace(r.area) : msg('donde.el_municipio')) : sc.kind === 'region' ? (sc.name ? inLand(r.area ?? sc.name) : inRegion(r.area, r.muni?.cc ?? land)) : sc.kind === 'country' ? inLand(r.area ?? countryName(sc.cc)) : sc.kind === 'view' ? msg('donde.zona_visible') : sc.kind === 'route' ? msg('donde.tu_ruta') : sc.kind === 'dest' ? msg('donde.alrededor_destino') : sc.kind === 'place' ? msg('donde.cerca_de', { sitio: sc.name }) : sc.kind === 'road' ? msg('donde.carretera', { ref: sc.ref }) : r.mine ? msg('donde.cerca_de_ti') : r.here ? msg('donde.en_alrededores', { sitio: r.here.name }) : msg('donde.en_esta_zona');
  // Cuántos son de este municipio y cuántos de los de al lado, si se sabe de todos
  const h = r.here, mine = h ? r.all.filter((p) => isHere(p, h) === true).length : 0, near = h ? r.all.filter((p) => isHere(p, h) === false).length : 0;
  const both = !!h && mine > 0 && near > 0 && sc.kind !== 'region' && sc.kind !== 'country';
  const some = r.more ? msg('resultados.n_mas', { n: fmtN(n) }) : msg('resultados.n', { n });
  const cuantos = n < total ? msg(r.more ? 'resultados.de_mas' : 'resultados.de', { n: fmtN(n), total: fmtN(total) }) : some;
  const count = total ? (priced ? msg('resultados.cuenta_precio', { cuantos, donde: where, combustible: low(fl.label) }) : msg('resultados.cuenta', { cuantos, donde: where })) : r.loading ? msg('resultados.buscando', { donde: where }) : r.error ? msg('resultados.sin_completar') : msg('resultados.nada', { donde: where });
  const pick = (k: Scope['kind']) => { other.value = null; if (k !== 'place' && k !== 'country') void openCategory(r.cat, { kind: k } as Scope, r.pre); };
  // En la búsqueda de un municipio, los de fuera van aparte y detrás; cerca de ti, por distancia y con el nombre del pueblo
  const apart = sc.kind === 'muni' && both && r.who === 'all' && r.sort === 'near', rows = r.list.slice(0, r.shown);
  // En otra ciudad, saber que todas están a 246 km no dice cuál está más a mano: allí se cuenta desde el centro, que es como van ordenadas
  const there = !r.route && r.at && (sc.kind === 'muni' || sc.kind === 'place') && (!m || dist(m, r.at) > 30000) ? r.at : null;
  const row = (p: Place) => <ResultRow key={p.id} p={p} at={m} from={there} of={sc.kind === 'muni' ? msg('resultados.del_centro') : undefined} on={p.id === sel} town={h && !apart && isHere(p, h) === false ? p.town ?? p.tags?.['addr:city'] : undefined} onClick={() => { selectResult(p.id); openPlace(p); }} />;
  const inside = apart ? rows.filter((p) => isHere(p, h!) !== false) : rows, outside = apart ? rows.filter((p) => isHere(p, h!) === false) : [];
  return (
    <Sheet
      id={'res' + r.cat.id}
      start={1}
      half={0.46}
      head={
        <div class="place">
          <div class="place-top">
            <div>
              <h1>{title}</h1>
              <p class="place-kind" aria-live="polite">{count}</p>
            </div>
            {total > 0 && <FilterButton />}
            <Btn n="x" label={msg('comun.cerrar')} hideLabel onClick={back} />
          </div>
          {!!r.pre?.others?.length && (
            <div class="senses">
              <span>{msg('resultados.o_buscabas')}</span>
              {r.pre.others.map((o) => {
                const c = CATEGORIES.find((x) => x.id === o.category);
                // Al cambiar, lo que se veía queda como la otra posibilidad
                return c && <button type="button" key={o.category + o.cuisine} onClick={() => void openCategory(c, r.scope, { ...r.pre, cuisine: o.cuisine, others: [{ category: r.cat.id, ...(r.pre?.cuisine ? { cuisine: r.pre.cuisine } : {}) }, ...r.pre!.others!.filter((x) => x !== o)] })}><PlaceIcon n={c.icon} s={16} />{titleOf(c, { cuisine: o.cuisine })}</button>;
              })}
            </div>
          )}
          <div class="scopes" role="tablist" aria-label={msg('resultados.donde_buscar')}>
            {SCOPES.filter((x) => (x.k !== 'route' || r.route || sc.kind === 'route' || plan.value.routes.length) && (x.k !== 'dest' || plan.value.stops.length)).map((x) => (
              <button type="button" role="tab" aria-selected={sc.kind === x.k && !('name' in sc && sc.name)} class={sc.kind === x.k && !('name' in sc && sc.name) ? 'on' : ''} key={x.k} onClick={() => pick(x.k)}>
                <Icon n={x.n} s={16} />
                {x.k === 'region' && !isProvince(land) ? msg('resultados.region') : x.label}
              </button>
            ))}
            <button type="button" role="tab" aria-selected={sc.kind === 'place' || ('name' in sc && !!sc.name)} class={other.value === 'town' || ('name' in sc && sc.name) ? 'on' : ''} onClick={() => (other.value = other.value === 'town' ? null : 'town')}>
              <Icon n="map-pin-area" s={16} />
              {'name' in sc && sc.name && sc.kind !== 'place' ? r.area ?? sc.name : msg('resultados.otro_municipio')}
            </button>
            <button type="button" role="tab" aria-selected={sc.kind === 'country'} class={other.value === 'country' || sc.kind === 'country' ? 'on' : ''} onClick={() => (other.value = other.value === 'country' ? null : 'country')}>
              <Icon n="globe" s={16} />
              {sc.kind === 'country' ? countryName(sc.cc) : msg('resultados.otro_pais')}
            </button>
          </div>
          {both && (
            <div class="who" role="radiogroup" aria-label={msg('resultados.de_que_municipio')}>
              {([['all', msg('resultados.todos'), total], ['here', h!.name, mine], ['other', msg('resultados.otros_municipios'), near]] as const).map(([k, t, c]) => (
                <button type="button" key={k} role="radio" aria-checked={r.who === k} class={r.who === k ? 'on' : ''} onClick={() => showWho(k)}>{t} <b>{fmtN(c)}</b></button>
              ))}
            </div>
          )}
          {priced && <div class="acts"><Choice label={msg('resultados.orden')} value={r.sort} options={[{ v: 'near', label: msg('resultados.mas_cerca') }, { v: 'cheap', label: msg('resultados.mas_baratas') }]} onChange={(v) => resort(v as 'near' | 'cheap')} /></div>}
        </div>
      }
    >
      <div ref={box}>
        {other.value && <OtherPlace mode={other.value} onTown={(t) => { other.value = null; void openCategory(r.cat, typeof t === 'string' ? { kind: 'muni', name: t } : { kind: 'muni', name: t.name, cc: t.cc, at: t.at }, r.pre); }} onCountry={(cc) => { other.value = null; void openCategory(r.cat, { kind: 'country', cc }, r.pre); }} />}
        {!online.value && total > 0 && <p class="s-note"><Icon n="wifi-slash" s={16} />{msg('comun.mostrando_resultados_disponibles_sin')}</p>}
        {r.loading && !total && <Spinner label={msg('comun.buscando_establecimientos_cercanos')} />}
        {r.error && <div class="hint retry"><p>{r.error}</p><Btn n="arrows-clockwise" label={msg('comun.reintentar')} kind="main" onClick={retry} /></div>}
        {!r.loading && !r.error && !total && (
          <div class="hint">
            <p>{r.route ? msg('resultados.no_ruta', { que: what, dist: fmtDist(150000) }) : sc.kind === 'muni' ? <Rich k={r.area ? 'resultados.no_municipio' : 'resultados.no_municipio_sin'} v={{ que: what, sitio: r.area }} /> : msg('resultados.no_donde', { que: what, donde: where })}</p>
            {sc.kind === 'muni' && <Btn n="map-trifold" label={msg(isProvince(land) ? 'resultados.buscar_provincia' : 'resultados.buscar_region')} onClick={() => openCategory(r.cat, { kind: 'region' }, r.pre)} />}
            {(sc.kind === 'view' || sc.kind === 'region') && <Btn n="navigation-arrow" label={msg('resultados.buscar_cerca')} onClick={() => openCategory(r.cat, { kind: 'near' }, r.pre)} />}
          </div>
        )}
        {!r.loading && !r.error && total > 0 && !n && filterCount(r.filters) > 0 && (
          <div class="hint"><p>{r.unsure ? msg('resultados.ninguno_consta_como_abierto_ahora') : msg('comun.ningun_sitio_cumple_los_filtros')}</p><Btn label={msg('resultados.quitar_filtros')} onClick={() => refilter(noFilters())} /></div>
        )}
        {inside.map(row)}
        {outside.length > 0 && <h2 class="s-land">{msg('resultados.en_municipios_cercanos')}</h2>}
        {outside.map(row)}
        {r.unsure > 0 && <Row class="sub" lead={<Icon n="clock" s={20} />} title={r.unsure === 1 ? msg('resultados.de_otro_no_se_conoce_el_horario') : msg('resultados.de_otros_no_se_conoce_el_horario', { n: fmtN(r.unsure) })} sub={msg('resultados.toca_para_verlos_tambien_llama_antes')} onClick={() => refilter({ ...r.filters, unsure: true })} />}
        {r.loading && total > 0 && <Spinner label={h && sc.kind !== 'route' ? msg('resultados.buscando_mas_en', { nombre: h.name }) : msg('comun.buscando_mas_lugares')} />}
        {!r.loading && (n > r.shown ? <Btn class="more" label={msg('resultados.mostrar_mas_o_mas', { n: fmtN(n - r.shown), resto: !!(r.more) })} onClick={() => void showMore()} /> : r.more && total > 0 && <Btn class="more" n="magnifying-glass" label={msg('resultados.buscar_mas_lejos')} onClick={() => void showMore()} />)}
        {!r.loading && r.weak.length > 0 && (
          <Row class="sub" lead={<Icon n="seal-question" s={20} />} title={r.weak.length === 1 ? msg('resultados.ver_uno_sin_confirmar') : msg('resultados.ver_sin_confirmar', { floja: r.weak.length })} sub={msg('resultados.los_da_una_sola_fuente_puede_que_ya_no')} onClick={showWeak} />
        )}
        {!r.loading && r.notes.map((x) => <p class="hint small" key={x}>{x}</p>)}
        {!r.loading && !r.route && total > 0 && (m || there) && <p class="s-foot">{there ? msg('resultados.recta_desde', { sitio: sc.kind === 'place' ? sc.name : r.area ? msg('resultados.centro_de', { sitio: r.area }) : msg('resultados.centro') }) : msg('resultados.recta')} {msg('resultados.carretera')}</p>}
      </div>
    </Sheet>
  );
}

export const ResultRow = ({ p, at, from, of, on, town, onClick }: { p: Place; at: [number, number] | null; /** el centro de otra ciudad, si se cuenta desde allí */ from?: [number, number] | null; of?: string; /** elegido */ on?: boolean; /** de otro municipio: su nombre */ town?: string; onClick: () => void }) => {
  const price = p.fuel?.prices[settings.value.fuel], ahead = aheadOf(p);
  const x = facetsOf(p, at ?? p.at, ahead !== undefined), st = p.live ? stateOf(p.live, undefined, isWeak(p)) : null;
  const route = x.arrive !== undefined ? `${x.detour ? msg('resultados.llegas_desvio', { hora: fmtClock(x.arrive), dur: fmtDur(x.detour) }) : msg('resultados.llegas', { hora: fmtClock(x.arrive) })} ` : '';
  return (
    <Row
      id={p.id}
      class={on ? 'sel' : ''}
      lead={<i class="dot"><PlaceIcon n={p.icon} /></i>}
      title={p.name}
      sub={<>{st && st.tone !== 'ok' && st.short ? <em class="no">{st.short} </em> : x.open !== null && <em class={x.open ? 'yes' : 'no'}>{msg(x.open ? 'horas.abierto' : 'horas.cerrado')} </em>}{p.live && recent(p.live) && <em class="yes">{msg('resultados.nuevo')} </em>}{town && <em class="town">{town} </em>}{route}{[p.local, (town && p.address === town ? '' : p.address) || kindName(p.kind), placedBy(p)?.short].filter(Boolean).join(', ')}</>}
      end={<>{price && <b class="price">{fmtPrice(price)}</b>}<span>{ahead !== undefined ? msg('resultados.en', { dist: fmtDist(ahead) }) : from ? fmtDist(dist(from, p.at)) : at ? fmtDist(dist(at, p.at)) : ''}</span>{from && of && ahead === undefined && <small>{of}</small>}</>}
      onClick={onClick}
    />
  );
};

/** «Buscar aquí»: aparece sobre el mapa al moverlo con los resultados puestos. */
export function HereButton() {
  const r = results.value;
  if (!r || r.route || !mapMoved.value || screen.value.id !== 'results' || !view.map) return null;
  return <button type="button" class="here-btn" onClick={() => void openCategory(r.cat, { kind: 'view' }, r.pre)}><Icon n="magnifying-glass" s={18} />{msg('resultados.buscar_aqui')}</button>;
}
