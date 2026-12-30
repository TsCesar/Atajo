// Repasa todas las pantallas en teléfonos y tablets, de pie y tumbados, con gestos y con tres botones, y con la letra grande:
//   node test/e2e/pantallas.mjs [aparatos] [pantallas] [carpeta para capturas]
// En cada una se miran cosas que se pueden medir: nada se sale por los lados, ningún botón queda debajo de las barras del sistema ni
// tapado por otro, ningún texto se corta sin puntos suspensivos y todo lo que se pulsa es bastante grande para un dedo.
import fs from 'node:fs';
import { browser, serve } from '../harness/serve.mjs';
import { lugares, RUTA } from '../data/lugares.mjs';
import { region, world } from './world.mjs';
import { fakeAndroid } from './android.mjs';
import { IDIOMA, K, loose, PSEUDO, setLanguage, T } from '../harness/idioma.mjs';

const [devs = '.', views = '.', out = ''] = process.argv.slice(2), DEV = new RegExp(devs), VIEW = new RegExp(views);
const s = await serve(process.env.ATAJO_DIST), b = await browser();
/** ancho, alto, márgenes del sistema (arriba, derecha, abajo, izquierda), tamaño de letra */
const DEVICES = {
  'movil-gestos': [393, 830, [30, 0, 18, 0], 1], 'movil-3botones-letra-grande': [360, 640, [24, 0, 48, 0], 1.3], 'movil-tumbado': [800, 360, [24, 48, 0, 30], 1],
  'tablet8-de-pie': [800, 1280, [24, 0, 48, 0], 1], 'tablet8-tumbada': [960, 600, [24, 0, 48, 0], 1.15], 'tablet11-tumbada': [1280, 800, [24, 0, 48, 0], 1], 'plegable-abierto': [673, 841, [30, 0, 18, 0], 1],
};
const CAMION = { id: 'c1', name: 'Tráiler de la empresa', kind: 'articulado', height: 4, width: 2.55, length: 16.5, weight: 38, mma: 40, axle: 11.5, axles: 5, trailer: true, adr: { on: true, code: 'D', water: false }, euro: 'euro5', consumption: 31 };
const STORE = { sitios: { home: { id: 'h', name: 'Casa', at: [-3.7, 40.42] }, work: null, favs: [{ id: 'f', name: 'Taller de Ana y Compañía, S. L.', at: [-3.69, 40.43], address: 'Calle de prueba, 12' }], recents: [], parked: null }, camiones: { list: [CAMION], active: 'c1' } };
const Z = [-3.6828, 40.4378];

const cap = (p, t) => p.locator('.page-body .row', { has: p.locator(`.row-title:text-is("${T(t)}")`) }).first().click();
const back = (p) => p.evaluate(() => window.__atajo('back')), pause = async (p, ms = 350) => { await p.waitForTimeout(ms); await still(p); };
/** Lo que entra o sale moviéndose, ya en su sitio: a media animación un botón mide un punto de más. */
const still = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1200))]).then(() => {})).catch(() => {});
const home = async (p) => { for (let i = 0; i < 8 && (await p.locator('.page, .modal, .plan-top, .place').count()); i++) { await back(p); await pause(p, 200); } await p.waitForSelector('.find-box'); };
const settings = (t) => async (p) => { await p.click(`[aria-label="${T('Ajustes')}"]`); await p.waitForSelector('.page-head'); if (t) for (const x of t.split(' › ')) { await pause(p, 200); await cap(p, x); } await pause(p); };
const search = async (p, q, enter) => { await p.click('.find-box'); if (q) await p.fill('input[type=search]', q); if (enter) await p.keyboard.press('Enter'); };
const plan = async (p, mode) => { await p.evaluate((z) => window.__atajo('link', `geo:${z[1]},${z[0]}`), Z); await p.click(`text=${T('Cómo llegar')}`); if (mode) await p.click(`.modes button >> nth=${mode}`); await p.waitForSelector('.route-card', { timeout: 20000 }); await pause(p, 700); };
/** Abre del todo el panel de abajo; en un móvil tumbado no hay tirador: se desplaza entero. */
const more = async (p) => { if (await p.locator('.sheet .grab').isVisible()) await p.click('.sheet .grab'); await pause(p, 450); };
/** nombre → cómo se llega desde el inicio */
const VIEWS = {
  inicio: async () => {}, 'inicio-desplegado': async (p) => { await more(p); }, capas: async (p) => { await p.click(`[aria-label="${T('Capas del mapa')}"]`); await pause(p); },
  categorias: async (p) => { await more(p); await p.locator('.cats button').last().first().click(); await pause(p); },
  buscador: async (p) => { await search(p); await pause(p); }, 'buscador-escribiendo': async (p) => { await search(p, 'farmacia'); await pause(p, 1500); },
  resultados: async (p) => { await search(p, 'farmacias', true); await p.waitForSelector('.row[data-id]', { timeout: 15000 }); await pause(p, 700); },
  ficha: async (p) => { await p.evaluate(() => window.__atajo('link', 'geo:40.4235,-3.6907?q=40.4235,-3.6907(Café de la Prueba)')); await p.waitForSelector(`text=${T('Cómo llegar')}`); await pause(p); },
  'que-ver': async (p) => { await p.locator('.hero-sights').first().click(); await p.waitForSelector('.xcard', { timeout: 20000 }); await pause(p, 600); },
  'que-ver-ficha': async (p) => { await p.locator('.hero-sights').first().click(); await p.waitForSelector('.xcard', { timeout: 20000 }); await p.locator('.xcard').first().click(); await p.waitForSelector(`text=${T('Cómo llegar')}`); await pause(p, 600); },
  viaje: async (p) => { await p.locator('.hero-sights').first().click(); await p.waitForSelector('.xcard', { timeout: 20000 }); await p.click('.xtools .btn >> nth=0'); await pause(p, 600); },
  'ruta-coche': (p) => plan(p), 'ruta-camion': (p) => plan(p, 4),
  'camion-jornada': async (p) => { await plan(p, 4); await p.locator(`.row:has-text("${T('Tiempos de conducción y costes')}")`).first().click(); await pause(p); },
  navegando: async (p) => { await plan(p); await p.click(`text=${T('Simular')}`); await p.waitForSelector('.sign'); await pause(p, 900); }, 'navegando-menu': async (p) => { await plan(p); await p.click(`text=${T('Simular')}`); await p.waitForSelector('.sign'); await p.click('.bar-eta'); await pause(p); },
  'navegando-avisar': async (p) => { await plan(p); await p.click(`text=${T('Simular')}`); await p.waitForSelector('.sign'); await p.locator(`[aria-label="${T('Avisar de algo en la carretera')}"]`).first().click(); await pause(p); },
  ajustes: settings(''), ...Object.fromEntries(['General', 'Navegación', 'Vehículo', 'Mapas y descargas', 'Tráfico y alertas', 'Voz y sonidos', 'Paradas inteligentes', 'Atajo Explore', 'Apariencia', 'Privacidad y permisos', 'Almacenamiento y rendimiento', 'Información de la aplicación'].map((t) => [`ajustes-${t.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-')}`, settings(t)])),
  'mapas-sin-conexion': async (p) => { await settings('Mapas y descargas › Mapas sin conexión')(p); await p.waitForSelector('.set .sec'); await pause(p); },
  vehiculos: async (p) => { await settings('Vehículo')(p); await p.locator('.page-body .row:has-text("Tráiler de la empresa")').first().click(); await pause(p); },
  'vehiculo-editar': async (p) => { await settings('Vehículo')(p); await p.locator('.page-body .row:has-text("Tráiler de la empresa")').first().click(); await pause(p); await p.locator('.page-body .row:has-text("Tráiler de la empresa")').first().locator('button').last().click(); await pause(p); },
  licencias: async (p) => { await settings('Información de la aplicación')(p); await p.locator(`.page-body .row:has-text("${T('Atribuciones y licencias de los datos')}")`).first().click(); await pause(p); },
  ubicacion: settings('Navegación › Diagnóstico de ubicación'),
  // Lo que solo se ve a veces: sin red, con la red mal, con el mapa movido, con un aviso de dos líneas
  'sin-conexion': async (p) => { await net(p, 'none'); await p.waitForSelector('.offline'); await pause(p); },
  'sin-conexion-resultados': async (p) => { await VIEWS.resultados(p); await net(p, 'none'); await p.waitForSelector('.offline'); await moveMap(p); await p.waitForSelector('.here-btn', { timeout: 6000 }).catch(() => {}); await pause(p, 600); },
  'buscar-aqui': async (p) => { await VIEWS.resultados(p); await moveMap(p); await p.waitForSelector('.here-btn', { timeout: 6000 }); await pause(p, 600); },
  'ruta-sin-conexion': async (p) => { await plan(p); await net(p, 'none'); await pause(p, 900); }, 'ficha-sin-conexion': async (p) => { await VIEWS.ficha(p); await net(p, 'none'); await pause(p, 700); },
  'navegando-sin-conexion': async (p) => { await VIEWS.navegando(p); await net(p, 'none'); await pause(p, 1200); },
  'sin-ubicacion': async (p) => { await p.evaluate(() => window.__atajo('locstatus', { granted: true, fine: true, enabled: false })); await pause(p, 900); },
  'ubicacion-antigua': async (p) => { await p.evaluate(() => window.__atajo('loc', { lat: 40.4168, lng: -3.7038, acc: 900, speed: 0, brg: -1, t: Date.now() - 40 * 60e3, src: 'last' })); await pause(p, 900); },
};
const net = (p, type) => p.evaluate((type) => window.__atajo('net', type === 'none' ? { online: false, type } : { online: true, validated: true, type }), type);
/** Arrastra el mapa por la parte que se ve. */
const moveMap = async (p) => { const { x, y } = await p.evaluate(() => { const W = innerWidth, H = innerHeight; for (let y = H * 0.25; y < H * 0.9; y += 12) for (let x = W * 0.92; x > W * 0.3; x -= 12) if (document.elementFromPoint(x, y)?.closest('.maplibregl-canvas-container')) return { x, y }; return { x: W / 2, y: H / 3 }; }); await p.mouse.move(x, y); await p.mouse.down(); const step = await p.evaluate(() => innerWidth * 0.06); for (let i = 1; i <= 6; i++) { await p.mouse.move(x - i * step, y - i * 5); await pause(p, 30); } await p.mouse.up(); };

/** Lo que se puede medir de una pantalla. */
const audit = (p, ins) => p.evaluate(([T, R, B, L]) => {
  const W = innerWidth, H = innerHeight, bad = [], name = (el) => (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const seen = (el) => { let r = el.getBoundingClientRect(), v = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (c.visibility === 'hidden' || +c.opacity < 0.1) return null; if (/(hidden|auto|scroll|clip)/.test(c.overflow + c.overflowY + c.overflowX)) { const q = a.getBoundingClientRect(); v = { l: Math.max(v.l, q.left), t: Math.max(v.t, q.top), r: Math.min(v.r, q.right), b: Math.min(v.b, q.bottom) }; } } return v; };
  const sideways = (el) => { for (let a = el; a && a !== document.body; a = a.parentElement) if (/(auto|scroll)/.test(getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth + 2) return a; return null; };
  // Lo que está dentro de una lista que todavía baja no queda tapado: se desplaza
  const rolls = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) if (/(auto|scroll)/.test(getComputedStyle(a).overflowY) && a.scrollTop + a.clientHeight < a.scrollHeight - 3) return true; return false; };
  // Valores sin rellenar y códigos internos («ZZ» es el paquete de lo más conocido del mundo)
  const raro = /(^|[\s(«:,·])(undefined|null|NaN|ZZ|\[object \w+\])(?=$|[\s)»:,.·])/m.exec(document.body.innerText); if (raro) bad.push(`texto que no debería leerse: ${raro[2]}`);
  if (document.documentElement.scrollWidth > W + 1) bad.push(`la página entera se desplaza de lado (${document.documentElement.scrollWidth} de ${W})`);
  for (const el of document.querySelectorAll('.page-body, .sheet-body, .modal-scroll, .modal, .areas')) if (el.scrollWidth > el.clientWidth + 2) { const w = [...el.querySelectorAll('*')].filter((x) => x.getBoundingClientRect().right > el.getBoundingClientRect().right + 2 && (sideways(x) ?? el) === el).slice(0, 2).map((x) => `${x.tagName.toLowerCase()}.${String(x.className.baseVal ?? x.className).slice(0, 20)} «${x.textContent.trim().slice(0, 24)}»`); bad.push(`«${el.className.toString().slice(0, 24)}» se desplaza de lado (${el.scrollWidth} de ${el.clientWidth}): ${w.join(', ')}`); }
  for (const el of document.querySelectorAll('button, a[href], input, select, textarea, [role=button]')) {
    const full = el.getBoundingClientRect(), v = seen(el), c = getComputedStyle(el);
    if (!v || c.visibility === 'hidden' || full.width < 1) continue;
    const x = { l: Math.max(v.l, 0), t: Math.max(v.t, 0), r: Math.min(v.r, W), b: Math.min(v.b, H) };
    if (x.r - x.l < 6 || x.b - x.t < 6) continue;
    if ((full.left < -1 || full.right > W + 1) && !sideways(el)) bad.push(`se sale por un lado: ${name(el)} [${Math.round(full.left)} a ${Math.round(full.right)} de ${W}]`);
    const hit = document.elementFromPoint((x.l + x.r) / 2, (x.t + x.b) / 2), mine = hit && (el === hit || el.contains(hit) || hit.contains(el) || (el.labels && [...el.labels].some((l) => l.contains(hit))));
    if (!mine) { const o = hit?.closest('button, a[href], input, select, .bar, .page-head'); if (hit && o && !o.contains(el) && !(o.closest('.sheet') && !el.closest('.sheet')) && !document.querySelector('.modal') && !document.querySelector('.page') && !rolls(el)) bad.push(`tapado: ${name(el)} bajo ${name(o).slice(0, 24)}`); continue; }
    if ((x.b > H - B + 6 && !rolls(el)) || x.t < T - 6 || x.l < L - 6 || x.r > W - R + 6) bad.push(`bajo las barras: ${name(el)} [${Math.round(x.l)},${Math.round(x.t)}–${Math.round(x.r)},${Math.round(x.b)}]`);
    // Tamaño: 40 px como poco en los dos sentidos (un enlace dentro de un párrafo o el botón de una fila cuentan con lo de alrededor)
    const row = el.closest('.row, label, .toggle, p'), q = row && el.tagName !== 'BUTTON' ? row.getBoundingClientRect() : full;
    // Las burbujas de los tiempos en el mapa y el aviso de autoría son más bajos a propósito
    if (el.tagName !== 'A' && !el.closest('.row-hit, .maplibregl-marker, .credit, .grab') && (q.width < 38 || q.height < 38) && Math.abs(full.height - (x.b - x.t)) < 2) bad.push(`pequeño para el dedo: ${name(el)} [${Math.round(q.width)}×${Math.round(q.height)}]`);
  }
  for (const el of document.querySelectorAll('.page *, .sheet *, .nav *, .modal *, .find-box *, .plan-top *')) {
    if (el.children.length && ![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) continue;
    const c = getComputedStyle(el), t = el.textContent.trim();
    if (!t || !/(hidden|clip)/.test(c.overflowX) || c.textOverflow === 'ellipsis' || c.webkitLineClamp !== 'none') continue;
    const v = seen(el); if (!v || v.r - v.l < 4 || v.b - v.t < 4) continue;
    if (el.scrollWidth > el.clientWidth + 2) bad.push(`texto cortado: ${t.slice(0, 40)}`);
  }
  // Texto más alto que la caja que lo pinta: se lee por encima y por debajo de ella
  for (const el of document.querySelectorAll('.app *')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()); if (!own.length || el.closest('svg, .maplibregl-map')) continue;
    const c = getComputedStyle(el), r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || c.visibility === 'hidden' || (c.backgroundColor === 'rgba(0, 0, 0, 0)' && c.boxShadow === 'none')) continue;
    const g = document.createRange(); for (const n of own) { g.selectNodeContents(n); const q = g.getBoundingClientRect(); if (q.height && (q.top < r.top - 4 || q.bottom > r.bottom + 4 || q.right > r.right + 3)) { bad.push(`el texto no cabe en su caja: ${name(el)} [${Math.round(q.width)}×${Math.round(q.height)} en ${Math.round(r.width)}×${Math.round(r.height)}]`); break; } }
  }
  // El rótulo de una opción no se mete debajo de su control
  for (const box of document.querySelectorAll('.app .field, .app .row, .app .toggle')) {
    if (!seen(box)) continue;
    const g = document.createRange(), ctl = [...box.querySelectorAll('select, input, .switch, .r-end > *')].map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width > 4);
    for (const el of box.querySelectorAll('span, b, small')) for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.data.trim() || ctl.some(([e]) => e.contains(el))) continue;
      g.selectNodeContents(n); const q = g.getBoundingClientRect(), hit = getComputedStyle(el).overflowX === 'visible' && ctl.find(([, r]) => Math.min(q.right, r.right) - Math.max(q.left, r.left) > 3 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 3);
      if (hit) bad.push(`el rótulo se mete debajo de su control: ${n.data.trim().slice(0, 40)}`);
    }
  }
  // Lo que flota sobre el mapa no se pisa entre sí
  const FLOAT = '.offline, .here-btn, .chip-w, .toast, .plan-top, .recenter, .card-loc, .fabs .fab, .nav-status, .sign, .offline-route, .speed, .lanes, .bar, .voice-pill, .cam, .alert, .land > .sheet', f = document.querySelector('.page, .modal') ? [] : [...document.querySelectorAll(FLOAT)].filter((e) => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return r.width > 4 && r.height > 4 && c.visibility !== 'hidden' && +c.opacity > 0.05 && r.bottom > 0 && r.top < H; });
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) {
    if (f[i].contains(f[j]) || f[j].contains(f[i])) continue;
    const a = f[i].getBoundingClientRect(), z = f[j].getBoundingClientRect(), w = Math.min(a.right, z.right) - Math.max(a.left, z.left), h = Math.min(a.bottom, z.bottom) - Math.max(a.top, z.top);
    if (w > 4 && h > 4) bad.push(`se pisan: ${name(f[i])} (.${f[i].className.toString().split(' ')[0]}) y ${name(f[j])} (.${f[j].className.toString().split(' ')[0]}) [${Math.round(w)}×${Math.round(h)}]`);
  }
  return [...new Set(bad)];
}, ins);

if (out) fs.mkdirSync(out, { recursive: true });
let total = 0, looked = 0, passing = 0; const sueltos = new Map();
for (const [dev, [w, h, ins, ts]] of Object.entries(DEVICES)) {
  if (!DEV.test(dev)) continue;
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, locale: 'es-ES', timezoneId: 'Europe/Madrid' });
  await world(c, { datos: lugares, mundo: true, senderos: { 900: RUTA } });
  const p = await c.newPage(), errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await setLanguage(p); await fakeAndroid(p, { at: [-3.7038, 40.4168], insets: { top: ins[0], right: ins[1], bottom: ins[2], left: ins[3] }, store: { ajustes: { theme: 'light', textScale: ts }, ...STORE }, regions: { installed: region ? [{ ...region, disk: 9e6 }] : [], step: 0.2 } });
  for (const [view, go] of Object.entries(VIEWS)) {
    if (!VIEW.test(view)) continue;
    await p.goto(s.url); await p.waitForSelector('.find-box'); await pause(p, 700);
    let l;
    // Arriba del todo y al final de la lista: lo que se queda bajo las barras solo se ve allí
    const twice = async () => { const a = await audit(p, ins); await p.evaluate(() => { for (const e of document.querySelectorAll('.page-body, .sheet-body, .modal-scroll')) e.scrollTop = e.scrollHeight; }); await pause(p, 250); return [...new Set([...a, ...(await audit(p, ins))])]; };
    try { await go(p); looked++; if (out) await p.screenshot({ path: `${out}/${dev}-${view}.png` }); if (PSEUDO) for (const x of await loose(p)) if (!sueltos.has(x)) sueltos.set(x, view); l = await twice();
      // Un equipo cargado puede pillarla a medio moverse. Lo que sigue ahí segundo y medio después es un fallo; lo que no, se apunta aparte y no se esconde
      if (l.length) { await p.evaluate(() => { for (const e of document.querySelectorAll('.page-body, .sheet-body, .modal-scroll')) e.scrollTop = 0; }); await pause(p, 1500); const z = await twice(), gone = l.filter((x) => !z.includes(x)); if (gone.length) { passing += gone.length; console.log(`(solo un momento) ${dev} · ${view}: ${gone.join(' | ')}`); } l = z; }
    } catch (e) { l = [`NO SE HA PODIDO LLEGAR: ${e.message.split('\n')[0]}`]; }
    if (errs.length) l.push(...errs.splice(0).map((x) => `error de JavaScript: ${x}`));
    total += l.length;
    if (l.length) console.log(`${dev} · ${view}\n   ${l.slice(0, 12).join('\n   ')}${l.length > 12 ? `\n   … y ${l.length - 12} más` : ''}`);
  }
  await c.close();
}
if (PSEUDO) console.log(`Fuera de los mensajes:\n   ${[...sueltos].map(([x, v]) => `${v}: ${x}`).join('\n   ')}`);
console.log(`${looked} pantallas miradas${IDIOMA === 'es' ? '' : ` en ${IDIOMA}`}, ${total} problemas${passing ? ` (${passing} cosas más que solo se vieron un momento, mientras se movían)` : ''}`);
await b.close(); s.close(); process.exit(total ? 1 : 0);
