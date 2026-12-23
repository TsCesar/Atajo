/**
 * Compara el motor de guiado de dos versiones con las mismas trazas simuladas: túneles con cambios de velocidad
 * dentro, señal regular y ruido fuerte. No sustituye a la prueba en carretera (docs/protocolo-dispositivos.md).
 *
 *   node --experimental-strip-types test/perf/gps.ts <carpeta src de A> <carpeta src de B>
 */
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const load = async (dir: string) => { const u = (f: string) => pathToFileURL(path.resolve(dir, f)).href; return { E: (await import(u('nav/engine.ts'))).NavEngine, G: await import(u('util/geo.ts')) }; };
const T0 = 1_800_000_000_000;

function road(G: any, km: number, tunnel: [number, number], limit: number): any {
  const n = km * 20 + 1, pts = Array.from({ length: n }, (_, i) => G.offset([-5, 42], 90 + 25 * Math.sin(i / 40), i * 50)), line = new G.Line(pts);
  return { id: 'r', mode: 'car', line, distance: line.length, duration: line.length / 25, live: false, delay: 0, roads: [{ d: 0, refs: ['A-6'], name: '' }], limits: new Int16Array(n).fill(limit), times: Float64Array.from({ length: n }, (_, i) => line.cum[i] / 25), laneHints: [], tunnels: [tunnel], tolls: [], ferry: false, motorwayShare: 1, stops: [line.length], summary: 'A-6', source: 'offline', steps: [{ type: 'depart', d: 0, text: '', at: pts[0] }, { type: 'arrive', d: line.length, text: '', at: pts[n - 1] }] };
}
const med = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

async function run(dir: string) {
  const { E, G } = await load(dir), out: Record<string, number> = {};
  // 1. Túneles de 1 a 6 km con velocidades dentro de 5 a 33 m/s, entrando a 25
  let lost = 0, total = 0; const err: number[] = [], late: number[] = [];
  for (const len of [1000, 2000, 4000, 6000]) for (const inside of [5, 8, 12, 18, 22, 28, 33]) {
    const r = road(G, 14, [2000, 2000 + len], 100); let off = 0, t = T0, d = 0, first = -1, n = 0;
    const e = new E(r, { onOffRoute: () => off++ });
    for (let i = 0; i < 3000 && d < 2000 + len + 1500; i++, t += 1000) {
      const blind = d > 2000 && d < 2000 + len; d += blind ? inside : 25;
      const q = r.line.at(d), s = blind ? e.tick(t) : e.update({ lng: q.p[0], lat: q.p[1], acc: 6, speed: 25, brg: q.brg, t });
      if (!blind && d > 2000 + len) { n++; const x = Math.abs(s.d - d); if (first < 0) { first = x; err.push(x); } if (x < 30 && !late[total]) late[total] = n; }
    }
    late[total] ||= 99; total++; if (off) lost++;
  }
  out['túneles probados'] = total; out['túneles tras los que se recalcula sin haberse salido'] = lost; out['segundos hasta volver a situarse (mediana)'] = med(late); out['error al salir, metros (mediana)'] = Math.round(med(err));
  // Pérdidas de señal fuera de un túnel del mapa (pasos inferiores, calles con edificios altos), con frenazo o parada
  let gone = 0, cases = 0; const worst: number[] = [];
  for (const secs of [8, 15, 25, 40]) for (const inside of [0, 4, 10, 16, 24]) {
    const r = road(G, 8, [7900, 7950], 50); let off = 0, t = T0, d = 0, n = 0, ok = 0;
    const e = new E(r, { onOffRoute: () => off++ });
    for (let i = 0; i < 160; i++, t += 1000) {
      const blind = i >= 100 && i < 100 + secs; d += i < 100 ? 14 : blind ? inside : 14;
      const q = r.line.at(d), s = blind ? e.tick(t) : e.update({ lng: q.p[0], lat: q.p[1], acc: 6, speed: 14, brg: q.brg, t });
      if (i >= 100 + secs) { n++; if (!ok && Math.abs(s.d - d) < 30) ok = n; }
    }
    cases++; if (off) gone++; worst.push(ok || 99);
  }
  out['pérdidas de señal fuera de túnel probadas'] = cases; out['… tras las que se recalcula sin haberse salido'] = gone; out['… segundos hasta volver a situarse (el peor)'] = Math.max(...worst);
  // 2. Señal regular: errores de hasta ±acc, 20 recorridos
  const bad: number[] = [], raw: number[] = []; let back = 0, fixes = 0, off = 0;
  for (let k = 1; k <= 20; k++) {
    const r = road(G, 6, [5900, 5950], 100), e = new E(r, { onOffRoute: () => off++ }), acc = 15 + (k % 4) * 5; let seed = 7919 * k, t = T0, d = 0, prev = 0;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    for (; d < 5000; t += 1000) {
      d += 20; const er = rnd() * 2 * acc, q = r.line.at(Math.max(0, d + er)), p = G.offset(q.p, q.brg + 90, rnd() * acc), s = e.update({ lng: p[0], lat: p[1], acc, speed: 20, brg: q.brg, t });
      if (d > 400) { fixes++; bad.push(Math.abs(s.d - d)); raw.push(Math.abs(er)); if (s.d < prev - 5) back++; } prev = s.d;
    }
  }
  const avg = (a: number[]) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  out['señal regular: error medio del GPS, metros'] = avg(raw); out['señal regular: error medio de la posición, metros'] = avg(bad); out['señal regular: saltos hacia atrás por cada 1.000 posiciones'] = +((back / fixes) * 1000).toFixed(1); out['señal regular: desvíos falsos'] = off;
  return out;
}
const [a, b] = process.argv.slice(2), A = await run(a), B = b ? await run(b) : null;
for (const k of Object.keys(A)) console.log(`${k}: ${A[k]}${B ? ` → ${B[k]}` : ''}`);
