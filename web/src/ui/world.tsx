import { compare, listAnd, msg } from '../i18n/index.ts';
import { useSignal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import type { BBox, LngLat } from '../util/geo.ts';
import { view } from '../map/view.ts';
import { chunk, tilesOf } from '../offline/catalog.ts';
import { planBytes, planZones } from '../offline/parts.ts';
import { installed } from '../offline/regions.ts';
import { tilesAlong } from '../offline/tiles.ts';
import { loadCountry, loadWorld, netEntry, tooNew, zonesOfRegion, netFor, offer, regionsOf, sizeOf, zoneAt, zonesAlong, zonesIn, type CountryDetail, type Offer, type World, type WorldCountry, type WorldZone } from '../offline/world.ts';
import { gazetteer, type Town } from '../search/gazetteer.ts';
import { sitesCalled } from '../search/names.ts';
import { plainRegion, regionNamed, type Region } from '../search/regions.ts';
import { continentName } from '../offline/naming.ts';
import { fold } from '../search/text.ts';
import { searchLive } from '../api/search.ts';
import { landName, OTHERS, territoriesCalled } from '../api/territories.ts';
import { countryAt, countryBox } from '../api/world.ts';
import { atlas, getPointer } from '../atlas/live.ts';
import { me, plan, say } from '../state/app.ts';
import { freeSpace, groupJobs, groupState, startGroup, startTiles, tileJob } from '../state/downloads.ts';
import { session } from '../state/nav.ts';
import { conn } from '../state/net.ts';
import { bornFrom, mb } from './download.tsx';
export { mb };
import { Btn, Icon, Row, Spinner, Toggle } from './kit.tsx';
import { fmtDay } from '../nav/phrases.ts';

const has = (id: string, v: string) => { const r = installed.value.find((x) => x.id === id); return !!r && (r.version ?? '') >= v; };
const left = (o: Offer) => o.entries.filter((e) => !has(e.id, e.version)).reduce((s, e) => s + Object.values(e.files).reduce((a, f) => a + f.size, 0), 0);
/** Empieza y lleva arriba, a la tarjeta de la descarga, que sale del botón pulsado. Si no se puede, dice por qué y se queda donde estaba. */
const launch = (o: Offer, from?: Element | null) => { const why = startGroup(o.group, o.entries); if (why) say(why); else bornFrom(from); return !why; };

type Pick =
  | { k: 'country'; c: WorldCountry }
  | { k: 'region'; r: Region; c: WorldCountry }
  /** un territorio que va dentro de la lista de otro país */
  | { k: 'inside'; name: string; c: WorldCountry; zone: WorldZone }
  | { k: 'none'; name: string; at: LngLat }
  | { k: 'part'; name: string; kind: string; box: BBox | null; keys: string[]; at?: LngLat; line?: LngLat[] };

/** Un país: entero, por regiones o por zonas sueltas. */
function Country({ c, world, onClose }: { c: WorldCountry; world: World; onClose: (began?: boolean) => void }) {
  const d = useSignal<CountryDetail | null | undefined>(undefined), sel = useSignal<Set<string>>(new Set()), places = useSignal(true), whole = useSignal<Offer | null>(null), part = useSignal<Offer | null>(null), open = useSignal('');
  useEffect(() => { void loadCountry(c).then((x) => (d.value = x)); }, [c.f]);
  const det = d.value;
  useEffect(() => { if (det) void offer(det, undefined, { places: places.value }).then((o) => (whole.value = o)); }, [det, places.value]);
  useEffect(() => {
    if (!det || !sel.value.size) return void (part.value = null);
    const zs = det.zonas.filter((z) => sel.value.has(z.id)), reg = regionsOf(det).find((r) => r.zones.length === zs.length && r.zones.every((z) => sel.value.has(z.id)));
    void offer(det, zs, { places: places.value, ...(reg ? { name: reg.name } : {}) }).then((o) => (part.value = o));
  }, [det, sel.value, places.value]);
  const toggle = (zs: WorldZone[]) => { const s = new Set(sel.value), on = zs.every((z) => s.has(z.id)); for (const z of zs) if (on) s.delete(z.id); else s.add(z.id); sel.value = s; };
  const running = groupJobs.value.some((g) => g.id === whole.value?.group.id && groupState(g).state !== 'done');
  const rest = whole.value ? left(whole.value) : 0, nets = world.redes.filter((n) => n.ccs.includes(c.cc) && !has(n.id, n.v));
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{c.n}</b><Btn n="x" label={msg('comun.cerrar')} hideLabel kind="plain" onClick={() => onClose()} /></div>
      <p class="fine">{msg('mapas.datos_del_incluye_mapa_calculo_y', { dia: fmtDay(c.v) })}</p>
      {det === undefined && <Spinner label={msg('mapas.consultando')} />}
      {det === null && <p class="fine warn">{msg('mapas.no_se_ha_podido_leer_la_lista_de_zonas')}</p>}
      {det && whole.value && (
        <>
          <Toggle on={places.value} label={msg('mapas.incluir_lugares')} sub={msg('mapas.comercios_servicios_y_sitios_para')} onChange={(v) => (places.value = v)} />
          {rest === 0 ? <p class="fine"><Icon n="check" s={16} />{' '}{msg('mapas.ya_esta_todo_descargado_y_al_dia')}</p> : <Btn n="download-simple" kind="main" disabled={running} label={running ? msg('mapas.descargando') : msg('mapas.descargar', { n: c.n, tam: mb(rest) })} onClick={(e) => launch(whole.value!, e.currentTarget as Element) && onClose(true)} />}
          {nets.map((n) => <Row key={n.id} lead={<Icon n="road-horizon" s={20} />} title={n.n} sub={msg('mapas.para_rutas_sin_conexion_entre_paises', { tam: mb(Object.values(n.files).reduce((s, f) => s + f[1], 0)) })} end={<Icon n="download-simple" s={18} />} onClick={() => launch({ group: { id: n.id, name: n.n, kind: 'red', bbox: n.b, members: [n.id] }, entries: [netEntry(n)] })} />)}
          {det.zonas.length > 1 && (
            <>
              <h4>{msg('mapas.o_solo_una_parte')}</h4>
              {regionsOf(det).map((r) => {
                const on = r.zones.every((z) => sel.value.has(z.id)), some = !on && r.zones.some((z) => sel.value.has(z.id));
                return (
                  <div key={r.name}>
                    <Row lead={<span class={`check ${on ? 'on' : some ? 'some' : ''}`} role="checkbox" aria-checked={on}>{on && <Icon n="check" s={14} />}</span>} title={r.name} sub={msg('mapas.descargada', { zonas: r.zones.length > 1 ? `${msg('mapas.n_zonas', { n: r.zones.length })} · ` : '', tam: mb(r.bytes), dur: r.zones.every((z) => has(z.id, z.v)) })} end={r.zones.length > 1 ? <button type="button" class="btn plain only" aria-label={msg('mapas.ver_las_zonas_de', { nombre: r.name })} onClick={(e) => { e.stopPropagation(); open.value = open.value === r.name ? '' : r.name; }}><Icon n={open.value === r.name ? 'caret-up' : 'caret-down'} s={18} /></button> : undefined} onClick={() => toggle(r.zones)} />
                    {open.value === r.name && r.zones.map((z) => <Row key={z.id} class="sub" lead={<span class={`check ${sel.value.has(z.id) ? 'on' : ''}`} role="checkbox" aria-checked={sel.value.has(z.id)}>{sel.value.has(z.id) && <Icon n="check" s={14} />}</span>} title={z.n} sub={msg('mapas.descargada_2', { tam: mb(sizeOf(z)), mapa: !!(has(z.id, z.v)) })} onClick={() => toggle([z])} />)}
                  </div>
                );
              })}
              {part.value && <Btn n="download-simple" kind="main" class="sticky" label={left(part.value) ? msg('mapas.descargar_2', { nombre: part.value.group.name, tam: mb(left(part.value)) }) : msg('mapas.ya_lo_tienes_descargado')} disabled={!left(part.value)} onClick={(e) => launch(part.value!, e.currentTarget as Element) && onClose(true)} />}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Una comunidad, un estado o una provincia: una sola descarga, aunque por dentro sean varias zonas. */
function RegionPick({ r, c, only, onClose }: { r: Partial<Region> & { name: string }; c: WorldCountry; /** ya se sabe qué zonas son */ only?: WorldZone[]; onClose: (began?: boolean) => void }) {
  const zones = useSignal<WorldZone[] | null | undefined>(undefined), o = useSignal<Offer | null>(null), places = useSignal(false), packs = useSignal(0), det = useSignal<CountryDetail | null>(null);
  useEffect(() => {
    void (async () => {
      const d = await loadCountry(c), g = await gazetteer(), l = only ?? (d ? zonesOfRegion(d, r as Region, (g?.within(c.cc, r.box ?? c.b) ?? []).map((t) => t.at)) : null);
      det.value = d; zones.value = l; packs.value = (await getPointer())?.paises[c.cc]?.size ?? 0;
    })().catch(() => (zones.value = null));
  }, [r.name, c.f]);
  useEffect(() => { if (det.value && zones.value?.length) void offer(det.value, zones.value, { places: places.value, name: r.name, id: `region-${c.cc.toLowerCase()}-${plainRegion(r.was ?? r.name).replace(/[^a-z0-9]+/g, '-').slice(0, 40)}` }).then((x) => (o.value = x)); }, [det.value, zones.value, places.value]);
  const z = zones.value, rest = o.value ? left(o.value) : 0, running = groupJobs.value.some((g) => g.id === o.value?.group.id && groupState(g).state !== 'done');
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{r.name}</b><Btn n="x" label={msg('comun.cerrar')} hideLabel kind="plain" onClick={() => onClose()} /></div>
      {z === undefined && <Spinner label={msg('mapas.calculando_el_tamano')} />}
      {(z === null || (z && !z.length)) && <p class="fine warn">{z ? msg('mapas.los_mapas_de_no_estan_repartidos_por', { n: c.n }) : msg('mapas.no_se_ha_podido_leer_la_lista_de_zonas')}</p>}
      {z && z.length > 0 && (
        <>
          <p class="fine">{msg('mapas.datos_del_incluye_mapa_calculo_y', { dia: fmtDay(c.v) })}{z.length === 1 && !fold(z[0].n).includes(fold(r.name)) ? ` ${msg('mapas.va_dentro_de_la_zona', { n: z[0].n })}` : ''}</p>
          {packs.value > 0 && <Toggle on={places.value} label={msg('mapas.incluir_los_lugares_de', { n: c.n })} sub={msg('mapas.comercios_servicios_y_sitios_para_2', { tam: mb(packs.value) })} onChange={(v) => (places.value = v)} />}
          {o.value && (rest === 0 ? <p class="fine"><Icon n="check" s={16} />{' '}{msg('mapas.ya_esta_todo_descargado_y_al_dia')}</p> : <Btn n="download-simple" kind="main" disabled={running} label={running ? msg('mapas.descargando') : msg('mapas.descargar_2', { nombre: r.name, tam: mb(rest) })} onClick={(e) => launch(o.value!, e.currentTarget as Element) && onClose(true)} />)}
        </>
      )}
    </div>
  );
}

/** Un municipio, lo que se ve en el mapa o el corredor de una ruta. */
function Part({ p, onClose }: { p: Extract<Pick, { k: 'part' }>; onClose: (began?: boolean) => void }) {
  const zones = useSignal<{ detail: CountryDetail; zone: WorldZone }[] | null | undefined>(undefined), bytes = useSignal(-1), routes = useSignal(true), extra = useSignal<Offer | null>(null);
  useEffect(() => {
    void (async () => {
      const l = p.line ? await zonesAlong(p.line) : p.kind === 'Zona' && p.box ? await zonesIn(p.box) : (await Promise.all((p.box ? [[p.box[0], p.box[1]], [p.box[2], p.box[1]], [p.box[0], p.box[3]], [p.box[2], p.box[3]], [(p.box[0] + p.box[2]) / 2, (p.box[1] + p.box[3]) / 2]] : [p.at!]).map((q) => zoneAt(q as LngLat)))).filter((x): x is NonNullable<typeof x> => !!x);
      const u = [...new Map(l.map((x) => [x.zone.id, { detail: x.detail, zone: x.zone }])).values()];
      zones.value = u.length ? u : null;
      if (!u.length) return;
      bytes.value = (await planZones(u.map((x) => ({ base: x.detail.base, zone: x.zone })), p.keys)).parts.reduce((s, x) => s + planBytes(x.plan), 0);
      const by = new Map<string, { d: CountryDetail; z: WorldZone[] }>();
      for (const x of u) (by.get(x.detail.cc) ?? by.set(x.detail.cc, { d: x.detail, z: [] }).get(x.detail.cc)!).z.push(x.zone);
      const os = await Promise.all([...by.values()].map(({ d, z }) => offer(d, z, { places: false, routing: true })));
      // Si el corredor cambia de país, la red que los une va incluida
      const w = by.size > 1 ? (await loadWorld()).world : null, net = w && netFor(w, [...by.keys()]);
      if (net) os[0].entries.push(netEntry(net));
      extra.value = { group: { id: `rutas-${p.kind}-${u.map((x) => x.zone.id).join('-').slice(0, 40)}`, name: msg('mapas.rutas_de_2', { nombre: p.name }), kind: 'zona', bbox: p.box ?? u[0].zone.b, members: os.flatMap((o) => o.entries.map((e) => e.id)) }, entries: os.flatMap((o) => o.entries).filter((e) => e.kind !== 'red' || u.length > 1) };
      extra.value.group.members = extra.value.entries.map((e) => e.id);
    })().catch(() => (zones.value = null));
  }, [p.name]);
  const z = zones.value, busy = tileJob.value && tileJob.value.state !== 'done', rl = extra.value ? left(extra.value) : 0;
  const go = (from: Element) => {
    const all = bytes.value + (routes.value ? rl : 0), free = freeSpace();
    if (free !== null && free < all * 1.05 + 100e6) return say(msg('mapas.hacen_falta_libres_y_en_el_telefono', { tam: mb(all), tam2: mb(free) }));
    // El mapa del municipio y las rutas de su zona son una sola descarga: una barra y unos botones
    const both = routes.value && !!extra.value && rl > 0;
    if (both) { const why = startGroup({ ...extra.value!.group, name: p.name }, extra.value!.entries); if (why) return say(why); }
    void startTiles({ key: `${p.kind}:${p.name}`, name: p.name, part: 1, parts: 1, box: p.box, list: p.keys, ...(z ? { from: z.map((x) => ({ base: x.detail.base, zone: x.zone })) } : {}), ...(both ? { with: extra.value!.group.id } : {}) });
    bornFrom(from); onClose(true);
  };
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{p.name}</b><Btn n="x" label={msg('comun.cerrar')} hideLabel kind="plain" onClick={() => onClose()} /></div>
      {z === undefined && <Spinner label={msg('mapas.calculando_el_tamano')} />}
      {z === null && <><p class="fine">{msg('mapas.este_sitio_no_esta_todavia_en_los')}</p>{chunk(p.keys).map((l, i, a) => <Btn key={i} n="download-simple" label={a.length > 1 ? msg('mapas.parte_de', { i: i + 1, a: a.length }) : msg('mapas.descargar_el_mapa')} disabled={!!busy} onClick={(e) => { void startTiles({ key: `${p.kind}:${p.name}:${i}`, name: p.name, part: i + 1, parts: a.length, box: a.length === 1 ? p.box : null, list: l }); bornFrom(e.currentTarget as Element); onClose(true); }} />)}</>}
      {z && (
        <>
          <p class="fine">{bytes.value < 0 ? msg('mapas.calculando_el_tamano_del_mapa') : msg('mapas.mapa_2', { tam: mb(bytes.value) })}{' '}{msg('mapas.datos_del_2', { dia: fmtDay(z[0].zone.v) })}</p>
          {rl > 0 && <Toggle on={routes.value} label={msg('mapas.con_rutas_y_busqueda_sin_conexion')} sub={msg('mapas.rutas_de', { zonas: listAnd([...z.map((x) => x.zone.n).slice(0, 3), ...(z.length > 3 ? [msg('mapas.zonas_mas', { n: z.length - 3 })] : [])]), tam: mb(rl) })} onChange={(v) => (routes.value = v)} />}
          <Btn n="download-simple" kind="main" disabled={bytes.value < 0 || !!busy} label={busy ? msg('mapas.hay_otra_descarga_en_marcha') : bytes.value < 0 ? msg('mapas.calculando') : msg('mapas.descargar_3', { tam: mb(bytes.value + (routes.value ? rl : 0)) })} onClick={(e) => go(e.currentTarget as Element)} />
        </>
      )}
    </div>
  );
}

/** De lo que no hay mapa: se dice, y se ofrece lo que sí se puede. */
function None({ p, onPart, onClose }: { p: Extract<Pick, { k: 'none' }>; onPart: (x: Pick) => void; onClose: (began?: boolean) => void }) {
  const box: BBox = [p.at[0] - 0.3, p.at[1] - 0.22, p.at[0] + 0.3, p.at[1] + 0.22];
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{p.name}</b><Btn n="x" label={msg('comun.cerrar')} hideLabel kind="plain" onClick={() => onClose()} /></div>
      <p class="fine"><em class="tag">{msg('mapas.sin_generar')}</em>{' '}{msg('mapas.su_cartografia_todavia_no_se_ha')}</p>
      <Btn n="download-simple" label={msg('mapas.guardar_solo_el_mapa')} onClick={() => onPart({ k: 'part', name: p.name, kind: 'Municipio', box, keys: tilesOf(box), at: p.at })} />
    </div>
  );
}
/** En qué mapa va un punto, preguntado una vez. */
const spots = new Map<string, Promise<Awaited<ReturnType<typeof zoneAt>>>>(), spotOf = (at: LngLat) => { const k = at.join(); let s = spots.get(k); if (!s) { s = zoneAt(at).catch(() => { spots.delete(k); return null; }); spots.set(k, s); } return s; };
const Tag = ({ on, t }: { on?: boolean; t: string }) => <em class={`tag ${on ? 'on' : ''}`}>{t}</em>;
/** Un territorio sin lista propia: dentro de la de otro país, o sin generar todavía. */
function OtherLand({ cc, at, onPick }: { cc: string; at: LngLat; onPick: (p: Pick) => void }) {
  const z = useSignal<Awaited<ReturnType<typeof zoneAt>> | undefined>(undefined), name = landName(cc);
  useEffect(() => void spotOf(at).then((x) => (z.value = x)), [cc]);
  const s = z.value;
  return <Row class={s === null ? 'off' : ''} lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={name} sub={s === undefined ? msg('mapas.consultando') : s ? msg('mapas.en_los_mapas_de', { n: s.country.n, tam: mb(sizeOf(s.zone)) }) : OTHERS.find((o) => o[0] === cc)?.[1]} end={s === null ? <Tag t={msg('mapas.sin_generar')} /> : <Icon n="caret-right" s={18} />} onClick={() => s !== undefined && onPick(s ? { k: 'inside', name, c: s.country, zone: s.zone } : { k: 'none', name, at })} />;
}
/** Un pueblo que no está en la lista de la aplicación, encontrado preguntando. */
interface Found { name: string; at: LngLat; cc: string; sub: string }
const TOWNS = /^(Ciudad|Municipio|Pueblo|Aldea|Localidad|Isla|Región|Estado|Provincia|Distrito|Barrio)$/;

/** Buscar y elegir qué descargar, de todo el mundo. `children`: lo que se enseña mientras no se busca nada. */
export function WorldPicker({ children }: { children?: ComponentChildren }) {
  const world = useSignal<World | null | undefined>(undefined), cached = useSignal(false), q = useSignal(''), pick = useSignal<Pick | null>(null), towns = useSignal<Town[]>([]), regs = useSignal<Region[]>([]), lands = useSignal<string[]>([]), found = useSignal<Found[]>([]), asking = useSignal(false);
  const many = useSignal<Set<string> | null>(null), here = useSignal<{ country: WorldCountry; zone: WorldZone } | null>(null), open = useSignal('');
  useEffect(() => { void loadWorld().then((r) => { world.value = r.world; cached.value = r.cached; const m = me(); if (m) void zoneAt(m).then((z) => (here.value = z)); }); }, []);
  const ctl = useRef<AbortController | null>(null), timer = useRef(0);
  const type = (t: string) => {
    q.value = t; found.value = []; asking.value = false; ctl.current?.abort(); clearTimeout(timer.current);
    const now = () => q.value === t, text = t.trim(), home = here.value?.country.cc ?? 'ES';
    if (text.length < 2 && !/[^\x00-\u024f]/.test(text)) { towns.value = []; regs.value = []; lands.value = []; return; }
    void territoriesCalled(text).then((l) => { if (now()) lands.value = l; });
    void gazetteer().then(async (g) => {
      if (!g) return;
      const own = text.length >= 3 ? regionNamed(text) : null, f = fold(text), { towns: tw, regions: l } = await sitesCalled(g, text, home, me());
      if (!now()) return;
      towns.value = tw;
      regs.value = [...l.filter((r) => fold(r.name) !== fold(own?.name ?? '')), ...(own && !own.box ? [own] : [])].sort((a, b) => +(fold(b.name) === f) - +(fold(a.name) === f));
      // Un pueblo que no está en la lista: se pregunta, que en el mundo hay millones
      if (tw.some((x) => fold(x.name) === f) || l.length || lands.value.length > 1 || text.length < 3 || conn.value === 'offline') return;
      timer.current = window.setTimeout(async () => {
        const c = (ctl.current = new AbortController()); asking.value = true;
        const r = await searchLive(text, me(), true, c.signal, () => {}).catch(() => null);
        if (c.signal.aborted || !now()) return;
        asking.value = false;
        found.value = (r?.hits ?? []).filter((p) => TOWNS.test(p.kind ?? '') && !tw.some((x) => x.name === p.name && Math.abs(x.at[0] - p.at[0]) < 0.2)).slice(0, 6).map((p) => { const cc = countryAt(p.at) ?? p.live?.cc ?? ''; return { name: p.name, at: p.at, cc, sub: [p.address && fold(p.address) !== fold(p.name) ? p.address : '', cc ? landName(cc) : ''].filter(Boolean).join(', ') }; });
      }, 700);
    });
  };
  const w = world.value, route = session.value?.route ?? plan.value.routes[plan.value.sel];
  const town = async (t: { name: string; cc: string; at: LngLat }) => {
    const m = await atlas.muniNamed(t.name, t.cc, t.at).catch(() => null), box: BBox = m?.box ?? [t.at[0] - 0.06, t.at[1] - 0.045, t.at[0] + 0.06, t.at[1] + 0.045];
    pick.value = { k: 'part', name: t.name, kind: 'Municipio', box, keys: tilesOf(box), at: t.at };
  };
  /** `began`: se ha empezado a descargar, y no solo cerrado: se deja de buscar y se ve la descarga. */
  const p = pick.value, shut = (began?: boolean) => { pick.value = null; if (began === true) type(''); }, box = (x: ComponentChildren) => <div class="card">{x}</div>;
  if (w && p?.k === 'country') return box(<Country c={p.c} world={w} onClose={shut} />);
  if (p?.k === 'region') return box(<RegionPick r={p.r} c={p.c} onClose={shut} />);
  if (p?.k === 'inside') return box(<RegionPick r={{ name: p.name }} c={p.c} only={[p.zone]} onClose={shut} />);
  if (p?.k === 'part') return box(<Part p={p} onClose={shut} />);
  if (p?.k === 'none') return box(<None p={p} onPart={(x) => (pick.value = x)} onClose={shut} />);
  const text = q.value.trim(), all = w?.paises ?? [], byCc = new Map(all.map((c) => [c.cc, c])), home = here.value?.country;
  const done = (c: WorldCountry) => installed.value.some((r) => r.cc === c.cc && r.kind !== 'lugares' && r.kind !== 'red');
  const land = (c: WorldCountry) => <Row key={c.cc} lead={many.value ? <span class={`check ${many.value.has(c.cc) ? 'on' : ''}`} role="checkbox" aria-checked={many.value.has(c.cc)}>{many.value.has(c.cc) && <Icon n="check" s={14} />}</span> : <i class="dot"><Icon n="map-trifold" s={18} /></i>} title={c.n} sub={msg('mapas.algo_descargado', { tam: mb(c.t), z: c.z > 1 ? ` · ${msg('mapas.n_zonas', { n: c.z })}` : '', done: !!(done(c)) })} end={many.value ? undefined : <Icon n="caret-right" s={18} />} onClick={() => { if (many.value) { const s = new Set(many.value); if (!s.delete(c.cc)) s.add(c.cc); many.value = s; } else pick.value = { k: 'country', c }; }} />;
  const other = (cc: string) => { const o = OTHERS.find((x) => x[0] === cc); return o && !byCc.has(cc) ? <OtherLand key={cc} cc={cc} at={o[2]} onPick={(x) => (pick.value = x)} /> : null; };
  const chosen = many.value ? all.filter((c) => many.value!.has(c.cc)) : [];
  const several = async (from: Element) => {
    const ds = (await Promise.all(chosen.map(loadCountry))).filter((d): d is CountryDetail => !!d), os = await Promise.all(ds.map((d) => offer(d)));
    // La red internacional que una los países elegidos va con ellos
    const one = w && ds.length > 1 ? netFor(w, ds.map((d) => d.cc)) : undefined, nets = (one ? [one] : (w?.redes ?? []).filter((n) => ds.filter((d) => n.ccs.includes(d.cc)).length > 1)).map(netEntry), entries = [...os.flatMap((o) => o.entries), ...nets];
    const names = ds.map((d) => d.n);
    if (launch({ group: { id: `paises-${ds.map((d) => d.cc.toLowerCase()).join('-').slice(0, 50)}`, name: names.length > 3 ? msg('mapas.paises', { nombres: names.length }) : names.join(', '), kind: 'pais', bbox: [-180, -85, 180, 85], members: entries.map((e) => e.id) }, entries }, from)) many.value = null;
  };
  // Primero los territorios que se llaman así, después las regiones, los municipios y lo que se ha encontrado preguntando
  const hits = lands.value, sure = hits.filter((cc) => fold(landName(cc)).startsWith(fold(text)) || hits.length < 3), rest = hits.filter((cc) => !sure.includes(cc)).slice(0, 8);
  const landRow = (cc: string) => {
    const c = byCc.get(cc), b = c ? null : countryBox(cc);
    return c ? land(c) : other(cc) ?? (b && <Row key={cc} class="off" lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={landName(cc)} end={<Tag t={msg('mapas.sin_generar')} />} onClick={() => (pick.value = { k: 'none', name: landName(cc), at: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] })} />);
  };
  const nowhere = (cc: string) => !byCc.has(cc) && !OTHERS.some((o) => o[0] === cc);
  const conts = [...new Set(all.map((c) => c.k))].sort((a, b) => Number(b === home?.k) - Number(a === home?.k) || compare(continentName(a), continentName(b))), extra = [...new Set(OTHERS.map((o) => o[1]))].filter((k) => !conts.includes(k));
  const none = !!w && !!text && !hits.length && !towns.value.length && !regs.value.length && !found.value.length && !asking.value;
  return (
    <>
      <section class="set">
        <label class="search-field big">
          <Icon n="magnifying-glass" s={20} />
          <input type="search" enterkeyhint="search" autocomplete="off" spellcheck={false} placeholder={msg('mapas.pais_region_o_ciudad_del_mundo')} value={q.value} onInput={(e) => type(e.currentTarget.value)} aria-label={msg('mapas.buscar_que_descargar')} />
          {q.value && <Btn n="x" label={msg('mapas.borrar_lo_escrito')} hideLabel kind="plain" onClick={() => type('')} />}
        </label>
        {w === undefined && <Spinner label={msg('mapas.consultando_los_mapas_disponibles')} />}
        {w === null && tooNew.value && <p class="hint">{msg('mapas.los_mapas_publicados_ahora_necesitan')}</p>}
        {w === null && !tooNew.value && <p class="hint">{msg('mapas.no_se_ha_podido_leer_la_lista_de_mapas')}</p>}
        {!text && (
          <div class="card">
            {here.value && <Row lead={<i class="dot pink"><Icon n="gps-fix" s={18} /></i>} title={msg('mapas.donde_estas', { n: here.value.zone.n })} sub={`${here.value.country.n === here.value.zone.n ? '' : `${here.value.country.n} · `}${mb(sizeOf(here.value.zone))}`} end={<Icon n="caret-right" s={18} />} onClick={() => (pick.value = { k: 'country', c: here.value!.country })} />}
            {route && <Row lead={<i class="dot"><Icon n="road-horizon" s={18} /></i>} title={msg('mapas.el_corredor_de_tu_ruta')} sub={msg('mapas.mapa_a_lo_largo_del_recorrido_con')} onClick={() => (pick.value = { k: 'part', name: msg('mapas.corredor_de_la_ruta'), kind: 'Corredor', box: null, keys: tilesAlong(route.line.coords), line: route.line.coords })} />}
            <Row lead={<i class="dot"><Icon n="frame-corners" s={18} /></i>} title={msg('mapas.lo_que_se_ve_en_el_mapa')} sub={msg('mapas.acerca_o_aleja_el_mapa_antes_de_entrar')} onClick={() => { const b = view.box as BBox, keys = tilesOf(b); if (keys.length > 60000) return say(msg('mapas.la_zona_es_demasiado_grande_acerca_el')); pick.value = { k: 'part', name: msg('mapas.zona_del_mapa'), kind: 'Zona', box: b, keys }; }} />
          </div>
        )}
        {text && w && (sure.length + regs.value.length + towns.value.length + rest.length + found.value.length > 0 || asking.value) && (
          <div class="card">
            {sure.map(landRow)}
            {regs.value.map((r) => { const c = byCc.get(r.cc); return c && <Row key={`r:${r.cc}:${r.name}`} lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={r.parts?.length === 1 && !r.box && !/^(Comunidad|Región|Principado|Islas|La Rioja|Cantabria|Navarra|Asturias|Ceuta|Melilla)/.test(r.was ?? r.name) ? msg('mapas.provincia_de', { nombre: r.name }) : r.name} sub={msg('mapas.region', { n: c.n })} end={<Icon n="caret-right" s={18} />} onClick={() => (pick.value = { k: 'region', r, c })} />; })}
            {towns.value.map((t) => <Row key={`${t.name}${t.at}`} class={nowhere(t.cc) ? 'off' : ''} lead={<i class="dot"><Icon n="buildings" s={18} /></i>} title={t.name} sub={msg('mapas.municipio_2', { pais: landName(t.cc) })} end={nowhere(t.cc) ? <Tag t={msg('mapas.sin_generar')} /> : <Icon n="caret-right" s={18} />} onClick={() => (nowhere(t.cc) ? (pick.value = { k: 'none', name: t.name, at: t.at }) : void town(t))} />)}
            {found.value.map((t) => <Row key={`f:${t.name}${t.at}`} lead={<i class="dot"><Icon n="map-pin" s={18} /></i>} title={t.name} sub={t.sub} end={<Icon n="caret-right" s={18} />} onClick={() => void town(t)} />)}
            {rest.map(landRow)}
            {asking.value && <p class="s-status" aria-live="polite"><i />{msg('comun.buscando_en_todo_el_mundo')}</p>}
          </div>
        )}
        {none && <p class="hint">{msg('mapas.ningun_pais_region_ni_ciudad_se_llama', { texto: text })}</p>}
      </section>
      {!text && children}
      {!text && w && (
        <section class="set">
          <h3 class="sec">{msg('mapas.todo_el_mundo')}</h3>
          <div class="card">
            {[...conts, ...extra].map((k) => {
              const l = all.filter((c) => c.k === k).sort((a, b) => Number(b.cc === home?.cc) - Number(a.cc === home?.cc)), o = OTHERS.filter((x) => x[1] === k && !byCc.has(x[0])), on = open.value === k || !!many.value;
              return (
                <div key={k} class="cont">
                  <Row lead={<i class="dot"><Icon n="globe" s={18} /></i>} title={continentName(k)} sub={msg('mapas.paises_y_territorios', { l: l.length + o.length })} end={<Icon n={on ? 'caret-up' : 'caret-down'} s={18} />} onClick={() => (open.value = on ? '' : k)} expanded={on} />
                  {on && l.map(land)}
                  {on && !many.value && o.map(([cc]) => other(cc))}
                </div>
              );
            })}
          </div>
          {many.value ? <div class="dl-acts pad sticky"><Btn n="download-simple" kind="main" disabled={!chosen.length} label={chosen.length ? msg('mapas.descargar_pais', { elegidos: chosen.length, tam: mb(chosen.reduce((s, c) => s + c.t, 0)) }) : msg('mapas.elige_uno_o_varios_paises')} onClick={(e) => void several(e.currentTarget as Element)} /><Btn label={msg('comun.cancelar')} onClick={() => (many.value = null)} /></div> : all.length > 1 && <Btn n="check" label={msg('mapas.elegir_varios_paises')} class="more" onClick={() => (many.value = new Set())} />}
          <p class="fine">{msg('mapas.paises_y_territorios_con_mapa_propio', { n: all.length, n2: cached.value })}</p>
        </section>
      )}
    </>
  );
}
WorldPicker.own = true;
