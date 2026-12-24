import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucket, enabled, featureList, FEATURES, GRACE_DAYS, LAUNCH_FREE, limit, refreshFlags, saveEntitlements, storedEntitlements, validFlags, type Feature } from '../../src/state/features.ts';
import { NoBilling, PLANNED } from '../../src/billing/billing.ts';

const fs: Feature[] = [
  { id: 'a', name: 'A', tier: 'free', on: true, rollout: 100 },
  { id: 'p', name: 'P', tier: 'premium', on: true, rollout: 100 },
  { id: 't', name: 'T', tier: 'truck', on: true, rollout: 100 },
  { id: 'b', name: 'B', tier: 'business', on: true, rollout: 100 },
  { id: 'off', name: 'Off', tier: 'free', on: false, rollout: 100 },
  { id: 'half', name: 'Half', tier: 'free', on: true, rollout: 50 },
];

test('en el lanzamiento todo está incluido para todos', () => {
  assert.equal(LAUNCH_FREE, true, 'cambiarlo exige autorización expresa');
  for (const f of FEATURES) assert.equal(enabled(f.id, { bucket: 0 }), true, f.id);
});

test('sin lanzamiento gratuito, lo de pago necesita derecho vigente', () => {
  const o = { launchFree: false, features: fs, bucket: 0, now: 1000 };
  assert.equal(enabled('a', o), true);
  assert.equal(enabled('p', o), false);
  assert.equal(enabled('p', { ...o, ent: { tiers: ['premium'], until: 2000 } }), true);
  assert.equal(enabled('p', { ...o, ent: { tiers: ['premium'], until: 500 } }), false, 'caducado');
  assert.equal(enabled('b', { ...o, ent: { tiers: ['premium'], until: 2000 } }), false);
  assert.equal(enabled('p', { ...o, ent: { tiers: ['business'], until: 2000 } }), true, 'business incluye premium');
  // Truck es independiente de Premium; Business trae las dos, y se pueden tener Premium y Truck a la vez
  assert.equal(enabled('t', { ...o, ent: { tiers: ['premium'], until: 2000 } }), false);
  assert.equal(enabled('t', { ...o, ent: { tiers: ['truck'], until: 2000 } }), true); assert.equal(enabled('p', { ...o, ent: { tiers: ['truck'], until: 2000 } }), false);
  assert.equal(enabled('t', { ...o, ent: { tiers: ['business'], until: 2000 } }), true); assert.equal(enabled('p', { ...o, ent: { tiers: ['truck', 'premium'], until: 2000 } }), true);
});

test('interruptor general y despliegue gradual', () => {
  assert.equal(enabled('off', { features: fs, bucket: 0 }), false);
  assert.equal(enabled('nada', { features: fs, bucket: 0 }), false);
  assert.equal(enabled('half', { features: fs, bucket: 49 }), true);
  assert.equal(enabled('half', { features: fs, bucket: 50 }), false);
});

test('el cubo de despliegue es estable y sin datos personales', () => {
  const m = new Map<string, string>(), st = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  const a = bucket(st), b = bucket(st);
  assert.equal(a, b);
  assert.ok(a >= 0 && a < 100);
  m.set('cubo', 'basura');
  assert.ok(bucket(st) >= 0);
});

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

test('derechos guardados: caducan con días de gracia y no admiten planes inventados', () => {
  const st = mem();
  assert.equal(storedEntitlements(st), null, 'hoy no hay derechos: no hay cobros');
  saveEntitlements({ tiers: ['premium'], until: 1000 }, st);
  assert.equal(storedEntitlements(st)?.until, 1000 + GRACE_DAYS * 86400e3, 'sin conexión se mantiene una semana más');
  st.setItem('derechos', JSON.stringify({ tiers: ['gratis-total', 'free'], until: 9e15 }));
  assert.equal(storedEntitlements(st), null, 'solo las modalidades que existen');
  st.setItem('derechos', '{basura');
  assert.equal(storedEntitlements(st), null);
  saveEntitlements(null, st);
  assert.equal(st.m.has('derechos'), false);
  const ent = { tiers: ['premium' as const], until: 2000 };
  assert.equal(limit('offline.regions', { launchFree: false, ent: null }), 1);
  assert.equal(limit('offline.regions', { launchFree: false, ent, now: 1000 }), 50);
  assert.equal(limit('offline.regions', { launchFree: false, ent, now: 3000 }), 1, 'caducado: límites gratuitos');
  assert.equal(limit('offline.regions'), Infinity, 'durante el lanzamiento no hay límites');
});

test('ajustes remotos: solo apagan o gradúan funciones conocidas; nunca cambian de plan', () => {
  const j = { v: 1, features: { 'smart-stops': { on: false }, explore: { rollout: 250 }, 'no-existe': { on: true }, 'trip-stats': { tier: 'free', rollout: -3 } } };
  assert.deepEqual(validFlags(j), { 'smart-stops': { on: false }, explore: { rollout: 100 }, 'trip-stats': { rollout: 0 } });
  assert.deepEqual(validFlags({ v: 2, features: { explore: { on: false } } }), {}, 'otra versión del formato: se ignora');
  assert.deepEqual(validFlags(null), {});
  const st = mem();
  st.setItem('funciones', JSON.stringify(j));
  const l = featureList(st);
  assert.equal(l.find((f) => f.id === 'smart-stops')!.on, false);
  assert.equal(l.find((f) => f.id === 'trip-stats')!.tier, 'premium', 'el plan no se toca desde fuera');
  assert.equal(enabled('smart-stops', { features: l, bucket: 0 }), false, 'kill switch');
  assert.equal(enabled('trip-stats', { features: l, bucket: 0 }), false, 'despliegue al 0 %');
});

test('ajustes remotos: como mucho una vez al día y sin conexión se queda lo que había', async () => {
  const st = mem();
  let calls = 0;
  const ok = async () => { calls++; return { v: 1, features: { explore: { on: false } } }; };
  assert.equal(await refreshFlags(ok, st, 1e12), true);
  assert.equal(await refreshFlags(ok, st, 1e12 + 3600e3), false, 'una hora después no se vuelve a pedir');
  assert.equal(calls, 1);
  assert.equal(await refreshFlags(async () => { throw new Error('sin red'); }, st, 1e12 + 2 * 86400e3), false);
  assert.equal(featureList(st).find((f) => f.id === 'explore')!.on, false, 'se conserva lo último bueno');
  assert.equal(await refreshFlags(async () => ({ hola: 1 }), st, 1e12 + 3 * 86400e3), false, 'un JSON raro no se guarda');
});

test('facturación preparada sin transacciones: no hay compras ni precios', async () => {
  assert.equal(await NoBilling.available(), false);
  assert.deepEqual(await NoBilling.products(), []);
  assert.deepEqual(await NoBilling.purchase('atajo_premium_mensual'), { ok: false, reason: 'unavailable' });
  assert.equal(await NoBilling.restore(), null);
  assert.ok(PLANNED.every((p) => !('price' in p)), 'los productos previstos no llevan precio');
});
