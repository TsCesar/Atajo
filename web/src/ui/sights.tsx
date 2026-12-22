import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { buildItinerary, imageCredit, KIND_NAMES, sightsNear, STAY, type Itinerary, type Sight, type SightKind } from '../api/explore.ts';
import { isAbort } from '../api/http.ts';
import { view } from '../map/view.ts';
import { fmtDist } from '../nav/phrases.ts';
import { directions, editPlan, me, push } from '../state/app.ts';
import { guide, pauseGuide, play, repeatGuide, resumeGuide, stopGuide } from '../state/guide.ts';
import { addStop, session } from '../state/nav.ts';
import { isFav, toggleFav } from '../state/settings.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { openState } from '../util/hours.ts';
import { Btn, Choice, Icon, Row, Spinner, Toggle, type IconName } from './kit.tsx';
import { Page } from './panels.tsx';
import { openUrl } from './place.tsx';

const KIND_ICON: Record<SightKind, IconName> = { historia: 'castle-turret', cultura: 'book-open', religioso: 'church', naturaleza: 'tree', mirador: 'binoculars', ocio: 'star', otro: 'map-pin' };
const asPlace = (s: Sight): Place => ({ id: s.id, name: s.name, kind: KIND_NAMES[s.kind], icon: 'attraction', at: s.at });

/** Lo cargado se guarda mientras dura la sesión: volver de una ficha no repite la consulta. */
let cache: { at: LngLat; list: Sight[] } | null = null;

export function SightsPage() {
  const list = useSignal<Sight[] | null>(cache?.list ?? null), err = useSignal(''), kind = useSignal<SightKind | 'todo'>('todo');
  const at = me() ?? view.center;
  useEffect(() => {
    if (cache && dist(cache.at, at) < 1500) return;
    const c = new AbortController();
    sightsNear(at, 8000, c.signal)
      .then((l) => {
        cache = { at, list: l };
        list.value = l;
      })
      .catch((e) => {
        if (!isAbort(e)) err.value = 'No se han podido cargar los sitios. Comprueba la conexión e inténtalo otra vez.';
      });
    return () => c.abort();
  }, []);
  const shown = list.value?.filter((s) => kind.value === 'todo' || s.kind === kind.value) ?? [];
  const kinds = [...new Set((list.value ?? []).map((s) => s.kind))];
  return (
    <Page title="Qué ver cerca">
      {!list.value && !err.value && <Spinner label="Buscando monumentos, museos y miradores" />}
      {err.value && <p class="empty">{err.value}</p>}
      {list.value && !list.value.length && <p class="empty">No hay sitios destacados a menos de 8 km. Prueba desde otra zona del mapa.</p>}
      {list.value && list.value.length > 0 && (
        <>
          <div class="chips-row" role="radiogroup" aria-label="Tipo de sitio">
            {(['todo', ...kinds] as const).map((k) => (
              <button type="button" key={k} role="radio" aria-checked={kind.value === k} class={`pill ${kind.value === k ? 'on' : ''}`} onClick={() => (kind.value = k)}>
                {k === 'todo' ? 'Todo' : KIND_NAMES[k]}
              </button>
            ))}
          </div>
          <Row lead={<i class="dot"><Icon n="path" s={20} /></i>} title="Crear un itinerario" sub="Elige el tiempo que tienes y Atajo ordena la visita" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'itinerary' })} />
          {shown.map((s) => (
            <button type="button" class="sight-card" key={s.id} onClick={() => push({ id: 'sight', sight: s })}>
              {s.image ? <img src={s.image.url} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <i class="sight-ph"><Icon n={KIND_ICON[s.kind]} s={30} /></i>}
              <span class="sight-t">
                <b>{s.name}</b>
                <span>{KIND_NAMES[s.kind]} · {fmtDist(dist(at, s.at))}</span>
                {s.description && <span class="dim">{s.description}</span>}
              </span>
            </button>
          ))}
          <p class="fine">Textos de Wikipedia (CC BY-SA 4.0) y datos de © colaboradores de OpenStreetMap.</p>
        </>
      )}
    </Page>
  );
}

export function SightPage({ s }: { s: Sight }) {
  const credit = useSignal<{ author: string; license: string; page: string } | null>(null);
  const at = me();
  useEffect(() => {
    if (!s.image?.file) return;
    const c = new AbortController();
    imageCredit(s.image.file, c.signal).then((x) => (credit.value = x)).catch(() => {});
    return () => {
      c.abort();
      if (guide.value?.id === s.id) stopGuide();
    };
  }, [s.id]);
  const oh = s.hours ? openState(s.hours) : null, g = guide.value?.id === s.id ? guide.value : null, p = asPlace(s);
  const text = [s.name, s.description, s.summary].filter(Boolean).join('. ');
  return (
    <Page title={s.name}>
      {s.image && (
        <figure class="sight-img">
          <img src={s.image.url} alt={s.name} referrerpolicy="no-referrer" />
          <figcaption>
            {credit.value ? <a onClick={() => openUrl(credit.value!.page)}>Foto: {credit.value.author}{credit.value.license ? ` · ${credit.value.license}` : ''}</a> : 'Foto: Wikimedia Commons'}
          </figcaption>
        </figure>
      )}
      <p class="sight-kind"><Icon n={KIND_ICON[s.kind]} s={18} /> {KIND_NAMES[s.kind]}{at ? ` · a ${fmtDist(dist(at, s.at))}` : ''}</p>
      {s.description && <p><b>{s.description}</b></p>}
      {s.summary && <p class="place-text sight-text">{s.summary}</p>}
      <div class="menu-acts">
        <Btn n="arrow-u-up-left" label="Cómo llegar" kind="main" onClick={() => directions(p)} />
        {session.value && <Btn n="plus" label="Añadir parada" onClick={() => void addStop(p)} />}
        <Btn n="star" label={isFav(p) ? 'Quitar de favoritos' : 'Guardar'} onClick={() => toggleFav(p)} />
      </div>
      {s.summary && (
        <div class="guide" role="group" aria-label="Guía por voz">
          {!g && <Btn n="speaker-high" label="Escuchar" onClick={() => play(s.id, text)} />}
          {g && g.playing && <Btn n="pause" label="Pausa" onClick={pauseGuide} />}
          {g && !g.playing && <Btn n="play" label={g.i ? 'Seguir' : 'Escuchar otra vez'} onClick={() => (g.i ? resumeGuide() : play(s.id, text))} />}
          {g && <Btn n="repeat" label="Repetir" onClick={repeatGuide} />}
          {g && <Btn n="stop" label="Parar" onClick={stopGuide} />}
        </div>
      )}
      {(s.hours || s.fee || s.wheelchair || s.website) && <h3 class="sec">Para la visita</h3>}
      {s.hours && <Row lead={<Icon n="clock" s={20} />} title={oh ? oh.text : 'Horario'} sub={s.hours} />}
      {s.fee && <Row lead={<Icon n="ticket" s={20} />} title={s.fee === 'gratis' ? 'Entrada gratuita' : 'De pago'} sub="Según OpenStreetMap: confírmalo antes de ir" />}
      {s.wheelchair && <Row lead={<Icon n="wheelchair" s={20} />} title={s.wheelchair === 'sí' ? 'Accesible en silla de ruedas' : s.wheelchair === 'en parte' ? 'Accesible en parte' : 'No accesible en silla de ruedas'} />}
      {s.website && <Row lead={<Icon n="globe" s={20} />} title="Página oficial" sub={s.website.replace(/^https?:\/\//, '')} onClick={() => openUrl(s.website!)} />}
      {s.url && <Row lead={<Icon n="book-open" s={20} />} title="Leer más en Wikipedia" onClick={() => openUrl(s.url!)} />}
      <p class="fine">Fuentes: {s.sources.join(' y ')}. {s.sources.includes('Wikipedia') ? 'Texto de Wikipedia con licencia CC BY-SA 4.0.' : ''}</p>
    </Page>
  );
}

export function ItineraryPage() {
  const minutes = useSignal(120), mode = useSignal<'foot' | 'bike' | 'car'>('foot'), km = useSignal(3), free = useSignal(false), kinds = useSignal<SightKind[]>([]);
  const at = me() ?? view.center, list = cache?.list ?? [];
  const it: Itinerary | null = list.length ? buildItinerary(list, at, { minutes: minutes.value, mode: mode.value, maxKm: km.value, kinds: kinds.value, freeOnly: free.value }) : null;
  const start = () => {
    // Lo que está a menos de 60 m de la salida ya se está visitando: no hace falta ruta hasta allí
    const stops = (it?.stops ?? []).filter((x) => dist(at, x.at) > 60).map(asPlace);
    if (!stops.length) return;
    directions(stops[stops.length - 1]);
    editPlan({ stops, mode: mode.value });
  };
  const all = [...new Set(list.map((s) => s.kind))];
  return (
    <Page title="Itinerario">
      {!list.length && <p class="empty">Abre antes «Qué ver cerca» para cargar los sitios de la zona.</p>}
      <Choice label="Tiempo disponible" value={minutes.value} options={[{ v: 60, label: '1 h' }, { v: 120, label: '2 h' }, { v: 240, label: '4 h' }, { v: 480, label: 'Un día' }]} onChange={(v) => (minutes.value = v)} />
      <Choice label="Cómo te mueves" value={mode.value} options={[{ v: 'foot', label: 'A pie', n: 'person-simple-walk' }, { v: 'bike', label: 'Bici', n: 'bicycle' }, { v: 'car', label: 'Coche', n: 'car' }]} onChange={(v) => { mode.value = v; km.value = v === 'car' ? 30 : v === 'bike' ? 8 : 3; }} />
      <label class="field">
        <span>Distancia máxima</span>
        <select value={km.value} onChange={(e) => (km.value = +e.currentTarget.value)}>{[1, 2, 3, 5, 8, 15, 30, 50].map((k) => <option key={k} value={k}>{k} km</option>)}</select>
      </label>
      {all.length > 1 && (
        <div class="chips-row" role="group" aria-label="Qué te interesa">
          {all.map((k) => (
            <button type="button" key={k} aria-pressed={kinds.value.includes(k)} class={`pill ${kinds.value.includes(k) ? 'on' : ''}`} onClick={() => (kinds.value = kinds.value.includes(k) ? kinds.value.filter((x) => x !== k) : [...kinds.value, k])}>{KIND_NAMES[k]}</button>
          ))}
        </div>
      )}
      <Toggle on={free.value} label="Solo gratis" sub="Únicamente los sitios marcados como gratuitos en OpenStreetMap" onChange={(v) => (free.value = v)} />
      {it && (
        <>
          <h3 class="sec">{it.stops.length ? `${it.stops.length} sitios · unas ${String(Math.round((it.minutes / 60) * 10) / 10).replace('.', ',')} h · ${it.km.toString().replace('.', ',')} km` : 'Nada cabe con esas condiciones'}</h3>
          {it.stops.map((s, i) => (
            <Row key={s.id} lead={<b class="num">{i + 1}</b>} title={s.name} sub={`${KIND_NAMES[s.kind]} · ${s.travel} min de camino · ${STAY[s.kind]} min de visita`} onClick={() => push({ id: 'sight', sight: s })} />
          ))}
          {it.stops.length > 0 && <Btn n="arrow-u-up-left" label="Empezar la ruta" kind="main" onClick={start} />}
          <p class="fine">Los tiempos son estimaciones: camino en línea recta corregido y una duración de visita típica por tipo de sitio.</p>
        </>
      )}
    </Page>
  );
}
