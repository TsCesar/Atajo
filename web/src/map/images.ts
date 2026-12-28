import type { Map as GlMap } from 'maplibre-gl';
import { GL1 } from '../util/gl1.ts';
import type { HazardKind } from '../types.ts';
import { TILE_ICON } from '../api/kinds.ts';
import { ICONS } from '../ui/icons.gen.ts';
import { MAKI } from './maki.gen.ts';
import { SIGN, type SignKind } from './signs.ts';
import { groupOf, POI_COLOR } from './style.ts';

/**
 * Todos los iconos del mapa se dibujan aquí como SVG y se convierten en imagen cuando el mapa
 * los pide. Las formas siguen el código de circulación: triángulo = peligro, círculo rojo =
 * prohibición, rectángulo = información.
 */
const svg = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

const maki = (name: string, cx: number, cy: number, size: number, color: string) =>
  `<path transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 15})" fill="${color}" d="${MAKI[name] ?? MAKI.marker}"/>`;
const ph = (name: keyof typeof ICONS, cx: number, cy: number, size: number, color: string) =>
  `<path transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 256})" fill="${color}" d="${ICONS[name]}"/>`;

const RED = '#C8102E';
const triangle = (glyph: string, bg = '#FFFFFF') =>
  svg(32, 30, `<path d="M16 2.6 29.6 26.2a1.5 1.5 0 0 1-1.3 2.2H3.7a1.5 1.5 0 0 1-1.3-2.2Z" fill="${bg}" stroke="${RED}" stroke-width="3" stroke-linejoin="round"/><path d="M16 1.2 30.9 27c.7 1.2-.1 2.7-1.5 2.7H2.6c-1.4 0-2.2-1.5-1.5-2.7Z" fill="none" stroke="#fff" stroke-width=".9" stroke-linejoin="round"/>${glyph}`);
const ring = (inner: string) =>
  svg(30, 30, `<circle cx="15" cy="15" r="14.2" fill="#fff"/><circle cx="15" cy="15" r="11.6" fill="#fff" stroke="${RED}" stroke-width="3.6"/>${inner}`);
const plate = (bg: string, glyph: string) =>
  svg(28, 28, `<rect x=".6" y=".6" width="26.8" height="26.8" rx="6" fill="#fff"/><rect x="1.8" y="1.8" width="24.4" height="24.4" rx="5" fill="${bg}"/>${glyph}`);

const INK = '#16191B';
const YEL = '#FFD400';

/** Señal de un aviso. La misma en el mapa, en las listas y en la tarjeta de aviso. */
export function hazardSvg(kind: HazardKind, limit?: number): string {
  // Solo un número entero de 1 a 3 cifras llega al dibujo: nunca texto de fuera
  limit = Number.isFinite(limit) && limit! > 0 && limit! < 1000 ? Math.round(limit!) : undefined;
  switch (kind) {
    case 'radar':
      return limit
        ? ring(`<text x="15" y="19.3" font-family="Overpass,sans-serif" font-weight="800" font-size="${limit > 99 ? 10.5 : 12.5}" text-anchor="middle" fill="${INK}">${limit}</text>`)
        : ring(ph('video-camera', 15, 15, 14, INK));
    case 'tramo':
      return ring(`${ph('timer', 15, 15, 14.5, INK)}`);
    case 'closed':
      return svg(30, 30, `<circle cx="15" cy="15" r="14.4" fill="#fff"/><circle cx="15" cy="15" r="13" fill="${RED}"/><rect x="5.6" y="12.2" width="18.8" height="5.6" rx="1" fill="#fff"/>`);
    case 'police':
      return plate(SIGN.blue.bg, ph('police-car', 14, 14, 18, '#fff'));
    case 'zone':
      return plate(SIGN.green.bg, ph('leaf', 14, 14, 17, '#fff'));
    case 'truck':
      return triangle(ph('truck', 16, 19.6, 14, INK));
    case 'event':
      return plate(SIGN.blue.bg, ph('users-three', 14, 14, 17, '#fff'));
    case 'works':
      return triangle(maki('construction', 16, 20, 12, INK), YEL);
    case 'lane':
      return triangle(ph('traffic-cone', 16, 19.6, 13.5, INK), YEL);
    case 'accident':
      return triangle(maki('road-accident', 16, 20, 12.5, INK));
    case 'jam':
      return triangle(ph('car-profile', 16, 19.4, 14.5, INK));
    case 'stopped':
      return triangle(ph('car', 16, 19.6, 13, INK));
    case 'weather':
      return triangle(ph('snowflake', 16, 19.6, 12.5, INK));
    case 'animal':
      return triangle(ph('paw-print', 16, 19.6, 12.5, INK));
    default:
      return triangle(`<rect x="14.6" y="10.6" width="2.8" height="9" rx="1.2" fill="${INK}"/><circle cx="16" cy="23.2" r="1.7" fill="${INK}"/>`);
  }
}

export const cameraSvg = () => plate('#3B454C', ph('video-camera', 14, 14, 16, '#fff'));

export function poiSvg(cls: string, icon: string, dark: boolean): string {
  const [day, night] = POI_COLOR[groupOf(cls)];
  return svg(24, 24, `<circle cx="12" cy="12" r="11" fill="${dark ? '#12181C' : '#fff'}"/><circle cx="12" cy="12" r="9.8" fill="${dark ? night : day}"/>${maki(icon, 12, 12, 12, dark ? '#12181C' : '#fff')}`);
}

/** Marcador de un resultado o del destino. */
export function pinSvg(icon: string, color: string): string {
  return svg(38, 46, `<path d="M19 45c-1 0-1.9-.5-2.4-1.3C12 37 2 30 2 18.6 2 9.4 9.6 2 19 2s17 7.4 17 16.6C36 30 26 37 21.4 43.7c-.5.8-1.4 1.3-2.4 1.3Z" fill="${color}" stroke="#fff" stroke-width="2.4"/>${MAKI[icon] ? maki(icon, 19, 18.6, 17, '#fff') : ph(icon as keyof typeof ICONS, 19, 18.6, 19, '#fff')}`);
}

function shieldSvg(kind: SignKind): string {
  const { bg, fg } = SIGN[kind];
  return svg(24, 16, `<rect x="0" y="0" width="24" height="16" rx="3.4" fill="${bg}"/><rect x="1.1" y="1.1" width="21.8" height="13.8" rx="2.4" fill="none" stroke="${fg}" stroke-width=".9"/>`);
}

export async function rasterize(code: string, ratio: number): Promise<ImageData> {
  const img = new Image();
  const w = +/width="([\d.]+)"/.exec(code)![1], h = +/height="([\d.]+)"/.exec(code)![1];
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(code.replace(/width="[\d.]+" height="[\d.]+"/, `width="${w * ratio}" height="${h * ratio}"`));
  await img.decode();
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * ratio);
  cv.height = Math.ceil(h * ratio);
  const g = cv.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, cv.width, cv.height);
}

/** Fabrica bajo demanda cualquier icono que pida el estilo. */
export function installImages(map: GlMap, isDark: () => boolean) {
  const ratio = Math.min(3, Math.max(2, Math.ceil(window.devicePixelRatio || 2)));
  const make = async (id: string) => {
    const i = id.indexOf('-'), type = id.slice(0, i), arg = id.slice(i + 1);
    let code: string | null = null, opts: Parameters<GlMap['addImage']>[2] = { pixelRatio: ratio };
    if (type === 'poi') code = arg === 'peak' ? svg(14, 14, `<path d="M7 1.5 13 12H1Z" fill="${isDark() ? '#93A0A7' : '#7B858B'}"/>`) : poiSvg(arg, TILE_ICON[arg] ?? 'marker', isDark());
    else if (type === 'shield') {
      code = shieldSvg(arg as SignKind);
      const r = ratio;
      opts = { pixelRatio: r, stretchX: [[5 * r, 19 * r]], stretchY: [[5 * r, 11 * r]], content: [3 * r, 2 * r, 21 * r, 14 * r] };
    } else if (type === 'hz') {
      const [kind, lim] = arg.split(':');
      code = hazardSvg(kind as HazardKind, lim ? +lim : undefined);
    } else if (type === 'pin') {
      const [icon, color] = arg.split(':');
      code = pinSvg(icon, color ?? '#C4006B');
    } else if (id === 'cam') code = cameraSvg();
    else if (id === 'arrowhead') code = svg(40, 40, '<path d="M20 3 37 33 20 26 3 33Z" fill="#7C0043" stroke="#7C0043" stroke-width="5" stroke-linejoin="round"/><path d="M20 5 35 32 20 25.5 5 32Z" fill="#fff"/>');
    else if (id === 'oneway') {
      code = svg(18, 10, `<path d="M1 5h14M11 1.4 15.4 5 11 8.6" fill="none" stroke="${isDark() ? '#8D9BA5' : '#9AA2A6'}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
    if (!code) return;
    const data = await rasterize(code, ratio);
    if (!map.hasImage(id)) map.addImage(id, data, opts);
  };
  // El motor anterior (equipos sin WebGL 2) avisa con un suceso en lugar de preguntar
  if (GL1) (map as unknown as { on(t: string, f: (e: { id: string }) => void): void }).on('styleimagemissing', (e) => void make(e.id));
  else map.setMissingStyleImageResolver(make);
}
