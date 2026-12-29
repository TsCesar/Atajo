import type { Connector } from '../util/facts.ts';
import { effect, signal, type Signal } from '@preact/signals';
import type { FuelType, Mode, Place } from '../types.ts';
import type { Avoid } from '../api/routing.ts';
import type { Power } from '../nav/lez.ts';
import type { GraphicsSetting } from '../map/quality.ts';
import { defaultPrefs, type Frequency, type StopCat } from '../nav/smartstops.ts';

export interface Settings {
  theme: 'auto' | 'light' | 'dark';
  /** kilómetros o millas ('auto': lo que digan las señales de donde se está, ver state/units.ts) */
  units: 'auto' | 'km' | 'mi';
  /** tamaño del texto de la interfaz (1 = normal) */
  textScale: number;
  /** contraste alto para ver mejor al sol o con poca vista */
  contrast: boolean;
  /** cuánto se mueve la aplicación al abrir y cerrar cosas ('auto': lo que diga el teléfono) */
  motion: 'auto' | 'full' | 'short' | 'none';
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
  /** Smart ETA: aprender de los viajes reales (solo en el teléfono). Desactivado hasta que se pide. */
  etaLearn: boolean;
  /** Smart Stops: cuándo proponer paradas, de qué tipo y si aprende de lo que aceptas o descartas */
  stopsFreq: Frequency;
  stopsCats: Record<StopCat, boolean>;
  stopsLearn: boolean;
  /** desvío máximo de las paradas inteligentes, en minutos (0: el de cada tipo de sitio) */
  stopsMaxDetour: number;
  /** decir las propuestas en voz alta (con la voz en «Todo») */
  stopsVoice: boolean;
  /** tras decir una propuesta, abrir el micrófono para contestar sin tocar la pantalla */
  stopsReply: boolean;
  /** descargas de mapas solo con wifi (o red no medida) */
  offlineWifiOnly: boolean;
  /** lo descargado que se pone al día solo, con wifi: los lugares, todo o nada (state/updates.ts) */
  keepFresh: 'lugares' | 'todo' | 'no';
  /** litros que se suelen repostar: para calcular cuánto se ahorra en una gasolinera más barata */
  fuelLiters: number;
  /** cuánto se quiere parar, en minutos (0: da igual) y si para comer se prefiere algo económico */
  stopsMinutes: number;
  stopsBudget: '' | 'bajo';
  /** fotos solo con wifi o red no medida */
  photosWifi: boolean;
  /** con qué empieza cada viaje nuevo */
  trip: { pace: 'tranquilo' | 'normal' | 'intenso'; minutes: number; leave: number; people: number; meal: number; night: number; parking: number; rest?: boolean; access?: boolean };
  /** cocina preferida para las paradas y los viajes (códigos de cocina: italian, regional…) */
  foodLikes: string[];
  /** motor del coche o la moto ('' = el del combustible elegido) y norma Euro (0 = no se sabe): deciden dónde se puede entrar */
  motor: '' | Power;
  euro: number;
  /** conector del coche eléctrico, para decir qué cargadores sirven ('' = no se sabe) */
  evConnector: Connector;
  /** coche eléctrico: batería útil (kWh, 0 = no se sabe), consumo (kWh/100 km), carga máxima (kW), batería ahora, y márgenes al llegar a un cargador y al destino (%) */
  ev: { kwh: number; use: number; kw: number; now: number; min: number; end: number };
}

const DEFAULTS: Settings = {
  theme: 'auto', units: 'auto', textScale: 1, contrast: false, motion: 'auto', voice: 'all', voiceName: '', voiceRate: 1, mode: 'car',
  avoid: { tolls: false, motorways: false, ferries: false, unpaved: true },
  satellite: false, relief: false, buildings3d: true, graphics: 'auto', showIncidents: true, showRadars: true, showCameras: false,
  alertRadars: true, alertIncidents: true, tolerance: 5, fuel: 'g95', motor: '', euro: 0, ev: { kwh: 0, use: 17, kw: 100, now: 80, min: 10, end: 15 }, consumption: 6.5, cursor: 'arrow', rememberParking: true, trafficKey: '', server: '',
  etaLearn: false, stopsFreq: defaultPrefs().freq, stopsCats: defaultPrefs().cats, stopsLearn: true, stopsMaxDetour: 0, stopsVoice: true, stopsReply: false, offlineWifiOnly: true, keepFresh: 'lugares', fuelLiters: 40, foodLikes: [], stopsMinutes: 0, stopsBudget: '', photosWifi: false, trip: { pace: 'normal', minutes: 480, leave: 600, people: 1, meal: 0, night: 0, parking: 0, rest: true, access: false }, evConnector: '',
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
    // Los ajustes que son objetos se mezclan con sus valores por defecto: así una versión nueva
    // puede añadir opciones sin perder lo que el usuario ya había elegido
    for (const [k, v] of Object.entries(def)) if (v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object') (out as any)[k] = { ...v, ...o[k] };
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
