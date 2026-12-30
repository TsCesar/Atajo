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
    const i = await understand(q, null, async () => G, null, undefined, async () => OTHER);
    assert.equal(`${i.kind} ${i.where?.kind === 'country' ? i.where.name : JSON.stringify(i.where)}`, `category ${want}`, q);
  }
});
