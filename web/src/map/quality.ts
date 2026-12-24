/**
 * Perfiles gráficos. Lo que nunca se recorta en ninguno: la posición del vehículo, la ruta, las
 * carreteras, sus nombres y señales, y las indicaciones. Se recorta lo decorativo: resolución
 * extra, edificios en 3D, relieve, iconos de comercios, números de portal y animaciones.
 */
export type Profile = 'alta' | 'equilibrado' | 'rendimiento' | 'ahorro';
export type GraphicsSetting = 'auto' | Profile;

export const PROFILES: { id: GraphicsSetting; name: string; about: string }[] = [
  { id: 'auto', name: 'Automático', about: 'Elige según el teléfono o la tablet, la batería, la temperatura y la fluidez real del mapa' },
  { id: 'rendimiento', name: 'Máxima fluidez', about: 'Menos resolución y sin 3D ni relieve: el mapa responde antes al mover y al hacer zoom' },
  { id: 'equilibrado', name: 'Equilibrado', about: 'Nítido y fluido; respeta tus ajustes de 3D y relieve' },
  { id: 'alta', name: 'Alta calidad', about: 'Máxima nitidez, edificios en 3D y animaciones a 60 imágenes por segundo' },
  { id: 'ahorro', name: 'Ahorro de batería', about: 'Lo justo para conducir: menos imágenes por segundo y sin adornos' },
];

/**
 * Píxeles que se dibujan como mucho en cada perfil (millones). En una tablet grande la densidad de la
 * pantalla multiplica el trabajo de la GPU: se limita la resolución del mapa para que mover y hacer zoom
 * sigan fluidos. En un móvil normal no cambia nada (ver qualityFor).
 */
const BUDGET = { alta: 7, equilibrado: 4, rendimiento: 2.4, ahorro: 2 } as const;

export interface Quality {
  /** Densidad de píxeles máxima del mapa (la pantalla puede tener más). */
  pixelRatio: number;
  /** Imágenes por segundo como máximo al seguir al coche. */
  maxFps: number;
  /** Si se permiten edificios en 3D y relieve (además del ajuste del usuario). */
  extras: boolean;
  /** Menos etiquetas: sin números de portal ni iconos de comercios en zoom medio. */
  lite: boolean;
  /** Duración del fundido de etiquetas (ms): 0 evita fotogramas de transición. */
  fade: number;
}

export function qualityFor(p: Profile, dpr: number, cssPixels = 0): Quality {
  // Tope por píxeles totales (nunca por debajo de 1: lo esencial sigue nítido)
  const budget = cssPixels > 0 ? Math.sqrt((BUDGET[p] * 1e6) / cssPixels) : Infinity;
  const d = Math.max(1, Math.min(dpr || 1, Math.max(1, budget)));
  switch (p) {
    case 'alta':
      return { pixelRatio: Math.min(d, 2.4), maxFps: 60, extras: true, lite: false, fade: 120 };
    case 'equilibrado':
      return { pixelRatio: Math.min(d, 2), maxFps: 60, extras: true, lite: false, fade: 120 };
    case 'rendimiento':
      return { pixelRatio: Math.min(d, 1.5), maxFps: 30, extras: false, lite: true, fade: 0 };
    case 'ahorro':
      return { pixelRatio: Math.min(d, 1.5), maxFps: 20, extras: false, lite: true, fade: 0 };
  }
}

export interface Device {
  /** GB de memoria según el navegador (aproximado y con tope en 8). */
  memory?: number;
  cores?: number;
  /** píxeles físicos de la pantalla (ancho × alto × densidad²) */
  pixels?: number;
}
export interface Power {
  /** Modo ahorro de batería de Android activado. */
  save: boolean;
  /** Batería en % (-1 si no se sabe). */
  level: number;
  charging: boolean;
  /** Estado térmico de Android: 0 normal, 1 leve, 2 moderado, 3 grave, 4+ crítico (-1 si no se sabe). */
  thermal: number;
}
export interface Decision {
  profile: Profile;
  /** Por qué, en palabras del usuario (solo en automático). */
  why: string;
}

/**
 * El modo automático. Va en orden: primero lo que protege el teléfono (ahorro del sistema,
 * temperatura, poca batería), luego lo medido (tirones reales del mapa) y por último el tipo de
 * teléfono. Nunca sube por sí solo a alta calidad: más calor y más gasto no compensan en el coche.
 */
export function decide(setting: GraphicsSetting, device: Device, power: Power | null, slow: boolean, oldGpu = false): Decision {
  if (setting !== 'auto') return { profile: setting, why: '' };
  if (power?.save) return { profile: 'ahorro', why: 'El teléfono está en modo ahorro de batería' };
  if (power && power.thermal >= 3) return { profile: 'ahorro', why: 'El teléfono está muy caliente' };
  if (power && power.level >= 0 && power.level <= 15 && !power.charging) return { profile: 'ahorro', why: `Queda poca batería (${power.level} %)` };
  if (power && power.thermal === 2) return { profile: 'rendimiento', why: 'El teléfono se está calentando' };
  if (oldGpu) return { profile: 'rendimiento', why: 'Este equipo tiene gráficos antiguos: el mapa va simplificado' };
  if (slow) return { profile: 'rendimiento', why: 'El mapa iba a tirones en este teléfono' };
  if ((device.memory !== undefined && device.memory <= 2) || (device.cores !== undefined && device.cores <= 4)) return { profile: 'rendimiento', why: 'Teléfono con pocos recursos' };
  // Tablet grande sin mucha memoria: muchos píxeles para su GPU
  if ((device.pixels ?? 0) > 2.6e6 && (device.memory === undefined || device.memory <= 4)) return { profile: 'rendimiento', why: 'Pantalla grande: se prioriza la fluidez' };
  return { profile: 'equilibrado', why: 'Todo en orden' };
}

/**
 * Fluidez medida de verdad: intervalos entre imágenes mientras el mapa se dibuja seguido (gestos,
 * animaciones, navegación). Tirones = el 90 % más rápido tarda más de 50 ms (menos de 20 por
 * segundo). Una vez detectados, se mantienen hasta que se reinicia la app: si no, el perfil más
 * ligero iría fluido, se volvería al pesado y se repetiría el ciclo cada pocos minutos.
 */
export class Smoothness {
  private buf: number[] = [];
  private last = 0;
  private changed = -Infinity;
  slow = false;

  private onChange: (slow: boolean) => void;
  private size: number;

  constructor(onChange: (slow: boolean) => void, size = 90) {
    this.onChange = onChange;
    this.size = size;
  }

  /** Llamar en cada imagen que dibuja el mapa, con su hora (ms). */
  frame(t: number) {
    const dt = t - this.last;
    this.last = t;
    // Más de 250 ms de hueco es que el mapa estaba quieto, no un tirón
    if (dt <= 0 || dt > 250) return;
    this.buf.push(dt);
    if (this.buf.length < this.size) return;
    const sorted = [...this.buf].sort((a, b) => a - b), p90 = sorted[Math.floor(sorted.length * 0.9)];
    this.buf = [];
    // Más de un 10 % de imágenes por encima de 40 ms (menos de 25 por segundo) ya se nota al arrastrar
    if (this.slow || p90 <= 40) return;
    const next = true;
    if (t - this.changed > 120_000) {
      this.slow = next;
      this.changed = t;
      this.onChange(next);
    }
  }
}
