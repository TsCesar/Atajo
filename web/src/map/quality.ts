/**
 * Perfiles gráficos. Lo que nunca se recorta en ninguno: la posición del vehículo, la ruta, las
 * carreteras, sus nombres y señales, y las indicaciones. Se recorta lo decorativo: resolución
 * extra, edificios en 3D, relieve, iconos de comercios, números de portal y animaciones.
 */
import { msg } from '../i18n/index.ts';
export type Profile = 'alta' | 'equilibrado' | 'rendimiento' | 'ahorro';
export type GraphicsSetting = 'auto' | Profile;

export const PROFILES: { id: GraphicsSetting; name: string; about: string }[] = [
  { id: 'auto', name: msg('graficos.automatico'), about: msg('graficos.elige_segun_el_telefono_o_la_tablet_la') },
  { id: 'rendimiento', name: msg('graficos.maxima_fluidez'), about: msg('graficos.menos_resolucion_y_sin_3d_ni_relieve') },
  { id: 'equilibrado', name: msg('graficos.equilibrado'), about: msg('graficos.nitido_y_fluido_respeta_tus_ajustes_de') },
  { id: 'alta', name: msg('graficos.alta_calidad'), about: msg('graficos.maxima_nitidez_edificios_en_3d_y') },
  { id: 'ahorro', name: msg('comun.ahorro_de_bateria'), about: msg('graficos.lo_justo_para_conducir_menos_imagenes') },
];

/**
 * Píxeles que se dibujan como mucho en cada perfil (millones). En una tablet grande la densidad de la
 * pantalla multiplica el trabajo de la GPU: se limita la resolución del mapa para que mover y hacer zoom
 * sigan fluidos. En un móvil normal no cambia nada (ver qualityFor).
 */
const BUDGET = { alta: 7, equilibrado: 4, rendimiento: 2.4, ahorro: 2 } as const;

export interface Quality {
  id: Profile;
  /** Densidad de píxeles máxima del mapa (la pantalla puede tener más). */
  pixelRatio: number;
  /** Imágenes por segundo como máximo al seguir al coche. */
  maxFps: number;
  /** Las que bastan en recta: el mapa avanza menos de un punto por imagen, y con la mitad se gasta la mitad. */
  cruiseFps: number;
  /** Si se permiten edificios en 3D y relieve (además del ajuste del usuario). */
  extras: boolean;
  /** Menos etiquetas: sin números de portal ni iconos de comercios en zoom medio. */
  lite: boolean;
  /**
   * Cada cuánto se recolocan los rótulos mientras el mapa se mueve, y lo que tardan en aparecer (ms). Nunca 0: con 0 MapLibre los recoloca
   * todos en cada imagen, y los perfiles ligeros trabajaban más que los demás (15,5 ms por imagen frente a 12,9 en Madrid; docs/historico/rendimiento-rc4.md).
   */
  fade: number;
}

export function qualityFor(p: Profile, dpr: number, cssPixels = 0): Quality {
  // Tope por píxeles totales (nunca por debajo de 1: lo esencial sigue nítido)
  const budget = cssPixels > 0 ? Math.sqrt((BUDGET[p] * 1e6) / cssPixels) : Infinity;
  const d = Math.max(1, Math.min(dpr || 1, Math.max(1, budget)));
  switch (p) {
    case 'alta':
      return { id: p, pixelRatio: Math.min(d, 2.4), maxFps: 60, cruiseFps: 60, extras: true, lite: false, fade: 300 };
    case 'equilibrado':
      return { id: p, pixelRatio: Math.min(d, 2), maxFps: 60, cruiseFps: 30, extras: true, lite: false, fade: 300 };
    case 'rendimiento':
      return { id: p, pixelRatio: Math.min(d, 1.5), maxFps: 30, cruiseFps: 24, extras: false, lite: true, fade: 400 };
    case 'ahorro':
      return { id: p, pixelRatio: Math.min(d, 1.5), maxFps: 20, cruiseFps: 15, extras: false, lite: true, fade: 400 };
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
  if (power?.save) return { profile: 'ahorro', why: msg('graficos.el_telefono_esta_en_modo_ahorro_de') };
  if (power && power.thermal >= 3) return { profile: 'ahorro', why: msg('graficos.el_telefono_esta_muy_caliente') };
  if (power && power.level >= 0 && power.level <= 15 && !power.charging) return { profile: 'ahorro', why: msg('graficos.queda_poca_bateria', { pct: power.level }) };
  if (power && power.thermal === 2) return { profile: 'rendimiento', why: msg('graficos.el_telefono_se_esta_calentando') };
  if (oldGpu) return { profile: 'rendimiento', why: msg('graficos.este_equipo_tiene_graficos_antiguos_el') };
  if (slow) return { profile: 'rendimiento', why: msg('graficos.el_mapa_iba_a_tirones_en_este_telefono') };
  if ((device.memory !== undefined && device.memory <= 2) || (device.cores !== undefined && device.cores <= 4)) return { profile: 'rendimiento', why: msg('graficos.telefono_con_pocos_recursos') };
  // Tablet grande sin mucha memoria: muchos píxeles para su GPU
  if ((device.pixels ?? 0) > 2.6e6 && (device.memory === undefined || device.memory <= 4)) return { profile: 'rendimiento', why: msg('graficos.pantalla_grande_se_prioriza_la_fluidez') };
  return { profile: 'equilibrado', why: msg('graficos.todo_en_orden') };
}

/**
 * Fluidez medida de verdad, para que «Automático» pase al perfil ligero en los equipos justos. Dos señales:
 *  - con el mapa en movimiento, más de una imagen de cada diez tarda más de 40 ms (menos de 25 por segundo), que ya se nota al arrastrar;
 *  - preparar una imagen ocupa el procesador más de 24 ms de forma habitual, aunque el mapa esté quieto. Se sabe a los pocos segundos de
 *    abrir, sin esperar a que la persona sufra los primeros tirones.
 * Una vez detectado se mantiene: si no, el perfil ligero iría fluido, se volvería al pesado y se repetiría el ciclo cada pocos minutos.
 */
export class Smoothness {
  private buf: number[] = [];
  private work: number[] = [];
  private last = 0;
  slow = false;

  private onChange: (slow: boolean) => void;
  private size: number;

  constructor(onChange: (slow: boolean) => void, size = 60) {
    this.onChange = onChange;
    this.size = size;
  }

  /** Llamar en cada imagen que dibuja el mapa: su hora, lo que ha ocupado el hilo principal y si el mapa se está moviendo. */
  frame(t: number, cpu = 0, moving = true) {
    const dt = t - this.last;
    this.last = t;
    if (this.slow) return;
    // El primer dibujo de cada cosa compila y carga: no es lo habitual. Por eso cuenta el de en medio de muchos
    if (cpu > 0) this.work.push(cpu);
    // Un hueco largo es que el mapa estaba quieto, no un tirón
    if (moving && dt > 0 && dt <= 700) this.buf.push(dt);
    if (this.buf.length >= this.size) {
      const p90 = nth(this.buf, 0.9);
      this.buf = [];
      if (p90 > 40) return this.tell();
    }
    if (this.work.length >= this.size) {
      const mid = nth(this.work, 0.5);
      this.work = [];
      if (mid > 24) this.tell();
    }
  }
  private tell() { this.slow = true; this.onChange(true); }
}
const nth = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];

/** Partes de los puntos del perfil que se dibujan, de más a menos. */
const STEPS = [1, 0.85, 0.72];
/** Imágenes que hacen falta para juzgar un movimiento, y ms a partir de los que se ve ir a tirones (menos de 24 por segundo). */
const ENOUGH = 6, HARD = 42;
/** Una gráfica que tarda tanto en cada imagen no necesita más pruebas: se va directa al último escalón. */
const HOPELESS = 160;
/**
 * Resolución que aguanta la gráfica del equipo. Se cambia SIEMPRE con el mapa quieto y sin dedos encima, un escalón como mucho cada vez, y no
 * vuelve a subir sola: la nitidez no va y viene. La RC4 la bajaba con el dedo puesto, y cambiar el tamaño del lienzo cancela el gesto en
 * marcha: el mapa se quedaba clavado y los iconos borrosos hasta levantarlo (RC4-002, RC4-003).
 *
 * Solo baja cuando lo que tarda es dibujar. Si lo que falta es procesador, con menos puntos iría igual de lento y además borroso.
 */
export class Fit {
  private dts: number[] = [];
  private cpus: number[] = [];
  private hard = 0;
  private step: number;
  constructor(step = 0) { this.step = Math.max(0, Math.min(STEPS.length - 1, step | 0)); }
  get scale() { return STEPS[this.step]; }
  get level() { return this.step; }
  /**
   * Imagen dibujada con el mapa en movimiento, igual que la anterior: `dt`, lo que ha pasado desde ella; `cpu`, lo que ha ocupado el hilo principal (ms).
   * Las hay de más de un segundo: descartarlas por largas dejaba a los equipos más lentos sin bajar nunca.
   */
  frame(dt: number, cpu: number) {
    if (dt <= 0 || dt > 4000) return;
    this.dts.push(dt); this.cpus.push(cpu);
  }
  /** Unas imágenes seguidas con el mapa quieto, nada más aparecer. Dice si hay que bajar ya, sin esperar a que alguien sufra dos arrastres. */
  probe(dts: number[], cpus: number[]): boolean {
    if (dts.length < 3 || this.step >= STEPS.length - 1) return false;
    const dt = nth(dts, 0.5);
    if (dt <= HOPELESS || nth(cpus, 0.5) >= dt * 0.45) return false;
    this.step = STEPS.length - 1;
    return true;
  }
  /** Se ha parado. Dice si hay que bajar un escalón: dos movimientos seguidos a tirones por culpa de la gráfica. */
  rest(): boolean {
    const n = this.dts.length, dt = n ? nth(this.dts, 0.5) : 0, cpu = n ? nth(this.cpus, 0.5) : 0;
    this.dts = []; this.cpus = [];
    if (n >= 3 && dt > HOPELESS && cpu < dt * 0.45 && this.step < STEPS.length - 1) { this.hard = 0; this.step = STEPS.length - 1; return true; }
    if (n < ENOUGH) return false;
    this.hard = dt > HARD && cpu < dt * 0.45 ? this.hard + 1 : 0;
    if (this.hard < 2 || this.step >= STEPS.length - 1) return false;
    this.hard = 0; this.step++;
    return true;
  }
}
