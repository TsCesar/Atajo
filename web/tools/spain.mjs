// Contornos simplificados de las provincias (es-atlas, © IGN, CC BY 4.0) -> src/api/spain.gen.ts
import fs from 'node:fs';
import { simplify, encodePolyline } from '../src/util/geo.ts';
const t = JSON.parse(fs.readFileSync(new URL('../node_modules/es-atlas/es/provinces.json', import.meta.url)));
const { scale: s, translate: o } = t.transform;
const arcs = t.arcs.map((a) => {
  let x = 0, y = 0;
  const c = a.map(([dx, dy]) => ((x += dx), (y += dy), [+(x * s[0] + o[0]).toFixed(3), +(y * s[1] + o[1]).toFixed(3)]));
  const closed = c[0][0] === c.at(-1)[0] && c[0][1] === c.at(-1)[1];
  if (!closed) return simplify(c, 900);
  const m = c.length >> 1; // un anillo cerrado se parte en dos para poder simplificarlo
  return [...simplify(c.slice(0, m + 1), 900), ...simplify(c.slice(m), 900).slice(1)];
});
const g = t.objects.provinces.geometries;
const size = (ring) => { let a = 0; const p = ring.flatMap((i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i])); for (let i = 1; i < p.length; i++) a += p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1]; return Math.abs(a / 2); };
const out = g.map((f) => {
  const polys = f.type === 'MultiPolygon' ? f.arcs : [f.arcs];
  return [String(f.id).padStart(2, '0'), f.properties.name, polys.map((p) => p[0]).filter((r) => size(r) > 0.0004)];
});
const used = new Map(), keep = [];
for (const [, , rs] of out) for (const r of rs) r.forEach((i, k) => { const j = i < 0 ? ~i : i; if (!used.has(j)) { used.set(j, keep.length); keep.push(encodePolyline(arcs[j], 3)); } r[k] = i < 0 ? ~used.get(j) : used.get(j); });
fs.writeFileSync(new URL('../src/api/spain.gen.ts', import.meta.url), `// Generado por tools/spain.mjs a partir de es-atlas (© Instituto Geográfico Nacional, CC BY 4.0)\nexport const ARCS: string[] = ${JSON.stringify(keep)};\nexport const PROVINCES: [string, string, number[][]][] = ${JSON.stringify(out)};\n`);
console.log(out.length, 'provincias', keep.length, 'arcos', fs.statSync(new URL('../src/api/spain.gen.ts', import.meta.url)).size, 'bytes', out.map((x) => x[0] + ' ' + x[1]).join(', '));
