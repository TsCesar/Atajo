import { browser, serve } from '../harness/serve.mjs';
import { fakeAndroid, world } from './world.mjs';
const only = process.argv[2] ? new RegExp(process.argv[2]) : /./;
const s = await serve(process.cwd() + '/dist'), b = await browser();
export async function open(o = {}) {
  const c = await b.newContext({ viewport: { width: o.w ?? 393, height: o.h ?? 830 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c, o.world); const p = await c.newPage(); await fakeAndroid(p, { at: [-3.7038, 40.4168], ...o });
  p.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || /mapa:/.test(t)) console.log('  consola:', t.slice(0, 220)); }); p.on('pageerror', (e) => console.log('  ERROR', e.stack.slice(0, 500)));
  await p.goto(s.url); await p.waitForSelector('.find-box'); return p;
}
const shot = async (p, n) => { await p.waitForTimeout(900); await p.screenshot({ path: `/tmp/s-${n}.png` }); console.log('foto', n); };
const run = async (name, f) => { if (!only.test(name)) return; try { await f(); } catch (e) { console.log('FALLO', name, e.message.slice(0, 400)); } };
const pull = async (p, to = 330) => { await p.mouse.move(190, 698); await p.mouse.down(); for (let y = 690; y > to; y -= 40) { await p.mouse.move(190, y); await p.waitForTimeout(16); } await p.mouse.up(); await p.waitForTimeout(450); };
const light = { ajustes: { theme: 'light' } };
await run('inicio', async () => { const p = await open({ store: light }); await p.waitForTimeout(2500); await shot(p, 'inicio'); await pull(p); await shot(p, 'inicio2'); await p.context().close(); });
await run('buscar', async () => { const p = await open({ store: light }); await p.click('.find-box'); await shot(p, 'buscar0'); await p.fill('input[type=search]', 'museo'); await p.waitForSelector('.search .row'); await shot(p, 'buscar'); await p.click('.search .row >> nth=1'); await p.waitForTimeout(1500); await shot(p, 'sitio'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.waitForTimeout(1800); await shot(p, 'plan'); await p.context().close(); });
await run('gasolina', async () => { const p = await open({ store: light }); await p.waitForTimeout(800); await pull(p); await p.click('.cats button >> nth=0'); await p.waitForSelector('.row .price'); await p.waitForTimeout(1200); await shot(p, 'gasolina'); await p.context().close(); });
await run('marcha', async () => {
  const p = await open({ store: light }); await p.waitForTimeout(500);
  const go = async (to, sim = true) => { await p.evaluate((to) => window.__atajo('link', `geo:${to[1]},${to[0]}`), to); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.waitForTimeout(1200); await p.click(sim ? 'text=Simular' : 'text=Iniciar'); await p.waitForSelector('.sign'); };
  await go([-3.62, 40.4522]); await p.waitForTimeout(6000); await shot(p, 'marcha1'); await p.click('.sim button >> nth=2'); for (let i = 2; i <= 5; i++) { await p.waitForTimeout(9000); await shot(p, 'marcha' + i); }
  await p.click('.bar-eta'); await shot(p, 'menu'); await p.keyboard.press('Escape'); await p.click('.modal-head .btn'); await p.click('.fab.report'); await shot(p, 'avisar');
  console.log(await p.evaluate(() => window.__log.said.slice(0, 14))); await p.context().close(); });
const trip = async (p, to, sim = true) => { await p.evaluate((to) => window.__atajo('link', `geo:${to[1]},${to[0]}`), to); await p.waitForSelector('text=Cómo llegar'); await p.click('text=Cómo llegar'); await p.waitForSelector('.route-card'); await p.waitForTimeout(1500); await p.click(sim ? 'text=Simular' : 'text=Iniciar'); await p.waitForSelector('.sign'); };
await run('autovia', async () => { const p = await open({ at: [-3.86, 40.365], store: light }); await p.waitForTimeout(500);
  await trip(p, [-3.52, 40.465]); await p.click('.sim button >> nth=2'); let n = 0, al = 0, zo = 0;
  for (let i = 0; i < 260 && n < 3; i++) { await p.waitForTimeout(700); const st = await p.evaluate(() => ({ blue: !!document.querySelector('.sign.blue'), alert: document.querySelector('.alert')?.innerText, zone: /Media/.test(document.querySelector('.alert')?.innerText ?? '') })); if (st.alert && !al) { al = 1; await shot(p, 'alerta'); } if (st.zone && !zo) { zo = 1; await p.waitForTimeout(3000); await shot(p, 'tramo'); } if (st.blue) { n++; if (n === 1 || n === 3) await shot(p, 'azul' + n); await p.waitForTimeout(9000); } }
  await p.context().close(); });
await run('noche', async () => { const p = await open({ store: { ajustes: { theme: 'dark' } } }); await p.waitForTimeout(1500); await shot(p, 'noche1'); await trip(p, [-3.62, 40.4522]); await p.click('.sim button >> nth=2'); await p.waitForTimeout(9000); await shot(p, 'noche2'); await p.waitForTimeout(8000); await shot(p, 'noche3'); await p.context().close(); });
await run('tumbado', async () => { const p = await open({ w: 830, h: 393, store: light, insets: { top: 0, right: 0, bottom: 14, left: 34 } }); await p.waitForTimeout(1500); await shot(p, 'land1'); await trip(p, [-3.62, 40.4522]); await p.waitForTimeout(6000); await shot(p, 'land2'); await p.context().close(); });
await b.close(); s.close();
