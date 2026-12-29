/** Posición y navegación sin señal: túneles con curvas, cielo tapado, esperas, viajes retomados y cambios de ruta a ciegas (RC4, §7). */
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { fetchRoutes, HASTE_MS, setOfflineRouting } from '../../src/api/routing.ts';
import { NavEngine } from '../../src/nav/engine.ts';
import { JumpFilter, qualityOf, usable } from '../../src/nav/fixes.ts';
import { alongTurns } from '../../src/nav/turns.ts';
import { trouble, type WhereInput } from '../../src/nav/where.ts';
import { exploreTrouble, navTrouble } from '../../src/ui/where.ts';
import { netInfo } from '../../src/state/net.ts';
import type { Fix, Route } from '../../src/types.ts';
import { angDiff, Line, offset, type LngLat } from '../../src/util/geo.ts';
import { real } from './valhalla.fixture.ts';

const T0 = 1_800_000_000_000;
/** Carretera a tramos: [metros, grados que gira en ese tramo]. */
function road(parts: [number, number][], o: { tunnel?: [number, number]; limit?: number; stops?: number[] } = {}): Route {
  const pts: LngLat[] = [[-5, 42]]; let brg = 90;
  for (const [m, turn] of parts) { const n = Math.round(m / 20); for (let i = 0; i < n; i++) { brg += turn / n; pts.push(offset(pts[pts.length - 1], (brg + 360) % 360, m / n)); } }
  const line = new Line(pts), n = pts.length, stops = [...(o.stops ?? []), line.length];
  return {
    id: 'r', mode: 'car', line, distance: line.length, duration: line.length / 25, live: false, delay: 0, roads: [{ d: 0, refs: ['A-6'], motorway: false }], limits: new Int16Array(n).fill(o.limit ?? 100),
    times: Float64Array.from({ length: n }, (_, i) => line.cum[i] / 25), laneHints: [], tunnels: o.tunnel ? [o.tunnel] : [], tolls: [], ferry: false, motorwayShare: 0, stops, summary: 'A-6', source: 'offline',
    steps: [{ type: 'depart', d: 0, refs: [], motorway: false }, ...(o.stops ?? []).map((d, i) => ({ type: 'waypoint', d, refs: [], motorway: false, stop: i })), { type: 'arrive', d: line.length, refs: [], motorway: false }],
  } as unknown as Route;
}
const fixAt = (r: Route, d: number, t: number, v: number, o: Partial<Fix> & { side?: number } = {}): Fix => { const q = r.line.at(d), p = o.side ? offset(q.p, (q.brg + 90) % 360, o.side) : q.p; const { side: _s, ...x } = o; return { lng: p[0], lat: p[1], acc: 5, speed: v, brg: q.brg, t, ...x }; };
/** Lo que giraría de verdad el coche al recorrer la ruta, tramo a tramo (el giroscopio lo mide sin saber dónde está). */
const yawAt = (r: Route) => { const out: number[] = [0]; let h = r.line.at(0).brg; for (let d = 5; d <= r.line.length; d += 5) { const b = r.line.at(d).brg; out.push(out[out.length - 1] + angDiff(h, b)); h = b; } return (d: number) => out[Math.min(out.length - 1, Math.round(d / 5))]; };

const CURVY: [number, number][] = [[900, 0], [400, 70], [350, 0], [400, -80], [350, 0], [300, 60], [1200, 0]];
function through(gyro: boolean, inside: number, limit = 100) {
  const r = road(CURVY, { tunnel: [800, 2800], limit }), yaw = yawAt(r), e = new NavEngine(r, {}), out: { err: number; unc: number; real: number }[] = [];
  let t = T0, d = 0, off = 0; (e as any).o.onOffRoute = () => off++;
  for (; d < 3200; t += 1000) {
    const blind = d > 850 && d < 2750; d += blind ? inside : 25;
    if (gyro) e.setTurn(yaw(d) + (d % 7) * 0.2, t);
    const s = blind ? e.tick(t) : e.update(fixAt(r, d, t, 25));
    if (blind && s.estimated) out.push({ err: Math.abs(s.d - d), unc: s.uncertainty, real: d });
    if (!blind) assert.ok(Math.abs(s.d - d) < 15, `con señal, ${Math.round(s.d - d)} m en ${Math.round(d)}`);
  }
  assert.equal(off, 0);
  return out;
}

test('túnel con curvas: el giro del coche corrige la posición calculada cuando se va más despacio de lo previsto', () => {
  const plain = through(false, 14), gyro = through(true, 14), worst = (x: typeof plain) => Math.max(...x.map((s) => s.err)), mean = (x: typeof plain) => x.reduce((a, s) => a + s.err, 0) / x.length;
  assert.ok(worst(plain) > 500, `sin giroscopio, ${Math.round(worst(plain))} m`);
  assert.ok(mean(gyro) < mean(plain) * 0.45, `media ${Math.round(mean(gyro))} m con giroscopio y ${Math.round(mean(plain))} sin él`);
  // La última curva acaba en 2700: al salir, se sabe por dónde se va
  assert.ok(gyro[gyro.length - 1].err < 160, `al final, ${Math.round(gyro[gyro.length - 1].err)} m`);
  assert.ok(gyro.every((s) => s.unc >= 12), 'nunca se presenta como exacta');
});

test('en recta el giro no dice nada, y si el móvil se mueve con la mano no se le hace caso', () => {
  const straight = road([[4000, 0]]), curve = road(CURVY);
  assert.equal(alongTurns(straight.line, 500, 1500, 0, 400), null);
  assert.equal(alongTurns(straight.line, 500, 1500, 35, 400), null);
  assert.equal(alongTurns(curve.line, 0, 1100, -150, 300), null, 'un giro que no cuadra con ningún sitio');
  const hit = alongTurns(curve.line, 0, 1200, 35, 300); // a media curva de 70 grados: hacia el metro 1100
  assert.ok(hit && Math.abs(hit.d - 1100) < 30 && hit.slack < 60, JSON.stringify(hit));
});

test('sin satélites, las posiciones de antenas no sacan de la ruta dentro de un túnel', () => {
  for (const sky of [true, false]) {
    const r = road([[6000, 0]], { tunnel: [1000, 4000], limit: 80 }); let off = 0, t = T0, d = 0;
    const e = new NavEngine(r, { onOffRoute: () => off++ });
    for (; d < 4500; t += 1000) {
      const blind = d > 1000 && d < 4000; d += 20;
      if (sky) e.setSky(blind ? 0 : 11, t);
      // Dentro, el teléfono da la posición de una antena, a 90 m de la carretera, y dice que falla 45
      const s = e.update(blind ? fixAt(r, d, t, 0, { side: 90, acc: 45, speed: null, brg: null }) : fixAt(r, d, t, 20));
      if (sky && blind && d > 1200) { assert.equal(s.gps, 'estimated'); assert.ok(Math.abs(s.d - d) < s.uncertainty + 25, `${Math.round(s.d - d)} ± ${s.uncertainty}`); }
    }
    assert.equal(off > 0, !sky, sky ? 'desvío falso' : 'sin saber de satélites esto sí parecía un desvío');
  }
});

test('sin ninguna posición buena se espera: ni la de las antenas ni la del principio de la ruta valen', () => {
  const r = road([[3000, 0]]), e = new NavEngine(r, {});
  let s = e.tick(T0); assert.equal(s.gps, 'waiting'); assert.equal(s.silent, 0);
  s = e.update(fixAt(r, 600, T0 + 1000, 0, { acc: 900, speed: null })); assert.equal(s.gps, 'waiting', 'una de antenas no basta'); assert.equal(s.d, 0);
  s = e.update(fixAt(r, 30, T0 + 5000, 8)); assert.equal(s.gps, 'ok'); assert.ok(Math.abs(s.d - 30) < 5);
});

test('parado sin señal (un garaje): se dice que es la última posición y desde cuándo, no que se está ahí', () => {
  const r = road([[3000, 0]]), e = new NavEngine(r, {}); let t = T0;
  for (let d = 0; d < 300; d += 10, t += 1000) e.update(fixAt(r, d, t, 10));
  for (let i = 0; i < 4; i++, t += 1000) e.update(fixAt(r, 300, t, 0));
  assert.equal(e.tick(t + 3000).gps, 'ok'); let s = e.tick(t + 90_000); assert.equal(s.gps, 'lost'); assert.ok(s.silent > 88_000);
  s = e.update(fixAt(r, 310, t + 95_000, 5)); assert.equal(s.gps, 'ok'); assert.equal(s.silent, 0);
});

test('en marcha sin señal y fuera de un túnel: no se avanza a ciegas sin fin, y la duda sigue creciendo', () => {
  const r = road([[20000, 0]]), e = new NavEngine(r, {}); let t = T0, d = 0;
  for (; d < 1000; t += 1000) { d += 25; e.update(fixAt(r, d, t, 25)); }
  const seen: { d: number; u: number }[] = []; for (let i = 0; i < 60; i++, t += 1000) { const s = e.tick(t); seen.push({ d: s.d, u: s.uncertainty }); assert.notEqual(i > 9 ? s.gps : 'estimated', 'ok'); }
  assert.ok(seen.at(-1)!.d < d + 560, `ha avanzado ${Math.round(seen.at(-1)!.d - d)} m`);
  assert.ok(seen.at(-1)!.u > seen[30].u + 300, `margen ${seen[30].u} → ${seen.at(-1)!.u}`);
  assert.ok(Math.abs(d + 60 * 25 - seen.at(-1)!.d) <= seen.at(-1)!.u, 'el margen cubre lo que se ha podido recorrer');
});

test('la app dormida cinco minutos en marcha: no se da por hecho que se ha seguido igual', () => {
  const r = road([[30000, 0]], { tunnel: [900, 29000] }), e = new NavEngine(r, {}); let t = T0, d = 0;
  for (; d < 1000; t += 1000) { d += 25; e.update(fixAt(r, d, t, 25)); }
  const s = e.tick(t + 300_000);
  assert.ok(s.d < d + 320, `salta ${Math.round(s.d - d)} m`); assert.ok(s.uncertainty > 150, `margen ${s.uncertainty}`);
  // Y al volver la señal 7 km más adelante, se encuentra sin dar la ruta por perdida
  let off = 0; (e as any).o.onOffRoute = () => off++; let x = s; for (let i = 0; i < 6; i++) x = e.update(fixAt(r, 7500 + i * 25, t + 301_000 + i * 1000, 25));
  assert.ok(off === 0 && x.gps === 'ok' && Math.abs(x.d - 7625) < 20, `en ${Math.round(x.d)}, desvíos ${off}`);
});

test('viaje retomado a mitad: la primera posición dice por dónde se va y qué paradas quedan atrás', () => {
  const r = road([[4000, 0], [600, 90], [8000, 0]], { stops: [3000, 9000] }), said: string[] = []; let stops = 0, off = 0;
  const e = new NavEngine(r, { say: (u) => said.push(u.text), onStop: () => stops++, onOffRoute: () => off++ });
  e.resume(); assert.equal(e.tick(T0).gps, 'waiting');
  let s = e.update(fixAt(r, 6500, T0 + 1000, 25)); assert.ok(Math.abs(s.d - 6500) < 10, `en ${s.d}`); assert.equal(s.stopsDone, 1); assert.equal(stops, 0, 'no anuncia una parada de hace rato');
  for (let i = 1; i < 5; i++) s = e.update(fixAt(r, 6500 + i * 25, T0 + 1000 + i * 1000, 25));
  assert.equal(off, 0); assert.ok(!said.some((x) => /destino|llegado/i.test(x)));
  // Lejos de la ruta no se fuerza nada: sigue el camino normal de un desvío
  const far = new NavEngine(r, { onOffRoute: () => off++ }); far.resume(); for (let i = 0; i < 6; i++) far.update(fixAt(r, 6500 + i * 25, T0 + i * 1000, 25, { side: 900 })); assert.equal(off, 1);
});

test('la ruta cambia sin señal: la posición sigue siendo calculada, con la duda que ya llevaba', () => {
  const r = road([[9000, 0]], { tunnel: [900, 8000] }), a = new NavEngine(r, {}); let t = T0, d = 0;
  for (; d < 1000; t += 1000) { d += 25; a.update(fixAt(r, d, t, 25)); }
  let s = a.tick(t); for (let i = 0; i < 30; i++, t += 1000) s = a.tick(t);
  const from = r.line.at(s.d).p, rest = { ...r, line: new Line([from, ...r.line.coords.filter((_, i) => r.line.cum[i] > s.d)]) } as Route, b = new NavEngine({ ...rest, stops: [rest.line.length], limits: new Int16Array(rest.line.coords.length).fill(100), times: Float64Array.from(rest.line.cum, (x) => x / 25), tunnels: [[0, 6000]] }, {});
  const x = b.adopt(a, t); assert.equal(x.gps, 'estimated'); assert.ok(x.uncertainty >= s.uncertainty, `${s.uncertainty} → ${x.uncertainty}`); assert.ok(x.d < 30, `empieza en ${x.d}`);
  const y = b.tick(t + 4000); assert.ok(y.d > x.d + 50 && y.gps === 'estimated', 'sigue avanzando');
});

test('posiciones que no valen: coordenadas imposibles, sin precisión o con la hora adelantada', () => {
  const ok: Fix = { lat: 42, lng: -5, acc: 8, speed: 3, brg: null, t: T0 };
  assert.ok(usable(ok, T0));
  for (const bad of [{ lat: NaN }, { lat: 0, lng: 0 }, { lat: 91 }, { lng: 200 }, { acc: 0 }, { acc: NaN }, { acc: 500_000 }, { t: T0 + 7200e3 }]) assert.ok(!usable({ ...ok, ...bad }, T0), JSON.stringify(bad));
});

test('en marcha, una posición de hace un cuarto de minuto ya no es actual; parado, sí', () => {
  const f: Fix = { lat: 42, lng: -5, acc: 8, speed: 25, brg: 90, t: T0 };
  assert.equal(qualityOf(f, T0 + 5000, true), 'gps'); assert.equal(qualityOf(f, T0 + 15_000, true), 'old'); assert.equal(qualityOf({ ...f, speed: 0 }, T0 + 15_000, true), 'gps'); assert.equal(qualityOf({ ...f, speed: 0 }, T0 + 60_000, true), 'old');
});

test('una posición «precisa» que aparece de golpe a 30 km no se cree a la primera; dos que coinciden, sí', () => {
  const j = new JumpFilter(), a: Fix = { lat: 42.6, lng: -5.57, acc: 6, speed: 14, brg: 90, t: T0 }, far = (i: number, v = 14): Fix => ({ ...a, lat: 42.33, lng: -5.6 + (i * v) / 82_000, t: T0 + 1000 + i * 1000 });
  assert.equal(j.accept(a, far(0)), false); assert.equal(j.accept(a, far(1)), true, 'la segunda coincide con la primera: era verdad');
  const k = new JumpFilter(); assert.equal(k.accept(a, far(0)), false); assert.equal(k.accept(a, { ...a, lng: a.lng + 0.0002, t: T0 + 2000 }), true, 'la buena sigue valiendo'); assert.equal(k.accept(a, far(1)), false, 'y el salto vuelve a empezar de cero');
  assert.equal(new JumpFilter().accept(a, { ...far(0), t: T0 + 3600e3 }), true, 'tras una hora sin señal se ha podido ir lejos');
});

test('recalcular en marcha con la red colgada: a los pocos segundos vale la ruta que calcula el teléfono', async () => {
  const real0 = globalThis.fetch; let asked = 0, cut = 0;
  globalThis.fetch = ((_: string, o?: RequestInit) => new Promise((_ok, no) => { asked++; o?.signal?.addEventListener('abort', () => { cut++; no(new DOMException('x', 'AbortError')); }); })) as typeof fetch;
  const net0 = netInfo.value; netInfo.value = { online: true }; mock.timers.enable({ apis: ['setTimeout'] });
  const flush = async () => { for (let i = 0; i < 6; i++) await new Promise((ok) => setImmediate(ok)); };
  try {
    setOfflineRouting(async () => real);
    const q = { stops: [[-3.7, 40.4], [-3.69, 40.42]] as LngLat[], mode: 'car' as const, avoid: { tolls: false, motorways: false, ferries: false, unpaved: false } };
    let got: Route[] | null = null; const p = fetchRoutes({ ...q, urgent: true }).then((r) => (got = r));
    await flush(); mock.timers.tick(HASTE_MS - 500); await flush(); assert.equal(got, null, 'antes se espera a los servidores'); assert.equal(asked, 1);
    mock.timers.tick(600); await flush(); await p; assert.equal(got![0].source, 'offline'); assert.equal(cut, 1, 'la petición colgada se corta');
    // Sin región descargada no hay atajo: se sigue esperando a la red
    setOfflineRouting(async () => null); got = null; let failed: unknown = null; void fetchRoutes({ ...q, urgent: true }).then((r) => (got = r), (e) => (failed = e));
    await flush(); mock.timers.tick(HASTE_MS + 100); await flush(); assert.equal(got, null); assert.equal(failed, null);
  } finally {
    globalThis.fetch = real0; netInfo.value = net0; setOfflineRouting(null); mock.timers.reset();
  }
});

// --- RC5, §14: el GPS y el internet son dos cosas distintas (RC4-026 y RC4-033) ---
const FIX: Fix = { lat: 42.6, lng: -5.57, acc: 6, speed: 0, brg: null, t: T0, src: 'gps' };
const where = (o: Partial<WhereInput> = {}): WhereInput => ({ status: 'ok', fix: FIX, now: T0 + 1000, precise: true, gps: true, sky: { used: 9, view: 20, strong: 11, t: T0 }, saver: false, ...o });
test('siete causas distintas de no saber dónde se está, y ninguna es el internet', () => {
  const later = T0 + 90_000, blind = { used: 0, view: 0, strong: 0, t: later };
  assert.equal(trouble(where()), null, 'una posición de ahora y buena no tiene nada que explicar');
  assert.equal(trouble(where({ status: 'denied' })), 'denied');
  assert.equal(trouble(where({ status: 'off' })), 'off');
  assert.equal(trouble(where({ gps: false, now: later })), 'nets', 'solo redes');
  assert.equal(trouble(where({ gps: false, fix: { ...FIX, src: 'network', acc: 900 } })), 'nets');
  assert.equal(trouble(where({ precise: false, fix: { ...FIX, acc: 1500 } })), 'approx');
  assert.equal(trouble(where({ fix: { ...FIX, acc: 400 } })), 'rough');
  assert.equal(trouble(where({ now: later, sky: blind })), 'sky');
  assert.equal(trouble(where({ now: later, sky: { used: 0, view: 9, strong: 2, t: later } })), 'weak');
  assert.equal(trouble(where({ now: later, sky: { used: 7, view: 18, strong: 9, t: later } })), 'old', 'satélites de sobra y ninguna posición nueva: es el receptor, no el cielo');
  assert.equal(trouble(where({ fix: null, status: 'searching', sky: blind, now: later })), 'first');
  assert.equal(trouble(where({ now: later, sky: null, saver: true })), 'saver');
  // Un recuento viejo no dice nada de ahora
  assert.equal(trouble(where({ now: later, sky: { used: 9, view: 20, strong: 11, t: T0 } })), 'sky');
});
test('lo que se lee en ruta: un hueco corto no alarma, y cada causa dice lo suyo', () => {
  const r = road([[6000, 0]]), e = new NavEngine(r, {}); let t = T0, d = 0, s = e.update(fixAt(r, 0, t, 22));
  for (; d < 1000; d += 22, t += 1000) s = e.update(fixAt(r, d, t, 22));
  // Un receptor sencillo que da una posición cada tres o cinco segundos: se sigue calculando, sin aviso ni voz
  const said: string[] = []; (e as any).o.say = (u: { text: string }) => said.push(u.text);
  for (const gap of [3, 5, 4, 3, 5, 5]) {
    for (let i = 1; i < gap; i++) { t += 1000; d += 22; s = e.tick(t); assert.equal(navTrouble(s, 'weak', true), null, `aviso a los ${i} s`); assert.ok(Math.abs(s.d - d) < 50, `${Math.round(s.d - d)} m`); }
    t += 1000; d += 22; s = e.update(fixAt(r, d, t, 22));
  }
  assert.ok(!said.some((x) => /GPS/.test(x)), said.join(' | '));
  // Y cuando de verdad falta, se dice, con lo que se sabe y sin nombrar internet
  for (let i = 0; i < 12; i++) { t += 1000; s = e.tick(t); }
  assert.deepEqual(navTrouble(s, 'sky', true)?.b, 'Sin señal GPS'); assert.match(navTrouble(s, 'sky', true)!.t, /^Posición calculada, ±/); assert.equal(said.filter((x) => /^Sin señal GPS/.test(x)).length, 1);
  assert.equal(navTrouble(s, 'weak', false)?.b, 'Señal GPS floja'); assert.equal(navTrouble(s, 'old', false)?.b, 'El GPS no da posiciones nuevas');
  assert.equal(navTrouble(s, 'nets', true)?.go, 'location'); assert.equal(navTrouble(s, 'saver', true)?.go, 'battery'); assert.equal(navTrouble(undefined, 'denied', true)?.go, 'ask');
  const wait = new NavEngine(r, {}).tick(T0);
  assert.match(navTrouble(wait, 'first', true)!.t, /Sin internet tarda más/); assert.doesNotMatch(navTrouble(wait, 'first', false)!.t, /internet/);
  assert.match(exploreTrouble('sky', true)!.t, /sal a cielo abierto/);
});
test('parado, el receptor puede callar un rato sin que eso sea perder la señal', () => {
  const r = road([[3000, 0]]), e = new NavEngine(r, {}); e.update(fixAt(r, 500, T0, 0));
  assert.equal(e.tick(T0 + 12_000).gps, 'ok'); assert.equal(e.tick(T0 + 25_000).gps, 'lost');
});
for (const min of [5, 15, 30, 60]) test(`${min} minutos sin internet y con satélites: ni un aviso de señal perdida, y la posición no se va`, () => {
  // El receptor de un equipo sencillo: 5-9 m de error, y de vez en cuando se salta hasta cinco posiciones seguidas
  const r = road(Array.from({ length: 12 }, (_, i): [number, number] => [9000, i % 2 ? 40 : -40])), e = new NavEngine(r, {}), said: string[] = []; (e as any).o.say = (u: { text: string }) => said.push(u.text);
  let t = T0, d = 0, off = 0, worst = 0, n = 0, miss = 0; (e as any).o.onOffRoute = () => off++; let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < min * 60 && d < r.line.length - 200; i++, t += 1000) {
    d += 25; const skip = miss < 5 && (rnd() < 0.12 || i % 97 > 92); miss = skip ? miss + 1 : 0; const s = skip ? e.tick(t) : e.update(fixAt(r, d, t, 25, { acc: 5 + rnd() * 4, side: (rnd() - 0.5) * 8 }));
    if (i > 5) { worst = Math.max(worst, Math.abs(s.d - d)); if (navTrouble(s, trouble(where({ fix: FIX, now: T0 })), true)) n++; }
  }
  assert.equal(n, 0, `${n} segundos con aviso`); assert.equal(off, 0); assert.ok(worst < 60, `${Math.round(worst)} m de error`); assert.ok(!said.some((x) => /GPS/.test(x)), said.filter((x) => /GPS/.test(x)).join(' | '));
});
