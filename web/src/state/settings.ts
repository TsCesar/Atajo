import { effect, signal, type Signal } from '@preact/signals';
import type { FuelType, Mode, Place } from '../types.ts';
import type { Avoid } from '../api/routing.ts';
import type { GraphicsSetting } from '../map/quality.ts';

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  voice: 'all' | 'alerts' | 'off';
  voiceName: string;
  voiceRate: number;
  mode: Mode;
  avoid: Avoid;
  satellite: boolean;
  relief: boolean;
  buildings3d: boolean;
  /** perfil gráfico: automático por defecto (ver map/quality.ts) */
  graphics: GraphicsSetting;
  showIncidents: boolean;
  showRadars: boolean;
  showCameras: boolean;
  alertRadars: boolean;
  alertIncidents: boolean;
  tolerance: number;
  fuel: FuelType;
  /** litros cada 100 km */
  consumption: number;
  cursor: 'arrow' | 'car';
  rememberParking: boolean;
  /** clave propia de TomTom: activa el tráfico en directo */
  trafficKey: string;
  /** servidor propio de avisos compartidos */
  server: string;
}

const DEFAULTS: Settings = {
  theme: 'auto', voice: 'all', voiceName: '', voiceRate: 1, mode: 'car',
  avoid: { tolls: false, motorways: false, ferries: false, unpaved: true },
  satellite: false, relief: false, buildings3d: true, graphics: 'auto', showIncidents: true, showRadars: true, showCameras: false,
  alertRadars: true, alertIncidents: true, tolerance: 5, fuel: 'g95', consumption: 6.5, cursor: 'arrow', rememberParking: true, trafficKey: '', server: '',
};

export interface Saved {
  home: Place | null;
  work: Place | null;
  favs: Place[];
  recents: Place[];
  parked: { at: [number, number]; t: number } | null;
}

function load<T extends object>(key: string, def: T): T {
  try {
    const o = JSON.parse(localStorage.getItem(key) ?? '{}');
    const out = { ...def, ...o };
    if ('avoid' in def) (out as any).avoid = { ...(def as any).avoid, ...o.avoid };
    return out;
  } catch {
    return def;
  }
}

function persisted<T extends object>(key: string, def: T): Signal<T> {
  const s = signal(load(key, def));
  effect(() => {
    const v = JSON.stringify(s.value);
    try {
      localStorage.setItem(key, v);
    } catch {
      /* sin espacio: se sigue en memoria */
    }
  });
  return s;
}

export const settings = persisted<Settings>('ajustes', DEFAULTS);
export const saved = persisted<Saved>('sitios', { home: null, work: null, favs: [], recents: [], parked: null });

export const set = (p: Partial<Settings>) => (settings.value = { ...settings.value, ...p });
export const save = (p: Partial<Saved>) => (saved.value = { ...saved.value, ...p });

const slim = (p: Place): Place => ({ id: p.id, name: p.name, kind: p.kind, icon: p.icon, address: p.address, at: p.at, osm: p.osm });

export function addRecent(p: Place) {
  if (p.id === 'me') return;
  save({ recents: [slim(p), ...saved.value.recents.filter((r) => r.id !== p.id && r.name + r.address !== p.name + p.address)].slice(0, 30) });
}
export const isFav = (p: Place) => saved.value.favs.some((f) => f.id === p.id);
export function toggleFav(p: Place) {
  save({ favs: isFav(p) ? saved.value.favs.filter((f) => f.id !== p.id) : [slim(p), ...saved.value.favs] });
}
