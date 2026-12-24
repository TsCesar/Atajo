/**
 * Comprueba los municipios: cada población del nomenclátor tiene que caer en el contorno que lleva su nombre. Dice también
 * cuántas están dentro de dos contornos a la vez (comarcas, condados), que es donde un localizador descuidado se equivoca.
 *
 *   node --experimental-strip-types tools/atlas/contornos.ts <carpeta con mun-XX.ndjson> <CC>...
 */
import fs from 'node:fs';
import { fold } from '../../web/src/search/text.ts';
import { inRings, locator, readMunis } from './leer.ts';

const [dir, ...ccs] = process.argv.slice(2), c = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')), cs = c.c.split(' ');
const towns = c.n.map((n: string, i: number) => ({ names: n.split('|').map(fold), name: n.split('|')[0], at: [c.x[i] / 1000, c.y[i] / 1000] as [number, number], cc: cs[i], pop: c.p[i] * 1000 }));
for (const cc of ccs) {
  const f = `${dir}/mun-${cc}.ndjson`;
  if (!fs.existsSync(f)) { console.log(cc, 'sin contornos'); continue; }
  const { munis } = await readMunis(f, cc), find = locator(munis);
  let n = 0, none = 0, other = 0, twice = 0;
  const bad: string[] = [];
  for (const t of towns) {
    if (t.cc !== cc || t.pop < 40000) continue;
    n++;
    const m = find(t.at), in2 = munis.filter((x) => t.at[0] >= x.box[0] && t.at[0] <= x.box[2] && t.at[1] >= x.box[1] && t.at[1] <= x.box[3] && inRings(x.rings, t.at));
    if (in2.length > 1) twice++;
    if (!m) { none++; bad.push(`${t.name} → ninguno`); continue; }
    const l = [m.name, m.alt ?? ''].filter(Boolean).flatMap((x) => [x, ...x.split(/\s*\/\s*|\s*-\s*/)]).map(fold);
    if (!l.some((x) => t.names.some((y: string) => x === y || x.includes(y) || y.includes(x)))) { other++; bad.push(`${t.name} → ${m.name}`); }
  }
  console.log(`${cc}: ${munis.length} contornos; ${n} poblaciones de 40.000 o más; ${none} fuera, ${other} en uno con otro nombre, ${twice} dentro de varios a la vez`);
  if (bad.length) console.log('   ' + bad.slice(0, cc === 'ES' ? 80 : 12).join(' · '));
}
