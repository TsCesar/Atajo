/**
 * Rutas sin conexión por todo el mundo, entre provincias, regiones y países, con los ficheros publicados y el código de la app. Baja solo
 * las calles de las zonas de cada parada y la red de carreteras que las une, que es lo que se descargaría una persona.
 *
 *   node --max-old-space-size=6000 --experimental-strip-types --no-warnings tools/informes/rutas_mundo.ts <mapas.json> <carpeta para lo bajado>
 *
 * Escribe la tabla. Una ruta está bien si tiene todas sus etapas, su distancia es creíble (entre la línea recta y 2,2 veces) y su velocidad
 * media también (de 25 a 125 km/h). No dice que la carretera esté abierta ni que se pueda cruzar la frontera.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { dist, type LngLat } from '../../web/src/util/geo.ts';

const [cat, dir] = process.argv.slice(2), M = JSON.parse(fs.readFileSync(cat, 'utf8')), BASE = 'https://github.com/TsCesar/Atajo/releases/download/mapas/';
fs.mkdirSync(dir, { recursive: true });
const curl = (u: string, f: string, range?: string) => execFileSync('curl', ['-sSfL', '--retry', '4', '--retry-delay', '3', ...(range ? ['-r', range] : []), '-o', f, u]);
const bufs = new Map<string, Buffer>();
(globalThis as any).fetch = async (u: string) => { const m = /regiones\/([^/]+)\/(.+)$/.exec(String(u)), z = m && bufs.get(`${m[1]}/${m[2]}`); return z ? new Response(z) : new Response('no', { status: 404 }); };
const R = await import('../../web/src/offline/regions.ts'), { zoneHas } = await import('../../web/src/offline/world.ts');

const det = new Map<string, any>();
function detail(cc: string) {
  if (!det.has(cc)) { const p = M.paises.find((x: any) => x.cc === cc), f = `${dir}/${p.f}`; if (!fs.existsSync(f)) curl(BASE + p.f, f); det.set(cc, JSON.parse(fs.readFileSync(f, 'utf8'))); }
  return det.get(cc);
}
/** Las calles de una zona o una red: solo esa parte del fichero publicado, comprobada con su huella. */
function graph(z: any, base: string): Buffer {
  const [off, len, sha] = z.files['routing.bin.gz'], f = `${dir}/${z.id}-${z.v}-routing.gz`, ok = () => fs.existsSync(f) && createHash('sha256').update(fs.readFileSync(f)).digest('hex') === sha;
  if (!ok()) curl(base + z.f, f, `${off}-${off + len - 1}`);
  if (!ok()) throw new Error(`${z.id}: no cuadra con su huella`);
  return zlib.gunzipSync(fs.readFileSync(f));
}
type Stop = [string, string, number, number];
const ROUTES: [string, Stop[], string[]?][] = [
  ['Entre provincias', [['León', 'ES', -5.5671, 42.5987], ['Oviedo', 'ES', -5.8448, 43.3603]]],
  ['Entre comunidades', [['Sevilla', 'ES', -5.9845, 37.3891], ['Valencia', 'ES', -0.3763, 39.4699], ['Barcelona', 'ES', 2.1734, 41.3851]]],
  ['España y Portugal', [['León', 'ES', -5.5671, 42.5987], ['Oporto', 'PT', -8.611, 41.1496], ['Lisboa', 'PT', -9.1393, 38.7223]]],
  ['Europa occidental', [['Madrid', 'ES', -3.7038, 40.4168], ['París', 'FR', 2.3522, 48.8566], ['Ámsterdam', 'NL', 4.9, 52.373]]],
  ['Bálticos y Polonia', [['Tallin', 'EE', 24.7536, 59.437], ['Riga', 'LV', 24.1052, 56.9496], ['Varsovia', 'PL', 21.0122, 52.2297]]],
  ['Balcanes', [['Estambul', 'TR', 28.9497, 41.0151], ['Sofía', 'BG', 23.3219, 42.6977], ['Belgrado', 'RS', 20.4569, 44.8125]]],
  ['Reino Unido', [['Londres', 'GB', -0.1276, 51.5072], ['Edimburgo', 'GB', -3.1883, 55.9533]]],
  ['Marruecos', [['Tánger', 'MA', -5.8126, 35.7673], ['Casablanca', 'MA', -7.5898, 33.5731], ['Marrakech', 'MA', -7.9811, 31.6295]]],
  ['África oriental', [['Nairobi', 'KE', 36.8219, -1.2921], ['Kampala', 'UG', 32.5825, 0.3476], ['Kigali', 'RW', 30.0619, -1.9441]]],
  ['África austral', [['Johannesburgo', 'ZA', 28.0473, -26.2041], ['Maputo', 'MZ', 32.5732, -25.9692]]],
  ['África occidental', [['Acra', 'GH', -0.187, 5.6037], ['Lomé', 'TG', 1.2123, 6.1375], ['Cotonú', 'BJ', 2.4183, 6.3654]]],
  ['Egipto', [['El Cairo', 'EG', 31.2357, 30.0444], ['Luxor', 'EG', 32.6421, 25.6872]]],
  ['Golfo Pérsico', [['Riad', 'SA', 46.6753, 24.7136], ['Dubái', 'AE', 55.2708, 25.2048]]],
  ['India y Nepal', [['Nueva Delhi', 'IN', 77.209, 28.6139], ['Katmandú', 'NP', 85.324, 27.7172]]],
  ['Asia central', [['Almaty', 'KZ', 76.8897, 43.2389], ['Biskek', 'KG', 74.5698, 42.8746], ['Taskent', 'UZ', 69.2401, 41.2995]]],
  ['Cáucaso', [['Tiflis', 'GE', 44.8271, 41.7151], ['Ereván', 'AM', 44.5136, 40.1777]]],
  ['Sudeste asiático', [['Bangkok', 'TH', 100.5018, 13.7563], ['Vientián', 'LA', 102.6, 17.9757]]],
  ['Vietnam y Camboya', [['Ciudad Ho Chi Minh', 'VN', 106.6297, 10.8231], ['Nom Pen', 'KH', 104.9282, 11.5564]]],
  ['China', [['Pekín', 'CN', 116.4074, 39.9042], ['Xi’an', 'CN', 108.9398, 34.3416]]],
  ['Japón', [['Tokio', 'JP', 139.6917, 35.6895], ['Osaka', 'JP', 135.5023, 34.6937]]],
  ['Australia', [['Sídney', 'AU', 151.2093, -33.8688], ['Melbourne', 'AU', 144.9631, -37.8136]]],
  ['América Central', [['San José', 'CR', -84.0907, 9.9281], ['Managua', 'NI', -86.2504, 12.1364], ['San Salvador', 'SV', -89.2182, 13.6929]], ['HN']],
  ['Cono Sur', [['Buenos Aires', 'AR', -58.3816, -34.6037], ['Santiago', 'CL', -70.6693, -33.4489]]],
  ['Andes', [['Bogotá', 'CO', -74.0721, 4.711], ['Quito', 'EC', -78.4678, -0.1807]]],
  ['Brasil', [['Río de Janeiro', 'BR', -43.1729, -22.9068], ['São Paulo', 'BR', -46.6333, -23.5505]]],
  ['Estados Unidos y Canadá', [['Nueva York', 'US', -74.006, 40.7128], ['Toronto', 'CA', -79.3832, 43.6532]]],
  ['Estados Unidos', [['Los Ángeles', 'US', -118.2437, 34.0522], ['Las Vegas', 'US', -115.1398, 36.1699]]],
];
const n = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'), rows: string[] = []; let bad = 0;
for (const [que, stops, por = []] of ROUTES) {
  const name = stops.map((s) => s[0]).join(' – '); bufs.clear(); R.unload();
  try {
    const man: any[] = [], add = (z: any, kind: string, cc: string) => { if (man.some((x) => x.id === z.id)) return; bufs.set(`${z.id}/routing.bin`, graph(z, cc ? detail(cc).base : z.base)); man.push({ format: 1, id: z.id, name: z.n, kind, cc, bbox: z.b, version: z.v, outline: z.p, modes: ['car', 'moto', 'bike', 'foot'], files: { 'routing.bin.gz': { size: 1, sha256: '' } }, ...(z.ccs ? { ccs: z.ccs } : {}) }); };
    for (const [s, cc, x, y] of stops) { const z = detail(cc).zonas.find((q: any) => zoneHas(q, [x, y])); if (!z) throw new Error(`${s}: ninguna zona la contiene`); add(z, 'zona', cc); }
    const ccs = [...new Set([...stops.map((s) => s[1]), ...por])];
    if (ccs.length === 1 && detail(ccs[0]).red) add(detail(ccs[0]).red, 'red', ccs[0]);
    if (ccs.length > 1) { const r = M.redes.filter((q: any) => ccs.every((c) => q.ccs.includes(c))).sort((a: any, b: any) => a.raw - b.raw)[0]; if (!r) throw new Error('ninguna red une estos países'); add(r, 'red', ''); }
    R.setWebRegions(man); await new Promise((ok) => setTimeout(ok, 30));
    const pts = stops.map((s): LngLat => [s[2], s[3]]), t0 = performance.now(), j: any = await R.offlineRoute({ stops: pts, mode: 'car', avoid: { tolls: false, motorways: false, ferries: false, unpaved: false } } as any), ms = performance.now() - t0, r = j?.routes?.[0];
    if (!r) throw new Error('sin ruta');
    const km = r.distance / 1000, h = r.duration / 3600, line = pts.slice(1).reduce((s, p, i) => s + dist(pts[i], p), 0) / 1000, mb = [...man].reduce((s, z) => s + fs.statSync(`${dir}/${z.id}-${z.version}-routing.gz`).size, 0) / 1e6;
    const ok = r.legs.length === stops.length - 1 && km > line && km < line * 2.2 && km / h > 25 && km / h < 125; if (!ok) bad++;
    rows.push(`| ${que} | ${name} | ${n(km)} km | ${Math.floor(h)} h ${Math.round((h % 1) * 60)} min | ${n(line)} km | ${(ms / 1000).toFixed(1).replace('.', ',')} s | ${n(mb)} MB | ${ok ? 'Bien' : '**No es creíble**'} |`);
  } catch (e) { bad++; rows.push(`| ${que} | ${name} | — | — | — | — | — | **Falla**: ${(e as Error).message} |`); }
  console.error(rows.at(-1));
}
console.log(`\n## Rutas sin conexión por el mundo

Calles de la salida y de la llegada, y la red de carreteras entre medias: lo que se descargaría una persona. ${bad ? `**${bad} de ${ROUTES.length} no salen bien** y se dice cuáles.` : `Las ${ROUTES.length} salen bien.`} El tiempo de cálculo es en el ordenador
de pruebas. No dice que la carretera esté abierta ni que se pueda cruzar la frontera.

| Dónde | Ruta | Distancia | Tiempo al volante | En línea recta | Cálculo | Rutas que se bajan | |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
${rows.join('\n')}`);
process.exit(0);
