import { signal } from '@preact/signals';
import { host, on } from '../native/bridge.ts';
import type { Fix } from '../types.ts';

export type LocStatus = 'idle' | 'asking' | 'searching' | 'ok' | 'denied' | 'off';

/** Última posición del GPS. */
export const fix = signal<Fix | null>(null);
/** Rumbo de la brújula del teléfono. */
export const compass = signal<number | null>(null);
export const locStatus = signal<LocStatus>('idle');

const subs = new Set<(f: Fix) => void>();
export function onFix(fn: (f: Fix) => void): () => void {
  subs.add(fn);
  return () => subs.delete(fn);
}

/** Durante una simulación se ignora el GPS de verdad. */
export const muted = { real: false };

export function pushFix(f: Fix, simulated = false) {
  if (muted.real && !simulated) return;
  fix.value = f;
  if (locStatus.value !== 'ok') locStatus.value = 'ok';
  for (const fn of subs) fn(f);
}

on('loc', (p: { lat: number; lng: number; acc: number; speed: number; brg: number; t: number }) =>
  pushFix({ lat: p.lat, lng: p.lng, acc: p.acc, speed: p.speed >= 0 ? p.speed : null, brg: p.brg >= 0 ? p.brg : null, t: p.t }),
);
on('heading', (d: number) => (compass.value = d));
/** false si solo se ha dado permiso para la ubicación aproximada (Android 12+) */
export const precise = signal(true);

on('locstatus', (s: { granted: boolean; fine?: boolean; enabled: boolean }) => {
  precise.value = s.fine !== false;
  if (!s.granted) locStatus.value = 'denied';
  else if (!s.enabled) locStatus.value = 'off';
  else if (locStatus.value !== 'ok') locStatus.value = 'searching';
});

let watch = 0;
function web() {
  if (!navigator.geolocation) return void (locStatus.value = 'denied');
  locStatus.value = 'asking';
  navigator.geolocation.clearWatch(watch);
  watch = navigator.geolocation.watchPosition(
    (p) =>
      pushFix({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, speed: p.coords.speed, brg: Number.isFinite(p.coords.heading as number) ? p.coords.heading : null, t: p.timestamp }),
    (e) => (locStatus.value = e.code === 1 ? 'denied' : 'searching'),
    { enableHighAccuracy: true, maximumAge: 1000 },
  );
}

/** Pide permiso si hace falta y empieza a recibir posiciones. */
export function requestLocation() {
  if (host) {
    if (locStatus.value !== 'ok') locStatus.value = 'asking';
    host.requestLocation();
  } else web();
}

export const locationMode = (m: 'browse' | 'nav' | 'off') => host?.location(m);
export const useCompass = (b: boolean) => host?.compass(b);
