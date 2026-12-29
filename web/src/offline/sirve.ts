/** El otro lado de `aparte.ts`: el motor, con lo que le falta pedido por mensajes. */
import type { rpc } from '../util/rpc.ts';
import { makeCore, type Core, type Host } from './core.ts';
import type { RegionManifest } from './regions.ts';

export function serveOffline(link: (fns: Record<string, (...a: any[]) => unknown>) => ReturnType<typeof rpc>): void {
  let list: RegionManifest[] = [], core: Core;
  const named = (f: 'offlineRoute' | 'offlineMatrix' | 'offlineSearch' | 'offlineReverse' | 'offlineNearby' | 'warm') => (l: RegionManifest[], ...a: any[]) => { list = l; return (core[f] as (...x: any[]) => unknown)(...a); };
  const { ask } = link({
    hello: (memory: number) => { core = makeCore({ installed: () => list, file: (id, name) => ask('file', id, name), suspect: (id) => void ask('suspect', id), missingAt: (p) => ask('missingAt', p), apart: (a, b) => ask('apart', a, b), memory } satisfies Host); },
    offlineRoute: named('offlineRoute'), offlineMatrix: named('offlineMatrix'), offlineSearch: named('offlineSearch'), offlineReverse: named('offlineReverse'), offlineNearby: named('offlineNearby'), warm: named('warm'),
    unload: (id?: string) => core?.unload(id),
  });
}
