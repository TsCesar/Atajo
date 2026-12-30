/**
 * ¿Se toman por un tipo de sitio nombres de establecimientos que existen? «Hotel Central» no son los hoteles de un pueblo que se llame Centro, ni «北畑公園», los
 * parques de otro sitio. Se sacan al azar de los paquetes de lugares (con semilla: siempre los mismos) y se mira cómo entiende cada versión lo escrito.
 *   node --experimental-strip-types tools/search-bench/nombres.ts <paquetes.json: {"ES": "ruta[+ruta]"}> [raíz de otra versión] [--ver N] [--de N por país]
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const arg = (k: string, d: number) => { const i = process.argv.indexOf(k); return i > 0 ? +process.argv[i + 1] : d; }, [packs, other] = process.argv.slice(2).filter((x, i, l) => !x.startsWith('--') && !l[i - 1]?.startsWith('--'));
const here = new URL('../../', import.meta.url), root = other ? pathToFileURL(`${other}/`) : here, from = (r: URL) => (f: string) => import(new URL(`web/src/${f}`, r).href), json = (r: URL, f: string) => JSON.parse(fs.readFileSync(new URL(`web/public/${f}`, r), 'utf8'));
const mine = from(here), its = from(root), towns = async (I: typeof mine, r: URL) => new (await I('search/gazetteer.ts')).Gazetteer(json(r, 'ciudades.json'), new (await I('search/regions.ts')).WorldRegions(json(r, 'regiones.json')));

// --- los nombres
const { fileOf } = await mine('atlas/layered.ts'), { boxAround } = await mine('atlas/reader.ts'), G = await towns(mine, here), PER = arg('--de', 400);
const disk = (f: string) => { const fd = fs.openSync(f, 'r'); return { read: async (off: number, len: number) => { const b = Buffer.alloc(len), k = fs.readSync(fd, b, 0, len, off); return new Uint8Array(b.buffer, b.byteOffset, k); } }; };
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const names: { cc: string; name: string; at: [number, number] }[] = [];
for (const [cc, f] of Object.entries(JSON.parse(fs.readFileSync(packs, 'utf8')) as Record<string, string>)) {
  if (cc === 'ZZ') continue;
  const file = fileOf(f, disk), l: { at: [number, number]; links: number }[] = []; for (let i = 0; i < G.size; i++) { const t = G.town(i); if (t.cc === cc && t.pop > 20000) l.push(t); }
  const sel = l.sort((a, b) => b.links - a.links).slice(0, 40), had = new Set<string>();
  for (let k = 0; k < 60 && had.size < PER && sel.length; k++) {
    const t = sel[Math.floor(rnd() * sel.length)];
    for (const layer of ['comida', 'servicios', 'tiendas', 'alojamiento', 'turismo']) {
      const cells = await file.cellsIn(layer, boxAround(t.at, 2500)).catch(() => []); if (!cells.length) continue;
      const ps = await file.cells(layer, [cells[Math.floor(rnd() * cells.length)].i]).catch(() => []);
      for (let j = 0; j < 4 && ps.length; j++) { const p = ps[Math.floor(rnd() * ps.length)]; if (p?.name && !had.has(p.name)) { had.add(p.name); names.push({ cc, name: p.name, at: p.at }); } }
    }
  }
}
// --- cómo los entiende
const { understand } = await its('search/engine.ts'), T = await towns(its, root), nm = await its('search/names.ts').catch(() => null), O = nm && fs.existsSync(new URL('web/public/nombres.json', root)) ? new nm.OtherNames(json(root, 'nombres.json')) : null;
const same = (a: string, b: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), cut: string[] = [];
const km = (a: number[], b: number[]) => Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111.195, by = new Map<string, [number, number, number]>(), bad: string[] = [];
for (const p of names) {
  const i = await understand(p.name, p.at, async () => T, null, undefined, async () => O), c = by.get(p.cc) ?? by.set(p.cc, [0, 0, 0]).get(p.cc)!, w = i.where; c[0]++;
  // «Ouro Preto» sin su «preto», que en gallego es cerca: se buscaría otro nombre
  if (i.kind !== 'category') { if (i.kind === 'name' && (!same(i.text, p.name) || i.where)) cut.push(`${p.cc} «${p.name}»: se busca «${i.text}»${i.where ? ` ${i.where.kind}` : ''}`); continue; }
  c[1]++; if (w && (w.at ? km(w.at, p.at) > 60 : w.kind !== 'me')) { c[2]++; bad.push(`${p.cc} «${p.name}»: ${i.category ?? 'qué ver'} en ${w.name ?? w.kind}`); }
}
const sum = [0, 1, 2].map((k) => [...by.values()].reduce((a, x) => a + x[k], 0)), pc = (n: number) => `${((100 * n) / sum[0]).toFixed(1).replace('.', ',')} %`;
console.log(`${sum[0]} nombres de ${by.size} países: ${sum[1]} se toman por un tipo de sitio (${pc(sum[1])}), y ${sum[2]} además en otro lugar (${pc(sum[2])}); a ${cut.length} se les quita algo (${pc(cut.length)})`);
console.log([...by].map(([cc, x]) => `${cc} ${x[1]}/${x[2]}`).join(' · '));
for (const x of [...bad.slice(0, arg('--ver', 0)), ...cut.slice(0, arg('--ver', 0))]) console.log(x);
