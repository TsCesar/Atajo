import { msg } from '../i18n/index.ts';
import type { LngLat } from '../util/geo.ts';
import type { Mode } from '../types.ts';
import { own } from '../util/own.ts';
import { KINDS, review } from '../truck/profiles.ts';
import type { Truck, TruckKind, TunnelCode } from '../truck/rules.ts';

/**
 * Atajo Navigation API: enlaces `atajo://` que otras apps, webs o atajos del sistema pueden abrir.
 * Todo lo que llega de fuera se valida aquí; lo que no cuadra se rechaza con un motivo legible y
 * no hace nada. Documentación y ejemplos: docs/api-navegacion.md
 *
 *   atajo://navigate?lat=40.4168&lng=-3.7038[&name=Sol][&mode=car]
 *   atajo://navigate?address=Calle%20de%20Alcalá%2050,%20Madrid
 *   atajo://add-stop?lat=..&lng=..[&name=..]
 *   atajo://plan?[from=lat,lng&]to=lat,lng[&via=lat,lng|lat,lng][&mode=..]
 *   atajo://plan?to=..&stop=lat,lng,Nombre&stop=Calle%20Mayor%201,%20León   (paradas con nombre o por dirección)
 *   atajo://search?q=gasolinera
 *   …&vehicle=articulado&height=4&width=2.55&length=16.5&weight=38&gvw=40&axleload=11.5&axles=5&hazmat=D
 *     (vehículo grande: metros y toneladas; hazmat = código de túnel del ADR, o «yes»)
 *   …&avoid=tolls,motorways,ferries,unpaved  (preferencias de la ruta: peajes, autopistas, ferris, sin asfaltar)
 */
export type Target = { at: LngLat; name?: string } | { address: string; name?: string };

export type LinkAction =
  | { kind: 'navigate'; to: Target; mode?: Mode; avoid?: AvoidKey[]; truck?: Truck }
  | { kind: 'add-stop'; stop: Target }
  | { kind: 'plan'; from?: LngLat; to: Target; via: LngLat[]; stops?: Target[]; mode?: Mode; avoid?: AvoidKey[]; truck?: Truck }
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
  truck: 'truck', camion: 'truck', lorry: 'truck', hgv: 'truck',
};
const VEHICLES: Record<string, TruckKind> = {
  rigido: 'rigido', rigid: 'rigido', tractora: 'tractora', tractor: 'tractora', articulado: 'articulado', articulated: 'articulado', semi: 'articulado',
  tren: 'trenCarretera', roadtrain: 'trenCarretera', remolque: 'remolque', trailer: 'remolque', cisterna: 'cisterna', tanker: 'cisterna',
  furgoneta: 'furgoneta', van: 'furgoneta', autocaravana: 'autocaravana', motorhome: 'autocaravana', camper: 'autocaravana',
};
/** Vehículo que manda la otra app. Lo que no dice se rellena con la plantilla de su tipo; lo imposible se rechaza. */
function vehicle(q: URLSearchParams): Truck | string | undefined {
  const keys: [string, 'height' | 'width' | 'length' | 'weight' | 'mma' | 'axle' | 'axles', number][] = [['height', 'height', 6], ['width', 'width', 5], ['length', 'length', 45], ['weight', 'weight', 120], ['gvw', 'mma', 120], ['axleload', 'axle', 30], ['axles', 'axles', 12]];
  const v = q.get('vehicle'), hz = q.get('hazmat');
  if (v === null && hz === null && !keys.some(([k]) => q.get(k) !== null)) return undefined;
  const kind = v === null ? 'rigido' : own(VEHICLES, v.trim().toLowerCase());
  if (!kind) return msg('enlaces.vehiculo_desconocido_usa_rigido');
  const t: Truck = { ...structuredClone(KINDS[kind].make), id: 'api', name: clean(q.get('vehiclename') ?? '', 40) || msg('enlaces.de_otra_app', { que: KINDS[kind].label }), kind };
  for (const [k, f, max] of keys) {
    const s = q.get(k);
    if (s === null) continue;
    const n = /^\d{1,3}([.]\d{1,3})?$/.test(s.trim()) ? Number(s) : NaN;
    if (!(n > 0 && n <= max) || (f === 'axles' && !Number.isInteger(n))) return msg('enlaces.valor_no_valido_en', { k });
    t[f] = n;
  }
  // Si solo llega la masa real o solo la máxima, la otra no puede contradecirla
  if (q.get('gvw') === null && t.weight > t.mma) t.mma = t.weight;
  if (q.get('weight') === null && t.weight > t.mma) t.weight = t.mma;
  if (q.get('axleload') === null) t.axle = Math.min(Math.max(t.axle, Math.ceil((t.weight / t.axles) * 10) / 10), t.weight);
  if (hz !== null) {
    const c = hz.trim().toUpperCase();
    if (!/^(YES|SI|B|C|D|E)$/.test(c)) return msg('enlaces.valor_no_valido_en_hazmat_usa_yes_o_el');
    t.adr = { on: true, code: (/^[BCDE]$/.test(c) ? c : '') as TunnelCode, water: false };
  }
  const bad = review(t).find((x) => x.bad);
  return bad ? msg('enlaces.vehiculo_no_valido', { texto: bad.text }) : t;
}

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
  if (s.length > MAX_LINK) return { kind: 'error', why: msg('enlaces.el_enlace_es_demasiado_largo') };
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return { kind: 'error', why: msg('enlaces.el_enlace_no_es_valido') };
  }
  // atajo://navigate?…  → host "navigate"; algunos sistemas lo dejan en la ruta (atajo:///navigate)
  const action = (u.hostname || u.pathname.replace(/^\/+/, '').split('/')[0]).toLowerCase();
  const q = u.searchParams;
  const one = (k: string) => q.get(k);
  const name = one('name') !== null ? clean(one('name')!, 80) || undefined : undefined;
  let mode: Mode | undefined;
  if (one('mode') !== null) {
    mode = MODES[one('mode')!.trim().toLowerCase()];
    if (!mode) return { kind: 'error', why: msg('enlaces.modo_de_transporte_desconocido_usa_car') };
  }

  let avoid: AvoidKey[] | undefined;
  if (one('avoid') !== null) {
    const parts = one('avoid')!.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean);
    const bad = parts.find((x) => !own(AVOID, x));
    if (bad) return { kind: 'error', why: msg('enlaces.preferencia_desconocida_en_avoid_usa', { bad: bad.slice(0, 20) }) };
    avoid = [...new Set(parts.map((x) => own(AVOID, x)!))];
  }

  const veh = action === 'navigate' || action === 'plan' ? vehicle(q) : undefined;
  if (typeof veh === 'string') return { kind: 'error', why: veh };
  if (veh && mode && mode !== 'truck') return { kind: 'error', why: msg('enlaces.con_un_vehiculo_grande_el_modo_tiene') };
  if (veh) mode = 'truck';

  /** Destino: coordenadas (lat y lng, o ll=lat,lng) o una dirección. */
  const target = (): Target | string => {
    const hasLat = one('lat') !== null || one('lng') !== null || one('lon') !== null;
    if (hasLat) {
      const lat = coord(one('lat'), 90), lng = coord(one('lng') ?? one('lon'), 180);
      if (lat === null || lng === null) return msg('enlaces.coordenadas_no_validas_lat_entre_90_y');
      return { at: [lng, lat], name };
    }
    if (one('ll') !== null) {
      const at = latLng(one('ll'));
      return at ? { at, name } : msg('enlaces.coordenadas_no_validas_en_ll');
    }
    const addr = one('address') ?? one('q');
    if (addr !== null) {
      const a = clean(addr, 200);
      return a.length >= 2 ? { address: a, name } : msg('enlaces.la_direccion_esta_vacia');
    }
    return msg('enlaces.falta_el_destino_lat_y_lng_o_address');
  };

  switch (action) {
    case 'navigate': {
      const t = target();
      return typeof t === 'string' ? { kind: 'error', why: t } : { kind: 'navigate', to: t, mode, ...(avoid ? { avoid } : {}), ...(veh ? { truck: veh } : {}) };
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
        to = at ? { at, name } : clean(one('to')!, 200).length >= 2 ? { address: clean(one('to')!, 200), name } : msg('enlaces.destino_no_valido');
      } else to = target();
      if (typeof to === 'string') return { kind: 'error', why: to };
      let from: LngLat | undefined;
      const f = one('from');
      if (f !== null && f.trim().toLowerCase() !== 'here') {
        const at = latLng(f);
        if (!at) return { kind: 'error', why: msg('enlaces.origen_no_valido_usa_lat_lng_o_here') };
        from = at;
      }
      const via: LngLat[] = [];
      const v = one('via');
      if (v) {
        const parts = v.split('|');
        if (parts.length > MAX_VIA) return { kind: 'error', why: msg('enlaces.como_mucho_paradas_intermedias', { max: MAX_VIA }) };
        for (const p of parts) {
          const at = latLng(p);
          if (!at) return { kind: 'error', why: msg('enlaces.parada_intermedia_no_valida') };
          via.push(at);
        }
      }
      // Paradas con nombre («lat,lng,Almacén») o por dirección, en el orden en que llegan, detrás de las de «via»
      const stops: Target[] = [];
      for (const s of q.getAll('stop')) {
        const m = /^\s*([^,\s]+)\s*,\s*([^,\s]+)\s*(?:,(.*))?$/.exec(s), at = m ? latLng(`${m[1]},${m[2]}`) : null, a = clean(s, 200);
        if (at) stops.push({ at, name: clean(m![3] ?? '', 80) || undefined });
        else if (a.length >= 2 && !/^[+-]?\d+([.]\d+)?\s*,/.test(a)) stops.push({ address: a });
        else return { kind: 'error', why: msg('enlaces.parada_no_valida_usa_lat_lng_nombre_o') };
      }
      if (via.length + stops.length > MAX_VIA) return { kind: 'error', why: msg('enlaces.como_mucho_paradas_intermedias', { max: MAX_VIA }) };
      return { kind: 'plan', from, to, via, mode, ...(stops.length ? { stops } : {}), ...(avoid ? { avoid } : {}), ...(veh ? { truck: veh } : {}) };
    }
    case 'search': {
      const t = clean(one('q') ?? '', 120);
      return t.length >= 2 ? { kind: 'search', q: t } : { kind: 'error', why: msg('enlaces.falta_lo_que_hay_que_buscar_q') };
    }
    default:
      return { kind: 'error', why: msg('enlaces.accion_desconocida', { accion: clean(action, 30) || `(${msg('enlaces.vacia')})` }) };
  }
}
