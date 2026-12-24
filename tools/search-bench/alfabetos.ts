/**
 * ¿Se encuentran los sitios escribiendo su nombre con las letras de allí? Toma nombres al azar del propio paquete y los busca sin
 * red desde 3 km. No mide la cobertura (el sitio está, porque sale del paquete), sino si el buscador sabe leer ese alfabeto.
 *   node --experimental-strip-types tools/search-bench/alfabetos.ts <carpeta src de la app> <CC>=<paquete.atl>... [n=300]
 */
import fs from 'node:fs';
import path from 'node:path';
import { LAYERS, type AtlasPlace } from '../../web/src/atlas/format.ts';

const [src, ...rest] = process.argv.slice(2), total = Number(rest.find((x) => x.startsWith('n='))?.slice(2) ?? 300), from = (f: string) => import(path.resolve(src, f));
const { runSearch } = await from('search/engine.ts'), { AtlasSet } = await from('atlas/set.ts'), { AtlasFile } = await from('atlas/reader.ts'), { Gazetteer } = await from('search/gazetteer.ts'), { dist } = await from('util/geo.ts');
const towns = new Gazetteer(JSON.parse(fs.readFileSync(new URL('../../web/public/ciudades.json', import.meta.url), 'utf8')));
const foreign = (s: string) => (s.match(/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/gu) ?? []).length >= 3 && !/\p{Script=Latin}/u.test(s);
/** Siempre los mismos: el banco se puede repetir. */
let seed = 20261224; const rnd = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);

for (const arg of rest.filter((x) => x.includes('.atl'))) {
  const [cc, file] = arg.split('='), fd = fs.openSync(file, 'r');
  const pack = new AtlasFile({ read: async (off: number, len: number) => { const b = Buffer.alloc(len), n = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, n); } }), dir = await pack.dir();
  const set = new AtlasSet(async (c: string) => (c === cc ? { cc, file: pack, ver: dir.version } : null)), pick: AtlasPlace[] = [], layers = LAYERS.filter((l) => dir.layers[l] && l !== 'camion' && l !== 'poblaciones');
  for (let tries = 0; pick.length < total && tries < total * 20; tries++) {
    const l = layers[Math.floor(rnd() * layers.length)], c = await pack.cells(l, [Math.floor(rnd() * dir.layers[l].id.length)]), p = c[Math.floor(rnd() * c.length)];
    if (p && foreign(p.name) && p.state !== 'cerrado') pick.push(p);
  }
  let first = 0, five = 0, none = 0;
  for (const p of pick) {
    const env = { get: async () => { throw new Error('sin red'); }, online: () => false, atlas: set, towns: async () => towns, nominatimTurn: async () => {} };
    const r = await runSearch(env, p.name, { near: [p.at[0] + 0.03, p.at[1] + 0.01], deep: true }), i = r.hits.findIndex((h: { at: [number, number] }) => dist(h.at, p.at) < 150);
    if (i === 0) first++; if (i >= 0 && i < 5) five++; if (!r.hits.length) none++;
  }
  console.log(JSON.stringify({ pais: cc, paquete: path.basename(file), nombres: pick.length, primero: first, entreCinco: five, nada: none }));
  fs.closeSync(fd);
}
