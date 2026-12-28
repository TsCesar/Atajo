/** Tráfico: lo reciente, lo antiguo y lo que ya no vale se distinguen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import '../ayuda/inline.mjs';
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const T = await import('../../src/state/traffic.ts'), { hazardPhrase } = await import('../../src/nav/sayings.ts');

test('incidencias: al día, antiguas (se dice de qué hora) y, pasada una hora, fuera', () => {
  assert.equal(T.trafficState.value, 'none');
  T.incidentsAt.value = Date.now(); T.ageTraffic(); assert.equal(T.trafficState.value, 'live');
  const t0 = T.incidentsAt.value;
  T.ageTraffic(t0 + 20 * 60e3); assert.equal(T.trafficState.value, 'old'); assert.match(T.trafficHour(), /^\d\d:\d\d$/);
  T.ageTraffic(t0 + 61 * 60e3); assert.equal(T.trafficState.value, 'none'); assert.equal(T.incidentsAt.value, 0); assert.equal(T.incidentList.value.length, 0); assert.ok(T.trafficError.value);
});
test('un aviso sacado de datos antiguos lo dice en voz alta', () => {
  const h = { id: 'x', kind: 'works' as const, at: [0, 0] as [number, number], label: 'Obras', src: 'dgt' as const };
  assert.match(hazardPhrase(h, 1000, 0), /^Obras a .*\.$/); assert.doesNotMatch(hazardPhrase(h, 1000, 0), /dato/);
  assert.match(hazardPhrase({ ...h, stale: '12:05' }, 1000, 0), /según un dato de las 12:05/);
});
