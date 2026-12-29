/**
 * Atajo Explore: qué ver en cualquier sitio. Los lugares salen de los paquetes de datos, que juntan OpenStreetMap,
 * Wikidata, Overture y registros oficiales de patrimonio: así una ciudad enseña su catedral, sus palacios, sus
 * plazas y sus museos sin que nadie los haya escrito a mano. Donde no hay paquete se usa la consulta en vivo.
 */
import { msg } from '../i18n/index.ts';
import { classify, heritageOf, parseCharge, sightsNear, type Sight, type SightKind } from '../api/explore.ts';
import { countriesAround, countriesNear } from '../api/world.ts';
import { commonsThumb } from './media.ts';
import { aboutTown, legible, regionName, unreadable } from '../atlas/names.ts';
import { atlas } from '../atlas/live.ts';
import { tagsOf } from '../atlas/kinds.ts';
import { CATEGORIES } from '../api/overpass.ts';
import { KIND_NAMES } from '../api/explore.ts';
import type { Place } from '../types.ts';
import { SRC, type AtlasPlace, type Layer } from '../atlas/format.ts';
import type { AtlasMuni, Area } from '../atlas/set.ts';
import { dist, inBbox, type BBox, type Line, type LngLat } from '../util/geo.ts';
import { fold } from '../search/text.ts';

const KIND: [RegExp, SightKind][] = [
  [/^(building:(cathedral|basilica|church|chapel|mosque|synagogue|temple|monastery)|historic:(church|monastery|wayside_shrine)|amenity:(place_of_worship|monastery))$/, 'religioso'],
  [/^(tourism:(museum|gallery|artwork)|amenity:(theatre|arts_centre|library|exhibition_centre|planetarium))$/, 'cultura'],
  [/^tourism:viewpoint$/, 'mirador'],
  [/^(tourism:(zoo|theme_park|aquarium)|leisure:(water_park|escape_game|miniature_golf|bowling_alley)|landuse:winter_sports)$/, 'ocio'],
  [/^(natural:(waterfall|cave_entrance|beach|gorge|volcano|hot_spring|geyser|arch|glacier|water|peak)|waterway:waterfall|leisure:(nature_reserve|garden|park)|geological:.*)$/, 'naturaleza'],
  [/^(historic:.*|building:(castle|palace)|man_made:(lighthouse|tower|windmill|watermill|bridge|obelisk|observatory)|place:square|amenity:fountain|heritage:.*|bridge:.*|landuse:cemetery)$/, 'historia'],
  [/^(amenity:marketplace|craft:winery|craft:brewery)$/, 'gastronomia'],
  [/^route:hiking$/, 'sendero'],
  [/^tourism:attraction$/, 'otro'],
];
/** Lo que se visita solo si es de verdad notable: hay miles de parques, iglesias, plazas y picos corrientes. */
const COMMON = /^(leisure:(park|garden|nature_reserve)|building:(church|chapel|temple)|amenity:(place_of_worship|library|fountain|theatre|marketplace)|place:square|natural:(peak|water|beach)|man_made:(tower|bridge)|historic:(memorial|wayside_cross|wayside_shrine|building|heritage|tomb)|tourism:artwork|landuse:cemetery|craft:.*)$/;
/** Construcciones que Wikidata mete en «edificio» y no se visitan. */
const PLAIN = /\b(ruta europea|autopista|autov[ií]a|carretera|highway|motorway|autobahn|stade|stadium|stadion|estadio|estadi|barrage|presa|embalse|dam|central (nuclear|t[eé]rmica|hidro)|hospital|universi|colegio|school|instituto|aeropuerto|airport|centro comercial|oficinas|office|empresa)\b/i;
/** Espacios públicos al aire libre: sin entrada salvo que los datos digan otra cosa. */
const OPEN_AIR = /^(place:square|tourism:(viewpoint|artwork)|historic:(memorial|city_gate|citywalls|wayside_cross)|amenity:fountain|leisure:park|natural:(beach|waterfall|peak)|waterway:waterfall|man_made:bridge)$/;
const NOT_VISITED = /^historic:(boundary_stone|milestone|charcoal_pile|no|yes|citywalls_remains|locomotive|vehicle|aircraft|tank|cannon)$/;

/** Entidades que Overture coloca entre los monumentos. */
const ENTITY = /^(fundaci|asociaci|federaci|sindicat|hermandad|cofrad|club|colegio oficial|instituto|consejo|c[aá]mara)|\b(s\.?l\.?u?|s\.?a\.?)$/i;
/** Lo que es famoso como institución y no como sitio al que ir: la universidad o la academia salen, pero no las primeras. */
const BODY = /^(universidad|instituci[oó]n|academia|escuela|sociedad|organizaci[oó]n|agencia|empresa|compañ[ií]a)\b/i;
/** Lo que Wikidata pone en un punto sin que se pueda ir a verlo: divisiones, caminos, bases, documentos, lenguas y costumbres. */
const ABSTRACT = /^((antigua )?capital del?|patrimonio documental|manuscrito|poema|libro|texto|c[oó]dice|lengua|idioma|dialecto|alfabeto|danza|baile|m[uú]sica|canto|fiesta|festival|carnaval|tradici[oó]n|costumbre|ruta|itinerario|camino|sendero|red|l[ií]nea|canal|r[ií]o|regi[oó]n|prefectura|provincia|departamento|condado|gobernaci[oó]n|autopista|autov[ií]a|carretera|base (a[eé]rea|naval|militar|conjunta)|central (nuclear|t[eé]rmica|hidroel[eé]ctrica)|planta (nuclear|petroqu[ií]mica))\b/i;
/** Barcos hundidos, con el punto en alta mar. Los que son museo se visitan. */
const SHIP = /^(acorazado|crucero|destructor|portaaviones|submarino|buque|barco|nav[ií]o|fragata|corbeta|transatl[aá]ntico)\b/i;
const TEAM = /^(club|equipo|asociaci[oó]n|federaci[oó]n)\b/i;
/** Tipo de visita de un lugar, o null si no es para visitar. */
export function visitKind(p: AtlasPlace): SightKind | null {
  if (!p.name || p.state === 'cerrado' || NOT_VISITED.test(p.cat) || (p.tags?.historic && !p.imp && NOT_VISITED.test(`historic:${p.tags.historic}`))) return null;
  // Rutas y caminos enteros, peregrinaciones y provincias: no están en un punto al que ir
  const about = p.tags?.description ?? '';
  // «Fallen Astronaut» está en la Luna: sus coordenadas lunares caen en el desierto de Argelia
  if (p.wd === 'Q1161218') return null;
  // Ni un poema del siglo XIV guardado en un museo, ni Constantinopla, que es la propia ciudad
  if (/^peregrinaci[oó]n\b/i.test(about) || (p.id[0] === 'q' && (ABSTRACT.test(about) || (SHIP.test(about) && !/museo/i.test(about)) || (aboutTown(about) && p.tags?.visita === 'otro' && p.tags.heritage !== 'unesco')))) return null;
  // La sede de un club de fútbol protegida como patrimonio no es más visita que el Cristo Redentor: es el club el que es conocido
  if (p.id[0] === 'q' && TEAM.test(about)) return null;
  // «Tiráspol», en Tiráspol, es el cartel de la estación; Pompeya, en Pompeya, sí es lo que se va a ver
  if (p.tags?.visita === 'otro' && !p.tags.heritage && p.town && fold(p.name) === fold(p.town)) return null;
  const v = p.tags?.visita as SightKind | undefined, k = KIND.find(([re]) => re.test(p.cat))?.[1];
  if (k) {
    // Una iglesia o una fuente cualquiera no; la que un catálogo oficial de monumentos cuenta con sus palabras, sí
    if (COMMON.test(p.cat) && !(p.imp || p.tags?.heritage || p.tags?.wikipedia || p.wd || ((p.src & SRC.oficial) && (p.tags?.description?.length ?? 0) >= 120))) return null;
    if (p.cat === 'historic:building' && v === 'otro' && !p.tags?.heritage && ((p.imp ?? 0) < 0.3 || PLAIN.test(`${p.name} ${p.tags?.description ?? ''}`))) return null;
    if (p.cat === 'tourism:attraction') { const c = classify(`${p.name}. ${p.tags?.description ?? ''}`); return c === 'otro' ? v ?? 'otro' : c; }
    return k;
  }
  // Categorías de Overture: solo lo que dice claramente que se visita y con datos fiables
  if (!p.cat.includes(':')) {
    if (p.q < 45) return null;
    if (/museum|art_gallery/.test(p.cat)) return 'cultura';
    if (/monument|castle|palace|landmark|historic|ruins|archaeolog/.test(p.cat)) return p.imp || (p.q >= 65 && !ENTITY.test(p.name)) ? 'historia' : null;
    if (/zoo|aquarium|theme_park|amusement|water_park/.test(p.cat)) return 'ocio';
    if (/viewpoint|scenic|lookout/.test(p.cat)) return 'mirador';
    if (/winery/.test(p.cat)) return /bodega|vi[nñ]|lagar|wine|cellar|cave|weingut|cantina/i.test(p.name) && !/climatiz|laborat|vinoteca|enol[oó]g|\bbar\b/i.test(p.name) ? 'gastronomia' : null;
    return null;
  }
  return v && v !== 'otro' && (p.imp ?? 0) >= (p.cat.startsWith('leisure:') || p.cat === 'building:stadium' ? 0.6 : 0.1) ? v : null;
}
/** Cocina de la zona: entra en «Gastronomía» si su ficha lo dice. */
const REGIONAL = /regional|spanish|tapas|local|basque|galician|catalan|andalusian|asturian|castilian|traditional|portuguese|french|italian/;

/** «white strip on top of yellow strip»: dice cómo están pintadas las marcas del sendero, no qué es. */
const BLAZE = /\b(strips?|stripes?|blazes?|waymark\w*|franjas?|rayas?|bandas?|trazos?|balises?|traits?)\b/i, PAINT = /\b(white|yellow|red|green|blue|orange|blanc\w*|amarill\w*|roj\w*|verd\w*|azul\w*|jaune\w*|rouge\w*|bianc\w*|gialle?\w*|ross\w*)\b/i;
export function sightOf(p: AtlasPlace, cc: string, ver: string): Sight | null {
  const own = visitKind(p);
  if (!own) return null;
  const raw = tagsOf(p), t = own === 'sendero' && raw.description && BLAZE.test(raw.description) && PAINT.test(raw.description) ? { ...raw, description: '' } : raw, kind: SightKind = own === 'otro' && t.heritage ? 'historia' : own, fee = parseCharge(t.charge) ?? (t.fee && !/^(yes|no)$/.test(t.fee) ? parseCharge(t.fee) : null), price = t.fee === 'no' || (fee === null && !t.fee && OPEN_AIR.test(p.cat) && !/^(private|no|customers|permit)$/.test(t.access ?? '') && !t.building && (!t.opening_hours || t.opening_hours === '24/7')) ? 0 : fee ?? undefined;
  const heritage = t.heritage === 'bic' ? msg('comun.bien_de_interes_cultural') : t.heritage === 'unesco' ? msg('comun.patrimonio_mundial_unesco') : t.heritage === 'si' ? msg('guias.patrimonio_protegido') : heritageOf(t);
  // Importancia: en cuántas Wikipedias está, y algo más si está protegido, tiene foto o texto
  const importance = Math.min(1, (p.imp ?? 0) * (/stadium/.test(p.cat) || BODY.test(t.description ?? '') || t.leisure === 'stadium' || /^(antiguo )?(estadio|campo de f[uú]tbol|recinto deportivo)\b/i.test(t.description ?? '') ? 0.5 : 0.85) + (heritage ? (heritage.includes('UNESCO') ? 0.2 : 0.1) : 0) + (t.image ? 0.05 : 0) + (t.wikipedia ? 0.05 : 0) + (kind === 'cultura' && p.cat === 'tourism:museum' ? 0.05 : 0) + 0.05);
  const said = legible(p.name, p.alt, t.wikipedia), // La subida es la de la ruta entera: si aquí solo está un trozo, o no cuadra con lo que mide, no se cuenta
    up = t.cortes ? 0 : Number.parseFloat(t.ascent ?? ''), trail = kind === 'sendero' ? { km: +(t.km ?? 0), ...(t.circular ? { ring: true } : {}), ...(up > 0 && up <= +(t.km ?? 0) * 300 ? { up: Math.round(up) } : {}), ...(t.ref ? { ref: t.ref } : {}), ...(t.network ? { net: t.network } : {}), ...(t.from ? { from: t.from } : {}), ...(t.to ? { to: t.to } : {}), ...(t.sac_scale ? { hard: t.sac_scale } : {}), ...(t.cortes ? { gaps: true } : {}) } : undefined;
  return {
    ...(trail ? { trail } : {}),
    id: /^[nwr]\d/.test(p.id) ? `osm:${p.id}` : `lp:${p.id}`, name: said.name, ...(said.local ? { local: said.local } : {}), at: p.at, kind, importance, description: t.description && t.description.length < 160 ? t.description : undefined, summary: t.description && t.description.length >= 160 ? t.description : undefined,
    image: t.image && !/^https?:/.test(t.image) ? { url: commonsThumb(t.image, 500), file: t.image.replace(/^(File|Archivo):/, '') } : undefined,
    hours: t.opening_hours, price, fee: price === 0 ? 'gratis' : t.fee === 'yes' || t.charge || price ? 'de pago' : undefined, wheelchair: t.wheelchair === 'yes' ? 'sí' : t.wheelchair === 'limited' ? 'en parte' : t.wheelchair === 'no' ? 'no' : undefined,
    website: t.website, phone: t.phone, heritage, sources: ['datos'], town: p.town, address: p.addr, article: t.wikipedia, wd: p.wd, alt: p.alt, period: t.periodo ?? t.start_date, architect: t.architect, live: { state: p.state, date: p.date, ver, cc }, cat: t.historic && !p.cat.startsWith('historic') ? `${p.cat} ${t.historic}` : p.cat,
  };
}

/** Un centro de interpretación es otra visita que el palacio en el que está. */
const CENTER = /\b(centro de interpretaci[oó]n|aula arqueol[oó]gica)\b/i;
const norm = (s: string) => fold(s).replace(/\b(de|del|la|el|los|las|san|santa|real|iglesia|museo)\b/g, ' ').replace(/\s+/g, ' ').trim();
/** Quita repetidos: el mismo monumento como edificio, como sitio histórico y como atracción. */
export function dedupe(l: Sight[]): Sight[] {
  const out: Sight[] = [], named = new Map<string, Sight>(), entry = new Map<string, Sight>(), grid = new Map<string, Sight[]>(), key = (x: number, y: number) => `${Math.floor(x * 300)},${Math.floor(y * 300)}`;
  // Una ruta a pie empieza donde otra cosa: solo repite a otra ruta con el mismo nombre, el mismo inicio y casi los mismos kilómetros
  const walks: Sight[] = [];
  for (const s of l) if (s.trail) { const n = norm(s.name); if (!walks.some((o) => norm(o.name) === n && (o.trail!.ref ?? '') === (s.trail!.ref ?? '') && dist(o.at, s.at) < 1500 && Math.abs(o.trail!.km - s.trail!.km) <= 0.15 * s.trail!.km)) walks.push(s); }
  for (const s of [...l].sort((a, b) => b.importance - a.importance)) {
    if (s.trail) continue;
    const x = Math.floor(s.at[0] * 300), y = Math.floor(s.at[1] * 300), n = norm(s.name);
    let twin: Sight | undefined;
    for (let i = -1; i <= 1 && !twin; i++) for (let j = -1; j <= 1 && !twin; j++) twin = grid.get(`${x + i},${y + j}`)?.find((o) => { const m = norm(o.name); if (/\bmuseo\b/i.test(o.name) !== /\bmuseo\b/i.test(s.name) && s.kind !== o.kind && s.importance >= 0.2) return false; if (CENTER.test(o.name) !== CENTER.test(s.name) && s.kind !== o.kind) return false; return dist(o.at, s.at) < 180 && (m === n || (n.length > 4 && m.length > 4 && (m.includes(n) || n.includes(m)))); });
    // Solo se completan entre sí si son lo mismo: la entrada libre del Paseo del Prado no es la del museo de al lado
    if (twin) { if (fold(twin.name) === fold(s.name) || (s.wd && s.wd === twin.wd)) for (const k of ['hours', 'website', 'phone', 'image', 'summary', 'description', 'heritage', 'article', 'price', 'fee', 'wheelchair'] as const) if (twin[k] === undefined && s[k] !== undefined && !(k === 'fee' && twin.price !== undefined)) (twin as any)[k] = s[k]; continue; }
    // La Quebrada de Humahuaca, con el mismo artículo y el punto en dos pueblos, es una
    if (s.wd) { const o = entry.get(s.wd); if (o && dist(o.at, s.at) < 60000) { if (!o.image && s.image) o.image = s.image; continue; } }
    // «Muralla romana» en tres puntos de la misma ciudad es una sola visita
    // Y un paraje grande está dos veces con el punto en sitios distintos: el Palmeral de Elche, como parque y como patrimonio
    if (!twin && n.length > 4) { const o = named.get(n); if (o && dist(o.at, s.at) < (s.importance >= 0.5 && fold(o.name) === fold(s.name) && (s.kind === 'naturaleza' || /UNESCO/.test(`${o.heritage}${s.heritage}`)) ? 40000 : s.kind === 'naturaleza' && o.kind === 'naturaleza' ? 3500 : s.importance < 0.3 ? 1500 : 0)) continue; }
    const c = { ...s };
    if (s.wd && !entry.has(s.wd)) entry.set(s.wd, c);
    if (!named.has(n)) named.set(n, c);
    out.push(c);
    (grid.get(key(s.at[0], s.at[1])) ?? grid.set(key(s.at[0], s.at[1]), []).get(key(s.at[0], s.at[1]))!).push(c);
  }
  return out.concat(walks);
}

export type SightScope =
  | { k: 'near'; at: LngLat }
  | { k: 'muni'; at: LngLat; name?: string; cc?: string }
  /** la provincia de aquí o, con `named`, la región que se haya escrito */
  | { k: 'region'; at: LngLat; name?: string; named?: (signal?: AbortSignal) => Promise<{ name: string; area: Extract<Area, { kind: 'region' | 'box' }> } | null> }
  | { k: 'country'; cc: string; at: LngLat }
  | { k: 'route'; line: Line; from: number }
  | { k: 'dest'; at: LngLat; name: string };
export interface SightList { list: Sight[]; area: string; at: LngLat; ver: string; /** consulta en vivo: menos completa */ live: boolean; muni?: AtlasMuni | null }

/** Sitios para visitar en un ámbito, de más a menos destacados. */
export async function sightsIn(s: SightScope, signal?: AbortSignal, onPart?: (l: SightList) => void): Promise<SightList> {
  const at: LngLat = s.k === 'route' ? s.line.at(s.from).p : s.at;
  let muni: AtlasMuni | null = null, area: Area | null = null, name = '';
  const seed: Sight[] = [];
  const read = async (cc: string, ok: (p: AtlasPlace) => boolean) => {
    const { packs: [k] } = await atlas.packs([cc], signal);
    return k ? { l: (await k.file.top(signal)).filter(ok).flatMap((p) => sightOf(p, cc, k.ver) ?? []), ver: k.ver } : null;
  };
  try {
    if (s.k === 'country') {
      const r = await read(s.cc, () => true);
      if (r?.l.length) return { list: dedupe(r.l), area: '', at, ver: r.ver, live: false };
    }
    if (s.k === 'region' && s.named) {
      const g = await s.named(signal);
      if (g) {
        area = g.area; name = g.name;
        if (g.area.kind === 'region') {
          const ids = new Set(g.area.munis.map((m) => m.id)), r = await read(g.area.cc, (p) => p.muni !== undefined && ids.has(p.muni));
          if (r?.l.length) { const first: SightList = { list: dedupe(r.l), area: name, at: area.at, ver: r.ver, live: false }; if (first.list.length >= 300) return first; seed.push(...r.l); onPart?.(first); }
        }
      }
    } else if (s.k === 'muni' || s.k === 'region') {
      muni = (s.k === 'muni' && s.name ? await atlas.muniNamed(s.name, s.cc ?? 'ES', at, signal) : null) ?? (await atlas.muniAt(at, signal));
      if (muni && s.k === 'region') {
        const reg = await atlas.regionOf(muni, signal), ids = new Set(reg?.munis.map((m) => m.id)), called = (n: string) => (unreadable(n) ? regionName(undefined, muni!.cc) : n);
        const r = reg && (await read(muni.cc, (p) => p.muni !== undefined && ids.has(p.muni)));
        // Lo destacado de la provincia sale al momento; si es poco, se sigue leyendo celda a celda
        if (r?.l.length) { const first: SightList = { list: dedupe(r.l), area: called(reg!.name), at, ver: r.ver, live: false, muni }; if (first.list.length >= 300) return first; seed.push(...r.l); onPart?.(first); }
        if (reg) { area = { kind: 'region', cc: muni.cc, region: reg.name, munis: reg.munis, box: reg.box, at }; name = called(reg.name); }
      } else if (muni) { area = { kind: 'muni', muni, at }; name = muni.name; }
    }
    if (s.k === 'near' || s.k === 'dest' || ((s.k === 'muni' || s.k === 'region') && !area)) area = { kind: 'near', at, max: s.k === 'dest' ? 12000 : 25000 };
    if (s.k === 'route') area = { kind: 'route', line: s.line, from: s.from, to: Math.min(s.line.length, s.from + 400000), width: 6000 };
    const found = new Map<string, Sight>(seed.map((x) => [x.id, x]));
    let ver = '', whole = false;
    // Lo más conocido del país está en un solo trozo. Si ya se ha leído (otra guía, la provincia), lo de por aquí sale de ahí al momento
    if (onPart && !seed.length && (s.k === 'near' || s.k === 'dest' || s.k === 'muni')) void (async () => {
      const { packs } = await atlas.packs(countriesNear(at, 25000, 2), signal, at), l: Sight[] = [], reach = s.k === 'near' ? 25000 : 12000;
      for (const k of packs) if (k.file.topReady) for (const p of await k.file.top(signal)) if (s.k === 'muni' && muni ? p.muni === muni.id : dist(p.at, at) < reach) { const x = sightOf(p, k.cc, k.ver); if (x) l.push(x); }
      if (l.length && !whole && !found.size && !signal?.aborted) onPart({ list: dedupe(l).sort((a, b) => b.importance - a.importance), area: name, at, ver: packs[0]?.ver ?? '', live: false, muni });
    })().catch(() => {});
    // Decide visitKind, no una categoría: el recorrido solo sirve para leer de cerca a lejos
    const { finder, missing } = await atlas.scan(['turismo'], (p, k) => { const x = sightOf(p, k.cc, k.ver); if (x) found.set(x.id, x); return false; }, area!, signal);
    const { packs } = await atlas.packs(atlas.countriesOf(area!), signal, area!.kind === 'near' ? at : null);
    ver = packs[0]?.ver ?? '';
    // «Alrededor» llega a 25 km: lo de aquí al lado va antes que algo un poco más conocido en la otra punta
    const rank = (x: Sight) => x.importance * (area!.kind === 'near' && s.k === 'near' ? 1 - Math.min(1, dist(x.at, at) / 25000) * 0.5 : 1);
    const make = (): SightList => ({ list: dedupe([...found.values()]).sort((a, b) => rank(b) - rank(a)).filter((x) => s.k !== 'route' || s.line.passes(x.at, 6000).length > 0), area: name, at, ver, live: false, muni });
    while (!finder.done && !signal?.aborted) {
      await finder.next(Infinity, { signal, budget: 10 });
      if (found.size) { whole = true; onPart?.(make()); }
      if (area!.kind === 'near' && finder.complete > 25000) break;
    }
    if (found.size || !missing.length) { const r = make(); if (r.list.length) return r; }
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  // Sin paquete de ese país (o sin poder leerlo): la consulta en vivo
  const l = await sightsNear(at, 10000, signal);
  return { list: l, area: '', at, ver: '', live: true, muni };
}

/** Restaurantes de cocina de la zona cerca de un punto: para el planificador y «Gastronomía». */
export async function regionalFood(at: LngLat, radius: number, signal?: AbortSignal): Promise<Sight[]> {
  const out: Sight[] = [];
  const { finder } = await atlas.find({ id: 'food', filter: ['[amenity=restaurant][name]'] }, { kind: 'near', at, max: radius }, signal, (p) => p.q >= 55);
  await finder.next(60, { signal, budget: 6 });
  for (const p of finder.all) if (REGIONAL.test(p.tags?.cuisine ?? '')) out.push({ id: p.id, name: p.name, at: p.at, kind: 'gastronomia', importance: 0.15 + (p.conf ?? 0.5) * 0.2, hours: p.tags?.opening_hours, website: p.tags?.website, phone: p.tags?.phone, address: p.address, sources: ['datos'], live: p.live });
  return out.sort((a, b) => b.importance - a.importance).slice(0, 20);
}
/** Escapadas: lo más destacado del país (y de los vecinos) entre 15 y `max` km. */
export async function getaways(at: LngLat, max = 110000, signal?: AbortSignal): Promise<Sight[]> {
  const { packs } = await atlas.packs(countriesNear(at, max, 3), signal, at), out: Sight[] = [];
  for (const k of packs) for (const p of await k.file.top(signal)) {
    const d = dist(p.at, at);
    if (d < 15000 || d > max) continue;
    const s = sightOf(p, k.cc, k.ver);
    if (s) out.push(s);
  }
  return dedupe(out).sort((a, b) => b.importance - dist(b.at, at) / 4e5 - (a.importance - dist(a.at, at) / 4e5)).slice(0, 40);
}
export const inBox = (l: Sight[], b: BBox) => l.filter((s) => inBbox(s.at, b));
export const homeCountry = (at: LngLat) => countriesAround(at, 3000, 1)[0] ?? 'ES';
/** La ficha de visita de un lugar de la app («Catedral de León», encontrada en el buscador), o null si no es algo que se visite. */
export async function sightOfPlace(p: Place, signal?: AbortSignal): Promise<Sight | null> {
  const l = p.live;
  if (!l?.ref) return null;
  const { packs: [k] } = await atlas.packs([l.cc], signal);
  if (!k || k.ver !== l.ver) return null;
  const x = await k.file.place(l.ref[0] as Layer, l.ref[1], l.ref[2], signal);
  return x?.id && dist(x.at, p.at) < 60 ? sightOf(x, k.cc, k.ver) : null;
}
/** Lo más cercano de una categoría (aparcar, estación…) alrededor de un sitio. */
export async function closest(id: string, at: LngLat, max: number, n: number, signal?: AbortSignal, keep?: (p: Place) => boolean): Promise<Place[]> {
  const cat = CATEGORIES.find((c) => c.id === id);
  if (!cat) return [];
  const { finder } = await atlas.find(cat, { kind: 'near', at, max }, signal);
  await finder.next(n, { signal, budget: keep ? 14 : 5, dist: (p) => dist(at, p.at), ...(keep ? { keep } : {}) });
  return finder.all.filter((p) => dist(at, p.at) <= max && (!keep || keep(p))).sort((a, b) => dist(at, a.at) - dist(at, b.at)).slice(0, n);
}
/** Un sitio de la guía como lugar de la app (rutas, favoritos, correcciones). */
export const placeOf = (s: Sight): Place => ({ id: s.id, name: s.name, ...(s.local ? { local: s.local } : {}), kind: KIND_NAMES[s.kind], icon: KIND_PIN[s.kind], at: s.at, address: s.address ?? s.town, ...(s.id.startsWith('osm:') ? { osm: s.id.slice(4) } : {}), ...(s.live ? { live: s.live } : {}), tags: { ...(s.hours ? { opening_hours: s.hours } : {}), ...(s.website ? { website: s.website } : {}), ...(s.phone ? { phone: s.phone } : {}), ...(s.article ? { wikipedia: s.article } : {}), ...(s.wd ? { wikidata: s.wd } : {}) } });
export const KIND_PIN: Record<SightKind, string> = { historia: 'castle', cultura: 'museum', religioso: 'place-of-worship', naturaleza: 'park', mirador: 'viewpoint', ocio: 'amusement-park', gastronomia: 'restaurant', sendero: 'person-simple-walk', otro: 'attraction' };
