import { computed, signal } from '@preact/signals';
import { host, on } from '../native/bridge.ts';
import type { Fix } from '../types.ts';
import { JumpFilter, qualityOf, type LocQuality } from '../nav/fixes.ts';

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

/** Satélites que usa el GPS ahora mismo (-1: GPS parado). null hasta saberlo. */
export const gnss = signal<{ used: number; view: number; t: number } | null>(null);
/** Si el coche se mueve, según el acelerómetro (solo navegando). */
export const motion = signal<'moving' | 'still' | 'unknown'>('unknown');
/** false si Android puede dormir la app para ahorrar batería. */
export const batteryFree = signal(true);
/** Reloj lento para envejecer la última posición sin redibujar a cada segundo. */
export const clock = signal(Date.now());
setInterval(() => !document.hidden && (clock.value = Date.now()), 5000);

export type { LocQuality };
/** Qué se puede decir de la posición ahora mismo (ver qualityOf). */
export const quality = computed<LocQuality>(() => qualityOf(fix.value, clock.value, precise.value));

const jumps = new JumpFilter();

export function pushFix(f: Fix, simulated = false) {
  if (muted.real && !simulated) return;
  if (!simulated && !jumps.accept(fix.value, f)) return;
  fix.value = f;
  if (locStatus.value !== 'ok') locStatus.value = 'ok';
  for (const fn of subs) fn(f);
}

on('loc', (p: { lat: number; lng: number; acc: number; speed: number; brg: number; t: number; src?: string; old?: boolean; mock?: boolean }) =>
  pushFix({ lat: p.lat, lng: p.lng, acc: p.acc, speed: p.speed >= 0 ? p.speed : null, brg: p.brg >= 0 ? p.brg : null, t: p.t, src: p.src, old: !!p.old, mock: !!p.mock }),
);
on('gnss', (g: { used: number; view: number }) => (gnss.value = { ...g, t: Date.now() }));
on('motion', (m: { state: 'moving' | 'still' | 'unknown' }) => (motion.value = m.state));
on('heading', (d: number) => (compass.value = d));
/** false si solo se ha dado permiso para la ubicación aproximada (Android 12+) */
export const precise = signal(true);

on('locstatus', (s: { granted: boolean; fine?: boolean; enabled: boolean; battery?: boolean }) => {
  precise.value = s.fine !== false;
  if (s.battery !== undefined) batteryFree.value = s.battery;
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

/** Abre la pantalla del sistema para que Android no duerma Atajo en plena ruta. */
export const openBatterySettings = () => host?.settings?.('battery');

export const locationMode = (m: 'browse' | 'nav' | 'off') => host?.location(m);
export const useCompass = (b: boolean) => host?.compass(b);
