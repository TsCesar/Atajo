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
/** Una ruta a pie circular junto al río, de unos tres kilómetros. */
export const RUTA = Array.from({ length: 25 }, (_, i) => [+(-4.785 + 0.0055 * Math.cos((i / 24) * 2 * Math.PI)).toFixed(5), +(37.872 + 0.0045 * Math.sin((i / 24) * 2 * Math.PI)).toFixed(5)]);
const encode = (l) => { let o = '', x = 0, y = 0; const n = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; for (const [a, b] of l) { const p = Math.round(b * 1e5), q = Math.round(a * 1e5); n(p - y); n(q - x); y = p; x = q; } return o; };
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
  // Veterinarios de Madrid, de Getafe y uno que solo se sabe por el nombre
  p('n20', 'Clínica Veterinaria Sol', [-3.7051, 40.4159], 'amenity:veterinary', { hours: 'Mo-Su 00:00-24:00', phone: '+34910000020' }),
  p('g21', 'Hospital Veterinario Retiro', [-3.684, 40.411], 'veterinarian', { src: 2 | 8 }),
  p('g22', 'Centro Veterinario Lavapiés', [-3.7012, 40.4089], 'animal_or_pet_service', { src: 2 | 8 }),
  p('n23', 'Veterinaria Getafe Sur', [-3.728, 40.303], 'amenity:veterinary', { muni: 2, town: 'Getafe' }),
  p('n24', 'Bar El Veterinario', [-3.7049, 40.4151], 'amenity:bar'),
  // Dos que se llaman igual en la misma ciudad
  p('n26', 'Heladería Arlequino', [-3.699, 40.42], 'amenity:ice_cream'), p('n27', 'Heladería Arlequino', [-3.71, 40.424], 'amenity:ice_cream'),
  // Restaurantes de Córdoba: dos italianos (uno lo dice la etiqueta y otro, el nombre) y uno que no
  p('n30', 'Trattoria Romana', [-4.7801, 37.8842], 'amenity:restaurant', { muni: 3, town: 'Córdoba' }),
  p('n31', 'Casa Luigi', [-4.7755, 37.8823], 'amenity:restaurant', { muni: 3, town: 'Córdoba', tags: { cuisine: 'italian' } }),
  p('n32', 'Taberna El Califa', [-4.7768, 37.8811], 'amenity:restaurant', { muni: 3, town: 'Córdoba' }),
  // Muchos buzones de paquetes juntos, para los grupos del mapa
  ...Array.from({ length: 60 }, (_, i) => p(`n4${100 + i}`, `Taquilla ${i + 1}`, [-3.71 + (i % 10) * 0.0012, 40.412 + Math.floor(i / 10) * 0.0012], 'amenity:parcel_locker')),
  // Para visitar: en Madrid (con y sin acceso en silla de ruedas) y en Córdoba, con una ruta a pie
  p('w60', 'Museo de la Prueba', [-3.6952, 40.4155], 'tourism:museum', { imp: 0.7, hours: 'Mo-Su 10:00-20:00', tags: { wheelchair: 'yes', fee: 'no' } }),
  p('w61', 'Torre de los Escalones', [-3.7008, 40.4192], 'historic:castle', { imp: 0.8, hours: 'Mo-Su 10:00-20:00', tags: { wheelchair: 'no', heritage: 'bic' } }),
  p('w62', 'Palacio sin Datos', [-3.6975, 40.4205], 'historic:palace', { imp: 0.6, hours: 'Mo-Su 10:00-20:00', tags: { heritage: 'bic' } }),
  p('w63', 'Iglesia del Encargo', [-3.7045, 40.4138], 'building:church', { imp: 0.5, hours: 'Mo-Su 09:00-20:00', tags: { heritage: 'bic', wheelchair: 'limited' } }),
  p('w64', 'Mirador de la Colina', [-3.6925, 40.4215], 'tourism:viewpoint', { imp: 0.4 }),
  p('n65', 'Café del Descanso', [-3.6985, 40.4181], 'amenity:cafe', { hours: 'Mo-Su 08:00-22:00' }),
  p('w70', 'Alcázar de la Prueba', [-4.7818, 37.8769], 'historic:castle', { muni: 3, town: 'Córdoba', imp: 0.7, tags: { heritage: 'bic' } }),
  p('w71', 'Puente de la Prueba', [-4.7778, 37.8767], 'man_made:bridge', { muni: 3, town: 'Córdoba', imp: 0.6, tags: { heritage: 'bic' } }),
  p('w72', 'Museo de Medina', [-4.7772, 37.8806], 'tourism:museum', { muni: 3, town: 'Córdoba', imp: 0.4 }),
  p('w73', 'Iglesia de la Prueba', [-4.7731, 37.8841], 'building:church', { muni: 3, town: 'Córdoba', imp: 0.3, tags: { heritage: 'bic' } }),
  p('w74', 'Jardines de la Prueba', [-4.7842, 37.8855], 'leisure:garden', { muni: 3, town: 'Córdoba', imp: 0.3 }),
  p('r900', 'Ruta de los Molinos', RUTA[0], 'route:hiking', { muni: 3, town: 'Córdoba', tags: { km: '3.1', circular: 'si', ref: 'PR-A 9', network: 'lwn', ascent: '120', linea: encode(RUTA) } }),
  // «Chinos» son restaurantes y bazares; un karting que no está en la ciudad, y una aldea con su bar
  p('n80', 'La Gran Muralla de la Prueba', [-3.7065, 40.4149], 'amenity:restaurant', { tags: { cuisine: 'chinese' } }), p('n81', 'Bazar del Encargo', [-3.7028, 40.4139], 'shop:variety_store'),
  p('n82', 'Circuito del Sur', [-3.735, 40.29], 'sport:karting', { muni: 2, town: 'Getafe' }),
  p('n83', 'Molinillo de Arriba', [-3.78, 40.36], 'place:hamlet', { imp: 0.12 }), p('n84', 'La Cantina de la Plaza', [-3.7815, 40.3608], 'amenity:bar'),
  p('n85', 'Umi de la Prueba', [-3.7102, 40.4088], 'amenity:restaurant', { tags: { cuisine: 'sushi' } }),
  p('gB', 'La Mezquita de Córdoba', [-3.6457, 40.3957], 'restaurant', { src: 2, q: 45, state: 'unico' }),
];
const ver = day(1).toISOString().slice(0, 10), f = `lugares-es-${ver}.atl`;
writePack(`${dir}/${f}`, { cc: 'ES', name: 'España', version: ver, data: { osm: ver }, places: PLACES, munis, license: 'ODbL' });
const pack = fs.readFileSync(`${dir}/${f}`);
// Francia: otro país con su paquete, para buscar fuera
const fr = `lugares-fr-${ver}.atl`, munisFr = [{ id: 1, name: 'Hendaya', region: 'Pyrénées-Atlantiques', box: [-1.8, 43.32, -1.72, 43.38], n: 0 }, { id: 2, name: 'Paris', region: 'Île-de-France', box: [2.224, 48.815, 2.47, 48.902], n: 0 }];
const q = (id, name, at, cat, o = {}) => p(id, name, at, cat, { town: 'Hendaya', ...o });
export const FRANCIA = [q('n50', 'Borne Hendaye Gare', [-1.7812, 43.3531], 'amenity:charging_station'), q('n51', 'Borne Plage', [-1.775, 43.372], 'amenity:charging_station'), q('n52', "Lion Crep'", [-1.773, 43.36], 'amenity:restaurant', { tags: { cuisine: 'crepe' } }),
  // Lo que se ve en París, con nombres de prueba: para abrir la guía de otra ciudad desde Madrid
  ...[['w951', 'Musée de la Prueba', [2.337, 48.861], 'tourism:museum', 0.92], ['w952', 'Château de la Prueba', [2.345, 48.856], 'historic:castle', 0.85], ['w953', 'Parc de la Prueba', [2.309, 48.852], 'leisure:park', 0.7]].map(([id, name, at, cat, imp]) => ({ ...q(id, name, at, cat, { imp, town: 'Paris', tags: { wikipedia: `fr:${name}` } }), muni: 2 }))];
writePack(`${dir}/${fr}`, { cc: 'FR', name: 'Francia', version: ver, data: { osm: ver }, places: FRANCIA, munis: munisFr, license: 'ODbL' });
const packFr = fs.readFileSync(`${dir}/${fr}`);
// Lo más conocido del mundo, que se publica en un paquete común («ZZ») sin municipios
const zz = `lugares-zz-${ver}.atl`, MUNDO = [['w5013364', 'Torre Eiffel', [2.2945, 48.8584], 'París, Francia'], ['w9', 'Mezquita-Catedral de Córdoba', [-4.7794, 37.8789], 'Córdoba, España'],
  // «Shushi» es otro nombre de esta ciudad, y también «sushi» mal escrito
  ['n90', 'Şuşa', [46.7469, 39.7603], 'Azerbaiyán', 'place:town', { imp: 0.6, alt: 'Shushi' }]].map(([id, name, at, town, cat = 'man_made:tower', o = {}]) => ({ ...p(id, name, at, cat, { imp: 1, town, ...o }), muni: undefined }));
writePack(`${dir}/${zz}`, { cc: 'ZZ', name: 'Mundo', version: ver, data: { wikidata: ver }, places: MUNDO, munis: [], license: 'CC0' });
const packZz = fs.readFileSync(`${dir}/${zz}`);
// Índice mundial de palabras, con las herramientas de verdad
const tool = (t, ...a) => execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', new URL(`../../../tools/atlas/${t}`, import.meta.url).pathname, ...a]), sha = (b) => createHash('sha256').update(b).digest('hex');
for (const [cc, x] of [['es', f], ['fr', fr]]) tool('palabras.ts', `${dir}/${x}`, `${dir}/palabras-${cc}.gz`);
tool('palabras-unir.ts', dir, `${dir}/palabras-prueba.atw`, ver);
const words = fs.readFileSync(`${dir}/palabras-prueba.atw`);
/** Ficheros publicados en la Release de lugares, tal y como los pide la app. */
const release = (es, files) => ({
  ...files, [fr]: packFr, [zz]: packZz, 'palabras-prueba.atw': words,
  'lugares.json': Buffer.from(JSON.stringify({ v: 1, actualizado: `${ver}T06:00Z`, palabras: { f: 'palabras-prueba.atw', v: ver, size: words.length, sha256: sha(words), paises: 2 }, paises: { ES: es, FR: { f: fr, v: ver, size: packFr.length, sha256: sha(packFr), n: FRANCIA.length }, ZZ: { f: zz, v: ver, size: packZz.length, sha256: sha(packZz), n: MUNDO.length } } })),
});
const entero = release({ f, v: ver, size: pack.length, sha256: sha(pack), n: PLACES.length }, { [f]: pack });
/** Lo que decía el país hace un mes: sin algunos sitios, con otros cambiados y con dos que ya no están. */
const ANTES = [...PLACES.filter((x) => !['n5', 'g21', 'w71', 'n31'].includes(x.id)).map((x) => ({
  n1: { ...x, name: 'Farmacia Vieja', hours: undefined }, w60: { ...x, name: 'Museo de Antes', imp: 0.5 }, n23: { ...x, at: [-3.731, 40.301] }, r900: { ...x, tags: { ...x.tags, linea: encode(RUTA.slice(0, 9)) } },
}[x.id] ?? x)), p('n90', 'Farmacia Desaparecida', [-3.7033, 40.4169], 'amenity:pharmacy'), p('w91', 'Museo Desaparecido', [-3.6951, 40.4156], 'tourism:museum', { imp: 0.95 })];
/** Lo mismo, publicado como sale de una semana a otra: aquel país y, aparte, lo que ha cambiado, hecho con la herramienta de verdad. */
export function porCambios() {
  const d = fs.mkdtempSync(`${dir}/mas-`), v = day(32).toISOString().slice(0, 10), base = `lugares-es-${v}.atl`, rep = `${d}/informe-es.json`;
  writePack(`${d}/${base}`, { cc: 'ES', name: 'España', version: v, data: { osm: v }, places: ANTES, munis, license: 'ODbL' }); fs.copyFileSync(`${dir}/${f}`, `${d}/${f}`);
  fs.writeFileSync(rep, JSON.stringify({ cc: 'ES', fichero: f, version: ver, bytes: pack.length, sha256: sha(pack), lugares: PLACES.length, datos: {} }));
  tool('mas.ts', '--cc', 'ES', '--base', `${d}/${base}`, '--nuevo', `${d}/${f}`, '--informe', rep, '--tope', '9');
  const i = JSON.parse(fs.readFileSync(rep, 'utf8')), more = fs.readFileSync(`${d}/${i.mas.fichero}`), whole = fs.readFileSync(`${d}/${base}`);
  return { informe: i, base: whole, mas: more, datos: release({ f: i.fichero, v: ver, size: i.bytes, sha256: i.sha256, n: PLACES.length, mas: { f: i.mas.fichero, size: i.mas.bytes, sha256: i.mas.sha256 } }, { [i.fichero]: whole, [i.mas.fichero]: more }) };
}
/** Con LUGARES_MAS=1, los recorridos leen España de las dos partes: tiene que dar lo mismo. */
export const lugares = process.env.LUGARES_MAS ? porCambios().datos : entero;
/** Restricciones de camión con el generador de verdad: lista de { at, tags, name } → ficheros de la Release de mapas. */
export function restricciones(list) {
  const src = `${dir}/lim.geojsonseq`, out = `${dir}/camion-es-prueba.atl`;
  fs.writeFileSync(src, list.map((x, i) => JSON.stringify({ type: 'Feature', id: `w${i + 1}`, properties: { highway: 'primary', ...x.tags }, geometry: x.line ? { type: 'LineString', coordinates: x.line } : { type: 'Point', coordinates: x.at } })).join('\n') + '\n');
  execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', new URL('../../../tools/mundo/limites.ts', import.meta.url).pathname, src, out, 'ES', ver, ver]);
  const j = JSON.parse(fs.readFileSync(out.replace(/\.atl$/, '.json')));
  return { 'camion-es-prueba.atl': fs.readFileSync(out), 'mapas.json': Buffer.from(JSON.stringify({ v: 2, generado: `${ver}T06:00Z`, redes: [], paises: [{ cc: 'ES', n: 'España', k: 'Europa', v: ver, t: 1e6, z: 1, b: [-9.5, 36, 3.4, 43.8], f: 'zonas-es.json', camion: j }] })) };
}
