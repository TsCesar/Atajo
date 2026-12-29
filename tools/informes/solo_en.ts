/** Lo que Atajo solo tiene en algunos países, leído del propio código: lo usa cobertura_mundial.py. Escribe un JSON en la salida. */
import fs from 'node:fs';
import { OFFICIAL_COUNTRIES } from '../../web/src/search/official.ts';
import { KNOWN } from '../../web/src/truck/speeds.ts';
const src = (f: string) => fs.readFileSync(new URL(`../../web/src/${f}`, import.meta.url), 'utf8');
const bans = [...new Set([...src('truck/abroad.ts').matchAll(/^  ([A-Z]{2}): \{/gm)].map((m) => m[1]))];
const quiet = /BANNED = new Set\(\[([^\]]*)\]/.exec(src('nav/radars.ts'))?.[1].match(/[A-Z]{2}/g) ?? [];
console.log(JSON.stringify({ direcciones: OFFICIAL_COUNTRIES, velocidades: KNOWN, prohibiciones: bans, sinRadares: quiet }));
