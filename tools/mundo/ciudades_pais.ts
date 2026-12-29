/**
 * Pone a cada población del nomenclátor (web/public/ciudades.json) el país en el que cae. GeoNames da Hong Kong por china, Saint-Denis por francesa
 * o Dili y su comarca por indonesias, y los lugares de allí se publican aparte: «hotel en Hong Kong» se buscaba en el paquete de China.
 * Se pasa después de generar el nomenclátor y de islas_zonas.ts:
 *   node --experimental-strip-types tools/mundo/ciudades_pais.ts
 */
import fs from 'node:fs';
import { countriesAround } from '../../web/src/api/world.ts';

const f = new URL('../../web/public/ciudades.json', import.meta.url), raw = JSON.parse(fs.readFileSync(f, 'utf8')), cc = String(raw.c).split(' ');
let n = 0;
for (let i = 0; i < cc.length; i++) {
  const l = countriesAround([raw.x[i] / 1000, raw.y[i] / 1000], 3000), own = l[0];
  // Junto a una frontera manda el nomenclátor: solo cambia lo que está claramente en otro país
  if (!own || l.includes(cc[i])) continue;
  console.log(`${raw.n[i].split('|')[0]}: ${cc[i]} → ${own}`); cc[i] = own; n++;
}
raw.c = cc.join(' '); fs.writeFileSync(f, JSON.stringify(raw)); console.log(n, 'poblaciones cambian de país');
