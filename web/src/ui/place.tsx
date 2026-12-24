import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { wiki, type Wiki } from '../api/extras.ts';
import { FUELS, fmtPrice } from '../api/fuel.ts';
import { host } from '../native/bridge.ts';
import { fmtDist, fmtN } from '../nav/phrases.ts';
import { aheadOf, back, checkNow, countriesWithPlaces, directions, editPlan, facetsOf, me, online, openCategory, openPlace, plan, push, refilter, resort, results, retry, say, setHome, setWork, showMore, showWeak, stack, type Scope } from '../state/app.ts';
import { fixesOf } from '../state/corrections.ts';
import { gazetteer, type Town } from '../search/gazetteer.ts';
import { countryName, whereOf } from '../api/world.ts';
import { regionName, regionWord } from '../atlas/names.ts';
import { isWeak, monthText, recent, stateOf } from '../util/live.ts';
import { facts, filterCount, noFilters } from '../util/facts.ts';
import { fmtClock } from '../nav/phrases.ts';
import { FilterButton } from './filters.tsx';
import { isFav, saved, settings, toggleFav } from '../state/settings.ts';
import type { Place } from '../types.ts';
import { dist } from '../util/geo.ts';
import { openNow, openState, prettyHours } from '../util/hours.ts';
import { Btn, Choice, Icon, PlaceIcon, Row, Sheet, Spinner, type IconName } from './kit.tsx';

export const openUrl = (u: string) => (host ? host.open(u) : void window.open(u, '_blank'));

export function sharePlace(p: Place) {
  const [x, y] = p.at;
  const text = `${p.name}${p.address ? `\n${p.address}` : ''}\nhttps://www.openstreetmap.org/?mlat=${y.toFixed(6)}&mlon=${x.toFixed(6)}#map=17/${y.toFixed(5)}/${x.toFixed(5)}`;
  if (host) host.share(p.name, text);
  else navigator.share?.({ title: p.name, text }).catch(() => {});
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
  const open = oh ? openState(oh, new Date(), whereOf(p.at)) : null, live = p.live ? stateOf(p.live, undefined, isWeak(p)) : null;
  // Un sitio cerrado o en duda no se anuncia como «Abierto»
  const shut = live && (live.tone === 'bad' || live.tone === 'doubt') ? live.text : '';
  const checking = useSignal(false), mine = fixesOf(p);
  const fromPlan = stack.value.some((s) => s.id === 'plan');
  const fuel = p.fuel;
  return (
    <Sheet
      id={p.id}
      head={
        <div class="place">
          <div class="place-top">
            <div>
              <h1>{p.name}</h1>
              <p class="place-kind">{[p.kind, m && `a ${fmtDist(dist(m, p.at))}`].filter(Boolean).join(', ')}</p>
              {p.local && <p class="place-kind">En el cartel: <b>{p.local}</b></p>}
            </div>
            <Btn n="x" label="Cerrar" hideLabel onClick={back} />
          </div>
          <div class="acts">
            {fromPlan ? (
              <Btn n="plus" label="Añadir parada" kind="main" onClick={() => { const s = plan.value.stops; back(); editPlan({ stops: [...s.slice(0, -1), p, s[s.length - 1]] }); }} />
            ) : (
              <Btn n="navigation-arrow" label="Cómo llegar" kind="main" onClick={() => directions(p)} />
            )}
            <button type="button" class={`btn soft only ${isFav(p) ? 'fav' : ''}`} aria-label={isFav(p) ? 'Quitar de favoritos' : 'Guardar en favoritos'} aria-pressed={isFav(p)} onClick={() => { const was = isFav(p); toggleFav(p); say(was ? 'Quitado de favoritos' : 'Guardado en favoritos'); }}>
              <Icon n="star" s={24} />
            </button>
            {phone && <Btn n="phone" label="Llamar" hideLabel onClick={() => (host ? host.dial(phone.split(';')[0]) : openUrl(`tel:${phone}`))} />}
            <Btn n="share-network" label="Compartir" hideLabel onClick={() => sharePlace(p)} />
          </div>
          {shut ? <p class="open no">{shut}</p> : open && <p class={`open ${openNow(open) === null ? '' : open.open ? 'yes' : 'no'}`}>{open.text}{open.note && <small>. {open.note}</small>}</p>}
          {fuel && (
            <div class="prices">
              {FUELS.filter((f) => fuel.prices[f.id]).map((f) => (
                <span key={f.id} class={f.id === settings.value.fuel ? 'on' : ''}><b>{fmtPrice(fuel.prices[f.id]!)}</b>{f.short}</span>
              ))}
            </div>
          )}
          {fuel && <p class="fine">Precios del Ministerio para la Transición Ecológica{fuel.updated ? `, actualizados el ${fuel.updated.replace(' ', ' a las ')}` : ''}.</p>}
        </div>
      }
    >
      {info.value?.image && <img class="place-img" src={info.value.image} alt="" loading="lazy" />}
      {info.value && <p class="place-text">{info.value.text} {info.value.url && <a onClick={() => openUrl(info.value!.url)}>Wikipedia</a>}</p>}
      {loading && <Spinner label="Buscando horario y teléfono" />}
      {p.address && <Row lead={<Icon n="map-pin" s={22} />} title={p.address} />}
      {(oh || fuel?.hours) && <Row lead={<Icon n="clock" s={22} />} title={<>{(oh ? prettyHours(oh) : [fuel!.hours]).map((l) => <div key={l}>{l}</div>)}</>} />}
      {web && <Row lead={<Icon n="globe" s={22} />} title={web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} onClick={() => openUrl(web)} />}
      {phone && <Row lead={<Icon n="phone" s={22} />} title={phone.split(';')[0]} onClick={() => (host ? host.dial(phone.split(';')[0]) : openUrl(`tel:${phone}`))} />}
      {!oh && !fuel?.hours && live && !shut && /comida|tiendas|servicios|alojamiento/.test(p.live?.ref?.[0] ?? '') && <Row lead={<Icon n="clock" s={22} />} title="Horario sin confirmar" sub={web || phone ? 'Consúltalo antes de ir' : undefined} />}
      {facts(t, settings.value.evConnector).map((f, i) => <Row key={i} lead={<Icon n={f.icon as IconName} s={22} />} title={f.title} sub={f.sub} />)}
      <Row
        lead={<Icon n="crosshair-simple" s={22} />}
        title={`${p.at[1].toFixed(5)}, ${p.at[0].toFixed(5)}`}
        sub="Toca para copiar las coordenadas"
        onClick={() => navigator.clipboard?.writeText(`${p.at[1].toFixed(6)}, ${p.at[0].toFixed(6)}`).then(() => say('Coordenadas copiadas')).catch(() => {})}
      />
      {live && (
        <Row
          lead={<Icon n={live.icon} s={22} />}
          title={live.title}
          sub={<>{live.sub}{p.live && recent(p.live) && <div>Sitio nuevo: aparece desde {monthText(p.live.since!)}</div>}</>}
          end={online.value && (p.osm || web) ? <button type="button" class="btn soft small" disabled={checking.value} onClick={async (e) => { e.stopPropagation(); checking.value = true; await checkNow(p).finally(() => (checking.value = false)); }}>{checking.value ? 'Comprobando' : 'Comprobar'}</button> : undefined}
        />
      )}
      {mine.length > 0 && <Row lead={<Icon n="pencil-simple" s={22} />} title="Has sugerido un cambio" sub={mine.map((f) => f.text || ({ cerrado: 'Ha cerrado', ubicacion: 'Ubicación corregida' } as Record<string, string>)[f.kind] || 'Pendiente').join(' · ')} onClick={() => push({ id: 'fixes' })} />}
      {p.kind !== 'Dirección' && p.kind !== 'Calle' && !p.id.startsWith('pt:') && !fuel && <Row lead={<Icon n="pencil-simple" s={22} />} title="Sugerir un cambio" sub="Ha cerrado, se ha trasladado, horario o ubicación incorrectos" onClick={() => push({ id: 'correct', place: p })} />}
      <Row lead={<Icon n="house" s={22} />} title="Guardar como casa" onClick={() => setHome(p)} />
      <Row lead={<Icon n="briefcase" s={22} />} title="Guardar como trabajo" onClick={() => setWork(p)} />
    </Sheet>
  );
}

/** Lista de una categoría: gasolineras, farmacias… */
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

export function Results() {
  const r = results.value;
  const other = useSignal<'town' | 'country' | null>(null);
  if (!r) return null;
  const m = me(), f = settings.value.fuel, fl = FUELS.find((x) => x.id === f)!;
  const priced = r.list.some((p) => p.fuel);
  const sc = r.scope, land = whereOf(r.at ?? m).cc;
  const where = sc.kind === 'muni' ? (r.area ? `en ${r.area}` : 'en el municipio') : sc.kind === 'region' ? `en ${regionName(r.area, r.muni?.cc ?? land)}` : sc.kind === 'country' ? `en ${r.area ?? countryName(sc.cc)}` : sc.kind === 'view' ? 'en la zona visible' : sc.kind === 'route' ? 'en tu ruta' : sc.kind === 'dest' ? 'alrededor del destino' : sc.kind === 'place' ? `cerca de ${sc.name}` : r.radius && Number.isFinite(r.radius) && r.radius > 0 ? `a menos de ${fmtDist(r.radius)}` : 'cerca';
  const count = r.all.length ? `${r.list.length < r.all.length ? `${fmtN(r.list.length)} de ${fmtN(r.all.length)}` : fmtN(r.list.length)}${r.more ? ' o más' : ''} ${r.all.length === 1 ? 'sitio' : 'sitios'} ${where}${priced ? `, precio de ${fl.label.toLowerCase()}` : ''}` : r.loading ? `Buscando ${where}…` : r.error ? 'Búsqueda sin completar' : `Nada ${where}`;
  const pick = (k: Scope['kind']) => {
    other.value = null;
    if (k !== 'place' && k !== 'country') openCategory(r.cat, { kind: k } as Scope, r.pre);
  };
  const what = r.pre?.brand ?? r.cat.label.toLowerCase();
  return (
    <Sheet
      id={'res' + r.cat.id}
      start={1}
      half={0.46}
      head={
        <div class="place">
          <div class="place-top">
            <div>
              <h1>{r.pre?.brand ? `${r.pre.brand}: ${r.cat.label.toLowerCase()}` : r.cat.label}</h1>
              <p class="place-kind" aria-live="polite">{count}</p>
            </div>
            <Btn n="x" label="Cerrar" hideLabel onClick={back} />
          </div>
          <div class="scopes" role="tablist" aria-label="Dónde buscar">
            {SCOPES.filter((x) => (x.k !== 'route' || r.route || sc.kind === 'route' || plan.value.routes.length) && (x.k !== 'dest' || plan.value.stops.length)).map((x) => (
              <button type="button" role="tab" aria-selected={sc.kind === x.k && !(sc.kind === 'muni' && sc.name)} class={sc.kind === x.k && !(sc.kind === 'muni' && sc.name) ? 'on' : ''} key={x.k} onClick={() => pick(x.k)}>
                <Icon n={x.n} s={16} />
                {x.k === 'region' && regionWord(land) === 'región' ? 'Región' : x.label}
              </button>
            ))}
            <button type="button" role="tab" aria-selected={sc.kind === 'place' || (sc.kind === 'muni' && !!sc.name)} class={other.value === 'town' || sc.kind === 'place' || (sc.kind === 'muni' && sc.name) ? 'on' : ''} onClick={() => (other.value = other.value === 'town' ? null : 'town')}>
              <Icon n="map-pin-area" s={16} />
              Otro municipio
            </button>
            <button type="button" role="tab" aria-selected={sc.kind === 'country'} class={other.value === 'country' || sc.kind === 'country' ? 'on' : ''} onClick={() => (other.value = other.value === 'country' ? null : 'country')}>
              <Icon n="globe" s={16} />
              Otro país
            </button>
          </div>
          <div class="acts">
            {priced && <Choice label="Orden" value={r.sort} options={[{ v: 'cheap', label: 'Más baratas' }, { v: 'near', label: 'Más cerca' }]} onChange={(v) => resort(v as 'near' | 'cheap')} />}
            {r.all.length > 0 && <FilterButton />}
            {!r.route && <Btn n="arrows-clockwise" label="Buscar aquí" onClick={() => openCategory(r.cat, { kind: 'view' }, r.pre)} />}
          </div>
        </div>
      }
    >
      {other.value && <OtherPlace mode={other.value} onTown={(t) => { other.value = null; openCategory(r.cat, typeof t === 'string' ? { kind: 'muni', name: t } : { kind: 'muni', name: t.name, cc: t.cc }, r.pre); }} onCountry={(cc) => { other.value = null; openCategory(r.cat, { kind: 'country', cc }, r.pre); }} />}
      {r.loading && <Spinner label={r.all.length ? 'Buscando más' : 'Buscando'} />}
      {r.error && <div class="hint retry"><p>{r.error}</p><Btn n="arrows-clockwise" label="Reintentar" kind="main" onClick={retry} /></div>}
      {!r.loading && !r.error && !r.all.length && (
        <div class="hint">
          <p>{r.route ? `No hay ${what} junto a la ruta en los próximos 150 km.` : sc.kind === 'muni' ? `No consta ningún resultado de «${what}» en ${r.area ?? 'este municipio'}.` : sc.kind === 'view' ? `No consta ningún resultado de «${what}» en la zona visible.` : `No consta ningún resultado de «${what}» ${where}.`}</p>
          {sc.kind === 'muni' && <Btn n="map-trifold" label={`Buscar en la ${regionWord(land)}`} onClick={() => openCategory(r.cat, { kind: 'region' }, r.pre)} />}
          {(sc.kind === 'view' || sc.kind === 'region') && <Btn n="navigation-arrow" label="Buscar cerca" onClick={() => openCategory(r.cat, { kind: 'near' }, r.pre)} />}
        </div>
      )}
      {!r.loading && !r.error && r.all.length > 0 && !r.list.length && filterCount(r.filters) > 0 && (
        <div class="hint">Ningún sitio cumple los filtros. <Btn label="Quitar filtros" onClick={() => refilter(noFilters())} /></div>
      )}
      {r.list.slice(0, r.shown).map((p) => <ResultRow key={p.id} p={p} at={m} onClick={() => openPlace(p)} />)}
      {!r.loading && (r.list.length > r.shown ? <Btn class="more" label={`Mostrar más (${r.list.length - r.shown}${r.more ? ' o más' : ''})`} onClick={() => void showMore()} /> : r.more && r.all.length > 0 && <Btn class="more" n="magnifying-glass" label="Buscar más lejos" onClick={() => void showMore()} />)}
      {!r.loading && r.weak.length > 0 && (
        <Row class="sub" lead={<Icon n="seal-question" s={20} />} title={r.weak.length === 1 ? 'Ver uno sin confirmar' : `Ver ${r.weak.length} sin confirmar`} sub="Los da una sola fuente: puede que ya no existan" onClick={showWeak} />
      )}
      {!r.loading && r.notes.map((n) => <p class="hint small" key={n}>{n}</p>)}
    </Sheet>
  );
}

export const ResultRow = ({ p, at, onClick }: { p: Place; at: [number, number] | null; onClick: () => void }) => {
  const price = p.fuel?.prices[settings.value.fuel], ahead = aheadOf(p);
  const x = facetsOf(p, at ?? p.at, ahead !== undefined), st = p.live ? stateOf(p.live, undefined, isWeak(p)) : null;
  const route = x.arrive !== undefined ? `Llegas a las ${fmtClock(x.arrive)}${x.detour ? `, +${Math.max(1, Math.round(x.detour / 60))} min` : ''}. ` : '';
  return (
    <Row
      lead={<i class="dot"><PlaceIcon n={p.icon} /></i>}
      title={p.name}
      sub={<>{st && st.tone !== 'ok' && st.short ? <em class="no">{st.short} </em> : x.open !== null && <em class={x.open ? 'yes' : 'no'}>{x.open ? 'Abierto' : 'Cerrado'} </em>}{p.live && recent(p.live) && <em class="yes">Nuevo </em>}{route}{[p.local, p.address || p.kind].filter(Boolean).join(', ')}</>}
      end={<>{price && <b class="price">{fmtPrice(price)}</b>}<span>{ahead !== undefined ? `en ${fmtDist(ahead)}` : at ? fmtDist(dist(at, p.at)) : ''}</span></>}
      onClick={onClick}
    />
  );
};
