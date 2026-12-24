/**
 * Lugares publicados por provincia y tipo, para ver dónde falta más. Imprime la sección del informe de Live Places:
 *   node --max-old-space-size=3500 --experimental-strip-types tools/informes/regiones.ts <lugares-es-*.atl> | python3 tools/informes/insertar.py docs/informe-live-places.md regiones
 * Los habitantes son la suma de los municipios del nomenclátor de la app (public/ciudades.json).
 */
import fs from 'node:fs';
import { LAYERS, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { AtlasFile } from '../../web/src/atlas/reader.ts';
import { appOf, type Work } from '../atlas/fusion.ts';

const [pack, cc = 'ES'] = process.argv.slice(2), fd = fs.openSync(pack, 'r');
const f = new AtlasFile({ read: async (off, len) => { const b = Buffer.alloc(len), n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); } });
const dir = await f.dir(), munis = await f.munis(), region = new Map(munis.map((m) => [m.id, m.region]));
type Row = { n: number; ok: number; tel: number; hours: number; pop: number; munis: number; sparse: number; k: Record<string, number> };
const R = new Map<string, Row>(), row = (r: string) => R.get(r) ?? R.set(r, { n: 0, ok: 0, tel: 0, hours: 0, pop: 0, munis: 0, sparse: 0, k: {} }).get(r)!, per = new Map<number, number>(), seen = new Set<string>();
const TYPES: [string, string, string[]][] = [['comer', 'Bares y restaurantes', ['food', 'fastfood', 'bar', 'cafe']], ['farm', 'Farmacias', ['pharmacy']], ['fuel', 'Gasolineras', ['fuel']], ['super', 'Supermercados', ['market']], ['dormir', 'Alojamientos', ['hotel', 'camping']]];
for (const l of LAYERS) {
  const d = dir.layers[l]; if (!d) continue;
  for (let i = 0; i < d.id.length; i += 20) for (const p of (await f.cells(l, d.id.slice(i, i + 20).map((_, k) => i + k))) as AtlasPlace[]) {
    if (seen.has(p.id)) continue; seen.add(p.id);
    const r = region.get(p.muni!); if (!r || p.state === 'cerrado') continue;
    const x = row(r); x.n++; if (p.state === 'confirmado') x.ok++; if (p.phone) x.tel++; if (p.hours) x.hours++; per.set(p.muni!, (per.get(p.muni!) ?? 0) + 1);
    const a = appOf(p as Work), t = TYPES.find(([, , l]) => l.includes(a)); if (t) x.k[t[0]] = (x.k[t[0]] ?? 0) + 1;
  }
}
const g = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')) as { n: string[]; x: number[]; y: number[]; c: string; p: number[] }, gcc = g.c.split(' ');
const scale = Math.max(...g.x.map(Math.abs)) > 360 ? 1000 : 1, plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
const byName = new Map<string, typeof munis>(); for (const m of munis) for (const n of [m.name, m.alt ?? ''].filter(Boolean)) (byName.get(plain(n)) ?? byName.set(plain(n), []).get(plain(n))!).push(m);
// De cada municipio, la población que se llama como él (el nomenclátor trae además barrios y pedanías, que ya están contados en ella)
const pop = new Map<number, number>();
g.n.forEach((n, i) => {
  if (gcc[i] !== cc || !g.p[i]) return;
  const at = [g.x[i] / scale, g.y[i] / scale], m = n.split('|').flatMap((x) => byName.get(plain(x)) ?? []).find((m) => at[0] >= m.box[0] - 0.02 && at[0] <= m.box[2] + 0.02 && at[1] >= m.box[1] - 0.02 && at[1] <= m.box[3] + 0.02);
  if (m) pop.set(m.id, Math.max(pop.get(m.id) ?? 0, g.p[i] * 1000));
});
for (const m of munis) row(m.region).pop += pop.get(m.id) ?? 0;
for (const m of munis) { const x = R.get(m.region); if (x) { x.munis++; if ((per.get(m.id) ?? 0) < 10) x.sparse++; } }
const es = (n: number, d = 0) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: true }), rows = [...R].filter(([, x]) => x.n > 500 && x.pop > 20000).sort((a, b) => a[0].localeCompare(b[0], 'es'));
const mil = (x: Row, k?: string) => ((k ? x.k[k] ?? 0 : x.n) / x.pop) * 1000, sum = (h: (x: Row) => number) => rows.reduce((s, [, x]) => s + h(x), 0);
console.log(`Sitios que no constan cerrados, por provincia. «Por mil» es por cada mil habitantes.

| Provincia | Sitios | Por mil | Contrastados | Con teléfono | ${TYPES.map((t) => t[1]).join(' | ')} |
| --- | ---: | ---: | ---: | ---: | ${TYPES.map(() => '---:').join(' | ')} |`);
for (const [r, x] of rows) console.log(`| ${r} | ${es(x.n)} | ${es(mil(x))} | ${es((100 * x.ok) / x.n)} % | ${es((100 * x.tel) / x.n)} % | ${TYPES.map(([k]) => es(x.k[k] ?? 0)).join(' | ')} |`);
console.log(`| **Total** | **${es(sum((x) => x.n))}** | **${es((sum((x) => x.n) / sum((x) => x.pop)) * 1000)}** | **${es((100 * sum((x) => x.ok)) / sum((x) => x.n))} %** | **${es((100 * sum((x) => x.tel)) / sum((x) => x.n))} %** | ${TYPES.map(([k]) => `**${es(sum((x) => x.k[k] ?? 0))}**`).join(' | ')} |`);
const low = (h: (x: Row) => number, n = 5) => [...rows].sort((a, b) => h(a[1]) - h(b[1])).slice(0, n).map(([r]) => r).join(', ');
const sparse = sum((x) => x.sparse), total = sum((x) => x.munis);
console.log(`
**Dónde falta más.** Con menos sitios por habitante: ${low((x) => mil(x))}. Con menos bares y restaurantes por habitante: ${low((x) => mil(x, 'comer'))}. Con menos
información contrastada: ${low((x) => x.ok / x.n)}. En ${es(sparse)} de ${es(total)} municipios hay menos de diez sitios: casi todos son pueblos muy pequeños.`);
console.error(`habitantes ${es(sum((x) => x.pop))} en ${pop.size} municipios`);
