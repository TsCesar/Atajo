// Servidor de avisos compartidos de Atajo. Sin dependencias:  PORT=8787 node server.mjs
//
//   GET    /reports?bbox=oeste,sur,este,norte   avisos vivos de una zona
//   POST   /reports            {id,kind,lng,lat}   cabecera X-Atajo-Key
//   POST   /reports/:id/vote   {still}             cabecera X-Atajo-Key
//   DELETE /reports/:id                            solo quien lo creó
//
// La clave es un número al azar que genera cada móvil: no identifica a nadie y aquí solo se guarda su huella.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';

const MIN = 60e3;
/** minutos que vive cada aviso si nadie lo confirma (igual que en web/src/state/reports.ts) */
const TTL = { radar: 120, police: 60, accident: 90, jam: 45, object: 180, closed: 720 };
const hash = (s) => createHash('sha256').update(s).digest('base64url').slice(0, 22);

export function createServer({ file = '', now = Date.now, perHour = 30 } = {}) {
  /** id -> {id, kind, lng, lat, t, yes, no, by, voters} */
  const all = new Map();
  const rate = new Map();
  let dirty = false;

  if (file && fs.existsSync(file)) for (const r of JSON.parse(fs.readFileSync(file, 'utf8'))) all.set(r.id, r);

  const alive = (r) => now() - r.t < TTL[r.kind] * MIN * (1 + Math.min(3, r.yes) * 0.5) && r.no < 2 + r.yes;
  const sweep = () => {
    for (const r of all.values()) if (!alive(r)) all.delete(r.id), (dirty = true);
    for (const [k, v] of rate) if (now() - v.t > 60 * MIN) rate.delete(k);
    if (!file || !dirty) return;
    dirty = false;
    fs.writeFileSync(file + '.tmp', JSON.stringify([...all.values()]));
    fs.renameSync(file + '.tmp', file);
  };
  const timer = setInterval(sweep, 30e3);
  timer.unref();

  const allowed = (key) => {
    const r = rate.get(key);
    if (!r || now() - r.t > 60 * MIN) return rate.set(key, { t: now(), n: 1 }), true;
    return ++r.n <= perHour;
  };

  const body = (req) =>
    new Promise((ok, no) => {
      let s = '';
      req.on('data', (c) => {
        s += c;
        if (s.length > 1000) no(Object.assign(new Error('demasiado largo'), { status: 413 })), req.destroy();
      });
      req.on('end', () => {
        try {
          ok(JSON.parse(s || '{}'));
        } catch {
          no(Object.assign(new Error('JSON no válido'), { status: 400 }));
        }
      });
      req.on('error', no);
    });

  async function route(req, url) {
    const [, root, id, what] = url.pathname.split('/');
    if (req.method === 'OPTIONS') return [204];
    if (!root) return [200, { servicio: 'avisos de Atajo', vivos: all.size }];
    if (root !== 'reports') return [404, { error: 'no existe' }];

    if (req.method === 'GET' && !id) {
      const b = (url.searchParams.get('bbox') ?? '').split(',').map(Number);
      if (b.length !== 4 || b.some((x) => !Number.isFinite(x)) || b[2] - b[0] > 5 || b[3] - b[1] > 5) return [400, { error: 'bbox=oeste,sur,este,norte, de 5 grados como mucho' }];
      const list = [...all.values()].filter((r) => r.lng >= b[0] && r.lng <= b[2] && r.lat >= b[1] && r.lat <= b[3] && alive(r));
      return [200, list.sort((x, y) => y.t - x.t).slice(0, 500).map((r) => ({ id: r.id, kind: r.kind, lng: r.lng, lat: r.lat, t: r.t, votes: r.yes }))];
    }

    const raw = String(req.headers['x-atajo-key'] ?? '');
    if (raw.length < 16 || raw.length > 64) return [401, { error: 'falta la clave del móvil' }];
    const key = hash(raw);

    if (req.method === 'POST' && !id) {
      const r = await body(req);
      if (!/^[a-z0-9]{6,20}$/.test(r.id ?? '') || !Object.hasOwn(TTL, r.kind ?? '') || !(Math.abs(r.lat) <= 85) || !(Math.abs(r.lng) <= 180)) return [400, { error: 'aviso no válido' }];
      if (all.has(r.id)) return [409, { error: 'ya existe' }];
      if (!allowed(key)) return [429, { error: 'demasiados avisos seguidos' }];
      // Si ya hay uno igual a menos de 150 m, cuenta como confirmación
      const same = [...all.values()].find((x) => x.kind === r.kind && alive(x) && Math.hypot((x.lng - r.lng) * Math.cos((r.lat * Math.PI) / 180), x.lat - r.lat) * 111195 < 150);
      dirty = true;
      if (same && !same.voters.includes(key)) same.yes++, same.voters.push(key);
      if (same) return [200, { id: same.id }];
      all.set(r.id, { id: r.id, kind: r.kind, lng: +(+r.lng).toFixed(5), lat: +(+r.lat).toFixed(5), t: now(), yes: 0, no: 0, by: key, voters: [key] });
      return [201, { id: r.id }];
    }

    const r = all.get(id);
    if (!r) return [404, { error: 'no existe' }];
    if (req.method === 'DELETE' && !what) {
      if (r.by !== key) return [403, { error: 'solo lo puede borrar quien lo creó' }];
      all.delete(id);
      dirty = true;
      return [204];
    }
    if (req.method === 'POST' && what === 'vote') {
      const { still } = await body(req);
      if (typeof still !== 'boolean') return [400, { error: 'still: true o false' }];
      if (!r.voters.includes(key)) r.voters.push(key), still ? r.yes++ : r.no++, (dirty = true);
      return [200, { votes: r.yes }];
    }
    return [405, { error: 'método no permitido' }];
  }

  const server = http.createServer(async (req, res) => {
    let out;
    try {
      out = await route(req, new URL(req.url, 'http://x'));
    } catch (e) {
      out = [e.status ?? 500, { error: e.status ? e.message : 'error interno' }];
      if (!e.status) console.error(e);
    }
    const [status, json] = out;
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, X-Atajo-Key', 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Cache-Control': 'no-store' });
    res.end(json === undefined ? undefined : JSON.stringify(json));
  });
  server.on('close', () => clearInterval(timer));
  server.flush = sweep;
  return server;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const port = +(process.env.PORT ?? 8787), file = process.env.DATA ?? 'avisos.json';
  const s = createServer({ file }).listen(port, () => console.log(`Avisos de Atajo en el puerto ${port}, guardados en ${file}`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => (s.flush(), process.exit(0)));
}
