// Actualizar de la 2.0.0-RC1 a la RC2 conserva casa, favoritos, recientes, ajustes (también el perfil
// gráfico, que ahora se llama «Máxima fluidez») y las regiones descargadas. Mismo origen y mismo
// almacenamiento, como en Android al instalar encima.
// Uso: ATAJO_DIST_RC1=<carpeta www de la RC1> node test/e2e/upgrade-rc1.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world, catalogEntry } from './world.mjs';

const OLD = process.env.ATAJO_DIST_RC1, NEW = path.resolve(import.meta.dirname, '../../dist');
if (!OLD || !fs.existsSync(path.join(OLD, 'index.html'))) { console.log('Falta ATAJO_DIST_RC1'); process.exit(2); }
const PORT = 40000 + (process.pid % 20000);
const b = await browser();
const c = await b.newContext({ viewport: { width: 393, height: 830 }, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
await world(c);
const p = await c.newPage();
const region = catalogEntry ? { ...catalogEntry.manifest, disk: 400000 } : null;
await fakeAndroid(p, { at: [-3.7038, 40.4168], regions: { installed: region ? [region] : [] } });
const back = () => p.evaluate(() => window.__atajo('back'));
let fails = 0;
async function step(name, f) {
  const t = Date.now();
  try { await f(); console.log('ok  ', name, ((Date.now() - t) / 1000).toFixed(1) + ' s'); }
  catch (e) { fails++; console.log('MAL ', name, '\n     ', e.message.split('\n').slice(0, 6).join('\n      ')); }
}

let s = await serve(OLD, PORT);
await step('RC1 guarda casa, favorito, reciente y ajustes', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(600);
  await p.click('text=Añadir casa'); await p.fill('input[type=search]', 'calle de pelayo'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0'); await p.waitForSelector('text=Casa guardada');
  await p.click('.find-box'); await p.fill('input[type=search]', 'museo del ferrocarril'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0');
  await p.waitForSelector('[aria-label="Guardar en favoritos"]'); await p.click('[aria-label="Guardar en favoritos"]'); await p.waitForSelector('text=Guardado en favoritos');
  await back(); await p.waitForTimeout(300); await back(); await p.waitForSelector('.find-box');
  // Perfil gráfico «Rendimiento» de la RC1 (mismo fichero de ajustes que escribe la app)
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('ajustes') ?? '{}'); a.graphics = 'rendimiento'; a.theme = 'dark'; localStorage.setItem('ajustes', JSON.stringify(a)); });
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('sitios') ?? '{}'));
  assert.ok(saved.home); assert.equal(saved.favs?.length, 1); assert.ok(saved.recents?.length >= 1);
});
s.close();

s = await serve(NEW, PORT);
await step('la versión nueva arranca con todo lo de la RC1', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(800);
  assert.ok(await p.locator('.quick >> text=Casa').count(), 'no enseña la casa');
  assert.ok(await p.locator('.quick >> text=Museo del Ferrocarril').count(), 'no enseña el favorito');
  const a = await p.evaluate(() => JSON.parse(localStorage.getItem('ajustes') ?? '{}'));
  assert.equal(a.graphics, 'rendimiento'); assert.equal(a.theme, 'dark');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
});
await step('la versión nueva enseña el perfil gráfico elegido y conserva la región descargada', async () => {
  await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head');
  await p.locator('.page-body .row', { has: p.locator('.row-title:text-is("Almacenamiento y rendimiento")') }).first().click();
  assert.equal(await p.getAttribute('[role=radiogroup][aria-label="Gráficos del mapa"] >> [role=radio]:has-text("Máxima fluidez")', 'aria-checked'), 'true');
  await back(); await p.waitForTimeout(300);
  if (region) {
    await p.locator('.page-body .row', { has: p.locator('.row-title:text-is("Mapas y descargas")') }).first().click(); await p.click('.row >> text=Mapas sin conexión');
    await p.waitForSelector(`.page-body .row:has-text("${region.name}")`);
  }
});
await b.close(); s.close();
console.log(fails ? `${fails} fallos` : 'todo bien');
process.exit(fails ? 1 : 0);
