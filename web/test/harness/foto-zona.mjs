// Foto del mapa con datos publicados de verdad. node foto-zona.mjs <dist> <salida.png> <zona,...> <lng,lat> <zoom> [ancho alto densidad] [ajustes json]
import { browser, serve } from './serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
import { servir, zonas } from './zonas.mjs';
const [dist, out, ids, en, zoom, w = 393, h = 830, dpr = 2.75, aj = '{}'] = process.argv.slice(2);
const s = await serve(dist), b = await browser(), c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dpr, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
await world(c); const z = zonas(ids.split(',')); await servir(c, z);
const p = await c.newPage(), at = en.split(',').map(Number);
await fakeAndroid(p, { at, regions: { installed: z.list }, store: { ajustes: { theme: 'light', ...JSON.parse(aj) }, camara: { center: at, zoom: +zoom } } });
await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForFunction(() => window.__mapa ? __mapa.map.areTilesLoaded() : true, null, { timeout: 60000 }); await p.waitForTimeout(3500);
await p.screenshot({ path: out }); await b.close(); s.close();
