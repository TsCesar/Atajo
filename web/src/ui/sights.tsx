import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { buildItinerary, imageCredit, INTERESTS, KIND_NAMES, orderVisits, pathKm, SECTIONS, sightsNear, STAY, whyVisit, type Itinerary, type Sight, type SightKind, type Visit } from '../api/explore.ts';
import { fmtClock } from '../nav/phrases.ts';
import { conn } from '../state/net.ts';
import { enabled } from '../state/features.ts';
import { guideFor, isPicked, movePick, picks, saveGuide, savedGuide, setPicks, togglePick } from '../state/explore.ts';
import { isAbort } from '../api/http.ts';
import { view } from '../map/view.ts';
import { fmtDist } from '../nav/phrases.ts';
import { directions, editPlan, me, push, say, sightsFamily } from '../state/app.ts';
import { guide, pauseGuide, play, repeatGuide, resumeGuide, stopGuide } from '../state/guide.ts';
import { addStop, session } from '../state/nav.ts';
import { isFav, toggleFav } from '../state/settings.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { openState } from '../util/hours.ts';
import { Btn, Choice, Icon, Row, Spinner, type IconName } from './kit.tsx';
import { Page } from './panels.tsx';
import { openUrl } from './place.tsx';

const KIND_ICON: Record<SightKind, IconName> = { historia: 'castle-turret', cultura: 'book-open', religioso: 'church', naturaleza: 'tree', mirador: 'binoculars', ocio: 'star', gastronomia: 'fork-knife', otro: 'map-pin' };
const asPlace = (s: Sight): Place => ({ id: s.id, name: s.name, kind: KIND_NAMES[s.kind], icon: 'attraction', at: s.at });

/** Lo cargado se guarda mientras dura la sesión: volver de una ficha no repite la consulta. */
let cache: { at: LngLat; list: Sight[]; offline?: number } | null = null;

export function SightsPage() {
  const list = useSignal<Sight[] | null>(cache?.list ?? null), err = useSignal(''), interest = useSignal<string>(sightsFamily.peek() ? 'familia' : 'todo'), offline = useSignal<number | null>(cache?.offline ?? null);
  sightsFamily.value = false;
  const at = me() ?? view.center;
  useEffect(() => {
    if (cache && dist(cache.at, at) < 1500) return;
    const c = new AbortController();
    // Sin conexión: la guía guardada de esta zona, si la hay
    const fallback = () => {
      const g = guideFor(at);
      if (!g) return false;
      cache = { at, list: g.list, offline: g.saved };
      list.value = g.list;
      offline.value = g.saved;
      return true;
    };
    if (conn.value === 'offline' && fallback()) return;
    sightsNear(at, 8000, c.signal)
      .then((l) => {
        cache = { at, list: l };
        list.value = l;
        offline.value = null;
      })
      .catch((e) => {
        if (isAbort(e) || fallback()) return;
        err.value = conn.value === 'offline' ? 'Sin conexión, y no hay una guía guardada de esta zona.' : 'No se han podido cargar los sitios. Comprueba la conexión e inténtalo otra vez.';
      });
    return () => c.abort();
  }, []);
  const all = list.value ?? [];
  // Las secciones (imprescindibles, gratis, en familia, joyas) solo salen si tienen algún sitio. Un interés
  // con el mismo nombre que una sección no se repite: manda la sección, que es más precisa.
  const sections = SECTIONS.filter((x) => all.some((s) => x.test(s, all)));
  const has = (k: SightKind[]) => all.some((s) => k.includes(s.kind));
  const interests = INTERESTS.filter((i) => has(i.kinds) && !SECTIONS.some((x) => x.id === i.id));
  const pick = sections.some((x) => x.id === interest.value) || interests.some((i) => i.id === interest.value) ? interest.value : 'todo';
  const kinds = INTERESTS.find((i) => i.id === pick)?.kinds, section = sections.find((x) => x.id === pick);
  const shown = all.filter((s) => (section ? section.test(s, all) : !kinds || kinds.includes(s.kind)));
  const save = () => (saveGuide(at, list.value ?? []) ? say('Guía guardada para usarla sin conexión') : say('No hay espacio para guardar la guía'));
  return (
    <Page title="Qué ver cerca">
      {!list.value && !err.value && <Spinner label="Buscando monumentos, museos y miradores" />}
      {err.value && <p class="empty">{err.value}</p>}
      {offline.value && <p class="note">Sin conexión: guía guardada el {new Date(offline.value).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}. Sin fotos ni horarios al día.</p>}
      {list.value && !list.value.length && <p class="empty">No hay sitios destacados a menos de 8 km. Prueba desde otra zona del mapa.</p>}
      {list.value && list.value.length > 0 && (
        <>
          <div class="chips-row" role="radiogroup" aria-label="Qué te interesa">
            {[{ id: 'todo', label: 'Todo' }, ...sections.map((x) => ({ id: x.id, label: x.label })), ...interests].map((k) => (
              <button type="button" key={k.id} role="radio" aria-checked={pick === k.id} class={`pill ${pick === k.id ? 'on' : ''}`} onClick={() => (interest.value = k.id)}>
                {k.label}
              </button>
            ))}
          </div>
          {section && <p class="fine">{section.about}.{section.id === 'gratis' ? ' Si no se sabe el precio, el sitio no sale aquí.' : ''}</p>}
          <Row lead={<i class="dot"><Icon n="path" s={20} /></i>} title="Crear un itinerario" sub={picks.value.length ? `Automático o con tus ${picks.value.length} sitios elegidos` : 'Elige el tiempo que tienes y Atajo ordena la visita'} end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'itinerary' })} />
          {shown.map((s) => {
            const why = whyVisit(s)[0], on = isPicked(s);
            return (
              <div class="sight-row" key={s.id}>
                <button type="button" class="sight-card" onClick={() => push({ id: 'sight', sight: s })}>
                  {s.image && !offline.value ? <img src={s.image.url} alt="" loading="lazy" referrerpolicy="no-referrer" /> : <i class="sight-ph"><Icon n={KIND_ICON[s.kind]} s={30} /></i>}
                  <span class="sight-t">
                    <b>{s.name}</b>
                    <span>{KIND_NAMES[s.kind]} · {fmtDist(dist(at, s.at))}</span>
                    {why ? <span class="why">{why}</span> : s.description && <span class="dim">{s.description}</span>}
                  </span>
                </button>
                <button type="button" class={`pick ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Quitar ${s.name} de tu selección` : `Elegir ${s.name} para el itinerario`} onClick={() => togglePick(s)}>
                  <Icon n={on ? 'check' : 'plus'} s={20} />
                </button>
              </div>
            );
          })}
          {!offline.value && <Row lead={<i class="dot"><Icon n="download-simple" s={18} /></i>} title={savedGuide.value && dist(savedGuide.value.at, at) < 20000 ? 'Actualizar la guía sin conexión' : 'Guardar para usar sin conexión'} sub="Los textos de estos sitios, sin fotos" onClick={save} />}
          <p class="fine">Textos de Wikipedia (CC BY-SA 4.0) y datos de © colaboradores de OpenStreetMap. El motivo de cada sitio sale de esas fuentes.</p>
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
      {whyVisit(s, { from: at ?? undefined }).length > 0 && (
        <ul class="why-list" aria-label="Por qué visitarlo">{whyVisit(s, { from: at ?? undefined }).map((w) => <li key={w}><Icon n="check" s={16} />{w}</li>)}</ul>
      )}
      {s.summary && <p class="place-text sight-text">{s.summary}</p>}
      <div class="menu-acts">
        <Btn n="arrow-u-up-left" label="Cómo llegar" kind="main" onClick={() => directions(p)} />
        {session.value && <Btn n="plus" label="Añadir parada" onClick={() => void addStop(p)} />}
        <Btn n={isPicked(s) ? 'check' : 'plus'} label={isPicked(s) ? 'En tu selección' : 'Elegir para el itinerario'} onClick={() => togglePick(s)} />
        <Btn n="star" label={isFav(p) ? 'Quitar de favoritos' : 'Guardar'} onClick={() => toggleFav(p)} />
      </div>
      {s.summary && enabled('explore-voice') && (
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
      {s.fee && <Row lead={<Icon n="ticket" s={20} />} title={s.fee === 'gratis' ? 'Entrada gratuita' : s.price ? `Entrada: ${String(s.price).replace('.', ',')} €` : 'De pago'} sub="Según OpenStreetMap: confírmalo antes de ir" />}
      {s.wheelchair && <Row lead={<Icon n="wheelchair" s={20} />} title={s.wheelchair === 'sí' ? 'Accesible en silla de ruedas' : s.wheelchair === 'en parte' ? 'Accesible en parte' : 'No accesible en silla de ruedas'} />}
      {s.website && <Row lead={<Icon n="globe" s={20} />} title="Página oficial" sub={s.website.replace(/^https?:\/\//, '')} onClick={() => openUrl(s.website!)} />}
      {s.url && <Row lead={<Icon n="book-open" s={20} />} title="Leer más en Wikipedia" onClick={() => openUrl(s.url!)} />}
      <p class="fine">Fuentes: {s.sources.join(' y ')}. {s.sources.includes('Wikipedia') ? 'Texto de Wikipedia con licencia CC BY-SA 4.0.' : ''}</p>
    </Page>
  );
}

const BUDGETS = [{ v: -1, label: 'Cualquiera' }, { v: 0, label: 'Gratis' }, { v: 5, label: 'Hasta 5 €' }, { v: 10, label: 'Hasta 10 €' }, { v: 20, label: 'Hasta 20 €' }];

/** Salidas posibles: ahora, o mañana a las 10 (para comprobar horarios). */
function departures(now = Date.now()): { v: number; label: string }[] {
  const t = new Date(now), tomorrow = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 10, 0).getTime();
  return [{ v: 0, label: 'Sin hora' }, { v: Math.round(now / 300e3) * 300e3, label: `Ahora (${fmtClock(now)})` }, { v: tomorrow, label: 'Mañana a las 10' }];
}

export function ItineraryPage() {
  const minutes = useSignal(120), mode = useSignal<'foot' | 'bike' | 'car'>('foot'), km = useSignal(3), budget = useSignal(-1), kinds = useSignal<SightKind[]>([]);
  const days = useSignal(1), dep = useSignal(0), mine = useSignal(picks.value.length > 1), pace = useSignal<'tranquilo' | 'normal' | 'intenso'>('normal');
  const at = me() ?? view.center, list = cache?.list ?? [];
  const multi = enabled('explore-multiday'), auto = enabled('explore-itinerary');
  const it: Itinerary | null = list.length && !mine.value && auto
    ? buildItinerary(list, at, { minutes: minutes.value, mode: mode.value, maxKm: km.value, kinds: kinds.value, budget: budget.value < 0 ? undefined : budget.value, days: days.value, startAt: dep.value || undefined, pace: pace.value })
    : null;
  const go = (stops: Sight[]) => {
    // Lo que está a menos de 60 m de la salida ya se está visitando: no hace falta ruta hasta allí
    const l = stops.filter((x) => dist(at, x.at) > 60).map(asPlace);
    if (!l.length) return;
    directions(l[l.length - 1]);
    editPlan({ stops: l, mode: mode.value });
  };
  const all = [...new Set(list.map((s) => s.kind))];
  const sel = picks.value;
  return (
    <Page title="Itinerario">
      <Choice label="Qué itinerario" value={mine.value ? 'mine' : 'auto'} options={[{ v: 'auto', label: 'Automático' }, { v: 'mine', label: `Mis sitios (${sel.length})` }]} onChange={(v) => (mine.value = v === 'mine')} />
      <Choice label="Cómo te mueves" value={mode.value} options={[{ v: 'foot', label: 'A pie', n: 'person-simple-walk' }, { v: 'bike', label: 'Bici', n: 'bicycle' }, { v: 'car', label: 'Coche', n: 'car' }]} onChange={(v) => { mode.value = v; km.value = v === 'car' ? 30 : v === 'bike' ? 8 : 3; }} />
      {mine.value ? (
        <>
          {!sel.length && <p class="empty">Elige sitios con el botón + en «Qué ver cerca» o en su ficha.</p>}
          {sel.length > 1 && <Btn n="arrows-down-up" label="Ordenar por cercanía" onClick={() => { setPicks(orderVisits(sel, at)); say('Ordenados para andar menos'); }} />}
          {sel.map((s, i) => (
            <Row
              key={s.id}
              lead={<b class="num">{i + 1}</b>}
              title={s.name}
              sub={`${KIND_NAMES[s.kind]} · ${STAY[s.kind]} min de visita · a ${fmtDist(dist(i ? sel[i - 1].at : at, s.at))} del anterior`}
              end={
                <span class="reorder">
                  <Btn n="caret-up" label={`Subir ${s.name}`} hideLabel kind="plain" onClick={() => movePick(i, -1)} />
                  <Btn n="caret-down" label={`Bajar ${s.name}`} hideLabel kind="plain" onClick={() => movePick(i, 1)} />
                  <Btn n="x" label={`Quitar ${s.name}`} hideLabel kind="plain" onClick={() => togglePick(s)} />
                </span>
              }
            />
          ))}
          {sel.length > 0 && (
            <>
              <p class="fine">Recorrido en línea recta: {String(Math.round(pathKm(sel, at) * 10) / 10).replace('.', ',')} km. Visitas: unas {String(Math.round((sel.reduce((m, s) => m + STAY[s.kind], 0) / 60) * 10) / 10).replace('.', ',')} h.</p>
              <Btn n="arrow-u-up-left" label="Empezar la ruta" kind="main" onClick={() => go(sel)} />
            </>
          )}
        </>
      ) : (
        <>
          {!list.length && <p class="empty">Abre antes «Qué ver cerca» para cargar los sitios de la zona.</p>}
          {!auto && <p class="note">El itinerario automático no está disponible en tu plan. Puedes elegir tus sitios a mano.</p>}
          <Choice label="Tiempo cada día" value={minutes.value} options={[{ v: 60, label: '1 h' }, { v: 120, label: '2 h' }, { v: 240, label: '4 h' }, { v: 480, label: 'Un día' }]} onChange={(v) => (minutes.value = v)} />
          {multi && <Choice label="Días" value={days.value} options={[1, 2, 3].map((d) => ({ v: d, label: d === 1 ? '1 día' : `${d} días` }))} onChange={(v) => (days.value = v)} />}
          <label class="field">
            <span>Distancia máxima</span>
            <select value={km.value} onChange={(e) => (km.value = +e.currentTarget.value)}>{[1, 2, 3, 5, 8, 15, 30, 50].map((k) => <option key={k} value={k}>{k} km</option>)}</select>
          </label>
          <label class="field">
            <span>Salida (para comprobar horarios)</span>
            <select value={dep.value} onChange={(e) => (dep.value = +e.currentTarget.value)}>{departures().map((d) => <option key={d.v} value={d.v}>{d.label}</option>)}</select>
          </label>
          <Choice label="Presupuesto en entradas, por persona" value={budget.value} options={BUDGETS} onChange={(v) => (budget.value = v)} />
          <Choice label="Ritmo" value={pace.value} options={[{ v: 'tranquilo', label: 'Tranquilo' }, { v: 'normal', label: 'Normal' }, { v: 'intenso', label: 'Intenso' }]} onChange={(v) => (pace.value = v)} />
          {all.length > 1 && (
            <div class="chips-row" role="group" aria-label="Qué te interesa">
              {all.map((k) => (
                <button type="button" key={k} aria-pressed={kinds.value.includes(k)} class={`pill ${kinds.value.includes(k) ? 'on' : ''}`} onClick={() => (kinds.value = kinds.value.includes(k) ? kinds.value.filter((x) => x !== k) : [...kinds.value, k])}>{KIND_NAMES[k]}</button>
              ))}
            </div>
          )}
          {it && (
            <>
              <h3 class="sec">{it.stops.length ? `${it.stops.length} sitios · unas ${String(Math.round((it.minutes / 60) * 10) / 10).replace('.', ',')} h · ${it.km.toString().replace('.', ',')} km` : 'Nada cabe con esas condiciones'}</h3>
              {budget.value >= 0 && <p class="fine">Con presupuesto solo entran los sitios con precio en OpenStreetMap{it.cost !== undefined ? `: ${String(it.cost).replace('.', ',')} € en entradas conocidas` : ''}.</p>}
              {(it.byDay ?? [it.stops]).map((day, d) => (
                <div key={d}>
                  {it.byDay && <h3 class="sec">Día {d + 1}</h3>}
                  {day.map((s: Visit, i) => (
                    <>
                      {it.breaks?.filter((b) => b.day === d && (i === 0 ? false : (day[i - 1].arrive ?? 0) < b.at) && (s.arrive ?? Infinity) > b.at).map((b) => <Row key={`comida${d}`} lead={<i class="dot"><Icon n="fork-knife" s={18} /></i>} title="Pausa para comer" sub={`Hacia las ${fmtClock(b.at)} · ${b.minutes} min (no se elige restaurante)`} />)}
                      <Row
                        key={s.id}
                        lead={<b class="num">{i + 1}</b>}
                        title={s.name}
                        sub={`${s.arrive ? `${fmtClock(s.arrive)} · ` : ''}${KIND_NAMES[s.kind]} · ${s.travel} min de camino · ${s.stay} min de visita${s.hoursUnknown ? ' · horario sin datos: compruébalo antes' : ''}`}
                        onClick={() => push({ id: 'sight', sight: s })}
                      />
                    </>
                  ))}
                  {day.length > 0 && <Btn n="arrow-u-up-left" label={it.byDay ? `Empezar el día ${d + 1}` : 'Empezar la ruta'} kind="main" onClick={() => go(day)} />}
                </div>
              ))}
              <p class="fine">Los tiempos son estimaciones: camino en línea recta corregido y una duración de visita típica por tipo de sitio. {dep.value ? 'Se descartan los sitios cerrados a la hora de llegar según su horario en OpenStreetMap; los que no tienen horario se marcan.' : ''}{it.byDay ? ' Cada día sale y vuelve al punto de partida.' : ''}</p>
            </>
          )}
        </>
      )}
    </Page>
  );
}
