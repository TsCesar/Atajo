import { host, on } from '../native/bridge.ts';
import { Health, Usage } from './health.ts';

export class HttpError extends Error {
  readonly kind: 'offline' | 'timeout' | 'http' | 'abort';
  readonly status: number;
  readonly body: string;
  constructor(kind: HttpError['kind'], status = 0, body = '') {
    super(`${kind} ${status}`);
    this.kind = kind;
    this.status = status;
    this.body = body;
  }
}

export interface RequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  timeout?: number;
  signal?: AbortSignal;
}

let seq = 0;
const waiting = new Map<number, (r: { status: number; error?: string }) => void>();
on('http', (r: { id: number; status: number; error?: string }) => {
  const fn = waiting.get(r.id);
  waiting.delete(r.id);
  fn?.(r);
});

/** Calidad real de la conexión, medida con las propias peticiones (ver state/net.ts). */
export const health = new Health();
/** Peticiones por servicio y día, solo en el teléfono (Ajustes → Datos y servicios). */
export const usage = new Usage(load());
let saveTimer = 0;
function load() {
  try {
    return JSON.parse(localStorage.getItem('uso') ?? 'null');
  } catch {
    return null;
  }
}
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};
/** Avisa a quien quiera saber que la conexión ha cambiado de estado. */
export const onHealth = new Set<() => void>();

/**
 * Petición HTTP. En el móvil la hace la parte nativa: así no depende de que el servidor permita CORS
 * y se identifica con el nombre de la app, como piden los servicios de OpenStreetMap.
 * El cuerpo se recoge después de /__res/<id>, sin pasar megas por el puente.
 * Cada petición cuenta para el uso por servicio y para saber si la conexión va bien.
 */
export async function request(url: string, o: RequestOptions = {}): Promise<Response> {
  const h = hostOf(url), t0 = Date.now(), before = health.state(t0);
  if (h) {
    usage.count(h, t0);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem('uso', JSON.stringify(usage.days));
      } catch { /* sin espacio */ }
    }, 3000) as unknown as number;
  }
  let free = () => {};
  try {
    if (h) free = await turn(h, o.signal);
    const r = await send(url, o);
    if (h) health.record(h, true, Date.now() - t0);
    return r;
  } catch (e) {
    // Una respuesta HTTP, aunque sea de error, dice que la red funciona; un 5xx o un 429 es el servicio
    // saturado. Sin respuesta (sin red, tiempo agotado) sí es la conexión. Cancelar no dice nada.
    if (h && e instanceof HttpError && e.kind === 'http') health.record(h, true, Date.now() - t0, Date.now(), !(e.status >= 500 || e.status === 429));
    else if (h && e instanceof HttpError && e.kind !== 'abort') health.record(h, false, Date.now() - t0);
    throw e;
  } finally {
    free();
    if (health.state() !== before) for (const fn of onHealth) fn();
  }
}

/**
 * Peticiones a la vez por servidor. Sin este tope, un servicio colgado ocupaba todos los hilos de la parte
 * nativa y dejaba sin red a los demás: la búsqueda «no respondía» aunque el buscador estuviera bien.
 */
const PER_HOST = 6, SLOW: Record<string, number> = { 'overpass-api.de': 2, 'overpass.private.coffee': 2, 'nominatim.openstreetmap.org': 1 };
const busy = new Map<string, number>(), queue = new Map<string, (() => void)[]>();
async function turn(h: string, signal?: AbortSignal): Promise<() => void> {
  const max = SLOW[h] ?? PER_HOST;
  if ((busy.get(h) ?? 0) >= max) {
    await new Promise<void>((ok, no) => {
      const l = queue.get(h) ?? queue.set(h, []).get(h)!, go = () => { signal?.removeEventListener('abort', cut); ok(); };
      const cut = () => { const i = l.indexOf(go); if (i >= 0) l.splice(i, 1); no(new HttpError('abort')); };
      if (signal?.aborted) return cut();
      l.push(go);
      signal?.addEventListener('abort', cut);
    });
  } else busy.set(h, (busy.get(h) ?? 0) + 1);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    // El sitio pasa directamente al siguiente de la cola
    const next = queue.get(h)?.shift();
    if (next) next(); else busy.set(h, Math.max(0, (busy.get(h) ?? 1) - 1));
  };
}

async function send(url: string, o: RequestOptions = {}): Promise<Response> {
  const timeout = o.timeout ?? 15000;
  if (o.signal?.aborted) throw new HttpError('abort');
  if (!host) return direct(url, o, timeout);
  const id = ++seq;
  let deadline = 0;
  const r = await new Promise<{ status: number; error?: string }>((res) => {
    waiting.set(id, res);
    o.signal?.addEventListener('abort', () => {
      host!.httpCancel(id);
      if (waiting.delete(id)) res({ status: 0, error: 'abort' });
    });
    host!.http(id, o.method ?? 'GET', url, JSON.stringify(o.headers ?? {}), o.body ?? null, timeout);
    // El límite de la parte nativa es entre lecturas: un servidor que gotea podía durar para siempre
    deadline = setTimeout(() => {
      if (!waiting.delete(id)) return;
      host!.httpCancel(id);
      res({ status: 0, error: 'timeout' });
    }, timeout * 1.5 + 3000) as unknown as number;
  }).finally(() => clearTimeout(deadline));
  if (r.error === 'abort') throw new HttpError('abort');
  if (r.error === 'timeout') throw new HttpError('timeout');
  if (!r.status) {
    // Con conexión, lo normal es un certificado mal encadenado: el WebView sabe completarlo y Java no
    if (navigator.onLine && (o.method ?? 'GET') === 'GET' && !o.headers?.['X-Atajo-Final-Url']) return direct(url, o, timeout);
    throw new HttpError('offline');
  }
  const res = await fetch(`/__res/${id}`);
  if (r.status >= 400) throw new HttpError('http', r.status, await res.text().catch(() => ''));
  return res;
}

async function direct(url: string, o: RequestOptions, timeout: number): Promise<Response> {
  const ctl = new AbortController();
  let timedOut = false;
  const t = setTimeout(() => {
    timedOut = true;
    ctl.abort();
  }, timeout);
  o.signal?.addEventListener('abort', () => ctl.abort());
  try {
    const res = await fetch(url, { method: o.method, headers: o.headers, body: o.body, signal: ctl.signal });
    if (!res.ok) throw new HttpError('http', res.status, await res.text().catch(() => ''));
    return res;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(timedOut ? 'timeout' : o.signal?.aborted ? 'abort' : 'offline');
  } finally {
    clearTimeout(t);
  }
}

export const getJson = async <T = any>(url: string, o?: RequestOptions): Promise<T> => (await request(url, o)).json();
export const getText = async (url: string, o?: RequestOptions): Promise<string> => (await request(url, o)).text();
export const isAbort = (e: unknown) => e instanceof HttpError && e.kind === 'abort';
