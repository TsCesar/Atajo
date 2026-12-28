// Lecturas compartidas (src/util/shared.ts): que uno deje de esperar no se la quita a los demás
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AtlasFile, type ByteSource } from '../../src/atlas/reader.ts';
import { AtlasSet } from '../../src/atlas/set.ts';
import { CATEGORIES } from '../../src/search/catalog.ts';
import { SharedMap } from '../../src/util/shared.ts';

const tick = () => new Promise((r) => setTimeout(r, 5));
test('compartida: el primero se va y el segundo la recibe; si se van todos, se corta y se puede volver a pedir', async () => {
  const m = new SharedMap<string, number>(4), cuts: string[] = []; let asked = 0, free = () => {};
  const start = (s: AbortSignal) => { asked++; s.addEventListener('abort', () => cuts.push('corte')); return new Promise<number>((ok, no) => { free = () => ok(7); s.addEventListener('abort', () => no(new DOMException('', 'AbortError'))); }); };
  const a = new AbortController(), b = new AbortController();
  const x = m.get('k', start, a.signal), y = m.get('k', start, b.signal);
  a.abort(); await assert.rejects(x, { name: 'AbortError' }); assert.deepEqual(cuts, [], 'la ha cortado aunque otro la esperaba');
  free(); assert.equal(await y, 7); assert.equal(asked, 1); assert.equal(await m.get('k', start), 7, 'ya la tiene');
  const c = new AbortController(), d = new AbortController(), p = m.get('z', start, c.signal), q = m.get('z', start, d.signal);
  c.abort(); d.abort(); await assert.rejects(p); await assert.rejects(q); assert.deepEqual(cuts, ['corte']);
  const again = m.get('z', start, new AbortController().signal); free(); assert.equal(await again, 7); assert.equal(asked, 3);
});
test('compartida: lo que falla no se queda guardado', async () => {
  const m = new SharedMap<string, number>(4); let n = 0;
  await assert.rejects(m.get('k', async () => { n++; throw new Error('red'); })); await tick();
  assert.equal(await m.get('k', async () => ++n), 2);
});
test('paquete de lugares: pulsar Buscar mientras se lee lo escrito no deja la lista sin sitios', async () => {
  const { lugares } = await import('../data/lugares.mjs' as string), bytes: Uint8Array = Object.entries(lugares as Record<string, Uint8Array>).find(([f]) => f.startsWith('lugares-es-'))![1];
  // Una red que contesta cuando se le dice
  let wait: (() => void)[] = [], reads = 0;
  const go = async () => { for (let i = 0; i < 3; i++) { const l = wait; wait = []; l.forEach((f) => f()); await tick(); } };
  const src: ByteSource = { read: (off, len, s) => new Promise((ok, no) => { reads++; wait.push(() => ok(bytes.slice(off, off + len))); s?.addEventListener('abort', () => no(s.reason)); }) };
  const file = new AtlasFile(src), set = new AtlasSet(async (cc) => (cc === 'ES' ? { cc, file, ver: '1' } : null));
  const typing = new AbortController(), cat = CATEGORIES.find((c) => /eterinarios/.test(c.label))!, area = { kind: 'near' as const, at: [-3.7038, 40.4168] as [number, number], max: 30000 };
  const old = set.find(cat, area, typing.signal).then(({ finder }) => finder.next(5, { signal: typing.signal })); old.catch(() => {});
  await tick(); assert.equal(reads, 1, 'el directorio'); wait.shift()!(); await tick(); assert.ok(wait.length >= 1, 'no ha pedido las celdas');
  // La lista pide lo mismo, que está en camino, y entonces se cierra el buscador
  const now = set.find(cat, area, new AbortController().signal).then(async ({ finder }) => { await finder.next(5); return finder; });
  await tick(); const before = reads; typing.abort(); await tick(); await go(); await go();
  await assert.rejects(old); const f = await now;
  assert.deepEqual(f.failed, []); assert.ok(f.all.length >= 3, `solo ${f.all.length}`); assert.ok(reads >= before);
});
