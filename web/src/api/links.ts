import type { LngLat } from '../util/geo.ts';
import type { Mode } from '../types.ts';
import { own } from '../util/own.ts';

/**
 * Atajo Navigation API: enlaces `atajo://` que otras apps, webs o atajos del sistema pueden abrir.
 * Todo lo que llega de fuera se valida aquí; lo que no cuadra se rechaza con un motivo legible y
 * no hace nada. Documentación y ejemplos: docs/api-navegacion.md
 *
 *   atajo://navigate?lat=40.4168&lng=-3.7038[&name=Sol][&mode=car]
 *   atajo://navigate?address=Calle%20de%20Alcalá%2050,%20Madrid
 *   atajo://add-stop?lat=..&lng=..[&name=..]
 *   atajo://plan?[from=lat,lng&]to=lat,lng[&via=lat,lng|lat,lng][&mode=..]
 *   atajo://search?q=gasolinera
 *   …&avoid=tolls,motorways,ferries,unpaved  (preferencias de la ruta: peajes, autopistas, ferris, sin asfaltar)
 */
export type Target = { at: LngLat; name?: string } | { address: string; name?: string };

export type LinkAction =
  | { kind: 'navigate'; to: Target; mode?: Mode; avoid?: AvoidKey[] }
  | { kind: 'add-stop'; stop: Target }
  | { kind: 'plan'; from?: LngLat; to: Target; via: LngLat[]; mode?: Mode; avoid?: AvoidKey[] }
  | { kind: 'search'; q: string }
  | { kind: 'error'; why: string };

export type AvoidKey = 'tolls' | 'motorways' | 'ferries' | 'unpaved';
const AVOID: Record<string, AvoidKey> = { tolls: 'tolls', peajes: 'tolls', toll: 'tolls', motorways: 'motorways', autopistas: 'motorways', highways: 'motorways', ferries: 'ferries', ferri: 'ferries', ferry: 'ferries', unpaved: 'unpaved', tierra: 'unpaved' };

export const MAX_LINK = 2000;
export const MAX_VIA = 8;
const MODES: Record<string, Mode> = {
  car: 'car', coche: 'car', driving: 'car', drive: 'car',
  moto: 'moto', motorcycle: 'moto',
  bike: 'bike', bici: 'bike', bicycle: 'bike', cycling: 'bike',
  foot: 'foot', pie: 'foot', walking: 'foot', walk: 'foot',
};

/** Quita caracteres de control y espacios sobrantes; recorta a `max`. */
export function clean(s: string, max: number): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

const NUM = /^[+-]?(\d{1,3})(\.\d{1,12})?$/;
/** Número de coordenada en texto plano, sin exponentes, hexadecimales ni infinitos. */
function coord(s: string | null, max: number): number | null {
  if (s == null) return null;
  const t = s.trim();
  if (!NUM.test(t)) return null;
  const v = Number(t);
  return Number.isFinite(v) && Math.abs(v) <= max ? Math.round(v * 1e7) / 1e7 : null;
}

/** "lat,lng" → [lng, lat] */
export function latLng(s: string | null): LngLat | null {
  if (!s) return null;
  const m = /^\s*([^,\s]+)\s*,\s*([^,\s]+)\s*$/.exec(s);
  if (!m) return null;
  const lat = coord(m[1], 90), lng = coord(m[2], 180);
  return lat === null || lng === null ? null : [lng, lat];
}

export function parseLink(raw: string): LinkAction | null {
  const s = raw.trim();
  if (!/^atajo:\/\//i.test(s)) return null;
  if (s.length > MAX_LINK) return { kind: 'error', why: 'El enlace es demasiado largo' };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return { kind: 'error', why: 'El enlace no es válido' };
  }
  // atajo://navigate?…  → host "navigate"; algunos sistemas lo dejan en la ruta (atajo:///navigate)
  const action = (u.hostname || u.pathname.replace(/^\/+/, '').split('/')[0]).toLowerCase();
  const q = u.searchParams;
  const one = (k: string) => q.get(k);
  const name = one('name') !== null ? clean(one('name')!, 80) || undefined : undefined;
  let mode: Mode | undefined;
  if (one('mode') !== null) {
    mode = MODES[one('mode')!.trim().toLowerCase()];
    if (!mode) return { kind: 'error', why: 'Modo de transporte desconocido: usa car, moto, bike o foot' };
  }

  let avoid: AvoidKey[] | undefined;
  if (one('avoid') !== null) {
    const parts = one('avoid')!.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const bad = parts.find((x) => !own(AVOID, x));
    if (bad) return { kind: 'error', why: `Preferencia desconocida en avoid: ${bad.slice(0, 20)} (usa tolls, motorways, ferries o unpaved)` };
    avoid = [...new Set(parts.map((x) => own(AVOID, x)!))];
  }

  /** Destino: coordenadas (lat y lng, o ll=lat,lng) o una dirección. */
  const target = (): Target | string => {
    const hasLat = one('lat') !== null || one('lng') !== null || one('lon') !== null;
    if (hasLat) {
      const lat = coord(one('lat'), 90), lng = coord(one('lng') ?? one('lon'), 180);
      if (lat === null || lng === null) return 'Coordenadas no válidas: lat entre -90 y 90, lng entre -180 y 180';
      return { at: [lng, lat], name };
    }
    if (one('ll') !== null) {
      const at = latLng(one('ll'));
      return at ? { at, name } : 'Coordenadas no válidas en ll';
    }
    const addr = one('address') ?? one('q');
    if (addr !== null) {
      const a = clean(addr, 200);
      return a.length >= 2 ? { address: a, name } : 'La dirección está vacía';
    }
    return 'Falta el destino: lat y lng, o address';
  };

  switch (action) {
    case 'navigate': {
      const t = target();
      return typeof t === 'string' ? { kind: 'error', why: t } : { kind: 'navigate', to: t, mode, ...(avoid ? { avoid } : {}) };
    }
    case 'add-stop':
    case 'addstop': {
      const t = target();
      return typeof t === 'string' ? { kind: 'error', why: t } : { kind: 'add-stop', stop: t };
    }
    case 'plan': {
      let to: Target | string;
      if (one('to') !== null) {
        const at = latLng(one('to'));
        to = at ? { at, name } : clean(one('to')!, 200).length >= 2 ? { address: clean(one('to')!, 200), name } : 'Destino no válido';
      } else to = target();
      if (typeof to === 'string') return { kind: 'error', why: to };
      let from: LngLat | undefined;
      const f = one('from');
      if (f !== null && f.trim().toLowerCase() !== 'here') {
        const at = latLng(f);
        if (!at) return { kind: 'error', why: 'Origen no válido: usa lat,lng o here' };
        from = at;
      }
      const via: LngLat[] = [];
      const v = one('via');
      if (v) {
        const parts = v.split('|');
        if (parts.length > MAX_VIA) return { kind: 'error', why: `Como mucho ${MAX_VIA} paradas intermedias` };
        for (const p of parts) {
          const at = latLng(p);
          if (!at) return { kind: 'error', why: 'Parada intermedia no válida' };
          via.push(at);
        }
      }
      return { kind: 'plan', from, to, via, mode, ...(avoid ? { avoid } : {}) };
    }
    case 'search': {
      const t = clean(one('q') ?? '', 120);
      return t.length >= 2 ? { kind: 'search', q: t } : { kind: 'error', why: 'Falta lo que hay que buscar (q)' };
    }
    default:
      return { kind: 'error', why: `Acción desconocida: ${clean(action, 30) || '(vacía)'}` };
  }
}
