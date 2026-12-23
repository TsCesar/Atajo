import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoutes } from '../../src/api/routing.ts';
import { NavEngine, Simulator } from '../../src/nav/engine.ts';
import { announce, fmtDist, fmtDur, laneAdvice, now, sayDist, sayRef, sentence, withArticle } from '../../src/nav/phrases.ts';
import { hazardsOnRoute } from '../../src/nav/hazards.ts';
import { Line, offset } from '../../src/util/geo.ts';
import type { Fix, Hazard, Lane, Maneuver, Route } from '../../src/types.ts';
import { real } from './valhalla.fixture.ts';

const route = () => parseRoutes(real, 'car', 'valhalla')[0];
const T0 = 1_800_000_000_000;

/** Recorre la ruta entera y devuelve lo que ha pasado. */
function drive(opts: { noise?: number; mutate?: (f: Fix, d: number) => Fix | null; hazards?: Hazard[] } = {}) {
  const r = route(), said: string[] = [], chimes: string[] = [];
  let off = 0, arrived = 0, maxErr = 0, t = T0;
  const e = new NavEngine(r, {
    hazards: opts.hazards ? hazardsOnRoute(r, opts.hazards) : [],
    say: (u) => {
      if (u.text) said.push(u.text);
      if (u.chime) chimes.push(u.chime);
    },
    onOffRoute: () => off++,
    onArrive: () => arrived++,
  });
  const sim = new Simulator(r), states = [];
  for (let i = 0; i < 3000; i++) {
    const f = sim.step(1, t, opts.noise ?? 0);
    if (!f) break;
    const g = opts.mutate ? opts.mutate(f, sim.d) : f;
    const s = g ? e.update(g) : e.tick(t);
    maxErr = Math.max(maxErr, Math.abs(s.d - sim.d));
    states.push(s);
    t += 1000;
    if (s.status === 'arrived') break;
  }
  return { r, e, said, chimes, off, arrived, maxErr, states };
}

test('un viaje limpio llega, no se sale y anuncia cada giro una vez en el momento', () => {
  const x = drive();
  assert.equal(x.off, 0);
  assert.equal(x.arrived, 1);
  assert.ok(x.maxErr < 2, `error ${x.maxErr}`);
  const acts = x.said.filter((s) => /^(Gira|En la rotonda|Mantente|Al final)/.test(s));
  assert.equal(acts.length, new Set(acts.map((s, i) => s + i)).size);
  assert.ok(x.said.some((s) => /^En .*gira a la derecha por la Gran Vía/.test(s)), x.said.join('\n'));
  assert.ok(x.said.some((s) => /rotonda, toma la primera salida/.test(s)), x.said.join('\n'));
  assert.equal(x.said.at(-1), 'Has llegado a tu destino, está a la izquierda.');
  assert.ok(x.states.every((s, i, a) => !i || s.d >= a[i - 1].d - 3));
});

test('el ruido del GPS no provoca desvíos falsos', () => {
  for (let i = 0; i < 5; i++) {
    const x = drive({ noise: 14 });
    assert.equal(x.off, 0);
    assert.equal(x.arrived, 1);
    assert.ok(x.maxErr < 45, `error ${x.maxErr}`);
  }
});

test('salirse de la ruta se detecta en pocos segundos', () => {
  let since = 0, at = -1;
  const x = drive({
    mutate: (f, d) => {
      if (d < 1600) return f;
      since++;
      const p = offset([f.lng, f.lat], 90, Math.min(400, since * 9));
      return { ...f, lng: p[0], lat: p[1], brg: 90 };
    },
  });
  x.states.forEach((s, i) => {
    if (at < 0 && s.status === 'off') at = i;
  });
  const start = x.states.findIndex((s) => s.d >= 1595);
  assert.equal(x.off, 1);
  assert.ok(at - start <= 9, `tarda ${at - start} s`);
});

test('en un túnel sin GPS la posición sigue avanzando', () => {
  const x = drive({ mutate: (f, d) => (d > 2100 && d < 2400 ? null : f) });
  const inside = x.states.filter((s) => s.estimated);
  assert.ok(inside.length > 5);
  assert.ok(x.maxErr < 90, `error ${x.maxErr}`);
  assert.equal(x.off, 0);
  assert.equal(x.arrived, 1);
});

test('sin GPS mucho rato: avisa una vez y no da distancias exactas con la posición estimada', () => {
  const r = route(), log: [string, boolean][] = [];
  let out = false, t = T0;
  const e = new NavEngine(r, { say: (u) => u.text && log.push([u.text, out]) });
  const sim = new Simulator(r);
  // Se pierde la señal 250 m antes de un giro y no vuelve hasta 150 m después
  const turn = r.steps.find((m) => m.type === 'turn' && m.d > 1500)!;
  for (let i = 0; i < 3000; i++) {
    const f = sim.step(1, t, 0);
    if (!f) break;
    out = sim.d > turn.d - 250 && sim.d < turn.d + 150;
    const s = out ? e.tick(t) : e.update(f);
    t += 1000;
    if (s.status === 'arrived') break;
  }
  const during = log.filter(([, o]) => o).map(([x]) => x);
  assert.equal(during.filter((x) => /^Sin señal GPS/.test(x)).length, 1, during.join(' | '));
  assert.ok(!during.some((x) => /^En \d|metros, /.test(x)), 'distancia exacta sin GPS: ' + during.join(' | '));
  assert.ok(during.some((x) => /^Pronto, .*La posición es aproximada/.test(x)), during.join(' | '));
});

/** Carretera recta hacia el este de `km` kilómetros, con un túnel y un límite. */
function road(km: number, tunnel: [number, number], limit: number): Route {
  const n = km * 20 + 1, pts = Array.from({ length: n }, (_, i) => offset([-5, 42], 90, i * 50)), line = new Line(pts);
  return {
    id: 'r', mode: 'car', line, distance: line.length, duration: line.length / 25, live: false, delay: 0, roads: [{ d: 0, refs: ['A-6'], name: '' }], limits: new Int16Array(n).fill(limit),
    times: Float64Array.from({ length: n }, (_, i) => line.cum[i] / 25), laneHints: [], tunnels: [tunnel], tolls: [], ferry: false, motorwayShare: 1, stops: [line.length], summary: 'A-6', source: 'offline',
    steps: [{ type: 'depart', d: 0, text: '', at: pts[0] }, { type: 'arrive', d: line.length, text: '', at: pts[n - 1] }],
  } as unknown as Route;
}
const fixAt = (r: Route, d: number, t: number, v: number, acc = 5, side = 0): Fix => { const q = r.line.at(d), p = side ? offset(q.p, 0, side) : q.p; return { lng: p[0], lat: p[1], acc, speed: v, brg: 90, t } as Fix; };

test('túnel largo con frenazo dentro: al salir se retoma la posición sin dar la ruta por perdida', () => {
  for (const inside of [8, 14, 30]) {
    const r = road(12, [2000, 6000], 100);
    let off = 0, t = T0, d = 0;
    const e = new NavEngine(r, { onOffRoute: () => off++ }), v = 27;
    let first: number | null = null;
    for (let i = 0; i < 900 && d < 8000; i++, t += 1000) {
      const blind = d > 2000 && d < 6000;
      d += blind ? inside : v;
      const s = blind ? e.tick(t) : e.update(fixAt(r, d, t, v));
      if (!blind && d > 6000 && first === null) first = Math.abs(s.d - d);
    }
    assert.equal(off, 0, `desvío falso con ${inside} m/s dentro`);
    assert.ok(first !== null && first < 15, `a la salida, ${first} m de error (${inside} m/s dentro)`);
  }
});

test('a ciegas se supone el límite de la vía, no la velocidad de entrada', () => {
  const r = road(12, [1000, 9000], 80), e = new NavEngine(r, {}), v = 33.3; // entra a 120 donde se va a 80
  let t = T0, d = 0;
  for (; d < 1000; t += 1000) { d += v; e.update(fixAt(r, d, t, v)); }
  let s = e.tick(t);
  for (let i = 0; i < 60; i++) { t += 1000; s = e.tick(t); }
  const est = s.d - d, limit = (80 / 3.6) * 60;
  assert.ok(est < limit * 1.25 && est > limit * 0.9, `${est.toFixed(0)} m en un minuto; a 80 km/h son ${limit.toFixed(0)}`);
  assert.ok(s.estimated && s.uncertainty > 100, `margen ${s.uncertainty}`);
});

test('señal regular: la posición va más suave que el GPS y no se aleja de la real', () => {
  const r = road(6, [5900, 5950], 100), e = new NavEngine(r, {}), v = 20;
  let t = T0, d = 0, seed = 7, raw = 0, smooth = 0, n = 0, prev = 0, back = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (; d < 5000; t += 1000) {
    d += v;
    const err = rnd() * 50, s = e.update(fixAt(r, Math.max(0, d + err), t, v, 25, rnd() * 20));
    if (d > 400) { raw += Math.abs(err); smooth += Math.abs(s.d - d); n++; if (s.d < prev - 5) back++; }
    prev = s.d;
  }
  assert.ok(smooth / n < (raw / n) * 0.75, `error medio ${(smooth / n).toFixed(1)} m; el del GPS, ${(raw / n).toFixed(1)}`);
  assert.ok(back <= 2, `${back} saltos hacia atrás en ${n} posiciones`);
});

test('señal perdida en un semáforo, sin túnel en el mapa: al volver no se da la ruta por perdida', () => {
  const r = road(8, [7900, 7950], 50);
  let off = 0, t = T0, d = 0;
  const e = new NavEngine(r, { onOffRoute: () => off++ });
  for (let i = 0; i < 100; i++, t += 1000) { d += 14; e.update(fixAt(r, d, t, 14)); }
  for (let i = 0; i < 25; i++, t += 1000) e.tick(t); // parado, pero el teléfono no lo sabe
  let s = e.tick(t);
  assert.ok(s.d - d > 150, 'la posición estimada se ha adelantado');
  for (let i = 0; i < 6; i++, t += 1000) { d += 14; s = e.update(fixAt(r, d, t, 14)); }
  assert.equal(off, 0);
  assert.ok(Math.abs(s.d - d) < 10, `error ${s.d - d}`);
});

test('radares: se avisa el de la ruta, no el de una calle que cruza ni el del sentido contrario', () => {
  const r = route();
  const at = (d: number, side = 0) => offset(r.line.at(d).p, r.line.at(d).brg + 90, side);
  const hz: Hazard[] = [
    { id: 'a', kind: 'radar', at: at(3000, 8), label: '', src: 'osm', limit: 50 },
    { id: 'a2', kind: 'radar', at: at(3060, 12), label: '', src: 'dgt' },
    { id: 'lejos', kind: 'radar', at: at(2000, 140), label: '', src: 'osm' },
    { id: 'tramo', kind: 'tramo', at: at(3700), to: at(4400), label: '', src: 'dgt', limit: 50 },
    { id: 'tramo-vuelta', kind: 'tramo', at: at(4700), to: at(4500), label: '', src: 'dgt' },
    { id: 'corte-otra', kind: 'closed', at: at(2500, 4), label: 'x', road: 'M-30', src: 'dgt' },
  ];
  r.roads.forEach((x) => (x.refs = ['A-5']));
  const on = hazardsOnRoute(r, hz);
  assert.deepEqual(on.map((x) => x.h.id), ['a', 'tramo']);
  const x = drive({ hazards: hz.slice(0, 5) });
  assert.equal(x.said.filter((s) => /^Radar a/.test(s)).length, 1, x.said.join('\n'));
  assert.match(x.said.find((s) => /^Radar a/.test(s))!, /Límite, 50/);
  const zone = x.states.filter((s) => s.zone);
  assert.ok(zone.length > 20 && Math.abs(zone.at(-1)!.zone!.avg - 45) < 12, `media ${zone.at(-1)?.zone?.avg}`);
});

test('sentido de los kilómetros: solo cuentan las incidencias de mi calzada', () => {
  const line = new Line(Array.from({ length: 60 }, (_, i) => offset([-3.7, 40.4], 45, i * 200)));
  const r = { ...route(), line, roads: [{ d: 0, refs: ['A-2'], motorway: true }] };
  const refs = [10, 14, 18, 20].map((km) => ({ road: 'A-2', km, at: line.at((km - 10) * 1000).p }));
  const mk = (id: string, km: number, dir: 'up' | 'down' | 'both'): Hazard => ({ id, kind: 'accident', at: offset(line.at((km - 10) * 1000).p, 135, 10), label: '', road: 'A-2', km, dir, src: 'dgt' });
  const on = hazardsOnRoute(r, [mk('mio', 15, 'up'), mk('contrario', 16, 'down'), mk('ambos', 17, 'both')], refs);
  assert.deepEqual(on.map((x) => x.h.id), ['mio', 'ambos']);
});

test('frases en español', () => {
  const m = (o: Partial<Maneuver>): Maneuver => ({ d: 0, type: 'turn', refs: [], motorway: false, ...o });
  assert.equal(withArticle('Calle de Alcalá'), 'la calle de Alcalá');
  assert.equal(withArticle('Gran Vía'), 'la Gran Vía');
  assert.equal(withArticle('Paseo del Prado'), 'el paseo del Prado');
  assert.equal(withArticle('A-7'), 'la A-7');
  assert.equal(withArticle('Carrer de Balmes'), 'el carrer de Balmes');
  assert.equal(sayRef('AP-7'), 'A P 7');
  assert.equal(sentence(m({ type: 'offramp', exitRef: '23', refs: ['A-1'], dest: 'Burgos, Irún' })), 'toma la salida 23 hacia Burgos y Irún'.replace('y Irún', 'e Irún'));
  assert.equal(sentence(m({ type: 'merge', refs: ['M-30'], motorway: true })), 'incorpórate a la M 30');
  assert.equal(sentence(m({ type: 'roundabout', exit: 3, name: 'Avenida de América' })), 'en la rotonda, toma la tercera salida por la avenida de América');
  assert.equal(announce(m({ mod: 'left', name: 'Calle Mayor' }), 312), 'En 300 metros, gira a la izquierda por la calle Mayor.');
  assert.equal(now(m({ type: 'endofroad', mod: 'right' })), 'Al final de la calle, gira a la derecha.');
  assert.equal(now(m({ mod: 'right' }), m({ mod: 'left' })), 'Gira a la derecha, y después gira a la izquierda.');
  assert.equal(now(m({ mod: 'uturn' })), 'Cambia de sentido.');
  assert.equal(sayDist(1480), 'un kilómetro y medio');
  assert.equal(sayDist(2600), '2 kilómetros y medio');
  assert.equal(sayDist(12400), '12 kilómetros');
  assert.equal(fmtDist(1240), '1,2 km');
  assert.equal(fmtDist(986), '1 km');
  assert.equal(fmtDist(43), '40 m');
  assert.equal(fmtDur(3 * 3600 + 290), '3 h 5 min');
});

test('consejo de carril solo cuando hace falta', () => {
  const l = (s: string): Lane[] => s.split('').map((c) => ({ dirs: ['straight'], ok: c === '*', best: c === '*' }));
  assert.equal(laneAdvice(l('--*')), 'colócate en el carril derecho');
  assert.equal(laneAdvice(l('**-')), 'colócate en los dos carriles de la izquierda');
  assert.equal(laneAdvice(l('-*-')), 'colócate en el carril central');
  assert.equal(laneAdvice(l('***')), '');
  assert.equal(laneAdvice(l('*-*')), '');
});
