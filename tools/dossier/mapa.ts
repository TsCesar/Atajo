/** Mapamundi del dossier: países con mapa sin conexión y lugares publicados. mapa.ts <mapas.json> <lugares.json> <salida.svg> */
import fs from 'node:fs';
import { ARCS, COUNTRIES } from '../../web/src/api/world.gen.ts';
import { decodePolyline } from '../../web/src/util/geo.ts';
const [m, l, out] = process.argv.slice(2), read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
const maps = new Set(read(m).paises.map((p: any) => p.cc)), places = new Set(Object.keys(read(l).paises)), arcs = ARCS.map((a) => decodePolyline(a, 2));
// Proyección «Natural Earth» aproximada (Šavrič y otros, 2011): agradable para un mapamundi y sin exagerar el norte
const P = (lon: number, lat: number) => { const f = (lat * Math.PI) / 180, f2 = f * f, f4 = f2 * f2; return [500 + ((lon * Math.PI) / 180) * (0.8707 - 0.131979 * f2 + f4 * (-0.013791 + f4 * (0.003971 * f2 - 0.001529 * f4))) * 178, 262 - f * (1.007226 + f2 * (0.015085 + f4 * (-0.044475 + 0.028874 * f2 - 0.005916 * f4))) * 178]; };
/** Un contorno que cruza el meridiano 180 (Rusia, Fiyi) se parte en trozos: si no, cruza todo el mapa de lado a lado. */
const path = (rs: number[][]) => rs.map((r) => {
  const ring = r.flatMap((i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i])), cut = ring.findIndex((p, i) => i > 0 && Math.abs(p[0] - ring[i - 1][0]) > 180), l = cut > 0 ? [...ring.slice(cut), ...ring.slice(0, cut)] : ring, parts: string[] = [];
  let d = '', px = NaN, py = NaN, lx = l[0][0];
  for (const [x, y] of l) {
    if (Math.abs(x - lx) > 180) { parts.push(d); d = ''; px = NaN; }
    lx = x; const [a, b] = P(x, y);
    if (Math.abs(a - px) < 0.7 && Math.abs(b - py) < 0.7) continue;
    d += `${d ? 'L' : 'M'}${a.toFixed(1)} ${b.toFixed(1)}`; px = a; py = b;
  }
  return [...parts, d].filter((x) => x.length > 24).map((x) => x + 'Z').join('');
}).join('');
const col = (cc: string) => (maps.has(cc) && places.has(cc) ? '#c4006a' : maps.has(cc) ? '#e59cc4' : '#d5dbd9');
fs.writeFileSync(out, `<svg viewBox="0 0 1000 470" width="100%" role="img" aria-label="Países publicados">${COUNTRIES.filter(([cc]) => cc !== 'AQ').map(([cc, , rs]) => `<path d="${path(rs)}" fill="${col(cc)}" stroke="#fff" stroke-width=".5" fill-rule="evenodd"/>`).join('')}</svg>`);
console.log([...maps].length, 'con mapa,', [...maps].filter((c) => places.has(c as string)).length, 'con mapa y lugares,', Math.round(fs.statSync(out).size / 1024), 'KB');
