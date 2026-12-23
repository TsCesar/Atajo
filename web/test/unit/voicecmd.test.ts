import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseVoice } from '../../src/nav/voicecmd.ts';

test('órdenes de voz del encargo', () => {
  assert.deepEqual(parseVoice('Busca una gasolinera'), { kind: 'category', cat: 'fuel' });
  assert.deepEqual(parseVoice('Busca Karting GP de León'), { kind: 'search', text: 'Karting GP de León' });
  assert.deepEqual(parseVoice('Añade una parada para comer'), { kind: 'stop', cat: 'food' });
  assert.deepEqual(parseVoice('Busca aparcamiento'), { kind: 'category', cat: 'parking' });
  assert.deepEqual(parseVoice('¿Cuánto falta?'), { kind: 'left' });
  assert.deepEqual(parseVoice('¿Qué puedo visitar cerca?'), { kind: 'sights' });
  assert.deepEqual(parseVoice('Repite la instrucción'), { kind: 'repeat' });
  assert.deepEqual(parseVoice('Cancela la ruta'), { kind: 'cancel' });
});

test('variantes y lo que no se entiende', () => {
  assert.deepEqual(parseVoice('oye, ¿a qué hora llego?'), { kind: 'left' });
  assert.deepEqual(parseVoice('para en una gasolinera'), { kind: 'stop', cat: 'fuel' });
  assert.deepEqual(parseVoice('busca la farmacia'), { kind: 'category', cat: 'pharmacy' });
  assert.deepEqual(parseVoice('búscame el Hospital de León'), { kind: 'search', text: 'el Hospital de León' });
  assert.equal(parseVoice('qué tiempo hace').kind, 'unknown');
  assert.equal(parseVoice('').kind, 'unknown');
});
