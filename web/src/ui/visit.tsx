/**
 * «¡Has llegado!», en un día de un viaje. La ruta espera y el mapa no está: el sitio, lo que ayuda ahora mismo (hasta qué hora está abierto, cuánto
 * se suele estar) y dos botones. No se sigue hasta que se pide.
 */
import { money } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { KIND_NAMES } from '../api/explore.ts';
import { isFree } from '../explore/sections.ts';
import { storyOf } from '../explore/media.ts';
import { fmtClock, fmtDist } from '../nav/phrases.ts';
import { openAt } from '../util/zone.ts';
import { back, me, openCategory, openPlace, push } from '../state/app.ts';
import { CATEGORIES } from '../api/overpass.ts';
import { setMark, markOf } from '../state/explore.ts';
import { fix } from '../state/location.ts';
import { conn } from '../state/net.ts';
import { endOuting, goOn, goTo, leaving, outing, skip, stopLeaving, stuck, visitNext, visitNow, type Outing } from '../state/outing.ts';
import { motorized } from '../types.ts';
import { dist } from '../util/geo.ts';
import { Btn, Icon, PlaceIcon, Row } from './kit.tsx';
import { Pic } from './sights.tsx';

const minutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
/** Todavía en marcha: a más de 10 km/h no es momento de leer. */
const rolling = () => (fix.value?.speed ?? 0) > 2.8;

export function VisitPage() {
  const o = outing.value, v = visitNow(o), next = visitNext(o), s = v?.sight, text = useSignal(s?.summary ?? s?.description ?? ''), busy = leaving.value;
  useEffect(() => {
    if (!s || text.value || conn.value === 'offline') return;
    const c = new AbortController();
    void storyOf(s, c.signal).then((x) => { if (x?.text) text.value = x.text; }).catch(() => {});
    return () => c.abort();
  }, [s?.id]);
  if (!o || !v) return null;
  const oh = s?.hours ? openAt(s.hours, s.at) : null, last = !next, quiet = rolling(), till = o.since + v.stay * 60e3, at = me();
  // Dos frases: lo demás está en su ficha
  const short = /^.{40,260}?[.!?](?=\s|$)/s.exec(text.value)?.[0] ?? text.value.slice(0, 220);
  return (
    <div class={`page visit ${quiet ? 'quiet' : ''}`} role="region" aria-label={`Has llegado a ${v.place.name}`}>
      {!quiet && s && <div class="visit-pic"><Pic s={s} css={420} /></div>}
      <div class="page-body">
        <div class="visit-h">
          <svg class="visit-ok" viewBox="0 0 64 64" width="64" height="64" aria-hidden="true"><circle cx="32" cy="32" r="29" /><path d="M19 33.5 28.5 43 46 23.5" pathLength="1" /></svg>
          <p>¡Has llegado!</p>
          <h1 tabIndex={-1}>{v.place.name}</h1>
          <small>{[s ? KIND_NAMES[s.kind] : v.place.kind, v.place.address].filter(Boolean).join(' · ')}</small>
        </div>
        {!quiet && <div class="visit-f">
          <div><Icon n="hourglass-medium" s={22} /><b>{minutes(v.stay)}</b><small>de visita, más o menos</small></div>
          <div><Icon n="clock" s={22} /><b>{fmtClock(till)}</b><small>saldrías hacia esa hora</small></div>
          {oh ? <div><Icon n="storefront" s={22} /><b class={oh.open ? 'yes' : 'no'}>{oh.open ? 'Abierto' : 'Cerrado'}</b><small>{oh.text.replace(/^(Abierto|Cerrado)[,.:]?\s*/i, '') || 'ahora'}</small></div>
            : s && (isFree(s) || s.price) ? <div><Icon n="ticket" s={22} /><b>{isFree(s) ? 'Gratis' : money(s.price!)}</b><small>la entrada; confírmalo</small></div> : null}
        </div>}
        {!quiet && short && <p class="place-text">{short}</p>}
        {!quiet && motorized(o.mode) && <Row lead={<i class="dot"><Icon n="letter-circle-p" s={20} /></i>} title="Buscar parking" sub="Alrededor de aquí" end={<Icon n="caret-right" s={18} />} onClick={() => { back(); openCategory(CATEGORIES.find((c) => c.id === 'parking')!); }} />}
        {!quiet && next && <Row lead={<i class="dot">{next.sight ? <Icon n="path" s={20} /> : <PlaceIcon n={next.place.icon} />}</i>} title={`Después: ${next.place.name}`} sub={[`Visita ${o.i + 2} de ${o.stops.length}`, at && `a ${fmtDist(dist(at, next.place.at))} en línea recta`].filter(Boolean).join(', ')} />}
        {stuck.value && <p class="note warn" role="alert">{stuck.value}</p>}
        <div class="visit-end"><Btn label="Terminar el recorrido" kind="plain" onClick={() => { endOuting(); back(); }} />{next && !busy && o.stops.length - o.i > 2 && <Btn label={`Saltar «${next.place.name}»`} kind="plain" onClick={() => void goTo(o.i + 2)} />}</div>
      </div>
      <div class="visit-go">
        <Btn n="book-open" label="Ver información del lugar" onClick={() => { if (s) { if (!markOf(s)) setMark(s, 'visitado'); push({ id: 'sight', sight: s }); } else openPlace(v.place, { fly: false }); }} />
        {busy ? <button type="button" class="btn main wait" aria-live="polite" onClick={stopLeaving}><i /><span>Calculando el camino. Tocar para cancelar</span></button>
          : <Btn n={last ? 'check' : 'navigation-arrow'} label={last ? 'Terminar el día' : 'Continuar ruta'} kind="main" onClick={() => void goOn()} />}
      </div>
    </div>
  );
}

/** El día en marcha, en la pantalla de inicio: dónde se iba y cómo seguir. */
export function OutingCard() {
  const o = outing.value, v = visitNow(o);
  if (!o || !v || o.state === 'going') return null;
  const inside = o.state === 'here';
  return (
    <div class="outing">
      <button type="button" class="outing-t" onClick={() => (inside ? push({ id: 'visit' }) : undefined)}>
        <i>{o.i + 1}/{o.stops.length}</i>
        <span><b>{inside ? `Estás en ${v.place.name}` : `Siguiente: ${v.place.name}`}</b><small>{o.name}, día {o.day}</small></span>
      </button>
      {stuck.value && <p class="note warn">{stuck.value}</p>}
      <div class="outing-b"><Btn n="navigation-arrow" label={leaving.value ? 'Calculando…' : inside ? (visitNext(o) ? 'Continuar ruta' : 'Terminar el día') : 'Seguir'} kind="main" disabled={leaving.value} onClick={() => void goOn()} /><Btn label="Dejarlo" onClick={() => endOuting()} /></div>
    </div>
  );
}
export const outingMenu = (o: Outing | null) => (o?.state === 'going' && visitNext(o) ? { title: `Saltar «${visitNow(o)!.place.name}»`, sub: `Seguir hacia ${visitNext(o)!.place.name}`, run: () => void skip() } : null);
