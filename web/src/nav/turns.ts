import { angDiff, type Line } from '../util/geo.ts';

/** Cada cuántos metros se mira el rumbo de la carretera, y cuánto tiene que torcer para que el giro diga algo. */
const STEP = 12, ENOUGH = 14;

/**
 * Por dónde va el coche según lo que ha girado desde un punto conocido de la ruta. Se compara el giro medido con el de la carretera
 * alrededor de donde se cree que está (`guess`, a `reach` metros como mucho). Devuelve null en recta, o si no cuadra con ningún sitio:
 * el móvil se ha movido con la mano o el coche ha salido de la ruta, y entonces no hay que fiarse.
 */
export function alongTurns(line: Line, from: number, guess: number, turned: number, reach: number): { d: number; slack: number } | null {
  const a = Math.max(from, guess - reach), b = Math.min(line.length, guess + reach);
  if (b - a < STEP * 3) return null;
  // Rumbo acumulado desde el punto conocido (dos vueltas de rampa son 720 grados)
  let h = line.heading(from, 14), sum = 0, best = Infinity, d = guess, low = Infinity, high = -Infinity;
  const at: [number, number][] = [];
  for (let x = from; x <= b; x += STEP) {
    const n = line.heading(x, 14);
    sum += angDiff(h, n); h = n;
    if (x >= a) { at.push([x, sum]); low = Math.min(low, sum); high = Math.max(high, sum); }
  }
  if (high - low < ENOUGH) return null;
  // Entre los que cuadran, el más cercano a lo que se calculaba
  for (const [x, s] of at) { const c = Math.abs(s - turned) + Math.abs(x - guess) / 40; if (c < best) { best = c; d = x; } }
  const i = at.findIndex(([x]) => x === d), err = Math.abs(at[i][1] - turned);
  if (err > 10) return null;
  // Cuánto se afina depende de lo cerrada que sea la curva ahí: seis grados de error son 15 m en una y 100 en otra
  const p = at[Math.max(0, i - 3)], q = at[Math.min(at.length - 1, i + 3)], bend = Math.abs(q[1] - p[1]) / Math.max(1, q[0] - p[0]);
  return bend < 0.05 ? null : { d, slack: Math.round(10 + (4 + err) / bend) };
}
