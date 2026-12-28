/**
 * Una lectura que esperan varios a la vez. Cada uno puede dejar de esperarla por su cuenta; solo se corta de verdad cuando ya no la
 * espera nadie. Sin esto, al pulsar Buscar se cancelaba lo que había pedido el texto a medio escribir y, con ello, los mismos trozos
 * que acababa de pedir la lista: salían sitios de menos, unas veces sí y otras no.
 */
const cut = (s?: AbortSignal) => s?.reason ?? new DOMException('Cancelado', 'AbortError');

export class Shared<T> {
  private p: Promise<T>;
  private idle: () => void;
  private waiting = 0;
  private over = false;
  /** `idle`: se han ido todos sin que acabe; quien la guarda debe olvidarla y cortarla. */
  constructor(p: Promise<T>, idle: () => void) {
    this.p = p; this.idle = idle;
    const end = () => { this.over = true; };
    p.then(end, end);
  }
  get(signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(cut(signal));
    this.waiting++;
    // Sin forma de cancelar, se la espera hasta el final
    if (!signal || this.over) return this.p;
    return new Promise<T>((ok, no) => {
      const leave = () => { no(cut(signal)); if (!--this.waiting && !this.over) this.idle(); };
      signal.addEventListener('abort', leave, { once: true });
      const off = () => signal.removeEventListener('abort', leave);
      this.p.then((v) => { off(); ok(v); }, (e) => { off(); no(e); });
    });
  }
}

/** Una petición que trae varias cosas compartidas: se corta cuando se han ido los que esperaban cada una de ellas. */
export class Crew {
  private ctl = new AbortController();
  private n: number;
  constructor(n: number) { this.n = n; }
  get signal() { return this.ctl.signal; }
  leave = () => { if (--this.n <= 0) this.ctl.abort(); };
}

/** Lecturas compartidas por clave, con las `max` últimas a mano. Las que fallan o se cortan no se guardan. */
export class SharedMap<K, T> {
  private m = new Map<K, Shared<T>>();
  private max: number;
  constructor(max: number) { this.max = max; }
  delete(k: K) { this.m.delete(k); }
  /** Pone una en marcha; `stop` la corta si se van todos. */
  put(k: K, p: Promise<T>, stop: () => void): Shared<T> {
    const forget = () => { if (this.m.get(k) === s) this.m.delete(k); }, s: Shared<T> = new Shared(p, () => { forget(); stop(); });
    p.catch(forget);
    this.m.set(k, s);
    while (this.m.size > this.max) this.m.delete(this.m.keys().next().value!);
    return s;
  }
  /** La que haya, contada como recién usada. */
  peek(k: K): Shared<T> | undefined {
    const s = this.m.get(k);
    if (s) { this.m.delete(k); this.m.set(k, s); }
    return s;
  }
  get(k: K, start: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
    let s = this.peek(k);
    if (!s) { const c = new AbortController(); s = this.put(k, start(c.signal), () => c.abort()); }
    return s.get(signal);
  }
}
