import { msg } from '../i18n/index.ts';
import type { LngLat } from '../util/geo.ts';

/**
 * Rutas en GPX 1.1: exportar la ruta (paradas como puntos de ruta y el trazado como track) e
 * importar puntos de ruta, waypoints o un track de otra app. Lectura con expresiones sencillas y con
 * límites: un archivo raro no puede colgar la app ni meter miles de paradas.
 */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const c = (n: number) => n.toFixed(6);

export function toGpx(name: string, stops: { name: string; at: LngLat }[], line: LngLat[] = [], when = new Date()): string {
  const pts = stops.map((s) => `    <rtept lat="${c(s.at[1])}" lon="${c(s.at[0])}"><name>${esc(s.name)}</name></rtept>`).join('\n');
  // El trazado se aligera a ~1 punto cada 2 vértices largos: GPX grandes pesan y no aportan
  const step = Math.max(1, Math.ceil(line.length / 5000));
  const trk = line.filter((_, i) => i % step === 0 || i === line.length - 1).map((p) => `      <trkpt lat="${c(p[1])}" lon="${c(p[0])}"/>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Atajo" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata><name>${esc(name)}</name><time>${when.toISOString()}</time></metadata>
  <rte>
    <name>${esc(name)}</name>
${pts}
  </rte>${line.length > 1 ? `
  <trk>
    <name>${esc(name)}</name>
    <trkseg>
${trk}
    </trkseg>
  </trk>` : ''}
</gpx>
`;
}

export interface Gpx { name: string; points: { name?: string; at: LngLat }[]; track: LngLat[] }

const MAX_BYTES = 8 * 1024 * 1024, MAX_POINTS = 200, MAX_TRACK = 100_000;
const unesc = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').trim();
const num = (attrs: string, k: string) => {
  const m = new RegExp(`\\b${k}\\s*=\\s*["']([-+]?\\d+(?:\\.\\d+)?)["']`).exec(attrs);
  return m ? +m[1] : NaN;
};
const ok = (lng: number, lat: number) => Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);

/** null si no es un GPX con puntos válidos. */
export function parseGpx(text: string): Gpx | null {
  if (!text || text.length > MAX_BYTES || !/<gpx[\s>]/i.test(text)) return null;
  const points: Gpx['points'] = [], track: LngLat[] = [];
  const pt = (tag: string, into: (p: { name?: string; at: LngLat }) => boolean) => {
    const re = new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'gi');
    for (let m; (m = re.exec(text)); ) {
      const lat = num(m[1], 'lat'), lng = num(m[1], 'lon');
      if (!ok(lng, lat)) continue;
      const n = m[2] ? /<name>([\s\S]*?)<\/name>/i.exec(m[2])?.[1] : undefined;
      if (!into({ name: n ? unesc(n).slice(0, 120) : undefined, at: [lng, lat] })) break;
    }
  };
  pt('rtept', (p) => points.push(p) < MAX_POINTS);
  if (!points.length) pt('wpt', (p) => points.push(p) < MAX_POINTS);
  pt('trkpt', (p) => track.push(p.at) < MAX_TRACK);
  if (!points.length && track.length < 2) return null;
  const name = /<(?:metadata|rte|trk)>[\s\S]*?<name>([\s\S]*?)<\/name>/i.exec(text)?.[1];
  return { name: name ? unesc(name).slice(0, 120) : msg('gpx.ruta_gpx'), points, track };
}

/**
 * Paradas para planificar: los puntos de ruta o waypoints (como mucho `max`); de un track solo, la
 * salida, la llegada y puntos intermedios repartidos para que la ruta lo siga a grandes rasgos.
 */
export function stopsFromGpx(g: Gpx, max = 9): { name: string; at: LngLat }[] {
  if (g.points.length >= 2 || (g.points.length === 1 && g.track.length < 2)) {
    const l = g.points.length > max ? [...g.points.slice(0, max - 1), g.points[g.points.length - 1]] : g.points;
    return l.map((p, i) => ({ name: p.name || (i === l.length - 1 ? msg('gpx.final_de_la_ruta') : msg('gpx.punto', { i: i + 1 })), at: p.at }));
  }
  const t = g.track, n = Math.min(max, Math.max(2, Math.round(t.length / 50) + 2));
  return Array.from({ length: n }, (_, i) => {
    const p = t[Math.round((i * (t.length - 1)) / (n - 1))];
    return { name: i === 0 ? msg('gpx.inicio_del_track') : i === n - 1 ? msg('gpx.final_del_track') : msg('gpx.punto', { i }), at: p };
  });
}
