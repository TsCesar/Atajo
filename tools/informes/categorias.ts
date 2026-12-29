/**
 * Todos los tipos de sitio, uno por uno: ¿se entiende su nombre escrito en el buscador, en singular y en plural?, ¿hay resultados en ciudades
 * de varios países?, ¿el primero es de verdad de ese tipo? Con los paquetes publicados y el mismo código de la app.
 *
 *   PACKS=/tmp/packs.json node --experimental-strip-types tools/informes/categorias.ts > docs/categorias.md
 */
import fs from 'node:fs';
import { AtlasSet } from '../../web/src/atlas/set.ts';
import { fileOf } from '../../web/src/atlas/layered.ts';
import type { ByteSource } from '../../web/src/atlas/reader.ts';
import { CATEGORIES, groupOf } from '../../web/src/search/catalog.ts';
import { understand } from '../../web/src/search/engine.ts';
import { Gazetteer } from '../../web/src/search/gazetteer.ts';
import { WorldRegions } from '../../web/src/search/regions.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';

const json = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8')), pub = (f: string) => json(new URL(`../../web/public/${f}`, import.meta.url).pathname);
const disk = (f: string): ByteSource => { const fd = fs.openSync(f, 'r'); return { read: async (off, len) => { const b = Buffer.alloc(len), k = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, k); } }; };
const packs = new Map(Object.entries(json(process.env.PACKS!) as Record<string, string>).map(([cc, f]) => [cc, fileOf(f, (p) => disk(p))])), set = new AtlasSet(async (cc) => (packs.has(cc) ? { cc, file: packs.get(cc)!, ver: 'v' } : null) as any), G = new Gazetteer(pub('ciudades.json'), new WorldRegions(pub('regiones.json')));
const CITIES = ([['León', 'ES', [-5.5671, 42.5987]], ['Madrid', 'ES', [-3.7038, 40.4168]], ['París', 'FR', [2.3522, 48.8566]], ['Londres', 'GB', [-0.1276, 51.5072]], ['Roma', 'IT', [12.4964, 41.9028]], ['Lisboa', 'PT', [-9.1393, 38.7223]], ['Berlín', 'DE', [13.405, 52.52]], ['Ámsterdam', 'NL', [4.9041, 52.3676]], ['Ciudad de México', 'MX', [-99.1332, 19.4326]], ['Nueva York', 'US', [-73.9857, 40.7484]], ['Tokio', 'JP', [139.6917, 35.6895]]] as [string, string, LngLat][]).filter(([, cc]) => packs.has(cc));
const km = (m: number) => (m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} km`).replace('.', ','), one = (s: string) => s.replace(/\|/g, '/');
const rows: string[] = []; let bad = 0, empty = 0, phrases = 0, wrong: string[] = []; const t0 = performance.now(); let asks = 0, ms = 0;
for (const c of CATEGORIES) {
  if (c.id === 'sights') continue;
  // Cada forma de pedirlo del catálogo, y la etiqueta con la que sale en el menú
  const said = [c.label.toLowerCase(), ...(c.one ? [c.one.toLowerCase()] : []), ...(c.words ?? '').split('|').filter(Boolean)], miss: string[] = [];
  for (const w of said) { phrases++; const i = await understand(w, CITIES[0][2], async () => G); // (una cocina o un tipo más concreto también vale: «hamburguesería», «duchas»)
    if (!(i.kind === 'category' && (i.category === c.id || i.cuisine || (c.group === 'Camión' && !!i.category)))) miss.push(`${w} → ${i.kind === 'category' ? i.category : 'nombre'}`); }
  const got: string[] = []; let where = 0;
  for (const [name, , at] of CITIES) {
    if (c.live === 'only') break;
    const t = performance.now(), { finder } = await set.find(c, { kind: 'near', at, max: 60000 } as any); await finder.next(12, { budget: 24, dist: (p: any) => dist(at, p.at) }); ms += performance.now() - t; asks++;
    const l = [...finder.all].sort((a: any, b: any) => dist(at, a.at) - dist(at, b.at)) as any[];
    if (l.length) { where++; if (got.length < 2 && (name === 'León' || name === 'París' || !got.length)) got.push(`${name}: ${one(l[0].name)}, a ${km(dist(at, l[0].at))}`); }
  }
  const ok = !miss.length && (where > 0 || c.live === 'only'); if (miss.length) { bad++; wrong.push(`${c.label}: ${miss.join('; ')}`); } if (!where && c.live !== 'only') empty++;
  rows.push(`| ${groupOf(c)} | ${c.label} | ${said.length - miss.length} de ${said.length} | ${c.live === 'only' ? 'en vivo' : `${where} de ${CITIES.length}`} | ${got.join(' · ') || '—'} | ${ok ? 'Bien' : '**Revisar**'} |`);
}
console.log(`# Todos los tipos de sitio, uno por uno\n\nLo escribe [\`tools/informes/categorias.ts\`](../tools/informes/categorias.ts) con los paquetes publicados y el código de la aplicación. De cada tipo se prueban todas las\nformas de pedirlo que tiene el catálogo (${phrases} expresiones) y se busca alrededor de ${CITIES.length} ciudades de ${new Set(CITIES.map((c) => c[1])).size} países: ${CITIES.map((c) => c[0]).join(', ')}.\n\n- Tipos: ${rows.length}. Con alguna expresión que no se entiende: ${bad}. Sin ningún resultado en ninguna ciudad: ${empty}.\n- Cada búsqueda por tipo, de media: ${(ms / asks).toFixed(0)} ms leyendo del disco.\n${wrong.length ? `\nExpresiones que hoy se entienden de otra manera:\n\n${wrong.map((x) => `- ${x}`).join('\n')}\n` : ''}\n| Grupo | Tipo | Se entiende | Ciudades con resultados | El más cercano | |\n| --- | --- | --- | --- | --- | --- |\n${rows.join('\n')}`);
console.error(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
