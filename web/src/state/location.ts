import { computed, signal } from '@preact/signals';
import { host, on } from '../native/bridge.ts';
import type { Fix } from '../types.ts';
import { JumpFilter, qualityOf, usable, type LocQuality } from '../nav/fixes.ts';
import { trouble, type Sky, type Trouble } from '../nav/where.ts';
import { gpsNow } from '../util/clock.ts';
import { power } from './graphics.ts';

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

const deaf = new Set<() => void>();
/** Cada vez que llega una posición que no se puede usar (state/skylog.ts). */
export function onRefused(fn: () => void): () => void { deaf.add(fn); return () => deaf.delete(fn); }

/** Durante una simulación se ignora el GPS de verdad. */
export const muted = { real: false };

/** Satélites que usa el GPS ahora mismo (-1: GPS parado). null hasta saberlo. */
export const gnss = signal<Sky | null>(null);
/** Si el coche se mueve, según el acelerómetro (solo navegando). */
export const motion = signal<'moving' | 'still' | 'unknown'>('unknown');
/** Cuánto ha girado el coche desde que empezó la ruta (grados, como las agujas del reloj), según el giroscopio. */
export const turned = signal<{ v: number; t: number } | null>(null);
/** false si Android puede dormir la app para ahorrar batería. */
export const batteryFree = signal(true);
/** true si el ahorro de batería que hay puesto apaga la ubicación al apagar la pantalla. */
export const darkOff = signal(false);
/** Segundos que atrasa el reloj con el que el receptor fecha sus posiciones, ya corregidos (Locator.java). 0 si va en hora. */
export const lateClock = signal(0);
/** Segundos que tardó el receptor en dar la primera posición esta vez. */
export const firstFix = signal<number | null>(null);
/** Reloj lento para envejecer la última posición sin redibujar a cada segundo. */
export const clock = signal(gpsNow());
setInterval(() => !document.hidden && (clock.value = gpsNow()), 5000);
// Al volver a la app, la posición que había puede ser de hace horas: no se enseña como actual ni un instante
document.addEventListener('visibilitychange', () => !document.hidden && (clock.value = gpsNow()));

export type { LocQuality };
/** Qué se puede decir de la posición ahora mismo (ver qualityOf). */
export const quality = computed<LocQuality>(() => qualityOf(fix.value, clock.value, precise.value));

const jumps = new JumpFilter();

export function pushFix(f: Fix, simulated = false) {
  if (muted.real && !simulated) return;
  if (!simulated && (!usable(f, gpsNow()) || !jumps.accept(fix.value, f))) { for (const fn of deaf) fn(); return; }
  fix.value = f;
  if (locStatus.value !== 'ok') locStatus.value = 'ok';
  for (const fn of subs) fn(f);
}

on('loc', (p: { lat: number; lng: number; acc: number; speed: number; brg: number; t: number; src?: string; old?: boolean; mock?: boolean; late?: number }) => {
  if (p.late) lateClock.value = p.late;
  pushFix({ lat: p.lat, lng: p.lng, acc: p.acc, speed: p.speed >= 0 ? p.speed : null, brg: p.brg >= 0 ? p.brg : null, t: p.t, src: p.src, old: !!p.old, mock: !!p.mock });
});
on('gnss', (g: { used: number; view: number; strong?: number }) => (gnss.value = { ...g, t: gpsNow() }));
on('motion', (m: { state: 'moving' | 'still' | 'unknown' }) => (motion.value = m.state));
on('turn', (v: number) => (turned.value = { v, t: gpsNow() }));
on('firstfix', (ms: number) => (firstFix.value = Math.round(ms / 1000)));
on('heading', (d: number) => (compass.value = d));
/** false si solo se ha dado permiso para la ubicación aproximada (Android 12+) */
export const precise = signal(true);

/** false si la ubicación está encendida pero sin el receptor de satélites (solo wifi y antenas), o si el equipo no lleva */
export const satOn = signal(true);

on('locstatus', (s: { granted: boolean; fine?: boolean; enabled: boolean; gps?: boolean; battery?: boolean; darkOff?: boolean }) => {
  precise.value = s.fine !== false;
  satOn.value = s.gps !== false;
  darkOff.value = !!s.darkOff;
  if (s.battery !== undefined) batteryFree.value = s.battery;
  if (!s.granted) locStatus.value = 'denied';
  else if (!s.enabled) locStatus.value = 'off';
  else if (locStatus.value !== 'ok') locStatus.value = 'searching';
});

/** Lo que falla con la posición, y por qué. null si es buena y de ahora. */
export const wrong = computed<Trouble | null>(() => trouble({ status: locStatus.value, fix: fix.value, now: clock.value, precise: precise.value, gps: satOn.value, sky: gnss.value, saver: darkOff.value || (!!power.value?.save && !batteryFree.value) }));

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

/** Lo que hace el botón del aviso de ubicación. */
export const fixIt = (go: 'ask' | 'location' | 'battery' | undefined) => (go === 'location' || go === 'battery') && host?.settings ? host.settings(go) : requestLocation();

/** Abre la pantalla del sistema para que Android no duerma Atajo en plena ruta. */
export const openBatterySettings = () => host?.settings?.('battery');

export const locationMode = (m: 'browse' | 'nav' | 'off') => host?.location(m);
export const useCompass = (b: boolean) => host?.compass(b);
