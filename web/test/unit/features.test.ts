import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bucket, enabled, FEATURES, LAUNCH_FREE, type Feature } from '../../src/state/features.ts';

const fs: Feature[] = [
  { id: 'a', name: 'A', tier: 'free', on: true, rollout: 100 },
  { id: 'p', name: 'P', tier: 'premium', on: true, rollout: 100 },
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
