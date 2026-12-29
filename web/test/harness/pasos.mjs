/**
 * Fotos de la aplicación haciendo unos pasos, para mirarla mientras se diseña. Con el mundo de mentira de las pruebas o con zonas de verdad.
 *   node test/harness/pasos.mjs <dist> <salida sin extensión> <ancho>x<alto>[@densidad] '<código con p (la página), foto(nombre) y w>' ['{"ajustes":{…},"zonas":"es-leon","at":[lng,lat],"zoom":15}']
 */
import { browser, serve } from './serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
import { lugares, restricciones } from '../data/lugares.mjs';
import { servir, zonas } from './zonas.mjs';
const [dist, out, size, code, extra = '{}'] = process.argv.slice(2), [, w, h, d = 2] = /^(\d+)x(\d+)(?:@([\d.]+))?$/.exec(size), x = JSON.parse(extra);
const s = await serve(dist), b = await browser(), c = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: +d, hasTouch: true, isMobile: true, locale: x.locale ?? 'es-ES', timezoneId: 'Europe/Madrid', reducedMotion: x.quieto ? 'reduce' : 'no-preference' });
await world(c, { datos: { ...lugares, ...(restricciones ?? {}) }, mundo: true, ...(x.world ?? {}) });
let installed = x.instaladas; if (x.zonas) { const z = zonas(x.zonas.split(',')); await servir(c, z); installed = z.list; }
const p = await c.newPage(), at = x.at ?? [-3.7035, 40.4168]; p.on('pageerror', (e) => console.log('ERROR', e.message.slice(0, 200)));
await fakeAndroid(p, { at, ...(installed ? { regions: { installed } } : {}), store: { ajustes: { theme: 'light', ...(x.ajustes ?? {}) }, ...(x.zoom ? { camara: { center: at, zoom: x.zoom } } : {}), ...(x.store ?? {}) }, ...(x.info ? { info: x.info } : {}) });
await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(1200);
const foto = async (n) => { await p.screenshot({ path: `${out}-${n}.png` }); };
try { await new Function('p', 'foto', 'w', `return (async () => {${code}})()`)(p, foto, (ms) => p.waitForTimeout(ms)); } catch (e) { console.log('MAL', String(e.message).slice(0, 400)); await foto('mal'); }
await b.close(); s.close(); process.exit(0);
