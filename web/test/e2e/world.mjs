// Mundo de pruebas: todos los servicios externos simulados y un Android de mentira.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { load, route } from '../data/router.mjs';
import * as feeds from '../unit/feeds.mjs';
import { mockTiles, DATA } from '../harness/serve.mjs';
const RAD = Math.PI / 180;
const dist = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) * 111195;
export const g = load(DATA);
export const pois = JSON.parse(fs.readFileSync(DATA + '/pois.json'));
const cams = JSON.parse(fs.readFileSync(DATA + '/cams.json'));
const plain = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const streets = new Map();
for (const e of g.edges) if (e.w.name && !streets.has(e.w.name)) streets.set(e.w.name, e.c[e.c.length >> 1]);
const nearEdge = (p) => { let b = null, bd = 1e9; const X = Math.floor(p[0] / g.C), Y = Math.floor(p[1] / g.C); for (let x = X - 1; x <= X + 1; x++) for (let y = Y - 1; y <= Y + 1; y++) for (const e of g.grid.get(x + ':' + y) ?? []) if (e.w.name && !e.ped) for (const c of e.c) { const d = dist(p, c); if (d < bd) { bd = d; b = e; } } return b; };
const along = (hw, n, ref) => g.edges.filter((e) => hw.test(e.w.hw) && (!ref || e.w.ref === ref)).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / n)) === 0).slice(0, n);
const pt = (c, km) => ({ lng: c[0], lat: c[1], km });
export function incidentsXml(extra = []) {
  const l = [];
  along(/^motorway$/, 5).forEach((e, i) => l.push({ start: '2026-12-16T08:12:22+01:00', cause: ['vehicleObstruction', 'accident', 'abnormalTraffic', 'roadMaintenance', 'poorEnvironment'][i], det: [['vehicleObstructionType', 'vehicleStuck'], null, ['abnormalTrafficType', 'queuingTraffic'], ['roadMaintenanceType', 'roadworks'], ['poorEnvironmentType', 'denseFog']][i], road: e.w.ref ?? 'M-40', at: pt(e.c[0], 10 + i), to: i === 2 || i === 3 ? pt(e.c.at(-1), 11 + i) : undefined, manage: i === 3 ? 'laneClosures' : undefined, dest: 'ZARAGOZA' }));
  along(/^primary$/, 6).forEach((e, i) => l.push({ start: '2026-12-15T08:12:22+01:00', cause: i % 2 ? 'roadMaintenance' : 'vehicleObstruction', det: i % 2 ? ['roadMaintenanceType', 'roadworks'] : ['vehicleObstructionType', 'vehicleStuck'], road: e.w.ref ?? 'N-320', at: pt(e.c[0], 3 + i) }));
  return feeds.incidents([...l, ...extra]);
}
const JPG = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=', 'base64');
const json = (r, j) => r.fulfill({ json: j, headers: { 'access-control-allow-origin': '*' } });
export const calls = [];
/** Región sin conexión de prueba (test/data/region.py): manifiesto y entrada del catálogo. */
export const REGION_DIR = DATA + '/region';
export const region = fs.existsSync(REGION_DIR + '/region.json') ? JSON.parse(fs.readFileSync(REGION_DIR + '/region.json')) : null;
export const catalogEntry = region && { id: region.id, name: region.name, kind: region.kind, version: region.version ?? '2026-12-01', bbox: region.bbox, base: `https://regiones.test/${region.id}/`, files: region.files, manifest: region };

/** Servidores a los que la app ha llamado sin que la prueba los imite: ninguna prueba sale a servicios reales. */
export const unmocked = new Set();
/** Tráfico de otras autoridades, con el formato real de cada una (muestras de tools/sondas). */
const TRAFFIC = {
  'api.euskadi.eus': () => ({ totalItems: 1, totalPages: 1, currentPage: 1, incidences: [] }),
  'tie.digitraffic.fi': () => ({ type: 'FeatureCollection', features: [] }),
  'api.tfl.gov.uk': () => [],
  'verkehr.autobahn.de': (u) => ({ [u.pathname.split('/').pop()]: [] }),
};

/** Catálogo mundial de prueba con el formato real (tools/mundo): dos países, uno por regiones y con red principal. */
const sha = 'a'.repeat(64), zona = (id, n, r, b, mb) => ({ id, n, r, b, p: [], v: '2026-12-22', f: `${id}-261222.atz`, files: { 'map.pmtiles': [0, mb * 7e5, sha], 'routing.bin.gz': [mb * 7e5, mb * 2.4e5, sha], 'search.json.gz': [mb * 9.4e5, mb * 6e4, sha] }, raw: mb * 2e6, c: { edges: 1000 } });
const BASE = 'https://github.com/TsCesar/Atajo/releases/download/mapas-europa/';
export const mundo = {
  'mapas.json': { v: 2, generado: '2026-12-23T12:00Z', redes: [], paises: [
    { cc: 'ES', n: 'España', k: 'Europa', v: '2026-12-22', t: 450e6, z: 4, b: [-9.5, 36, 3.4, 43.8], f: 'zonas-es-261222.json', red: true },
    { cc: 'PT', n: 'Portugal', k: 'Europa', v: '2026-12-22', t: 90e6, z: 1, b: [-9.6, 36.9, -6.1, 42.2], f: 'zonas-pt-261222.json' },
    { cc: 'MA', n: 'Marruecos', k: 'África', v: '2026-12-22', t: 60e6, z: 1, b: [-13.3, 27.6, -1, 35.95], f: 'zonas-ma-261222.json' }] },
  'zonas-es-261222.json': { v: 2, cc: 'ES', n: 'España', k: 'Europa', datos: '2026-12-22', t: 450e6, b: [-9.5, 36, 3.4, 43.8], base: BASE, zonas: [zona('es-leon', 'León', 'Castilla y León', [-7.1, 42, -4.7, 43.3], 80), zona('es-zamora', 'Zamora', 'Castilla y León', [-7, 41.1, -5.2, 42.2], 40), zona('es-madrid', 'Comunidad de Madrid', 'Comunidad de Madrid', [-4.6, 39.8, -3, 41.2], 200), zona('es-sevilla', 'Sevilla', 'Andalucía', [-6.6, 36.8, -4.6, 38.2], 100)], red: zona('es-red', 'Red principal de España', undefined, [-9.5, 36, 3.4, 43.8], 30) },
  'zonas-pt-261222.json': { v: 2, cc: 'PT', n: 'Portugal', k: 'Europa', datos: '2026-12-22', t: 90e6, b: [-9.6, 36.9, -6.1, 42.2], base: BASE, zonas: [zona('pt-portugal', 'Portugal', undefined, [-9.6, 36.9, -6.1, 42.2], 90)] },
};

export async function world(ctx, o = {}) {
  // La primera ruta registrada es la última que se prueba: aquí cae todo lo que nadie imita
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => { unmocked.add(new URL(r.request().url()).host); return r.abort(); });
  await mockTiles(ctx);
  // Los ficheros de las regiones descargadas los sirve el propio teléfono: funcionan sin conexión.
  // En el Android simulado los sirve MainActivity de verdad (o.localRegions === false)
  if (o.localRegions !== false) await ctx.route('**/regiones/*/*', (r) => {
    const m = /\/regiones\/([^/]+)\/([^/?]+)/.exec(new URL(r.request().url()).pathname);
    if (!m || !region || m[1] !== region.id) return r.fulfill({ status: 404 });
    const f = `${REGION_DIR}/${m[2]}`;
    if (fs.existsSync(f)) return r.fulfill({ body: fs.readFileSync(f) });
    if (fs.existsSync(f + '.gz')) return r.fulfill({ body: zlib.gunzipSync(fs.readFileSync(f + '.gz')) });
    return r.fulfill({ status: 404 });
  });
  const on = (u, f) => ctx.route(u, async (r) => { const url = new URL(r.request().url()); calls.push(url.host + url.pathname); if (o.offline?.()) return r.abort('internetdisconnected'); try { await f(r, url); } catch (e) { console.log('MOCK', url.href.slice(0, 120), e.message); await r.abort(); } });
  await on('https://valhalla1.openstreetmap.de/route**', (r, u) => { const j = route(g, JSON.parse(u.searchParams.get('json'))); return j.code === 'Ok' ? json(r, j) : r.fulfill({ status: 400, json: j }); });
  await on('https://valhalla1.openstreetmap.de/locate**', (r, u) => { const q = JSON.parse(u.searchParams.get('json')).locations[0], e = nearEdge([q.lon, q.lat]); return json(r, [{ edges: e ? [{ distance: 5, heading: q.heading, edge_info: { names: [e.w.ref, e.w.name].filter(Boolean), speed_limit: e.ms || 0 } }] : [] }]); });
  await on('https://routing.openstreetmap.de/**', (r) => r.abort());
  // Datos publicados: con `datos`, ficheros de verdad que se leen por rangos; con `mundo`, solo el catálogo de mapas
  await on('https://github.com/TsCesar/Atajo/releases/download/**', (r, u) => {
    const n = u.pathname.split('/').pop(), b = o.datos?.[n], m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range ?? '');
    if (b) return m ? r.fulfill({ status: 206, body: b.subarray(+m[1], m[2] ? +m[2] + 1 : undefined) }) : r.fulfill({ body: b });
    return o.mundo && mundo[n] ? json(r, mundo[n]) : r.fulfill({ status: 404, body: 'Not Found' });
  });
  await on('https://raw.githubusercontent.com/TsCesar/Atajo/**', (r, u) => (u.pathname.endsWith('/flags.json') ? json(r, o.flags ?? { v: 1, features: {} }) : json(r, { v: 1, regions: catalogEntry ? [catalogEntry] : [] })));
  await on('https://photon.komoot.io/**', (r, u) => {
    if (u.pathname.startsWith('/reverse')) return r.abort();
    const q = plain(u.searchParams.get('q')), w = q.split(/\s+/).filter((x) => x.length > 1), at = [+u.searchParams.get('lon') || -3.7, +u.searchParams.get('lat') || 40.4], ok = (n) => w.every((x) => plain(n).includes(x));
    const a = pois.filter((p) => ok(p.name)).map((p) => ({ geometry: { coordinates: [p.lon, p.lat] }, properties: { osm_type: p.type === 'node' ? 'N' : 'W', osm_id: p.id, osm_key: p.k, osm_value: p.v, name: p.name, street: p.street, housenumber: p.num, city: 'Madrid', state: 'Comunidad de Madrid', countrycode: 'ES' } }));
    const b = [...streets].filter(([n]) => ok(n)).map(([n, c], i) => ({ geometry: { coordinates: c }, properties: { osm_type: 'W', osm_id: 9e6 + i, osm_key: 'highway', osm_value: 'residential', type: 'street', name: n, city: 'Madrid', state: 'Comunidad de Madrid', countrycode: 'ES' } }));
    return json(r, { features: [...a, ...b].sort((x, y) => dist(at, x.geometry.coordinates) - dist(at, y.geometry.coordinates)).slice(0, 10) });
  });
  await on('https://www.cartociudad.es/**', (r) => json(r, []));
  await on('https://nominatim.openstreetmap.org/**', (r, u) => { if (!u.pathname.startsWith('/reverse')) return json(r, []); const p = [+u.searchParams.get('lon'), +u.searchParams.get('lat')], e = nearEdge(p); return json(r, { lat: p[1], lon: p[0], osm_type: 'way', osm_id: 1, category: 'building', type: 'yes', name: '', address: { road: e?.w.name ?? 'Calle', house_number: '14', city: 'Madrid', state: 'Comunidad de Madrid' } }); });
  await on(/\/interpreter/, (r) => {
    const q = decodeURIComponent((r.request().postData() ?? '').replace(/^data=/, ''));
    if (/speed_camera/.test(q)) { const m = /speed_camera\]\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/.exec(q).slice(1).map(Number); return json(r, { elements: cams.filter((c) => c.lat >= m[0] && c.lon >= m[1] && c.lat < m[2] && c.lon < m[3]).map((c) => ({ type: 'node', id: c.id, lat: c.lat, lon: c.lon, tags: { highway: 'speed_camera', ...(c.ms ? { maxspeed: c.ms } : {}) } })) }); }
    const name = /\[name="([^"]+)"\]/.exec(q)?.[1], ar = /around:(\d+),([-\d.,]+)\)/.exec(q);
    const vals = [...q.matchAll(/\[(amenity|shop|tourism)(?:=|~"\^\()([^\]")]+)/g)].flatMap((m) => m[2].split('|'));
    let pts = null, R = 1e9; if (ar) { R = +ar[1]; const n = ar[2].split(',').map(Number); pts = []; for (let i = 0; i < n.length; i += 2) pts.push([n[i + 1], n[i]]); }
    const bb = /\((-?[\d.]+),(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)\)/.exec(q)?.slice(1).map(Number);
    const hit = pois.filter((p) => (name ? p.name === name : vals.includes(p.v)) && (pts ? pts.some((c) => dist(c, [p.lon, p.lat]) < R) : !bb || (p.lat > bb[0] && p.lon > bb[1] && p.lat < bb[2] && p.lon < bb[3]))).slice(0, 80);
    return json(r, { elements: hit.map((p) => ({ type: p.type, id: p.id, ...(p.type === 'node' ? { lat: p.lat, lon: p.lon } : { center: { lat: p.lat, lon: p.lon } }), tags: { [p.k]: p.v, name: p.name, ...(p.street ? { 'addr:street': p.street, 'addr:housenumber': p.num ?? '2', 'addr:city': 'Madrid' } : {}), ...p.tags, ...(p.v === 'museum' ? { wikipedia: 'es:Museo del Prado' } : {}) } })) });
  });
  await on('https://nap.dgt.es/**', (r, u) => {
    const x = (b) => r.fulfill({ body: b, contentType: 'application/xml', headers: { 'access-control-allow-origin': '*' } });
    if (/sct/.test(u.pathname)) return x('<a/>');
    if (/radares/.test(u.pathname)) { const z = along(/^motorway$/, 3).map((e) => ({ at: pt(e.c[0]), to: pt(e.c.at(-1)), road: e.w.ref ?? 'M-40', km: 20, kmTo: 22, rel: 'positive' })); return x(feeds.radars(z, along(/^(primary|trunk)$/, 40).map((e, i) => ({ at: pt(e.c[0]), road: e.w.ref ?? 'N-320', km: i, rel: 'both' })))); }
    if (/camaras/.test(u.pathname)) return x(feeds.cameras(along(/^(motorway|trunk)$/, 25).map((e, i) => ({ at: pt(e.c[0], i), road: e.w.ref ?? 'M-40' }))));
    if (/datex2_v37/.test(u.pathname)) return x(incidentsXml(o.extra?.() ?? []));
  });
  for (const [h, f] of Object.entries(TRAFFIC)) await on(`https://${h}/**`, (r, u) => json(r, o.traffic?.[h]?.(u) ?? f(u)));
  await on('https://informo.madrid.es/**', (r) => r.fulfill({ body: o.traffic?.madrid?.() ?? '<Incidencias></Incidencias>', contentType: 'application/xml' }));
  await on('https://tipi.bison-fute.gouv.fr/**', (r) => r.fulfill({ body: o.traffic?.fr?.() ?? '<d2LogicalModel></d2LogicalModel>', contentType: 'application/xml' }));
  await on('https://opendata.ndw.nu/**', (r) => r.fulfill({ body: zlib.gzipSync(o.traffic?.nl?.() ?? '<messageContainer></messageContainer>'), contentType: 'application/xml' }));
  await on('https://etraffic.dgt.es/**', (r) => r.fulfill({ body: JPG, contentType: 'image/jpeg' }));
  await on(/minetur|serviciosmin/, (r) => json(r, { ListaEESSPrecio: pois.filter((p) => p.v === 'fuel').map((p, i) => ({ IDEESS: String(p.id), 'Rótulo': p.name.toUpperCase(), 'Dirección': (p.street ?? 'CARRETERA DE TOLEDO').toUpperCase() + ', ' + (i + 3), Municipio: 'Madrid', Localidad: 'MADRID', Horario: i % 3 ? 'L-D: 06:00-22:00' : 'L-D: 24H', Latitud: String(p.lat).replace('.', ','), 'Longitud (WGS84)': String(p.lon).replace('.', ','), 'Tipo Venta': 'P', 'Precio Gasolina 95 E5': (1.399 + (i * 37 % 23) / 100).toFixed(3).replace('.', ','), 'Precio Gasoleo A': (1.329 + (i * 31 % 21) / 100).toFixed(3).replace('.', ','), 'Precio Gasolina 98 E5': (1.569 + (i * 17 % 19) / 100).toFixed(3).replace('.', ',') })) }));
  await on('https://api.open-meteo.com/**', (r) => { const t = Math.floor(Date.now() / 36e5) * 3600; return json(r, { current: { temperature_2m: 8.8, weather_code: 2, is_day: 1 }, hourly: { time: Array.from({ length: 24 }, (_, i) => t + i * 3600), temperature_2m: Array(24).fill(9.4), weather_code: Array(24).fill(61), is_day: Array(24).fill(1) } }); });
  await on('https://es.wikipedia.org/**', (r) => json(r, { extract: 'El Museo del Prado, oficialmente Museo Nacional del Prado, es uno de los museos de arte más sobresalientes del mundo. Con sede en Madrid, está considerado la institución cultural más importante del país.', thumbnail: { source: 'https://etraffic.dgt.es/x.jpg' }, content_urls: { mobile: { page: 'https://es.wikipedia.org/wiki/Museo_del_Prado' } } }));
  // Las rutas registradas después mandan: estas van detrás de la genérica de Wikipedia
  // Qué ver cerca: artículos geolocalizados (los museos de los datos de prueba) e imágenes de Commons
  await on('https://es.wikipedia.org/w/api.php**', (r, u) => {
    const [lat, lon] = (u.searchParams.get('ggscoord') ?? '40.4168|-3.7038').split('|').map(Number), R = +(u.searchParams.get('ggsradius') ?? 8000);
    const near = pois.filter((p) => p.v === 'museum' && dist([lon, lat], [p.lon, p.lat]) < R).slice(0, 6);
    return json(r, { query: { pages: near.map((p, i) => ({ pageid: 1000 + i, title: p.name, coordinates: [{ lat: p.lat, lon: p.lon }], description: 'museo de Madrid', extract: `${p.name} es un museo. Tiene una colección importante. Abre casi todos los días.`, length: 60000 - i * 5000, ...(i === 0 ? { thumbnail: { source: 'https://upload.wikimedia.org/prueba.jpg' }, pageimage: 'Prueba.jpg' } : {}) })) } });
  });
  // Commons, con el formato de la API: una foto libre y otra «no comercial», que no se puede usar
  await on('https://commons.wikimedia.org/**', (r, u) => { const ph = (title, lic) => ({ title: `File:${title}`, imageinfo: [{ mime: 'image/jpeg', width: 1600, height: 1067, thumburl: 'https://upload.wikimedia.org/prueba.jpg', url: 'https://upload.wikimedia.org/prueba-grande.jpg', descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}`, extmetadata: { Artist: { value: '<a href="x">Ana Pérez</a>' }, LicenseShortName: { value: lic }, ObjectName: { value: 'Fachada' } } }] }); const t = (u.searchParams.get('titles') ?? '').split('|').filter(Boolean).map((x) => x.replace(/^File:/, '')); return json(r, { query: { pages: t.length ? t.map((x) => ph(x, 'CC BY-SA 4.0')) : [ph('Libre.jpg', 'CC BY-SA 4.0'), ph('Reservada.jpg', 'CC BY-NC 4.0')] } }); });
  await on('https://www.wikidata.org/**', (r) => json(r, { claims: {}, entities: {} }));
  await on('https://upload.wikimedia.org/**', (r) => r.fulfill({ body: JPG, contentType: 'image/jpeg' }));
}
/** Sustituye al puente nativo: mismas funciones y mismo camino para las respuestas HTTP. */
export async function fakeAndroid(page, o = {}) {
  const store = new Map();
  await page.exposeFunction('__store', (id, b) => void store.set(String(id), Buffer.from(b, 'base64')));
  await page.route('**/__res/*', (r) => { const id = r.request().url().split('/').pop(), b = store.get(id); store.delete(id); return b ? r.fulfill({ body: b }) : r.fulfill({ status: 404 }); });
  await page.addInitScript((o) => {
    const log = (window.__log = { said: [], nav: [], calls: [] }), ctl = new Map();
    window.AtajoNative = {
      info: () => JSON.stringify({ version: '1.0', sdk: 35, granted: o.granted !== false, insets: o.insets ?? { top: 30, right: 0, bottom: 18, left: 0 } }),
      ready() { log.calls.push('ready'); if (o.granted !== false) this.where(); }, requestLocation() { log.calls.push('loc'); this.where(); }, where() { if (o.at) setTimeout(() => window.__atajo('loc', { lat: o.at[1], lng: o.at[0], acc: 8, speed: 0, brg: -1, t: Date.now() }), 30); },
      location(m) { log.calls.push('mode:' + m); }, compass() {}, speak(t, f, c) { log.said.push((c ? `[${c}] ` : '') + t); }, hush() {}, voices: () => JSON.stringify([{ id: 'es-a', region: 'ES', net: false }, { id: 'es-b', region: 'ES', net: false }, { id: 'x', region: 'US', net: true }]), setVoice() {},
      navStart(j) { log.nav.push('start'); }, navUpdate(j) { const x = JSON.parse(j); log.last = x; log.nav.push(x.title); if (x.png) log.png = x.png; }, navStop() { log.nav.push('stop'); }, screenOn(b) { log.calls.push('screen:' + b); }, bars() {},
      http(id, method, url, headers, body, timeout) { const c = new AbortController(); ctl.set(id, c); const h = JSON.parse(headers), fin = h['X-Atajo-Final-Url']; delete h['X-Atajo-Final-Url']; delete h['Accept-Encoding']; fetch(url, { method, headers: h, body: body ?? undefined, signal: c.signal }).then(async (r) => { let b = new Uint8Array(await r.arrayBuffer()); if (fin) { const u = new TextEncoder().encode((r.url || url) + '\n'), x = new Uint8Array(u.length + b.length); x.set(u); x.set(b, u.length); b = x; } let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); await window.__store(id, btoa(s)); window.__atajo('http', { id, status: r.status }); }).catch(() => window.__atajo('http', { id, status: 0, error: 'offline' })); },
      httpCancel(id) { ctl.get(id)?.abort(); }, share(t, x) { log.shared = x; }, saveFile(name, mime, text) { log.file = { name, mime, text }; setTimeout(() => window.__atajo('saved', true), 10); }, openFile() { log.calls.push('openFile'); }, dial(n) { log.calls.push('dial:' + n); }, open(u) { log.calls.push('open:' + u); }, dictate(t) { log.calls.push('dictate:' + t); }, vibrate() {}, background() { log.calls.push('background'); },
    };
    if (o.store) for (const k in o.store) localStorage.setItem(k, JSON.stringify(o.store[k]));
    // Regiones sin conexión y descargas (Regions.java y Downloads.java), simuladas
    if (o.regions) {
      const R = (window.__regions = (o.regions.installed ?? []).map((r) => ({ ...r })));
      const jobs = new Map(), strip = ({ manifest, timer, ...x }) => x, emit = (j) => window.__atajo('download', strip(j));
      const tick = (j) => {
        clearInterval(j.timer);
        j.timer = setInterval(() => {
          if (j.state !== 'downloading') return clearInterval(j.timer);
          j.done = Math.min(j.total, j.done + j.total * (o.regions.step ?? 0.05));
          j.speed = 2500000;
          j.eta = Math.round((j.total - j.done) / j.speed);
          emit(j);
          if (j.done < j.total) return;
          clearInterval(j.timer);
          j.state = 'verifying';
          emit(j);
          setTimeout(() => { j.state = 'done'; R.push({ ...j.manifest, disk: j.total }); jobs.delete(j.id); emit(j); window.__atajo('regions', null); }, 150);
        }, 120);
      };
      Object.assign(window.AtajoNative, {
        regions: () => JSON.stringify(R),
        regionDelete(id) { const i = R.findIndex((r) => r.id === id); if (i < 0) return false; R.splice(i, 1); setTimeout(() => window.__atajo('regions', null)); return true; },
        storage: () => JSON.stringify({ free: 8e9, total: 32e9, regions: R.reduce((s, r) => s + (r.disk || 0), 0) }),
        download(json) {
          const q = JSON.parse(json);
          let j = jobs.get(q.id);
          if (!j) { j = { id: q.id, name: q.name, state: 'queued', done: 0, total: q.files.reduce((s, f) => s + f.size, 0), speed: 0, eta: -1, error: '', wifiOnly: !!q.wifiOnly, manifest: q.manifest }; jobs.set(q.id, j); log.calls.push('download:' + q.id); }
          j.state = 'downloading';
          emit(j);
          tick(j);
        },
        downloadPause(id) { const j = jobs.get(id); if (j) { j.state = 'paused'; j.speed = 0; emit(j); } },
        downloadCancel(id) { const j = jobs.get(id); if (j) { clearInterval(j.timer); j.state = 'cancelled'; jobs.delete(id); emit(j); } },
        downloads: () => JSON.stringify([...jobs.values()].map(strip)),
      });
    }
  }, o);
}
