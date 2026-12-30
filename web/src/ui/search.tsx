import { catName, kindName } from '../i18n/kinds.ts';
import { Rich } from './rich.tsx';
import { msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { cascade } from './motion.ts';
import { plain, searchLive, warmSearch } from '../api/search.ts';
import { countriesAround, countryName } from '../api/world.ts';
import type { Doubt, Progress } from '../search/engine.ts';
import { byCountry, landOf, type Group } from '../search/groups.ts';
import type { Intent } from '../search/intent.ts';
import { fold } from '../search/text.ts';
import { enabled } from '../state/features.ts';
import { isWeak, stateOf, placedBy } from '../util/live.ts';
import { myPlaces } from '../state/corrections.ts';
import { isAbort, HttpError } from '../api/http.ts';
import { CATEGORIES } from '../search/catalog.ts';
import { host, on } from '../native/bridge.ts';
import { view } from '../map/view.ts';
import { fmtDist } from '../nav/phrases.ts';
import { back, editPlan, me, online, openAnyCategory, openPlace, plan, push, say, setHome, setWork, stack, visitTarget, type SearchFor } from '../state/app.ts';
import { isKind, openAsk, placeAt, readAsk, sayAsk } from '../state/ask.ts';
import { addRecent, saved } from '../state/settings.ts';
import { addStop } from '../state/nav.ts';
import type { Place } from '../types.ts';
import { dist, type LngLat } from '../util/geo.ts';
import { nearestOf, preOf } from '../state/nearby.ts';
import { warmFind } from '../state/warm.ts';
import { quickCats, SightsHero } from './explore.tsx';
import { whereabouts } from './whereabouts.ts';
import { Btn, Icon, PlaceIcon, Row } from './kit.tsx';

const HINT: Record<SearchFor, string> = { go: msg('buscar.calle_sitio_ciudad_o_tipo_de_sitio'), from: msg('buscar.desde_donde_sales'), stop: msg('buscar.anadir_una_parada'), last: msg('buscar.y_el_destino_final'), home: msg('buscar.direccion_de_tu_casa'), work: msg('buscar.direccion_de_tu_trabajo'), detour: msg('comun.parar_por_el_camino'), visit: msg('buscar.anadir_un_sitio_al_viaje') };

const OFFLINE = msg('buscar.sin_conexion_no_aparece_nada_con_ese');
const FAILED = msg('comun.no_se_ha_podido_completar_la_busqueda');
/** El primero no es seguro que sea lo que se busca: se enseña, pero diciéndolo. */
const DOUBT: Record<Doubt, string> = { varios: msg('buscar.hay_varios_que_se_llaman_asi_elige_el'), parecido: msg('buscar.puede_que_busques_uno_de_estos'), portal: msg('buscar.no_consta_ese_numero_lo_mas_cercano_en'), lejos: msg('buscar.no_aparece_donde_dices_en_otros_sitios'), fuera: msg('buscar.cerca_de_ti_no_hay_ninguno_con_ese') };
/** Cuántos se ven de cada país que no es este antes de pedir más. */
const ABROAD = 4;

export function SearchScreen({ why, text }: { why: SearchFor; text?: string }) {
  const q = useSignal(text ?? ''), prog = useSignal<Progress | null>(null), busy = useSignal(false), err = useSignal(''), alike = useSignal(false), open = useSignal<string[]>([]);
  const input = useRef<HTMLInputElement>(null), ctl = useRef<AbortController | null>(null), timer = useRef(0), deepTimer = useRef(0);
  /** Se puede pedir un tipo de sitio: al ir a algún lado o al buscar una parada, no al guardar la dirección de casa. */
  const kinds = why === 'go' || why === 'stop' || why === 'detour';

  useEffect(() => {
    input.current?.focus();
    warmSearch(); warmFind();
    // Búsqueda que llega de otra app (atajo://search?q=…) o de la voz: como si se hubiera pulsado Buscar
    if (text) void submit(text);
    return on('dictated', (t: string) => { q.value = t; void submit(t); });
  }, []);

  /** Busca al escribir; tras una pausa (o al pulsar Buscar), a fondo: más fuentes y más lejos. */
  const run = (text: string, wait = 280, deep = false): Promise<Progress | null> => {
    clearTimeout(timer.current);
    clearTimeout(deepTimer.current);
    ctl.current?.abort();
    err.value = '';
    if (!deep) { alike.value = false; open.value = []; }
    if (text.trim().length < 2) {
      prog.value = null;
      busy.value = false;
      return Promise.resolve(null);
    }
    busy.value = true;
    return new Promise((ok) => { timer.current = window.setTimeout(async () => {
      const c = (ctl.current = new AbortController());
      const near = (why === 'visit' && visitTarget.value?.at) || (me() ?? (view.map?.getZoom() > 8 ? view.center : null));
      try {
        const r = await searchLive(text, near, deep, c.signal, (p) => {
          if (!c.signal.aborted) prog.value = p;
        });
        if (c.signal.aborted) return ok(null);
        busy.value = false;
        // No encontrar nada no es un fallo: solo se avisa si no ha contestado nadie
        if (!r.hits.length && r.failed.includes('red')) err.value = OFFLINE;
        else if (!r.hits.length && r.failed.includes('osm') && r.failed.includes('lugares')) err.value = FAILED;
        // Si no hay nada que encaje del todo, a fondo tras una pausa
        if (!deep && !r.hits.some((h) => h.quality !== 'partial')) deepTimer.current = window.setTimeout(() => void run(text, 0, true), 900);
        ok(r);
      } catch (e) {
        if (isAbort(e) || c.signal.aborted) return ok(null);
        busy.value = false;
        err.value = e instanceof HttpError && e.kind === 'offline' ? OFFLINE : FAILED;
        ok(null);
      }
    }, wait); });
  };

  const pick = (p: Place) => {
    input.current?.blur();
    if (why === 'go') return addRecent(p), openPlace(p, { replace: true });
    back();
    if (why === 'home') return setHome(p);
    if (why === 'work') return setWork(p);
    addRecent(p);
    if (why === 'visit') return visitTarget.value?.pick(p);
    if (why === 'detour') return void addStop(p);
    if (why === 'from') return editPlan({ from: p.id === 'me' ? null : p });
    const s = plan.value.stops;
    if (why === 'last') return editPlan({ stops: [...s, p] });
    editPlan({ stops: s.length ? [...s.slice(0, -1), p, s[s.length - 1]] : [p] });
  };

  /** Cierra el buscador y enseña lo pedido en el mapa y en la lista a la vez. */
  const leave = (i: Intent, asked?: string) => {
    input.current?.blur();
    clearTimeout(timer.current); clearTimeout(deepTimer.current); ctl.current?.abort();
    stack.value = stack.value.slice(0, -1);
    void openAsk(i, asked);
  };

  /**
   * Buscar o Intro, sin elegir ninguna sugerencia: un tipo de sitio («veterinarios») se abre en el mapa con su lista; un nombre del
   * que no hay duda, en su ficha; si hay varios que se llaman así, o solo se parecen, se ven todos para elegir.
   */
  const submit = async (t: string) => {
    const text = t.trim();
    if (text.length < 2) return;
    // Lo que iba a buscarse por haber dejado de escribir ya no hace falta: sería preguntar dos veces lo mismo
    clearTimeout(timer.current); clearTimeout(deepTimer.current);
    const i = await readAsk(text);
    if (q.value.trim() !== text) return;
    if (kinds && isKind(i)) return leave(i);
    const had = prog.value, ready = !busy.value && !!had?.done && had.intent.raw.trim() === text ? had : null, mine = localOf(text);
    if (mine[0] && fold(mine[0].name) === fold(text)) return pick(mine[0]);
    if (ready?.sure) return pick(ready.hits[0]);
    const r = await run(text, 0, true);
    if (!r || q.value.trim() !== text) return;
    // Tras mirar a fondo no hay duda: directamente a su ficha
    if (r.sure && mine.length === 0) return pick(r.hits[0]);
    // «Hotel Madrid»: si nada se llama así, los hoteles de Madrid. Y si no consta el nombre pedido («Karting GP León»), los de ese tipo de
    // allí, diciéndolo. Con parecidos a la vista en el mismo sitio, se eligen a mano
    const a = r.intent.also ?? i.also;
    if (!kinds || !a) return;
    // «Shushi» es también una ciudad de Azerbaiyán: si parece una errata y lo que se llama así queda lejos, manda lo que hay aquí al lado
    const at = placeAt(a) ?? me(), fits = r.hits.filter((h) => (h.quality === 'exact' && (!a.guess || !at || dist(h.at, at) < 60000)) || (h.quality === 'complete' && (!at || dist(h.at, at) < 60000)));
    if (!(a.loose ? fits.length || !a.where : fits.some((h) => h.quality === 'exact'))) leave(a, a.loose ? text : undefined);
  };

  const s = saved.value, m = me(), r = prog.value;
  const typed = q.value.trim();
  const ask = kinds && r && isKind(r.intent) && !r.intent.visit ? r.intent : null, also = kinds && !ask ? r?.intent.also ?? null : null;
  // Con algo que se llama justo así, lo de «por si querías decir otra cosa» no hace falta. Si no se ha entendido todo («museo del ferrocarril»),
  // se espera a lo que se llame así: poner «Museos» un momento y quitarlo despista
  const named = !!r?.hits.some((h) => h.quality === 'exact' && (!m || dist(h.at, m) < 60000 || ((h.imp ?? 0) >= 0.35 && (r.sure || !also?.guess)))), spare = also && (also.loose || also.guess) && (named || (also.loose && !also.where && !r?.done && !r?.hits.length)) ? null : also;
  const action = ask ?? spare;
  /** Cada cosa que puede querer decir: «chinos», los restaurantes y los bazares. */
  const senses: Intent[] = action ? [action, ...(action.others ?? []).map((o, k, l) => ({ ...action, category: o.category, cuisine: o.cuisine, others: [{ category: action.category!, ...(action.cuisine ? { cuisine: action.cuisine } : {}) }, ...l.filter((x) => x !== o)] }))] : [];
  // «gasolinera», «farmacias»: lo que se quiere es la de aquí al lado (o la del sitio que se dice), no las que llevan esa palabra en el nombre
  // Los de cerca se enseñan cuando se ha pedido un tipo de sitio; si es solo una posibilidad más («Mezquita de Córdoba»), lo que se llama así va en su fila
  const lists = !!(ask || also?.guess || also?.loose), w = action?.where, spot = action && lists && !(also && also.loose && !also.where) ? (!w || w.kind === 'me' ? m : placeAt(action)) : null, key = spot ? senses.map((x) => `${x.category}:${x.cuisine ?? ''}:${x.brand ?? ''}:${x.open ? 1 : 0}${x.needs ?? ''}`).join('|') + `@${spot[0].toFixed(3)},${spot[1].toFixed(3)}` : '';
  const nearest = useSignal<{ id: string; l: Place[][] } | null>(null);
  useEffect(() => {
    if (!key || !spot) return void (nearest.value = null);
    const c = new AbortController(), n = senses.length > 1 ? 3 : 6, got: Place[][] = senses.map(() => []);
    senses.forEach((x, k) => {
      const put = (l: Place[]) => { if (!c.signal.aborted) { got[k] = l; nearest.value = { id: key, l: [...got] }; } };
      void nearestOf(x.category!, spot, n, c.signal, preOf(x), put).then(put).catch(() => {});
    });
    return () => c.abort();
  }, [key]);
  const groupsOf = key && nearest.value?.id === key ? nearest.value.l : [], close = groupsOf.flat();
  const localOf = (t: string) => (t.length >= 2 ? [...s.favs, ...s.recents, ...myPlaces(t)].filter((p, i, a) => plain(p.name).includes(plain(t)) && a.findIndex((x) => x.id === p.id) === i).slice(0, 2) : []);
  const local = localOf(typed);
  // Con un tipo de sitio, por nombre solo cuenta lo que se llama justo así y está por aquí
  const hits = r ? r.hits.filter((p) => !ask || (p.quality === 'exact' && !!m && dist(m, p.at) < 25000)).filter((p) => !close.some((x) => x.id === p.id || (x.name === p.name && dist(x.at, p.at) < 200)) && !local.some((l) => l.id === p.id || (l.name === p.name && dist(l.at, p.at) < 150))) : [];
  const good = hits.filter((p) => p.quality !== 'partial'), part = hits.filter((p) => p.quality === 'partial');
  // Al salir los primeros resultados, uno detrás de otro; mientras se sigue escribiendo cambian en su sitio, sin moverse
  const some = hits.length > 0 || close.length > 0, list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (some) cascade(list.current!.querySelectorAll('.row')); }, [some]);
  const visit = why === 'go' && r?.intent.visit;
  const away = part[0]?.away;
  const home = countriesAround(m ?? view.center ?? [-3.7, 40.4], 3000, 1)[0] ?? 'ES';
  const groups = byCountry(good, home), split = groups.length > 1 || (groups.length === 1 && !groups[0].home);
  // Con la búsqueda acabada se sabe si hay duda; antes, el aviso iría y vendría
  // «Más lejos» solo se dice si lo primero que se ve está lejos: encima de lo de al lado sería mentira
  const near = !!m && !!groups[0]?.home && groups[0].hits.some((h) => dist(h.at, m) < 60000);
  const doubt = r?.done && !busy.value && !r.pending.length && good.length > 0 && !r.sure && !local.length && !ask ? DOUBT[!r.why || (r.why === 'fuera' && near) ? 'parecido' : r.why] : '';
  const nothing = typed && !busy.value && r?.done && !good.length && !local.length && !action && !visit && !err.value;
  const wait = action ? msg('comun.buscando_establecimientos_cercanos') : hits.length ? msg('comun.buscando_mas_lugares') : msg('buscar.buscando_lugares');
  /** «Restaurante Casa Pepe»: si no se entiende todo, los restaurantes de por aquí van detrás de lo que se llama parecido. */
  const below = !!also && !!also.loose && !also.where && !!r?.hits.some((h) => h.quality === 'exact' || (h.quality !== 'partial' && (!m || dist(h.at, m) < 60000)));
  const row = (p: Place) => <HitRow key={p.id} p={p} at={m} home={home} onClick={() => pick(p)} />;
  const kindRows = () => senses.map((x, k) => {
    const c = CATEGORIES.find((y) => y.id === x.category);
    return (
      <section key={`${x.category}${x.cuisine ?? ''}`} class="s-kind">
        <Row class="ask" lead={<i class="dot pink"><PlaceIcon n={c?.icon} /></i>} title={sayAsk(x)} sub={action?.guess ? msg('buscar.por_si_querias_decir', { propuesta: action.guess }) : senses.length > 1 ? msg('buscar.verlos_todos') : msg('buscar.en_el_mapa_y_en_una_lista_de_mas_cerca')} end={<Icon n="caret-right" s={18} />} onClick={() => leave(x, x.loose ? typed : undefined)} />
        {lists && (groupsOf[k] ?? []).map(row)}
      </section>
    );
  });
  const section = (g: Group) => {
    const all = g.home || open.value.includes(g.cc), l = all ? g.hits : g.hits.slice(0, ABROAD);
    return (
      <>
        {l.map(row)}
        {l.length < g.hits.length && <Row class="sub" lead={<Icon n="caret-down" s={18} />} title={g.cc ? msg('buscar.ver_mas_en', { n: g.hits.length - l.length, pais: countryName(g.cc) }) : msg('buscar.ver_mas', { n: g.hits.length - l.length })} onClick={() => (open.value = [...open.value, g.cc])} />}
      </>
    );
  };
  const lead = groups[0] && !groups[0].home ? groups[0] : null, own = groups.find((g) => g.home), others = groups.filter((g) => g !== lead && !g.home);

  return (
    <div class="page search">
      <div class="search-bar">
        <Btn n="arrow-left" label={msg('buscar.volver')} hideLabel kind="plain" onClick={back} />
        <input
          ref={input}
          type="search"
          enterkeyhint="search"
          autocomplete="off"
          spellcheck={false}
          placeholder={HINT[why]}
          aria-label={HINT[why]}
          value={q.value}
          onInput={(e) => void run((q.value = e.currentTarget.value))}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void submit((q.value = e.currentTarget.value)); } }}
        />
        {q.value ? (
          <>
            <Btn n="x" label={msg('comun.borrar')} hideLabel kind="plain" onClick={() => { q.value = ''; void run(''); input.current?.focus(); }} />
            <Btn n="magnifying-glass" label={msg('buscar.buscar')} hideLabel kind="main" onClick={() => void submit(q.value)} />
          </>
        ) : (
          host && <Btn n="microphone" label={msg('buscar.buscar_por_voz')} hideLabel kind="plain" onClick={() => host!.dictate(msg('buscar.adonde_vamos'))} />
        )}
      </div>
      <div class="page-body" ref={list}>
        {!q.value && why === 'from' && <Row lead={<i class="dot pink"><Icon n="navigation-arrow" s={18} /></i>} title={msg('comun.mi_ubicacion')} onClick={() => pick({ id: 'me', name: msg('comun.mi_ubicacion'), at: m ?? [0, 0] })} />}
        {!q.value && why === 'go' && (
          <>
            {enabled('explore') && <SightsHero />}
            <div class="cats">
              {quickCats(11).map((c) => (
                <button type="button" key={c.id} onClick={() => { stack.value = stack.value.slice(0, -1); openAnyCategory(c); }}>
                  <i><PlaceIcon n={c.icon} s={20} /></i>
                  {catName(c)}
                </button>
              ))}
              <button type="button" onClick={() => push({ id: 'categories' })}><i><Icon n="dots-three-vertical" s={20} /></i>{msg('buscar.mas')}</button>
            </div>
          </>
        )}
        {!q.value && s.home && why !== 'home' && <Row lead={<i class="dot"><Icon n="house" s={18} /></i>} title={msg('buscar.casa')} sub={s.home.address || s.home.name} onClick={() => pick(s.home!)} />}
        {!q.value && s.work && why !== 'work' && <Row lead={<i class="dot"><Icon n="briefcase" s={18} /></i>} title={msg('buscar.trabajo')} sub={s.work.address || s.work.name} onClick={() => pick(s.work!)} />}
        {!q.value && [...s.favs, ...s.recents.filter((r) => !s.favs.some((f) => f.id === r.id))].slice(0, 20).map((p) => (
          <Row key={p.id} lead={<i class="dot"><Icon n={s.favs.includes(p) ? 'star' : 'clock-counter-clockwise'} s={18} /></i>} title={p.name} sub={p.address || kindName(p.kind)} end={m && fmtDist(dist(m, p.at))} onClick={() => pick(p)} />
        ))}
        {q.value && senses.length > 0 && !below && kindRows()}
        {q.value && visit && enabled('explore') && <Row lead={<i class="dot pink"><Icon n="binoculars" s={18} /></i>} title={sayAsk(r!.intent)} sub={msg('buscar.monumentos_museos_naturaleza_y_planes')} end={<Icon n="caret-right" s={18} />} onClick={() => leave(r!.intent)} />}
        {q.value && !online.value && hits.length > 0 && <p class="s-note"><Icon n="wifi-slash" s={16} />{msg('comun.mostrando_resultados_disponibles_sin')}</p>}
        {q.value && local.map(row)}
        {q.value && doubt && <p class="s-sep" role="status">{doubt}</p>}
        {q.value && lead && lead.cc && <h2 class="s-land">{countryName(lead.cc)}</h2>}
        {q.value && lead && section(lead)}
        {q.value && own && split && <h2 class="s-land">{countryName(home)}</h2>}
        {q.value && own && section(own)}
        {q.value && others.length > 0 && (own || lead) && <h2 class="s-land">{msg('buscar.otros_paises')}</h2>}
        {q.value && others.map((g) => <section key={g.cc} class="s-country"><h3>{g.cc ? countryName(g.cc) : msg('buscar.otros_lugares')}</h3>{section(g)}</section>)}
        {q.value && part.length > 0 && (good.length > 0 && !alike.value
          ? <Row class="sub" lead={<Icon n="caret-down" s={18} />} title={msg('buscar.ver_parecidos', { n: part.length })} onClick={() => (alike.value = true)} />
          : <p class="s-sep">{away && !good.length ? msg('buscar.no_aparece_en_en_otros_sitios', { pueblo: away.town }) : good.length ? msg('buscar.otros_resultados_parecidos') : r?.why === 'portal' ? DOUBT.portal : msg('buscar.no_se_han_encontrado_coincidencias')}</p>)}
        {q.value && (!good.length || alike.value) && part.map(row)}
        {q.value && senses.length > 0 && below && kindRows()}
        {q.value && (busy.value || !!r?.pending.length) && <p class="s-status" aria-live="polite"><i />{wait}</p>}
        {q.value && !busy.value && m && hits.length > 3 && <p class="s-foot">{msg('buscar.distancias_en_linea_recta')}</p>}
        {err.value && <div class="hint retry"><p>{err.value}</p><Btn n="arrows-clockwise" label={msg('comun.reintentar')} kind="main" onClick={() => void run(q.value, 0, true)} /></div>}
        {nothing && (
          <div class="s-help">
            <p><Rich k={r?.place && !part.length ? 'buscar.nada_en' : 'buscar.nada'} v={{ texto: typed, sitio: r?.place?.name }} /></p>
            <Row lead={<i class="dot"><Icon n="map-pin" s={18} /></i>} title={msg('buscar.marcar_el_sitio_en_el_mapa')} sub={msg('buscar.cierra_la_busqueda_y_manten_el_dedo')} onClick={() => { back(); say(msg('buscar.manten_el_dedo_sobre_el_mapa_donde')); }} />
            <Row lead={<i class="dot"><Icon n="plus-circle" s={18} /></i>} title={msg('buscar.anadir_este_sitio')} sub={msg('buscar.dinos_donde_esta_y_podras_encontrarlo')} onClick={() => { back(); push({ id: 'missing', name: typed }); }} />
          </div>
        )}
        <div class="sab" />
      </div>
    </div>
  );
}

const HitRow = ({ p, at, home, onClick }: { p: Place; at: LngLat | null; home: string; onClick: () => void }) => {
  const what = p.kind !== 'Dirección' && p.kind !== 'Calle' ? kindName(p.kind) : '', st = p.live ? stateOf(p.live, undefined, isWeak(p)) : null;
  return (
    <Row
      lead={<i class="dot"><PlaceIcon n={p.icon} /></i>}
      title={p.name}
      sub={<>{st?.short && <em class="no">{st.short} </em>}{[what, p.local, p.as && msg('buscar.tambien', { nombre: p.as }), home === 'ES' ? whereabouts(p, landOf(p)) : p.address, placedBy(p)?.short].filter(Boolean).join(', ')}{p.away && p.away.km > 5 && <small class="src"> · {msg('buscar.a_dist_de', { dist: fmtDist(p.away.km * 1000), sitio: p.away.town })}</small>}</>}
      end={at && fmtDist(dist(at, p.at))}
      onClick={onClick}
    />
  );
};
