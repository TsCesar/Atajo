// Correcciones de lugares enviadas por la comunidad, con moderación. Lo usa server.mjs.
//
//   POST /lugares/avisos                 {id,kind,place:{id,name,lng,lat,cc},text,lng?,lat?}   cabecera X-Atajo-Key
//   GET  /lugares/avisos/:id             estado de un aviso propio (misma clave)
//   GET  /lugares/correcciones?desde=ms  las aprobadas, una por línea: las recoge tools/atlas al generar los datos
//   GET  /lugares/pendientes?n=50        moderación (Authorization: Bearer <ADMIN_TOKEN>)
//   POST /lugares/avisos/:id/decidir     {aprobar, motivo?}   moderación
//
// Nada se aplica solo: un aviso queda pendiente hasta que alguien lo aprueba, aunque lo apoyen varios. No se
// guarda quién lo envía, solo una huella de la clave al azar de la instalación.
import { createHash, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';

export const KINDS = ['cerrado', 'trasladado', 'horario', 'direccion', 'ubicacion', 'falta', 'acceso', 'duplicado'];
const NEEDS_TEXT = new Set(['horario', 'direccion', 'falta']), NEEDS_AT = new Set(['ubicacion', 'falta']);
const hash = (s) => createHash('sha256').update(s).digest('base64url').slice(0, 22);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const coord = (x, y) => Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 85;
const meters = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111320;

export function createPlaces({ file = '', admin = '', now = Date.now, max = 50000 } = {}) {
  /** id -> {id, kind, place, text, at, t, by, apoyos, estado, motivo, decidido} */
  const all = new Map();
  let dirty = false;
  if (file && fs.existsSync(file)) {
    try { for (const r of JSON.parse(fs.readFileSync(file, 'utf8'))) if (r && KINDS.includes(r.kind)) all.set(r.id, r); } catch { fs.renameSync(file, `${file}.dañado-${now()}`); }
  }
  const flush = () => {
    // Los rechazados y los ya aplicados hace un año se borran
    for (const r of all.values()) if (r.estado !== 'pendiente' && now() - r.decidido > 365 * 86400e3) { all.delete(r.id); dirty = true; }
    if (!file || !dirty) return;
    dirty = false;
    fs.writeFileSync(file + '.tmp', JSON.stringify([...all.values()]));
    fs.renameSync(file + '.tmp', file);
  };
  const isAdmin = (req) => {
    const t = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ''))?.[1] ?? '';
    if (!admin || admin.length < 20) return false;
    const a = Buffer.from(hash(t)), b = Buffer.from(hash(admin));
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const open = (r) => ({ id: r.id, estado: r.estado, apoyos: r.apoyos.length, ...(r.motivo ? { motivo: r.motivo } : {}) });

  async function route(req, url, { body, allowed, ip }) {
    const [, , what, id, act] = url.pathname.split('/');
    if (what === 'correcciones' && req.method === 'GET') {
      const since = Number(url.searchParams.get('desde') ?? 0) || 0;
      return [200, [...all.values()].filter((r) => r.estado === 'aprobado' && r.decidido >= since).slice(0, 20000).map(({ id, kind, place, text, at, decidido }) => ({ id, kind, place, text, at, t: decidido }))];
    }
    if (what === 'pendientes' && req.method === 'GET') {
      if (!isAdmin(req)) return [401, { error: 'solo moderación' }];
      const n = Math.min(200, Math.max(1, Number(url.searchParams.get('n')) || 50));
      return [200, [...all.values()].filter((r) => r.estado === 'pendiente').sort((a, b) => b.apoyos.length - a.apoyos.length || a.t - b.t).slice(0, n).map(({ by, apoyos, ...r }) => (void by, { ...r, apoyos: apoyos.length }))];
    }
    if (what !== 'avisos') return [404, { error: 'no existe' }];
    if (act === 'decidir' && req.method === 'POST') {
      if (!isAdmin(req)) return [401, { error: 'solo moderación' }];
      const r = all.get(id), d = await body(req);
      if (!r) return [404, { error: 'no existe' }];
      if (typeof d.aprobar !== 'boolean') return [400, { error: 'aprobar: true o false' }];
      Object.assign(r, { estado: d.aprobar ? 'aprobado' : 'rechazado', motivo: clean(d.motivo, 200) || undefined, decidido: now() });
      dirty = true;
      return [200, open(r)];
    }
    const raw = String(req.headers['x-atajo-key'] ?? '');
    if (raw.length < 16 || raw.length > 64) return [401, { error: 'falta la clave del móvil' }];
    const key = hash(raw);
    if (id && req.method === 'GET') { const r = all.get(id); return r && r.apoyos.includes(key) ? [200, open(r)] : [404, { error: 'no existe' }]; }
    if (id || req.method !== 'POST') return [405, { error: 'método no permitido' }];
    const b = await body(req), p = b.place ?? {}, at = coord(b.lng, b.lat) ? [+(+b.lng).toFixed(5), +(+b.lat).toFixed(5)] : null, text = clean(b.text, 400);
    if (!/^[a-z0-9]{6,20}$/.test(b.id ?? '') || !KINDS.includes(b.kind) || !coord(p.lng, p.lat) || !clean(p.name, 120)) return [400, { error: 'aviso no válido' }];
    if ((NEEDS_TEXT.has(b.kind) && text.length < 3) || (NEEDS_AT.has(b.kind) && !at)) return [400, { error: 'faltan datos del aviso' }];
    if (all.has(b.id)) return [409, { error: 'ya existe' }];
    if (!allowed('lugar:' + key, 15) || !allowed('lugar:' + ip, 60)) return [429, { error: 'demasiados avisos seguidos' }];
    if (all.size >= max) return [503, { error: 'cola de moderación llena' }];
    // Dos personas que dicen lo mismo del mismo sitio: se apoya el que ya hay
    const place = { id: clean(p.id, 60), name: clean(p.name, 120), lng: +(+p.lng).toFixed(5), lat: +(+p.lat).toFixed(5), cc: /^[A-Z]{2}$/.test(p.cc ?? '') ? p.cc : '' };
    const same = [...all.values()].find((r) => r.estado === 'pendiente' && r.kind === b.kind && (r.place.id === place.id && b.kind !== 'falta' || (b.kind === 'falta' && clean(r.place.name, 120).toLowerCase() === place.name.toLowerCase())) && meters([r.place.lng, r.place.lat], [place.lng, place.lat]) < 200);
    dirty = true;
    if (same) { if (!same.apoyos.includes(key)) same.apoyos.push(key); if (text && !same.text.includes(text)) same.text = `${same.text} · ${text}`.slice(0, 800); return [200, open(same)]; }
    const r = { id: b.id, kind: b.kind, place, text, at, t: now(), by: key, apoyos: [key], estado: 'pendiente' };
    all.set(r.id, r);
    return [201, open(r)];
  }
  return { route, flush, size: () => [...all.values()].filter((r) => r.estado === 'pendiente').length };
}
