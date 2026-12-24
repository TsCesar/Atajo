// Añade a los contornos generados (world.gen.ts de contornos.mjs y spain.gen.ts) el recuadro de cada anillo, para que la app no tenga
// que descodificarlos todos al empezar. Se pasa después de regenerarlos: node --experimental-strip-types tools/mundo/recuadros.ts
import fs from 'node:fs';
import { decodePolyline } from '../../web/src/util/geo.ts';
/** Un anillo que cruza el antimeridiano (Chukotka, Fiyi) se cuenta en grados este: 190 es 170° O. Si no, su recuadro da la vuelta al mundo. */
const whole = (r: [number, number][]): [number, number][] => (Math.max(...r.map((p) => p[0])) - Math.min(...r.map((p) => p[0])) > 180 ? r.map(([x, y]) => [x < 0 ? x + 360 : x, y]) : r);
const box = (l: [number, number][], k: number, r = l.length ? whole(l) : l) => !r.length ? [0, 0, 0, 0] : [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))].map((v) => Math.round(v * k));
{
  const f = new URL('../../web/src/api/world.gen.ts', import.meta.url).pathname, w = await import(f), arcs = w.ARCS.map((a: string) => decodePolyline(a, 2));
  const B = w.COUNTRIES.flatMap(([, , rs]: any) => rs.flatMap((r: number[]) => box(r.flatMap((i) => (i < 0 ? arcs[~i] : arcs[i])), 100)));
  let s = fs.readFileSync(f, 'utf8').replace(/\n\/\*\* Recuadro de cada anillo[\s\S]*$/, '\n'); s = s.replace(/\n*$/, '\n') + `/** Recuadro de cada anillo, en orden (oeste, sur, este y norte, en centésimas de grado): así solo se descodifica lo que hace falta. */\nexport const BOXES: number[] = ${JSON.stringify(B)};\n`; fs.writeFileSync(f, s); console.log('mundo', B.length / 4, 'anillos', s.length);
}
{
  const f = new URL('../../web/src/api/spain.gen.ts', import.meta.url).pathname, w = await import(f), arcs = w.ARCS.map((a: string) => decodePolyline(a, 3));
  const B = w.PROVINCES.flatMap(([, , rs]: any) => box(rs.flatMap((r: number[]) => r.flatMap((i) => (i < 0 ? arcs[~i] : arcs[i]))), 1000));
  let s = fs.readFileSync(f, 'utf8').replace(/\n\/\*\* Recuadro de cada provincia[\s\S]*$/, '\n'); s = s.replace(/\n*$/, '\n') + `/** Recuadro de cada provincia, en orden (oeste, sur, este y norte, en milésimas de grado). */\nexport const BOXES: number[] = ${JSON.stringify(B)};\n`; fs.writeFileSync(f, s); console.log('provincias', B.length / 4, s.length);
}
