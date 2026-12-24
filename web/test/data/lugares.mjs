// Paquete de lugares y restricciones de camión de PRUEBA, con el formato real (tools/atlas y tools/mundo), sobre el Madrid
// simulado de las pruebas de navegador. Los nombres son inventados. No forma parte de la app.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { writePack } from '../../../tools/atlas/paquete.ts';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'atajo-lugares-')), day = (n) => new Date(Date.now() - n * 864e5), ym = (n) => day(n).getFullYear() * 100 + day(n).getMonth() + 1;
const munis = [
  { id: 1, name: 'Madrid', region: 'Madrid', box: [-3.89, 40.31, -3.52, 40.64], n: 0 },
  { id: 2, name: 'Getafe', region: 'Madrid', box: [-3.78, 40.24, -3.62, 40.309], n: 0 },
  { id: 3, name: 'Córdoba', region: 'Córdoba', box: [-4.95, 37.8, -4.6, 38], n: 0 },
];
const p = (id, name, at, cat, o = {}) => ({ id, name, at, cat, q: 85, state: 'confirmado', date: ym(20), src: 1, muni: 1, town: 'Madrid', ...o });
export const PLACES = [
  p('n1', 'Farmacia del Oso', [-3.7031, 40.4171], 'amenity:pharmacy', { hours: '24/7', phone: '+34910000001' }),
  p('n2', 'Farmacia de Chamartín', [-3.678, 40.462], 'amenity:pharmacy'),
  p('n6', 'Farmacia de Atocha', [-3.692, 40.407], 'amenity:pharmacy', { hours: 'Mo-Sa 09:30-21:00' }),
  p('n7', 'Farmacia de Vallecas', [-3.665, 40.39], 'amenity:pharmacy'),
  p('n3', 'Farmacia que cerró', [-3.704, 40.4175], 'amenity:pharmacy', { state: 'cerrado' }),
  p('gW', 'Farmacia sin confirmar', [-3.7045, 40.416], 'pharmacy', { state: 'unico', q: 30, src: 2 }),
  p('n4', 'Farmacia de Getafe', [-3.73, 40.305], 'amenity:pharmacy', { muni: 2, town: 'Getafe' }),
  p('n5', 'Panadería Recién Abierta', [-3.702, 40.4159], 'shop:bakery', { since: ym(25) }),
  p('w9', 'Mezquita-Catedral de Córdoba', [-4.7794, 37.8789], 'building:mosque', { muni: 3, town: 'Córdoba', imp: 0.9, wd: 'Q188697', alt: 'Mezquita de Córdoba', tags: { heritage: 'unesco' } }),
  p('gB', 'La Mezquita de Córdoba', [-3.6457, 40.3957], 'restaurant', { src: 2, q: 45, state: 'unico' }),
];
const ver = day(1).toISOString().slice(0, 10), f = `lugares-es-${ver}.atl`;
writePack(`${dir}/${f}`, { cc: 'ES', name: 'España', version: ver, data: { osm: ver }, places: PLACES, munis, license: 'ODbL' });
const pack = fs.readFileSync(`${dir}/${f}`);
/** Ficheros publicados en la Release de lugares, tal y como los pide la app. */
export const lugares = {
  [f]: pack,
  'lugares.json': Buffer.from(JSON.stringify({ v: 1, actualizado: `${ver}T06:00Z`, paises: { ES: { f, v: ver, size: pack.length, sha256: createHash('sha256').update(pack).digest('hex'), n: PLACES.length, datos: { osm: ver } } } })),
};
/** Restricciones de camión con el generador de verdad: lista de { at, tags, name } → ficheros de la Release de mapas. */
export function restricciones(list) {
  const src = `${dir}/lim.geojsonseq`, out = `${dir}/camion-es-prueba.atl`;
  fs.writeFileSync(src, list.map((x, i) => JSON.stringify({ type: 'Feature', id: `w${i + 1}`, properties: { highway: 'primary', ...x.tags }, geometry: x.line ? { type: 'LineString', coordinates: x.line } : { type: 'Point', coordinates: x.at } })).join('\n') + '\n');
  execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', new URL('../../../tools/mundo/limites.ts', import.meta.url).pathname, src, out, 'ES', ver, ver]);
  const j = JSON.parse(fs.readFileSync(out.replace(/\.atl$/, '.json')));
  return { 'camion-es-prueba.atl': fs.readFileSync(out), 'mapas.json': Buffer.from(JSON.stringify({ v: 2, generado: `${ver}T06:00Z`, redes: [], paises: [{ cc: 'ES', n: 'España', k: 'Europa', v: ver, t: 1e6, z: 1, b: [-9.5, 36, 3.4, 43.8], f: 'zonas-es.json', camion: j }] })) };
}
