// Actualizar de la 2.0.0-RC2 a la RC3 conserva casa, favoritos, recientes, ajustes, lo aprendido, la selección y la guía
// de «Qué ver», y las regiones descargadas. Mismo origen y mismo almacenamiento, como en Android al instalar encima.
// Uso: ATAJO_DIST_RC2=<carpeta www de la RC2> node test/e2e/upgrade-rc2.mjs   (git archive fe4a9f9 android/app/src/main/assets/www)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world, catalogEntry } from './world.mjs';

const OLD = process.env.ATAJO_DIST_RC2, NEW = process.env.ATAJO_DIST ?? path.resolve(import.meta.dirname, '../../dist');
if (!OLD || !fs.existsSync(path.join(OLD, 'index.html'))) { console.log('Falta ATAJO_DIST_RC2'); process.exit(2); }
const PORT = 40000 + (process.pid % 20000), b = await browser();
const c = await b.newContext({ viewport: { width: 393, height: 830 }, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
let off = false; await world(c, { mundo: true, offline: () => off });
const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
const region = catalogEntry ? { ...catalogEntry.manifest, disk: 400000 } : null;
await fakeAndroid(p, { at: [-3.7038, 40.4168], regions: { installed: region ? [region] : [] } });
const back = () => p.evaluate(() => window.__atajo('back')), get = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), k);
let fails = 0;
async function step(name, f) { const t = Date.now(); try { await f(); console.log('ok  ', name, ((Date.now() - t) / 1000).toFixed(1) + ' s'); } catch (e) { fails++; console.log('MAL ', name, '\n     ', e.message.split('\n').slice(0, 6).join('\n      ')); } }

let s = await serve(OLD, PORT);
await step('RC2: se usa la app y deja sus datos', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(600);
  await p.click('text=Añadir casa'); await p.fill('input[type=search]', 'calle de pelayo'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0'); await p.waitForSelector('text=Casa guardada');
  await p.click('.find-box'); await p.fill('input[type=search]', 'museo del ferrocarril'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0');
  await p.waitForSelector('[aria-label="Guardar en favoritos"]'); await p.click('[aria-label="Guardar en favoritos"]'); await p.waitForSelector('text=Guardado en favoritos'); await back(); await p.waitForTimeout(300); await back(); await p.waitForSelector('.find-box');
  // «Qué ver» de la RC2: tres sitios elegidos y la guía guardada
  await p.click('.sheet .grab'); await p.waitForTimeout(300); await p.click('text=Qué ver cerca'); await p.waitForSelector('.sight-card', { timeout: 20000 });
  for (let i = 0; i < 2; i++) await p.locator('.sight-row').nth(i).locator('.pick').click();
  await p.click('text=Guardar para usar sin conexión'); await p.waitForSelector('text=Guía guardada para usarla sin conexión'); await back(); await p.waitForTimeout(300);
  // Ajustes y lo aprendido, tal como los escribe la RC2
  await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('ajustes') ?? '{}'); Object.assign(a, { graphics: 'ahorro', theme: 'dark', fuel: 'diesel', consumption: 5.5, stopsFreq: 45, etaLearn: true, tolerance: 10 }); localStorage.setItem('ajustes', JSON.stringify(a)); localStorage.setItem('eta-modelo', JSON.stringify({ v: 1, cells: { 'car|urbana|mediodia': { f: 1.18, min: 0.7, obs: 3000 } }, trips: 5, err: { base: 0, learned: 0, n: 0 } })); });
  assert.equal((await get('explore-seleccion')).length, 2); assert.ok((await get('explore-guia')).list.length >= 2);
});
s.close();
s = await serve(NEW, PORT);
await step('RC3: arranca con casa, favorito, recientes y ajustes', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(900);
  assert.ok(await p.locator('.quick >> text=Casa').count(), 'no enseña la casa'); assert.ok(await p.locator('.quick >> text=Museo del Ferrocarril').count(), 'no enseña el favorito');
  const a = await get('ajustes'), v = await get('sitios'); assert.ok(v.recents.length >= 1);
  for (const [k, x] of Object.entries({ graphics: 'ahorro', theme: 'dark', fuel: 'diesel', consumption: 5.5, stopsFreq: 45, etaLearn: true, tolerance: 10 })) assert.equal(a[k], x, k);
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
});
await step('RC3: lo aprendido de Smart ETA sigue valiendo', async () => {
  await p.click('[aria-label=Ajustes]'); await p.locator('.page-body .row', { has: p.locator('.row-title:text-is("Navegación")') }).first().click(); await p.waitForSelector('text=5 viajes aprendidos'); await back(); await p.waitForTimeout(200); await back(); await p.waitForSelector('.find-box');
});
await step('RC3: la región descargada en la RC2 sigue instalada', async () => {
  if (!region) return;
  await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click(); await p.waitForSelector(`.page-body .row:has-text("${region.name}")`); await back(); await p.waitForTimeout(250);
});
await step('RC3: los sitios elegidos y la guía de la RC2 se abren sin conexión', async () => {
  assert.equal((await get('explore-seleccion')).length, 2);
  off = true; await p.evaluate(() => window.__atajo('net', { online: false, type: 'none' }));
  await p.click('.hero-sights'); await p.waitForSelector('text=/Sin conexión: guía guardada el/', { timeout: 20000 }); assert.ok(await p.locator('.xcard').count() >= 2);
  await p.waitForSelector('text=Itinerario (2)'); await p.click('.xtools >> text=Mis sitios'); await p.click('text=Guías (1)'); await p.waitForSelector('text=Guía guardada'); assert.equal(await get('explore-guia'), null, 'ya está en el almacén nuevo');
});
assert.deepEqual(errs, []);
await b.close(); s.close(); console.log(fails ? `${fails} fallos` : 'todo bien'); process.exit(fails ? 1 : 0);
