// Enrutador de PRUEBA sobre el grafo de build.py. Imita la respuesta de Valhalla (format=osrm)
// para poder simular recorridos completos sin red. No forma parte de la app.
import fs from 'node:fs';
const RAD = Math.PI / 180;
const dist = (a, b) => { const x = (b[0] - a[0]) * Math.cos((a[1] + b[1]) / 2 * RAD), y = b[1] - a[1]; return Math.hypot(x, y) * 111195; };
const brg = (a, b) => (Math.atan2((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) / RAD + 360) % 360;
const ad = (a, b) => { const d = ((b - a) % 360 + 360) % 360; return d > 180 ? d - 360 : d; };
const SP = { motorway: 115, motorway_link: 60, trunk: 90, trunk_link: 50, primary: 46, primary_link: 35, secondary: 42, secondary_link: 30, tertiary: 38, tertiary_link: 28, residential: 26, unclassified: 30, living_street: 12, service: 12, track: 8, pedestrian: 5, footway: 5, path: 5, cycleway: 14, steps: 3, bridleway: 5, road: 25 };
const MOTOR = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'residential', 'unclassified', 'living_street', 'service', 'road']);
const enc = (cs) => { let o = '', pa = 0, pb = 0; const put = (v) => { v = v < 0 ? ~(v << 1) : v << 1; while (v >= 32) { o += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; } o += String.fromCharCode(v + 63); }; for (const [x, y] of cs) { const a = Math.round(y * 1e6), b = Math.round(x * 1e6); put(a - pa); put(b - pb); pa = a; pb = b; } return o; };

export function load(dir) {
  const roads = JSON.parse(fs.readFileSync(dir + '/roads.json'));
  const use = new Map();
  for (const r of roads) r.n.forEach((n, i) => use.set(n, (use.get(n) ?? 0) + (i === 0 || i === r.n.length - 1 ? 2 : 1)));
  const adj = new Map(), edges = [];
  const add = (e) => { e.id = edges.length; edges.push(e); let l = adj.get(e.a); if (!l) adj.set(e.a, l = []); l.push(e); };
  for (const r of roads) {
    if (r.acc && !/motorway|trunk|primary|secondary/.test(r.hw)) continue;
    let s = 0;
    for (let i = 1; i < r.n.length; i++) {
      if (use.get(r.n[i]) < 2 && i < r.n.length - 1) continue;
      const c = r.c.slice(s, i + 1), len = c.reduce((t, p, k) => k ? t + dist(c[k - 1], p) : 0, 0);
      const ms = r.ms === 'none' ? 120 : parseInt(r.ms) || 0;
      const base = { w: r, len, ms };
      if (r.ow >= 0) add({ ...base, a: r.n[s], b: r.n[i], c, fwd: true });
      if (r.ow <= 0) add({ ...base, a: r.n[i], b: r.n[s], c: c.slice().reverse(), fwd: false });
      else add({ ...base, a: r.n[i], b: r.n[s], c: c.slice().reverse(), fwd: false, ped: true });
      s = i;
    }
  }
  const grid = new Map(), C = 0.003;
  for (const e of edges) for (const k of new Set(e.c.map(p => Math.floor(p[0] / C) + ':' + Math.floor(p[1] / C)))) { let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(e); }
  return { edges, adj, grid, C };
}
const allowed = (e, mode) => e.ped && mode !== 'pedestrian' ? false : mode === 'auto' || mode === 'motorcycle' ? MOTOR.has(e.w.hw) : mode === 'bicycle' ? !/motorway|steps|trunk/.test(e.w.hw) : !/motorway|trunk/.test(e.w.hw);
const speed = (e, mode) => mode === 'pedestrian' ? 4.9 : mode === 'bicycle' ? (e.w.hw === 'cycleway' ? 18 : 15) : Math.min(SP[e.w.hw] ?? 25, e.ms ? e.ms * (e.ms > 60 ? 0.95 : 0.8) : 999);

function snap(g, p, mode, heading) {
  let best = null; const X = Math.floor(p[0] / g.C), Y = Math.floor(p[1] / g.C);
  for (let r = 1; r < 6 && !best; r++) for (let x = X - r; x <= X + r; x++) for (let y = Y - r; y <= Y + r; y++) for (const e of g.grid.get(x + ':' + y) ?? []) {
    if (!allowed(e, mode) || (e.w.hw === 'service' && mode === 'auto')) continue;
    let run = 0;
    for (let i = 1; i < e.c.length; i++) {
      const a = e.c[i - 1], b = e.c[i], k = Math.cos(p[1] * RAD), dx = (b[0] - a[0]) * k, dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const t = l2 ? Math.max(0, Math.min(1, (((p[0] - a[0]) * k) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
      const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = dist(p, q);
      const pen = heading == null ? 0 : Math.abs(ad(heading, brg(a, b))) > 60 ? 80 : 0;
      if (!best || d + pen < best.cost) best = { cost: d + pen, e, i, q, at: run + dist(a, q) };
      run += dist(a, b);
    }
  }
  return best;
}
function search(g, S, T, mode, o, penal) {
  const heap = [], push = (x) => { heap.push(x); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
  const cost = (e) => e.len / (speed(e, mode) / 3.6) * (penal.get(e.id) ?? 1) * (o.noHw && /motorway/.test(e.w.hw) ? 12 : 1) * (o.ban?.has(e.id) ? 1e4 : 1) + 2;
  const seen = new Map();
  push([0, S.e, null]);
  while (heap.length) {
    const [c, e, prev] = pop();
    if (seen.has(e.id)) continue;
    seen.set(e.id, prev);
    if (e === T.e && (e !== S.e || T.at > S.at)) { const path = [e]; let p = prev; while (p) { path.push(p); p = seen.get(p.id); } return path.reverse(); }
    if (seen.size > 250000) return null;
    const inB = brg(e.c.at(-2), e.c.at(-1));
    for (const n of g.adj.get(e.b) ?? []) {
      if (seen.has(n.id) || !allowed(n, mode)) continue;
      const turn = Math.abs(ad(inB, brg(n.c[0], n.c[1])));
      if (n.w === e.w && n.fwd !== e.fwd && n.a === e.b && n.b === e.a) continue;
      push([c + cost(n) + (turn > 160 ? 60 : turn > 45 ? 8 : 0), n, e]);
    }
  }
  return null;
}
const MODS = (a) => { const x = Math.abs(a), s = a > 0 ? 'right' : 'left'; return x < 18 ? 'straight' : x < 45 ? 'slight ' + s : x < 125 ? s : x < 168 ? 'sharp ' + s : 'uturn'; };
const DIR = { through: 'straight', left: 'left', right: 'right', slight_left: 'slight left', slight_right: 'slight right', sharp_left: 'sharp left', sharp_right: 'sharp right', reverse: 'uturn', merge_to_left: 'straight', merge_to_right: 'straight', none: 'none', '': 'none' };
function lanes(tl, mod) {
  if (!tl) return undefined;
  const L = tl.split('|').map(x => x.split(';').map(d => DIR[d] ?? 'none'));
  const fam = (m) => /left|uturn/.test(m) ? 'l' : /right/.test(m) ? 'r' : 's', want = fam(mod);
  const out = L.map(d => { const u = d.find(x => fam(x === 'none' ? 'straight' : x) === want); return { indications: d, valid: !!u, active: !!u, ...(u ? { valid_indication: u } : {}) }; });
  return out.some(x => x.valid) ? out : undefined;
}
function leg(g, path, S, T, mode) {
  const coords = [], an = { maxspeed: [], duration: [], distance: [], speed: [] }, ints = [];
  const meta = [];
  path.forEach((e, k) => {
    let c = e.c.slice();
    if (k === path.length - 1) c = [...c.slice(0, T.i), T.q];
    if (k === 0) c = [S.q, ...c.slice(S.i)];
    const v = speed(e, mode) / 3.6, start = Math.max(0, coords.length - 1);
    c.forEach((p, i) => { if (!coords.length) return coords.push(p); if (i === 0) return; const d = dist(coords.at(-1), p); coords.push(p); an.maxspeed.push(e.ms ? { speed: e.ms, unit: 'km/h' } : { unknown: true }); an.distance.push(+d.toFixed(1)); an.duration.push(+(d / v).toFixed(3)); an.speed.push(+v.toFixed(1)); });
    meta.push({ e, start, end: coords.length - 1 });
  });
  const steps = []; let cur = null;
  const bIn = (m) => Math.round(brg(coords[m.end - 1] ?? coords[m.end], coords[m.end])), bOut = (m) => Math.round(brg(coords[m.start], coords[m.start + 1] ?? coords[m.start]));
  const label = (w) => w.rb ? '' : (w.name ?? '');
  const open = (man, m) => { cur = { intersections: [], maneuver: man, name: label(m.e.w), ...(m.e.w.ref ? { ref: m.e.w.ref } : {}), mode: 'driving', driving_side: 'right', from: m.start, to: m.end }; if (m.e.w.dest) cur.destinations = (m.e.w.dref ? m.e.w.dref + ': ' : '') + m.e.w.dest; steps.push(cur); };
  let rbExit = 0, rbStep = null;
  meta.forEach((m, k) => {
    const w = m.e.w, p = meta[k - 1];
    let ln;
    if (!p) open({ type: 'depart', bearing_before: 0, bearing_after: bOut(m), location: coords[0] }, m);
    else {
      const pw = p.e.w, a = bIn(p), b = bOut(m), turn = ad(a, b), mod = MODS(turn), outs = (g.adj.get(p.e.b) ?? []).filter(x => allowed(x, mode) && x.w.hw !== 'service' && !(x.b === p.e.a && x.w === pw));
      const base = { bearing_before: a, bearing_after: b, location: coords[m.start], modifier: mod };
      const same = (label(w) && label(w) === label(pw)) || (w.ref && w.ref === pw.ref);
      const link = /_link/.test(w.hw), plink = /_link/.test(pw.hw), fast = /motorway|trunk/;
      ln = lanes(p.e.fwd ? pw.tl : null, mod);
      if (w.rb && !pw.rb) { rbExit = 0; open({ type: 'roundabout', ...base, exit: 1 }, m); rbStep = cur; }
      else if (w.rb) { if (outs.some(x => !x.w.rb)) rbExit++; cur.to = m.end; }
      else if (pw.rb) { rbStep.maneuver.exit = rbExit + 1; rbStep.name = label(w); if (w.ref) rbStep.ref = w.ref; open({ type: 'exit roundabout', ...base }, m); }
      else if (link && !plink && fast.test(pw.hw)) { open({ type: 'off ramp', ...base, modifier: /left/.test(mod) ? 'slight left' : 'slight right' }, m); cur.exits = String(3 + (w.id % 60)); }
      else if (link && !plink && /motorway|trunk/.test(w.hw)) open({ type: 'on ramp', ...base }, m);
      else if (plink && !link && fast.test(w.hw)) open({ type: 'merge', ...base, modifier: 'slight left' }, m);
      else if (link && plink && outs.length > 1 && w.id !== pw.id) open({ type: 'fork', ...base, modifier: turn >= 0 ? 'slight right' : 'slight left' }, m);
      else if (Math.abs(turn) > 40 && outs.length > 0) { const straight = outs.some(x => Math.abs(ad(a, brg(x.c[0], x.c[1]))) < 35); if (outs.length === 1 && same) cur.to = m.end; else open({ type: !straight && outs.length > 1 ? 'end of road' : same ? 'continue' : 'turn', ...base }, m); }
      else if (Math.abs(turn) > 16 && outs.length > 1 && !same) open({ type: 'turn', ...base }, m);
      else if (!same && (label(w) || w.ref)) open({ type: 'new name', ...base }, m);
      else { cur.to = m.end; }
    }
    const cl = []; if (/^motorway/.test(w.hw)) cl.push('motorway'); if (w.br === 'tunnel') cl.push('tunnel'); if (w.ref === 'M-50') cl.push('toll');
    cur.intersections.push({ geometry_index: m.start, location: coords[m.start], bearings: [], entry: [], ...(cl.length ? { classes: cl } : {}), ...(ln ? { lanes: ln } : {}) });
    cur.to = m.end;
  });
  const n = coords.length - 1;
  steps.push({ intersections: [{ geometry_index: n, location: coords[n], bearings: [], entry: [true] }], maneuver: { type: 'arrive', modifier: 'right', bearing_before: bIn(meta.at(-1)), bearing_after: 0, location: coords[n] }, name: label(path.at(-1).w), mode: 'driving', from: n, to: n });
  let D = 0, U = 0;
  for (const s of steps) { s.geometry = enc(s.from === s.to ? [coords[s.from], coords[s.from]] : coords.slice(s.from, s.to + 1)); s.distance = an.distance.slice(s.from, s.to).reduce((a, b) => a + b, 0); s.duration = an.duration.slice(s.from, s.to).reduce((a, b) => a + b, 0) + (/turn|end|roundabout/.test(s.maneuver.type) ? 4 : 0); D += s.distance; U += s.duration; delete s.from; delete s.to; }
  return { via_waypoints: [], annotation: an, steps, distance: D, duration: U, weight: U, summary: '' };
}
/** Segundos y metros de cada punto a cada punto, por el mismo grafo. */
export function matrix(g, from, to, mode) {
  const T = to.map((p) => snap(g, p, mode));
  return from.map((p) => {
    const S = snap(g, p, mode), best = new Map(), heap = [], v = (e) => speed(e, mode) / 3.6;
    const push = (x) => { heap.push(x); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
    if (S) push([(S.e.len - S.at) / v(S.e), S.e.len - S.at, S.e.b]);
    while (heap.length) { const [t, m, n] = pop(); if (best.has(n)) continue; best.set(n, [t, m]); for (const e of g.adj.get(n) ?? []) if (allowed(e, mode) && !best.has(e.b)) push([t + e.len / v(e), m + e.len, e.b]); }
    return T.map((x) => { if (!S || !x) return null; if (x.e === S.e && x.at >= S.at) return [(x.at - S.at) / v(x.e), x.at - S.at]; const b = best.get(x.e.a); return b ? [b[0] + x.at / v(x.e), b[1] + x.at] : null; });
  });
}
export function route(g, q) {
  // Un camión circula por las mismas calles que un coche en este grafo; lo que no puede pasar se le pide que lo evite
  const mode = q.costing === 'truck' ? 'auto' : q.costing, opt = q.costing_options?.[q.costing] ?? {}, o = { noHw: opt.use_highways === 0 };
  const L = q.locations.map((l, i) => snap(g, [l.lon, l.lat], mode, i === 0 ? l.heading : null));
  if (L.some(x => !x)) return { code: 'NoSegment', message: 'No suitable edges near location' };
  if (q.exclude_locations?.length) { o.ban = new Set(); for (const x of q.exclude_locations) { const s = snap(g, [x.lon, x.lat], mode); if (s) for (const e of g.edges) if (e.w.id === s.e.w.id) o.ban.add(e.id); } }
  // Zonas donde no se puede entrar: como el servidor, se quitan las calles que las tocan
  const inside = (p, r) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };
  if (q.exclude_polygons?.length) { o.ban ??= new Set(); for (const e of g.edges) if (q.exclude_polygons.some((r) => e.c.some((p) => inside(p, r)))) o.ban.add(e.id); }
  const penal = new Map(), routes = [];
  for (let k = 0; k <= (q.alternates ?? 0); k++) {
    const legs = [];
    for (let i = 1; i < L.length; i++) {
      const p = search(g, L[i - 1], L[i], mode, o, penal);
      if (!p) return routes.length ? { code: 'Ok', routes } : { code: 'NoRoute', message: 'No path could be found for input' };
      legs.push(leg(g, p, L[i - 1], L[i], mode)); for (const e of p) penal.set(e.id, (penal.get(e.id) ?? 1) * 1.7);
    }
    const r = { weight_name: mode, legs, distance: legs.reduce((a, l) => a + l.distance, 0), duration: legs.reduce((a, l) => a + l.duration, 0) };
    if (!routes.some(x => Math.abs(x.distance - r.distance) < 30) && (!k || r.duration < routes[0].duration * 1.6)) routes.push(r);
  }
  return { code: 'Ok', routes, waypoints: L.map(x => ({ location: x.q, distance: x.cost, name: x.e.w.name ?? '' })) };
}
