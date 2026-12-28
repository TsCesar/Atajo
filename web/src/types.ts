import type { Line, LngLat } from './util/geo.ts';
import type { Origin } from './search/discover.ts';

export type Mode = 'car' | 'moto' | 'bike' | 'foot' | 'truck';
/** Los que circulan por carretera como un coche: comparten accesos y giros. */
export const motorized = (m: Mode) => m === 'car' || m === 'moto' || m === 'truck';

/** Posición recibida del GPS. */
export interface Fix {
  lng: number;
  lat: number;
  /** precisión horizontal en metros */
  acc: number;
  /** m/s, o null si el receptor no la da */
  speed: number | null;
  /** grados, o null si está parado o no se conoce */
  brg: number | null;
  t: number;
  /** de dónde sale: fused (combinado del teléfono), gps, network (antenas y wifi), sim (simulación) */
  src?: string;
  /** última posición conocida guardada por el teléfono, no una medida de ahora */
  old?: boolean;
  /** viene de una app que finge la ubicación (opciones de desarrollador) */
  mock?: boolean;
}

export interface Place {
  id: string;
  name: string;
  /** qué es: "Restaurante", "Calle", "Municipio"… */
  kind?: string;
  /** icono de la categoría */
  icon?: string;
  address?: string;
  at: LngLat;
  tags?: Record<string, string>;
  osm?: string;
  fuel?: FuelStation;
  /** de dónde sale: osm, cartociudad, overture, offline… (varios si se han unido duplicados) */
  src?: string[];
  /** confianza de que existe (0-1), cuando la fuente la da (índice abierto) */
  conf?: number;
  /** lo conocido que es (0-1), cuando la fuente lo da (Nominatim, a partir de Wikipedia) */
  imp?: number;
  /** cómo encaja con lo buscado: exacto, todas las palabras o solo en parte */
  quality?: 'exact' | 'complete' | 'partial';
  /** el nombre del cartel, en otro alfabeto, cuando `name` es otro suyo que se puede leer («Micenas», «Μυκήνες») */
  local?: string;
  /** encaja por este otro nombre suyo, y no por el principal */
  as?: string;
  /** el nombre encaja, pero está lejos de la población que se ha escrito: kilómetros hasta ella */
  away?: { town: string; km: number };
  /** población de la ficha y municipio al que pertenece (identificador dentro del paquete de su país) */
  town?: string;
  muni?: number;
  /** estado y fecha de los datos (Live Places) */
  live?: LiveInfo;
  /** recuperado al buscarlo, porque no consta en ningún paquete: de dónde sale y cuánto se puede fiar uno (search/discover.ts) */
  found?: Origin;
}

/** Lo que se sabe de la vigencia de un lugar (atlas/format.ts). */
export interface LiveInfo {
  state: 'unico' | 'confirmado' | 'cerrado' | 'temporal' | 'contradictorio' | 'antiguo';
  /** último dato que lo respalda, AAAAMM (0 = no se sabe) */
  date: number;
  /** AAAAMM en que apareció por primera vez, si es reciente */
  since?: number;
  /** versión del paquete de lugares (AAAA-MM-DD) */
  ver: string;
  cc: string;
  /** dónde está la ficha completa: capa, celda y posición */
  ref?: [string, number, number];
  /** se ha comprobado ahora mismo con la fuente (ms) */
  checked?: number;
}

export type Modifier =
  | 'uturn' | 'sharp right' | 'right' | 'slight right' | 'straight' | 'slight left' | 'left' | 'sharp left';

export type ManeuverType =
  | 'depart' | 'turn' | 'continue' | 'merge' | 'onramp' | 'offramp' | 'fork' | 'endofroad'
  | 'roundabout' | 'exitroundabout' | 'ferry' | 'waypoint' | 'arrive';

export interface Lane {
  dirs: string[];
  /** sirve para seguir la ruta */
  ok: boolean;
  /** de los que sirven, el recomendado */
  best: boolean;
  /** flecha que hay que seguir dentro del carril */
  use?: string;
}

export interface Maneuver {
  /** metros desde el inicio de la ruta */
  d: number;
  type: ManeuverType;
  mod?: Modifier;
  /** número de salida de la rotonda */
  exit?: number;
  /** ángulo de salida respecto a la entrada (0 = recto, 90 = derecha) */
  angle?: number;
  /** calle o carretera que se toma */
  name?: string;
  refs: string[];
  /** destinos que indica el cartel */
  dest?: string;
  /** número de salida de autovía */
  exitRef?: string;
  lanes?: Lane[];
  /** la vía a la que se entra es autovía o autopista */
  motorway: boolean;
  /** se circula por la izquierda: la rotonda gira al revés */
  leftHand?: boolean;
  /** parada intermedia a la que corresponde (type 'waypoint') */
  stop?: number;
}

export interface RoadSpan {
  d: number;
  name?: string;
  refs: string[];
  motorway: boolean;
}

export interface Route {
  id: string;
  mode: Mode;
  line: Line;
  /** metros */
  distance: number;
  /** segundos, sin tráfico en directo salvo que `live` sea true */
  duration: number;
  live: boolean;
  /** retraso por tráfico en segundos, solo si `live` */
  delay: number;
  steps: Maneuver[];
  roads: RoadSpan[];
  /** límite de velocidad por tramo en km/h; 0 = desconocido */
  limits: Int16Array;
  /** 1 donde el límite es el del vehículo (camión, furgoneta) y no el de la señal */
  ownLimit?: Uint8Array;
  /** segundos acumulados en cada vértice */
  times: Float64Array;
  laneHints: { d: number; lanes: Lane[] }[];
  tunnels: [number, number][];
  tolls: [number, number][];
  /** tramos de acceso restringido (solo residentes, zonas de bajas emisiones, carga y descarga…) según Valhalla */
  restricted?: [number, number][];
  ferry: boolean;
  motorwayShare: number;
  /** metros de cada parada; la última es el destino */
  stops: number[];
  summary: string;
  /** offline: calculada en el teléfono con una región descargada (sin tráfico); sendero: el trazado de una ruta a pie señalizada, que no se recalcula */
  source: 'valhalla' | 'osrm' | 'offline' | 'sendero';
  tag?: string;
  /** cortes de carretera que esta ruta esquiva */
  avoids?: string;
  /** vehículo concreto con el que se aprende la hora de llegada, si no basta el modo («truck:t1x») */
  veh?: string;
  /** rutas de camión: qué se ha comprobado y qué hay que vigilar (truck/check.ts) */
  truck?: import('./truck/check.ts').TruckReport;
  /** camiones: metros que quedan entre lo pedido y donde empieza o acaba la ruta, si las calles de alrededor no lo admiten */
  ends?: { from?: { m: number; road: string }; to?: { m: number; road: string } };
  /** sin conexión: países del camino cuyas carreteras no están descargadas */
  gaps?: string[];
  /** camiones: restricciones por día y hora, parte por la red de mercancías peligrosas y países sin límites de velocidad de camión conocidos */
  cal?: import('./truck/calendar.ts').CalendarHit[];
  rimp?: import('./truck/calendar.ts').RimpReport;
  noCaps?: string[];
  /** zonas de bajas emisiones que cruza (nav/lez.ts) */
  zones?: import('./nav/lez.ts').LezHit[];
  /** zonas que esta ruta rodea porque el vehículo no puede entrar: al recalcular en marcha se siguen rodeando */
  areas?: LngLat[][];
  truckRaw?: { at: LngLat; issues: import('./truck/rules.ts').Issue[]; road: string; way: number }[];
}

export type HazardKind =
  | 'radar' | 'tramo' | 'police' | 'accident' | 'jam' | 'stopped' | 'works' | 'closed' | 'lane' | 'object'
  | 'weather' | 'animal' | 'event' | 'truck' | 'zone' | 'other';

/** Todo lo que se avisa en carretera: radares, incidencias de la DGT y avisos de conductores. */
export interface Hazard {
  id: string;
  kind: HazardKind;
  at: LngLat;
  /** final, si es un tramo */
  to?: LngLat;
  label: string;
  detail?: string;
  road?: string;
  /** punto kilométrico */
  km?: number;
  kmTo?: number;
  /** sentido respecto a los kilómetros */
  dir?: 'up' | 'down' | 'both';
  limit?: number;
  since?: number;
  /** hora de la lectura de la que sale, si ya no es reciente */
  stale?: string;
  src: 'dgt' | 'sct' | 'oficial' | 'osm' | 'user' | 'shared';
  mine?: boolean;
  votes?: number;
}

export interface FuelStation {
  id: string;
  name: string;
  at: LngLat;
  address: string;
  town: string;
  hours: string;
  prices: Partial<Record<FuelType, number>>;
  /** fecha y hora de los precios según el Ministerio ("22/12/2026 17:43") */
  updated?: string;
}

export type FuelType = 'g95' | 'g98' | 'diesel' | 'dieselplus' | 'glp';

export interface Camera {
  id: string;
  at: LngLat;
  road: string;
  km?: number;
  img: string;
}
