import { Rich } from './rich.tsx';
import { low, msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { cascade } from './motion.ts';
import { FUELS, fmtPrice } from '../api/fuel.ts';
import { countryName, whereOf } from '../api/world.ts';
import { isProvince, regionName } from '../atlas/names.ts';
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
  { k: 'near', label: 'Cerca de mí', n: 'navigation-arrow' },
  { k: 'muni', label: 'Todo el municipio', n: 'buildings' },
  { k: 'region', label: 'Provincia', n: 'map-trifold' },
  { k: 'view', label: 'Zona visible', n: 'frame-corners' },
  { k: 'route', label: 'En mi ruta', n: 'path' },
  { k: 'dest', label: 'Alrededor del destino', n: 'flag-checkered' },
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
        <input type="search" enterkeyhint="search" placeholder={mode === 'town' ? 'Ciudad o municipio de cualquier país' : 'País'} aria-label={mode === 'town' ? 'Municipio donde buscar' : 'País donde buscar'} value={q.value} onInput={(e) => type(e.currentTarget.value)} autoFocus />
        <Btn label="Buscar" kind="main" />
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
  const inPlace = (sitio: string) => msg('donde.en', { sitio });
  const where = sc.kind === 'muni' ? (r.area ? inPlace(r.area) : msg('donde.el_municipio')) : sc.kind === 'region' ? inPlace(sc.name ? r.area ?? sc.name : regionName(r.area, r.muni?.cc ?? land)) : sc.kind === 'country' ? inPlace(r.area ?? countryName(sc.cc)) : sc.kind === 'view' ? msg('donde.zona_visible') : sc.kind === 'route' ? msg('donde.tu_ruta') : sc.kind === 'dest' ? msg('donde.alrededor_destino') : sc.kind === 'place' ? msg('donde.cerca_de', { sitio: sc.name }) : sc.kind === 'road' ? msg('donde.carretera', { ref: sc.ref }) : r.mine ? msg('donde.cerca_de_ti') : r.here ? msg('donde.en_alrededores', { sitio: r.here.name }) : msg('donde.en_esta_zona');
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
  const row = (p: Place) => <ResultRow key={p.id} p={p} at={m} from={there} of={sc.kind === 'muni' ? 'del centro' : undefined} on={p.id === sel} town={h && !apart && isHere(p, h) === false ? p.town ?? p.tags?.['addr:city'] : undefined} onClick={() => { selectResult(p.id); openPlace(p); }} />;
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
            <Btn n="x" label="Cerrar" hideLabel onClick={back} />
          </div>
          {!!r.pre?.others?.length && (
            <div class="senses">
              <span>¿O buscabas?</span>
              {r.pre.others.map((o) => {
                const c = CATEGORIES.find((x) => x.id === o.category);
                // Al cambiar, lo que se veía queda como la otra posibilidad
                return c && <button type="button" key={o.category + o.cuisine} onClick={() => void openCategory(c, r.scope, { ...r.pre, cuisine: o.cuisine, others: [{ category: r.cat.id, ...(r.pre?.cuisine ? { cuisine: r.pre.cuisine } : {}) }, ...r.pre!.others!.filter((x) => x !== o)] })}><PlaceIcon n={c.icon} s={16} />{titleOf(c, { cuisine: o.cuisine })}</button>;
              })}
            </div>
          )}
          <div class="scopes" role="tablist" aria-label="Dónde buscar">
            {SCOPES.filter((x) => (x.k !== 'route' || r.route || sc.kind === 'route' || plan.value.routes.length) && (x.k !== 'dest' || plan.value.stops.length)).map((x) => (
              <button type="button" role="tab" aria-selected={sc.kind === x.k && !('name' in sc && sc.name)} class={sc.kind === x.k && !('name' in sc && sc.name) ? 'on' : ''} key={x.k} onClick={() => pick(x.k)}>
                <Icon n={x.n} s={16} />
                {x.k === 'region' && !isProvince(land) ? msg('resultados.region') : x.label}
              </button>
            ))}
            <button type="button" role="tab" aria-selected={sc.kind === 'place' || ('name' in sc && !!sc.name)} class={other.value === 'town' || ('name' in sc && sc.name) ? 'on' : ''} onClick={() => (other.value = other.value === 'town' ? null : 'town')}>
              <Icon n="map-pin-area" s={16} />
              {'name' in sc && sc.name && sc.kind !== 'place' ? r.area ?? sc.name : 'Otro municipio'}
            </button>
            <button type="button" role="tab" aria-selected={sc.kind === 'country'} class={other.value === 'country' || sc.kind === 'country' ? 'on' : ''} onClick={() => (other.value = other.value === 'country' ? null : 'country')}>
              <Icon n="globe" s={16} />
              {sc.kind === 'country' ? countryName(sc.cc) : 'Otro país'}
            </button>
          </div>
          {both && (
            <div class="who" role="radiogroup" aria-label="De qué municipio">
              {([['all', 'Todos', total], ['here', h!.name, mine], ['other', 'Otros municipios', near]] as const).map(([k, t, c]) => (
                <button type="button" key={k} role="radio" aria-checked={r.who === k} class={r.who === k ? 'on' : ''} onClick={() => showWho(k)}>{t} <b>{fmtN(c)}</b></button>
              ))}
            </div>
          )}
          {priced && <div class="acts"><Choice label="Orden" value={r.sort} options={[{ v: 'near', label: 'Más cerca' }, { v: 'cheap', label: 'Más baratas' }]} onChange={(v) => resort(v as 'near' | 'cheap')} /></div>}
        </div>
      }
    >
      <div ref={box}>
        {other.value && <OtherPlace mode={other.value} onTown={(t) => { other.value = null; void openCategory(r.cat, typeof t === 'string' ? { kind: 'muni', name: t } : { kind: 'muni', name: t.name, cc: t.cc, at: t.at }, r.pre); }} onCountry={(cc) => { other.value = null; void openCategory(r.cat, { kind: 'country', cc }, r.pre); }} />}
        {!online.value && total > 0 && <p class="s-note"><Icon n="wifi-slash" s={16} />Mostrando resultados disponibles sin conexión</p>}
        {r.loading && !total && <Spinner label="Buscando establecimientos cercanos…" />}
        {r.error && <div class="hint retry"><p>{r.error}</p><Btn n="arrows-clockwise" label="Reintentar" kind="main" onClick={retry} /></div>}
        {!r.loading && !r.error && !total && (
          <div class="hint">
            <p>{r.route ? msg('resultados.no_ruta', { que: what, dist: fmtDist(150000) }) : sc.kind === 'muni' ? <Rich k={r.area ? 'resultados.no_municipio' : 'resultados.no_municipio_sin'} v={{ que: what, sitio: r.area }} /> : msg('resultados.no_donde', { que: what, donde: where })}</p>
            {sc.kind === 'muni' && <Btn n="map-trifold" label={msg(isProvince(land) ? 'resultados.buscar_provincia' : 'resultados.buscar_region')} onClick={() => openCategory(r.cat, { kind: 'region' }, r.pre)} />}
            {(sc.kind === 'view' || sc.kind === 'region') && <Btn n="navigation-arrow" label="Buscar cerca" onClick={() => openCategory(r.cat, { kind: 'near' }, r.pre)} />}
          </div>
        )}
        {!r.loading && !r.error && total > 0 && !n && filterCount(r.filters) > 0 && (
          <div class="hint"><p>{r.unsure ? `Ninguno consta como abierto ahora.` : 'Ningún sitio cumple los filtros.'}</p><Btn label="Quitar filtros" onClick={() => refilter(noFilters())} /></div>
        )}
        {inside.map(row)}
        {outside.length > 0 && <h2 class="s-land">En municipios cercanos</h2>}
        {outside.map(row)}
        {r.unsure > 0 && <Row class="sub" lead={<Icon n="clock" s={20} />} title={r.unsure === 1 ? 'De otro no se conoce el horario' : `De otros ${fmtN(r.unsure)} no se conoce el horario`} sub="Toca para verlos también; llama antes de ir" onClick={() => refilter({ ...r.filters, unsure: true })} />}
        {r.loading && total > 0 && <Spinner label={h && sc.kind !== 'route' ? `Buscando más en ${h.name}…` : 'Buscando más lugares…'} />}
        {!r.loading && (n > r.shown ? <Btn class="more" label={`Mostrar más (${fmtN(n - r.shown)}${r.more ? ' o más' : ''})`} onClick={() => void showMore()} /> : r.more && total > 0 && <Btn class="more" n="magnifying-glass" label="Buscar más lejos" onClick={() => void showMore()} />)}
        {!r.loading && r.weak.length > 0 && (
          <Row class="sub" lead={<Icon n="seal-question" s={20} />} title={r.weak.length === 1 ? 'Ver uno sin confirmar' : `Ver ${r.weak.length} sin confirmar`} sub="Los da una sola fuente: puede que ya no existan" onClick={showWeak} />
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
      sub={<>{st && st.tone !== 'ok' && st.short ? <em class="no">{st.short} </em> : x.open !== null && <em class={x.open ? 'yes' : 'no'}>{msg(x.open ? 'horas.abierto' : 'horas.cerrado')} </em>}{p.live && recent(p.live) && <em class="yes">{msg('resultados.nuevo')} </em>}{town && <em class="town">{town} </em>}{route}{[p.local, (town && p.address === town ? '' : p.address) || p.kind, placedBy(p)?.short].filter(Boolean).join(', ')}</>}
      end={<>{price && <b class="price">{fmtPrice(price)}</b>}<span>{ahead !== undefined ? `en ${fmtDist(ahead)}` : from ? fmtDist(dist(from, p.at)) : at ? fmtDist(dist(at, p.at)) : ''}</span>{from && of && ahead === undefined && <small>{of}</small>}</>}
      onClick={onClick}
    />
  );
};

/** «Buscar aquí»: aparece sobre el mapa al moverlo con los resultados puestos. */
export function HereButton() {
  const r = results.value;
  if (!r || r.route || !mapMoved.value || screen.value.id !== 'results' || !view.map) return null;
  return <button type="button" class="here-btn" onClick={() => void openCategory(r.cat, { kind: 'view' }, r.pre)}><Icon n="magnifying-glass" s={18} />Buscar aquí</button>;
}
