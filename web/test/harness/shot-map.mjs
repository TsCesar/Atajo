import { browser, harness, mockTiles, serve } from './serve.mjs';
const out = '/tmp/h-map'; await harness('test/harness/map.ts', out); const s = await serve(out); const b = await browser();
for (const a of process.argv.slice(2)) {
  const [name, qs, size] = a.split('|'); const [w, h] = (size ?? '390x780').split('x').map(Number);
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); await mockTiles(c);
  const p = await c.newPage(); p.on('console', (m) => { const t = m.text(); if (!/GL Driver|GPU stall/.test(t)) console.log(name, t.slice(0, 300)); }); p.on('pageerror', (e) => console.log(name, 'ERROR', e.message));
  await p.goto(s.url + '/?' + qs); await p.waitForFunction('window.idle', null, { timeout: 90000 }).catch(() => console.log(name, 'sin idle')); await p.waitForTimeout(300);
  await p.screenshot({ path: `/tmp/${name}.png` }); await c.close();
}
await b.close(); s.close();
