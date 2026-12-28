// Sitios que no constan en ningún paquete: qué se da por bueno, qué queda por confirmar y qué se descarta (search/discover.ts)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discover, fromFsa, fromSirene, fromWikipedia } from '../../src/search/discover.ts';
import { ranked, runSearch, type Env, type TailPlace } from '../../src/search/engine.ts';
import { tokens } from '../../src/search/text.ts';
import type { Place } from '../../src/types.ts';
import type { LngLat } from '../../src/util/geo.ts';

const MADRID: LngLat = [-3.7038, 40.4168];
// Respuestas con la forma de cada servicio (recortadas)
const wiki = (l: [string, number, number, string?][], redirect?: [string, string]) => ({ query: { search: redirect ? [{ title: redirect[1], redirecttitle: redirect[0] }] : [], pages: l.map(([title, lat, lon, type], i) => ({ pageid: 100 + i, title, index: i + 1, coordinates: [{ lat, lon, primary: true, globe: 'earth', type: type ?? 'landmark' }], pageprops: { wikibase_item: `Q${i + 1}` } })) } });
const firm = (o: object) => ({ siret: '12345678900011', etat_administratif: 'A', latitude: '45.7676', longitude: '4.8344', liste_enseignes: ['LION CREP\''], nom_commercial: null, activite_principale: '56.10C', adresse: '4 RUE DU LION 69001 LYON', libelle_commune: 'LYON', ...o });
const sirene = (...e: object[]) => ({ results: e.map((x) => ({ nom_complet: 'SARL DURAND', nom_raison_sociale: 'SARL DURAND', matching_etablissements: [x] })) });
const fsa = (o: object) => ({ establishments: [{ FHRSID: 77, BusinessName: 'Bluebird Cafe', BusinessType: 'Restaurant/Cafe/Canteen', AddressLine1: '12 High Street', AddressLine4: 'Leeds', geocode: { longitude: '-1.5437', latitude: '53.7974' }, ...o }] });
const net = (r: { es?: object; other?: object; fr?: object; gb?: object }, asked: string[] = []) => ({ get: async (u: string) => { asked.push(u); return u.includes('es.wikipedia') ? r.es ?? {} : u.includes('wikipedia') ? r.other ?? {} : u.includes('recherche-entreprises') ? r.fr ?? {} : u.includes('ratings.food') ? r.gb ?? {} : Promise.reject(new Error('sin red')); } });
const look = async (q: string, r: Parameters<typeof net>[0], o: { tail?: TailPlace; ccs?: string[] } = {}) => (await discover(net(r), q, { near: MADRID, tail: o.tail, ccs: o.ccs ?? ['ES'] })).map((p) => [p.name, p.found!.src, p.found!.ok]);

test('lectores: lo que no tiene punto, está cerrado o no es de la Tierra no pasa', () => {
  assert.deepEqual(fromWikipedia(wiki([['Petra (Baleares)', 39.61, 3.11, 'city(2900)']]), 'es').map((x) => [x.name, x.kind, x.cc, x.wd]), [['Petra', 'Ciudad', 'ES', 'Q1']]);
  assert.equal(fromWikipedia({ query: { pages: [{ pageid: 1, title: 'Nada' }, { pageid: 2, title: 'Cráter Tycho', coordinates: [{ lat: 1, lon: 1, globe: 'moon', primary: true }] }] } }, 'es').length, 0);
  assert.deepEqual(fromSirene(sirene(firm({}), firm({ etat_administratif: 'F' }), firm({ latitude: null }))).map((x) => [x.name, x.kind, x.addr, x.town]), [["Lion Crep'", 'Restaurante', '4 Rue Du Lion', 'Lyon']]);
  assert.deepEqual(fromFsa(fsa({})).map((x) => [x.name, x.kind, x.addr, x.town, x.cc]), [['Bluebird Cafe', 'Restaurante', '12 High Street', 'Leeds', 'GB']]);
  for (const f of [fromSirene, fromFsa]) assert.deepEqual(f({}), []);
  assert.deepEqual(fromWikipedia({}, 'es'), []);
});
test('se da por bueno lo que dice un registro oficial o un artículo con su punto, si el nombre es ese', async () => {
  assert.deepEqual(await look('Palacio de Litomyšl', { es: wiki([['Palacio de Litomyšl', 49.873, 16.312]]) }), [['Palacio de Litomyšl', 'wikipedia', true]]);
  assert.deepEqual(await look("Lion Crep'", { fr: sirene(firm({})) }, { ccs: ['ES', 'FR'] }), [["Lion Crep'", 'sirene', true]]);
  assert.deepEqual(await look('Bluebird Cafe', { gb: fsa({}) }, { ccs: ['GB'] }), [['Bluebird Cafe', 'fsa', true]]);
  // Por una redirección: así se llama también
  assert.deepEqual(await look('Mazagán', { es: wiki([['El Jadida', 33.256, -8.507, 'city']], ['Mazagán', 'El Jadida']) }), [['El Jadida', 'wikipedia', true]]);
});
test('lo que solo se parece queda por confirmar, y se confirma si lo dice otra fuente', async () => {
  assert.deepEqual(await look('Bluebird', { gb: fsa({}) }, { ccs: ['GB'] }), [['Bluebird Cafe', 'fsa', false]]);
  assert.deepEqual(await look('Bluebird', { gb: fsa({}), other: wiki([['Bluebird Cafe', 53.7975, -1.5436]]) }, { ccs: ['GB'] }), [['Bluebird Cafe', 'fsa', true]]);
  assert.deepEqual(await look('Bluebird Library', { gb: fsa({}) }, { ccs: ['GB'] }), [], 'le falta una palabra');
});
test('lo que está en otro sitio del que se ha dicho no se enseña, aunque el nombre sea idéntico', async () => {
  const lyon: TailPlace = { name: 'Lyon', at: [4.8357, 45.764], cc: 'FR', town: true, strong: true, r: 6000 }, nice: TailPlace = { ...lyon, name: 'Niza', at: [7.262, 43.7102] };
  assert.equal((await look("Lion Crep'", { fr: sirene(firm({})) }, { tail: lyon })).length, 1); assert.equal((await look("Lion Crep'", { fr: sirene(firm({})) }, { tail: nice })).length, 0);
  assert.deepEqual(await look('Bluebird Cafe', { gb: fsa({ geocode: { longitude: '2.35', latitude: '48.85' } }) }, { ccs: ['GB'] }), [], 'un registro británico no sitúa nada en París');
});
test('solo se pregunta al registro del país donde puede estar, y que uno no conteste no estropea lo demás', async () => {
  const asked: string[] = []; await discover(net({}, asked), 'Casa Pepe', { near: MADRID, ccs: ['ES'] }); assert.deepEqual(asked.map((u) => new URL(u).hostname).sort(), ['en.wikipedia.org', 'es.wikipedia.org']);
  const bad = { get: async (u: string) => { if (u.includes('es.wikipedia')) throw new Error('503'); return u.includes('wikipedia') ? wiki([['Casa Pepe', 40.4, -3.7]]) : {}; } };
  assert.equal((await discover(bad, 'Casa Pepe', { near: MADRID, ccs: ['ES'] })).length, 1);
});
test('en el buscador: solo si nada es seguro; lo recuperado se guarda y la próxima vez sale sin preguntar', async () => {
  const saved: Place[] = [], asked: string[] = [], e: Env = { ...net({ es: wiki([['Palacio de Litomyšl', 49.873, 16.312]]) }, asked), online: () => true, nominatimTurn: async () => {}, found: (l) => saved.push(...l), known: async () => saved } as Env;
  const a = await runSearch(e, 'Palacio de Litomyšl', { near: MADRID, deep: true }); assert.deepEqual([a.hits[0]?.name, a.sure, saved.length], ['Palacio de Litomyšl', true, 1]); assert.equal(saved[0].found!.lic, 'CC BY-SA 4.0');
  asked.length = 0; const b = await runSearch(e, 'Palacio de Litomyšl', { near: MADRID, deep: true }); assert.equal(b.sure, true); assert.ok(!asked.some((u) => u.includes('wikipedia')), 'ha vuelto a preguntar');
  asked.length = 0; await runSearch(e, 'Palacio', { near: MADRID }); assert.ok(!asked.some((u) => u.includes('wikipedia')), 'escribiendo no se pregunta');
});
test('lo dudoso nunca sale como coincidencia buena', () => {
  const p: Place = { id: 'des:1', name: 'Bluebird Cafe', at: MADRID, kind: 'Restaurante', icon: 'restaurant', found: { src: 'fsa', lic: '', ref: '', conf: 0.6, ok: false, t: 0 } };
  const r = ranked(tokens('Bluebird Cafe'), 'Bluebird Cafe', [[p]], MADRID); assert.deepEqual([r.hits[0].quality, r.sure], ['partial', false]);
  assert.equal(ranked(tokens('Bluebird Cafe'), 'Bluebird Cafe', [[{ ...p, found: { ...p.found!, ok: true } }]], MADRID).sure, true);
});
