/**
 * Las pantallas que lo tapan todo (ajustes, qué ver, itinerarios…), una encima de otra como se han ido abriendo. La de debajo no se tira al abrir
 * otra: se quita del documento tal como está y vuelve a ponerse igual, con su sitio en la lista, lo que tenía desplegado y sus fotos. Volver no
 * reconstruye nada ni lleva al principio.
 */
import { effect, untracked } from '@preact/signals';
import { render, type VNode } from 'preact';
import { view } from '../map/view.ts';
import { stack, type Screen } from '../state/app.ts';
import { CorrectScreen, FixesScreen, MissingScreen } from './correct.tsx';
import { AllCategories, FoundPage } from './data.tsx';
import { GpsDiagnostics } from './diagnostics.tsx';
import { EtaStats } from './etastats.tsx';
import { pip } from './kit.tsx';
import { EASE_IN, level, move, ms } from './motion.ts';
import { MyPlan } from './myplan.tsx';
import { About, Licenses } from './panels.tsx';
import { Offline } from './regions.tsx';
import { SearchScreen } from './search.tsx';
import { Advanced, Settings, UsagePage } from './settings.tsx';
import { MySights, SightListPage, SightPage, SightsPage } from './sights.tsx';
import { ItineraryPage, TripPage } from './trip.tsx';
import { TruckEdit, TruckHours, TrucksPage } from './truck.tsx';
import { VisitPage } from './visit.tsx';

/** Lo que hay en una pantalla y qué la distingue de otra del mismo tipo. null: no tapa el mapa (son hojas, van en main.tsx). */
function pageOf(s: Screen): { sub: string; v: VNode } | null {
  switch (s.id) {
    case 'search': return { sub: `${s.for}:${s.text ?? ''}`, v: <SearchScreen why={s.for} text={s.text} /> };
    case 'settings': return { sub: s.tab ?? '', v: <Settings tab={s.tab} /> };
    case 'advanced': return { sub: '', v: <Advanced /> };
    case 'offline': return { sub: '', v: <Offline /> };
    case 'about': return { sub: '', v: <About /> };
    case 'licenses': return { sub: '', v: <Licenses /> };
    case 'sights': return { sub: '', v: <SightsPage scope={s.scope} self={s} /> };
    case 'sightlist': return { sub: s.section, v: <SightListPage section={s.section} /> };
    case 'mysights': return { sub: '', v: <MySights /> };
    case 'sight': return { sub: s.sight.id, v: <SightPage s={s.sight} /> };
    case 'itinerary': return { sub: '', v: <ItineraryPage /> };
    case 'trip': return { sub: '', v: <TripPage /> };
    case 'visit': return { sub: '', v: <VisitPage /> };
    case 'trucks': return { sub: '', v: <TrucksPage /> };
    case 'truckedit': return { sub: s.truck.id, v: <TruckEdit truck={s.truck} fresh={s.fresh} /> };
    case 'truckhours': return { sub: '', v: <TruckHours /> };
    case 'found': return { sub: '', v: <FoundPage /> };
    case 'usage': return { sub: '', v: <UsagePage /> };
    case 'gpsdiag': return { sub: '', v: <GpsDiagnostics /> };
    case 'etastats': return { sub: '', v: <EtaStats /> };
    case 'myplan': return { sub: '', v: <MyPlan /> };
    case 'categories': return { sub: '', v: <AllCategories /> };
    case 'correct': return { sub: s.place.id, v: <CorrectScreen p={s.place} /> };
    case 'missing': return { sub: s.name ?? '', v: <MissingScreen name={s.name} /> };
    case 'fixes': return { sub: '', v: <FixesScreen /> };
    default: return null;
  }
}

/** Una pantalla abierta. `marks`: por dónde iba cada parte que se desplaza; `from`: lo último que se tocó en ella. */
interface Layer { key: string; at: number; s: Screen; el: HTMLElement; marks: Map<Element, [number, number]>; from: HTMLElement | null; w: number }
/** Cuántas se guardan enteras. Las de más abajo se rehacen al volver, en su sitio de la lista. */
const KEEP = typeof navigator !== 'undefined' && ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) <= 2 ? 3 : 6;
let box: HTMLElement | null = null, live: Layer[] = [], top: Layer | null = null, coverTimer = 0;
/** Por dónde iban las que se han tenido que tirar. */
const tops = new Map<string, number>();

const page = (l: Layer) => l.el.firstElementChild as HTMLElement | null;
function make(key: string, at: number, s: Screen): Layer {
  const el = document.createElement('div'); el.className = 'layer';
  const l: Layer = { key, at, s, el, marks: new Map(), from: null, w: innerWidth };
  // El desplazamiento no sube por el árbol: se escucha al bajar
  el.addEventListener('scroll', (e) => { const t = e.target as Element; if (l.el.isConnected && t.scrollTop + Math.abs(t.scrollLeft) > 0) l.marks.set(t, [t.scrollTop, t.scrollLeft]); else if (l.el.isConnected) l.marks.delete(t); }, true);
  el.addEventListener('click', (e) => { l.from = (e.target as Element).closest<HTMLElement>('button, a, .row, [tabindex]'); }, true);
  return l;
}
/** La pone en el documento, por donde iba. `under`: debajo de la que se está yendo. */
function attach(l: Layer, under: Layer | null) {
  if (l.el.isConnected) return;
  box!.insertBefore(l.el, under?.el.isConnected ? under.el : null);
  for (const [e, [y, x]] of l.marks) { if (y) e.scrollTop = y; if (x) e.scrollLeft = x; }
  // Con otro ancho (se ha girado o es otra ventana) los renglones no caen en el mismo sitio: que se vea de dónde se salió
  if (l.w !== innerWidth && l.from?.isConnected) l.from.scrollIntoView({ block: 'nearest' });
  l.w = innerWidth;
}
function detach(l: Layer) { l.w = innerWidth; l.el.remove(); }
function drop(l: Layer) { render(null, l.el); l.el.remove(); }

/** El mapa descansa cuando una pantalla lo tapa entero, en cuanto ha terminado de entrar. */
function cover() {
  clearTimeout(coverTimer);
  const p = top && page(top);
  // En la ventana flotante las pantallas se quitan y se ve el mapa, aunque se minimizara con los ajustes abiertos
  if (!p || pip.value) return view.cover(false);
  coverTimer = window.setTimeout(() => { const r = p.getBoundingClientRect(); view.cover(p.isConnected && r.width >= innerWidth - 1 && r.height >= innerHeight - 1); }, 280);
}

function sync(list: Screen[]) {
  if (!box) return;
  const want = list.flatMap((s, i) => { const p = pageOf(s); return p ? [{ s, i, v: p.v, key: `${i}:${s.id}:${p.sub}` }] : []; });
  const last = list.length - 1, was = top, next: Layer[] = [], keep = want.slice(-KEEP), dead: Layer[] = [];
  for (const l of live) if (!want.some((x) => x.key === l.key)) dead.push(l);
  for (const k of [...tops.keys()]) if (!want.some((x) => x.key === k)) tops.delete(k);
  for (const x of keep) {
    let l = live.find((y) => y.key === x.key);
    if (!l) { l = make(x.key, x.i, x.s); render(x.v, l.el); } else if (l.s !== x.s) { l.s = x.s; render(x.v, l.el); }
    next.push(l);
  }
  // Las que se quedan demasiado abajo se tiran, apuntando por dónde iban
  for (const l of live) if (!next.includes(l) && !dead.includes(l)) { const b = l.el.querySelector('.page-body'); if (b) tops.set(l.key, l.marks.get(b)?.[0] ?? b.scrollTop); drop(l); }
  live = next;
  top = want.length && want[want.length - 1].i === last ? next[next.length - 1] : null;
  if (top === was) return;
  const now = top, gone = was && dead.includes(was) ? was : null;
  for (const l of dead) if (l !== was) drop(l);
  if (now) {
    // Se vuelve: la de antes ya está debajo mientras la otra se va. Se avanza: la de antes se queda debajo hasta que la nueva ha llegado
    const back_ = !!gone && now.at < gone.at;
    attach(now, back_ ? gone : null);
    const y = tops.get(now.key), b = y && now.el.querySelector('.page-body');
    if (b) { b.scrollTop = y; tops.delete(now.key); }
    if (!back_) enter(now, was); else if (now.from?.isConnected) now.from.focus({ preventScroll: true });
  }
  if (gone) leave(gone, !!now && now.at > gone.at);
  else if (was && !now) { void move(page(was), [{ opacity: 1 }, { opacity: 0 }], 140, { easing: EASE_IN }).then(() => { if (top !== was) detach(was); }); }
  cover();
}
const slide = () => (level() === 'full' ? 'translate3d(7%, 0, 0)' : 'translate3d(16px, 0, 0)');
function enter(l: Layer, under: Layer | null) {
  const p = page(l);
  void move(p, [{ transform: slide(), opacity: 0 }, { opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], 260).then(() => { if (under && under !== top && live.includes(under)) detach(under); });
  if (under && level() === 'full') void move(page(under), [{ transform: 'none' }, { transform: 'translate3d(-3%, 0, 0)' }], 260);
  // Quien va con un lector de pantalla empieza por el título, salvo donde ya se está escribiendo
  if (!l.el.contains(document.activeElement)) { const h = l.el.querySelector<HTMLElement>('.page-head h1'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
}
function leave(l: Layer, forward: boolean) {
  const p = page(l);
  l.el.classList.add('gone');
  if (!ms(1) || !p) return drop(l);
  void move(p, forward ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: slide(), opacity: 0 }], 180, { easing: forward ? 'linear' : EASE_IN, fill: 'forwards' }).then(() => drop(l));
}

/** Hay una pantalla delante del mapa (aunque se esté yendo). */
export const covered = () => !!top;
/** Se llama una vez, con el sitio donde van. */
export function mountLayers(el: HTMLElement): () => void {
  box = el;
  const a = effect(() => { const l = stack.value; untracked(() => sync(l)); }), b = effect(() => { void pip.value; untracked(cover); });
  return () => { a(); b(); for (const l of live) drop(l); live = []; top = null; box = null; };
}
