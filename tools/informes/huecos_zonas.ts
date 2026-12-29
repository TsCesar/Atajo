/**
 * Ciudades que no caen en ninguna zona publicada de su país: por ellas no se podría descargar nada. Sale a la luz lo que una lista de países
 * no enseña (Ceuta y Melilla no tienen provincia, y España se reparte por provincias).
 *
 *   node --experimental-strip-types --no-warnings tools/informes/huecos_zonas.ts <mapas.json> <carpeta para las fichas de país> [miles de habitantes]
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { zoneGap } from '../../web/src/offline/world.ts';

const [cat, dir, min = '10'] = process.argv.slice(2), M = JSON.parse(fs.readFileSync(cat, 'utf8')), BASE = 'https://github.com/TsCesar/Atajo/releases/download/mapas/';
fs.mkdirSync(dir, { recursive: true });
const C = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')), cc = C.c.split(' '), names = C.n.map((n: string) => n.split('|')[0]);
const det = new Map<string, any>();
for (const p of M.paises) {
  const f = `${dir}/${p.f}`;
  if (!fs.existsSync(f)) execFileSync('curl', ['-sSfL', '--retry', '4', '-o', f, BASE + p.f]);
  det.set(p.cc, JSON.parse(fs.readFileSync(f, 'utf8')));
}
const out: { cc: string; n: string; hab: number; km: number; otra: string }[] = []; let total = 0;
for (let i = 0; i < cc.length; i++) {
  if (C.p[i] < +min) continue;
  total++;
  const at: [number, number] = [C.x[i] / 1000, C.y[i] / 1000], own = det.get(cc[i])?.zonas ?? [];
  const gap = Math.min(...own.map((z: any) => zoneGap(z, at)), Infinity);
  if (gap === 0) continue;
  // En la frontera puede caer en la zona del país de al lado: también se descarga
  const other = [...det.values()].find((d) => d.cc !== cc[i] && d.zonas.some((z: any) => zoneGap(z, at) === 0));
  out.push({ cc: cc[i], n: names[i], hab: C.p[i], km: gap / 1000, otra: other?.cc ?? '' });
}
out.sort((a, b) => b.hab - a.hab);
const lost = out.filter((x) => x.km > 3 && !x.otra);
console.log(`${total} ciudades de más de ${min}.000 habitantes; ${total - out.length} dentro de una zona de su país, ${out.length - lost.length} en el borde o en la de al lado y ${lost.length} fuera de todas:`);
for (const x of lost) console.log(`${x.cc} ${x.n} ${x.hab}.000 hab., a ${x.km === Infinity ? '—' : x.km.toFixed(0)} km de la zona más cercana`);
