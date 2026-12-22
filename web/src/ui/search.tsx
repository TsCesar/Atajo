import { useSignal } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import { search } from '../api/search.ts';
import { isAbort, HttpError } from '../api/http.ts';
import { CATEGORIES } from '../api/overpass.ts';
import { host, on } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { fmtDist } from '../nav/phrases.ts';
import { back, editPlan, me, openCategory, openPlace, plan, setHome, setWork, stack, type SearchFor } from '../state/app.ts';
import { addRecent, saved } from '../state/settings.ts';
import { addStop } from '../state/nav.ts';
import type { Place } from '../types.ts';
import { dist } from '../util/geo.ts';
import { Btn, Icon, PlaceIcon, Row, Spinner } from './kit.tsx';

const HINT: Record<SearchFor, string> = { go: 'Calle, sitio o ciudad', from: '¿Desde dónde sales?', stop: 'Añadir una parada', home: 'Dirección de tu casa', work: 'Dirección de tu trabajo', detour: 'Parar por el camino' };

export function SearchScreen({ why, text }: { why: SearchFor; text?: string }) {
  const q = useSignal(text ?? ''), list = useSignal<Place[] | null>(null), busy = useSignal(false), err = useSignal('');
  const input = useRef<HTMLInputElement>(null), ctl = useRef<AbortController | null>(null), timer = useRef(0);

  useEffect(() => {
    input.current?.focus();
    // Búsqueda que llega de otra app (atajo://search?q=…)
    if (text) run(text, 0);
    return on('dictated', (t: string) => {
      q.value = t;
      run(t, 0);
    });
  }, []);

  const run = (text: string, wait = 280) => {
    clearTimeout(timer.current);
    ctl.current?.abort();
    err.value = '';
    if (text.trim().length < 2) {
      list.value = null;
      busy.value = false;
      return;
    }
    busy.value = true;
    timer.current = window.setTimeout(async () => {
      const c = (ctl.current = new AbortController());
      try {
        const r = await search(text, me() ?? (view.map.getZoom() > 8 ? view.center : null), c.signal);
        if (!c.signal.aborted) list.value = r;
      } catch (e) {
        if (isAbort(e) || c.signal.aborted) return;
        list.value = [];
        err.value = e instanceof HttpError && e.kind === 'offline' ? 'Sin conexión. Puedes elegir uno de tus sitios guardados o mantener el dedo sobre el mapa.' : 'El buscador no responde. Inténtalo otra vez.';
      }
      if (!c.signal.aborted) busy.value = false;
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

  const s = saved.value, m = me();
  const local = q.value.trim().length >= 2 ? [...s.favs, ...s.recents].filter((p, i, a) => p.name.toLowerCase().includes(q.value.trim().toLowerCase()) && a.findIndex((x) => x.id === p.id) === i).slice(0, 2) : [];
  const shown = list.value ? [...local, ...list.value.filter((p) => !local.some((l) => l.id === p.id || (l.name === p.name && dist(l.at, p.at) < 150)))] : local;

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
            if (shown[0] && !busy.value) pick(shown[0]);
            else run(q.value, 0);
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
              <button type="button" key={c.id} onClick={() => { stack.value = stack.value.slice(0, -1); openCategory(c); }}>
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
        {q.value && shown.map((p) => (
          <Row key={p.id} lead={<i class="dot"><PlaceIcon n={p.icon} /></i>} title={p.name} sub={[p.kind !== 'Dirección' && p.kind !== 'Calle' ? p.kind : '', p.address].filter(Boolean).join(', ')} end={m && fmtDist(dist(m, p.at))} onClick={() => pick(p)} />
        ))}
        {busy.value && !shown.length && <Spinner label="Buscando" />}
        {err.value && <p class="hint">{err.value}</p>}
        {q.value && !busy.value && !err.value && list.value && !shown.length && <p class="hint">No hay resultados para «{q.value}». Prueba con menos palabras o añade la ciudad.</p>}
        <div class="sab" />
      </div>
    </div>
  );
}
