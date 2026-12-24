/**
 * Lo más conocido de un país, sacado de la consulta mundial de Wikidata que ya está guardada en la Release «fuentes» (CC0). Un país
 * sin consulta propia, o con una a medias, no sabía qué es lo importante: el Rijksmuseum iba detrás de cualquier patio de Ámsterdam.
 * El país se decide por la posición: en Wikidata, el de los sitios neerlandeses es el «Reino de los Países Bajos».
 *
 *   wd_mundo.ts <wd-zz.ndjson.gz> <CC> [fichas que ya hay, wd-CC.ndjson]  → fichas nuevas, una por línea
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import { countryAt } from '../../web/src/api/world.ts';

const [file, code, own] = process.argv.slice(2), cc = code.toUpperCase();
const have = new Set(own && fs.existsSync(own) ? fs.readFileSync(own, 'utf8').split('\n').filter(Boolean).map((l) => { const r = JSON.parse(l); return r.img ? r.q : ''; }) : []);
let n = 0;
for (const l of zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n').slice(1)) {
  if (!l) continue;
  const r = JSON.parse(l);
  // Los aeropuertos van en el paquete del mundo; aquí solo lo que se visita
  if (r.iata || have.has(r.q) || countryAt([r.x, r.y]) !== cc) continue;
  delete r.t;
  process.stdout.write(JSON.stringify(r) + '\n'); n++;
}
console.error(`${cc}: ${n} sitios de los más conocidos del mundo`);
