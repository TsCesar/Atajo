/**
 * Zonas de bajas emisiones: dónde están, desde cuándo y quién no puede entrar.
 *
 *   node --experimental-strip-types tools/camion/zonas.ts <salida.json> [anterior.json]
 *
 * Fuentes: la base nacional francesa (transport.data.gouv.fr, ODbL; nombres, de geo.api.gouv.fr) para Francia y OpenStreetMap (ODbL) para lo demás, con una sola
 * consulta a Overpass. La DGT publica las españolas en DATEX II (nap.dgt.es, CC BY 4.0), pero su servidor contestó 502 las dos veces
 * que se probó (28/12/2026): cuando conteste, conviene leerlas de ahí.
 *
 * Solo se guarda como norma lo que la fuente dice de forma que se pueda comprobar con el vehículo: etiquetas de la DGT admitidas,
 * Crit'Air desde el que se prohíbe, pegatina alemana o norma Euro por combustible. Lo demás se enseña como «consulta la norma».
 */
import fs from 'node:fs';
import { countryAt } from '../../web/src/api/world.ts';
import type { LezFile, LezRule, LezZone } from '../../web/src/nav/lez.ts';
import { decodePolyline, dist, encodePolyline, pointInPolygon, simplify, type LngLat } from '../../web/src/util/geo.ts';

const [out, before] = process.argv.slice(2), UA = { 'User-Agent': 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)', Accept: '*/*' };
const json = async (u: string, o: RequestInit = {}) => { const r = await fetch(u, { ...o, headers: { ...UA, ...(o.headers as object) }, signal: AbortSignal.timeout(240000) }); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json() as Promise<any>; };
const area = (r: LngLat[]) => { let a = 0; const k = Math.cos((r[0][1] * Math.PI) / 180); for (let i = 1; i < r.length; i++) a += (r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]) * k; return Math.abs(a / 2) * 111320 ** 2; };
/** Anillos con diez o veinte metros de margen: se trata de saber si una ruta entra, no de dibujar la acera. */
const rings = (l: LngLat[][]) => l.map((r) => simplify(r, area(r) > 2e7 ? 20 : 10)).filter((r) => r.length > 3).map((r) => encodePolyline(r, 5));

// --- Francia ----------------------------------------------------------------------------------------------------------------------
const CRIT = ['EL', 'V1', 'V2', 'V3', 'V4', 'V5', 'NC'], FR = 'https://transport.data.gouv.fr/resources/79567/download';
async function france(today: string): Promise<LezZone[]> {
  const g = await json(FR), by = new Map<string, LezZone>(), names = new Map<string, string>();
  // La base no trae nombres: el de la metrópoli o el municipio que la publica, por su número, o el municipio donde cae (geo.api.gouv.fr, Licence Ouverte)
  const ask = async (k: string, u: string) => { if (!names.has(k)) names.set(k, await json(`https://geo.api.gouv.fr/${u}`).then((x) => String((Array.isArray(x) ? x[0] : x)?.nom ?? '')).catch(() => '')); return names.get(k)!; };
  const nameOf = async (id: string, p: LngLat) => { const n = /^(\d{9})\D/.exec(id)?.[1], m = /^(\d{5})\D/.exec(id)?.[1]; return (n && (await ask(n, `epcis/${n}?fields=nom`))) || (m && (await ask(m, `communes/${m}?fields=nom`))) || ask(id, `communes?lat=${p[1]}&lon=${p[0]}&fields=nom`); };
  /** Horario; vacío si rige siempre («Mo-Su : 00:00-00:00») o si no se entiende lo que han puesto («NC»). */
  const hours = (h: unknown) => { const x = String(h ?? '').replace(/\s*:\s+/g, ' ').trim(); return !x || x === 'NC' || /^(24\/7|Mo-Su 0?0:00-(0?0:00|23:59|24:00))$/.test(x) ? {} : { when: x }; };
  for (const f of g.features) {
    if (!f.geometry) continue;
    const p = f.properties, end = String(p.date_fin ?? ''), start = String(p.date_debut ?? '');
    if (end && end < today) continue;
    const poly: LngLat[][][] = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates], rules: LezRule[] = [];
    for (const [k, who] of [['vp', 'car'], ['vul', 'van'], ['pl', 'truck'], ['autobus_autocars', 'bus'], ['deux_rm', 'moto']] as const) if (CRIT.includes(p[`${k}_critair`])) rules.push({ who, crit: p[`${k}_critair`], ...hours(p[`${k}_horaires`]) });
    const z: LezZone = { id: `fr:${p.id}`, n: await nameOf(String(p.id), poly[0][0][Math.floor(poly[0][0].length / 2)]), cc: 'FR', src: 'fr', p: rings(poly.map((x) => x[0])), ...(rules.length ? { r: rules } : {}), ...(p.url_site_information ? { web: p.url_site_information } : p.url_arrete ? { web: p.url_arrete } : {}), ...(start > today ? { from: start } : {}), ...(end ? { to: end } : {}) };
    if (z.p.length) by.set(z.id, z);
  }
  return [...by.values()];
}

// --- OpenStreetMap ----------------------------------------------------------------------------------------------------------------
interface El { type: string; id: number; tags: Record<string, string>; geometry?: { lat: number; lon: number }[]; members?: { type: string; role: string; geometry?: { lat: number; lon: number }[] }[] }
/** Une los trozos de una relación en anillos cerrados. */
function join(parts: LngLat[][]): LngLat[][] {
  const left = parts.filter((p) => p.length > 1).map((p) => [...p]), done: LngLat[][] = [], same = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1];
  while (left.length) {
    const r = left.pop()!;
    for (let grew = true; grew && !same(r[0], r[r.length - 1]); ) {
      grew = false;
      for (let i = 0; i < left.length; i++) {
        const p = left[i], end = r[r.length - 1];
        if (same(p[0], end)) r.push(...p.slice(1)); else if (same(p[p.length - 1], end)) r.push(...[...p].reverse().slice(1)); else continue;
        left.splice(i, 1); grew = true; break;
      }
    }
    // Un hueco de menos de 150 m en el borde es un trozo que se han dejado: se cierra
    if (r.length > 3 && dist(r[0], r[r.length - 1]) < 150) done.push(same(r[0], r[r.length - 1]) ? r : [...r, r[0]]);
  }
  return done;
}
/** «no @ (fuel=diesel AND emissions<euro_5; fuel=petrol AND emissions<euro_2)» → diésel por debajo de Euro 5 y gasolina por debajo de Euro 2. */
export function euroRules(t: Record<string, string>): LezRule[] {
  const l: LezRule[] = [];
  for (const [k, who] of [['motor_vehicle:conditional', 'all'], ['motorcar:conditional', 'car'], ['hgv:conditional', 'truck'], ['goods:conditional', 'van']] as const) {
    const v = t[k]; if (!v || !/^\s*(no|private)\s*@/.test(v)) continue;
    for (const m of v.matchAll(/fuel\s*=\s*(diesel|petrol)\s+AND\s+emissions\s*<\s*euro_(\d)/gi)) l.push({ who, fuel: m[1].toLowerCase() as 'diesel' | 'petrol', euro: +m[2] });
    if (!/fuel/i.test(v)) { const m = /emissions\s*<\s*euro_(\d)/i.exec(v); if (m) l.push({ who, euro: +m[1] }); }
  }
  return l;
}
/** Nombre que se pueda leer; los que solo dicen «Umweltzone» no dicen nada. */
export const nameFrom = (t: Record<string, string>): string => {
  const n = [t.name, t['name:es'], t['name:en'], t.int_name, t.official_name, t.short_name].find((x) => x && /^[\u0000-\u024f\u2010-\u2027]+$/.test(x)) ?? t.name ?? '';
  return /^(umweltzone|milieuzone|zona de bajas emisiones|zona de baixes emissions|zones? à faibles [ée]missions|(ultra )?low emission zone|zbe|lez|zfe|sct|strefa czystego transportu)$/i.test(n.trim()) ? '' : n.trim();
};
export function rulesOf(t: Record<string, string>): LezRule[] {
  const note = t['access:note'] ?? '', when = t.opening_hours ? { when: t.opening_hours } : {}, l: LezRule[] = [];
  if (/^\s*(B|C|ECO|0)(\s*,\s*(B|C|ECO|0))*\s*$/i.test(note)) l.push({ who: 'all', dgt: note.toUpperCase().split(/\s*,\s*/).map((x) => x.trim()), ...when });
  for (const m of note.matchAll(/(?:(goods,hgv|hgv|goods)\s*@\s*)?crit'air\s*>=\s*(\d)/gi)) for (const who of m[1] ? (/hgv/i.test(m[1]) ? (/goods/i.test(m[1]) ? ['van', 'truck'] : ['truck']) : ['van']) : ['all']) l.push({ who: who as LezRule['who'], crit: `V${m[2]}`, ...when });
  if (/green_sticker_germany/.test(t.access ?? '')) l.push({ who: 'all', de: 4 });
  return [...l, ...euroRules(t).map((r) => ({ ...r, ...when }))];
}
async function osm(today: string): Promise<LezZone[]> {
  const q = '[out:json][timeout:230];(relation["boundary"="low_emission_zone"];way["boundary"="low_emission_zone"]["name"][!"highway"][!"barrier"];);out geom;';
  const els = (await json('https://overpass-api.de/api/interpreter', { method: 'POST', body: `data=${encodeURIComponent(q)}`, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).elements as El[], zones: LezZone[] = [];
  const at = (g?: { lat: number; lon: number }[]): LngLat[] => (g ?? []).filter(Boolean).map((p) => [p.lon, p.lat]);
  for (const e of els.sort((a, b) => (a.type < b.type ? -1 : 1))) {
    const t = e.tags, parts = e.type === 'relation' ? (e.members ?? []).filter((m) => m.type === 'way' && m.role !== 'inner').map((m) => at(m.geometry)) : [at(e.geometry)], big = join(parts).filter((r) => area(r) > 40000);
    // Terminada o de otra cosa («zona sin ondas electromagnéticas»)
    if (!big.length || (t.end_date && /^\d{4}-\d\d-\d\d$/.test(t.end_date) && t.end_date < today) || /electromagnetic|wave|LKW-Fahrverbot/i.test(`${t.description ?? ''} ${t.name ?? ''}`)) continue;
    const main = big.sort((a, b) => area(b) - area(a))[0], mid = main[Math.floor(main.length / 3)], cc = countryAt(mid) ?? '', start = t.start_date ?? t.opening_date ?? '';
    if (!cc) continue;
    const r = rulesOf(t);
    // En Alemania todas piden la pegatina verde (Umweltbundesamt, «Umweltzonen in Deutschland», consultado el 28/12/2026)
    if (cc === 'DE' && !r.some((x) => x.de)) r.unshift({ who: 'all', de: 4 });
    const web = t.website ?? t['contact:website'] ?? t.url;
    zones.push({ id: `${e.type[0]}${e.id}`, n: nameFrom(t), cc, src: 'osm', p: rings(big), ...(r.length ? { r } : {}), ...(web && /^https?:/.test(web) ? { web } : {}), ...(/^\d{4}-\d\d-\d\d$/.test(start) && start > today ? { from: start } : {}) });
  }
  return zones;
}

async function main() {
  const today = new Date().toISOString().slice(0, 10), prev: LezFile | null = before && fs.existsSync(before) ? JSON.parse(fs.readFileSync(before, 'utf8')) : null, all: LezZone[] = [], fuentes: LezFile['fuentes'] = {};
  for (const [k, f] of [['fr', france], ['osm', osm]] as const) {
    try {
      const l = await f(today), old = prev?.zonas.filter((z) => z.src === k).length ?? 0;
      // Una fuente que de golpe trae la mitad está rota: se deja lo de antes
      if (old > 8 && l.length < old * 0.6) throw new Error(`${l.length} zonas; antes, ${old}`);
      all.push(...l); fuentes[k] = { fecha: today, n: l.length };
    } catch (e: any) {
      const l = prev?.zonas.filter((z) => z.src === k) ?? [];
      console.log(`${k}: ${e.message ?? e}. Se conservan ${l.length} de antes`); all.push(...l); fuentes[k] = prev?.fuentes[k] ?? { fecha: '', n: 0 };
    }
  }
  if (!all.length) { console.log('Sin zonas'); process.exit(1); }
  // Francia: manda su base oficial. De lo que no está en ella (París, por ejemplo) se da el límite, sin norma: la anotada puede ser vieja
  const official = all.filter((z) => z.src === 'fr').flatMap((z) => z.p.map((x) => decodePolyline(x, 5))), dup = (z: LezZone) => z.p.some((x) => { const r = decodePolyline(x, 5), n = Math.max(1, Math.floor(r.length / 24)); return r.filter((_, i) => i % n === 0).some((p) => official.some((o) => pointInPolygon(p, [o]))); });
  for (let i = all.length - 1; i >= 0; i--) if (all[i].src === 'osm' && all[i].cc === 'FR') { if (dup(all[i])) all.splice(i, 1); else delete all[i].r; }
  const file: LezFile = { v: 1, fecha: today, fuentes, zonas: all }, z = JSON.stringify(file);
  fs.writeFileSync(out, z);
  const by = new Map<string, number>(); for (const x of all) by.set(x.cc, (by.get(x.cc) ?? 0) + 1);
  console.log(`${all.length} zonas, ${all.filter((x) => x.r).length} con norma comprobable, ${(z.length / 1024).toFixed(0)} KB · ${[...by].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(', ')}`);
  for (const x of all) console.log(' ', x.cc, x.id, x.n || '(sin nombre)', JSON.stringify(x.r ?? null), x.from ?? '', x.to ?? '');
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
