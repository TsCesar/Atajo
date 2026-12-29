/**
 * El motor sin conexión en su propio hilo. La pantalla solo le pasa la lista de zonas y los ficheros que pide; el mapa de calles de una
 * provincia (40-70 MB) vive allí. Si el aparato no deja poner en marcha el hilo, o se para, se calcula en la pantalla como antes.
 */
import { carry } from '../i18n/index.ts';
import type { RouteRequest } from '../api/routing.ts';
import type { Mode, Place } from '../types.ts';
import { rpc, type Port } from '../util/rpc.ts';
import type { Core, Host } from './core.ts';
import { OfflineRouteError } from './router.ts';

type P = [number, number];
type Remote = Pick<Core, 'offlineRoute' | 'offlineMatrix' | 'offlineSearch' | 'offlineReverse' | 'offlineNearby' | 'warm'>;

export function away(host: Host & { memory: number }, start: () => Promise<(Port & { terminate?(): void; onerror?: unknown }) | null> = launch) {
  let up: Promise<Remote | null> | null = null, ask: ReturnType<typeof rpc>['ask'] | null = null, dead = false;
  const boot = async (): Promise<Remote | null> => {
    const w = await start();
    if (!w) return null;
    const link = rpc(w, { file: host.file, suspect: host.suspect, missingAt: host.missingAt, apart: host.apart }, [OfflineRouteError]);
    (w as { onerror?: unknown }).onerror = () => { dead = true; up = null; ask = null; w.terminate?.(); link.close(); };
    ask = link.ask;
    await link.ask('hello', host.memory);
    // Cada petición lleva la lista de zonas de ese momento: borrar o descargar una no deja nada viejo al otro lado
    const go = <T>(f: string, ...a: unknown[]) => link.ask<T>(f, host.installed(), ...a);
    return {
      offlineRoute: (r: RouteRequest) => go('offlineRoute', r), offlineMatrix: (pts: P[], mode: Mode) => go('offlineMatrix', pts, mode), offlineSearch: (q: string, near: P | null) => go<Place[]>('offlineSearch', q, near),
      offlineReverse: (p: P) => go<Place | null>('offlineReverse', p), offlineNearby: (c: string[], p: P, r: number) => go<Place[]>('offlineNearby', c, p, r), warm: (p: P, what?: { search?: boolean }) => go<boolean>('warm', p, what ?? {}),
    } as Remote;
  };
  return {
    /** Lo que hay al otro lado, o null si hay que calcular aquí. La primera vez lo pone en marcha. */
    ready: (): Promise<Remote | null> => (dead ? Promise.resolve(null) : (up ??= boot().catch(() => { dead = true; return null; }))),
    unload(id?: string) { void ask?.('unload', id).catch(() => {}); },
  };
}

async function launch(): Promise<(Port & { terminate(): void }) | null> {
  if (typeof Worker === 'undefined' || typeof document === 'undefined') return null;
  const code = await fetch('sin-red.js').then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
  return new Worker(URL.createObjectURL(new Blob([carry(), code], { type: 'text/javascript' }))) as unknown as Port & { terminate(): void };
}
