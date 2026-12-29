/** Dos lados que se piden cosas por mensajes (la pantalla y un worker). Los búferes van sin copiarse. */
export interface Port { postMessage(m: unknown, transfer?: Transferable[]): void; onmessage: ((e: { data: any }) => void) | null }
type Fns = Record<string, (...a: any[]) => unknown>;
interface Bad { name: string; message: string }
const bufs = (v: unknown): Transferable[] => (v instanceof ArrayBuffer ? [v] : []);

/** `fns`: lo que hace este lado. Devuelve cómo se le pide algo al otro. `errors`: clases de error que tienen que llegar siendo ellas. */
export function rpc(port: Port, fns: Fns, errors: (new (m: string) => Error)[] = []) {
  let seq = 0;
  const wait = new Map<number, { ok(v: any): void; no(e: Error): void }>();
  const revive = (b: Bad) => { const C = errors.find((x) => new x('').name === b.name); return C ? new C(b.message) : Object.assign(new Error(b.message), { name: b.name }); };
  port.onmessage = async ({ data: m }) => {
    if (m?.r !== undefined) { const w = wait.get(m.r); wait.delete(m.r); return void (m.e ? w?.no(revive(m.e)) : w?.ok(m.v)); }
    if (!m?.f) return;
    try { const v = await fns[m.f](...m.a); port.postMessage({ r: m.i, v }, bufs(v)); } catch (e: any) { port.postMessage({ r: m.i, e: { name: String(e?.name ?? 'Error'), message: String(e?.message ?? e) } }); }
  };
  const ask = <T>(f: string, ...a: unknown[]): Promise<T> => new Promise<T>((ok, no) => { const i = ++seq; wait.set(i, { ok, no }); port.postMessage({ i, f, a }, a.flatMap(bufs)); });
  /** El otro lado ya no está: quien esperaba, que lo sepa. */
  const close = (why = 'cerrado') => { for (const w of wait.values()) w.no(Object.assign(new Error(why), { name: 'Aparte' })); wait.clear(); };
  return { ask, close };
}
