import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isYes, parseVoice } from '../../src/nav/voicecmd.ts';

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

test('voz: casa, trabajo y silencio', () => {
  assert.deepEqual(parseVoice('Llévame a casa'), { kind: 'home' }); assert.deepEqual(parseVoice('vamos al trabajo'), { kind: 'work' }); assert.deepEqual(parseVoice('volver a casa, por favor'), { kind: 'home' });
  assert.deepEqual(parseVoice('Llévame a Casa Botines'), { kind: 'search', text: 'Casa Botines' }, 'un sitio que empieza por «casa» no es tu casa');
  assert.deepEqual(parseVoice('Silencio'), { kind: 'mute' }); assert.deepEqual(parseVoice('quita la voz'), { kind: 'mute' }); assert.deepEqual(parseVoice('activa la voz'), { kind: 'unmute' });
});

test('variantes y lo que no se entiende', () => {
  assert.deepEqual(parseVoice('oye, ¿a qué hora llego?'), { kind: 'left' });
  assert.deepEqual(parseVoice('para en una gasolinera'), { kind: 'stop', cat: 'fuel' });
  assert.deepEqual(parseVoice('busca la farmacia'), { kind: 'category', cat: 'pharmacy' });
  assert.deepEqual(parseVoice('búscame el Hospital de León'), { kind: 'search', text: 'el Hospital de León' });
  assert.equal(parseVoice('qué tiempo hace').kind, 'unknown');
  assert.equal(parseVoice('').kind, 'unknown');
});

test('terminar la ruta por voz solo con un sí claro', () => {
  for (const y of ['Sí', 'sí, termina', 'Vale', 'de acuerdo', 'Confirmo']) assert.equal(isYes(y), true, y);
  for (const n of ['No', 'no, sigue', 'sí no', 'espera', 'qué', '', 'simplemente sigue']) assert.equal(isYes(n), false, n);
});
test('órdenes de voz: límite, batería, evitar y avisar', () => {
  assert.deepEqual(parseVoice('¿Cuál es el límite de velocidad?'), { kind: 'limit' }); assert.deepEqual(parseVoice('¿a cuánto puedo ir?'), { kind: 'limit' });
  assert.deepEqual(parseVoice('¿Cuánta batería me queda?'), { kind: 'battery' });
  assert.deepEqual(parseVoice('Evita los peajes'), { kind: 'avoid', what: 'tolls', on: true }); assert.deepEqual(parseVoice('sin autopistas'), { kind: 'avoid', what: 'motorways', on: true });
  assert.deepEqual(parseVoice('vuelve a usar las autopistas'), { kind: 'avoid', what: 'motorways', on: false });
  assert.deepEqual(parseVoice('Hay un accidente'), { kind: 'report', what: 'accident' }); assert.deepEqual(parseVoice('avisa de un control de la guardia civil'), { kind: 'report', what: 'police' });
  assert.deepEqual(parseVoice('hay una carretera cortada'), { kind: 'report', what: 'closed' });
  // Buscar algo que se llama parecido no es avisar
  assert.equal(parseVoice('Busca Hotel Accidente').kind, 'search'); assert.equal(parseVoice('hay sitio para aparcar').kind, 'unknown');
});
