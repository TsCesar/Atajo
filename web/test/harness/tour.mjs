// Recorre las pantallas de la app con datos reales y guarda una captura de cada una, para revisar el diseño.
// REAL=/tmp/real node --experimental-strip-types test/harness/tour.mjs <lon,lat> <salida> [filtro] [--w=1280 --h=800 --dark --texto]
import fs from 'node:fs';
import { browser, serve } from './serve.mjs';
import { openReal } from './real.mjs';
const [ll, out, only] = process.argv.slice(2).filter((x) => !x.startsWith('--')), opt = Object.fromEntries(process.argv.filter((x) => x.startsWith('--')).map((x) => { const [k, v] = x.slice(2).split('='); return [k, v ?? true]; }));
const at = ll.split(',').map(Number), want = new RegExp(only ?? '.'), s = await serve(process.env.ATAJO_DIST ?? process.cwd() + '/dist'), b = await browser();
fs.mkdirSync(out, { recursive: true });
const TRUCK = { id: 'c1', name: 'Tráiler frigorífico', kind: 'articulado', height: 4, width: 2.6, length: 16.5, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, adr: { on: false, code: '', water: false }, euro: 'euro6', consumption: 31 };
const mk = () => openReal(b, s.url, at, { w: +(opt.w ?? 393), h: +(opt.h ?? 830), dark: !!opt.dark, tz: 'Europe/Madrid', ...(opt.time ? { time: new Date(opt.time) } : {}), store: { camiones: { v: 1, list: [TRUCK], active: 'c1' } } });
let p = await mk();
const shot = async (n) => { await p.waitForTimeout(650); await p.screenshot({ path: `${out}/${n}.png` }); if (opt.texto) console.log(`\n##### ${n}\n` + (await p.evaluate(() => (document.querySelector('.page:last-of-type') ?? document.querySelector('.sheet') ?? document.body).innerText)).slice(0, 2600)); };
const home = async () => { for (let i = 0; i < 9 && !(await p.locator('.find-box').isVisible().catch(() => false)); i++) { await p.locator('[aria-label=Volver], [aria-label="Cerrar"], [aria-label="Cerrar el mapa"]').last().click({ timeout: 2500 }).catch(() => {}); await p.waitForTimeout(250); } };
const row = (t) => p.locator(`.page-body .row:has-text("${t}")`).first().click({ timeout: 6000 });
const settings = async (t) => { await p.click('[aria-label=Ajustes]'); await p.waitForSelector('.page-head'); if (t) await row(t); };
const tour = {
  casa: async () => shot('casa'),
  hoja: async () => { await p.click('.sheet .grab'); await shot('hoja'); await p.click('.sheet .grab').catch(() => {}); },
  ajustes: async () => { await settings(); await shot('ajustes'); await p.evaluate(() => (document.querySelector('.page-body').scrollTop = 900)); await shot('ajustes-b'); },
  ...Object.fromEntries([['general', 'General'], ['navegacion', 'Navegación'], ['vehiculos', 'Vehículo'], ['mapas', 'Mapas y descargas'], ['trafico', 'Tráfico y alertas'], ['voz', 'Voz y sonidos'], ['stops', 'Paradas inteligentes'], ['explore', 'Atajo Explore'], ['apariencia', 'Apariencia'], ['privacidad', 'Privacidad y permisos'], ['almacenamiento', 'Almacenamiento y rendimiento'], ['acerca', 'Información de la aplicación']].map(([k, t]) => [k, async () => { await settings(t); await p.waitForTimeout(k === 'mapas' ? 2500 : 300); await shot(k); if (await p.evaluate(() => { const e = [...document.querySelectorAll('.page-body')].pop(); return e && e.scrollHeight > e.clientHeight + 200 ? ((e.scrollTop = 700), true) : false; })) await shot(`${k}-b`); }])),
  camiones: async () => { await settings('Vehículo'); await shot('vehiculos-b'); await row('Tráiler frigorífico'); await shot('camiones'); await p.locator('.page-body .row').first().click(); await shot('camion-ficha'); },
  jornada: async () => { await settings('Vehículo'); await row('Jornada').catch(() => {}); await shot('jornada'); },
  ver: async () => { await p.click('.hero-sights'); await p.waitForSelector('.xcard, .empty, .fail', { timeout: 20000 }); await p.waitForTimeout(1500); await shot('ver'); for (const [i, y] of [600, 1500, 2600].entries()) { await p.evaluate((y) => (document.querySelector('.page-body').scrollTop = y), y); await shot(`ver-${i + 2}`); } },
  lista: async () => { await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 }); await p.waitForTimeout(1200); await p.click('.xsec-h .link >> nth=1'); await shot('lista'); },
  mapaver: async () => { await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 }); await p.waitForTimeout(1200); await p.click('.xtools >> text=Mapa'); await p.waitForTimeout(1500); await shot('mapaver'); },
  mios: async () => { await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 }); await p.click('.xtools >> text=Mis sitios'); await shot('mios'); },
  ficha: async () => { await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 }); await p.waitForTimeout(1200); await p.click('.xcard >> nth=0'); await p.waitForTimeout(2000); await shot('ficha'); await p.evaluate(() => ([...document.querySelectorAll('.page-body')].pop().scrollTop = 620)); await shot('ficha-b'); },
  itinerario: async () => { await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 20000 }); await p.waitForTimeout(1200); await p.click('.xtools .btn >> nth=0'); await shot('itinerario'); await p.evaluate(() => ([...document.querySelectorAll('.page-body')].pop().scrollTop = 560)); await shot('itinerario-b'); await p.locator('.btn.main', { hasText: /Preparar|Crear|Calcular/ }).last().click(); await p.waitForSelector('text=/Día 1/', { timeout: 60000 }); await p.waitForTimeout(800); await shot('viaje'); await p.evaluate(() => ([...document.querySelectorAll('.page-body')].pop().scrollTop = 640)); await shot('viaje-b'); },
  buscar: async () => { await p.click('.find-box'); await p.waitForTimeout(400); await shot('buscar'); await p.fill('input[type=search]', opt.q ?? 'gasolinera'); await p.waitForTimeout(2500); await shot('buscar-b'); },
  farmacias: async () => { await p.click('.find-box'); await p.waitForTimeout(400); await p.fill('input[type=search]', 'farmacias'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500); await shot('categoria'); },
};
for (const [k, f] of Object.entries(tour)) {
  if (!want.test(k)) continue;
  try { await home(); await f(); } catch (e) { console.log('MAL', k, e.message.split('\n').slice(0, 3).join(' | ')); await p.screenshot({ path: `${out}/MAL-${k}.png` }).catch(() => {}); await p.context().close(); p = await mk(); }
}
console.log('errores', p.errs); await b.close(); s.close();
