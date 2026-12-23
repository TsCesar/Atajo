// Comunidades y provincias de España para generar las regiones sin conexión: escribe
//   <salida>/espana.json          comunidades, provincias, recuadros y extracto de Geofabrik de cada comunidad
//   <salida>/poligonos/<id>.json  contorno de cada provincia y comunidad (GeoJSON, sin márgenes)
// Los contornos salen de web/src/api/spain.gen.ts (es-atlas, © IGN, CC BY 4.0), ya simplificados; el
// flujo de Actions les añade un margen antes de recortar (ver .github/workflows/regiones-espana.yml).
//
//   node --experimental-strip-types tools/regiones/espana.mjs salida
import fs from 'node:fs';
import path from 'node:path';
import { ARCS, PROVINCES } from '../../web/src/api/spain.gen.ts';
import { decodePolyline } from '../../web/src/util/geo.ts';

const out = process.argv[2] ?? 'out';
// INE → [identificador, nombre]
const PROV = {
  '01': ['alava', 'Álava'], '02': ['albacete', 'Albacete'], '03': ['alicante', 'Alicante'], '04': ['almeria', 'Almería'], '05': ['avila', 'Ávila'],
  '06': ['badajoz', 'Badajoz'], '07': ['baleares', 'Illes Balears'], '08': ['barcelona', 'Barcelona'], '09': ['burgos', 'Burgos'], '10': ['caceres', 'Cáceres'],
  '11': ['cadiz', 'Cádiz'], '12': ['castellon', 'Castellón'], '13': ['ciudad-real', 'Ciudad Real'], '14': ['cordoba', 'Córdoba'], '15': ['a-coruna', 'A Coruña'],
  '16': ['cuenca', 'Cuenca'], '17': ['girona', 'Girona'], '18': ['granada', 'Granada'], '19': ['guadalajara', 'Guadalajara'], '20': ['gipuzkoa', 'Gipuzkoa'],
  '21': ['huelva', 'Huelva'], '22': ['huesca', 'Huesca'], '23': ['jaen', 'Jaén'], '24': ['leon', 'León'], '25': ['lleida', 'Lleida'],
  '26': ['la-rioja', 'La Rioja'], '27': ['lugo', 'Lugo'], '28': ['madrid', 'Madrid'], '29': ['malaga', 'Málaga'], '30': ['murcia', 'Murcia'],
  '31': ['navarra', 'Navarra'], '32': ['ourense', 'Ourense'], '33': ['asturias', 'Asturias'], '34': ['palencia', 'Palencia'], '35': ['las-palmas', 'Las Palmas'],
  '36': ['pontevedra', 'Pontevedra'], '37': ['salamanca', 'Salamanca'], '38': ['santa-cruz-de-tenerife', 'Santa Cruz de Tenerife'], '39': ['cantabria', 'Cantabria'], '40': ['segovia', 'Segovia'],
  '41': ['sevilla', 'Sevilla'], '42': ['soria', 'Soria'], '43': ['tarragona', 'Tarragona'], '44': ['teruel', 'Teruel'], '45': ['toledo', 'Toledo'],
  '46': ['valencia', 'Valencia'], '47': ['valladolid', 'Valladolid'], '48': ['bizkaia', 'Bizkaia'], '49': ['zamora', 'Zamora'], '50': ['zaragoza', 'Zaragoza'],
  '51': ['ceuta', 'Ceuta'], '52': ['melilla', 'Melilla'],
};
// Comunidad → [nombre, extracto de Geofabrik, provincias INE]
const COM = {
  andalucia: ['Andalucía', 'europe/spain/andalucia', ['04', '11', '14', '18', '21', '23', '29', '41']],
  aragon: ['Aragón', 'europe/spain/aragon', ['22', '44', '50']],
  asturias: ['Asturias', 'europe/spain/asturias', ['33']],
  'illes-balears': ['Illes Balears', 'europe/spain/islas-baleares', ['07']],
  canarias: ['Canarias', 'africa/canary-islands', ['35', '38']],
  cantabria: ['Cantabria', 'europe/spain/cantabria', ['39']],
  'castilla-y-leon': ['Castilla y León', 'europe/spain/castilla-y-leon', ['05', '09', '24', '34', '37', '40', '42', '47', '49']],
  'castilla-la-mancha': ['Castilla-La Mancha', 'europe/spain/castilla-la-mancha', ['02', '13', '16', '19', '45']],
  cataluna: ['Cataluña', 'europe/spain/cataluna', ['08', '17', '25', '43']],
  'comunitat-valenciana': ['Comunitat Valenciana', 'europe/spain/valencia', ['03', '12', '46']],
  extremadura: ['Extremadura', 'europe/spain/extremadura', ['06', '10']],
  galicia: ['Galicia', 'europe/spain/galicia', ['15', '27', '32', '36']],
  'comunidad-de-madrid': ['Comunidad de Madrid', 'europe/spain/madrid', ['28']],
  'region-de-murcia': ['Región de Murcia', 'europe/spain/murcia', ['30']],
  navarra: ['Navarra', 'europe/spain/navarra', ['31']],
  'pais-vasco': ['País Vasco', 'europe/spain/pais-vasco', ['01', '20', '48']],
  'la-rioja-comunidad': ['La Rioja', 'europe/spain/la-rioja', ['26']],
  ceuta: ['Ceuta', 'europe/spain/ceuta', ['51']],
  melilla: ['Melilla', 'europe/spain/melilla', ['52']],
};

const arcs = ARCS.map((a) => decodePolyline(a, 3));
const rings = new Map(PROVINCES.map(([id, , rs]) => [id, rs.map((r) => r.flatMap((i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i])))]));
const bbox = (pts) => pts.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]).map((v) => +v.toFixed(5));
const closed = (r) => (r.length && (r[0][0] !== r.at(-1)[0] || r[0][1] !== r.at(-1)[1]) ? [...r, r[0]] : r);
const geo = (rs) => ({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: rs.map((r) => [closed(r)]) } }] });

fs.mkdirSync(path.join(out, 'poligonos'), { recursive: true });
const list = [];
for (const [cid, [name, extract, ines]] of Object.entries(COM)) {
  const provs = [];
  const all = [];
  for (const ine of ines) {
    const rs = rings.get(ine);
    if (!rs) throw new Error(`Falta la provincia ${ine}`);
    const [pid, pname] = PROV[ine];
    fs.writeFileSync(path.join(out, 'poligonos', `${pid}.json`), JSON.stringify(geo(rs)));
    provs.push({ id: pid, ine, nombre: pname, bbox: bbox(rs.flat()) });
    all.push(...rs);
  }
  fs.writeFileSync(path.join(out, 'poligonos', `${cid}.json`), JSON.stringify(geo(all)));
  list.push({ id: cid, nombre: name, extracto: extract, bbox: bbox(all.flat()), provincias: provs });
}
fs.writeFileSync(path.join(out, 'espana.json'), JSON.stringify({ v: 1, comunidades: list }, null, 1));
console.log(`${list.length} comunidades, ${list.reduce((s, c) => s + c.provincias.length, 0)} provincias → ${out}`);
