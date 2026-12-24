// Contornos de los países para saber en cuál está un punto, sin red. Uso (en una carpeta con npm i world-atlas
// topojson-client topojson-simplify i18n-iso-countries @mapbox/polyline): node tools/mundo/contornos.mjs 0.002
import fs from 'node:fs';
import { presimplify, simplify, quantile, filter, filterWeight } from 'topojson-simplify';
import * as topojson from 'topojson-client';
import iso from 'i18n-iso-countries/codes.json' with { type: 'json' };
import pl from '@mapbox/polyline';
const t0 = JSON.parse(fs.readFileSync('node_modules/world-atlas/countries-10m.json', 'utf8'));
const num = new Map(iso.map(([a2, , n]) => [n, a2]));
const eps = Number(process.argv[2] ?? 0.0006);
let t = simplify(presimplify(t0), eps);
const dn = new Intl.DisplayNames('es', { type: 'region' });
// Arcos decodificados (coordenadas absolutas en grados)
const { scale, translate } = t.transform ?? { scale: [1, 1], translate: [0, 0] };
const arcs = t.arcs.map((a) => { if (!t.transform) return a; let x = 0, y = 0; return a.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]); });
const P = 2;
const area = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(s / 2); };
const ring = (r) => r.flatMap((i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i]));
const used = new Map(), out = [];
const ref = (i) => { const k = i < 0 ? ~i : i; if (!used.has(k)) used.set(k, used.size); const n = used.get(k); return i < 0 ? ~n : n; };
let miss = [];
for (const g of t.objects.countries.geometries) {
  let cc = num.get(String(g.id).padStart(3, '0'));
  const name = g.properties.name;
  if (!cc && name === 'Kosovo') cc = 'XK';
  if (!cc) { miss.push(name + ':' + g.id); continue; }
  if (cc === 'AQ') continue;
  const polys = g.type === 'Polygon' ? [g.arcs] : g.type === 'MultiPolygon' ? g.arcs : [];
  const l = polys.map((p) => ({ p, a: area(ring(p[0])) })).sort((a, b) => b.a - a.a);
  const keep = l.filter((x, i) => i === 0 || x.a > 0.004);
  out.push([cc, keep.flatMap((x) => x.p.map((r) => r.map(ref)))]);
}
const enc = [...used.keys()].map((k) => pl.encode(arcs[k].map(([x, y]) => [y, x]), P));
// un mismo país puede venir en varias geometrías (territorios): se unen
const by = new Map(); for (const [cc, r] of out) by.set(cc, [...(by.get(cc) ?? []), ...r]);
const COUNTRIES = [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([cc, r]) => [cc, cc === 'XK' ? 'Kosovo' : dn.of(cc), r]);
const s = `// Generado con tools/mundo/contornos.mjs a partir de Natural Earth 1:10m (dominio público), simplificado (~1 km).\n/** Tramos de frontera y costa como polilíneas codificadas (precisión 2). */\nexport const ARCS: string[] = ${JSON.stringify(enc)};\n/** [código, nombre, contornos como índices de ARCS (negativo = al revés)] */\nexport const COUNTRIES: [string, string, number[][]][] = ${JSON.stringify(COUNTRIES)};\n`;
fs.writeFileSync('web/src/api/world.gen.ts', s);
console.log(s.length, 'bytes', COUNTRIES.length, 'países', enc.length, 'arcos; sin código:', miss.join(', '));
console.log('Falta: node --experimental-strip-types tools/mundo/recuadros.ts');
