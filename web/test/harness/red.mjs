// La app compilada contra los servicios de verdad (sin nada simulado salvo el teléfono): recorre las pantallas, guarda una
// captura de cada una y apunta lo que ha tardado y lo que ha fallado. Pensado para GitHub Actions, que sí llega a ellos.
//   node test/harness/red.mjs <salida> [filtro]
import fs from 'node:fs';
import { browser, serve } from './serve.mjs';
import { fakeAndroid } from '../e2e/android.mjs';
const [out = '/tmp/red', only] = process.argv.slice(2), want = (n) => !only || new RegExp(only).test(n);
fs.mkdirSync(out, { recursive: true });
const s = await serve(process.env.ATAJO_DIST ?? process.cwd() + '/dist'), b = await browser(), UA = 'Atajo-pruebas/2.0 (+https://github.com/TsCesar/Atajo)';
const stat = new Map(), note = (h, ok, ms) => { const x = stat.get(h) ?? [0, 0, 0]; x[0]++; if (!ok) x[1]++; x[2] = Math.max(x[2], ms); stat.set(h, x); };
/** Todo lo que pide la app sale por Node con el nombre de estas pruebas; un Android de verdad tampoco tiene CORS. */
async function abre(o = {}) {
  const c = await b.newContext({ viewport: { width: o.w ?? 393, height: o.h ?? 830 }, deviceScaleFactor: o.dpr ?? 2, hasTouch: true, isMobile: true, locale: o.locale ?? 'es-ES', timezoneId: o.tz ?? 'Europe/Madrid', colorScheme: o.dark ? 'dark' : 'light' });
  await c.route(/^https:/, async (r) => {
    const q = r.request(), u = new URL(q.url()), t = Date.now(), h = Object.fromEntries(Object.entries(q.headers()).filter(([k]) => /^(range|accept|content-type)$/.test(k)));
    try {
      const x = await fetch(u, { method: q.method(), headers: { ...h, 'user-agent': UA }, body: q.postDataBuffer() ?? undefined, signal: AbortSignal.timeout(30000) }), body = Buffer.from(await x.arrayBuffer());
      note(u.host, x.ok, Date.now() - t);
      await r.fulfill({ status: x.status, body, headers: { 'content-type': x.headers.get('content-type') ?? 'application/octet-stream', 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' } }).catch(() => {});
    } catch { note(u.host, false, Date.now() - t); await r.abort().catch(() => {}); }
  });
  const p = await c.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await fakeAndroid(p, { at: o.at, store: { ajustes: { theme: o.dark ? 'dark' : 'light', ...o.settings }, ...o.store }, insets: { top: 30, right: 0, bottom: 18, left: 0 }, ...(o.regions ? { regions: { installed: [] } } : {}) });
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(3500);
  p.foto = async (n) => { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}.png` }); };
  p.texto = (sel = '.page:last-of-type, .sheet') => p.evaluate((q) => [...document.querySelectorAll(q)].at(-1)?.innerText.replace(/\n+/g, ' | ').slice(0, 900) ?? '', sel);
  return p;
}
const LEON = [-5.5671, 42.5987], PARIS = [2.3499, 48.853], MADRID = [-3.7038, 40.4168];
const TRUCK = { id: 'c1', name: 'Tráiler', kind: 'articulado', height: 4, width: 2.55, length: 16.5, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, adr: { on: false, code: '', water: false }, euro: 'euro6', consumption: 31 };
const busca = async (p, q, ms = 6000) => { await p.click('.find-box'); await p.fill('input[type=search]', q); const t = Date.now(); await p.waitForSelector('.page.search .row .row-title', { timeout: 20000 }); const first = Date.now() - t; await p.waitForTimeout(ms); console.log(`  «${q}»: primer resultado en ${first} ms · ${(await p.locator('.page.search .row').allInnerTexts()).slice(0, 4).map((x) => x.replace(/\n+/g, ', ')).join(' | ')}`); };
const pasos = {
  'leon-ver': async () => {
    const p = await abre({ at: LEON }); await p.foto('01-inicio'); const t = Date.now(); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 40000 }); console.log('  guía de León en', Date.now() - t, 'ms');
    await p.waitForTimeout(6000); await p.foto('02-que-ver'); await p.evaluate(() => (document.querySelector('.page-body').scrollTop = 560)); await p.waitForTimeout(3500); await p.foto('03-que-ver-b');
    const im = await p.evaluate(() => { const l = [...document.querySelectorAll('.xcard')].slice(0, 40); return [l.length, l.filter((x) => { const i = x.querySelector('img'); return i && i.naturalWidth > 1; }).length]; }); console.log(`  tarjetas con foto cargada: ${im[1]} de ${im[0]}`);
    await p.evaluate(() => (document.querySelector('.page-body').scrollTop = 0)); await p.click('.xcard >> nth=0'); await p.waitForTimeout(7000); await p.foto('04-ficha'); console.log('  ficha:', await p.texto('.page')); await p.evaluate(() => { const l = [...document.querySelectorAll('.page-body')]; l.at(-1).scrollTop = 620; }); await p.foto('05-ficha-b'); return p;
  },
  'paris-ver': async () => { const p = await abre({ at: PARIS, tz: 'Europe/Paris' }); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 60000 }); await p.waitForTimeout(9000); await p.foto('06-paris'); console.log('  París:', (await p.texto('.page')).slice(0, 500)); return p; },
  buscar: async () => {
    const p = await abre({ at: LEON }); await busca(p, 'Karting GP de León'); await p.foto('07-karting'); await p.click('[aria-label=Volver]'); await busca(p, 'Mezquita de Córdoba'); await p.foto('08-mezquita'); await p.click('[aria-label=Volver]');
    await busca(p, 'Torre Eiffel'); await p.foto('09-eiffel'); await p.click('[aria-label=Volver]'); await busca(p, 'farmacias en Santiago de Compostela'); await p.keyboard.press('Enter'); await p.waitForSelector('.place-kind', { timeout: 20000 }); await p.waitForTimeout(5000); console.log('  ', (await p.texto('.sheet')).slice(0, 300)); await p.foto('10-farmacias'); return p;
  },
  // Otros alfabetos, el norte de Noruega (salía ruso) y Ceuta (no tenía país)
  lejos: async () => {
    const guia = async (p, foto, n) => { const t = Date.now(); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 60000 }); console.log(`  guía de ${n} en`, Date.now() - t, 'ms'); await p.waitForTimeout(8000); if (foto) await p.foto(foto); console.log(`  ${n}:`, (await p.evaluate(() => [...document.querySelectorAll('.xcard')].slice(0, 9).map((x) => x.innerText.split('\n')[0]).join(' · ')))); };
    const p = await abre({ at: [23.7275, 37.9755], tz: 'Europe/Athens' }); await guia(p, '31-atenas', 'Atenas'); await p.click('[aria-label=Volver]');
    await busca(p, 'Μυκήνες'); await p.foto('32-micenas'); await p.click('.page.search .row >> nth=0'); await p.waitForSelector('.place h1'); await p.waitForTimeout(5000); console.log('  ficha:', (await p.texto('.sheet')).slice(0, 300)); await p.foto('33-micenas-ficha');
    const k = await abre({ at: [135.7682, 35.0116], tz: 'Asia/Tokyo' }); await guia(k, '34-kioto', 'Kioto'); await k.click('[aria-label=Volver]'); await busca(k, '清水寺'); await k.foto('35-kiyomizu');
    const n = await abre({ at: [18.9553, 69.6492], tz: 'Europe/Oslo' }); await guia(n, '36-tromso', 'Tromsø');
    const c = await abre({ at: [-5.3162, 35.8883] }); await busca(c, 'farmacias'); await c.keyboard.press('Enter'); await c.waitForSelector('.sheet .row', { timeout: 30000 }); await c.waitForTimeout(3000); await c.foto('37-ceuta'); console.log('  Ceuta:', (await c.texto('.sheet')).slice(0, 260)); return p;
  },
  negocio: async () => { const p = await abre({ at: LEON }); await busca(p, 'Casa Botines', 4000); await p.click('.page.search .row >> nth=0'); await p.waitForSelector('.place h1'); await p.waitForTimeout(5000); console.log('  ficha:', (await p.texto('.sheet')).slice(0, 500)); await p.foto('11-negocio'); return p; },
  camion: async () => {
    const p = await abre({ at: LEON, store: { camiones: { list: [TRUCK], active: 'c1' } } }); await p.evaluate(() => window.__atajo('link', 'geo:43.3603,-5.8448')); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 40000 });
    await p.click('.modes button >> nth=4'); await p.waitForSelector('.route-card em', { timeout: 60000 }); await p.waitForTimeout(3500); console.log('  camión:', (await p.texto('.sheet')).slice(0, 700)); await p.foto('12-camion'); await p.evaluate(() => { const x = document.querySelector('.sheet-body'); if (x) x.scrollTop = 330; }); await p.foto('13-camion-b'); return p;
  },
  viaje: async () => {
    const p = await abre({ at: LEON }); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 40000 }); await p.waitForTimeout(3000); await p.click('.xtools .btn >> nth=0'); await p.waitForSelector('text=Preparar el viaje'); await p.selectOption('.field:has-text("Cada comida") select', '15');
    await p.click('.btn.main >> text=Preparar el viaje'); await p.waitForSelector('.tl-visit', { timeout: 90000 }); await p.waitForTimeout(6000); await p.foto('14-viaje'); console.log('  viaje:', await p.texto('.page')); await p.evaluate(() => { const l = [...document.querySelectorAll('.page-body')]; l.at(-1).scrollTop = 420; }); await p.waitForTimeout(3000); await p.foto('15-viaje-b'); return p;
  },
  navegar: async () => {
    const p = await abre({ at: LEON, settings: { theme: 'light' } }); await p.evaluate(() => window.__atajo('link', 'geo:42.5510,-5.5158')); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 40000 }); await p.waitForTimeout(3500);
    console.log('  rutas:', (await p.texto('.sheet')).slice(0, 420)); await p.foto('21-rutas'); await p.click('text=Simular'); await p.waitForSelector('.sign', { timeout: 20000 }); await p.waitForTimeout(16000); await p.foto('22-navegar'); console.log('  en marcha:', await p.texto('.sign'), '|', (await p.texto('.sheet')).slice(0, 160));
    await p.waitForTimeout(20000); await p.foto('23-navegar-b'); console.log('  después:', await p.texto('.sign'), '| voz:', await p.evaluate(() => window.__log.said.slice(-6).join(' · '))); return p;
  },
  ruta: async () => {
    const p = await abre({ at: LEON }); await p.evaluate(() => window.__atajo('link', 'geo:41.6523,-4.7245')); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 40000 }); await p.waitForTimeout(4000); console.log('  León–Valladolid:', (await p.texto('.sheet')).slice(0, 420)); await p.foto('24-ruta-larga');
    await p.click('.route-top [aria-label*="arada"], .plan-top [aria-label*="arada"], button:has-text("Añadir parada")').catch(() => {}); await p.waitForTimeout(1500); await p.foto('25-parada'); return p;
  },
  fuera: async () => { const p = await abre({ at: [13.4, 52.52], tz: 'Europe/Berlin' }); await busca(p, 'Apotheke', 3000); await p.click('[aria-label=Volver]'); await busca(p, 'Brandenburger Tor', 3000); await p.foto('26-berlin'); await p.click('[aria-label=Volver]'); await busca(p, 'farmacias en Lisboa', 3000); await p.keyboard.press('Enter'); await p.waitForSelector('.place-kind', { timeout: 20000 }); await p.waitForTimeout(4000); console.log('  ', (await p.texto('.sheet')).slice(0, 240)); await p.foto('27-lisboa'); return p; },
  mapas: async () => { const p = await abre({ at: LEON, regions: true }); await p.click('[aria-label=Ajustes]'); await p.foto('16-ajustes'); await p.locator('.page-body .row:has-text("Mapas y descargas")').first().click(); await p.waitForTimeout(700); await p.foto('16-ajustes-mapas'); await p.locator('.page-body .row:has-text("Mapas sin conexión")').first().click(); await p.waitForSelector('text=Europa', { timeout: 30000 }); await p.waitForTimeout(2500); await p.foto('17-mapas'); console.log('  mapas:', (await p.texto('.page')).slice(0, 500));
    await p.fill('input[aria-label="Buscar qué descargar"]', 'Castilla y León'); await p.locator('.page-body .row:has-text("Castilla y León")').first().click(); await p.waitForSelector('button:has-text("Descargar")'); await p.waitForTimeout(3000); await p.foto('17-mapas-b'); return p; },
  // Tipos de sitio desde el buscador, con Intro y sin elegir ninguna sugerencia: el mapa y la lista a la vez
  categorias: async () => {
    const p = await abre({ at: LEON }); await p.click('.find-box'); await p.fill('input[type=search]', 'veterinarios'); await p.waitForTimeout(1500); const t = Date.now(); await p.keyboard.press('Enter'); await p.waitForSelector('.row[data-id]', { timeout: 40000 }); console.log('  veterinarios: primera fila en', Date.now() - t, 'ms'); await p.waitForTimeout(6000); console.log('  ', (await p.texto('.sheet')).slice(0, 400)); await p.foto('40-veterinarios');
    await p.click('.row[data-id] >> nth=1'); await p.waitForTimeout(2500); await p.foto('40-veterinarios-ficha'); return p;
  },
  // Un nombre de otro país, desde León: agrupado por países
  paises: async () => { const p = await abre({ at: LEON }); await busca(p, 'Lion Crep', 2500); await p.keyboard.press('Enter'); await p.waitForTimeout(12000); await p.foto('41-paises'); console.log('  Lion Crep:', (await p.texto('.page, .sheet')).slice(0, 500)); return p; },
  electrico: async () => {
    const p = await abre({ at: MADRID, settings: { motor: 'electrico', evConnector: 'ccs', ev: { kwh: 58, use: 17, kw: 150, now: 90, min: 10, end: 15 } } }); await p.evaluate(() => window.__atajo('link', 'geo:41.3851,2.1734?q=41.3851,2.1734(Barcelona)')); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 60000 }); await p.waitForSelector('.ev', { timeout: 60000 }); await p.waitForTimeout(25000);
    await p.evaluate(() => document.querySelector('.ev')?.scrollIntoView({ block: 'start' })); await p.foto('42-electrico'); console.log('  eléctrico:', (await p.texto('.ev')).slice(0, 700)); return p;
  },
  zona: async () => {
    const p = await abre({ at: [-3.8245, 40.3457], settings: { motor: 'diesel', euro: 3 } }); await p.evaluate(() => window.__atajo('link', 'geo:40.4169,-3.7035?q=40.4169,-3.7035(Puerta del Sol)')); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 60000 }); await p.waitForSelector('.zones', { timeout: 40000 }).catch(() => {}); await p.waitForTimeout(3000);
    await p.evaluate(() => document.querySelector('.zones')?.scrollIntoView({ block: 'center' })); await p.foto('43-zona'); console.log('  zona:', (await p.texto('.zones')).slice(0, 500)); return p;
  },
  sendero: async () => {
    const p = await abre({ at: [-4.8413, 43.2519] }); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 60000 }); await p.waitForTimeout(6000); await p.foto('44-picos'); const l = p.locator('.xsec:has(h2:text-is("Rutas a pie")) .xcard'); console.log('  rutas a pie:', await l.count()); await l.first().click(); await p.waitForTimeout(5000); await p.foto('45-ruta-a-pie'); console.log('  ', (await p.texto('.page')).slice(0, 400)); return p;
  },
  autocaravana: async () => {
    const p = await abre({ at: LEON, store: { camiones: { list: [{ ...TRUCK, id: 'a1', name: 'Mi camper', kind: 'autocaravana', height: 3.1, width: 2.35, length: 7.2, weight: 3.4, mma: 3.5, axle: 2, axles: 2, trailer: false, consumption: 11 }], active: 'a1' } } }); await p.click('.find-box'); await p.fill('input[type=search]', 'áreas de autocaravanas'); await p.keyboard.press('Enter'); await p.waitForSelector('.row[data-id]', { timeout: 40000 }); await p.waitForTimeout(5000); await p.foto('46-autocaravanas'); console.log('  ', (await p.texto('.sheet')).slice(0, 300)); return p;
  },
  // RC5: lo que se quiere decir, y en otros idiomas
  sentidos: async () => {
    const p = await abre({ at: LEON }), pide = async (q, foto) => { await p.click('.find-box'); await p.fill('input[type=search]', q); await p.waitForTimeout(1800); const t = Date.now(); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row .row-title', { timeout: 40000 }).catch(() => {}); console.log(`  «${q}» en`, Date.now() - t, 'ms'); await p.waitForTimeout(4500); await p.foto(foto); console.log('   ', (await p.texto('.sheet')).slice(0, 420)); await p.click('.sheet [aria-label=Cerrar], .page [aria-label=Volver]').catch(() => {}); await p.waitForTimeout(700); };
    await pide('chinos', '50-chinos'); await pide('bar de barrillos del curueño', '51-barrillos'); await pide('karting de valdesogo', '52-valdesogo'); await pide('gasolinera de la a-6', '53-a6'); await pide('shushi', '54-shushi'); await pide('薬局', '55-farmacia-japones'); return p;
  },
  idiomas: async () => {
    for (const [locale, at, tz, n, q] of [['de-DE', [13.4, 52.52], 'Europe/Berlin', '60-de', 'Apotheke'], ['en-GB', [-0.1276, 51.5072], 'Europe/London', '62-en', 'pub near me'], ['fr-FR', PARIS, 'Europe/Paris', '64-fr', 'boulangerie ouverte'], ['eu-ES', [-2.935, 43.263], 'Europe/Madrid', '66-eu', 'botika'], ['it-IT', [12.4922, 41.8902], 'Europe/Rome', '68-it', 'pizzeria vicino a me'], ['pt-PT', [-9.1393, 38.7223], 'Europe/Lisbon', '70-pt', 'farmácia aberta agora']]) {
      const p = await abre({ at, tz, locale }); await p.foto(n); await p.click('.find-box'); await p.fill('input[type=search]', q); await p.waitForTimeout(1500); await p.keyboard.press('Enter'); await p.waitForSelector('.sheet .row .row-title', { timeout: 40000 }).catch(() => {}); await p.waitForTimeout(4500); await p.foto(`${n}-lista`); console.log(`  ${locale} «${q}»:`, (await p.texto('.sheet')).slice(0, 240)); if (p.errs.length) console.log('  MAL', p.errs[0]); await p.context().close();
    }
    const p = await abre({ at: [13.4, 52.52], tz: 'Europe/Berlin', locale: 'de-DE' }); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 60000 }); await p.waitForTimeout(8000); await p.foto('61-de-guia'); return p;
  },
  mundo: async () => {
    const p = await abre({ at: LEON }); await p.click('.hero-sights'); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/72-descubriendo.png` }); await p.waitForSelector('.xcard', { timeout: 40000 }); await p.waitForTimeout(3000);
    await p.click('.page [aria-label=Volver]'); await busca(p, 'museos de Roma', 5000); await p.foto('73-museos-roma'); await p.click('[aria-label=Volver]'); await busca(p, 'qué ver en Kioto', 3000); await p.keyboard.press('Enter'); await p.waitForSelector('.xcard', { timeout: 60000 }); await p.waitForTimeout(9000); await p.foto('74-kioto'); return p;
  },
  menu: async () => { const p = await abre({ at: LEON, regions: true }); await p.click('.sheet .grab'); await p.waitForTimeout(900); await p.locator('.cats button').last().click(); await p.waitForTimeout(900); await p.foto('75-menu'); await p.click('.page [aria-label=Volver]'); await p.waitForTimeout(600); await p.click('[aria-label=Ajustes]'); await p.waitForTimeout(700); await p.foto('76-ajustes'); return p; },
  preparando: async () => {
    const p = await abre({ at: LEON }); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 40000 }); await p.waitForTimeout(3000); await p.click('.xtools .btn >> nth=0'); await p.waitForSelector('text=Preparar el viaje'); await p.waitForTimeout(600);
    await p.click('.btn.main >> text=Preparar el viaje'); for (let i = 0; i < 6; i++) { await p.waitForTimeout(450); await p.screenshot({ path: `${out}/77-preparando-${i}.png` }); if (await p.locator('.tl-visit').count()) break; }
    await p.waitForSelector('.tl-visit', { timeout: 90000 }); await p.waitForTimeout(5000); await p.foto('78-viaje'); return p;
  },
  madrid: async () => { const p = await abre({ at: MADRID, dark: true }); await p.waitForTimeout(4000); await p.foto('18-madrid'); return p; },
  tablet: async () => { const p = await abre({ at: LEON, w: 1280, h: 800, dpr: 1.5 }); await p.foto('19-tablet'); await p.click('.hero-sights'); await p.waitForSelector('.xcard', { timeout: 40000 }); await p.waitForTimeout(7000); await p.foto('20-tablet-ver'); return p; },
};
for (const [k, f] of Object.entries(pasos)) {
  if (!want(k)) continue;
  const t = Date.now();
  try { const p = await f(); console.log(`${p.errs.length ? 'MAL ' : 'bien'} ${k} ${((Date.now() - t) / 1000).toFixed(0)} s`, p.errs.slice(0, 3)); }
  catch (e) { console.log('MAL ', k, e.message.split('\n').slice(0, 4).join(' | ')); const p = b.contexts().at(-1)?.pages()[0]; await p?.screenshot({ path: `${out}/MAL-${k}.png` }).catch(() => {}); }
  for (const c of b.contexts()) await c.close();
}
console.log('\nServicio: peticiones, fallidas, la más lenta (ms)'); for (const [h, x] of [...stat].sort((a, b) => b[1][0] - a[1][0])) console.log(`  ${h}: ${x.join(', ')}`);
await b.close(); s.close();
