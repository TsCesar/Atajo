// Actualizar de la 2.0.0-RC3 a la RC4 conserva casa, favoritos, recientes, ajustes, vehículos con su jornada, viajes planificados,
// guías, lo aprendido y las regiones descargadas; y una ruta a medias se puede seguir. Mismo origen y mismo almacenamiento, como en
// Android al instalar encima.
// Uso: ATAJO_DIST_RC3=<carpeta www de la RC3> node test/e2e/upgrade-rc3.mjs   (git archive 93cb17a android/app/src/main/assets/www)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world, catalogEntry } from './world.mjs';

const OLD = process.env.ATAJO_DIST_RC3, NEW = process.env.ATAJO_DIST ?? path.resolve(import.meta.dirname, '../../dist');
if (!OLD || !fs.existsSync(path.join(OLD, 'index.html'))) { console.log('Falta ATAJO_DIST_RC3'); process.exit(2); }
const PORT = 40000 + (process.pid % 20000), b = await browser();
const c = await b.newContext({ viewport: { width: 393, height: 830 }, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
let off = false; await world(c, { mundo: true, offline: () => off });
const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.stack?.slice(0, 300) ?? e.message));
const region = catalogEntry ? { ...catalogEntry.manifest, disk: 400000 } : null;
await fakeAndroid(p, { at: [-3.7038, 40.4168], regions: { installed: region ? [region] : [] } });
const back = () => p.evaluate(() => window.__atajo('back')), get = (k) => p.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), k);
const loc = (lat, lng, v, brg) => p.evaluate((f) => window.__atajo('loc', { ...f, acc: 6, t: Date.now() }), { lat, lng, v, brg });
let fails = 0;
async function step(name, f) { const t = Date.now(); try { await f(); console.log('ok  ', name, ((Date.now() - t) / 1000).toFixed(1) + ' s'); } catch (e) { fails++; console.log('MAL ', name, '\n     ', e.message.split('\n').slice(0, 6).join('\n      '), '\n     ', (e.stack ?? '').split('\n').find((l) => l.includes('upgrade-rc3'))?.trim()); } }

const MINE = { graphics: 'ahorro', theme: 'dark', fuel: 'diesel', consumption: 5.5, stopsFreq: 45, etaLearn: true, tolerance: 10, evConnector: 'type2_combo', trip: { pace: 'tranquilo', minutes: 360, leave: 570, people: 3, meal: 14, night: 0, parking: 0 } };
let s = await serve(OLD, PORT), tripDays = 0;
await step('RC3: se usa la app y deja sus datos', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(600);
  await p.click('text=Añadir casa'); await p.fill('input[type=search]', 'calle de pelayo'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0'); await p.waitForSelector('text=Casa guardada');
  await p.click('.find-box'); await p.fill('input[type=search]', 'museo del ferrocarril'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0');
  await p.waitForSelector('[aria-label="Guardar en favoritos"]'); await p.click('[aria-label="Guardar en favoritos"]'); await p.waitForSelector('text=Guardado en favoritos'); await back(); await p.waitForTimeout(300); await back(); await p.waitForSelector('.find-box');
  await p.evaluate((mine) => {
    const a = JSON.parse(localStorage.getItem('ajustes') ?? '{}'); localStorage.setItem('ajustes', JSON.stringify(Object.assign(a, mine)));
    // Un vehículo grande con su jornada, tal como los escribe la RC3 (web/src/state/truck.ts)
    localStorage.setItem('camiones', JSON.stringify({ list: [{ id: 't1', name: 'El Volvo', kind: 'articulado', height: 4, width: 2.55, length: 16.5, weight: 40, mma: 40, axle: 11.5, axles: 5, trailer: true, consumption: 30, adr: { on: false, code: '', water: false }, euro: 'euro6' }], active: 't1', work: 2, hour: 24, perKm: 0.4, tolls: 0 }));
    localStorage.setItem('eta-modelo', JSON.stringify({ v: 1, cells: { 'car|urbana|mediodia': { f: 1.18, min: 0.7, obs: 3000 } }, trips: 5, err: { base: 0, learned: 0, n: 0 } }));
  }, MINE);
});
await step('RC3: un viaje guardado con el planificador', async () => {
  await p.reload(); await p.waitForSelector('.find-box'); await p.waitForTimeout(500); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 25000 });
  await p.click('.xtools .btn >> nth=0'); await p.waitForSelector('text=Preparar el viaje', { timeout: 8000 }); await p.click('.btn.main >> text=Preparar el viaje'); await p.waitForSelector('.tl-visit', { timeout: 40000 });
  await p.locator('.btn', { hasText: /^Guardar$/ }).first().click(); await p.waitForFunction(() => JSON.parse(localStorage.getItem('viajes') ?? '[]').length === 1, null, { timeout: 8000 });
  tripDays = await p.locator('.tl-visit').count(); assert.ok(tripDays > 0); for (let i = 0; i < 4; i++) { await back(); await p.waitForTimeout(250); }
});
await step('RC3: una ruta se queda a medias', async () => {
  await loc(40.4168, -3.7038, 0, 0); await p.evaluate(() => window.__atajo('link', 'geo:40.4235,-3.6907?q=40.4235,-3.6907(Mi%20destino)')); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Iniciar'); await p.waitForSelector('.sign');
  for (let i = 0; i < 3; i++) { await loc(40.4168 + i * 1e-4, -3.7038, 9, 0); await p.waitForTimeout(350); }
  assert.ok(await get('viaje'), 'no apunta la ruta en curso');
});
s.close();
s = await serve(NEW, PORT);
await step('RC4: ofrece seguir la ruta a medias; la RC3 no guardaba el camino, así que se vuelve a calcular', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await loc(40.417, -3.7038, 0, 0); await p.waitForSelector('text=/Ibas hacia/', { timeout: 8000 });
  await p.click('.toast >> text=Seguir'); await p.waitForSelector('.route-card', { timeout: 12000 }); await p.click('text=Iniciar'); await p.waitForSelector('.sign'); for (let i = 0; i < 4; i++) { await loc(40.417 + i * 1e-4, -3.7038, 9, 0); await p.waitForTimeout(300); }
  assert.match(await p.innerText('.sign'), /\d/); await back(); await p.waitForSelector('.modal'); await p.locator('.modal .btn', { hasText: /Terminar/ }).first().click(); await p.waitForSelector('.find-box', { timeout: 8000 });
});
await step('RC4: casa, favorito, recientes y ajustes', async () => {
  assert.ok(await p.locator('.quick >> text=Casa').count(), 'no enseña la casa'); assert.ok(await p.locator('.quick >> text=Museo del Ferrocarril').count(), 'no enseña el favorito');
  const a = await get('ajustes'), v = await get('sitios'); assert.ok(v.recents.length >= 1);
  for (const [k, x] of Object.entries(MINE)) if (k !== 'trip') assert.equal(a[k], x, k); for (const [k, x] of Object.entries(MINE.trip)) assert.equal(a.trip[k], x, `trip.${k}`);
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark');
});
await step('RC4: el vehículo grande sigue, con sus medidas, y se abre en Ajustes › Vehículo', async () => {
  await p.click('[aria-label=Ajustes]'); await p.locator('.page-body .row', { has: p.locator('.row-title:text-is("Vehículo")') }).first().click(); await p.waitForSelector('text=El Volvo');
  const t = (await get('camiones')).list[0]; assert.equal(t.height, 4); assert.equal(t.weight, 40); assert.equal(t.length, 16.5); await back(); await p.waitForTimeout(200); await back(); await p.waitForTimeout(200); await back(); await p.waitForSelector('.find-box');
});
await step('RC4: el viaje guardado se abre con sus visitas, también sin conexión', async () => {
  assert.equal((await get('viajes')).length, 1); off = true; await p.evaluate(() => window.__atajo('net', { online: false, type: 'none' }));
  await p.click('.hero-sights'); await p.waitForSelector('text=Tus viajes', { timeout: 20000 }); await p.locator('.page-body .row:has(.row-title)').first().click(); await p.waitForSelector('.tl-visit', { timeout: 12000 });
  assert.equal(await p.locator('.tl-visit').count(), tripDays, 'cambian las visitas'); off = false; await p.evaluate(() => window.__atajo('net', { online: true, type: 'wifi' })); for (let i = 0; i < 4; i++) { await back(); await p.waitForTimeout(200); }
});
await step('RC4: la región descargada en la RC3 sigue instalada', async () => {
  if (!region) return;
  await p.waitForSelector('.find-box'); await p.click('.sheet .grab'); await p.waitForTimeout(250); await p.locator('.sheet-body .row', { hasText: 'Mapas sin conexión' }).click(); await p.waitForSelector(`.page-body .row:has-text("${region.name}")`); await back(); await p.waitForTimeout(250);
});
assert.deepEqual(errs, []);
await b.close(); s.close(); console.log(fails ? `${fails} fallos` : 'todo bien'); process.exit(fails ? 1 : 0);
