// Catálogo de zonas de España para el gestor de mapas sin conexión: comunidades, provincias y municipios
// con su recuadro, a partir de es-atlas (© Instituto Geográfico Nacional, CC BY 4.0) -> public/regiones-es.json
//   node tools/regiones-es.mjs
import fs from 'node:fs';
import { feature } from 'topojson-client';

const t = JSON.parse(fs.readFileSync(new URL('../node_modules/es-atlas/es/municipalities.json', import.meta.url)));
const r3 = (x) => Math.round(x * 1000) / 1000;
function bbox(geom) {
  let w = 180, s = 90, e = -180, n = -90;
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      w = Math.min(w, c[0]); e = Math.max(e, c[0]); s = Math.min(s, c[1]); n = Math.max(n, c[1]);
    } else c.forEach(walk);
  };
  walk(geom.coordinates);
  // Un poco de margen: las carreteras de acceso
  return [r3(w - 0.005), r3(s - 0.004), r3(e + 0.005), r3(n + 0.004)];
}
const list = (name) => feature(t, t.objects[name]).features.filter((f) => f.geometry).map((f) => ({ id: f.id, name: f.properties.name, box: bbox(f.geometry) }));
const ccaa = list('autonomous_regions'), prov = list('provinces'), mun = list('municipalities');
// Provincia de cada municipio por su código INE; comunidad de cada provincia por contención del centro
const inBox = (b, p) => p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
const center = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
const provCcaa = Object.fromEntries(prov.map((p) => [p.id, ccaa.filter((c) => inBox(c.box, center(p.box))).sort((a, b) => (a.box[2] - a.box[0]) * (a.box[3] - a.box[1]) - (b.box[2] - b.box[0]) * (b.box[3] - b.box[1]))[0]?.id ?? '']));
const out = {
  fuente: 'es-atlas 0.6 (© Instituto Geográfico Nacional, CC BY 4.0)',
  comunidades: ccaa.map((c) => [c.id, c.name, ...c.box]),
  provincias: prov.map((p) => [p.id, p.name, provCcaa[p.id], ...p.box]),
  municipios: mun.map((m) => [m.id, m.name, ...m.box]),
};
fs.writeFileSync(new URL('../public/regiones-es.json', import.meta.url), JSON.stringify(out));
console.log(`${ccaa.length} comunidades, ${prov.length} provincias, ${mun.length} municipios`);
