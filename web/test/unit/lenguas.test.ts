import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { geoOf, placesIn, understand } from '../../src/search/engine.ts';
import { FRAMES } from '../../src/search/frames.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import { OtherNames } from '../../src/search/names.ts';
import { WorldRegions } from '../../src/search/regions.ts';
import { fold } from '../../src/search/text.ts';
import { bookOf, closeBy, inSpanish } from '../../src/search/tongues.ts';
import { kindAlone } from '../../src/search/intent.ts';
import { typeOf } from '../../src/search/words.ts';
import { CATEGORIES } from '../../src/search/catalog.ts';

const json = (f: string) => JSON.parse(fs.readFileSync(new URL(`../../public/${f}`, import.meta.url), 'utf8'));
const G = new Gazetteer(json('ciudades.json'), new WorldRegions(json('regiones.json'))), O = new OtherNames(json('nombres.json')), MADRID: [number, number] = [-3.7038, 40.4168];
const ask = async (q: string, near = MADRID) => { const i = await understand(q, near, async () => G, null, undefined, async () => O), w = i.where as { kind: string; name?: string } | undefined; return `${i.visit ? 'visita' : i.kind === 'category' ? `${i.category}${i.cuisine ? `:${i.cuisine}` : ''}` : 'nombre'}${w ? ` @${w.kind}${w.name ? `:${w.name}` : ''}` : ''}${i.open ? ' abierto' : ''}${i.allday ? ' 24h' : ''}${i.cheap ? ' barato' : ''}${i.guard ? ' guardia' : ''}`; };

test('lenguas: lo que se pide en otro idioma se entiende igual que en español', async () => {
  for (const [q, want] of [
    ['pharmacies near me open now', 'pharmacy @me abierto'], ['cheap hotels in Paris', 'hotel @place:París barato'], ['things to do in Rome', 'visita @place:Roma'], ['restaurants italiens pas chers à Marseille', 'food:italian @place:Marsella barato'],
    ['Apotheke in der Nähe jetzt geöffnet', 'pharmacy @me abierto'], ['cosa vedere a Siviglia', 'visita @place:Sevilla'], ['onde fica a padaria mais próxima', 'bakery @me'], ['farmàcies obertes a prop meu', 'pharmacy @me abierto'], ['jatetxeak Bilbon', 'food @place:Bilbao'],
    ['znajdź aptekę w Krakowie', 'pharmacy @place:Cracovia'], ['lékárna v Praze', 'pharmacy @place:Praga'], ['budapesti gyógyszertár', 'pharmacy @place:Budapest'], ['ravintola Helsingissä', 'food @place:Helsinki'], ["İstanbul'da ucuz otel", 'hotel @place:Estambul barato'],
    ['рестораны в Москве', 'food @place:Moscú'], ['φαρμακείο κοντά μου ανοιχτό τώρα', 'pharmacy @me abierto'], ['صيدلية قريبة مني', 'pharmacy @me'], ['मेरे पास पेट्रोल पंप', 'fuel @me'], ['近くの薬局', 'pharmacy @me'], ['서울 맛집', 'food @place:Seúl'], ['北京的酒店', 'hotel @place:Pekín'],
    ['farmacia di turno a Madrid', 'pharmacy @place:Madrid guardia'], ['24 hour supermarket Berlin', 'market @place:Berlín 24h'], ['Tankstelle auf der Route', 'fuel @route'],
  ]) assert.equal(await ask(q), want, q);
});
test('lenguas: mezcladas, y sin que un nombre propio se tome por otra cosa', async () => {
  assert.equal(await ask('farmacias near me'), 'pharmacy @me'); assert.equal(await ask('restaurantes abiertos nearby'), 'food @me abierto');
  for (const q of ['Museo del Prado', 'Mercadona Astorga', 'Casa Botín', 'Kino Ideal', 'Gare de Lyon', 'Bank of America', 'Calle Hospital', 'zapatillas jordan', 'Bar Open', 'Apotheke am Markt', 'plaza', 'casa de campo', 'Hospital de Órbigo']) assert.equal(inSpanish(q, placesIn(G, 'ES', geoOf(G, O), O))?.lang === undefined || !(await ask(q)).startsWith('pharmacy'), true, q);
  for (const q of ['Museo del Prado', 'Casa Botín', 'Kino Ideal', 'Gare de Lyon', 'Bank of America', 'Calle Hospital', 'plaza', 'casa de campo', 'Hospital de Órbigo', 'Apotheke am Markt']) assert.match(await ask(q), /^nombre/, q);
});
test('lenguas: el conjunto de 192 búsquedas en 40 idiomas (tools/search-bench/idiomas.txt)', async () => {
  const rows = fs.readFileSync(new URL('../../../tools/search-bench/idiomas.txt', import.meta.url), 'utf8').split('\n').filter((l) => l && l[0] !== '#').map((l) => l.split('|')), at = new Map<string, [number, number]>();
  for (let i = 0; i < G.size; i++) { const t = G.town(i); if (!at.has(t.cc)) at.set(t.cc, t.at); }
  let ok = 0; for (const [, cc, q, kinds] of rows) { const got = (await ask(q, at.get(cc))).split(' ')[0].split(':')[0]; ok += +kinds.split('/').includes(got); }
  assert.ok(ok / rows.length >= 0.95, `solo se entiende el tipo de sitio en ${ok} de ${rows.length}`);
});
test('lenguas: el vocabulario está bien puesto', () => {
  const ids = new Set(CATEGORIES.map((c) => c.id));
  for (const l of [...Object.keys(FRAMES), 'xx', 'es']) for (const [w, to] of bookOf(l)) { assert.ok(ids.has(to) || to.startsWith('c:'), `${l}: ${w} → ${to}`); assert.ok(w === fold(w).trim() || w === fold(w).replace(/ /g, ''), `${l}: «${w}» sin normalizar`); }
  assert.equal(typeOf('plomero')?.cat.id, 'plumber', 'las palabras de América'); assert.equal(typeOf('autopartes')?.cat.id, 'carparts');
  assert.deepEqual(closeBy('ES').slice(0, 3), ['ca', 'gl', 'eu']); assert.ok(closeBy('CH').includes('de') && closeBy('CH').includes('it'));
});
test('lenguas: en cada país de habla hispana, lo suyo', async () => {
  const at = (cc: string) => { for (let i = 0; i < G.size; i++) if (G.town(i).cc === cc) return G.town(i).at; throw new Error(cc); };
  assert.equal(await ask('grifo cercano', at('PE')), 'fuel @me'); assert.equal(await ask('droguería abierta', at('CO')), 'pharmacy abierto'); assert.match(await ask('droguería', MADRID), /^perfumery/);
});
test('lenguas: un país, con el nombre que tiene en la lengua de lo escrito y con la terminación que le toque', async () => {
  for (const [q, want] of [['德国的加油站', 'Alemania'], ['ドイツのホテル', 'Alemania'], ['bensinstasjoner i Tyskland', 'Alemania'], ['stacje benzynowe w Niemczech', 'Alemania'], ['apteki w Hiszpanii', 'España'], ['otely v Německu', 'Alemania'], ['παραλίες στην Ισπανία', 'España'], ['аптеки в Испании', 'España'], ['szállodák Németországban', 'Alemania'], ['hotellit Saksassa', 'Alemania'], ["İspanya'da oteller", 'España']] as const) {
    const i = await understand(q, null, async () => G, null, undefined, async () => O);
    assert.equal(`${i.kind} ${i.where?.kind === 'country' ? i.where.name : JSON.stringify(i.where)}`, `category ${want}`, q);
  }
});
test('lenguas: el nombre de un establecimiento no se toma por un tipo de sitio en otro lugar', async () => {
  const at: Record<string, [number, number]> = { Tallin: [24.75, 59.44], Varsovia: [21.01, 52.23], Praga: [14.42, 50.09], Milán: [9.19, 45.46], París: [2.35, 48.86], Estambul: [28.98, 41.01], TelAviv: [34.78, 32.08], Copenhague: [12.57, 55.68], Tokio: [139.7, 35.68], Pekín: [116.4, 39.9], Lisboa: [-9.14, 38.72], Seúl: [126.98, 37.57], Belgrado: [20.46, 44.81] };
  for (const [q, from] of [['Hotel Central'], ['Hotel Central', 'Tallin'], ['Hotel Central', 'Varsovia'], ['Central Park'], ['Central Park', 'Tallin'], ['Park Güell'], ['Park Royal', 'Tallin'], ['Pizzeria Napoli'], ['Pizzeria Napoli', 'Milán'], ['Café Paris', 'Milán'], ['China Bar'], ['gare Briançon'], ['gare Briançon', 'París'], ['Caffe Casablanca', 'Belgrado'],
    ['Restaurace U komína', 'Praga'], ['Albergo al Lago', 'Milán'], ['Marché aux Poissons', 'París'], ['Hotel do Parque', 'Lisboa'], ['Defne Eczanesi', 'Estambul'], ['ליאונרדו בוטיק', 'TelAviv'], ['Flowers by Raunstrup', 'Copenhague'], ['北畑公園', 'Tokio'], ['武田歯科医院', 'Tokio'], ['中国银行', 'Pekín'], ['모두의헬스장', 'Seúl']] as [string, string?][])
    assert.match(await ask(q, from ? at[from] : MADRID), /^nombre/, `${q} (${from ?? 'Madrid'})`);
  // «Estación» ya quiere decir algo en español: no es un «estacionament»
  for (const q of ['estación Aranguren', 'estacion ribadavia']) { const i = await understand(q, MADRID, async () => G, null, undefined, async () => O); assert.equal(i.kind, 'name', q); assert.notEqual(i.also?.category, 'parking', q); }
  // Se busca por su nombre, tal como se ha escrito, y si no lo hay, el tipo de sitio en esa población
  for (const [q, cat, town] of [['Lleida airport', 'airport', 'Lérida'], ['Leeds bus station', 'bus', 'Leeds'], ['Berlin pharmacy', 'pharmacy', 'Berlín'], ['roma pizzeria', 'food', 'Roma']]) { const i = await understand(q, MADRID, async () => G, null, undefined, async () => O); assert.equal(i.kind, 'name', q); assert.equal(i.text, q); assert.equal(i.also?.category, cat, q); assert.equal((i.also?.where as { name?: string })?.name, town, q); }
});
test('lenguas: y lo que sí pide un tipo de sitio se sigue entendiendo, también preguntando dónde', async () => {
  for (const [q, want, from] of [['Berlin pharmacies', 'pharmacy @place:Berlín'], ['pharmacy Berlin', 'pharmacy @place:Berlín'], ['bars in China', 'bar @country:China'], ['gares à Lyon', 'train @place:Lyon'], ['restaurace v Praze', 'food @place:Praga'], ['restaurace Praha', 'food @place:Praga', [14.42, 50.09]], ['新宿のカフェ', 'cafe @place:Shinjuku', [139.7, 35.68]], ['大阪 ホテル', 'hotel @place:Osaka', [139.7, 35.68]],
    ['where can I eat', 'food'], ['where to park in Dublin', 'parking @place:Dublín'], ['where can I charge my car', 'charge'], ['non aparkatu Donostian', 'parking @place:San Sebastián'], ['מלון בתל אביב', 'hotel @place:Tel Aviv', [34.78, 32.08]], ['מלונות בירושלים', 'hotel @place:Jerusalén', [34.78, 32.08]]] as [string, string, [number, number]?][]) assert.equal(await ask(q, from ?? MADRID), want, q);
});
test('lenguas: a un nombre no se le quita una palabra que en otra lengua es un matiz, ni se le cambia', async () => {
  const LIMA: [number, number] = [-77.03, -12.05];
  // «Preto» es cerca en gallego, y «botica», farmacia en el Perú
  for (const [q, at] of [['Ciudad histórica de Ouro Preto', MADRID], ['hotel Ouro Preto', MADRID], ['Botica Farma Huacho', LIMA]] as [string, [number, number]][]) { const i = await understand(q, at, async () => G, null, undefined, async () => O); assert.equal(i.kind, 'name', q); assert.equal(i.text, q); assert.equal(i.where, undefined, q); }
  assert.equal(await ask('restaurantes em Ribeirão Preto'), 'food @place:Ribeirão Preto'); assert.equal(await ask('farmacias preto de min'), 'pharmacy @me'); assert.equal(await ask('boticas en Lima', LIMA), 'pharmacy @place:Lima');
});
test('lenguas: un tipo de sitio y nada más se sabe en el acto, y es lo mismo que entenderlo entero', async () => {
  const flat = (i: Awaited<ReturnType<typeof understand>>) => JSON.stringify([i.kind, i.category, i.cuisine, i.where, i.open, i.allday, i.guard, i.cheap, i.needs, i.others, i.maxKm]); let n = 0;
  for (const [k, c] of CATEGORIES.entries()) if (c.id !== 'sights') for (const name of [c.es, c.uno ?? c.es]) for (const more of ['', [' abiertos ahora', ' cerca de mí', ' baratas', ' de guardia', ' 24 horas', ' en mi ruta', ' accesibles'][k % 7]]) {
    const q = name + more, now = kindAlone(q, 'ES'); if (!now) continue; n++;
    assert.equal(flat(now), flat(await understand(q, MADRID, async () => G, null, undefined, async () => O)), q);
  }
  assert.ok(n > CATEGORIES.length * 3.5, `solo ${n}`);
  for (const q of ['chinos', 'sushi', 'restaurantes italianos abiertos', 'la farmacia de guardia', 'busca gasolineras baratas']) assert.ok(kindAlone(q, 'ES'), q);
  // Si nombra un lugar, una marca, un negocio o una carretera, o si puede ser otra cosa, hay que entenderlo entero
  for (const q of ['farmacias en León', 'farmacias León', 'bar Pepe', 'Burger King', 'Mercadona', 'gasolineras en la A-6', 'karting gp león', 'casa rufo', 'León', 'qué ver en Roma', 'hotel Madrid', 'bares cerca de la catedral', 'shushi', 'Calle Mayor 3', '24001', 'Apotheke am Markt']) assert.equal(kindAlone(q, 'ES'), null, q);
  assert.equal(kindAlone('la droguería', 'CO'), null); assert.equal(kindAlone('droguería', 'ES')?.category, 'perfumery');
  // Dicho en español no se lee a trozos en otras lenguas
  assert.equal(await ask('parada'), 'busstop'); assert.equal(await ask('correr en kart'), 'karting'); assert.equal(await ask('tienda china'), 'bazaar');
});
