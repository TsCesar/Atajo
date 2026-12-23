import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { findPlace, plain, searchLive } from '../api/search.ts';
import type { Progress } from '../search/engine.ts';
import type { Intent } from '../search/intent.ts';
import { title } from '../search/parse.ts';
import { enabled } from '../state/features.ts';
import { openUrl } from './place.tsx';
import { isAbort, HttpError } from '../api/http.ts';
import { CATEGORIES, type Category } from '../api/overpass.ts';
import { host, on } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { fmtDist } from '../nav/phrases.ts';
import { back, editPlan, me, openAnyCategory, openCategory, openPlace, openSights, plan, say, setHome, setWork, stack, type Pre, type Scope, type SearchFor } from '../state/app.ts';
import { addRecent, saved } from '../state/settings.ts';
import { addStop } from '../state/nav.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { Btn, Icon, PlaceIcon, Row } from './kit.tsx';

const HINT: Record<SearchFor, string> = { go: 'Calle, sitio o ciudad', from: '¿Desde dónde sales?', stop: 'Añadir una parada', home: 'Dirección de tu casa', work: 'Dirección de tu trabajo', detour: 'Parar por el camino' };

/** Nombre de cada fuente, como lo verá el usuario. */
const SOURCE: Record<string, string> = { osm: 'OpenStreetMap', cartociudad: 'CartoCiudad', overture: 'índice abierto', nominatim: 'Nominatim', overpass: 'Overpass', offline: 'mapas descargados', ministerio: 'Ministerio' };

/** Fila de acción cuando lo escrito es un tipo de sitio («gasolineras», «Mercadona cerca de mí»). */
function categoryAction(i: Intent): { cat: Category; scope: Scope | null; label: string; pre: Pre } | null {
  if (i.kind !== 'category' || !i.category) return null;
  const cat = CATEGORIES.find((c) => c.id === i.category);
  if (!cat) return null;
  const pre: Pre = { brand: i.brand, cuisine: i.cuisine, open: i.open, cheap: i.cheap };
  const w = i.where;
  const scope: Scope | null = !w || w.kind === 'me' ? { kind: 'near' } : w.kind === 'route' ? { kind: 'route' } : w.kind === 'dest' ? { kind: 'dest' } : w.kind === 'place' ? { kind: 'muni', name: w.name } : null;
  const what = i.brand ? `${i.brand}` : cat.label.toLowerCase();
  const where = !w || w.kind === 'me' ? 'cerca de ti' : w.kind === 'route' ? 'en tu ruta' : w.kind === 'dest' ? 'alrededor del destino' : w.kind === 'place' ? `en ${title(w.name)}` : w.kind === 'landmark' ? `cerca de ${w.name}` : `de camino a ${title(w.to)}`;
  return { cat, scope, label: `${title(what)} ${where}${i.open ? ', abiertos ahora' : ''}${i.cheap ? ', más baratas primero' : ''}`, pre };
}

export function SearchScreen({ why, text }: { why: SearchFor; text?: string }) {
  const q = useSignal(text ?? ''), prog = useSignal<Progress | null>(null), busy = useSignal(false), err = useSignal('');
  const input = useRef<HTMLInputElement>(null), ctl = useRef<AbortController | null>(null), timer = useRef(0), deepTimer = useRef(0);

  useEffect(() => {
    input.current?.focus();
    // Búsqueda que llega de otra app (atajo://search?q=…)
    if (text) run(text, 0, true);
    return on('dictated', (t: string) => {
      q.value = t;
      run(t, 0, true);
    });
  }, []);

  /** Busca al escribir; tras una pausa (o al pulsar Buscar), a fondo: más fuentes y más lejos. */
  const run = (text: string, wait = 280, deep = false) => {
    clearTimeout(timer.current);
    clearTimeout(deepTimer.current);
    ctl.current?.abort();
    err.value = '';
    if (text.trim().length < 2) {
      prog.value = null;
      busy.value = false;
      return;
    }
    busy.value = true;
    timer.current = window.setTimeout(async () => {
      const c = (ctl.current = new AbortController());
      const near = me() ?? (view.map.getZoom() > 8 ? view.center : null);
      try {
        const r = await searchLive(text, near, deep, c.signal, (p) => {
          if (!c.signal.aborted) prog.value = p;
        });
        if (c.signal.aborted) return;
        busy.value = false;
        if (!r.hits.length && r.failed.includes('red')) err.value = 'Sin conexión. Puedes elegir uno de tus sitios guardados o mantener el dedo sobre el mapa.';
        else if (!r.hits.length && r.failed.length && r.failed.length >= 2) err.value = 'Los buscadores no responden. Inténtalo otra vez.';
        // Si no hay nada que encaje del todo, a fondo tras una pausa
        if (!deep && !r.hits.some((h) => h.quality !== 'partial')) deepTimer.current = window.setTimeout(() => run(text, 0, true), 900);
      } catch (e) {
        if (isAbort(e) || c.signal.aborted) return;
        busy.value = false;
        err.value = e instanceof HttpError && e.kind === 'offline' ? 'Sin conexión. Puedes elegir uno de tus sitios guardados o mantener el dedo sobre el mapa.' : 'El buscador no responde. Inténtalo otra vez.';
      }
    }, wait);
  };

  const pick = (p: Place) => {
    input.current?.blur();
    if (why === 'go') return addRecent(p), openPlace(p, { replace: true });
    back();
    if (why === 'home') return setHome(p);
    if (why === 'work') return setWork(p);
    addRecent(p);
    if (why === 'detour') return void addStop(p);
    if (why === 'from') return editPlan({ from: p.id === 'me' ? null : p });
    const s = plan.value.stops;
    editPlan({ stops: s.length ? [...s.slice(0, -1), p, s[s.length - 1]] : [p] });
  };

  const goCategory = (a: NonNullable<ReturnType<typeof categoryAction>>) => {
    stack.value = stack.value.slice(0, -1);
    if (a.scope) return void openCategory(a.cat, a.scope, a.pre);
    // «cerca de la catedral», «de camino a Madrid»: primero el sitio de referencia
    const w = prog.value?.intent.where;
    const name = w?.kind === 'landmark' ? w.name : w?.kind === 'along' ? w.to : '';
    void findPlace(name, me() ?? view.center).then((p) => openCategory(a.cat, p ? { kind: 'place', name: p.name, at: p.at } : { kind: 'near' }, a.pre));
  };

  const s = saved.value, m = me(), r = prog.value;
  const typed = q.value.trim();
  const local = typed.length >= 2 ? [...s.favs, ...s.recents].filter((p, i, a) => plain(p.name).includes(plain(typed)) && a.findIndex((x) => x.id === p.id) === i).slice(0, 2) : [];
  const hits = r ? r.hits.filter((p) => !local.some((l) => l.id === p.id || (l.name === p.name && dist(l.at, p.at) < 150))) : [];
  const good = hits.filter((p) => p.quality !== 'partial'), part = hits.filter((p) => p.quality === 'partial');
  const action = why === 'go' && r ? categoryAction(r.intent) : null;
  const visit = why === 'go' && r?.intent.visit;
  const shown = [...local, ...good];
  const waiting = r && r.pending.length ? r.pending.map((x) => SOURCE[x] ?? x) : [];
  const nothing = typed && !busy.value && r?.done && !good.length && !local.length && !action && !visit && !err.value;

  return (
    <div class="page search">
      <div class="search-bar">
        <Btn n="arrow-left" label="Volver" hideLabel kind="plain" onClick={back} />
        <input
          ref={input}
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          spellcheck={false}
          placeholder={HINT[why]}
          aria-label={HINT[why]}
          value={q.value}
          onInput={(e) => run((q.value = e.currentTarget.value))}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            if (action) return goCategory(action);
            if (shown[0] && !busy.value && (shown[0].quality === 'exact' || local.length)) pick(shown[0]);
            else run(q.value, 0, true);
          }}
        />
        {q.value ? (
          <Btn n="x" label="Borrar" hideLabel kind="plain" onClick={() => { q.value = ''; run(''); input.current?.focus(); }} />
        ) : (
          host && <Btn n="microphone" label="Buscar por voz" hideLabel kind="plain" onClick={() => host!.dictate('¿A dónde vamos?')} />
        )}
      </div>
      <div class="page-body">
        {!q.value && why === 'from' && <Row lead={<i class="dot pink"><Icon n="navigation-arrow" s={18} /></i>} title="Mi ubicación" onClick={() => pick({ id: 'me', name: 'Mi ubicación', at: m ?? [0, 0] })} />}
        {!q.value && why === 'go' && (
          <div class="cats">
            {CATEGORIES.map((c) => (
              <button type="button" key={c.id} onClick={() => { stack.value = stack.value.slice(0, -1); openAnyCategory(c); }}>
                <i><PlaceIcon n={c.icon} s={20} /></i>
                {c.label}
              </button>
            ))}
          </div>
        )}
        {!q.value && s.home && why !== 'home' && <Row lead={<i class="dot"><Icon n="house" s={18} /></i>} title="Casa" sub={s.home.address || s.home.name} onClick={() => pick(s.home!)} />}
        {!q.value && s.work && why !== 'work' && <Row lead={<i class="dot"><Icon n="briefcase" s={18} /></i>} title="Trabajo" sub={s.work.address || s.work.name} onClick={() => pick(s.work!)} />}
        {!q.value && [...s.favs, ...s.recents.filter((r) => !s.favs.some((f) => f.id === r.id))].slice(0, 20).map((p) => (
          <Row key={p.id} lead={<i class="dot"><Icon n={s.favs.includes(p) ? 'star' : 'clock-counter-clockwise'} s={18} /></i>} title={p.name} sub={p.address || p.kind} end={m && fmtDist(dist(m, p.at))} onClick={() => pick(p)} />
        ))}
        {q.value && action && <Row lead={<i class="dot pink"><PlaceIcon n={action.cat.icon} /></i>} title={action.label} sub="Todos, ordenados por cercanía; puedes cambiar a todo el municipio o a tu ruta" end={<Icon n="caret-right" s={18} />} onClick={() => goCategory(action)} />}
        {q.value && visit && enabled('explore') && <Row lead={<i class="dot pink"><Icon n="binoculars" s={18} /></i>} title={r?.intent.family ? 'Qué ver cerca, en familia' : 'Qué ver cerca'} sub="Monumentos, museos, naturaleza y planes cerca de ti" end={<Icon n="caret-right" s={18} />} onClick={() => { stack.value = stack.value.slice(0, -1); openSights({ family: r?.intent.family }); }} />}
        {q.value && shown.map((p) => <HitRow key={p.id} p={p} at={m} onClick={() => pick(p)} />)}
        {q.value && part.length > 0 && <p class="s-sep">Coinciden solo en parte</p>}
        {q.value && part.map((p) => <HitRow key={p.id} p={p} at={m} onClick={() => pick(p)} />)}
        {q.value && (busy.value || waiting.length > 0) && (
          <p class="s-status" aria-live="polite"><i />{shown.length ? `Buscando también en ${waiting.join(', ') || 'más fuentes'}…` : `Buscando en ${waiting.join(', ') || 'OpenStreetMap, CartoCiudad y el índice abierto'}…`}</p>
        )}
        {err.value && <p class="hint">{err.value}</p>}
        {nothing && (
          <div class="s-help">
            <p>«{typed}» no aparece en los datos abiertos que consulta Atajo (OpenStreetMap, CartoCiudad y el índice abierto de Overture){r?.place ? ` cerca de ${r.place.name}` : ''}.</p>
            <Row lead={<i class="dot"><Icon n="map-pin" s={18} /></i>} title="Marcar el sitio en el mapa" sub="Cierra la búsqueda y mantén el dedo sobre el punto" onClick={() => { back(); say('Mantén el dedo sobre el mapa donde está el sitio'); }} />
            <Row lead={<i class="dot"><Icon n="arrow-square-out" s={18} /></i>} title="Avisar a OpenStreetMap de que falta" sub="Deja una nota pública en openstreetmap.org para que alguien lo añada" onClick={() => { const c = m ?? view.center; openUrl(`https://www.openstreetmap.org/note/new#map=17/${c[1].toFixed(5)}/${c[0].toFixed(5)}`); }} />
          </div>
        )}
        <div class="sab" />
      </div>
    </div>
  );
}

const HitRow = ({ p, at, onClick }: { p: Place; at: LngLat | null; onClick: () => void }) => {
  const what = p.kind !== 'Dirección' && p.kind !== 'Calle' ? p.kind : '';
  const open = p.src?.length === 1 && p.src[0] === 'overture';
  return (
    <Row
      lead={<i class="dot"><PlaceIcon n={p.icon} /></i>}
      title={p.name}
      sub={<>{p.quality === 'partial' && <span class="tag-partial" title="Coincide solo en parte con lo buscado">Parcial</span>}{[what, p.address].filter(Boolean).join(', ')}{open && <small class="src"> · índice abierto{p.conf !== undefined ? `, fiabilidad ${Math.round(p.conf * 100)} %` : ''}</small>}</>}
      end={at && fmtDist(dist(at, p.at))}
      onClick={onClick}
    />
  );
};
