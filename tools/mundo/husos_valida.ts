/**
 * Cuántas poblaciones tienen la hora bien: se compara la tabla que lleva la aplicación (pequeña y algo basta) con geo-tz, que usa los
 * límites exactos y no cabe en un teléfono. geo-tz solo hace falta para esto, así que no está en package.json:
 *
 *   mkdir /tmp/tz && cd /tmp/tz && npm i geo-tz
 *   node --experimental-strip-types tools/mundo/husos_valida.ts /tmp/tz/node_modules/geo-tz/dist/find-now.js
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { offsetAt } from '../../web/src/util/zone.ts';

const { find } = await import(pathToFileURL(process.argv[2]).href) as { find: (lat: number, lon: number) => string[] };
const d = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')) as { n: string[]; x: number[]; y: number[]; c: string }, cc = d.c.split(' ');
const year = new Date().getFullYear() + 1, days = [Date.UTC(year, 0, 15, 12), Date.UTC(year, 6, 15, 12)], known = new Map<string, number>();
function off(z: string, t: number): number {
  const k = z + t; let o = known.get(k);
  if (o === undefined) {
    const p: Record<string, number> = {};
    for (const x of new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t)) p[x.type] = +x.value;
    known.set(k, (o = Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t) / 9e5) * 15));
  }
  return o;
}
let n = 0, ok = 0; const bad: string[] = [];
d.x.forEach((x, i) => {
  const at: [number, number] = [x / 1000, d.y[i] / 1000], z = find(at[1], at[0]);
  if (!z.length) return;
  n++;
  // En zonas en disputa geo-tz da varios husos: vale cualquiera
  if (z.some((q) => days.every((t) => off(q, t) === offsetAt(at, t)))) ok++; else bad.push(`${cc[i]} ${d.n[i].split('|')[0]} (${z.join(', ')})`);
});
console.log(`${ok} de ${n} poblaciones con la hora de allí en enero y en julio (${((100 * ok) / n).toFixed(2)} %)`);
console.log('Mal:', bad.join('; '));
