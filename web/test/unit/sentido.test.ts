/** Lo que se quiere decir sin decir el nombre de un tipo de sitio: palabras de la calle, varios sentidos, erratas, aldeas y carreteras. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import type { AtlasSet } from '../../src/atlas/set.ts';
import { understand } from '../../src/search/engine.ts';
import { CATEGORIES } from '../../src/search/catalog.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import type { Intent } from '../../src/search/intent.ts';
import { WorldRegions } from '../../src/search/regions.ts';
import { roadIn, sensesOf, typeLike } from '../../src/search/sense.ts';
import { cuisineLabel, phrases } from '../../src/search/words.ts';
import { simple, urgent } from '../../src/util/facts.ts';

const json = (f: string) => JSON.parse(fs.readFileSync(new URL(`../../public/${f}`, import.meta.url), 'utf8')), G = new Gazetteer(json('ciudades.json'), new WorldRegions(json('regiones.json')));
const LEON: [number, number] = [-5.567, 42.5987];
/** Un paquete de mentira: solo contesta por el nombre de unas aldeas. */
const aldeas = (l: [string, number, number][]) => ({ byName: async (q: { key: string[] }) => ({ missing: [], places: l.filter(([n]) => q.key.some((w) => n.toLowerCase().includes(w.slice(0, 4)))).map(([name, x, y], i) => ({ id: `a${i}`, name, kind: 'Aldea', at: [x, y] as [number, number] })) }) }) as unknown as Pick<AtlasSet, 'byName'>;
const ask = (q: string, at = LEON, a?: Pick<AtlasSet, 'byName'>) => understand(q, at, async () => G, a);
const kind = (i?: Intent) => (i ? `${i.category}${i.cuisine ? `:${i.cuisine}` : ''}${i.where ? ` ${i.where.kind}${'name' in i.where && i.where.name ? ` ${i.where.name}` : ''}${i.where.kind === 'road' ? ` ${i.where.ref}` : ''}` : ''}${i.needs ? ` [${i.needs}]` : ''}` : '-');

test('con las palabras de la calle: verbos, necesidades y cosas que se compran', async () => {
  for (const [q, want] of [['una caña', 'bar'], ['unas cañas en Astorga', 'bar place Astorga'], ['cortarme el pelo', 'hair'], ['me duele una muela', 'dentist'], ['dónde aparcar', 'parking'], ['he pinchado', 'tyres'], ['sacar dinero', 'atm'], ['comprar pan', 'bakery'],
    ['foto de carnet', 'photographer'], ['copia de llaves', 'locksmith'], ['necesito un baño', 'wc'], ['lavar la ropa cerca de mí', 'laundry me'], ['parqueadero', 'parking'], ['gomería', 'tyres'], ['comer algo barato', 'food'], ['renovar el DNI en León', 'office place León']] as const) {
    const i = await ask(q); assert.equal(i.kind, 'category', q); assert.equal(kind(i), want, q);
  }
});
test('las mismas palabras dentro de un nombre siguen siendo un nombre', async () => {
  for (const q of ['Flores Rosa', 'Pan de Azúcar', 'Casa Pepe', 'Libros Traperos', 'Sauna Paraíso', 'Calle Comercio 5', 'Playa de la Concha', 'Carne y Pan']) assert.equal((await ask(q)).kind, 'name', q);
});
test('una palabra con varios sentidos los da todos, y las cocinas valen solas', async () => {
  const c = await ask('chinos'); assert.equal(kind(c), 'food:chinese'); assert.deepEqual(c.others, [{ category: 'bazaar' }]);
  assert.deepEqual((await ask('estación')).others?.map((x) => x.category), ['bus', 'metro']); assert.equal(kind(await ask('tienda de chinos')), 'bazaar');
  for (const [q, want] of [['italianos', 'food:italian'], ['un peruano', 'food:peruvian'], ['japoneses en Madrid', 'food:japanese place Madrid'], ['restaurantes chinos e italianos', 'food:chinese+italian']] as const) assert.equal(kind(await ask(q)), want, q);
  assert.equal((await ask('Argentina')).kind, 'name', 'es un país'); assert.equal(cuisineLabel('chinese+italian'), 'Restaurantes chinos e italianos'); assert.equal(cuisineLabel('italian+japanese'), 'Restaurantes italianos y japoneses');
});
test('una errata en el tipo de sitio se propone, y no tapa a lo que se llama así', async () => {
  for (const [q, want] of [['shushi', 'food:sushi'], ['farmcia', 'pharmacy'], ['gasolnera barata', 'fuel'], ['peluqeria canina', 'pets'], ['veterinaro en Astorga', 'vet place Astorga'], ['jimnasio', 'gym'], ['ospital', 'hospital'], ['quebab', 'food:kebab'], ['supermecado', 'market'], ['restaurate chino', 'food:chinese']] as const) {
    const i = await ask(q), a = i.kind === 'category' ? i : i.also; assert.equal(kind(a), want, q);
  }
  // Lo corto y lo que ya es otra cosa no se corrige
  for (const q of ['plata', 'parra', 'casar', 'Barna', 'cama', 'Pinar', 'Astorga', 'Mango', 'Zara']) assert.equal((await ask(q)).also?.guess, undefined, q);
  assert.equal(typeLike('xyz'), null);
});
test('de lo que no se entiende entero se sabe el tipo y el sitio, y se dice que falta algo', async () => {
  const k = await ask('Karting GP León'); assert.equal(k.kind, 'name'); assert.equal(kind(k.also), 'karting place León'); assert.equal(k.also?.loose, true);
  const d = await ask('indoor karting León'); assert.equal(kind(d.also), 'karting place León');
  const p = await ask('Restaurante Casa Pepe'); assert.equal(kind(p.also), 'food'); assert.equal(p.also?.loose, true);
  assert.equal(kind((await ask('taller de Paco')).also), 'repair', 'Paco, en Manila, no');
});
test('aldeas: las de los paquetes de lugares, con «de» o «del», media palabra o una errata; nunca una lejana que solo se parece', async () => {
  const l = aldeas([['Barrillos de Curueño', -5.403, 42.72], ['Valdesogo de Abajo', -5.507, 42.536], ['Valdesogo de Arriba', -5.513, 42.547], ['Llosa Alfonso', -5.9, 43.2], ['Las Ventas', 2.1, 41.5]]);
  for (const [q, want] of [['Bar de Barrillos del Curueño', 'bar place Barrillos de Curueño'], ['bares en Barrillos', 'bar place Barrillos de Curueño'], ['Karting de Valdesogo', 'karting place Valdesogo de Arriba'], ['farmacia de Barrilos de Curueño', 'pharmacy place Barrillos de Curueño']] as const) { const i = await ask(q, LEON, l); assert.equal(i.kind, 'category', q); assert.equal(kind(i), want, q); assert.equal(i.where?.kind === 'place' && i.where.small, true); }
  const v = await ask('Bar Valdesogo', LEON, l); assert.equal(v.kind, 'name', 'puede ser su nombre'); assert.equal(kind(v.also), 'bar place Valdesogo de Arriba');
  const g = await ask('Bar El Gato Negro de Barrillos', LEON, l); assert.equal(g.kind, 'name'); assert.equal(kind(g.also), 'bar place Barrillos de Curueño'); assert.equal(g.also?.loose, true);
  assert.equal((await ask('Hotel Alfonso V', LEON, l)).also?.where, undefined, 'Llosa Alfonso no es Alfonso V');
  assert.equal((await ask('Iglesia de Valdesogo', LEON, l)).kind, 'name');
});
test('a pie de carretera, junto a un sitio y en el pueblo', async () => {
  for (const [q, want] of [['gasolinera A-66', 'fuel road A-66'], ['gasolineras en la N-630', 'fuel road N-630'], ['áreas de servicio de la AP-7', 'services road AP-7'], ['restaurante carretera N 340', 'food road N-340'], ['restaurante cerca de la catedral de León', 'food landmark la catedral de leon'],
    ['bar enfrente del ayuntamiento', 'bar landmark ayuntamiento'], ['restaurante frente al mar', 'food landmark playa'], ['el bar del pueblo', 'bar muni'], ['panadería del barrio', 'bakery me'], ['farmacia por donde estoy', 'pharmacy me']] as const) { const i = await ask(q); assert.equal(i.kind, 'category', q); assert.equal(kind(i), want, q); }
  for (const s of ['bar 7', 'local 24', 'academia b2', 'calle 8', 'a 500 m', 'a 66']) assert.equal(roadIn(s), null, s);
});
test('filtros que se piden al escribir: urgencias, carga rápida, alojamientos sencillos', async () => {
  assert.equal(kind(await ask('veterinario de urgencias')), 'vet [urgent]'); assert.equal(kind(await ask('dentista de urgencias en León')), 'dentist place León [urgent]'); assert.equal((await ask('urgencias')).category, 'er');
  assert.equal(kind(await ask('cargadores rápidos')), 'charge [fast]'); assert.equal(kind(await ask('hoteles económicos en Oviedo')), 'hotel place Oviedo [simple]'); assert.equal(kind(await ask('aparcamientos gratuitos')), 'parking-free');
  assert.equal(urgent({}, 'Hospital Veterinario Sur'), true); assert.equal(urgent({}, 'Clínica Veterinaria 24 h'), true); assert.equal(urgent({ opening_hours: '24/7' }), true); assert.equal(urgent({}, 'Clínica Veterinaria Sol'), false);
  assert.equal(simple({ tourism: 'hotel', stars: '2' }), true); assert.equal(simple({ tourism: 'hotel', stars: '4' }, 'Hotel Palace'), false); assert.equal(simple({ tourism: 'hotel' }, 'Hostal Sol'), true); assert.equal(simple({ tourism: 'hotel' }, 'Hotel Sol'), false, 'sin saberlo, no se supone');
});
test('el vocabulario está bien puesto: tipos que existen, sin repetir y sin quitarle nada al catálogo', () => {
  const ids = new Set(CATEGORIES.map((c) => c.id)), src = fs.readFileSync(new URL('../../src/search/sense.ts', import.meta.url), 'utf8');
  const block = /const SPOKEN[^{]*\{([\s\S]*?)\n\};/.exec(src)![1], seen = new Map<string, string>(), sure = phrases(); let n = 0;
  for (const [, id, , w] of block.matchAll(/^\s+'?([a-z-]+)'?: (['"])(.*)\2,$/gm)) { assert.ok(ids.has(id), `no existe el tipo ${id}`); for (const x of w.split('|')) { n++; assert.ok(!/[áéíóúüA-Z]/.test(x), `con tilde: ${x}`); const had = seen.get(x); assert.ok(!had || had === id, `«${x}» en ${had} y en ${id}`); seen.set(x, id); const c = sure.get(x.replace(/ñ/g, 'n')); assert.ok(!c || c.cat.id === id || !!sensesOf(x), `«${x}» ya es ${c?.cat.id} en el catálogo y aquí ${id}`); } }
  assert.ok(n > 700, `solo ${n} expresiones`);
});
