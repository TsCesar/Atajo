// Lo que ha cambiado desde el país entero («mas»): leído encima da lo mismo que el país nuevo, y sin él se sigue con lo de antes
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { writePack } from '../../../tools/atlas/paquete.ts';
import { LAYERS, type AtlasPlace } from '../../src/atlas/format.ts';
import { fileOf, keyOf, LayeredFile, partsOf } from '../../src/atlas/layered.ts';
import { fromBuffer, type AtlasFile, type ByteSource } from '../../src/atlas/reader.ts';
import { AtlasSet } from '../../src/atlas/set.ts';
import { CATEGORIES } from '../../src/api/overpass.ts';
import { tokens } from '../../src/search/text.ts';
// @ts-ignore: datos de prueba sin tipos
import { PLACES, porCambios, RUTA } from '../data/lugares.mjs';

const x = porCambios(), src = (b: Buffer): ByteSource => fromBuffer(new Uint8Array(b)), open = () => new LayeredFile(src(x.base), src(x.mas));
const all = async (f: AtlasFile) => { const d = await f.dir(), m = new Map<string, AtlasPlace>(); let blank = 0; for (const l of LAYERS) for (let i = 0; i < (d.layers[l]?.id.length ?? 0); i++) for (const p of await f.cells(l, [i])) { if (!p.id) { blank++; assert.deepEqual([p.name, p.state], ['', 'cerrado']); } else m.set(p.id, p); } return { m, blank }; };
const MADRID = [-3.7038, 40.4168] as [number, number];

test('cambios: el informe sigue apuntando al entero, y solo se publica lo que cambia', () => {
  assert.equal(x.informe.fichero.startsWith('lugares-es-'), true); assert.equal(x.informe.bytes, x.base.length);
  assert.deepEqual([x.informe.mas.nuevos, x.informe.mas.cambiados, x.informe.mas.fuera], [4, 4, 2]); assert.ok(x.mas.length < x.base.length);
});
test('cambios: leídos juntos dan los mismos sitios que el país nuevo', async () => {
  const f = open(), { m, blank } = await all(f); assert.deepEqual([...m.keys()].sort(), PLACES.map((p: AtlasPlace) => p.id).sort()); assert.ok(blank >= 6);
  assert.equal(m.get('n1')!.name, 'Farmacia del Oso'); assert.equal(m.get('n1')!.hours, '24/7'); assert.deepEqual(m.get('n23')!.at.map((v) => +v.toFixed(3)), [-3.728, 40.303]);
  assert.equal((await f.dir()).n, PLACES.length); assert.equal((await f.munis()).length, 3);
  const top = (await f.top()).map((p) => p.name); assert.ok(!top.includes('Museo Desaparecido')); assert.ok(!top.includes('Museo de Antes')); assert.equal(top.filter((n) => n === 'Museo de la Prueba').length, 1);
});
test('cambios: por su nombre salen los nuevos, y no los que ya no están ni los que han cambiado de nombre', async () => {
  const f = open(), names = async (...w: string[]) => (await f.byName(w)).rows.map((r) => r.name);
  assert.ok(!(await names('desaparecida')).includes('Farmacia Desaparecida')); assert.ok(!(await names('desaparecido')).includes('Museo Desaparecido')); assert.ok((await names('desaparecida')).length > 0, 'trozo leído'); assert.ok(!(await names('farmacia')).includes('Farmacia Vieja'));
  const r = (await f.byName(['farmacia', 'oso'])).rows.find((r) => r.name === 'Farmacia del Oso')!; assert.equal((await f.place(r.layer, r.cell, r.i))!.id, 'n1');
  assert.ok((await names('panaderia')).includes('Panadería Recién Abierta'));
});
test('cambios: en una búsqueda por la zona, ni repetidos ni desaparecidos; un sitio guardado se encuentra aunque haya cambiado de lugar en el fichero', async () => {
  const f = open(), set = new AtlasSet(async (cc) => (cc === 'ES' ? { cc, ver: 'x', file: f } : null)), { finder } = await set.find(CATEGORIES.find((c) => c.id === 'pharmacy')!, { kind: 'near', at: MADRID }), n = (await finder.next(50)).map((p) => p.name);
  assert.ok(n.includes('Farmacia del Oso')); assert.equal(new Set(n).size, n.length); for (const gone of ['', 'Farmacia Vieja', 'Farmacia Desaparecida', 'Farmacia que cerró']) assert.ok(!n.includes(gone), gone);
  const hits = (await set.byName(tokens('museo desaparecido'), { ccs: ['ES'], at: MADRID })).places.map((p) => p.name); assert.ok(!hits.includes('Museo Desaparecido')); assert.ok(!hits.includes(''));
  // Un resultado de cuando solo estaba el entero: su sitio en el fichero está ahora en blanco
  const low = fileOf('a', () => src(x.base)), row = (await low.byName(['vieja'])).rows.find((r) => r.name === 'Farmacia Vieja')!, saved = await set.full({ id: 'osm:n1', name: 'Farmacia Vieja', at: PLACES[0].at, live: { cc: 'ES', ref: [row.layer, row.cell, row.i] } } as never);
  assert.ok(!saved || saved.name === 'Farmacia del Oso', String(saved?.name));
  const line = (await all(open())).m.get('r900')!; assert.ok(String(line.tags!.linea).length > 40, 'la ruta a pie trae su trazado nuevo'); assert.equal(RUTA.length, 25);
});
test('cambios: lo que ha cambiado por todo el país no tapa a lo que hay al lado', async () => {
  // Nueve mil peluquerías: en el índice de nombres no caben todas, y las de aquí se encuentran leyendo las dos celdas más cercanas
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cerca-')), at: [number, number] = [-3.7038, 40.4168], box: [number, number, number, number] = [at[0] - 0.14, at[1] - 0.108, at[0] + 0.14, at[1] + 0.108], tool = new URL('../../../tools/atlas/mas.ts', import.meta.url).pathname;
  const pl = (id: string, name: string, at: [number, number], cat: string, q = 80) => ({ id, name, at, cat, q, state: 'confirmado', date: 202612, src: 1, town: 'Madrid' }) as AtlasPlace, pack = (n: string, places: AtlasPlace[]) => { writePack(`${d}/${n}.atl`, { cc: 'ES', name: 'España', version: n, data: {}, places, munis: [], license: '' }); return src(fs.readFileSync(`${d}/${n}.atl`)); };
  const many = Array.from({ length: 9000 }, (_, i) => pl(`n${i}`, `Peluqueros ${1000 + i}`, [+(-3.95 + (i % 100) * 0.005).toFixed(5), +(40.2 + Math.floor(i / 100) * 0.005).toFixed(5)], 'shop:hairdresser')), far = Array.from({ length: 12 }, (_, i) => pl(`f${i}`, `Bazar ${i}`, [-9 + i, 37 + i * 0.5], 'shop:variety_store'));
  // Una que se llama así a secas, en la segunda celda
  const first = fileOf('a', () => pack('a', many)), two = (await first.cellsIn('tiendas', box))[1], [x0, y0, x1, y1] = (await first.dir()).layers.tiendas!.box.slice(two.i * 4, two.i * 4 + 4).map((v) => v / 1e4), into = (v: number, a: number, b: number) => Math.min(Math.max(v, a + 0.004), b - 0.004);
  const one = pl('x1', 'Peluqueros', [into(at[0], x0, x1), into(at[1], y0, y1)], 'shop:hairdresser', 40), base = pack('2026-12-01', [...many, one]); pack('2026-12-28', [...many, one, ...far]);
  fs.writeFileSync(`${d}/i.json`, '{"cc":"ES","fichero":"2026-12-28.atl"}'); execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', tool, '--cc', 'ES', '--base', `${d}/2026-12-01.atl`, '--nuevo', `${d}/2026-12-28.atl`, '--informe', `${d}/i.json`]);
  const more = src(fs.readFileSync(`${d}/${JSON.parse(fs.readFileSync(`${d}/i.json`, 'utf8')).mas.fichero}`)), names = async (f: AtlasFile, q: string) => (await new AtlasSet(async (cc) => (cc === 'ES' ? { cc, ver: 'x', file: f } : null)).byName(tokens(q), { ccs: ['ES'], at })).places.map((p) => p.name);
  assert.equal((await names(fileOf('a', () => base), 'Peluqueros'))[0], 'Peluqueros'); assert.equal((await names(new LayeredFile(base, more), 'Peluqueros'))[0], 'Peluqueros', 'y con lo que ha cambiado encima, también');
  assert.equal((await names(new LayeredFile(base, more), 'Bazar 3'))[0], 'Bazar 3');
});
test('cambios: un municipio nuevo no renumera a los demás: solo sale lo suyo, y se encuentra', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'munis-')), tool = new URL('../../../tools/atlas/mas.ts', import.meta.url).pathname, m = (id: number, name: string, x: number, y: number) => ({ id, name, region: 'Soria', box: [x - 0.1, y - 0.1, x + 0.1, y + 0.1] as [number, number, number, number], n: 0 });
  const pl = (id: string, name: string, at: [number, number], muni: number, town: string) => ({ id, name, at, cat: 'amenity:bar', q: 80, state: 'confirmado', date: 202612, src: 1, muni, town }) as AtlasPlace, bars = (n: number, x: number, y: number, muni: number, town: string) => Array.from({ length: 300 }, (_, i) => pl(`n${n + i}`, `Bar ${n + i}`, [+(x - 0.09 + (i % 20) * 0.009).toFixed(4), +(y - 0.09 + Math.floor(i / 20) * 0.012).toFixed(4)], muni, town));
  const pack = (n: string, places: AtlasPlace[], munis: ReturnType<typeof m>[]) => { writePack(`${d}/${n}.atl`, { cc: 'ES', name: 'España', version: n, data: {}, places, munis, license: '' }); return fs.readFileSync(`${d}/${n}.atl`); };
  // Hay dos «Villanueva» en la provincia, y el nuevo entra el primero de la lista: todos cambian de número
  const base = pack('2026-12-01', [...bars(0, -2.5, 41.8, 1, 'Soria'), ...bars(1000, -2.9, 41.5, 2, 'Villanueva'), ...bars(2000, -2, 41.4, 3, 'Villanueva')], [m(1, 'Soria', -2.5, 41.8), m(2, 'Villanueva', -2.9, 41.5), m(3, 'Villanueva', -2, 41.4)]);
  pack('2026-12-28', [...bars(0, -2.5, 41.8, 2, 'Soria'), ...bars(1000, -2.9, 41.5, 4, 'Villanueva'), ...bars(2000, -2, 41.4, 3, 'Villanueva'), pl('x9', 'Bar Ágreda', [-1.92, 41.85], 1, 'Ágreda')], [m(1, 'Ágreda', -1.92, 41.85), m(2, 'Soria', -2.5, 41.8), m(3, 'Villanueva', -2, 41.4), m(4, 'Villanueva', -2.9, 41.5)]);
  fs.writeFileSync(`${d}/i.json`, '{"cc":"ES","fichero":"2026-12-28.atl"}'); execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', tool, '--cc', 'ES', '--base', `${d}/2026-12-01.atl`, '--nuevo', `${d}/2026-12-28.atl`, '--informe', `${d}/i.json`, '--tope', '9']);
  const i = JSON.parse(fs.readFileSync(`${d}/i.json`, 'utf8')).mas; assert.deepEqual([i.nuevos, i.cambiados, i.fuera], [1, 0, 0]);
  const f = new LayeredFile(src(base), src(fs.readFileSync(`${d}/${i.fichero}`))), set = new AtlasSet(async (cc) => (cc === 'ES' ? { cc, ver: 'x', file: f } : null));
  assert.deepEqual((await f.munis()).map((x) => [x.id, x.name]), [[1, 'Soria'], [2, 'Villanueva'], [3, 'Villanueva'], [4, 'Ágreda']]);
  assert.equal((await set.muniAt([-1.92, 41.85]))?.name, 'Ágreda'); assert.equal((await set.muniAt([-2.9, 41.5]))?.id, 2); assert.equal((await set.muniNamed('Ágreda', 'ES', null))?.id, 4);
});
test('cambios: si no se puede leer lo de encima se sigue con el entero, y al rato se vuelve a intentar sin descolocar nada', async () => {
  let down = true, t = Date.now(); const real = Date.now, more = src(x.mas), f = new LayeredFile(src(x.base), { read: (o, l, s) => (down ? Promise.reject(new Error('sin red')) : more.read(o, l, s)) });
  try {
    Date.now = () => t; const a = await f.dir(), old = (await f.byName(['vieja'])).rows.find((r) => r.name === 'Farmacia Vieja')!, was = (await f.place(old.layer, old.cell, old.i))!; assert.equal(was.id, 'n1');
    down = false; t += 30e3; assert.equal((await f.dir()).version, a.version, 'todavía no'); t += 40e3; const b = await f.dir(); assert.notEqual(b.version, a.version);
    assert.equal((await f.place(old.layer, old.cell, old.i))!.id, '', 'el de antes queda en blanco'); assert.ok((await f.byName(['oso'])).rows.some((r) => r.name === 'Farmacia del Oso'));
    // La numeración del entero no cambia
    for (const l of LAYERS) assert.deepEqual(b.layers[l]?.id.slice(0, a.layers[l]?.id.length ?? 0) ?? [], a.layers[l]?.id ?? [], l);
  } finally { Date.now = real; }
});
test('cambios: si el entero no se puede leer, se dice', async () => {
  await assert.rejects(new LayeredFile({ read: () => Promise.reject(new Error('sin red')) }, src(x.mas)).dir(), /sin red/);
});
test('cambios: una clave dice de qué ficheros sale el paquete', () => {
  assert.equal(keyOf('a.atl'), 'a.atl'); assert.deepEqual(partsOf(keyOf('a.atl', 'b.atl')), ['a.atl', 'b.atl']);
  const asked: string[] = [], s = (k: string) => { asked.push(k); return src(x.base); }; assert.ok(fileOf('a+b', s) instanceof LayeredFile); assert.ok(!(fileOf('a', s) instanceof LayeredFile)); assert.deepEqual(asked, ['a', 'b', 'a']);
});
test('cambios: si ha cambiado mucho sale el país entero, y no se toca nada', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mas-')), pl = (n: number, w: string): AtlasPlace[] => Array.from({ length: 400 }, (_, i) => ({ id: `n${i + n}`, name: `${w} ${i}`, at: [-3.7 + i * 1e-3, 40.4], cat: 'amenity:bar', q: 80, state: 'confirmado', date: 202612, src: 1 }) as AtlasPlace);
  writePack(`${d}/a.atl`, { cc: 'ES', name: 'España', version: '2026-12-01', data: {}, places: pl(0, 'Bar'), munis: [], license: '' }); writePack(`${d}/b.atl`, { cc: 'ES', name: 'España', version: '2026-12-28', data: {}, places: pl(1000, 'Café'), munis: [], license: '' });
  const rep = '{"cc":"ES","fichero":"b.atl"}'; fs.writeFileSync(`${d}/i.json`, rep); let code = 0;
  try { execFileSync(process.execPath, ['--experimental-strip-types', '--no-warnings', new URL('../../../tools/atlas/mas.ts', import.meta.url).pathname, '--cc', 'ES', '--base', `${d}/a.atl`, '--nuevo', `${d}/b.atl`, '--informe', `${d}/i.json`]); } catch (e) { code = (e as { status: number }).status; }
  assert.equal(code, 3); assert.equal(fs.readFileSync(`${d}/i.json`, 'utf8'), rep); assert.deepEqual(fs.readdirSync(d).sort(), ['a.atl', 'b.atl', 'i.json']);
});
