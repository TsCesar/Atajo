/**
 * Estado real de la conexión, medido con las propias peticiones de la app: el sistema puede decir
 * que hay red (un wifi sin salida, cobertura de una raya) y aun así no llegar nada.
 */
export type NetHealth = 'ok' | 'weak' | 'down';

interface Sample {
  host: string;
  ok: boolean;
  ms: number;
  t: number;
}

export class Health {
  private recent: Sample[] = [];
  private hosts = new Map<string, { fails: number; until: number }>();
  /** Ventana que cuenta para decidir, ms */
  window = 120_000;

  /**
   * `ok`: llegó una respuesta (la red funciona). `served`: además, el servicio respondió bien; un
   * 5xx o un 429 es un servicio saturado, no falta de conexión, y solo hace descansar a ese servicio.
   */
  record(host: string, ok: boolean, ms: number, t = Date.now(), served = ok) {
    this.recent.push({ host, ok, ms, t });
    while (this.recent.length && (this.recent.length > 40 || t - this.recent[0].t > this.window)) this.recent.shift();
    const h = this.hosts.get(host) ?? { fails: 0, until: 0 };
    if (served) h.fails = 0;
    else if (++h.fails >= 3) h.until = t + 60_000;
    this.hosts.set(host, h);
  }

  /**
   * 'down': casi nada llega (6 de cada 10 fallan); 'weak': bastantes fallos o respuestas muy lentas
   * (la mediana pasa de 4 s); 'ok' en otro caso o sin datos suficientes. Si mientras un servidor no contestaba otro sí lo
   * hizo, el caído es él y no la conexión: con el buscador público colgado, la app se creía sin cobertura.
   */
  state(t = Date.now()): NetHealth {
    const s = this.recent.filter((x) => t - x.t <= this.window && (x.ok || !this.recent.some((y) => y.ok && y.host !== x.host && y.t <= x.t && y.t > x.t - x.ms)));
    if (s.length < 4) return 'ok';
    const bad = s.filter((x) => !x.ok).length / s.length;
    if (bad >= 0.6) return 'down';
    const ms = s.filter((x) => x.ok).map((x) => x.ms).sort((a, b) => a - b);
    const median = ms.length ? ms[Math.floor(ms.length / 2)] : Infinity;
    return bad >= 0.3 || median > 4000 ? 'weak' : 'ok';
  }

  /** Un servicio que ha fallado tres veces seguidas se deja descansar un minuto (se usa el siguiente). */
  resting(host: string, t = Date.now()): boolean {
    return (this.hosts.get(host)?.until ?? 0) > t;
  }

  reset() {
    this.recent = [];
    this.hosts.clear();
  }
}

/** Peticiones por servicio y día, guardadas solo en el teléfono: para conocer el uso real y sus límites. */
export interface UsageDay {
  [host: string]: number;
}
export class Usage {
  days: Record<string, UsageDay> = {};

  constructor(saved?: Record<string, UsageDay> | null) {
    if (saved && typeof saved === 'object') this.days = saved;
  }

  static day(t = Date.now()) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  count(host: string, t = Date.now()) {
    const k = Usage.day(t), d = (this.days[k] ??= {});
    d[host] = (d[host] ?? 0) + 1;
    // Se guardan 31 días
    const keys = Object.keys(this.days).sort();
    while (keys.length > 31) delete this.days[keys.shift()!];
  }

  /** Total por servicio en los últimos `n` días (incluido hoy). */
  total(n: number, t = Date.now()): [string, number][] {
    const out: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const d = this.days[Usage.day(t - i * 86_400_000)];
      if (d) for (const [h, c] of Object.entries(d)) out[h] = (out[h] ?? 0) + c;
    }
    return Object.entries(out).sort((a, b) => b[1] - a[1]);
  }
}

export type ServiceKind = 'mapa' | 'rutas' | 'busqueda' | 'lugares' | 'trafico' | 'combustible' | 'fichas' | 'tiempo' | 'otros';
/** Para qué sirve cada dominio que se consulta: lo que se enseña es la función, no el proveedor. */
export function serviceKind(host: string): ServiceKind {
  const m: [RegExp, ServiceKind][] = [
    [/openfreemap|ign\.es|eox|amazonaws/, 'mapa'], [/valhalla|routing\.openstreetmap/, 'rutas'], [/photon|cartociudad|nominatim|data\.gouv|kadaster|geo\.admin|census\.gov|postcodes|kartverket|geonorge/, 'busqueda'],
    [/overpass|maps\.mail\.ru|githubusercontent|github\.com/, 'lugares'], [/dgt\.es|gencat|transit|tomtom|bison-fute|ndw\.nu|autobahn|digitraffic|verkeerscentrum|euskadi\.eus/, 'trafico'],
    [/minetur|serviciosmin|miteco/, 'combustible'], [/wikipedia|wikimedia|wikidata|jcyl|opendatasoft|madrid\.es/, 'fichas'], [/open-meteo/, 'tiempo'],
  ];
  return m.find(([re]) => re.test(host))?.[1] ?? 'otros';
}
