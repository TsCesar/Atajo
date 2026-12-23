/**
 * Cuánto de lo que recogen registros oficiales independientes (cobertura.py) está en los paquetes publicados, y cuántos
 * locales que constan cerrados se siguen enseñando. Lee los paquetes de la Release igual que la aplicación, por trozos.
 *
 *   node --experimental-strip-types tools/atlas/cobertura.ts <registros.jsonl> <salida.json>
 *
 * «Está» = hay un lugar a menos de 150 m (400 en estaciones) cuyo nombre lleva las palabras que distinguen al del
 * registro. Un rótulo del censo que no es el nombre comercial cuenta como que no está: es una cuenta a la baja.
 */
import fs from 'node:fs';
import { AtlasFile, boxAround, type ByteSource } from '../../web/src/atlas/reader.ts';
import { LAYERS, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { match, tokens } from '../../web/src/search/text.ts';
import { dist, type LngLat } from '../../web/src/util/geo.ts';

const [file, out] = process.argv.slice(2), BASE = 'https://github.com/TsCesar/Atajo/releases/download/lugares/';
interface Rec { f: string; cc: string; n: string; x: number; y: number; s: 'abierto' | 'cerrado'; t: string; hit?: AtlasPlace; near?: number }
const recs = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Rec);
const pointer = (await (await fetch(BASE + 'lugares.json')).json()).paises as Record<string, { f: string; v: string; n: number }>;
const source = (f: string): ByteSource => { let u = ''; return { read: async (off, len) => { for (let k = 0; ; k++) { u ||= (await fetch(BASE + f, { method: 'HEAD' })).url; const r = await fetch(u, { headers: { Range: `bytes=${off}-${off + len - 1}` } }).catch(() => null); if (r?.status === 206) return new Uint8Array(await r.arrayBuffer()); u = ''; if (k > 4) throw new Error(`${f}: ${r?.status}`); await new Promise((ok) => setTimeout(ok, 2000)); } } }; };

for (const cc of new Set(recs.map((r) => r.cc))) {
  const p = pointer[cc], mine = recs.filter((r) => r.cc === cc);
  if (!p) { console.log(`${cc}: sin paquete publicado; ${mine.length} registros sin comprobar`); continue; }
  const atlas = new AtlasFile(source(p.f));
  for (const layer of LAYERS) {
    if (layer === 'poblaciones' || layer === 'camion') continue;
    const by = new Map<number, Rec[]>();
    for (const r of mine) for (const c of await atlas.cellsIn(layer, boxAround([r.x, r.y], r.t === 'estacion' ? 400 : 150))) (by.get(c.i) ?? by.set(c.i, []).get(c.i)!).push(r);
    const ids = [...by.keys()].sort((a, b) => a - b);
    for (let k = 0; k < ids.length; k += 24) {
      const part = ids.slice(k, k + 24), got = await Promise.all(part.map((i) => atlas.cells(layer, [i])));
      part.forEach((i, j) => { for (const r of by.get(i)!) for (const q of got[j]) {
        const at: LngLat = [r.x, r.y];
        if (Math.abs(q.at[1] - r.y) > 0.004 || Math.abs(q.at[0] - r.x) > 0.006) continue;
        const d = dist(at, q.at); if (d > (r.t === 'estacion' ? 400 : 150)) continue;
        const names = [q.name, ...(q.alt ?? '').split('|')].filter(Boolean), t = tokens(r.n);
        const ok = names.some((x) => match(t, x).score >= 0.75 || (match(tokens(x), r.n).score >= 0.85 && x.length > 4));
        if (ok && (!r.hit || q.q > r.hit.q)) { r.hit = q; r.near = Math.round(d); }
      } });
    }
  }
  console.log(`${cc} ${p.v}: ${mine.filter((r) => r.hit).length} de ${mine.length}`);
}
const pct = (a: number, b: number) => (b ? +((a / b) * 100).toFixed(1) : null);
const groups = [...new Set(recs.map((r) => r.f))].filter((f) => pointer[recs.find((r) => r.f === f)!.cc]).map((f) => {
  const l = recs.filter((r) => r.f === f), h = l.filter((r) => r.hit), alive = h.filter((r) => r.hit!.state !== 'cerrado');
  return { registro: f, pais: l[0].cc, comprobados: l.length, estan: h.length, porcentaje: pct(h.length, l.length), cerrados_que_se_ensenan: l[0].s === 'cerrado' ? alive.length : undefined, con_telefono: pct(h.filter((r) => r.hit!.phone).length, h.length), con_web: pct(h.filter((r) => r.hit!.web).length, h.length), con_horario: pct(h.filter((r) => r.hit!.hours).length, h.length), confirmados: pct(h.filter((r) => r.hit!.state === 'confirmado').length, h.length), dudosos_o_antiguos: pct(h.filter((r) => /contradictorio|antiguo|temporal/.test(r.hit!.state)).length, h.length), metros_mediana: h.map((r) => r.near!).sort((a, b) => a - b)[h.length >> 1] ?? null, faltan: l.filter((r) => !r.hit).slice(0, 25).map((r) => r.n) };
});
fs.writeFileSync(out, JSON.stringify({ generado: new Date().toISOString(), paquetes: Object.fromEntries([...new Set(recs.map((r) => r.cc))].map((c) => [c, pointer[c]?.v ?? null])), registros: groups }, null, 1));
for (const g of groups) console.log(`${g.registro}: ${g.estan} de ${g.comprobados} (${g.porcentaje} %)${g.cerrados_que_se_ensenan !== undefined ? `, ${g.cerrados_que_se_ensenan} como abiertos` : ''} · tel ${g.con_telefono} web ${g.con_web} horario ${g.con_horario} confirmados ${g.confirmados} dudosos ${g.dudosos_o_antiguos} · ${g.metros_mediana} m · faltan: ${g.faltan.slice(0, 12).join(' | ')}`);
