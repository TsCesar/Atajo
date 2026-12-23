// Capturas de la RC2 para el dossier: teléfono de 393×830 dp a densidad 2,75 y tablet de 1280×800.
// Servicios simulados con los datos de prueba del proyecto, salvo el índice abierto de lugares, que se
// sirve con las celdas reales de la rama datos-lugares (la búsqueda del karting usa datos de verdad).
//   node test/harness/dossier-rc2.mjs <carpeta> [carpeta www de la RC1 para comparar]
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { browser, serve } from './serve.mjs';
import { fakeAndroid, world, catalogEntry } from '../e2e/world.mjs';

const out = path.resolve(process.argv[2] ?? 'shots-rc2'), rc1 = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const s = await serve(process.env.ATAJO_DIST ?? path.resolve('dist')), b = await browser();
const LEON = [-5.5706, 42.5987], MAD = [-3.7038, 40.4168];
const git = (f) => execSync(`git -C ${path.resolve('..')} show origin/datos-lugares:es/${f}`, { maxBuffer: 1 << 27 });

async function phone(o = {}) {
  const c = await b.newContext({ viewport: { width: o.w ?? 393, height: o.h ?? 830 }, deviceScaleFactor: o.dpr ?? 2.75, hasTouch: true, isMobile: !o.w || o.w < 600, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c);
  // Índice abierto: las celdas reales (Overture, 16/12/2026)
  await c.route('https://raw.githubusercontent.com/TsCesar/Atajo/datos-lugares/es/**', (r) => {
    const f = new URL(r.request().url()).pathname.split('/es/')[1];
    try { r.fulfill({ body: git(f), contentType: 'application/json', headers: { 'access-control-allow-origin': '*' } }); } catch { r.fulfill({ status: 404 }); }
  });
  if (o.catalog) await c.route('https://github.com/TsCesar/Atajo/releases/download/regiones/catalogo.json', (r) => r.fulfill({ json: o.catalog, headers: { 'access-control-allow-origin': '*' } }));
  const p = await c.newPage();
  const at = o.at ?? MAD;
  await fakeAndroid(p, { ...(o.android ?? {}), at, insets: { top: 30, right: 0, bottom: 18, left: 0 }, store: { ...(o.store ?? {}), ajustes: { theme: o.theme ?? 'light', ...(o.ajustes ?? {}) }, camara: { center: at, zoom: 15 } } });
  await p.goto(o.url ?? s.url);
  await p.waitForSelector('.find-box');
  await p.waitForTimeout(o.wait ?? 2000);
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(out, `${n}.png`) });
const only = process.env.SOLO ? new RegExp(process.env.SOLO) : null, want = (n) => !only || only.test(n);

// 1 · Karting GP de León (en León, con el índice abierto real)
let p;
if (want('01')) {
p = await phone({ at: LEON });
await p.click('.find-box'); await p.fill('input[type=search]', 'Karting GP de León');
await p.waitForSelector('.search .row:has-text("Kart")', { timeout: 30000 }); await p.waitForTimeout(2500); await shot(p, '01-karting');
await p.fill('input[type=search]', 'Mercadona'); await p.waitForSelector('.search .row:has-text("Mercadona")', { timeout: 30000 }); await p.waitForTimeout(1500); await shot(p, '02-mercadona');
await p.context().close();
}

// 2 · Búsqueda por categoría con ámbitos
if (want('03')) {
p = await phone();
await p.click('.sheet .grab'); await p.waitForTimeout(300); await p.click('.cats >> text=Farmacias'); await p.waitForSelector('.scopes'); await p.waitForTimeout(2500);
await p.evaluate(() => document.querySelector('.sheet .grab')?.click()); await p.waitForTimeout(800); await shot(p, '03-ambitos');
await p.context().close();
}

// 3 · Mapas sin conexión: España y una comunidad en una descarga
const mk = (id, name, kind, size) => ({ ...catalogEntry, id, name, kind, version: '2026-12-22', files: { 'datos.bin': { size, sha256: 'a'.repeat(64) } }, manifest: { ...catalogEntry.manifest, id, name, kind, version: '2026-12-22', files: { 'datos.bin': { size, sha256: 'a'.repeat(64) } } } });
const members = ['mapa-castilla-y-leon', 'avila', 'burgos', 'leon', 'palencia', 'salamanca', 'segovia', 'soria', 'valladolid', 'zamora', 'espana-red-principal'];
const NAMES = { 'mapa-castilla-y-leon': 'Mapa de Castilla y León', avila: 'Ávila', burgos: 'Burgos', leon: 'León', palencia: 'Palencia', salamanca: 'Salamanca', segovia: 'Segovia', soria: 'Soria', valladolid: 'Valladolid', zamora: 'Zamora', 'espana-red-principal': 'Red principal de España' };
const catalog = { v: 1, regions: members.map((m, i) => mk(m, NAMES[m], i === 0 ? 'mapa' : i === members.length - 1 ? 'red' : 'provincia', i === 0 ? 0 : 1)),
  groups: [{ id: 'espana', name: 'España', kind: 'pais', bbox: [-18, 27, 5, 44], members }, { id: 'castilla-y-leon', name: 'Castilla y León', kind: 'comunidad', bbox: [-7.1, 40.0, -1.7, 43.3], members }] };
// Tamaños: los publicados en el catálogo real si ya existe (ver docs/mapas-sin-conexion.md); si no, ilustrativos y así rotulados
const sizes = process.env.ATAJO_TAMANOS ? JSON.parse(process.env.ATAJO_TAMANOS) : null;
catalog.regions.forEach((r) => { const z = sizes?.[r.id] ?? (r.kind === 'mapa' ? 240e6 : r.kind === 'red' ? 38e6 : 22e6); r.files['datos.bin'].size = z; r.manifest.files['datos.bin'].size = z; });
if (want('04')) {
// Con ATAJO_CATALOGO, el catálogo publicado de verdad (descargado de la Release «regiones»)
const real = process.env.ATAJO_CATALOGO ? JSON.parse(fs.readFileSync(process.env.ATAJO_CATALOGO, 'utf8')) : null;
p = await phone({ catalog: real ?? catalog, android: { regions: { installed: [] } } });
await p.evaluate(() => [...document.querySelectorAll('.sheet-body .row')].find((r) => r.textContent.includes('Mapas sin conexión'))?.click());
await p.waitForSelector('text=España entera'); await p.waitForTimeout(600); await shot(p, '04-descargas');
await p.fill('input[aria-label="Buscar una zona para descargar"]', 'castilla y le'); await p.click('.page-body .row:has-text("Castilla y León") >> text=/en una descarga/'); await p.waitForTimeout(500); await shot(p, '05-comunidad');
await p.click('.zone-detail >> text=/Descargar Castilla y León/'); await p.waitForSelector('.dl-card'); await p.waitForTimeout(1800); await shot(p, '06-una-barra');
await p.context().close();
}

// 4 · Tablet en horizontal: menú de la RC1 y de la RC2
const tablet = async (url, n) => {
  const q = await phone({ w: 1280, h: 800, dpr: 1.5, url });
  await q.waitForTimeout(800); await q.screenshot({ path: path.join(out, `${n}.png`), clip: { x: 0, y: 420, width: 760, height: 380 } }); await q.context().close();
};
if (want('07') && rc1) { const s1 = await serve(rc1); await tablet(s1.url, '07-tablet-rc1'); s1.close?.(); }
if (want('08')) await tablet(s.url, '08-tablet-rc2');

// 5 · Categorías con «Qué ver cerca» destacado y secciones de Explore
if (want('09')) {
p = await phone();
await p.click('.sheet .grab'); await p.waitForTimeout(300); await p.click('.cats >> text=Más'); await p.waitForSelector('.hero-sights'); await p.waitForTimeout(400); await shot(p, '09-categorias');
await p.click('.hero-sights'); await p.waitForSelector('.sight-card'); await p.waitForTimeout(1000); await shot(p, '10-que-ver');
await p.context().close();
}

// 6 · Perfiles gráficos y voz en ruta
if (want('11')) {
p = await phone();
await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); await p.waitForTimeout(600);
await p.evaluate(() => document.querySelector('[role=radiogroup][aria-label="Gráficos del mapa"]')?.scrollIntoView({ block: 'center' })); await p.waitForTimeout(500); await shot(p, '11-perfiles');
await p.context().close();
}
if (want('12')) {
p = await phone();
await p.evaluate(() => window.__atajo('link', 'geo:40.4235,-3.6907')); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.click('text=Simular'); await p.waitForSelector('.sign'); await p.waitForTimeout(3500);
await p.click('[aria-label="Más opciones del viaje"]'); await p.waitForSelector('text=Pedir por voz', { timeout: 8000 }); await p.waitForTimeout(500); await shot(p, '12-voz');
await p.context().close();
}

await b.close(); s.close?.();
console.log('capturas en', out);
