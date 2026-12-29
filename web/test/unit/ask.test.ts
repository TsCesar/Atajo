/** Qué se entiende de lo escrito en el buscador principal: un tipo de sitio (y dónde), una dirección o un nombre. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { understand } from '../../src/search/engine.ts';
import { CATEGORIES, GROUPS, groupOf } from '../../src/search/catalog.ts';
import { Gazetteer } from '../../src/search/gazetteer.ts';
import { byCountry, landOf } from '../../src/search/groups.ts';
import type { Intent } from '../../src/search/intent.ts';
import { regionNamed, WorldRegions } from '../../src/search/regions.ts';
import { fold } from '../../src/search/text.ts';
import { CUISINES, typeAt } from '../../src/search/words.ts';
import { categoryTest, kindOfCat } from '../../src/atlas/kinds.ts';
import { LAYERS } from '../../src/atlas/format.ts';
import type { Place } from '../../src/types.ts';

const json = (f: string) => JSON.parse(fs.readFileSync(new URL(`../../public/${f}`, import.meta.url), 'utf8')), G = new Gazetteer(json('ciudades.json'), new WorldRegions(json('regiones.json')));
const LEON: [number, number] = [-5.567, 42.5987], PARIS: [number, number] = [2.35, 48.857];
const ask = (q: string, at = LEON) => understand(q, at, async () => G);
/** «vet @muni:Astorga/ES [open]» */
const say = (i: Intent): string => {
  const w = i.where, m = [i.open && 'abierto', i.allday && '24h', i.cheap && 'barato', i.best && 'mejores', i.guard && 'guardia', i.maxKm && `${i.maxKm} km`, i.brand, i.cuisine, ...(i.needs ?? [])].filter(Boolean);
  return `${i.kind === 'category' ? i.category ?? 'visita' : i.kind}${w ? ` @${w.kind}${'name' in w && w.name ? `:${w.name}` : ''}${'cc' in w && w.cc ? `/${w.cc}` : ''}${'to' in w ? `:${w.to}` : ''}` : ''}${m.length ? ` [${m.join(', ')}]` : ''}`;
};
const all = async (l: [string, string][], at = LEON) => { for (const [q, want] of l) assert.equal(say(await ask(q, at)), want, q); };

test('los ejemplos del encargo, escritos tal cual y sin elegir sugerencia', () => all([
  ['veterinarios', 'vet'], ['farmacias', 'pharmacy'], ['restaurantes', 'food'], ['cafeterías', 'cafe'], ['gasolineras', 'fuel'], ['parkings', 'parking'], ['hospitales', 'hospital'], ['supermercados', 'market'],
  ['Veterinarios cerca de mí', 'vet @me'], ['Farmacias abiertas ahora', 'pharmacy [abierto]'], ['Restaurantes italianos en León', 'food @place:León/ES [italian]'], ['Parkings en Madrid', 'parking @place:Madrid/ES'],
  ['Gasolineras baratas', 'fuel [barato]'], ['Cargadores eléctricos en Francia', 'charge @country:Francia/FR'], ['Restaurantes en Roma', 'food @place:Roma/IT'],
]));
test('cualquier otro tipo de establecimiento, en singular o en plural', () => all([
  ['veterinario', 'vet'], ['clínicas veterinarias en Astorga', 'vet @place:Astorga/ES'], ['dentista', 'dentist'], ['fontanero', 'plumber'], ['cerrajero 24 horas', 'locksmith [24h]'], ['peluquería canina', 'pets'], ['taller de motos', 'motorbike'], ['tienda de ropa', 'clothes'],
  ['óptica', 'optician'], ['ITV', 'itv'], ['notarías en Oviedo', 'notary @place:Oviedo/ES'], ['centro de día', 'nursing'], ['ayuda a domicilio', 'homecare'], ['tanatorios', 'funeral'], ['escape room', 'escape'], ['campos de golf en Portugal', 'golf @country:Portugal/PT'],
  ['pizzerías', 'food [pizza]'], ['creperías en León', 'food @place:León/ES [crepe]'], ['comida china para llevar', 'food [chinese, takeaway]'], ['sitio para comer con terraza', 'food [terrace]'], ['restaurantes sin gluten en Salamanca', 'food @place:Salamanca/ES [glutenfree]'],
]));
test('dónde: municipio, provincia, comunidad, isla, país, ruta, zona visible y a menos de tanto', () => all([
  ['farmacias en la provincia de León', 'pharmacy @region:León/ES'], ['gasolineras en Asturias', 'fuel @region:Asturias/ES'], ['playas en Mallorca', 'beach @region:Mallorca/ES'], ['castillos en Castilla y León', 'castle @region:Castilla y León/ES'],
  ['hospitales en todo el municipio', 'hospital @muni'], ['cafeterías en la zona visible', 'cafe @view'], ['gasolineras en mi ruta', 'fuel @route'], ['gasolineras de camino a Madrid', 'fuel @along:madrid'], ['restaurantes cerca de la catedral', 'food @landmark:la catedral'],
  ['gimnasios a menos de 5 km', 'gym @me [5 km]'], ['hoteles en Nueva York', 'hotel @place:Nueva York/US'], ['bares en Granada', 'bar @place:Granada/ES'], ['hoteles Portugal', 'hotel @country:Portugal/PT'], ['restaurantes Gijón', 'food @place:Gijón/ES'], ['supermercados San Andrés del Rabanedo', 'market @place:San Andrés del Rabanedo/ES'],
]));
test('lo que se pide y no se sabe se apunta para decirlo, no se filtra a ciegas', () => all([
  ['farmacia de guardia en Ponferrada', 'pharmacy @place:Ponferrada/ES [guardia]'], ['los mejores restaurantes de León', 'food @place:León/ES [mejores]'], ['restaurantes con parking', 'food [parking]'], ['menú del día barato', 'food [barato]'],
]));
test('marcas: la marca sola, con su tipo o con una ciudad', () => all([
  ['Mercadona', 'market [Mercadona]'], ['Taller BMW', 'repair [BMW]'], ['gasolinera Repsol', 'fuel [Repsol]'], ['Burger King', 'fastfood [Burger King]'], ['Burger King Astorga', 'fastfood @place:Astorga/ES [Burger King]'], ['Ikea Valladolid', 'mall @place:Valladolid/ES [IKEA]'],
]));
test('un nombre o una dirección no se toman por una categoría', async () => {
  for (const q of ['Farmacia Gran', 'Museo del Prado', 'Hospital de Órbigo', 'Hotel Alfonso V', 'Restaurante Casa Botín', 'Bar de Pepe', 'Karting GP de León', 'Teatro de la Zarzuela', 'Calle Farmacia 3, León', 'Plaza Mayor de Salamanca', 'Calle Hospital', 'Lion Crep', 'Torre Eiffel', 'Mercado de San Miguel', 'Casa de Campo', 'Parque Güell',
    'Bodegas Marqués de Riscal', 'Viajes Halcón', 'Cataratas del Iguazú', 'Cuevas de Altamira', 'Aeropuerto de León', 'Baños de Montemayor', 'Avenida de Portugal', 'farmacia Avenida de Roma 12', 'Zara', 'Santander', 'La Rioja', '24001 León', 'Gare de Lyon', 'Bank of America'])
    assert.equal((await ask(q)).kind, 'name', q);
});
test('lo que puede ser un nombre y también un tipo en un sitio, se busca primero como nombre', async () => {
  for (const [q, want] of [['hotel Madrid', 'hotel @place:Madrid/ES'], ['Recambios Astorga', 'carparts @place:Astorga/ES'], ['Murallas de Ávila', 'castle @place:Ávila/ES'], ['clínica dental León', 'dentist @place:León/ES'], ['museos de Madrid', 'museum @place:Madrid/ES']] as const) {
    const i = await ask(q); assert.equal(i.kind, 'name', q); assert.equal(i.also && say(i.also), want, q);
  }
});
test('en la lengua de quien pregunta y desde otro país', async () => {
  await all([['vets near me', 'vet @me'], ['italian restaurants in Rome', 'food @place:Roma/IT [italian]'], ['pharmacies à Lyon', 'pharmacy @place:Lyon/FR']]);
  await all([['vétérinaires', 'vet'], ['coiffeur', 'hair'], ['boulangeries', 'bakery'], ['Tierarzt in Berlin', 'vet @place:Berlín/DE'], ['fontaneros', 'plumber'], ['restaurantes en León', 'food @place:León/ES']], PARIS);
});

test('catálogo: palabras normalizadas y de un solo tipo, y cada tipo con lo que hace falta para encontrarlo', () => {
  const seen = new Map<string, string>(), ids = new Set<string>();
  for (const c of CATEGORIES) {
    assert.ok(!ids.has(c.id), `repetido ${c.id}`); ids.add(c.id);
    assert.ok(c.label && c.icon && c.near > 0, c.id); assert.ok(GROUPS.includes(groupOf(c)) || c.id === 'sights', `${c.id}: grupo ${groupOf(c)}`);
    for (const l of c.layers ?? []) assert.ok(LAYERS.includes(l), `${c.id}: capa ${l}`);
    for (const w of (c.words ?? '').split('|')) if (w) { assert.equal(fold(w), w, `${c.id}: «${w}» sin normalizar`); assert.ok(!seen.has(w) || seen.get(w) === c.id, `«${w}» en ${c.id} y en ${seen.get(w)}`); seen.set(w, c.id); }
    if (c.id !== 'sights') assert.ok(c.words, `${c.id}: no se puede pedir`);
  }
  for (const c of CUISINES) for (const w of (c.solo ?? '').split('|')) if (w) { assert.equal(fold(w), w, `cocina ${c.id}: «${w}»`); assert.equal(typeAt(w)?.cuisine, c.id, w); }
  assert.ok(ids.size > 150);
});
test('cada tipo encuentra lo suyo en las dos fuentes y no lo que se le parece', () => {
  const is = (id: string, cat: string, name = 'X') => categoryTest(CATEGORIES.find((c) => c.id === id)!)({ id: 'a', name, at: [0, 0], cat, q: 80, state: 'confirmado', date: 0, src: 1 });
  assert.ok(is('vet', 'amenity:veterinary') && is('vet', 'veterinarian') && is('vet', 'animal_or_pet_service', 'Clínica Veterinaria Sur')); assert.ok(!is('vet', 'veterinary_school') && !is('vet', 'veterinarian', 'Colegio Oficial de Veterinarios de León') && !is('vet', 'amenity:bar', 'Bar El Veterinario'));
  assert.ok(is('hardware', 'hardware_store') && !is('hardware', 'reptile_store')); assert.ok(is('pets', 'pet_store') && !is('pets', 'carpet_store')); assert.ok(is('taxi', 'taxi_service') && !is('taxi', 'taxidermist'));
  assert.ok(is('cleaning', 'cleaning_service') && !is('cleaning', 'dry_cleaning')); assert.ok(!is('herbalist', 'health_food_store', 'Farmacia La Villa')); assert.ok(!is('sportshop', 'leisure:sports_centre', 'Pabellón de Deportes'));
  assert.ok(!is('truck-secure', '', 'Lo que sea') && !is('truck-adblue', ''));
  assert.deepEqual([kindOfCat('plumbing', 'Hermanos Gil').kind, kindOfCat('psychology', 'Ana').kind, kindOfCat('xyz_abc', 'Z').kind], ['Fontanero', 'Psicólogo', 'Lugar']);
});
test('comunidades, provincias e islas por cualquiera de sus nombres', () => {
  assert.deepEqual(['Euskadi', 'Bizkaia', 'provincia de Lleida', 'Principado de Asturias', 'Castilla y León'].map((x) => regionNamed(x)?.parts?.length), [3, 1, 1, 1, 9]);
  assert.ok(regionNamed('Ibiza')?.box); assert.equal(regionNamed('Narnia'), null);
});
test('resultados por países: los de aquí primero; lo que se pide de fuera, delante; sin grupos vacíos', () => {
  const p = (name: string, cc: string, quality: Place['quality'] = 'complete'): Place => ({ id: name, name, at: [0, 0], quality, tags: { cc } }), cc = (x: Place) => x.tags!.cc;
  assert.deepEqual(byCountry([p('Lion Crep', 'ES', 'exact'), p('Lion Crêpe', 'FR'), p('Lion Creperie', 'ES'), p('Lion Crepes', 'GB'), p('Lion', 'FR')], 'ES', cc).map((g) => [g.cc, g.hits.length]), [['ES', 2], ['FR', 2], ['GB', 1]]);
  assert.deepEqual(byCountry([p('Torre Eiffel', 'FR', 'exact'), p('Bar Torre Eiffel', 'ES')], 'ES', cc).map((g) => g.cc), ['FR', 'ES']);
  assert.deepEqual(byCountry([p('Lion Crêpe', 'FR'), p('Lion Creperie', 'ES')], 'ES', cc).map((g) => g.cc), ['ES', 'FR'], 'sin encajar del todo, manda lo de aquí');
  assert.deepEqual(byCountry([{ ...p('Damisela', 'MX', 'exact'), town: 'Mochitlán' }, p('Damisella', 'ES')], 'ES', cc).map((g) => g.cc), ['ES', 'MX'], 'una tienda de fuera que nadie conoce no tapa a la de aquí que se parece');
  assert.deepEqual(byCountry([], 'ES', cc), []);
});
test('lo más conocido del mundo va en un paquete común, pero cada sitio sale en su país; en medio del océano, en ninguno', () => {
  const p = (name: string, at: [number, number], pack: string, quality: Place['quality'] = 'complete'): Place => ({ id: name, name, at, quality, live: { state: 'confirmado', date: 0, ver: 'v', cc: pack } });
  const torre = p('Torre Eiffel', [2.2945, 48.8584], 'ZZ', 'exact'), bar = p('Bar Torre Eiffel', [-3.7, 40.42], 'ES'), alhambra = p('Alhambra', [-3.5886, 37.176], 'ZZ', 'exact'), fosa = p('Fosa de las Marianas', [142.2, 11.35], 'ZZ');
  assert.deepEqual([torre, bar, alhambra, fosa].map(landOf), ['FR', 'ES', 'ES', undefined]);
  assert.deepEqual(byCountry([torre, bar], 'ES').map((g) => [g.cc, g.home]), [['FR', false], ['ES', true]]);
  assert.deepEqual(byCountry([alhambra, bar, fosa], 'ES').map((g) => [g.cc, g.home, g.hits.length]), [['ES', true, 2], ['', false, 1]]);
});

test('regiones de cualquier país: Toscana, Baviera, Florida o Normandía', () => all([
  ['restaurantes en Toscana', 'food @region:Toscana/IT'], ['hoteles en Baviera', 'hotel @region:Baviera/DE'], ['playas en Florida', 'beach @region:Florida/US'], ['museos en Normandía', 'museum @region:Normandía/FR'],
  ['farmacias en Asturias', 'pharmacy @region:Asturias/ES'], ['bares en Bizkaia', 'bar @region:Vizcaya/ES'], ['hoteles en Québec', 'hotel @place:Quebec/CA'], ['restaurantes en Nueva York', 'food @place:Nueva York/US'],
]));
test('«qué ver en…»: la guía del sitio que se pide, no la de aquí', async () => {
  await all([
    ['qué ver', 'visita'], ['qué ver cerca', 'visita @me'], ['que ver en León', 'visita @place:León/ES'], ['qué visitar en Roma', 'visita @place:Roma/IT'], ['turismo en Astorga', 'visita @place:Astorga/ES'], ['León que ver', 'visita @place:León/ES'],
    ['sitios turísticos en Francia', 'visita @country:Francia/FR'], ['lugares de interés en la provincia de Zamora', 'visita @region:Zamora/ES'], ['qué hacer en Asturias', 'visita @region:Asturias/ES'], ['qué ver cerca de Ponferrada', 'visita @landmark:ponferrada'],
    ['qué ver en mi ruta', 'visita @route'], ['qué ver de camino a Madrid', 'visita @along:madrid'], ['sitios que ver en Cuenca', 'visita @place:Cuenca/ES'], ['things to do in Paris', 'visita @place:París/FR'], ['planes en Valencia', 'visita @place:Valencia/ES'],
    ['qué ver en la sierra de Gredos', 'visita @place:sierra de gredos'], ['agenda cultural León', 'visita @place:León/ES'],
  ]);
  const kids = await ask('qué hacer en Burgos con niños');
  assert.ok(kids.family && kids.visit && kids.where?.kind === 'place' && kids.where.name === 'Burgos');
  for (const q of ['Turismo Rural Los Arcos del Pozo', 'Oficina de turismo de León', 'Viajes Que Ver', 'Excursiones Marítimas Sol']) assert.ok(!(await ask(q)).visit, q);
});
test('rutas de senderismo: una categoría más, escrita como sea', () => all([
  ['rutas de senderismo en León', 'trail @place:León/ES'], ['senderos cerca de mí', 'trail @me'], ['rutas a pie en Asturias', 'trail @region:Asturias/ES'], ['hiking trails in Lisbon', 'trail @place:Lisboa/PT'], ['randonnées', 'trail'], ['senderismo', 'trail'],
]));

test('lo que se puede buscar por su tipo se llama por su nombre en la ficha, con su dibujo', () => {
  const generic = /^(Tienda|Servicio|Lugar|Oficina|Taller|Ocio|Turismo|Zona|Edificio|Naturaleza|Lugar histórico|Salud|Club|Deporte|Industria)$/, bad: string[] = [];
  for (const c of CATEGORIES) for (const f of c.filter ?? []) { const m = /^\[([a-z_:]+)=([\w-]+)\]/.exec(String(f)); if (!m || c.id === 'shops') continue; const k = kindOfCat(`${m[1]}:${m[2]}`, 'X'); if (generic.test(k.kind) || k.icon === 'marker') bad.push(`${c.id} ${m[1]}=${m[2]}: ${k.kind} ${k.icon}`); }
  assert.deepEqual(bad, []);
  assert.deepEqual(kindOfCat('tourism:caravan_site', 'Aparcamiento de La Granja'), { kind: 'Área de autocaravanas', icon: 'campsite' });
  assert.deepEqual(kindOfCat('healthcare:dentist', 'Pérez'), { kind: 'Dentista', icon: 'dentist' });
});
