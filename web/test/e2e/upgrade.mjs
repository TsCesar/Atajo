// Actualizar de Atajo 1.0 a 2.0 conserva los datos del usuario.
// En Android la app nueva hereda el almacenamiento de la WebView porque el paquete, la firma y el
// origen (https://appassets.androidplatform.net/) no cambian. Aquí se reproduce lo mismo: la 1.0
// compilada guarda datos con su propia interfaz y la 2.0 se abre después en el mismo origen y con
// el mismo almacenamiento (localStorage e IndexedDB).
//
// Uso: ATAJO_DIST_1_0=<carpeta dist de v1.0.0 o de la 2.0.0 publicada en el APK> node test/e2e/upgrade.mjs
// Cómo obtener esa carpeta: docs/pruebas.md («Actualización desde 1.0»).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from './world.mjs';

const OLD = process.env.ATAJO_DIST_1_0, NEW = path.resolve(import.meta.dirname, '../../dist');
if (!OLD || !fs.existsSync(path.join(OLD, 'index.html'))) {
  console.log('Falta ATAJO_DIST_1_0: la carpeta dist compilada de v1.0.0 (ver docs/pruebas.md).');
  process.exit(2);
}
const PORT = 40000 + (process.pid % 20000);
const b = await browser();
const c = await b.newContext({ viewport: { width: 393, height: 830 }, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
await world(c);
const p = await c.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await fakeAndroid(p, { at: [-3.7038, 40.4168] });
const back = () => p.evaluate(() => window.__atajo('back'));
let fails = 0;
async function step(name, f) {
  const t = Date.now();
  try { await f(); console.log('ok  ', name, ((Date.now() - t) / 1000).toFixed(1) + ' s'); }
  catch (e) { fails++; console.log('MAL ', name, '\n     ', e.message.split('\n').slice(0, 6).join('\n      ')); }
}

// 1. Atajo 1.0: casa, un favorito, ajustes y una zona sin conexión, con su propia interfaz
let s = await serve(OLD, PORT);
await step('1.0 guarda casa, favorito, ajustes y una zona sin conexión', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(600);
  await p.click('text=Añadir casa'); await p.fill('input[type=search]', 'calle de pelayo'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0'); await p.waitForSelector('text=Casa guardada');
  await p.click('.find-box'); await p.fill('input[type=search]', 'museo del ferrocarril'); await p.waitForSelector('.search .row'); await p.click('.search .row >> nth=0');
  await p.waitForSelector('[aria-label="Guardar en favoritos"]'); await p.click('[aria-label="Guardar en favoritos"]'); await p.waitForSelector('text=Guardado en favoritos');
  await back(); await p.waitForTimeout(300); await back(); await p.waitForSelector('.find-box');
  await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head');
  for (const [group, option] of [['Voz', 'Solo avisos'], ['Tema', 'Noche'], ['Icono en el mapa', 'Coche']]) await p.click(`[role=radiogroup][aria-label="${group}"] >> text=${option}`);
  await back(); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.sheet-body .row:last-of-type')?.click()); await p.waitForSelector('#zona', { timeout: 4000 });
  await p.fill('#zona', 'Centro'); await p.click('button:has-text("Descargar")'); await p.waitForSelector('text=Zonas guardadas', { timeout: 30000 });
  await back(); await p.waitForTimeout(500);
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('sitios') ?? '{}'));
  assert.ok(saved.home, 'la 1.0 no ha guardado la casa'); assert.equal(saved.favs?.length, 1, 'la 1.0 no ha guardado el favorito');
});
s.close();

// 2. Atajo 2.0 en el mismo origen: debe encontrarlo todo
s = await serve(NEW, PORT);
await step('2.0 arranca con los datos de la 1.0', async () => {
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(800);
  assert.equal(await p.locator('.quick >> text=Añadir casa').count(), 0, 'ha perdido la casa');
  assert.ok(await p.locator('.quick >> text=Casa').count(), 'no enseña la casa');
  assert.ok(await p.locator('.quick >> text=Museo del Ferrocarril').count(), 'ha perdido el favorito');
  assert.equal(await p.evaluate(() => document.documentElement.dataset.theme), 'dark', 'ha perdido el tema');
});
const inside = async (title, f) => { await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); await p.locator('.page-body .row', { has: p.locator(`.row-title:text-is("${title}")`) }).first().click(); await p.waitForSelector(`.page-head h1:text-is("${title}")`); await f(); await back(); await p.waitForTimeout(300); await back(); await p.waitForTimeout(300); };
const checked = async (group, option) => assert.equal(await p.getAttribute(`[role=radiogroup][aria-label="${group}"] >> [role=radio]:has-text("${option}")`, 'aria-checked'), 'true', `${group}: no sigue en «${option}»`);
await step('2.0 respeta los ajustes de la 1.0 y añade los nuevos con su valor inicial', async () => {
  await inside('Voz y sonidos', () => checked('Voz', 'Solo avisos'));
  await inside('Apariencia', () => checked('Tu icono', 'Coche'));
  // Ajustes que no existían en la 1.0: con su valor inicial
  await inside('Apariencia', async () => { await checked('Tema', 'Noche'); await checked('Tamaño del texto', 'Normal'); });
  await inside('Almacenamiento y rendimiento', async () => { assert.equal(await p.getAttribute('[role=radiogroup][aria-label="Gráficos del mapa"] >> [role=radio] >> nth=0', 'aria-checked'), 'true', 'gráficos: automático'); });
  const a = await p.evaluate(() => JSON.parse(localStorage.getItem('ajustes') ?? '{}'));
  assert.equal(a.voice, 'alerts'); assert.equal(a.cursor, 'car');
});
await step('2.0 conserva la zona sin conexión descargada con la 1.0', async () => {
  await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head');
  await p.locator('.page-body .row', { has: p.locator('.row-title:text-is("Mapas y descargas")') }).first().click(); await p.click('.row >> text=Mapas sin conexión');
  await p.waitForSelector('.row:has-text("Centro")', { timeout: 8000 });
});
await b.close(); s.close();
if (errs.length) { fails++; console.log('MAL  errores de la página:', errs.slice(0, 3).join(' | ')); }
console.log(fails ? `${fails} fallos` : 'todo bien'); process.exit(fails ? 1 : 0);
