import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clean, parseLink } from '../../src/api/links.ts';

test('navigate con coordenadas, nombre y modo', () => {
  assert.deepEqual(parseLink('atajo://navigate?lat=40.4168&lng=-3.7038&name=Puerta%20del%20Sol&mode=car'), { kind: 'navigate', to: { at: [-3.7038, 40.4168], name: 'Puerta del Sol' }, mode: 'car' });
  assert.deepEqual(parseLink('atajo://navigate?ll=40.4168,-3.7038'), { kind: 'navigate', to: { at: [-3.7038, 40.4168], name: undefined }, mode: undefined });
  assert.deepEqual(parseLink('ATAJO://Navigate?lat=40&lon=-3&mode=walking'), { kind: 'navigate', to: { at: [-3, 40], name: undefined }, mode: 'foot' });
  assert.deepEqual(parseLink('atajo:///navigate?lat=40&lng=-3'), { kind: 'navigate', to: { at: [-3, 40], name: undefined }, mode: undefined }, 'con la acción en la ruta');
});

test('navigate con dirección', () => {
  assert.deepEqual(parseLink('atajo://navigate?address=Calle+de+Alcal%C3%A1+50,+Madrid&mode=moto'), { kind: 'navigate', to: { address: 'Calle de Alcalá 50, Madrid', name: undefined }, mode: 'moto' });
  assert.deepEqual(parseLink('atajo://navigate?q=Plaza%20Mayor'), { kind: 'navigate', to: { address: 'Plaza Mayor', name: undefined }, mode: undefined });
});

test('add-stop, plan y search', () => {
  assert.deepEqual(parseLink('atajo://add-stop?lat=40.42&lng=-3.69&name=Gasolinera'), { kind: 'add-stop', stop: { at: [-3.69, 40.42], name: 'Gasolinera' } });
  assert.deepEqual(parseLink('atajo://plan?from=40.41,-3.70&to=40.45,-3.68&via=40.42,-3.69|40.43,-3.69&mode=bike'), { kind: 'plan', from: [-3.7, 40.41], to: { at: [-3.68, 40.45], name: undefined }, via: [[-3.69, 40.42], [-3.69, 40.43]], mode: 'bike' });
  assert.deepEqual(parseLink('atajo://plan?from=here&to=Toledo'), { kind: 'plan', from: undefined, to: { address: 'Toledo', name: undefined }, via: [], mode: undefined });
  assert.deepEqual(parseLink('atajo://search?q=farmacia'), { kind: 'search', q: 'farmacia' });
});

test('lo que no es atajo:// no es asunto de este módulo', () => {
  for (const s of ['geo:40,-3', 'https://atajo.app/navigate?lat=1&lng=2', 'atajo:casa', 'javascript:alert(1)']) assert.equal(parseLink(s), null, s);
});

test('se rechaza todo lo que no cuadra, con un motivo', () => {
  const bad = [
    'atajo://navigate?lat=91&lng=0', 'atajo://navigate?lat=40&lng=181', 'atajo://navigate?lat=abc&lng=1', 'atajo://navigate?lat=1e2&lng=1',
    'atajo://navigate?lat=0x10&lng=1', 'atajo://navigate?lat=Infinity&lng=1', 'atajo://navigate?lat=NaN&lng=1', 'atajo://navigate?lat=40',
    'atajo://navigate', 'atajo://navigate?address=%20', 'atajo://navigate?lat=40&lng=-3&mode=avion', 'atajo://borrar-todo?x=1',
    'atajo://plan?to=40,-3&via=' + Array(10).fill('40,-3').join('|'), 'atajo://plan?from=xx&to=40,-3', 'atajo://search?q=a',
    'atajo://navigate?address=' + 'a'.repeat(2100),
  ];
  for (const s of bad) {
    const r = parseLink(s);
    assert.equal(r?.kind, 'error', s);
    assert.ok(r && 'why' in r && r.why.length > 5, s);
  }
});

test('los textos se limpian: sin caracteres de control ni de dirección y con largo máximo', () => {
  const r = parseLink('atajo://navigate?lat=40&lng=-3&name=' + encodeURIComponent('Casa\u0000\u202e de\n Ana') + 'x'.repeat(200));
  assert.equal(r?.kind, 'navigate');
  const n = (r as any).to.name as string;
  assert.ok(n.startsWith('Casa de Ana') && n.length === 80, n);
  assert.equal(clean('  a \t b  ', 10), 'a b');
});

test('Navigation API: preferencias de ruta (avoid) y nombres que resuelve Universal Search', () => {
  const a = parseLink('atajo://navigate?q=Karting%20GP%20de%20Le%C3%B3n&mode=car&avoid=tolls,autopistas');
  assert.deepEqual(a, { kind: 'navigate', to: { address: 'Karting GP de León', name: undefined }, mode: 'car', avoid: ['tolls', 'motorways'] });
  assert.equal(parseLink('atajo://plan?to=42.6,-5.57&avoid=tolls')!.kind, 'plan');
  assert.deepEqual((parseLink('atajo://plan?to=42.6,-5.57&avoid=tolls') as any).avoid, ['tolls']);
  // Un enlace de otra app con un nombre de propiedad de JavaScript se rechaza con un motivo, sin romperse
  for (const bad of ['constructor', 'toString', '__proto__']) assert.equal(parseLink(`atajo://navigate?lat=40&lng=-3&avoid=${bad}`)!.kind, 'error', bad);
  assert.equal(parseLink('atajo://navigate?lat=42.6&lng=-5.57&avoid=helicoptero')!.kind, 'error');
});
