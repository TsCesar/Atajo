/**
 * Comprueba los municipios con contornos reales: cada población conocida tiene que caer en el que lleva su nombre.
 *
 *   node --experimental-strip-types tools/atlas/contornos.ts <carpeta con mun-XX.ndjson> [--todo] <CC>...
 */
import fs from 'node:fs';
import { fold } from '../../web/src/search/text.ts';
import { core, readMunis, townsOf } from './municipios.ts';

const [dir, ...rest] = process.argv.slice(2), all = rest.includes('--todo'), ccs = rest.filter((x) => x !== '--todo');
let N = 0, OK = 0;
for (const cc of ccs.length ? ccs : fs.readdirSync(dir).filter((f) => /^mun-..\.ndjson$/.test(f)).map((f) => f.slice(4, 6)).sort()) {
  const f = `${dir}/mun-${cc}.ndjson`;
  if (!fs.existsSync(f) || !fs.statSync(f).size) { console.log(cc, 'sin contornos'); continue; }
  const { munis, find, cities } = await readMunis(f, cc);
  let n = 0, none = 0, parts = 0;
  const bad: string[] = [];
  for (const t of townsOf(cc)) {
    // Las áreas urbanas y los distritos no son municipios
    if (t.pop < 40000 || /\b(area|region|metropolitan|distrito|district|sector|urbana?)\b/.test(fold(t.label))) continue;
    n++;
    // El punto de una población de costa puede caer en el agua
    const m = find(t.at) ?? Array.from({ length: 8 }, (_, i) => find([t.at[0] + 0.017 * Math.cos((i * Math.PI) / 4), t.at[1] + 0.013 * Math.sin((i * Math.PI) / 4)])).find(Boolean);
    // Un distrito (Mitte, Vomero) está bien si cae en su ciudad
    if (m && (m.pop ?? 0) > t.pop) { parts++; n--; continue; }
    if (!m) { none++; bad.push(`${t.label} → ninguno`); continue; }
    const l = [m.name, ...(m.alt ?? '').split('|')].filter(Boolean).flatMap((x) => [x, ...x.split(/\s*\/\s*|\s*-\s*/)]).map(core);
    if (!l.some((x) => t.names.some((y) => x === y || x.includes(y) || y.includes(x)))) bad.push(`${t.label} → ${m.name} (${Math.round(m.km2)} km²)`);
  }
  N += n; OK += n - bad.length;
  console.log(`${cc}: ${munis.length} contornos, ${cities} ciudades por su nombre; ${n - bad.length} de ${n} poblaciones en el suyo${parts ? `, ${parts} distritos en su ciudad` : ''}${none ? `, ${none} fuera` : ''}`);
  if (bad.length) console.log('   ' + bad.slice(0, all ? 400 : 10).join(' · '));
}
console.log(`Total: ${OK} de ${N} (${((OK / N) * 100).toFixed(1)} %)`);
