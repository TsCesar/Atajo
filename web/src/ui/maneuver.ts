import type { Lane, Maneuver } from '../types.ts';
import { ICONS } from './icons.gen.ts';
import { MAKI } from '../map/maki.gen.ts';

/**
 * Flechas de maniobra, dibujadas con la geometría real: la rotonda sale por el ángulo por el que
 * sale de verdad y lleva dentro el número de salida.
 */
const RAD = Math.PI / 180;
const f = (n: number) => +n.toFixed(1);
type P = [number, number];
const at = ([x, y]: P, deg: number, r: number): P => [x + r * Math.sin(deg * RAD), y - r * Math.cos(deg * RAD)];

const head = (tip: P, deg: number, w: number, h: number) => {
  const b = at(tip, deg + 180, h), l = at(b, deg - 90, w / 2), r = at(b, deg + 90, w / 2);
  return `M${f(tip[0])} ${f(tip[1])}L${f(r[0])} ${f(r[1])}L${f(l[0])} ${f(l[1])}Z`;
};
const stroke = (d: string, w: number, o = 1) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linejoin="round"${o < 1 ? ` opacity="${o}"` : ''}/>`;
const solid = (d: string, o = 1) => `<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"${o < 1 ? ` opacity="${o}"` : ''}/>`;

/** Sube desde (x, 58), dobla en (x, y) hacia `deg` y acaba en punta. */
function bend(x: number, y: number, deg: number, len: number, w = 9, hw = 25, hh = 17): string {
  const c: P = [x, y], end = at(c, deg, len), neck = at(end, deg + 180, hh - 2), r = Math.min(9, len * 0.4);
  const a: P = [x, y + r], b = at(c, deg, r);
  return stroke(`M${x} 59L${f(a[0])} ${f(a[1])}Q${x} ${y} ${f(b[0])} ${f(b[1])}L${f(neck[0])} ${f(neck[1])}`, w) + solid(head(end, deg, hw, hh));
}

const ANGLE: Record<string, number> = { straight: 0, 'slight right': 42, right: 90, 'sharp right': 138, 'slight left': -42, left: -90, 'sharp left': -138, uturn: 180 };

function uturn(left = true): string {
  const s = left ? 1 : -1, x = (v: number) => f(32 + s * (v - 32));
  return stroke(`M${x(45)} 59V24A13.5 13.5 0 0 ${left ? 0 : 1} ${x(18)} 24V38`, 9) + solid(head([32 + s * (18 - 32), 55], 180, 25, 18));
}

function roundabout(m: Maneuver): string {
  const c: P = [32, 29], r = 14.5, cw = !!m.leftHand;
  let th = m.angle ?? ANGLE[m.mod ?? 'straight'] ?? 0;
  if (th > 172 || th < -172) th = cw ? 176 : -176;
  const sweep = cw ? ((th + 180) % 360) || 360 : 180 - th;
  const a: P = [32, c[1] + r], b = at(c, th, r), tip = at(c, th, r + 16.5), neck = at(c, th, r + 3.5);
  const arc = `A${r} ${r} 0 ${sweep > 180 ? 1 : 0} ${cw ? 1 : 0} ${f(b[0])} ${f(b[1])}`;
  return (
    `<circle cx="32" cy="${c[1]}" r="${r}" fill="none" stroke="currentColor" stroke-width="7" opacity=".32"/>` +
    stroke(`M32 61V${a[1]}${arc}L${f(neck[0])} ${f(neck[1])}`, 7.5) +
    solid(head(tip, th, 20, 14)) +
    (m.exit ? `<text x="32" y="${c[1] + 5.6}" text-anchor="middle" font-family="Overpass,sans-serif" font-weight="800" font-size="16" fill="currentColor">${m.exit}</text>` : '')
  );
}

const icon = (d: string, box: number, s = 46) => `<path transform="translate(${32 - s / 2} ${32 - s / 2}) scale(${s / box})" d="${d}" fill="currentColor"/>`;

/** Contenido SVG (caja 64) de la flecha de una maniobra. */
export function maneuverBody(m: Maneuver): string {
  const left = /left/.test(m.mod ?? ''), s = left ? -1 : 1;
  switch (m.type) {
    case 'arrive': return icon(ICONS['flag-checkered'], 256);
    case 'waypoint': return icon(ICONS['map-pin'], 256);
    case 'ferry': return icon(MAKI.ferry, 15, 42);
    case 'roundabout': return roundabout(m);
    case 'exitroundabout': return bend(32 - s * 8, 34, s * 42, 33);
    case 'fork':
      if (!m.mod || m.mod === 'straight') return stroke('M32 42L18 14M32 42L46 14', 7, 0.32) + bend(32, 40, 0, 35);
      return stroke(`M32 59V44Q32 36 ${32 - s * 5} 29L${32 - s * 12} 12`, 8, 0.32) + bend(32, 42, s * 30, 41);
    case 'offramp': return stroke(`M${32 - s * 9} 59V7`, 8, 0.32) + bend(32 - s * 9, 42, s * 40, 40);
    case 'onramp': return stroke(`M${32 + s * 13} 59V7`, 8, 0.32) + stroke(`M${32 - s * 10} 59V47Q${32 - s * 10} 40 ${32 - s * 4} 34L${32 + s * 5} 25`, 8.5) + solid(head([32 + s * 12, 16], s * 42, 22, 15));
    case 'merge': return stroke(`M${32 + s * 12} 59V40Q${32 + s * 12} 33 ${32 + s * 5} 28`, 8, 0.32) + bend(32, 32, 0, 27);
    case 'depart': return bend(32, 40, 0, 36);
    default: {
      const d = ANGLE[m.mod ?? 'straight'] ?? 0;
      if (d === 180) return uturn(!m.leftHand);
      const a = Math.abs(d);
      if (a < 20) return bend(32, 40, 0, 35);
      if (a < 60) return bend(32 - s * 9, 36, d, 36);
      if (a < 110) return bend(32 - s * 13, 27, d, 34);
      return bend(32 - s * 13, 15, d, 43);
    }
  }
}

export const maneuverSvg = (m: Maneuver) => `<svg viewBox="0 0 64 64" aria-hidden="true">${maneuverBody(m)}</svg>`;

/** Un carril con sus flechas; la que hay que seguir va marcada. */
export function laneSvg(l: Lane): string {
  const dirs = l.dirs.includes('none') && l.dirs.length === 1 ? ['straight'] : l.dirs;
  const one = (dir: string, on: boolean) => {
    const d = ANGLE[dir] ?? 0, o = on ? 1 : l.ok ? 0.34 : 1, s = Math.sign(d) || 1, a = Math.abs(d);
    const x = 16;
    if (a === 180) return `<g opacity="${o}">${stroke(`M22 38V15A6 6 0 0 0 10 15V22`, 4.6)}${solid(head([10, 31], 180, 13, 10))}</g>`;
    const y = a < 20 ? 24 : a < 60 ? 24 : a < 110 ? 17 : 13, len = a < 20 ? 20 : a < 60 ? 19 : 15;
    const c: P = [x - (a > 20 ? s * 3 : 0), y], end = at(c, d, len), neck = at(end, d + 180, 8), b = at(c, d, 4);
    return `<g opacity="${o}">${stroke(`M${c[0]} 38V${y + 4}Q${c[0]} ${y} ${f(b[0])} ${f(b[1])}L${f(neck[0])} ${f(neck[1])}`, 4.6)}${solid(head(end, d, 13, 10))}</g>`;
  };
  const use = l.ok ? l.use ?? dirs[0] : '';
  const body = [...dirs].sort((a, b) => +(a === use) - +(b === use)).map((d) => one(d, d === use)).join('');
  return `<svg viewBox="0 0 32 40" aria-hidden="true">${body}</svg>`;
}

/** Flecha en PNG (base64) para la notificación de Android. */
let canvas: HTMLCanvasElement | null = null;
export function maneuverPng(m: Maneuver): string {
  canvas ??= document.createElement('canvas');
  const n = 144, g = ((canvas.width = canvas.height = n), canvas.getContext('2d')!);
  g.fillStyle = m.motorway ? '#0B4EA2' : '#16191B';
  g.beginPath();
  g.roundRect ? g.roundRect(0, 0, n, n, 30) : g.rect(0, 0, n, n);
  g.fill();
  g.translate(n * 0.12, n * 0.12);
  g.scale((n * 0.76) / 64, (n * 0.76) / 64);
  g.strokeStyle = g.fillStyle = '#FFFFFF';
  g.lineJoin = 'round';
  // Se recorre el propio SVG: así la notificación y el cartel muestran exactamente la misma flecha
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${maneuverBody(m)}</svg>`, 'image/svg+xml');
  for (const el of Array.from(doc.documentElement.children)) {
    g.save();
    g.globalAlpha = +(el.getAttribute('opacity') ?? 1);
    g.lineWidth = +(el.getAttribute('stroke-width') ?? 0);
    const tr = /translate\(([\d.-]+) ([\d.-]+)\) scale\(([\d.]+)\)/.exec(el.getAttribute('transform') ?? '');
    if (tr) {
      g.translate(+tr[1], +tr[2]);
      g.scale(+tr[3], +tr[3]);
    }
    if (el.tagName === 'text') {
      g.font = '800 16px Overpass, sans-serif';
      g.textAlign = 'center';
      g.fillText(el.textContent ?? '', +el.getAttribute('x')!, +el.getAttribute('y')!);
    } else {
      const p = new Path2D(el.tagName === 'circle' ? circle(el) : el.getAttribute('d')!);
      if (el.getAttribute('fill') !== 'none') g.fill(p);
      if (g.lineWidth && el.getAttribute('stroke')) g.stroke(p);
    }
    g.restore();
  }
  return canvas.toDataURL('image/png').split(',')[1];
}
const circle = (el: Element) => {
  const [x, y, r] = ['cx', 'cy', 'r'].map((a) => +el.getAttribute(a)!);
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
};
