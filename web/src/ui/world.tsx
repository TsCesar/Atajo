import { useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import type { BBox, LngLat } from '../util/geo.ts';
import { view } from '../map/view.ts';
import { chunk, tilesOf } from '../offline/catalog.ts';
import { planBytes, planTiles, zoneMap } from '../offline/parts.ts';
import { installed } from '../offline/regions.ts';
import { tilesAlong } from '../offline/tiles.ts';
import { loadCountry, loadWorld, netEntry, tooNew, zonesOfRegion, netFor, offer, regionsOf, sizeOf, zoneAt, zonesAlong, type CountryDetail, type Offer, type World, type WorldCountry, type WorldZone } from '../offline/world.ts';
import { gazetteer, type Town } from '../search/gazetteer.ts';
import { plainRegion, regionNamed, type Region } from '../search/regions.ts';
import { fold } from '../search/text.ts';
import { countryName } from '../api/world.ts';
import { atlas, getPointer } from '../atlas/live.ts';
import { me, plan, say } from '../state/app.ts';
import { freeSpace, groupJobs, groupState, startGroup, startTiles, tileJob } from '../state/downloads.ts';
import { session } from '../state/nav.ts';
import { Btn, Icon, Row, Spinner, Toggle } from './kit.tsx';

export const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')}\u00a0GB` : b >= 1e6 ? `${Math.round(b / 1e6)}\u00a0MB` : `${Math.max(1, Math.round(b / 1e3))}\u00a0kB`);
const dateOf = (s: string) => new Date(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
const has = (id: string, v: string) => { const r = installed.value.find((x) => x.id === id); return !!r && (r.version ?? '') >= v; };
const left = (o: Offer) => o.entries.filter((e) => !has(e.id, e.version)).reduce((s, e) => s + Object.values(e.files).reduce((a, f) => a + f.size, 0), 0);
const launch = (o: Offer) => { const why = startGroup(o.group, o.entries); say(why ?? `Descargando ${o.group.name}`); return !why; };

type Pick =
  | { k: 'country'; c: WorldCountry }
  | { k: 'region'; r: Region; c: WorldCountry }
  | { k: 'part'; name: string; kind: string; box: BBox | null; keys: string[]; at?: LngLat; line?: LngLat[] };

/** Un país: entero, por regiones o por zonas sueltas. */
function Country({ c, world, onClose }: { c: WorldCountry; world: World; onClose: () => void }) {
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
      <div class="dl-head"><b>{c.n}</b><Btn n="x" label="Cerrar" hideLabel kind="plain" onClick={onClose} /></div>
      <p class="fine">Datos del {dateOf(c.v)}. Incluye mapa, cálculo y recálculo de rutas y búsqueda de direcciones sin conexión.</p>
      {det === undefined && <Spinner label="Consultando" />}
      {det === null && <p class="fine warn">No se ha podido leer la lista de zonas. Comprueba la conexión y vuelve a entrar.</p>}
      {det && whole.value && (
        <>
          <Toggle on={places.value} label="Incluir lugares" sub="Comercios, servicios y sitios para visitar, con sus horarios. Se actualizan aparte" onChange={(v) => (places.value = v)} />
          {rest === 0 ? <p class="fine"><Icon n="check" s={16} /> Ya está todo descargado y al día.</p> : <Btn n="download-simple" kind="main" disabled={running} label={running ? 'Descargando…' : `Descargar ${c.n} (${mb(rest)})`} onClick={() => launch(whole.value!) && onClose()} />}
          {nets.map((n) => <Row key={n.id} lead={<Icon n="road-horizon" s={20} />} title={n.n} sub={`Para rutas sin conexión entre países · ${mb(Object.values(n.files).reduce((s, f) => s + f[1], 0))}`} end={<Icon n="download-simple" s={18} />} onClick={() => launch({ group: { id: n.id, name: n.n, kind: 'red', bbox: n.b, members: [n.id] }, entries: [netEntry(n)] })} />)}
          {det.zonas.length > 1 && (
            <>
              <h4>O solo una parte</h4>
              {regionsOf(det).map((r) => {
                const on = r.zones.every((z) => sel.value.has(z.id)), some = !on && r.zones.some((z) => sel.value.has(z.id));
                return (
                  <div key={r.name}>
                    <Row lead={<span class={`check ${on ? 'on' : some ? 'some' : ''}`} role="checkbox" aria-checked={on}>{on && <Icon n="check" s={14} />}</span>} title={r.name} sub={`${r.zones.length > 1 ? `${r.zones.length} zonas · ` : ''}${mb(r.bytes)}${r.zones.every((z) => has(z.id, z.v)) ? ' · descargada' : ''}`} end={r.zones.length > 1 ? <button type="button" class="btn plain only" aria-label={`Ver las zonas de ${r.name}`} onClick={(e) => { e.stopPropagation(); open.value = open.value === r.name ? '' : r.name; }}><Icon n={open.value === r.name ? 'caret-up' : 'caret-down'} s={18} /></button> : undefined} onClick={() => toggle(r.zones)} />
                    {open.value === r.name && r.zones.map((z) => <Row key={z.id} class="sub" lead={<span class={`check ${sel.value.has(z.id) ? 'on' : ''}`} role="checkbox" aria-checked={sel.value.has(z.id)}>{sel.value.has(z.id) && <Icon n="check" s={14} />}</span>} title={z.n} sub={`${mb(sizeOf(z))}${has(z.id, z.v) ? ' · descargada' : ''}`} onClick={() => toggle([z])} />)}
                  </div>
                );
              })}
              {part.value && <Btn n="download-simple" kind="main" class="sticky" label={left(part.value) ? `Descargar ${part.value.group.name} (${mb(left(part.value))})` : 'Ya lo tienes descargado'} disabled={!left(part.value)} onClick={() => launch(part.value!) && onClose()} />}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** Una comunidad, un estado o una provincia: una sola descarga, aunque por dentro sean varias zonas. */
function RegionPick({ r, c, onClose }: { r: Region; c: WorldCountry; onClose: () => void }) {
  const zones = useSignal<WorldZone[] | null | undefined>(undefined), o = useSignal<Offer | null>(null), places = useSignal(false), packs = useSignal(0), det = useSignal<CountryDetail | null>(null);
  useEffect(() => {
    void (async () => {
      const d = await loadCountry(c), g = await gazetteer(), l = d ? zonesOfRegion(d, r, (g?.within(c.cc, r.box ?? c.b) ?? []).map((t) => t.at)) : null;
      det.value = d; zones.value = l; packs.value = (await getPointer())?.paises[c.cc]?.size ?? 0;
    })().catch(() => (zones.value = null));
  }, [r.name, c.f]);
  useEffect(() => { if (det.value && zones.value?.length) void offer(det.value, zones.value, { places: places.value, name: r.name, id: `region-${c.cc.toLowerCase()}-${plainRegion(r.name).replace(/[^a-z0-9]+/g, '-').slice(0, 40)}` }).then((x) => (o.value = x)); }, [det.value, zones.value, places.value]);
  const z = zones.value, rest = o.value ? left(o.value) : 0, running = groupJobs.value.some((g) => g.id === o.value?.group.id && groupState(g).state !== 'done');
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{r.name}</b><Btn n="x" label="Cerrar" hideLabel kind="plain" onClick={onClose} /></div>
      {z === undefined && <Spinner label="Calculando el tamaño" />}
      {(z === null || (z && !z.length)) && <p class="fine warn">{z ? `Los mapas de ${c.n} no están repartidos por regiones: descarga el país entero.` : 'No se ha podido leer la lista de zonas. Comprueba la conexión y vuelve a entrar.'}</p>}
      {z && z.length > 0 && (
        <>
          <p class="fine">Datos del {dateOf(c.v)}. Incluye mapa, cálculo y recálculo de rutas y búsqueda de direcciones sin conexión.{z.length === 1 && !fold(z[0].n).includes(fold(r.name)) ? ` Va dentro de la zona «${z[0].n}».` : ''}</p>
          {packs.value > 0 && <Toggle on={places.value} label={`Incluir los lugares de ${c.n}`} sub={`Comercios, servicios y sitios para visitar, con sus horarios. Van juntos los de todo el país: ${mb(packs.value)}`} onChange={(v) => (places.value = v)} />}
          {o.value && (rest === 0 ? <p class="fine"><Icon n="check" s={16} /> Ya está todo descargado y al día.</p> : <Btn n="download-simple" kind="main" disabled={running} label={running ? 'Descargando…' : `Descargar ${r.name} (${mb(rest)})`} onClick={() => launch(o.value!) && onClose()} />)}
        </>
      )}
    </div>
  );
}

/** Un municipio, lo que se ve en el mapa o el corredor de una ruta. */
function Part({ p, onClose }: { p: Extract<Pick, { k: 'part' }>; onClose: () => void }) {
  const zones = useSignal<{ detail: CountryDetail; zone: WorldZone }[] | null | undefined>(undefined), bytes = useSignal(-1), routes = useSignal(true), extra = useSignal<Offer | null>(null);
  useEffect(() => {
    void (async () => {
      const l = p.line ? await zonesAlong(p.line) : (await Promise.all((p.box ? [[p.box[0], p.box[1]], [p.box[2], p.box[1]], [p.box[0], p.box[3]], [p.box[2], p.box[3]], [(p.box[0] + p.box[2]) / 2, (p.box[1] + p.box[3]) / 2]] : [p.at!]).map((q) => zoneAt(q as LngLat)))).filter((x): x is NonNullable<typeof x> => !!x);
      const u = [...new Map(l.map((x) => [x.zone.id, { detail: x.detail, zone: x.zone }])).values()];
      zones.value = u.length ? u : null;
      if (!u.length) return;
      const seen = new Set<string>();
      let sum = 0;
      for (const x of u) { const m = zoneMap(x.detail, x.zone); if (m) { const plan = (await planTiles(m, p.keys)).filter((t) => !seen.has(t.key)); plan.forEach((t) => seen.add(t.key)); sum += planBytes(plan); } }
      bytes.value = sum;
      const by = new Map<string, { d: CountryDetail; z: WorldZone[] }>();
      for (const x of u) (by.get(x.detail.cc) ?? by.set(x.detail.cc, { d: x.detail, z: [] }).get(x.detail.cc)!).z.push(x.zone);
      const os = await Promise.all([...by.values()].map(({ d, z }) => offer(d, z, { places: false, routing: true })));
      // Si el corredor cambia de país, la red que los une va incluida
      const w = by.size > 1 ? (await loadWorld()).world : null, net = w && netFor(w, [...by.keys()]);
      if (net) os[0].entries.push(netEntry(net));
      extra.value = { group: { id: `rutas-${p.kind}-${u.map((x) => x.zone.id).join('-').slice(0, 40)}`, name: `Rutas de ${p.name}`, kind: 'zona', bbox: p.box ?? u[0].zone.b, members: os.flatMap((o) => o.entries.map((e) => e.id)) }, entries: os.flatMap((o) => o.entries).filter((e) => e.kind !== 'red' || u.length > 1) };
      extra.value.group.members = extra.value.entries.map((e) => e.id);
    })().catch(() => (zones.value = null));
  }, [p.name]);
  const z = zones.value, busy = tileJob.value && tileJob.value.state !== 'done', rl = extra.value ? left(extra.value) : 0;
  const go = () => {
    const all = bytes.value + (routes.value ? rl : 0), free = freeSpace();
    if (free !== null && free < all * 1.05 + 100e6) return say(`Hacen falta ${mb(all)} libres y en el teléfono quedan ${mb(free)}. Libera espacio y vuelve a intentarlo.`);
    // El mapa del municipio y las rutas de su zona son una sola descarga: una barra y unos botones
    const both = routes.value && !!extra.value && rl > 0;
    if (both) { const why = startGroup({ ...extra.value!.group, name: p.name }, extra.value!.entries); if (why) return say(why); }
    void startTiles({ key: `${p.kind}:${p.name}`, name: p.name, part: 1, parts: 1, box: p.box, list: p.keys, ...(z ? { from: z.map((x) => ({ base: x.detail.base, zone: x.zone })) } : {}), ...(both ? { with: extra.value!.group.id } : {}) });
    say(`Descargando ${p.name}`);
    onClose();
  };
  return (
    <div class="zone-detail">
      <div class="dl-head"><b>{p.name}</b><Btn n="x" label="Cerrar" hideLabel kind="plain" onClick={onClose} /></div>
      {z === undefined && <Spinner label="Calculando el tamaño" />}
      {z === null && <><p class="fine">Este sitio no está todavía en los mapas publicados. Se puede guardar el mapa por partes, sin rutas nuevas ni búsqueda sin conexión.</p>{chunk(p.keys).map((l, i, a) => <Btn key={i} n="download-simple" label={a.length > 1 ? `Parte ${i + 1} de ${a.length}` : 'Descargar el mapa'} disabled={!!busy} onClick={() => { void startTiles({ key: `${p.kind}:${p.name}:${i}`, name: p.name, part: i + 1, parts: a.length, box: a.length === 1 ? p.box : null, list: l }); onClose(); }} />)}</>}
      {z && (
        <>
          <p class="fine">{bytes.value < 0 ? 'Calculando el tamaño del mapa…' : `Mapa: ${mb(bytes.value)}.`} Datos del {dateOf(z[0].zone.v)}.</p>
          {rl > 0 && <Toggle on={routes.value} label="Con rutas y búsqueda sin conexión" sub={`De ${z.map((x) => x.zone.n).slice(0, 3).join(', ')}${z.length > 3 ? ` y ${z.length - 3} zonas más` : ''}: ${mb(rl)}`} onChange={(v) => (routes.value = v)} />}
          <Btn n="download-simple" kind="main" disabled={bytes.value < 0 || !!busy} label={busy ? 'Hay otra descarga en marcha' : bytes.value < 0 ? 'Calculando…' : `Descargar (${mb(bytes.value + (routes.value ? rl : 0))})`} onClick={go} />
        </>
      )}
    </div>
  );
}

/** Buscar y elegir qué descargar, de todo el mundo. */
export function WorldPicker() {
  const world = useSignal<World | null | undefined>(undefined), cached = useSignal(false), q = useSignal(''), pick = useSignal<Pick | null>(null), towns = useSignal<Town[]>([]), regs = useSignal<Region[]>([]), many = useSignal<Set<string> | null>(null), here = useSignal<{ country: WorldCountry; zone: WorldZone } | null>(null);
  useEffect(() => { void loadWorld().then((r) => { world.value = r.world; cached.value = r.cached; const m = me(); if (m) void zoneAt(m).then((z) => (here.value = z)); }); }, []);
  const type = (t: string) => { q.value = t; void gazetteer().then((g) => { if (!g || q.value !== t) return; const long = t.trim().length >= 3, own = long ? regionNamed(t) : null, l = long ? g.regions?.suggest(t, here.value?.country.cc ?? 'ES') ?? [] : []; towns.value = t.trim().length >= 2 ? g.suggest(t, me(), 6) : []; regs.value = [...l.filter((r) => fold(r.name) !== fold(own?.name ?? '')), ...(own && !own.box ? [own] : [])].sort((a, b) => +(fold(b.name) === fold(t)) - +(fold(a.name) === fold(t))); }); };
  const w = world.value, route = session.value?.route ?? plan.value.routes[plan.value.sel];
  const town = async (t: Town) => {
    const m = await atlas.muniNamed(t.name, t.cc, t.at).catch(() => null), box: BBox = m?.box ?? [t.at[0] - 0.06, t.at[1] - 0.045, t.at[0] + 0.06, t.at[1] + 0.045];
    pick.value = { k: 'part', name: t.name, kind: 'Municipio', box, keys: tilesOf(box), at: t.at };
  };
  if (w && pick.value?.k === 'country') return <Country c={pick.value.c} world={w} onClose={() => (pick.value = null)} />;
  if (pick.value?.k === 'region') return <RegionPick r={pick.value.r} c={pick.value.c} onClose={() => (pick.value = null)} />;
  if (pick.value?.k === 'part') return <Part p={pick.value} onClose={() => (pick.value = null)} />;
  // Un país que empieza por lo escrito va delante de las regiones y los municipios que se llaman parecido (Andorra, antes que Andorra la Vieja)
  const f = fold(q.value), hits = (w?.paises ?? []).filter((c) => !f || fold(c.n).includes(f)), first = f.length > 1 ? hits.filter((c) => fold(c.n).startsWith(f)).sort((a, b) => a.n.length - b.n.length) : [], list = hits.filter((c) => !first.includes(c)), home = here.value?.country, conts = [...new Set(list.map((c) => c.k))].sort((a, b) => Number(b === home?.k) - Number(a === home?.k) || a.localeCompare(b, 'es'));
  const land = (c: WorldCountry) => <Row key={c.cc} lead={many.value ? <span class={`check ${many.value.has(c.cc) ? 'on' : ''}`} role="checkbox" aria-checked={many.value.has(c.cc)}>{many.value.has(c.cc) && <Icon n="check" s={14} />}</span> : <i class="dot"><Icon n="map-trifold" s={18} /></i>} title={c.n} sub={`${mb(c.t)}${c.z > 1 ? ` · ${c.z} zonas` : ''}`} end={many.value ? undefined : <Icon n="caret-right" s={18} />} onClick={() => { if (many.value) { const s = new Set(many.value); if (!s.delete(c.cc)) s.add(c.cc); many.value = s; } else pick.value = { k: 'country', c }; }} />;
  const chosen = many.value ? (w?.paises ?? []).filter((c) => many.value!.has(c.cc)) : [];
  const several = async () => {
    const ds = (await Promise.all(chosen.map(loadCountry))).filter((d): d is CountryDetail => !!d), os = await Promise.all(ds.map((d) => offer(d)));
    // La red internacional que una los países elegidos va con ellos
    const one = w && ds.length > 1 ? netFor(w, ds.map((d) => d.cc)) : undefined, nets = (one ? [one] : (w?.redes ?? []).filter((n) => ds.filter((d) => n.ccs.includes(d.cc)).length > 1)).map(netEntry), entries = [...os.flatMap((o) => o.entries), ...nets];
    const names = ds.map((d) => d.n);
    if (launch({ group: { id: `paises-${ds.map((d) => d.cc.toLowerCase()).join('-').slice(0, 50)}`, name: names.length > 3 ? `${names.length} países` : names.join(', '), kind: 'pais', bbox: [-180, -85, 180, 85], members: entries.map((e) => e.id) }, entries })) many.value = null;
  };
  return (
    <>
      <label class="search-field">
        <Icon n="magnifying-glass" s={20} />
        <input type="search" placeholder="País, región, provincia o municipio" value={q.value} onInput={(e) => type(e.currentTarget.value)} aria-label="Buscar qué descargar" />
      </label>
      {!q.value && here.value && <Row lead={<i class="dot pink"><Icon n="gps-fix" s={18} /></i>} title={`Donde estás: ${here.value.zone.n}`} sub={`${here.value.country.n === here.value.zone.n ? '' : `${here.value.country.n} · `}${mb(sizeOf(here.value.zone))}`} onClick={() => (pick.value = { k: 'country', c: here.value!.country })} />}
      {!q.value && route && <Row lead={<i class="dot"><Icon n="road-horizon" s={18} /></i>} title="El corredor de tu ruta" sub="Mapa a lo largo del recorrido, con rutas y búsqueda de las zonas por las que pasa" onClick={() => (pick.value = { k: 'part', name: 'Corredor de la ruta', kind: 'Corredor', box: null, keys: tilesAlong(route.line.coords), line: route.line.coords })} />}
      {!q.value && <Row lead={<i class="dot"><Icon n="frame-corners" s={18} /></i>} title="Lo que se ve en el mapa" sub="Acerca o aleja el mapa antes de entrar" onClick={() => { const b = view.box as BBox, keys = tilesOf(b); if (keys.length > 60000) return say('La zona es demasiado grande: acerca el mapa o descarga el país'); pick.value = { k: 'part', name: 'Zona del mapa', kind: 'Zona', box: b, keys }; }} />}
      {first.map(land)}
      {q.value && w && regs.value.map((r) => { const c = w.paises.find((x) => x.cc === r.cc); return c && <Row key={`r:${r.cc}:${r.name}`} lead={<i class="dot"><Icon n="map-trifold" s={18} /></i>} title={r.parts?.length === 1 && !r.box ? `Provincia de ${r.name}`.replace(/^Provincia de (Comunidad|Región|Principado|Islas|La Rioja|Cantabria|Navarra|Asturias|Ceuta|Melilla)/, '$1') : r.name} sub={`Región · ${c.n}`} onClick={() => (pick.value = { k: 'region', r, c })} />; })}
      {q.value && towns.value.map((t) => <Row key={`${t.name}${t.at}`} lead={<i class="dot"><Icon n="buildings" s={18} /></i>} title={t.name} sub={`Municipio · ${w?.paises.find((c) => c.cc === t.cc)?.n ?? `${countryName(t.cc)}, todavía sin mapas publicados`}`} onClick={() => void town(t)} />)}
      {w === undefined && <Spinner label="Consultando los mapas disponibles" />}
      {w === null && tooNew.value && <p class="hint">Los mapas publicados ahora necesitan una versión más nueva de Atajo. Actualiza la aplicación para descargar más; los que ya tienes siguen funcionando.</p>}
      {w === null && !tooNew.value && <p class="hint">No se ha podido leer la lista de mapas. Comprueba la conexión y vuelve a intentarlo.</p>}
      {w && (
        <>
          {conts.map((k) => (
            <section key={k}>
              <h4 class="sec">{k}</h4>
              {list.filter((c) => c.k === k).sort((a, b) => Number(b.cc === home?.cc) - Number(a.cc === home?.cc)).map(land)}
            </section>
          ))}
          {!hits.length && !towns.value.length && !regs.value.length && <p class="hint">«{q.value}» no está entre los mapas publicados.</p>}
          {!q.value && w.paises.length > 1 && (many.value ? <><Btn n="download-simple" kind="main" class="sticky" disabled={!chosen.length} label={chosen.length ? `Descargar ${chosen.length} ${chosen.length === 1 ? 'país' : 'países'} (${mb(chosen.reduce((s, c) => s + c.t, 0))})` : 'Elige uno o varios países'} onClick={() => void several()} /><Btn label="Cancelar" onClick={() => (many.value = null)} /></> : <Btn n="check" label="Elegir varios países" onClick={() => (many.value = new Set())} />)}
          <p class="fine">{w.paises.length} países disponibles{cached.value ? ' (lista guardada, sin conexión)' : ''}. Se irán añadiendo más sin tener que actualizar la aplicación.</p>
        </>
      )}
    </>
  );
}
