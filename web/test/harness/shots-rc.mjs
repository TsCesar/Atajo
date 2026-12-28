// Capturas de las pantallas nuevas de la RC1 en varios tamaños (revisión visual a ojo).
// node test/harness/shots-rc.mjs <carpeta>
import fs from 'node:fs';
import { browser, serve } from './serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
const out = process.argv[2] ?? '/tmp/shots'; fs.mkdirSync(out, { recursive: true });
const s = await serve(process.cwd() + '/dist'), b = await browser();
const SIZES = { movil: [360, 640, 3], grande: [412, 915, 2.6], tablet7: [600, 960, 2], tablet10h: [1280, 800, 1.5], coche: [1024, 600, 1] };
async function open(size, o = {}) {
  const [w, h, dpr] = SIZES[size];
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c, {}); const p = await c.newPage();
  if (o.clock) await p.clock.install({ time: o.clock });
  await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: o.theme ?? 'light', ...(o.ajustes ?? {}) }, ...(o.store ?? {}) }, insets: o.insets });
  await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(700); return p;
}
const shot = (p, name) => p.screenshot({ path: `${out}/${name}.png` });
const link = (p, u) => p.evaluate((u) => window.__atajo('link', u), u);
const which = process.env.ONLY ? new RegExp(process.env.ONLY) : /./;
for (const size of Object.keys(SIZES)) {
  if (which.test(`${size}:propuesta`)) {
    const p = await open(size, { clock: new Date('2026-12-22T11:00:00+01:00'), ajustes: { stopsFreq: 30 } });
    await link(p, 'geo:40.386611,-3.817744'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card', { timeout: 30000 });
    await p.click('text=Simular'); await p.waitForSelector('.sign', { timeout: 30000 }); await p.waitForTimeout(2500);
    await p.click('.sim >> text=×4'); await p.clock.fastForward('01:40:00');
    const card = p.locator('.prompt.stop');
    for (let i = 0; i < 14 && !(await card.count()); i++) { await p.waitForTimeout(1500); await p.clock.fastForward(21000); }
    await shot(p, `${size}-propuesta`);
    if (await card.count()) { await card.locator('text=Ver detalles').click(); await p.waitForTimeout(500); await shot(p, `${size}-detalles`); }
    await p.context().close();
  }
  if (which.test(`${size}:filtros`)) {
    const p = await open(size, { clock: new Date('2026-12-22T23:30:00+01:00') });
    await p.click('.sheet .grab').catch(() => {}); await p.waitForTimeout(300);
    await p.click('.cats >> text=Gasolineras'); await p.waitForSelector('.row .price', { timeout: 15000 });
    await shot(p, `${size}-gasolineras`);
    await p.click('[aria-label^=Filtros]'); await p.waitForTimeout(400); await shot(p, `${size}-filtros`);
    await p.context().close();
  }
  if (which.test(`${size}:plan`)) {
    const p = await open(size);
    const gpx = '<gpx><rte><name>Prueba</name><rtept lat="40.4235" lon="-3.6907"><name>Lejos</name></rtept><rtept lat="40.4150" lon="-3.6950"><name>Cerca</name></rtept><rtept lat="40.4100" lon="-3.7000"><name>Fin</name></rtept></rte></gpx>';
    await p.evaluate((t) => window.__atajo('opened', t), gpx); await p.waitForSelector('.route-card', { timeout: 30000 }); await p.waitForTimeout(800);
    await shot(p, `${size}-plan`);
    await p.context().close();
  }
  if (which.test(`${size}:pantallas`)) {
    const p = await open(size);
    for (const [name, steps] of [['ajustes', ['[aria-label=Ajustes]']], ['tuplan', ['[aria-label=Ajustes]', 'text=Tu plan']], ['diagnostico', ['[aria-label=Ajustes]', 'text=Diagnóstico de ubicación']]]) {
      for (const st of steps) await p.click(st);
      await p.waitForTimeout(500); await shot(p, `${size}-${name}`);
      await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(500);
    }
    await p.context().close();
  }
}
await b.close(); s.close?.(); process.exit(0);
