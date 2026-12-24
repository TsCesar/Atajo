/**
 * Lo que los contornos de los países no traen: las islas pequeñas con municipio propio (Capri, Sérifos, Cayo Hueso) y los
 * territorios rodeados por otro país (Ceuta, Melilla, Llívia, Büsingen). Sale de los límites municipales de Overture, los mismos
 * de los paquetes de lugares. Se pasa después de contornos.mjs y recuadros.ts:
 *   node --experimental-strip-types tools/mundo/islas.ts <carpeta con mun-XX.ndjson>
 */
import fs from 'node:fs';
import readline from 'node:readline';
import { pointInPolygon, type LngLat } from '../../web/src/util/geo.ts';

type Ring = LngLat[];
const dir = process.argv[2], out = new URL('../../web/src/api/islands.gen.ts', import.meta.url).pathname;
if (!dir) throw new Error('Falta la carpeta con los contornos');
// La lista anterior no debe influir en la nueva: se vacía antes de cargar lo que la lee
fs.writeFileSync(out, 'export const ISLES: [string, string][] = [];\nexport const PLOTS: [string, string, number[]][] = [];\n');
const { countryAt } = await import('../../web/src/api/world.ts');
const area = (r: Ring) => { let a = 0; for (let i = 1; i < r.length; i++) a += r[i - 1][0] * r[i][1] - r[i][0] * r[i - 1][1]; return Math.abs(a / 2) * 12321 * Math.cos((r[0][1] * Math.PI) / 180); };
/** Un punto de dentro: el centro o, si cae fuera, el medio del corte más ancho a esa altura. */
function inner(r: Ring): LngLat {
  const x = r.reduce((a, p) => a + p[0], 0) / r.length, y = r.reduce((a, p) => a + p[1], 0) / r.length;
  if (pointInPolygon([x, y], [r])) return [x, y];
  const cuts = r.flatMap((b, i) => { const a = r[i - 1]; return a && a[1] > y !== b[1] > y ? [a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])] : []; }).sort((a, b) => a - b);
  let w = 0, m = x;
  for (let i = 0; i + 1 < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > w) { w = cuts[i + 1] - cuts[i]; m = (cuts[i] + cuts[i + 1]) / 2; }
  return [m, y];
}
/** Douglas-Peucker, en grados. */
function thin(r: Ring, eps: number): Ring {
  if (r.length < 3) return r;
  const [a, b] = [r[0], r[r.length - 1]], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  let best = 0, k = 0;
  for (let i = 1; i < r.length - 1; i++) { const d = l ? Math.abs(dx * (a[1] - r[i][1]) - dy * (a[0] - r[i][0])) / l : Math.hypot(r[i][0] - a[0], r[i][1] - a[1]); if (d > best) { best = d; k = i; } }
  return best <= eps ? [a, b] : [...thin(r.slice(0, k + 1), eps).slice(0, -1), ...thin(r.slice(k), eps)];
}
/** Territorios separados del resto de su país y pegados a otro: aquí hace falta el contorno, no un recuadro. */
const APART: Record<string, string[]> = { ES: ['Ceuta', 'Melilla', 'Llívia'], DE: ['Büsingen am Hochrhein'] };
type Box = [number, number, number, number];
const small = (b: Box) => b[2] - b[0] <= 0.6 && b[3] - b[1] <= 0.6;
const isles: [string, Box][] = [], plots: [string, string, Ring][] = [];
for (const f of fs.readdirSync(dir).filter((x) => /^mun-[A-Z]{2}\.ndjson$/.test(x)).sort()) {
  const cc = f.slice(4, 6), mine: Box[] = [];
  for await (const line of readline.createInterface({ input: fs.createReadStream(`${dir}/${f}`) })) {
    if (!line) continue;
    const d = JSON.parse(line) as { k: string; n: string; g: { type: string; coordinates: unknown } };
    // En Grecia y Portugal los municipios son «county»
    if (!/^local|^county/.test(d.k)) continue;
    const polys = (d.g.type === 'Polygon' ? [d.g.coordinates] : d.g.coordinates) as Ring[][], main = polys.map((p) => p[0]).sort((a, b) => area(b) - area(a))[0];
    // El foso de Ceuta parte la ciudad en dos: van todos los trozos
    if (APART[cc]?.includes(d.n)) { if (!plots.some((x) => x[1] === d.n)) for (const p of polys) if (area(p[0]) > 0.2) plots.push([cc, d.n, thin(p[0], 0.0006)]); continue; }
    // Lo que queda más pegado a la costa que el error del contorno ya lo resuelve la distancia
    if (area(main) < 0.05 || countryAt(inner(main)) !== null) continue;
    const xs = main.map((p) => p[0]), ys = main.map((p) => p[1]), b: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    // Un recuadro grande es un trozo de costa con su mar, no una isla pequeña: ahí decide la distancia al país más cercano
    if (small(b)) mine.push(b);
  }
  // Las que se tocan o casi, en un solo recuadro, si no abarca mucho más mar que las dos
  const size = (b: Box) => (b[2] - b[0] + 0.02) * (b[3] - b[1] + 0.02);
  for (let again = true; again; ) {
    again = false;
    for (let i = 0; i < mine.length && !again; i++) for (let j = i + 1; j < mine.length; j++) {
      const [a, b] = [mine[i], mine[j]], u: Box = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      if (small(u) && size(u) <= (size(a) + size(b)) * 1.15) { mine.splice(j, 1); mine[i] = u; again = true; break; }
    }
  }
  for (const b of mine) isles.push([cc, b]);
}
const by = new Map<string, Box[]>(); for (const [cc, b] of isles) by.set(cc, [...(by.get(cc) ?? []), b]);
// En centésimas de grado y en base 36, uno detrás de otro: oeste, sur, ancho y alto
const pack = (b: Box) => { const w = Math.floor(b[0] * 100), s = Math.floor(b[1] * 100); return [w, s, Math.ceil(b[2] * 100) - w, Math.ceil(b[3] * 100) - s].map((v) => v.toString(36)).join(' '); };
const s = `// Generado con tools/mundo/islas.ts a partir de los límites municipales de Overture Maps (ODbL).
/** Islas con municipio propio que no están en los contornos: país y recuadros (oeste, sur, ancho y alto en centésimas de grado, en base 36). */
export const ISLES: [string, string][] = ${JSON.stringify([...by].map(([cc, l]) => [cc, l.sort((a, b) => a[0] - b[0]).map(pack).join(',')]))};
/** Territorios pegados a otro país: país, nombre y contorno (longitud y latitud en milésimas de grado). */
export const PLOTS: [string, string, number[]][] = ${JSON.stringify(plots.map(([cc, n, r]) => [cc, n, r.flatMap((p) => p.map((v) => Math.round(v * 1000)))]))};
`;
fs.writeFileSync(out, s);
console.log(isles.length, 'islas de', by.size, 'países;', plots.map((p) => `${p[1]} (${p[2].length} puntos)`).join(', '), s.length, 'bytes');
console.log([...by].map(([cc, l]) => `${cc} ${l.length}`).join(' · '));
