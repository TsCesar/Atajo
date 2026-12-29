import { useSignal } from '@preact/signals';
import { Component, type ComponentChildren } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { HARD, KIND_NAMES, stayOf, walkTime, whyVisit, type Sight, type SightKind } from '../api/explore.ts';
import type { Happening } from '../api/events.ts';
import { countryAt, countryName, whereOf } from '../api/world.ts';
import { regionWord } from '../atlas/names.ts';
import { cancelGuide, deleteGuide, guideJob, guides, loadGuides, photoUrl, saveGuide } from '../explore/guides.ts';
import { commonsThumb, thumbFor, deepStory, factsOf, photosOf, storyOf, type Photo, type Story } from '../explore/media.ts';
import { isFree, SECTIONS, TYPES } from '../explore/sections.ts';
import { findWorld, type Dest, type Finds } from '../explore/find.ts';
import { exactLine, joined, roughLine, trailRoute } from '../explore/trails.ts';
import { closest, homeCountry, placeOf, type SightScope } from '../explore/sights.ts';
import { view } from '../map/view.ts';
import { host } from '../native/bridge.ts';
import { fmtDist, fmtN } from '../nav/phrases.ts';
import type { Where } from '../search/intent.ts';
import { fold } from '../search/text.ts';
import { back, destination, directions, home, me, openCategory, openPlace, plan, push, say, screen, sightsFamily, type Screen } from '../state/app.ts';
import { regionArea } from '../state/nearby.ts';
import { visitOf } from '../state/trip.ts';
import { collections, deleteCollection, inCollection, isPicked, loadTour, marks, markOf, newCollection, picks, sameScope, setMark, setPicks, toggleIn, togglePick, tour } from '../state/explore.ts';
import { enabled } from '../state/features.ts';
import { guide, pauseGuide, play, repeatGuide, resumeGuide, stopGuide } from '../state/guide.ts';
import { addStop, nav, session, start } from '../state/nav.ts';
import { conn, netInfo } from '../state/net.ts';
import { isFav, settings, toggleFav } from '../state/settings.ts';
import { CATEGORIES } from '../api/overpass.ts';
import type { Place } from '../types.ts';
import { bboxOf, dist, type LngLat } from '../util/geo.ts';
import { prettyHours } from '../util/hours.ts';
import { openAt } from '../util/zone.ts';
import { Btn, Icon, Modal, PlaceIcon, Row, Sheet, Spinner, type IconName } from './kit.tsx';
import { Page } from './panels.tsx';
import { openUrl } from './place.tsx';
import { farabouts } from './whereabouts.ts';
import { Scout } from './discover.tsx';
import { Scene } from './scene.tsx';
import { KeptTrips } from './trip.tsx';

export const KIND_ICON: Record<SightKind, IconName> = { historia: 'castle-turret', cultura: 'book-open', religioso: 'church', naturaleza: 'tree', mirador: 'binoculars', ocio: 'star', gastronomia: 'fork-knife', sendero: 'person-simple-walk', otro: 'map-pin' };
const here = (): LngLat => me() ?? view.center;
/** «8,4 km · unas 2 h 10 min · circular» */
const trailText = (t: NonNullable<Sight['trail']>) => [`${t.km.toFixed(1).replace('.', ',').replace(',0', '')} km`, `unas ${minutes(walkTime(t))}`, t.up ? `${fmtN(t.up)} m de subida` : '', t.ring ? 'circular' : ''].filter(Boolean).join(' · ');
const where = (s: Sight) => { const m = me(); return m && dist(m, s.at) < 400000 ? fmtDist(dist(m, s.at)) : s.town ?? ''; };

/** Avisa cuando algo se va a ver. En una fila de tarjetas, avisa también a las dos siguientes: al pasarla, la foto ya está. */
const shows = new WeakMap<Element, () => void>(), reveal = (el: Element) => { shows.get(el)?.(); shows.delete(el); eye?.unobserve(el); };
const eye = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((l) => {
  for (const x of l) if (x.isIntersecting) for (let c: Element | null = x.target, card = c.closest('.xcard'), n = 0; c; n++) { reveal(c); card = card?.nextElementSibling ?? null; c = n < 2 && card ? card.querySelector('.pic') : null; }
}, { rootMargin: '360px 120px' });
/** Foto de un sitio: de Commons, de una guía guardada o, si no hay o falla, un dibujo de su tipo. `css`: lo ancha que se ve. No se pide hasta que hace falta. */
export function Pic({ s, css = 180, class: c }: { s: Sight; css?: number; class?: string }) {
  const bad = useSignal(false), local = useSignal<string | null>(null), on = useSignal(!eye), el = useRef<HTMLElement>(null), url = s.image?.url;
  useEffect(() => { bad.value = false; local.value = null; if (url?.startsWith('guia:')) void photoUrl(url.slice(5)).then((u) => (local.value = u)); }, [url]);
  const wait = settings.value.photosWifi && !!netInfo.value.metered;
  const src = !url || (wait && !url.startsWith('guia:')) ? null : url.startsWith('guia:') ? local.value : s.image!.file ? commonsThumb(s.image!.file, thumbFor(css, devicePixelRatio || 1)) : url;
  useEffect(() => { const e = el.current; if (on.value || !e || !eye) return; shows.set(e, () => (on.value = true)); eye.observe(e); return () => { shows.delete(e); eye.unobserve(e); }; }, [src, on.value]);
  if (!src || bad.value) return <Scene s={s} class={c} />;
  return on.value ? <img class={`pic ${c ?? ''}`} src={src} alt="" decoding="async" referrerpolicy="no-referrer" onLoad={(e) => e.currentTarget.classList.add('in')} onError={() => (bad.value = true)} /> : <i ref={el} class={`pic hold ${c ?? ''}`} />;
}
const Tag = ({ s }: { s: Sight }) => {
  const m = markOf(s), t = m === 'visitado' ? 'Visitado' : m === 'pendiente' ? 'Pendiente' : s.heritage?.includes('UNESCO') ? 'UNESCO' : isFree(s) ? 'Gratis' : '';
  return t ? <span class={`card-tag ${m ?? ''}`}>{t}</span> : null;
};
export const Card = ({ s, big }: { s: Sight; big?: boolean }) => (
  <button type="button" class={`xcard ${big ? 'big' : ''}`} onClick={() => push({ id: 'sight', sight: s })}>
    <Pic s={s} css={big ? 315 : 180} />
    <Tag s={s} />
    <span class="xcard-t"><b>{s.name}</b><small>{(s.trail ? [`${s.trail.km.toFixed(1).replace('.', ',').replace(',0', '')} km`, s.trail.ring ? 'circular' : '', where(s)] : [KIND_NAMES[s.kind], where(s)]).filter(Boolean).join(' · ')}</small></span>
  </button>
);
/** No se vuelve a pintar si lo que enseña es lo mismo (`sig`): la guía llega por partes y casi todo sigue igual. */
class Keep extends Component<{ sig: string; draw: () => ComponentChildren }> {
  shouldComponentUpdate(n: { sig: string }) { return n.sig !== this.props.sig; }
  render() { return this.props.draw(); }
}
/**
 * Lo que queda más abajo se pinta cuando el teléfono no tiene otra cosa que hacer, o antes si se llega a ello. Con cien tarjetas de golpe, la guía
 * paraba la pantalla más de un segundo en un teléfono modesto.
 */
function Later({ k, h, children }: { /** qué turno le toca: 0, ya */ k: number; h: number; children: () => ComponentChildren }) {
  const on = useSignal(k <= 0), el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (on.value) return;
    const go = () => { on.value = true; io.disconnect(); }, io = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) go(); }, { rootMargin: '600px 0px' });
    io.observe(el.current!);
    let id = 0; const t = window.setTimeout(() => { id = typeof requestIdleCallback === 'function' ? requestIdleCallback(go, { timeout: 1500 }) : window.setTimeout(go, 0); }, 60 * k);
    return () => { io.disconnect(); clearTimeout(t); if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id); };
  }, []);
  return <>{on.value ? children() : <div ref={el} style={{ height: `${h}px` }} />}</>;
}
/** Las tarjetas de una fila: primero las que caben, y las demás enseguida. */
function Cards({ list, big }: { list: Sight[]; big?: boolean }) {
  const all = useSignal(false);
  useEffect(() => { const t = setTimeout(() => (all.value = true), 350); return () => clearTimeout(t); }, []);
  const l = list.slice(0, all.value ? 12 : 4);
  return <Keep sig={l.map((s) => `${s.id}${s.image ? 1 : 0}`).join()} draw={() => l.map((s) => <Card key={s.id} s={s} big={big} />)} />;
}
export function Carousel({ title, about, n, onMore, children }: { title: string; about?: string; n?: number; onMore?: () => void; children: ComponentChildren }) {
  return (
    <section class="xsec">
      <div class="xsec-h"><h2>{title}</h2>{onMore && <button type="button" class="link" onClick={onMore}>Ver todo{n ? ` (${fmtN(n)})` : ''}</button>}</div>
      {about && <p class="xsec-a">{about}</p>}
      <div class="carousel">{children}</div>
    </section>
  );
}
export const SightRow = ({ s }: { s: Sight }) => {
  const on = isPicked(s), why = whyVisit(s)[0];
  return (
    <div class="sight-row">
      <button type="button" class="sight-card" onClick={() => push({ id: 'sight', sight: s })}>
        <Pic s={s} css={126} />
        <span class="sight-t">
          <b>{s.name}</b>
          <span>{[KIND_NAMES[s.kind], where(s)].filter(Boolean).join(' · ')}</span>
          {s.trail ? <span class="dim">{trailText(s.trail)}</span> : why ? <span class="why">{why}</span> : s.description && <span class="dim">{s.description}</span>}
        </span>
      </button>
      <button type="button" class={`pick ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? `Quitar ${s.name} de tu itinerario` : `Añadir ${s.name} a tu itinerario`} onClick={() => togglePick(s)}><Icon n={on ? 'check' : 'plus'} s={20} /></button>
    </div>
  );
};
/** Lista larga por entregas: no se crean cientos de fotos de golpe. */
export function SightList({ list }: { list: Sight[] }) {
  const n = useSignal(30);
  useEffect(() => { n.value = 30; }, [list[0]?.id, list.length]);
  return <><div class="srows">{list.slice(0, n.value).map((s) => <SightRow key={s.id} s={s} />)}</div>{list.length > n.value && <Btn n="caret-down" label={`Mostrar más (${list.length - n.value})`} class="more" onClick={() => (n.value += 40)} />}</>;
}
const DAY = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
const EventRow = ({ e }: { e: Happening }) => {
  const today = new Date().toLocaleDateString('sv-SE'), one = e.from === e.to;
  return <Row lead={<i class="dot"><Icon n="calendar-blank" s={18} /></i>} title={e.title} sub={[one ? DAY(e.from) : e.from <= today ? `Hasta el ${DAY(e.to)}` : `Del ${DAY(e.from)} al ${DAY(e.to)}`, e.time && e.time.length < 40 ? e.time : '', e.place, e.price && e.price.length < 40 ? e.price : ''].filter(Boolean).join(' · ')} end={e.url ? <Icon n="caret-right" s={18} /> : undefined} onClick={() => push({ id: 'place', loading: false, place: { id: `ev:${e.id}`, name: e.title, kind: [e.kind ?? 'Actividad', one ? DAY(e.from) : `hasta el ${DAY(e.to)}`].join(', '), icon: 'attraction', at: e.at, address: [e.place, e.town].filter(Boolean).join(', ') || undefined, tags: { ...(e.url ? { website: e.url } : {}), ...(e.time ? { 'atajo:hora': e.time } : {}), ...(e.price ? { charge: e.price } : {}) } } })} />;
};

const SCOPES: { k: SightScope['k'] | 'map'; label: string; n: IconName }[] = [
  { k: 'near', label: 'Cerca de ti', n: 'navigation-arrow' }, { k: 'muni', label: 'Todo el municipio', n: 'buildings' }, { k: 'region', label: 'Provincia', n: 'map-trifold' }, { k: 'country', label: 'País', n: 'flag' },
  { k: 'route', label: 'En mi ruta', n: 'path' }, { k: 'dest', label: 'En el destino', n: 'flag-checkered' }, { k: 'map', label: 'En el mapa', n: 'crosshair-simple' },
];
function scopeFor(k: SightScope['k'], at: LngLat): SightScope | null {
  const route = session.value?.route ?? plan.value.routes[plan.value.sel];
  if (k === 'route') return route ? { k, line: route.line, from: session.value ? nav.value?.d ?? 0 : 0 } : null;
  if (k === 'dest') { const d = destination(); return d ? { k, at: d, name: plan.value.stops[plan.value.stops.length - 1]?.name ?? 'Destino' } : null; }
  if (k === 'country') return { k, cc: homeCountry(at), at };
  return { k, at } as SightScope;
}

/** «Qué ver cerca»: la guía de un sitio. La misma pantalla desde cualquier acceso. */
export function SightsPage({ scope, self }: { scope?: SightScope; /** su sitio en la pila: puede haber varias abiertas, cada una con lo suyo */ self: Screen }) {
  const q = useSignal(''), t = tour.value, box = useRef<HTMLInputElement>(null), mine = useRef<SightScope | null>(scope ?? null);
  /** Cada pantalla de estas es la guía de un sitio: al volver a ella, vuelve la suya. */
  const load = (s: SightScope) => { mine.current = s; void loadTour(s); };
  useEffect(() => { if (scope) load(scope); else if (t && /^(near|muni|region)$/.test(t.scope.k) && !('name' in t.scope && t.scope.name) && dist(t.at, here()) < 1500 && !t.error) mine.current = t.scope; else load({ k: 'near', at: here() }); void loadGuides(); }, []);
  const top = screen.value;
  useEffect(() => { if (top === self && mine.current && tour.value && !sameScope(tour.value.scope, mine.current)) void loadTour(mine.current); }, [top]);
  useEffect(() => { if (sightsFamily.value && t && !t.loading) { sightsFamily.value = false; push({ id: 'sightlist', section: 'familia' }); } }, [t?.loading]);
  const all = t?.list ?? [], food = t?.food;
  const secs = useMemo(() => SECTIONS.map((x) => ({ ...x, l: x.id === 'gastronomia' ? [...x.pick(all), ...(food ?? [])] : x.pick(all) })).filter((x) => x.l.length > (/^(imprescindibles|senderos)$/.test(x.id) ? 0 : 1)), [all, food]);
  const types = useMemo(() => TYPES.map((x) => ({ id: x.id, label: x.label, n: x.pick(all).length })).filter((x) => x.n > 0), [all]);
  if (!t) return <Page title="Qué ver cerca"><Spinner label="Preparando la guía" /></Page>;
  const at = t.scope.k === 'near' ? here() : t.at, name = t.scope.k === 'near' ? '' : t.area || (t.scope.k === 'country' ? countryName(t.scope.cc) : t.scope.k === 'route' ? 'tu ruta' : '');
  const go = (k: SightScope['k'] | 'map') => {
    const s: SightScope | null = k === 'map' ? { k: 'dest', at: view.center, name: 'esta zona del mapa' } : scopeFor(k, k === 'near' || t.scope.k === 'route' || t.scope.k === 'near' ? here() : t.at);
    if (s) load(s);
  };
  const onMap = (x: SightScope) => x.k === 'dest' && x.name === 'esta zona del mapa', scopes = SCOPES.filter((s) => s.k === 'map' || scopeFor(s.k, at)), is = (k: string) => (k === 'map' ? onMap(t.scope) : t.scope.k === k && !onMap(t.scope));
  const to = (d: Dest) => { q.value = ''; box.current?.blur(); load(d.k === 'town' ? { k: 'muni', at: d.at, name: d.name, cc: d.cc } : d.k === 'country' ? { k: 'country', cc: d.cc, at: t.at } : { k: 'region', at: t.at, name: d.name, named: (sig) => regionArea(d.name, d.cc, t.at, sig ?? new AbortController().signal) }); };
  const save = () => { const id = `g${t.at.map((x) => x.toFixed(2)).join('_')}${t.scope.k}`; void saveGuide(id, name || 'Alrededores', t.at, all, t.ver).then((g) => say(`Guía guardada: ${g.n} sitios y ${g.photos} fotos`)).catch((e) => e?.name !== 'AbortError' && say('No se ha podido guardar la guía')); };
  const job = guideJob.value;
  return (
    <Page wide title={name ? `Qué ver en ${name}` : 'Qué ver cerca'}>
      <label class="search-field world"><Icon n="magnifying-glass" s={20} /><input ref={box} type="search" enterkeyhint="search" autocomplete="off" spellcheck={false} placeholder="Ciudad o monumento de cualquier país" aria-label="Buscar qué ver en cualquier lugar del mundo" value={q.value} onInput={(e) => (q.value = e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />{q.value && <Btn n="x" label="Borrar" hideLabel kind="plain" onClick={() => { q.value = ''; box.current?.focus(); }} />}</label>
      {q.value.trim().length > 1 ? <WorldFinds q={q.value.trim()} list={all} onDest={to} onKind={(w, type) => { q.value = ''; box.current?.blur(); const s = scopeOfWhere(w, t.at); if (s) { load(s); push({ id: 'sightlist', section: type }); } }} /> : <>
      <div class="scopes" role="radiogroup" aria-label="Dónde">
        {scopes.map((s) => <button type="button" key={s.k} role="radio" aria-checked={is(s.k)} class={is(s.k) ? 'on' : ''} onClick={() => go(s.k)}><Icon n={s.n} s={18} />{s.k === 'region' ? ((x) => x[0].toUpperCase() + x.slice(1))(regionWord(whereOf(at).cc)) : s.label}</button>)}
      </div>
      {t.saved && <p class="note">Sin conexión: guía guardada el {new Date(t.saved).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}. Comprueba los horarios cuando puedas.</p>}
      {t.error && <div class="fail"><p>{t.error}</p><Btn n="arrows-clockwise" label="Volver a intentarlo" onClick={() => void loadTour(t.scope, true)} /></div>}
      {t.loading && !all.length && <div class="scouting"><Scout /><p role="status">{t.area ? `Descubriendo qué ver en ${t.area}` : 'Descubriendo qué ver'}</p></div>}
      {!t.loading && !t.error && !all.length && <p class="empty">No hay sitios destacados aquí. {`Prueba con la ${regionWord(whereOf(at).cc)} o con otro lugar.`}</p>}
      {!t.loading && !all.length && (
        <>
          <KeptTrips />
          {(guides.value.length > 0 || picks.value.length > 0 || marks.value.length > 0) && <Row lead={<i class="dot"><Icon n="bookmark-simple" s={18} /></i>} title="Mis sitios" sub="Pendientes, visitados, colecciones y guías guardadas" onClick={() => push({ id: 'mysights' })} />}
        </>
      )}
      {all.length > 0 && (
        <>
          <div class="xtools">
            <Btn n="path" label={picks.value.length ? `Itinerario (${picks.value.length})` : 'Crear itinerario'} kind="main" onClick={() => push({ id: 'itinerary' })} />
            <Btn n="map-trifold" label="Mapa" onClick={() => push({ id: 'sightsmap' })} />
            <Btn n="bookmark-simple" label="Mis sitios" onClick={() => push({ id: 'mysights' })} />
          </div>
          {types.length > 2 && <div class="chips-row scroll" role="group" aria-label="Por tipo de sitio">{types.map((x) => <button type="button" class="pill" key={x.id} onClick={() => push({ id: 'sightlist', section: x.id })}>{x.label} <small>{fmtN(x.n)}</small></button>)}</div>}
              {secs.map((x, i) => <Later key={x.id} k={i - 1} h={290}>{() => <Carousel title={x.label} about={x.about} n={x.l.length} onMore={() => push({ id: 'sightlist', section: x.id })}><Cards list={x.l} big={i === 0} /></Carousel>}</Later>)}
              {t.events.length > 0 && <section class="xsec"><div class="xsec-h"><h2>Estos días</h2>{t.events.length > 5 && <button type="button" class="link" onClick={() => push({ id: 'sightlist', section: 'agenda' })}>Ver todo ({t.events.length})</button>}</div>{t.events.slice(0, 5).map((e) => <EventRow key={e.id} e={e} />)}</section>}
              {t.away.length > 0 && <Carousel title="Escapadas" about="A menos de 110 km" n={t.away.length} onMore={() => push({ id: 'sightlist', section: 'escapadas' })}><Cards list={t.away} /></Carousel>}
              <h3 class="sec">Más</h3>
              <Row lead={<i class="dot"><Icon n="list" s={18} /></i>} title={`Ver los ${fmtN(all.length)} sitios`} sub="De más a menos destacados" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'sightlist', section: 'todo' })} />
              {job ? <Row lead={<i class="dot"><Icon n="download-simple" s={18} /></i>} title={`Guardando la guía: ${Math.round((job.done / Math.max(1, job.total)) * 100)} %`} end={<Btn n="x" label="Cancelar" hideLabel kind="plain" onClick={cancelGuide} />} /> : !t.saved && <Row lead={<i class="dot"><Icon n="download-simple" s={18} /></i>} title="Descargar esta guía" sub="Textos y una foto de cada sitio, para usarla sin conexión" onClick={save} />}
          <p class="fine">Textos de Wikipedia (CC BY-SA 4.0). El autor y la licencia de cada foto están en su ficha.{t.eventsCredit ? ` Agenda: ${t.eventsCredit}.` : ''}</p>
        </>
      )}
      </>}
    </Page>
  );
}

/** De lo que dice una frase («de Escocia») a la guía que hay que abrir. */
const scopeOfWhere = (w: Where | null, at: LngLat): SightScope | null => (w?.kind === 'place' && w.at ? { k: 'muni', at: w.at, name: w.name, cc: w.cc } : w?.kind === 'country' ? { k: 'country', cc: w.cc, at } : w?.kind === 'region' ? { k: 'region', at, ...(w.name ? { name: w.name, named: (sig) => regionArea(w.name!, w.cc ?? 'ES', at, sig ?? new AbortController().signal) } : {}) } : null);
const NOTHING: Finds = { dests: [], known: null, near: [], home: [], abroad: [], done: false, failed: false };
/** Lo que se encuentra en todo el mundo con lo escrito: primero lo de esta guía, luego ciudades y regiones, y los monumentos por lo lejos que están. */
function WorldFinds({ q, list, onDest, onKind }: { q: string; list: Sight[]; onDest: (d: Dest) => void; onKind: (w: Where | null, type: string) => void }) {
  const f = useSignal<Finds>(NOTHING), opening = useSignal(''), at = me() ?? view.center, home = countryAt(at) ?? 'ES';
  useEffect(() => {
    const c = new AbortController(), t = setTimeout(() => void findWorld(q, me() ?? view.center, c.signal, (x) => (f.value = x)), 260);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  const x = f.value, w = fold(q), mine = w.length > 1 ? list.filter((s) => fold(`${s.name} ${s.alt ?? ''}`).includes(w)).slice(0, 8) : [], rest = (l: Place[]) => l.filter((p) => !mine.some((s) => s.id === p.id || (s.name === p.name && dist(s.at, p.at) < 300)));
  const open = async (p: Place) => { if (opening.value) return; opening.value = p.id; const s = await visitOf(p).catch(() => null); opening.value = ''; if (s) push({ id: 'sight', sight: s.town || !p.address ? s : { ...s, address: p.address } }); };
  const row = (p: Place) => {
    return <Row key={p.id} lead={<i class="dot"><PlaceIcon n={p.icon} s={20} /></i>} title={p.name} sub={[p.kind, farabouts(p, home)].filter(Boolean).join(' · ')} end={opening.value === p.id ? <i class="spin" /> : dist(at, p.at) < 400000 ? fmtDist(dist(at, p.at)) : <Icon n="caret-right" s={18} />} onClick={() => void open(p)} />;
  };
  const near = rest(x.near), own = rest(x.home), away = rest(x.abroad), none = x.done && !mine.length && !x.dests.length && !x.known && !near.length && !own.length && !away.length && !x.kind;
  const best = x.known && <><h3 class="sec">El más conocido</h3>{row(x.known)}</>;
  return (
    <div class="finds">
      {x.known?.quality === 'exact' && best}
      {x.kind && <Row class="ask" lead={<i class="dot pink"><Icon n="binoculars" s={18} /></i>} title={`${x.kind.label} en ${(x.kind.where as { name?: string }).name ?? 'ese lugar'}`} sub="Todos los de la guía de allí" end={<Icon n="caret-right" s={18} />} onClick={() => onKind(x.kind!.where, x.kind!.type)} />}
      {mine.length > 0 && <><h3 class="sec">En esta guía</h3><SightList list={mine} /></>}
      {x.known && x.known.quality !== 'exact' && best}
      {x.dests.length > 0 && <><h3 class="sec">Qué ver en</h3>{x.dests.map((d) => <Row key={`${d.k}${d.name}${d.cc}`} lead={<i class="dot"><Icon n={d.k === 'town' ? 'buildings' : d.k === 'country' ? 'flag' : 'map-trifold'} s={18} /></i>} title={d.name} sub={d.sub} end={<Icon n="caret-right" s={18} />} onClick={() => onDest(d)} />)}</>}
      {near.length > 0 && <><h3 class="sec">Cerca de ti</h3>{near.map(row)}</>}
      {own.length > 0 && <><h3 class="sec">{near.length || mine.length ? 'En otras ciudades' : `En ${countryName(home)}`}</h3>{own.map(row)}</>}
      {away.length > 0 && <><h3 class="sec">En otros países</h3>{away.map(row)}</>}
      {!x.done && <p class="s-status" aria-live="polite"><i />Buscando en todo el mundo</p>}
      {none && <p class="empty">{x.failed ? 'No se ha podido buscar: comprueba la conexión.' : conn.value === 'offline' ? 'Sin conexión solo se busca en lo que tengas descargado.' : `Nada que ver con el nombre «${q}». Prueba con la ciudad, o con otro nombre.`}</p>}
    </div>
  );
}

/** «Ver todo» de una sección. */
export function SightListPage({ section }: { section: string }) {
  const t = tour.value, x = [...SECTIONS, ...TYPES].find((s) => s.id === section);
  if (!t) return null;
  if (section === 'agenda') return <Page title="Estos días">{t.events.map((e) => <EventRow key={e.id} e={e} />)}<p class="fine">Agenda: {t.eventsCredit}. Confirma fecha y hora en la página de cada acto.</p></Page>;
  const l = section === 'todo' ? t.list : section === 'escapadas' ? t.away : x ? [...x.pick(t.list), ...(section === 'gastronomia' ? t.food : [])] : [];
  return <Page wide title={section === 'todo' ? 'Todos los sitios' : section === 'escapadas' ? 'Escapadas' : x?.label ?? ''}>{x && <p class="fine">{x.about}.</p>}{t.loading && !l.length ? <Spinner label="Buscando" /> : l.length ? <SightList list={l} /> : <p class="empty">No hay sitios de este tipo aquí.</p>}</Page>;
}

/** Los sitios de la guía en el mapa, con sus tarjetas debajo. */
export function SightsMap() {
  const t = tour.value, l = (t?.list ?? []).slice(0, 180);
  useEffect(() => {
    view.showPlaces(l.map((s) => ({ p: placeOf(s) })));
    if (l.length) view.bounds(bboxOf(l.slice(0, 60).map((s) => s.at)), { maxZoom: 15.5 });
    return () => view.showPlaces([]);
  }, [t?.list]);
  return (
    <Sheet id="sightsmap" half={0.42} full={false} head={<div class="place"><div class="place-top"><div><h1>{l.length} sitios{t?.area ? ` en ${t.area}` : ''}</h1><p class="place-kind">Toca un icono del mapa o una tarjeta</p></div><Btn n="x" label="Cerrar el mapa" hideLabel onClick={back} /></div><div class="carousel tight">{l.slice(0, 40).map((s) => <Card key={s.id} s={s} />)}</div></div>} />
  );
}

/** El recorrido de una ruta a pie, en el mapa: se ve, se va al inicio o se sigue andando. */
export function TrailMap({ s }: { s: Sight }) {
  const busy = useSignal(true), none = useSignal(false), asking = useSignal(false), t = s.trail!;
  useEffect(() => {
    const c = new AbortController();
    void roughLine(s, c.signal).catch(() => []).then((l) => {
      if (c.signal.aborted) return;
      busy.value = false; none.value = !l.length;
      if (!l.length) return void view.bounds(bboxOf([s.at]), { maxZoom: 14 });
      view.showRoutes([trailRoute(s, joined(l))], 0, [{ at: s.at, icon: 'marker' }]);
      view.bounds(bboxOf(l.flat()), { maxZoom: 15 });
    });
    return () => { c.abort(); if (!session.value) view.showRoutes([], 0); };
  }, [s.id]);
  const follow = async () => {
    asking.value = true;
    const l = await exactLine(s).catch(() => null);
    asking.value = false;
    if (!l) return say(conn.value === 'offline' ? 'Para seguirla andando hace falta el trazado exacto, y sin conexión no se puede pedir.' : 'No se ha podido leer el trazado exacto. En el mapa ves por dónde va; para guiarte haría falta completo.');
    const r = trailRoute(s, l), m = me();
    // Se puede empezar por cualquier punto del sendero, pero no desde casa
    if (m && (r.line.project(m)?.off ?? 1e9) > 400) return say(`La ruta empieza a ${fmtDist(dist(m, s.at))} de aquí. Ve primero al inicio.`, 'Cómo llegar', () => directions(placeOf(s)));
    home(); view.showRoutes([r], 0, [{ at: l[l.length - 1], icon: 'flag-checkered' }]); start(r, [{ ...placeOf(s), at: l[l.length - 1] }], false, true);
  };
  return (
    <Sheet id="trail" half={0.4} full={false} head={
      <div class="place">
        <div class="place-top"><div><h1>{s.name}</h1><p class="place-kind">{[t.ref, trailText(t)].filter(Boolean).join(' · ')}</p></div><Btn n="x" label="Cerrar el recorrido" hideLabel onClick={back} /></div>
        {busy.value ? <Spinner label="Leyendo el recorrido" /> : <p class="fine">{none.value ? 'No consta el recorrido en los datos: se marca el inicio.' : `La línea va simplificada${t.gaps ? ' y al mapa le faltan trozos de esta ruta' : ''}: sobre el terreno manda la señalización.`}</p>}
        <div class="acts wrap"><Btn n="navigation-arrow" label="Cómo llegar al inicio" kind="main" onClick={() => directions(placeOf(s))} />{!t.gaps && <Btn n="person-simple-walk" label={asking.value ? 'Pidiendo el trazado' : 'Seguirla andando'} disabled={asking.value} onClick={() => void follow()} />}</div>
      </div>} />
  );
}

/** Pendientes, visitados, colecciones y guías descargadas. */
export function MySights() {
  const tab = useSignal<'pendiente' | 'visitado' | 'colecciones' | 'guias'>('pendiente'), open = useSignal(''), name = useSignal('');
  useEffect(() => void loadGuides(), []);
  const l = marks.value.filter((m) => m.k === tab.value).map((m) => m.s), n = (k: string) => marks.value.filter((m) => m.k === k).length;
  const tabs: { k: typeof tab.value; label: string }[] = [{ k: 'pendiente', label: `Pendientes (${n('pendiente')})` }, { k: 'visitado', label: `Visitados (${n('visitado')})` }, { k: 'colecciones', label: `Colecciones (${collections.value.length})` }, { k: 'guias', label: `Guías (${guides.value.length})` }];
  return (
    <Page wide title="Mis sitios">
      <div class="scopes" role="tablist">{tabs.map((x) => <button type="button" role="tab" key={x.k} aria-selected={tab.value === x.k} class={tab.value === x.k ? 'on' : ''} onClick={() => (tab.value = x.k)}>{x.label}</button>)}</div>
      {(tab.value === 'pendiente' || tab.value === 'visitado') && (l.length ? <><SightList list={l} />{tab.value === 'pendiente' && l.length > 1 && <Btn n="path" label="Crear un itinerario con ellos" class="more" onClick={() => { setPicks(l); push({ id: 'itinerary' }); }} />}</> : <p class="empty">{tab.value === 'pendiente' ? 'Marca «Quiero ir» en la ficha de un sitio y aparecerá aquí.' : 'Marca «Ya he estado» en la ficha de un sitio para llevar la cuenta.'}</p>)}
      {tab.value === 'colecciones' && (
        <>
          <form class="other-muni" onSubmit={(e) => { e.preventDefault(); if (!name.value.trim()) return; newCollection(name.value); name.value = ''; }}><input type="text" placeholder="Nombre de una colección nueva" aria-label="Nombre de la colección" value={name.value} onInput={(e) => (name.value = e.currentTarget.value)} /><button type="submit" class="btn main"><span>Crear</span></button></form>
          {collections.value.map((c) => (
            <div key={c.id}>
              <Row lead={c.list[0] ? <span class="mini"><Pic s={c.list[0]} css={70} /></span> : <i class="dot"><Icon n="bookmark-simple" s={18} /></i>} title={c.name} sub={`${c.list.length} ${c.list.length === 1 ? 'sitio' : 'sitios'}`} end={<Icon n={open.value === c.id ? 'caret-up' : 'caret-down'} s={18} />} onClick={() => (open.value = open.value === c.id ? '' : c.id)} />
              {open.value === c.id && <>{c.list.length ? <SightList list={c.list} /> : <p class="empty">Añade sitios desde su ficha.</p>}<div class="dl-acts pad">{c.list.length > 1 && <Btn n="path" label="Itinerario" onClick={() => { setPicks(c.list); push({ id: 'itinerary' }); }} />}<Btn n="trash" label="Borrar la colección" onClick={() => { const old = c; deleteCollection(c.id); say(`«${old.name}» borrada`, 'Deshacer', () => { const x = newCollection(old.name); for (const s of old.list) toggleIn(x.id, s); }); }} /></div></>}
            </div>
          ))}
          {!collections.value.length && <p class="empty">Agrupa sitios: «Fin de semana», «Con los niños», «Verano en Galicia»…</p>}
        </>
      )}
      {tab.value === 'guias' && (guides.value.length ? guides.value.map((g) => <Row key={g.id} lead={<i class="dot"><Icon n="book-open" s={18} /></i>} title={g.name} sub={`${g.n} sitios, ${g.photos} fotos · ${(g.bytes / 1e6).toFixed(1).replace('.', ',')} MB · guardada el ${new Date(g.saved).toLocaleDateString('es-ES')}`} end={<Btn n="trash" label={`Borrar la guía ${g.name}`} hideLabel kind="plain" onClick={(e) => { e.stopPropagation(); void deleteGuide(g.id); }} />} onClick={() => { void openGuide(g.id); }} />) : <p class="empty">Descarga una guía desde «Qué ver cerca» para llevarla sin conexión.</p>)}
    </Page>
  );
}
async function openGuide(id: string) {
  const { readGuide } = await import('../explore/guides.ts'), g = await readGuide(id);
  if (!g) return;
  tour.value = { scope: { k: 'near', at: g.at }, list: g.list, area: g.name, at: g.at, loading: false, error: '', saved: g.saved, ver: g.ver, food: [], away: [], events: [], eventsCredit: '' };
  back();
}

/** Galería a pantalla completa, con autor y licencia. */
function Viewer({ photos, at, onClose }: { photos: Photo[]; at: number; onClose: () => void }) {
  const i = useSignal(at), el = useRef<HTMLDivElement>(null);
  useEffect(() => { el.current!.scrollLeft = at * el.current!.clientWidth; }, []);
  const p = photos[i.value];
  return (
    <div class="viewer" role="dialog" aria-modal="true" aria-label="Fotos">
      <div class="viewer-s" ref={el} onScroll={() => { const n = Math.round(el.current!.scrollLeft / el.current!.clientWidth); if (n !== i.value && photos[n]) i.value = n; }}>{photos.map((x, k) => <img key={x.file} src={Math.abs(k - i.value) < 3 ? x.thumb : undefined} alt={x.title} referrerpolicy="no-referrer" />)}</div>
      <div class="viewer-b"><span>{p.title && <b>{p.title}</b>}<a onClick={() => openUrl(p.page)}>{p.author} · {p.license}</a></span><small>{i.value + 1} de {photos.length}</small></div>
      <Btn n="x" label="Cerrar" hideLabel class="viewer-x" onClick={onClose} />
    </div>
  );
}
const minutes = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);
const NET: Record<string, string> = { iwn: 'Red internacional', nwn: 'Red nacional (gran recorrido)', rwn: 'Red regional', lwn: 'Red local' };
const LANG: Record<string, string> = { en: 'inglés', fr: 'francés', de: 'alemán', it: 'italiano', pt: 'portugués', ca: 'catalán', gl: 'gallego', eu: 'euskera', nl: 'neerlandés', pl: 'polaco', ast: 'asturiano' };

export function SightPage({ s }: { s: Sight }) {
  const story = useSignal<Story | null>(null), deep = useSignal<{ historia?: string; curiosidades?: string } | null>(null), facts = useSignal<{ k: string; v: string }[]>([]), photos = useSignal<Photo[]>([]), show = useSignal(-1), busy = useSignal(true);
  const parking = useSignal<Place[]>([]), transit = useSignal<Place[]>([]), lists = useSignal(false), at = me(), live = conn.value !== 'offline';
  useEffect(() => {
    const c = new AbortController(), g = c.signal;
    if (live) {
      const a = storyOf(s, g).then((x) => (story.value = x)).catch(() => {});
      void deepStory(s, g).then((x) => (deep.value = x)).catch(() => {});
      if (s.wd) void factsOf(s.wd, g).then((x) => (facts.value = x)).catch(() => {});
      const b = photosOf(s, g).then((x) => (photos.value = x)).catch(() => {});
      void Promise.all([a, b]).then(() => { if (!g.aborted) busy.value = false; });
    } else busy.value = false;
    void closest('parking', s.at, 900, 3, g).then((x) => (parking.value = x)).catch(() => {});
    void Promise.all([closest('train', s.at, 2500, 2, g), closest('bus', s.at, 2500, 2, g)]).then(([x, y]) => (transit.value = [...x, ...y].sort((p, q) => dist(p.at, s.at) - dist(q.at, s.at)))).catch(() => {});
    return () => { c.abort(); if (guide.value?.id === s.id) stopGuide(); };
  }, [s.id]);
  const p = placeOf(s), oh = s.hours ? openAt(s.hours, s.at) : null, g = guide.value?.id === s.id ? guide.value : null, m = markOf(s), why = whyVisit(s, { from: at ?? undefined });
  const text = story.value?.text ?? s.summary, near = (tour.value?.list ?? []).filter((x) => x.id !== s.id && dist(x.at, s.at) < 1200).sort((a, b) => dist(a.at, s.at) - dist(b.at, s.at)).slice(0, 10);
  // Lo de alrededor tiene su guía; si es la que se está viendo, está justo debajo
  const here_ = tour.value, around = s.town && !(here_ && (here_.scope.k === 'muni' || here_.scope.k === 'near') && fold(here_.area) === fold(s.town)) ? s.town : '';
  const cred = (s as { credit?: { author: string; license: string; page: string } }).credit, speech = [s.name, text ?? s.description, deep.value?.historia].filter(Boolean).join('. ');
  const share = () => { const t = `${s.name}${s.town ? `, ${s.town}` : ''}\n${story.value?.url ?? s.website ?? `https://www.openstreetmap.org/?mlat=${s.at[1].toFixed(5)}&mlon=${s.at[0].toFixed(5)}#map=17/${s.at[1].toFixed(5)}/${s.at[0].toFixed(5)}`}`; if (host) host.share(s.name, t); else navigator.share?.({ title: s.name, text: t }).catch(() => {}); };
  const mark = (k: 'visitado' | 'pendiente') => { setMark(s, m === k ? null : k); say(m === k ? 'Quitado de tus sitios' : k === 'visitado' ? 'Marcado como visitado' : 'Guardado en pendientes'); };
  return (
    <Page title={s.name}>
      {photos.value.length > 0 ? (
        <div class="gallery">{photos.value.map((x, i) => <button type="button" key={x.file} aria-label={`Foto ${i + 1} de ${photos.value.length}`} onClick={() => (show.value = i)}><img src={x.thumb} alt={x.title || s.name} loading={i < 2 ? 'eager' : 'lazy'} referrerpolicy="no-referrer" /></button>)}</div>
      ) : <div class="gallery one"><Pic s={s} css={420} /></div>}
      {!photos.value.length && !s.image && !busy.value && <p class="credit-line">Dibujo: no hay una foto de este sitio que se pueda usar</p>}
      {photos.value.length > 0 && <p class="credit-line">Foto: {photos.value[0].author} · {photos.value[0].license}{photos.value.length > 1 ? ` · ${photos.value.length} fotos` : ''}</p>}
      {!photos.value.length && cred && <p class="credit-line"><a onClick={() => openUrl(cred.page)}>Foto: {cred.author} · {cred.license}</a></p>}
      <p class="sight-kind"><Icon n={KIND_ICON[s.kind]} s={18} /> {[KIND_NAMES[s.kind], farabouts({ address: s.town, at: s.at }, (at && countryAt(at)) || 'ES'), at && dist(at, s.at) < 1e6 ? `a ${fmtDist(dist(at, s.at))}` : ''].filter(Boolean).join(' · ')}</p>
      {s.local && <p class="sight-local">En el cartel: <b>{s.local}</b></p>}
      {s.live?.state === 'temporal' && <p class="note warn">Cerrado temporalmente, según los últimos datos.</p>}
      <div class="acts wrap">
 {s.trail && <Btn n="map-trifold" label="Ver el recorrido" kind="main" onClick={() => push({ id: 'trail', sight: s })} />}
        <Btn n="navigation-arrow" label={s.trail ? 'Ir al inicio' : 'Cómo llegar'} kind={s.trail ? 'soft' : 'main'} onClick={() => directions(p)} />
        {session.value && <Btn n="plus" label="Añadir parada" onClick={() => void addStop(p)} />}
        <Btn n={isPicked(s) ? 'check' : 'path'} label={isPicked(s) ? 'En tu itinerario' : 'Al itinerario'} onClick={() => togglePick(s)} />
      </div>
      <div class="marks" role="group" aria-label="Guardar y compartir">
        {([['bookmark-simple', m === 'pendiente' ? 'En pendientes' : 'Quiero ir', m === 'pendiente', () => mark('pendiente')], ['check-circle', m === 'visitado' ? 'Visitado' : 'Ya he estado', m === 'visitado', () => mark('visitado')], ['star', isFav(p) ? 'En favoritos' : 'Favorito', isFav(p), () => toggleFav(p)], ['images', 'Colección', false, () => (lists.value = true)], ['share-network', 'Compartir', false, share]] as [IconName, string, boolean, () => void][]).map(([n, label, on, fn]) => <button type="button" key={n} class={on ? 'on' : ''} aria-pressed={n === 'images' || n === 'share-network' ? undefined : on} onClick={fn}><Icon n={n} s={22} />{label}</button>)}
      </div>
      {why.length > 0 && <><h3 class="sec">Por qué visitarlo</h3><ul class="why-list">{why.map((w) => <li key={w}><Icon n="check" s={16} />{w}</li>)}</ul></>}
      {(text || s.description) && <><h3 class="sec">Qué es</h3><p class="place-text sight-text">{text ?? s.description}</p></>}
      {!text && busy.value && <Spinner label="Cargando la ficha" />}
      {deep.value?.historia && <><h3 class="sec">Historia</h3><p class="place-text sight-text">{deep.value.historia}</p></>}
      {deep.value?.curiosidades && <><h3 class="sec">Curiosidades</h3><p class="place-text sight-text">{deep.value.curiosidades}</p></>}
      {story.value && <p class="fine">{story.value.lang !== 'es' ? `Texto en ${LANG[story.value.lang] ?? story.value.lang}. ` : ''}<a onClick={() => openUrl(story.value!.url)}>Wikipedia, CC BY-SA 4.0</a></p>}
      {speech.length > 60 && enabled('explore-voice') && (
        <div class="guide" role="group" aria-label="Guía por voz">
          {!g && <Btn n="speaker-high" label="Escuchar" onClick={() => play(s.id, speech)} />}
          {g && g.playing && <Btn n="pause" label="Pausa" onClick={pauseGuide} />}
          {g && !g.playing && <Btn n="play" label={g.i ? 'Seguir' : 'Escuchar otra vez'} onClick={() => (g.i ? resumeGuide() : play(s.id, speech))} />}
          {g && <Btn n="repeat" label="Repetir" onClick={repeatGuide} />}
          {g && <Btn n="stop" label="Parar" onClick={stopGuide} />}
        </div>
      )}
      {s.trail && <>
        <h3 class="sec">La ruta</h3>
        <Row lead={<Icon n="path" s={20} />} title={`${s.trail.km.toFixed(1).replace('.', ',').replace(',0', '')} km${s.trail.ring ? ', circular' : ', solo ida'}`} sub={[s.trail.ref, NET[s.trail.net ?? ''], [s.trail.from, s.trail.to].filter(Boolean).join(' – ')].filter(Boolean).join(' · ') || undefined} />
        <Row lead={<Icon n="timer" s={20} />} title={`Unas ${minutes(walkTime(s.trail))} andando`} sub={s.trail.up ? 'Estimación con la distancia y la subida, sin paradas' : 'Estimación con la distancia, sin contar cuestas ni paradas'} />
        {(s.trail.up || s.trail.hard) && <Row lead={<Icon n="mountains" s={20} />} title={[s.trail.up ? `${fmtN(s.trail.up)} m de subida` : '', HARD[s.trail.hard ?? ''] ?? ''].filter(Boolean).join(' · ')} />}
        {s.trail.gaps && <p class="note">Al mapa le faltan trozos de esta ruta: la longitud real puede ser mayor.</p>}
      </>}
      <h3 class="sec">Para la visita</h3>
      {s.trail && !s.hours ? null : s.hours ? <Row lead={<Icon n="clock" s={20} />} title={oh ? `${oh.text}${oh.note ? `. ${oh.note}` : ''}` : 'Horario'} sub={<>{prettyHours(s.hours).map((l) => <div key={l}>{l}</div>)}</>} /> : <Row lead={<Icon n="clock" s={20} />} title="Horario sin confirmar" sub={s.website || s.phone ? 'Consúltalo antes de ir' : undefined} />}
      {!s.trail && <Row lead={<Icon n="ticket" s={20} />} title={isFree(s) ? 'Entrada gratuita' : s.price ? `Entrada: ${String(s.price).replace('.', ',')} €` : s.fee ? 'De pago' : 'Precio sin confirmar'} sub={s.fee || s.price !== undefined ? 'Puede haber cambiado: confírmalo antes de ir' : undefined} />}
      {!s.trail && <Row lead={<Icon n="timer" s={20} />} title={`Visita de unos ${minutes(stayOf(s))}`} sub="Estimación para este tipo de sitio" />}
      {s.wheelchair && <Row lead={<Icon n="wheelchair" s={20} />} title={s.wheelchair === 'sí' ? 'Accesible en silla de ruedas' : s.wheelchair === 'en parte' ? 'Accesible en parte' : 'No accesible en silla de ruedas'} />}
      {s.phone && <Row lead={<Icon n="phone" s={20} />} title={s.phone.split(';')[0]} onClick={() => (host ? host.dial(s.phone!.split(';')[0]) : openUrl(`tel:${s.phone}`))} />}
      {s.website && <Row lead={<Icon n="globe" s={20} />} title="Página oficial" sub={s.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')} onClick={() => openUrl(s.website!)} />}
      {s.address && <Row lead={<Icon n="map-pin" s={20} />} title={s.address} sub={s.town} />}
      {(facts.value.length > 0 || s.period || s.architect) && <><h3 class="sec">Datos</h3><dl class="diag">{(facts.value.length ? facts.value : [...(s.period ? [{ k: 'Época', v: s.period }] : []), ...(s.architect ? [{ k: 'Arquitecto', v: s.architect }] : [])]).map((x) => <div key={x.k}><dt>{x.k}</dt><dd>{x.v}</dd></div>)}</dl></>}
      {(parking.value.length > 0 || transit.value.length > 0) && <h3 class="sec">Llegar y aparcar</h3>}
      {parking.value.map((x) => <Row key={x.id} lead={<Icon n="letter-circle-p" s={20} />} title={x.name === 'Aparcamiento' || !x.name ? 'Aparcamiento' : x.name} sub={`A ${fmtDist(dist(x.at, s.at))} de aquí${x.tags?.fee === 'no' ? ' · gratis' : x.tags?.fee === 'yes' ? ' · de pago' : ''}`} onClick={() => openPlace(x)} />)}
      {transit.value.slice(0, 3).map((x) => <Row key={x.id} lead={<Icon n="map-pin-area" s={20} />} title={x.name} sub={`${x.kind} · a ${fmtDist(dist(x.at, s.at))} de aquí`} onClick={() => openPlace(x)} />)}
      <h3 class="sec">Alrededor</h3>
      {around && <Row lead={<Icon n="binoculars" s={20} />} title={`Qué ver en ${around}`} sub="La guía de la ciudad" end={<Icon n="caret-right" s={18} />} onClick={() => push({ id: 'sights', scope: { k: 'muni', at: s.at, name: around, cc: countryAt(s.at) ?? undefined } })} />}
      <Row lead={<Icon n="fork-knife" s={20} />} title="Dónde comer cerca" end={<Icon n="caret-right" s={18} />} onClick={() => void openCategory(CATEGORIES.find((c) => c.id === 'food')!, { kind: 'place', name: s.name, at: s.at })} />
      {near.length > 0 && <Carousel title="A un paso">{near.map((x) => <Card key={x.id} s={x} />)}</Carousel>}
      <Row lead={<Icon n="pencil-simple" s={20} />} title="Sugerir un cambio" sub="Ha cerrado, horario o ubicación incorrectos" onClick={() => push({ id: 'correct', place: p })} />
      {show.value >= 0 && <Viewer photos={photos.value} at={show.value} onClose={() => (show.value = -1)} />}
      {lists.value && (
        <Modal title="Guardar en una colección" onClose={() => (lists.value = false)}>
          {collections.value.map((c) => <Row key={c.id} lead={<span class={`check ${inCollection(c, s) ? 'on' : ''}`}>{inCollection(c, s) && <Icon n="check" s={14} />}</span>} title={c.name} sub={`${c.list.length} sitios`} onClick={() => toggleIn(c.id, s)} />)}
          <NewList onAdd={(n) => { newCollection(n, s); lists.value = false; say(`Guardado en «${n}»`); }} />
        </Modal>
      )}
    </Page>
  );
}
function NewList({ onAdd }: { onAdd: (n: string) => void }) {
  const n = useSignal('');
  return <form class="other-muni" onSubmit={(e) => { e.preventDefault(); if (n.value.trim()) onAdd(n.value.trim()); }}><input type="text" placeholder="Colección nueva" aria-label="Nombre de la colección" value={n.value} onInput={(e) => (n.value = e.currentTarget.value)} /><button type="submit" class="btn main"><span>Crear</span></button></form>;
}
