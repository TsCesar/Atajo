import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { wiki, type Wiki } from '../api/extras.ts';
import { FUELS, fmtPrice } from '../api/fuel.ts';
import { host } from '../native/bridge.ts';
import { fmtDist } from '../nav/phrases.ts';
import { aheadOf, back, directions, editPlan, me, openCategory, openPlace, plan, resort, results, say, setHome, setWork, stack } from '../state/app.ts';
import { isFav, saved, settings, toggleFav } from '../state/settings.ts';
import type { Place } from '../types.ts';
import { dist } from '../util/geo.ts';
import { openState, prettyHours } from '../util/hours.ts';
import { Btn, Choice, Icon, PlaceIcon, Row, Sheet, Spinner } from './kit.tsx';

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
      {t.wheelchair === 'yes' && <Row lead={<Icon n="check" s={22} />} title="Accesible en silla de ruedas" />}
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
export function Results() {
  const r = results.value;
  if (!r) return null;
  const m = me(), f = settings.value.fuel, fl = FUELS.find((x) => x.id === f)!;
  const priced = r.list.some((p) => p.fuel);
  return (
    <Sheet
      id={'res' + r.cat.id}
      start={1}
      half={0.46}
      head={
        <div class="place">
          <div class="place-top">
            <div>
              <h1>{r.cat.label}</h1>
              {!r.loading && !r.error && <p class="place-kind">{r.list.length ? `${r.list.length} ${r.list.length === 1 ? 'sitio' : 'sitios'}${priced ? `, precio de ${fl.label.toLowerCase()}` : ''}` : 'Nada por aquí cerca'}</p>}
            </div>
            <Btn n="x" label="Cerrar" hideLabel onClick={back} />
          </div>
          <div class="acts">
            {priced && <Choice label="Orden" value={r.sort} options={[{ v: 'cheap', label: 'Más baratas' }, { v: 'near', label: 'Más cerca' }]} onChange={(v) => resort(v as 'near' | 'cheap')} />}
            <Btn n="arrows-clockwise" label="Buscar aquí" onClick={() => openCategory(r.cat, true)} />
          </div>
        </div>
      }
    >
      {r.loading && <Spinner label="Buscando" />}
      {r.error && <p class="hint">{r.error}</p>}
      {!r.loading && !r.error && !r.list.length && <p class="hint">Mueve el mapa a otra zona y toca «Buscar aquí».</p>}
      {r.list.slice(0, 80).map((p) => <ResultRow key={p.id} p={p} at={m} onClick={() => openPlace(p)} />)}
    </Sheet>
  );
}

export const ResultRow = ({ p, at, onClick }: { p: Place; at: [number, number] | null; onClick: () => void }) => {
  const price = p.fuel?.prices[settings.value.fuel], o = p.tags?.opening_hours ? openState(p.tags.opening_hours) : null, ahead = aheadOf(p);
  return (
    <Row
      lead={<i class="dot"><PlaceIcon n={p.icon} /></i>}
      title={p.name}
      sub={<>{o && <em class={o.open ? 'yes' : 'no'}>{o.open ? 'Abierto' : 'Cerrado'} </em>}{p.address || p.kind}</>}
      end={<>{price && <b class="price">{fmtPrice(price)}</b>}<span>{ahead !== undefined ? `en ${fmtDist(ahead)}` : at ? fmtDist(dist(at, p.at)) : ''}</span></>}
      onClick={onClick}
    />
  );
};
