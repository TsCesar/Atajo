/**
 * Husos horarios de cada país, para saber qué hora es en un sitio (web/src/util/zone.ts). Sale de la lista oficial de la IANA (zone.tab, dominio público):
 *   node tools/mundo/husos.mjs [/usr/share/zoneinfo/zone.tab] > web/src/util/zonas.gen.ts
 * Un país en el que todas sus zonas van a la misma hora lleva una sola, la de más poblaciones. En China rige la hora de Pekín en todas partes.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const tz = createRequire(new URL('../../web/package.json', import.meta.url))('@photostructure/tz-lookup');
const tab = fs.readFileSync(process.argv[2] ?? '/usr/share/zoneinfo/zone.tab', 'utf8'), all = {};
for (const l of tab.split('\n')) if (l && !l.startsWith('#')) { const [cc, , z] = l.split('\t'); (all[cc] ??= []).push(z); }
// Kosovo no tiene código propio en la lista
all.XK = ['Europe/Belgrade'];
const offset = (z, t) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(t).map((x) => [x.type, +x.value])); return (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - t) / 6e4; };
const same = (z) => [0, 3, 6, 9].map((m) => offset(z, Date.UTC(2027, m, 15, 12))).join();
const C = JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')), ccs = C.c.split(' '), n = {};
for (let i = 0; i < ccs.length; i++) { const k = `${ccs[i]} ${tz(C.y[i] / 1000, C.x[i] / 1000)}`; n[k] = (n[k] ?? 0) + 1; }
const out = [];
for (const [cc, l] of Object.entries(all).sort()) {
  const by = l.slice().sort((a, b) => (n[`${cc} ${b}`] ?? 0) - (n[`${cc} ${a}`] ?? 0)), one = cc === 'CN' || new Set(l.map(same)).size === 1;
  out.push(`${cc} ${(one ? by.slice(0, 1) : by).join(' ')}`);
}
console.log(`// Generado por tools/mundo/husos.mjs: no se edita a mano. Lista oficial de husos de la IANA (${/version (\S+)/.exec(fs.readFileSync('/usr/share/zoneinfo/tzdata.zi', 'utf8').slice(0, 80))?.[1] ?? ''}, dominio público)
/** País y sus husos: el primero, el de más poblaciones. Solo hay varios donde no van todos a la misma hora. */
export const ZONES = '${out.join(';')}';`);
