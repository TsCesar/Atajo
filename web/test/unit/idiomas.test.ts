import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { test } from 'node:test';
import { msg, parse } from '../../src/i18n/index.ts';
import { countryAbroad, countryName, countryNamed } from '../../src/api/world.ts';
import { territoriesCalled } from '../../src/api/territories.ts';
import { CATEGORIES, GROUPS } from '../../src/search/catalog.ts';
import { called } from '../../src/search/gazetteer.ts';
import { slug } from '../../src/i18n/kinds.ts';
import { leftovers, strings } from '../harness/textos.mjs';

const DIR = new URL('../../i18n/', import.meta.url), read = (l: string) => JSON.parse(fs.readFileSync(new URL(`${l}.json`, DIR), 'utf8')) as Record<string, string>;
const LANGS = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)), ES = read('es');
type P = ReturnType<typeof parse>;
/** Los huecos de un mensaje, y las formas del plural que usa. */
function holes(p: P, out = { v: new Set<string>(), forms: new Set<string>() }) {
  for (const x of p) { if (typeof x === 'string') continue; if (!x.v.startsWith('#')) out.v.add(x.v); if ('t' in x) for (const k in x.o) { if (x.t !== 'select' && !/^=/.test(k)) out.forms.add(k); holes(x.o[k], out); } }
  return out;
}

test('idiomas: cada mensaje se entiende, con los mismos huecos que en español y las formas del plural de su lengua', () => {
  for (const l of LANGS) {
    const m = read(l), rules = new Set(new Intl.PluralRules(l).resolvedOptions().pluralCategories), ords = new Set(new Intl.PluralRules(l, { type: 'ordinal' }).resolvedOptions().pluralCategories);
    for (const k in m) {
      assert.ok(k in ES, `${l}: «${k}» no está en español`);
      assert.ok(m[k].trim() || !ES[k].trim(), `${l}: «${k}» vacío`);
      const a = holes(parse(ES[k])), b = holes(parse(m[k]));
      assert.deepEqual([...b.v].sort(), [...a.v].sort(), `${l}: «${k}» no lleva los mismos huecos`);
      for (const f of b.forms) assert.ok(rules.has(f as 'one') || ords.has(f as 'one') || f === 'other', `${l}: «${k}» usa una forma del plural que no existe: ${f}`);
      // Las marcas de negrita tienen que ser las mismas
      assert.deepEqual([...m[k].matchAll(/<(\w+)>/g)].map((x) => x[1]).sort(), [...ES[k].matchAll(/<(\w+)>/g)].map((x) => x[1]).sort(), `${l}: «${k}» no lleva las mismas marcas`);
    }
  }
});

test('idiomas: los que se ofrecen están enteros, o les falta solo lo que se deja en español o en inglés a propósito', () => {
  // Títulos de licencias y créditos de los datos, que van en su lengua
  const missing = (l: string) => { const m = read(l); return Object.keys(ES).filter((k) => !(k in m)); };
  for (const l of LANGS) if (!l.includes('-')) { const x = missing(l); assert.ok(x.length <= 25, `a ${l} le faltan ${x.length}: ${x.slice(0, 5).join(', ')}`); }
  assert.equal(missing('en').length, 0, 'el inglés es el respaldo de los demás: no le puede faltar ninguno');
});

test('idiomas: cada categoría, grupo y tipo de sitio tiene nombre en todos', () => {
  for (const l of LANGS) {
    if (l === 'es' || l.includes('-')) continue;
    const m = read(l);
    for (const c of CATEGORIES) if (c.id !== 'sights') assert.equal(m[`cat.${c.id}`]?.split('|').length, 2, `${l}: ${c.id}`);
    for (const g of GROUPS) assert.ok(m[`grupo.${slug(g)}`], `${l}: ${g}`);
  }
});

test('idiomas: no quedan rótulos dentro del código', () => {
  // Los que hay son claves («Farmacia» es como se reconoce el tipo en los datos), nombres propios o palabras que se leen de otros
  const ok = new Set(JSON.parse(fs.readFileSync(new URL('../data/textos-del-codigo.json', import.meta.url), 'utf8')) as string[]);
  const nuevos = [...new Set(leftovers().map((x) => `${x.f}: ${x.s}`))].filter((x) => !ok.has(x));
  assert.deepEqual(nuevos, [], 'esto parece un texto para leer: va en web/i18n/es.json y se pide con msg()');
});

test('idiomas: el que busca los rótulos sabe leer código', () => {
  const l = strings('const a = /["\']x/.test(b) ? "uno" : `dos ${c ? "tres" : 4 / 2} cuatro`; // "no"\nf(\'ci\\u006eco\')').map((x) => x.s);
  assert.deepEqual(l, ['uno', 'dos ', 'tres', ' cuatro', 'cinco']);
});

test('idiomas: un país se encuentra por su nombre en cualquier lengua, y sin decir que es un sitio solo en la propia', async () => {
  for (const [n, cc] of [['Germany', 'DE'], ['Deutschland', 'DE'], ['Ελλάδα', 'GR'], ['日本', 'JP'], ['Österreich', 'AT'], ['England', 'GB'], ['Türkiye', 'TR'], ['Holland', 'NL'], ['Россия', 'RU'], ['Reino Unido', 'GB']]) assert.equal(countryAbroad(n), cc, n);
  // «Zapatillas Jordan» no son unas zapatillas en Jordania
  assert.equal(countryNamed('Jordan'), null); assert.equal(countryNamed('Alemania'), 'DE');
  assert.equal((await territoriesCalled('Tyskland'))[0], 'DE'); assert.equal((await territoriesCalled('Niemcy'))[0], 'DE');
  assert.equal(countryName('DE'), 'Alemania'); assert.equal(countryName('ZZ'), 'ZZ');
});

test('idiomas: con el nombre de una ciudad en el idioma de la interfaz delante, el de siempre sigue valiendo', () => {
  const raw = { n: ['París', 'Londres|London', 'León'] }; called(raw, { 0: 'Paris', 1: 'London', 9: 'nada' });
  assert.deepEqual(raw.n, ['Paris|París', 'London|Londres', 'León']);
});

/** Con otro idioma puesto: en otro proceso, que el idioma se elige al cargar. */
const inLang = (l: string, code: string) => execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module-typescript', '-e', code], { env: { ...process.env, ATAJO_IDIOMA: l }, cwd: new URL('../../', import.meta.url), encoding: 'utf8' }).trim();
test('idiomas: las órdenes de voz, en cada uno', () => {
  const say = (l: string, list: [string, object][]) => {
    const got = JSON.parse(inLang(l, `const v = await import('./src/nav/voicecmd.ts'); console.log(JSON.stringify(${JSON.stringify(list.map(([q]) => q))}.map((q) => v.parseVoice(q))))`));
    list.forEach(([q, want], i) => assert.deepEqual(got[i], want, `${l}: ${q}`));
  };
  say('en', [['Find a petrol station', { kind: 'category', cat: 'fuel' }], ['stop at a coffee shop', { kind: 'stop', cat: 'cafe' }], ['How long until we get there?', { kind: 'left' }], ['avoid tolls', { kind: 'avoid', what: 'tolls', on: true }], ['use motorways', { kind: 'avoid', what: 'motorways', on: false }],
    ['there’s a speed camera', { kind: 'report', what: 'radar' }], ['take me home', { kind: 'home' }], ['navigate to Hotel Alfonso V', { kind: 'search', text: 'Hotel Alfonso V' }], ['end navigation', { kind: 'cancel' }], ['mute', { kind: 'mute' }], ['what a lovely day', { kind: 'unknown', text: 'what a lovely day' }]]);
  say('de', [['Suche eine Tankstelle', { kind: 'category', cat: 'fuel' }], ['Wann komme ich an?', { kind: 'left' }], ['Vermeide Mautstraßen', { kind: 'avoid', what: 'tolls', on: true }], ['Hier ist ein Unfall', { kind: 'report', what: 'accident' }], ['Bring mich nach Hause', { kind: 'home' }], ['Finde Café Einstein', { kind: 'search', text: 'Café Einstein' }], ['Navigation beenden', { kind: 'cancel' }]]);
  say('fr', [['Trouve une station-service', { kind: 'category', cat: 'fuel' }], ['Évite les péages', { kind: 'avoid', what: 'tolls', on: true }], ['Il y a un bouchon', { kind: 'report', what: 'jam' }], ['Combien de temps ?', { kind: 'left' }], ['Emmène-moi à la maison', { kind: 'home' }]]);
  say('it', [['cerca una farmacia', { kind: 'category', cat: 'pharmacy' }], ['quanto manca?', { kind: 'left' }], ['evita le autostrade', { kind: 'avoid', what: 'motorways', on: true }], ["c'è un incidente", { kind: 'report', what: 'accident' }]]);
  say('pt', [['Procura um supermercado', { kind: 'category', cat: 'market' }], ['Quanto falta?', { kind: 'left' }], ['há um radar', { kind: 'report', what: 'radar' }]]);
  say('eu', [['bilatu farmazia bat', { kind: 'category', cat: 'pharmacy' }], ['zenbat falta da', { kind: 'left' }], ['evita los peajes', { kind: 'avoid', what: 'tolls', on: true }]]);
  say('ca', [['Busca una benzinera', { kind: 'category', cat: 'fuel' }], ['hi ha un accident', { kind: 'report', what: 'accident' }]]); say('gl', [['busca unha gasolineira', { kind: 'category', cat: 'fuel' }], ['canto falta', { kind: 'left' }]]);
});
test('idiomas: las zonas, los continentes y las redes de los mapas, y las regiones de España, con su nombre en cada uno', () => {
  const code = (l: string[][]) => `import fs from 'node:fs'; const j = (f) => JSON.parse(fs.readFileSync('public/' + f, 'utf8'));
    const G = await import('./src/search/gazetteer.ts'), R = await import('./src/search/regions.ts'), N = await import('./src/offline/naming.ts');
    const t = j('ciudades.json'), r = j('regiones.json'); if (G.LOCAL_NAMES) { const l = j(G.LOCAL_NAMES); G.callSpain(t, r, l); G.called(t, l.c); G.called(r, l.r); }
    const g = new G.Gazetteer(t, new R.WorldRegions(r));
    console.log(JSON.stringify([...${JSON.stringify(l)}.map(([n, cc, c]) => N.zoneName(n, cc, g, c)), N.continentName('Sudamérica'), N.netName({ n: 'Carreteras de España, Portugal, Andorra, Gibraltar y Francia', ccs: ['AD', 'ES', 'FR', 'GI', 'PT'] }, (cc) => ({ FR: 9, ES: 8, PT: 7 })[cc] ?? 1)]))`;
  const L = [['Baviera sur oeste', 'DE', 'Alemania'], ['Cataluña', 'ES', 'España'], ['Gerona', 'ES', 'España'], ['Guipúzcoa', 'ES', 'España'], ['Islas Baleares', 'ES', 'España'], ['Cerdeña', 'IT', 'Italia'], ['Andorra', 'AD', 'Andorra'], ['Варна y Provincia de Burgas y alrededores', 'BG', 'Bulgaria']];
  const want: Record<string, string[]> = {
    es: ['Baviera sur oeste', 'Cataluña', 'Gerona', 'Guipúzcoa', 'Islas Baleares', 'Cerdeña', 'Andorra', 'Varna y Provincia de Burgas y alrededores', 'Sudamérica', 'Carreteras de España, Portugal, Andorra, Gibraltar y Francia'],
    en: ['Bavaria south west', 'Catalonia', 'Gerona', 'Gipuzkoa', 'Balearic Islands', 'Sardinia', 'Andorra', 'Varna and Burgas and surroundings', 'South America', 'Main roads: France, Spain, Portugal and 2 more'],
    de: ['Bayern Süd West', 'Katalonien', 'Gerona', 'Gipuzkoa', 'Balearische Inseln', 'Sardinien', 'Andorra', 'Oblast Warna und Oblast Burgas und Umgebung', 'Südamerika', 'Hauptstraßen: Frankreich, Spanien, Portugal und 2 weitere'],
    ca: ['Baviera sud oest', 'Catalunya', 'Girona', 'Guipúscoa', 'Illes Balears', 'Sardenya', 'Andorra', 'Província de Varna i Província de Burgàs i rodalia', 'Amèrica del Sud', 'Carreteres principals: França, Espanya, Portugal i 2 més'],
  };
  for (const l in want) assert.deepEqual(JSON.parse(inLang(l, code(L))), want[l], l);
});
test('idiomas: con otro idioma puesto, plurales, países, tipos de sitio, horas y listas salen en él', () => {
  const code = `const i = await import('./src/i18n/index.ts'), k = await import('./src/i18n/kinds.ts'), w = await import('./src/api/world.ts'), m = await import('./src/map/names.ts'), a = await import('./src/api/article.ts');
    console.log(JSON.stringify([i.msg('resultados.n', { n: 1 }), i.msg('resultados.n', { n: 3 }), k.kindName('Farmacia'), w.countryName('DE'), i.listAnd(['a', 'b']), i.clockOf(510), m.NAME_KEYS.slice(0, 3), a.READS]))`;
  assert.deepEqual(JSON.parse(inLang('de', code)), ['1 Ort', '3 Orte', 'Apotheke', 'Deutschland', 'a und b', '8:30', ['name:de', 'name:latin', 'name'], ['de', 'en', 'es']]);
  const eu = JSON.parse(inLang('eu', code)); assert.equal(eu[3], 'Alemania'); assert.deepEqual(eu[6], ['name:eu', 'name:es', 'name:latin']); assert.deepEqual(eu[7], ['eu', 'es', 'en']);
  assert.equal(msg('resultados.n', { n: 1 }), '1 sitio');
});

test('idiomas: donde el navegador no sabe el idioma, las fechas, las listas y los países salen igual con lo que lleva la aplicación', () => {
  const code = `const { FORMAS, UNIDADES, propio } = await import('./tools/idioma-propio.mjs'), l = process.env.ATAJO_IDIOMA, sin = process.env.SIN === '1', fs = await import('node:fs');
    if (sin) { globalThis.__textos = { lang: l, m: {}, x: propio(l) }; Intl.DateTimeFormat.supportedLocalesOf = () => []; }
    const i = await import('./src/i18n/index.ts'), w = await import('./src/api/world.ts'), u = await import('./src/i18n/units.ts'), days = [new Date(2026, 0, 5, 9, 5), new Date(2026, 6, 31, 18, 40), new Date(2027, 9, 12, 0, 0)];
    console.log(JSON.stringify([...FORMAS.flatMap((o) => days.map((d) => i.when(d, o))), i.listAnd(['a', 'b']), i.listAnd(['a', 'b', 'c', 'd']), i.listOr(['a', 'b', 'c']), i.landOf('DE'), w.countryName('FR'), w.countryNamed(w.countryName('JP')), i.langName('fr'), ...UNIDADES.flatMap(([n, d]) => [1, 5, 12.5, 1234].map((x) => u.unit(x, n, 1, d))), u.pct(45), i.num(1234567), i.dec(7.25, 1), i.money(12.5), i.locale]))`;
  for (const l of ['eu', 'gl']) {
    const run = (sin: string) => JSON.parse(execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module-typescript', '-e', code], { env: { ...process.env, ATAJO_IDIOMA: l, SIN: sin }, cwd: new URL('../../', import.meta.url), encoding: 'utf8' }));
    assert.deepEqual(run('1'), run('0'), l);
  }
});
test('idiomas: todas las formas de fecha que se usan están entre las que se dejan hechas', async () => {
  // @ts-expect-error: es una herramienta de compilación, sin tipos
  const { FORMAS } = await import('../../tools/idioma-propio.mjs'), have = new Set((FORMAS as object[]).map((o) => JSON.stringify(o))), SRC = new URL('../../src/', import.meta.url), odd: string[] = [];
  for (const f of fs.readdirSync(SRC, { recursive: true, encoding: 'utf8' })) if (/\.tsx?$/.test(f)) for (const m of fs.readFileSync(new URL(f, SRC), 'utf8').matchAll(/\bwhen\([^\n]*?(\{(?: \w+: '[\w-]+',?)+ \})/g)) { const o = JSON.stringify(new Function(`return (${m[1]})`)()); if (!have.has(o)) odd.push(`${f}: ${m[1]}`); }
  assert.deepEqual(odd, []);
});
test('idiomas: una descripción oficial que solo existe en español se reconoce, y las de otras lenguas no se confunden', () => {
  const T = ['Iglesia románica del siglo XII con una torre de tres cuerpos y restos de pinturas murales', 'Museo de la minería en el antiguo pozo de la villa', 'Église romane du XIIe siècle avec un clocher de trois étages', 'Igreja românica do século XII com uma torre e os restos das pinturas', 'Església romànica del segle XII amb un campanar', 'Romanesque church in the old town', 'Chiesa romanica del XII secolo con il campanile', 'Kirche aus dem 12. Jahrhundert', 'La Alhambra'];
  const code = `const { inSpanishHere } = await import('./src/api/article.ts'); console.log(JSON.stringify(${JSON.stringify(T)}.map(inSpanishHere)))`;
  assert.deepEqual(JSON.parse(inLang('de', code)), [true, true, false, false, false, false, false, false, false]);
  assert.deepEqual(JSON.parse(inLang('es', code)), T.map(() => false));
});
