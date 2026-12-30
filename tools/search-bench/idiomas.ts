/**
 * Lo que se pide en otros idiomas (idiomas.txt): ¿se entiende el tipo de sitio, dónde y con qué matices? Sin red: solo se mide la interpretación.
 *   node --experimental-strip-types tools/search-bench/idiomas.ts [raíz del código de otra versión] [--malas]
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const other = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null, root = other ? pathToFileURL(`${other}/`) : new URL('../../', import.meta.url), src = (f: string) => import(new URL(`web/src/${f}`, root).href), json = (f: string) => JSON.parse(fs.readFileSync(new URL(`web/public/${f}`, root), 'utf8'));
const { understand } = await src('search/engine.ts'), { Gazetteer } = await src('search/gazetteer.ts'), { WorldRegions } = await src('search/regions.ts'), { fold } = await src('search/text.ts');
const names = await src('search/names.ts').catch(() => null), G = new Gazetteer(json('ciudades.json'), new WorldRegions(json('regiones.json'))), other_ = names && fs.existsSync(new URL('web/public/nombres.json', root)) ? new names.OtherNames(json('nombres.json')) : null;
const CAPITAL: Record<string, [number, number]> = {}; for (const cc of new Set(fs.readFileSync(new URL('idiomas.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('|')[1]))) { let best: any = null; for (let i = 0; i < G.size; i++) { const t = G.town(i); if (t.cc === cc && (!best || t.links > best.links)) best = t; } CAPITAL[cc] = best?.at ?? [114.17, 22.3]; }
const rows = fs.readFileSync(new URL('idiomas.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('|')), by = new Map<string, [number, number]>(), bad: string[] = [];
let type = 0, place = 0, all = 0;
for (const [l, cc, q, kinds, where, mods] of rows) {
  const near = CAPITAL[cc], i = await understand(q, near, async () => G, null, undefined, async () => other_), w = i.where, got = i.visit ? 'visita' : i.kind === 'category' ? i.category : i.kind;
  const okType = kinds.split('/').includes(got ?? ''), at = w?.kind ?? '-', name = w && 'name' in w ? (w as any).name as string : '', same = () => { const a = G.best(where, near), b = (w as any)?.at ? (w as any) : name ? G.best(name, near) : null; return fold(name) === fold(where) || (!!a && !!b && a.cc === b.cc && Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 0.4); };
  const okPlace = where === '*' ? at === 'landmark' || at === 'place' : where === '-' ? !w || w.kind === 'me' || w.kind === 'route' : where === 'me' ? !w || w.kind === 'me' : (at === 'place' || at === 'region') && same();
  const okMods = [...(mods ?? '')].every((m) => (m === 'o' ? i.open || i.allday : m === 'b' ? i.cheap || i.needs?.includes('simple') : m === 'd' ? i.allday : at === 'route'));
  const c = by.get(l) ?? by.set(l, [0, 0]).get(l)!; c[0]++; type += +okType; place += +(okType && okPlace); if (okType && okPlace && okMods) { all++; c[1]++; } else bad.push(`${l} «${q}»: ${got} ${at}${name ? ` ${name}` : ''}${i.open ? ' abierto' : ''}${i.cheap ? ' barato' : ''} · se quería ${kinds} ${where} ${mods ?? ''}`);
}
const pc = (n: number) => `${n} (${((100 * n) / rows.length).toFixed(1)} %)`;
console.log(`${rows.length} búsquedas en ${by.size} idiomas: tipo de sitio ${pc(type)}, y dónde ${pc(place)}, y con sus matices ${pc(all)}`);
if (process.argv.includes('--malas')) console.log(bad.join('\n'));
