/**
 * Un negocio de aquí al lado escrito con una errata: ¿sale el primero, o sale otro de la otra punta del mundo?
 *
 * Toma al azar sitios con nombre propio de los paquetes, alrededor de varios puntos, les mete una errata de las que se cometen con el
 * dedo (una letra de menos, de más, cambiada o dos bailadas) o de oído (b/v, h, ll/y, c/z/s, g/j) y busca desde menos de 5 km, sin
 * servidores ajenos. La semilla decide la muestra: con otra semilla son otros sitios, que nadie ha mirado.
 *
 *   PACKS=/tmp/packs.json PALABRAS=/tmp/palabras.atw [SRC=/ruta/web/src] node --experimental-strip-types tools/search-bench/erratas.ts <semilla> [por punto] [ES,FR]
 */
import fs from 'node:fs';
const src = process.env.SRC ?? new URL('../../web/src', import.meta.url).pathname, pub = new URL('../../web/public/', import.meta.url).pathname;
const { runSearch } = await import(`${src}/search/engine.ts`), { Gazetteer } = await import(`${src}/search/gazetteer.ts`), { WorldRegions } = await import(`${src}/search/regions.ts`), { fold, tokens, isTypeWord } = await import(`${src}/search/text.ts`);
const { typeOf } = await import(`${src}/search/words.ts`), { fileOf } = await import(`${src}/atlas/layered.ts`), { AtlasSet } = await import(`${src}/atlas/set.ts`), { WorldWords } = await import(`${src}/atlas/worldwords.ts`), { provinceAt } = await import(`${src}/api/spain.ts`), { countryAt } = await import(`${src}/api/world.ts`);
const json = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8')), disk = (f: string) => { const fd = fs.openSync(f, 'r'); return { read: async (off: number, len: number) => { const b = Buffer.alloc(len), k = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, k); } }; };
const G = new Gazetteer(json(pub + 'ciudades.json'), new WorldRegions(json(pub + 'regiones.json')));
const packs = new Map(Object.entries(json(process.env.PACKS!) as Record<string, string>).map(([cc, f]) => [cc, fileOf(f, (p: string) => disk(p) as any)]));
const set: any = new AtlasSet(async (cc: string) => (packs.has(cc) ? { cc, file: packs.get(cc)!, ver: 'v' } : null) as any), words = new WorldWords(disk(process.env.PALABRAS!) as any);
const env: any = { get: async () => { throw new Error('sin servidores'); }, online: () => true, atlas: set, towns: async () => G, provinceAt, words: async () => words };
let seed = Number(process.argv[2] ?? 1) * 7919 + 13;
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }, one = <T>(l: T[]) => l[Math.floor(rnd() * l.length)];
const POINTS: Record<string, [string, [number, number]][]> = {
  ES: [['León', [-5.5671, 42.5987]], ['Madrid', [-3.7038, 40.4168]], ['Murcia', [-1.1307, 37.9922]], ['Vic', [2.2549, 41.9304]], ['Aracena', [-6.561, 37.894]]], FR: [['Lyon', [4.8357, 45.764]], ['Quimper', [-4.0975, 47.9975]]],
  IT: [['Verona', [10.9917, 45.4384]], ['Lecce', [18.1743, 40.3515]]], MX: [['Puebla', [-98.2063, 19.0414]]], GB: [['Leeds', [-1.5491, 53.8008]]], US: [['Portland', [-122.6765, 45.5231]]], PT: [['Coimbra', [-8.4292, 40.2056]]], PE: [['Arequipa', [-71.5375, -16.409]]], NL: [['Utrecht', [5.1214, 52.0907]]], CZ: [['Brno', [16.6068, 49.1951]]],
};
const EAR: [RegExp, string][] = [[/v/, 'b'], [/b/, 'v'], [/^h/, ''], [/ll/, 'y'], [/y(?=[aeiou])/, 'll'], [/z/, 's'], [/c(?=[ei])/, 's'], [/g(?=[ei])/, 'j'], [/qu/, 'k'], [/ph/, 'f'], [/(.)\1/, '$1']];
/** Una errata en una de las palabras que distinguen, nunca en la primera letra ni en una palabra corta. */
function slip(name: string, w: string): string | null {
  const ear = EAR.filter(([re]) => re.test(w)), k = rnd(), i = 1 + Math.floor(rnd() * (w.length - 2)); let x = w;
  if (k < 0.35 && ear.length) { const [re, to] = one(ear); x = w.replace(re, to); } else if (k < 0.55) x = w.slice(0, i) + w.slice(i + 1); else if (k < 0.7) x = w.slice(0, i) + one([...'aeiourstln']) + w.slice(i); else if (k < 0.85) x = w.slice(0, i) + one([...'aeiourstln']) + w.slice(i + 1); else x = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2);
  if (x === w || x.length < 4) return null;
  return fold(name).replace(new RegExp(`(^| )${w}(?= |$)`), `$1${x}`);
}
const D = (a: number[], b: number[]) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111195;
const n = Number(process.argv[3] ?? 20), only = process.argv[4]?.split(','), total = { n: 0, first: 0, five: 0, abroad: 0, wrong: 0, none: 0, ms: 0 }, show = process.env.VER;
for (const [cc, pts] of Object.entries(POINTS)) {
  if (!packs.has(cc) || (only && !only.includes(cc))) continue;
  const f = packs.get(cc)! as any;
  for (const [town, at] of pts) {
    const box = [at[0] - 0.05, at[1] - 0.04, at[0] + 0.05, at[1] + 0.04], pool: any[] = [];
    for (const layer of ['comida', 'tiendas', 'servicios']) { const c = await f.cellsIn(layer, box); for (const p of await f.cells(layer, c.slice(0, 12).map((x: any) => x.i))) if (p.name && p.state !== 'cerrado' && D(at, p.at) < 5000) pool.push(p); }
    const r = { n: 0, first: 0, five: 0, abroad: 0, wrong: 0, none: 0, ms: 0 };
    for (let tries = 0; r.n < n && tries < n * 30; tries++) {
      const p = one(pool), t = tokens(p.name), own = t.key.filter((w: string) => w.length >= 5 && /^[a-zñ]+$/.test(w) && !isTypeWord(w) && !typeOf(w));
      // Con una palabra propia por lo menos, y no más de cuatro: nadie escribe un nombre de seis palabras entero
      if (!own.length || t.key.length > 4) continue;
      const q = slip(p.name, one(own)); if (!q) continue;
      const t0 = performance.now(), x = await runSearch(env, q, { near: at, deep: true }); r.ms += performance.now() - t0; r.n++;
      const good = (h: any) => D(h.at, p.at) < 400 && (tokens(h.name).key.some((w: string) => own.includes(w)) || h.name === p.name), k = x.hits.findIndex(good), a = x.hits[0], far = a && !good(a) && (countryAt(a.at) ?? cc) !== cc;
      if (k === 0) r.first++; if (k >= 0 && k < 5) r.five++; if (far) r.abroad++; if (!x.hits.length) r.none++;
      if (x.sure && a && !good(a) && fold(a.name) !== fold(p.name)) r.wrong++;
      if (show && k !== 0) console.log(`   ${cc} ${town} «${q}» (${p.name}) → ${k < 0 ? 'no sale' : `el ${k + 1}º`}; primero: ${a ? `${a.name}, ${a.town ?? a.address ?? ''} ${countryAt(a.at)} [${a.quality}]${x.sure ? ' SEGURO' : ''}` : 'nada'}`);
    }
    console.log(`${cc} ${town}: ${r.n} erratas · primero ${r.first} · entre los cinco ${r.five} · delante uno de otro país ${r.abroad} · dado por seguro otro ${r.wrong} · sin nada ${r.none} · ${(r.ms / Math.max(1, r.n)).toFixed(0)} ms`);
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += r[k];
  }
}
const pc = (x: number) => `${((100 * x) / total.n).toFixed(1)} %`;
console.log(`TOTAL ${total.n}: primero ${pc(total.first)} · entre los cinco ${pc(total.five)} · delante uno de otro país ${pc(total.abroad)} · dado por seguro otro ${pc(total.wrong)} · sin nada ${pc(total.none)} · ${(total.ms / total.n).toFixed(0)} ms`);
