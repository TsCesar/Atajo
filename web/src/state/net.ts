import { computed, signal } from '@preact/signals';
import { on } from '../native/bridge.ts';
import { health, onHealth } from '../api/http.ts';
import type { NetHealth } from '../api/health.ts';

/**
 * Atajo Hybrid, conexión: lo que dice Android (hay red, wifi o datos, validada) más lo que se mide
 * de verdad con las peticiones. Sin conexión se sigue con la ruta en memoria, los mapas descargados
 * y la última información buena, marcada como antigua.
 */
export interface NetInfo {
  online: boolean;
  validated?: boolean;
  metered?: boolean;
  type?: 'wifi' | 'cell' | 'ethernet' | 'other' | 'none';
}

export const netInfo = signal<NetInfo>({ online: typeof navigator === 'undefined' ? true : navigator.onLine });
const measured = signal<NetHealth>('ok');
/** Hora en que se perdió la conexión (0 si hay). */
export const offlineSince = signal(0);

export type Conn = 'online' | 'weak' | 'offline';
export const conn = computed<Conn>(() => {
  const n = netInfo.value;
  if (!n.online || measured.value === 'down') return 'offline';
  if (n.validated === false || measured.value === 'weak') return 'weak';
  return 'online';
});

/** Lo que hay que hacer al recuperar la conexión: refrescar tráfico, avisos, recalcular si se quedó pendiente. */
export const onReconnect = new Set<() => void>();
/** Lo que hay que hacer al perderla (avisar una vez, no a cada petición). */
export const onOffline = new Set<() => void>();

let last: Conn = 'online';
function changed() {
  measured.value = health.state();
  const c = conn.value;
  if (c === 'offline' && last !== 'offline') {
    offlineSince.value = Date.now();
    for (const fn of onOffline) fn();
  }
  if (c !== 'offline' && last === 'offline') {
    offlineSince.value = 0;
    for (const fn of onReconnect) fn();
  }
  last = c;
}

/**
 * Lo que dice Android de la red: cada vez que cambia y, al abrir, con los demás datos del teléfono. El primer aviso sale antes de que haya
 * página que lo oiga, y Android no lo repite si nada cambia: sin leerlo al abrir no se sabría si hay wifi o datos móviles.
 */
export function netIs(n: NetInfo) {
  // Si dice que vuelve a haber red, las medidas de antes ya no valen
  if (n.online && !netInfo.value.online) health.reset();
  netInfo.value = n;
  changed();
}
on('net', netIs);
onHealth.add(changed);
if (typeof window !== 'undefined') {
  addEventListener('online', () => {
    health.reset();
    netInfo.value = { ...netInfo.value, online: true };
    changed();
  });
  addEventListener('offline', () => {
    netInfo.value = { ...netInfo.value, online: false };
    changed();
  });
  // Las medidas caducan solas: se repasa cada 20 s
  setInterval(changed, 20_000);
}
