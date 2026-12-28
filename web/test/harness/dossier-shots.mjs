// Capturas de la app para el dossier: teléfono de 393×830 dp a densidad 2,75, datos de prueba y servicios simulados.
//   node test/harness/dossier-shots.mjs <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from './serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';

const out = path.resolve(process.argv[2] ?? 'shots');
fs.mkdirSync(out, { recursive: true });
const s = await serve(process.env.ATAJO_DIST ?? path.resolve('dist')), b = await browser();
const link = (p, u) => p.evaluate((u) => window.__atajo('link', u), u);

async function phone(o = {}) {
  const c = await b.newContext({ viewport: { width: o.w ?? 393, height: o.h ?? 830 }, deviceScaleFactor: o.dpr ?? 2.75, hasTouch: true, isMobile: !o.w || o.w < 600, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c);
  // Foto de relleno rotulada «Imagen de prueba» en lugar del píxel blanco de las pruebas
  if (process.env.ATAJO_PHOTO) await c.route('https://upload.wikimedia.org/**', (r) => r.fulfill({ path: process.env.ATAJO_PHOTO, contentType: 'image/jpeg' }));
  const p = await c.newPage();
  if (o.clock) await p.clock.install({ time: o.clock });
  await fakeAndroid(p, { ...(o.android ?? {}), at: [-3.7038, 40.4168], insets: { top: 30, right: 0, bottom: 18, left: 0 }, store: { ...(o.store ?? {}), ajustes: { theme: o.theme ?? 'light', ...(o.ajustes ?? {}) }, camara: { center: [-3.7038, 40.4168], zoom: 15.4 }, sitios: { home: { id: 'h', name: 'Casa', at: [-3.6907, 40.4235] }, work: null, favs: [{ id: 'f', name: 'Museo de la Ciudad', at: [-3.734841, 40.40329] }], recents: [], parked: null } } });
  await p.goto(s.url);
  await p.waitForSelector('.find-box');
  await p.waitForTimeout(o.wait ?? 2500);
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(out, `${n}.png`) });

// 1 · Inicio
let p = await phone();
await p.click('.sheet .grab'); await p.waitForTimeout(600); await shot(p, '01-inicio');
// 2 · Qué ver cerca y ficha
await p.click('text=Qué ver cerca'); await p.waitForSelector('.sight-card'); await p.waitForTimeout(800); await shot(p, '02-que-ver');
await p.click('.sight-card >> nth=0'); await p.waitForSelector('text=Foto:'); await p.waitForTimeout(800); await shot(p, '03-ficha-sitio');
await p.context().close();
// 3 · Planificador
p = await phone();
await link(p, 'geo:40.4235,-3.6907'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.waitForTimeout(1500); await shot(p, '04-rutas');
// 4 · Navegación
await p.click('text=Simular'); await p.waitForSelector('.sign'); await p.waitForTimeout(6000); await shot(p, '05-navegacion');
await p.context().close();
// 5 · Parada inteligente (reloj adelantado 1 h 40 min)
p = await phone({ clock: new Date('2026-12-22T11:00:00+01:00'), ajustes: { stopsFreq: 30 } });
await link(p, 'geo:40.386611,-3.817744'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 30000 });
await p.click('text=Simular'); await p.waitForSelector('.sign'); await p.waitForTimeout(4000);
await p.click('.sim >> text=×4'); await p.clock.fastForward('01:40:00');
for (let i = 0; i < 12 && !(await p.locator('.prompt.stop').count()); i++) { await p.waitForTimeout(1500); await p.clock.fastForward(21000); }
await p.waitForSelector('.prompt.stop', { timeout: 5000 }); await p.waitForTimeout(600); await shot(p, '06-parada-inteligente');
await p.context().close();
// 6 · Ajustes: gráficos y privacidad
p = await phone();
await p.click('[aria-label=Ajustes]'); await p.locator('text=Gráficos del mapa').scrollIntoViewIfNeeded(); await p.waitForTimeout(500); await shot(p, '07-graficos');
await p.locator('text=Recomendaciones inteligentes').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); await shot(p, '08-recomendaciones');
await p.click('text=Privacidad y datos >> nth=1'); await p.waitForTimeout(600); await shot(p, '09-privacidad');
await p.context().close();
// 7 · Noche y tablet en horizontal
p = await phone({ theme: 'dark' });
await link(p, 'geo:40.4235,-3.6907'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Simular'); await p.waitForSelector('.sign'); await p.waitForTimeout(6000); await shot(p, '10-noche');
await p.context().close();
p = await phone({ w: 1280, h: 800, dpr: 1.5 });
await p.click('.sheet .grab'); await p.waitForTimeout(400); await p.click('.cats button >> nth=0'); await p.waitForSelector('.sheet.side .row .price'); await p.waitForTimeout(1500); await shot(p, '11-tablet');
await p.context().close();
// 8 · RC1: mapas sin conexión, filtros y llegada según tus viajes
p = await phone({ android: { regions: { installed: [] } } });
await p.evaluate(() => [...document.querySelectorAll('.sheet-body .row')].find((r) => r.textContent.includes('Mapas sin conexión'))?.click());
await p.waitForSelector('text=Lo que se ve en el mapa'); await p.fill('.search-field input', 'madrid'); await p.waitForTimeout(800); await shot(p, '12-sin-conexion');
await p.context().close();
p = await phone({ clock: new Date('2026-12-22T23:30:00+01:00') });
await p.click('.sheet .grab'); await p.waitForTimeout(300); await p.click('.cats >> text=Gasolineras'); await p.waitForSelector('.row .price', { timeout: 15000 });
await p.click('[aria-label^=Filtros]'); await p.waitForTimeout(500); await shot(p, '13-filtros');
await p.context().close();
{
  const t0 = new Date('2026-12-20T10:00:00+01:00').getTime(), trip = (i, base, learned, real, personal) => ({ t: t0 + i * 3600e3 * 26, mode: 'car', km: 18 + i * 3, base, learned, real, personal, longStops: i === 4 ? 1 : 0, longStopS: i === 4 ? 900 : 0 });
  const cells = { 'car|urbana|mediodia': { f: 1.18, min: 0.7, obs: 3000 }, 'car|autovia|mediodia': { f: 0.95, min: 0.8, obs: 5000 }, 'car|urbana|tarde': { f: 1.31, min: 0.7, obs: 2400 }, 'car|carretera|manana': { f: 1.04, min: 0.75, obs: 1900 } };
  p = await phone({ ajustes: { etaLearn: true }, store: { 'eta-modelo': { v: 1, cells, trips: 5, err: { base: 0, learned: 0, n: 0 } }, 'eta-viajes': [trip(0, 1200, 1200, 1500, false), trip(1, 1200, 1200, 1400, false), trip(2, 1200, 1200, 1380, false), trip(3, 1200, 1390, 1420, true), trip(4, 1000, 1150, 1180, true)] } });
  await p.click('[aria-label=Ajustes]'); await p.click('.row >> text=Privacidad y datos'); await p.click('text=Cómo aciertan las llegadas'); await p.waitForSelector('.viz svg'); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('h3.sec:nth-of-type(2)')?.scrollIntoView()); await p.waitForTimeout(300); await shot(p, '14-llegada');
  await p.context().close();
}
await b.close(); s.close();
console.log('capturas en', out);
