import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { wiki, type Wiki } from '../api/extras.ts';
import { FUELS, fmtPrice } from '../api/fuel.ts';
import { host } from '../native/bridge.ts';
import { fmtDist } from '../nav/phrases.ts';
import { aheadOf, back, directions, editPlan, facetsOf, me, openCategory, openPlace, plan, refilter, resort, results, say, setHome, setWork, showMore, stack, type Scope } from '../state/app.ts';
import { facts, filterCount, noFilters } from '../util/facts.ts';
import { fmtClock } from '../nav/phrases.ts';
import { FilterButton } from './filters.tsx';
import { isFav, saved, settings, toggleFav } from '../state/settings.ts';
import type { Place } from '../types.ts';
import { dist } from '../util/geo.ts';
import { openState, prettyHours } from '../util/hours.ts';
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
  const open = oh ? openState(oh) : null;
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
          {open && <p class={`open ${open.open ? 'yes' : 'no'}`}>{open.text}</p>}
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
      {facts(t, settings.value.evConnector).map((f, i) => <Row key={i} lead={<Icon n={f.icon as IconName} s={22} />} title={f.title} sub={f.sub} />)}
      <Row
        lead={<Icon n="crosshair-simple" s={22} />}
        title={`${p.at[1].toFixed(5)}, ${p.at[0].toFixed(5)}`}
        sub="Toca para copiar las coordenadas"
        onClick={() => navigator.clipboard?.writeText(`${p.at[1].toFixed(6)}, ${p.at[0].toFixed(6)}`).then(() => say('Coordenadas copiadas')).catch(() => {})}
      />
      <Row lead={<Icon n="house" s={22} />} title="Guardar como casa" onClick={() => setHome(p)} />
      <Row lead={<Icon n="briefcase" s={22} />} title="Guardar como trabajo" onClick={() => setWork(p)} />
    </Sheet>
  );
}

/** Lista de una categoría: gasolineras, farmacias… */
const SCOPES: { k: Scope['kind']; label: string; n: IconName }[] = [
  { k: 'near', label: 'Cerca de mí', n: 'navigation-arrow' },
  { k: 'muni', label: 'Todo el municipio', n: 'buildings' },
  { k: 'view', label: 'Zona visible', n: 'frame-corners' },
  { k: 'route', label: 'En mi ruta', n: 'path' },
  { k: 'dest', label: 'Alrededor del destino', n: 'flag-checkered' },
];

export function Results() {
  const r = results.value;
  const other = useSignal<string | null>(null);
  if (!r) return null;
  const m = me(), f = settings.value.fuel, fl = FUELS.find((x) => x.id === f)!;
  const priced = r.list.some((p) => p.fuel);
  const sc = r.scope;
  const where = sc.kind === 'muni' ? (r.muni ? `en ${r.muni.name}` : 'en el municipio') : sc.kind === 'view' ? 'en la zona visible' : sc.kind === 'route' ? 'en tu ruta' : sc.kind === 'dest' ? 'alrededor del destino' : sc.kind === 'place' ? `cerca de ${sc.name}` : r.radius ? `a menos de ${fmtDist(r.radius)}` : 'cerca';
  const count = r.all.length ? `${r.list.length < r.all.length ? `${r.list.length} de ${r.all.length}` : r.list.length} ${r.all.length === 1 ? 'sitio' : 'sitios'} ${where}${priced ? `, precio de ${fl.label.toLowerCase()}` : ''}` : r.loading ? `Buscando ${where}…` : `Nada ${where}`;
  const pick = (k: Scope['kind']) => {
    if (k === 'muni' || k === 'near' || k === 'view' || k === 'route' || k === 'dest') openCategory(r.cat, { kind: k } as Scope, r.pre);
  };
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
            {SCOPES.filter((x) => (x.k !== 'route' || r.route || sc.kind === 'route') && (x.k !== 'dest' || plan.value.stops.length)).map((x) => (
              <button type="button" role="tab" aria-selected={sc.kind === x.k} class={sc.kind === x.k ? 'on' : ''} key={x.k} onClick={() => pick(x.k)}>
                <Icon n={x.n} s={16} />
                {x.label}
              </button>
            ))}
            <button type="button" role="tab" aria-selected={sc.kind === 'place' || (sc.kind === 'muni' && !!sc.name)} class={sc.kind === 'place' || (sc.kind === 'muni' && sc.name) ? 'on' : ''} onClick={() => (other.value = other.value === null ? '' : null)}>
              <Icon n="map-pin-area" s={16} />
              Otro municipio
            </button>
          </div>
          {other.value !== null && (
            <form class="other-muni" onSubmit={(e) => { e.preventDefault(); const n = other.value?.trim(); if (n) { other.value = null; openCategory(r.cat, { kind: 'muni', name: n }, r.pre); } }}>
              <input type="search" enterkeyhint="search" placeholder="Municipio (p. ej. Ponferrada)" aria-label="Municipio donde buscar" value={other.value} onInput={(e) => (other.value = e.currentTarget.value)} autoFocus />
              <Btn label="Buscar" kind="main" />
            </form>
          )}
          <div class="acts">
            {priced && <Choice label="Orden" value={r.sort} options={[{ v: 'cheap', label: 'Más baratas' }, { v: 'near', label: 'Más cerca' }]} onChange={(v) => resort(v as 'near' | 'cheap')} />}
            {r.all.length > 0 && <FilterButton />}
            {!r.route && <Btn n="arrows-clockwise" label="Buscar aquí" onClick={() => openCategory(r.cat, { kind: 'view' }, r.pre)} />}
          </div>
        </div>
      }
    >
      {r.loading && <Spinner label={r.all.length ? 'Buscando más' : 'Buscando'} />}
      {r.error && <p class="hint">{r.error}</p>}
      {!r.loading && !r.error && !r.all.length && <p class="hint">{r.route ? 'No hay nada así cerca de la ruta en los próximos 120 km.' : sc.kind === 'muni' ? 'No hay ninguno registrado en el municipio en los datos abiertos.' : 'Mueve el mapa a otra zona y toca «Buscar aquí», o busca en todo el municipio.'}</p>}
      {!r.loading && !r.error && r.all.length > 0 && !r.list.length && filterCount(r.filters) > 0 && (
        <div class="hint">Ningún sitio cumple los filtros. <Btn label="Quitar filtros" onClick={() => refilter(noFilters())} /></div>
      )}
      {r.list.slice(0, r.shown).map((p) => <ResultRow key={p.id} p={p} at={m} onClick={() => openPlace(p)} />)}
      {r.list.length > r.shown && <Btn class="more" label={`Mostrar más (${r.list.length - r.shown} más)`} onClick={showMore} />}
      {!r.loading && r.notes.map((n) => <p class="hint small" key={n}>{n}</p>)}
    </Sheet>
  );
}

export const ResultRow = ({ p, at, onClick }: { p: Place; at: [number, number] | null; onClick: () => void }) => {
  const price = p.fuel?.prices[settings.value.fuel], ahead = aheadOf(p);
  const x = facetsOf(p, at ?? p.at, ahead !== undefined);
  const route = x.arrive !== undefined ? `Llegas a las ${fmtClock(x.arrive)}${x.detour ? `, +${Math.max(1, Math.round(x.detour / 60))} min` : ''}. ` : '';
  return (
    <Row
      lead={<i class="dot"><PlaceIcon n={p.icon} /></i>}
      title={p.name}
      sub={<>{x.open !== null && <em class={x.open ? 'yes' : 'no'}>{x.open ? 'Abierto' : 'Cerrado'} </em>}{route}{p.address || p.kind}{p.src?.length === 1 && p.src[0] === 'overture' && <small class="src"> · índice abierto{p.conf !== undefined ? `, fiabilidad ${Math.round(p.conf * 100)} %` : ''}</small>}</>}
      end={<>{price && <b class="price">{fmtPrice(price)}</b>}<span>{ahead !== undefined ? `en ${fmtDist(ahead)}` : at ? fmtDist(dist(at, p.at)) : ''}</span></>}
      onClick={onClick}
    />
  );
};
