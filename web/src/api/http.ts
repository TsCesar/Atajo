import { host, on } from '../native/bridge.ts';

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

/**
 * Petición HTTP. En el móvil la hace la parte nativa: así no depende de que el servidor permita CORS
 * y se identifica con el nombre de la app, como piden los servicios de OpenStreetMap.
 * El cuerpo se recoge después de /__res/<id>, sin pasar megas por el puente.
 */
export async function request(url: string, o: RequestOptions = {}): Promise<Response> {
  const timeout = o.timeout ?? 15000;
  if (o.signal?.aborted) throw new HttpError('abort');
  if (!host) return direct(url, o, timeout);
  const id = ++seq;
  const r = await new Promise<{ status: number; error?: string }>((res) => {
    waiting.set(id, res);
    o.signal?.addEventListener('abort', () => {
      host!.httpCancel(id);
      if (waiting.delete(id)) res({ status: 0, error: 'abort' });
    });
    host!.http(id, o.method ?? 'GET', url, JSON.stringify(o.headers ?? {}), o.body ?? null, timeout);
  });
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
