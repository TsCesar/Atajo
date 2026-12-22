// Captura de una pantalla de la app con los datos de prueba: node test/harness/shot.mjs <salida.png> <pasos.json>
// pasos: [{click: selector} | {wait: selector} | {eval: código} | {sleep: ms}]; opciones en ATAJO_SHOT (JSON: w, h, dpr, store, theme)
import fs from 'node:fs';
import { browser, serve } from './serve.mjs';
import { fakeAndroid, world } from '../e2e/world.mjs';
const [out, stepsFile] = process.argv.slice(2);
const o = JSON.parse(process.env.ATAJO_SHOT ?? '{}'), steps = stepsFile ? JSON.parse(fs.readFileSync(stepsFile, 'utf8')) : [];
const s = await serve(process.env.ATAJO_DIST ?? process.cwd() + '/dist'), b = await browser();
const c = await b.newContext({ viewport: { width: o.w ?? 393, height: o.h ?? 830 }, deviceScaleFactor: o.dpr ?? 2, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
await world(c, o.world);
const p = await c.newPage();
if (o.clock) await p.clock.install({ time: new Date(o.clock) });
await fakeAndroid(p, { at: [-3.7038, 40.4168], store: { ajustes: { theme: o.theme ?? 'light' }, ...(o.store ?? {}) }, ...(o.android ?? {}) });
await p.goto(s.url); await p.waitForSelector('.find-box'); await p.waitForTimeout(800);
for (const st of steps) {
  if (st.click) await p.click(st.click);
  if (st.wait) await p.waitForSelector(st.wait, { timeout: 20000 });
  if (st.eval) await p.evaluate(st.eval);
  if (st.sleep) await p.waitForTimeout(st.sleep);
}
await p.waitForTimeout(400);
await p.screenshot({ path: out, fullPage: !!o.full });
await b.close(); s.close?.(); process.exit(0);
