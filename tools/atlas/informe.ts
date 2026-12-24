/** Recuento de un paquete de lugares para su informe: qué hay, de dónde sale y qué se sabe de cada sitio. */
import { SRC, type AtlasPlace } from '../../web/src/atlas/format.ts';
import { layersOf } from '../../web/src/atlas/kinds.ts';
import { appOf } from './fusion.ts';

export function counts(all: AtlasPlace[]) {
  const tally = (f: (p: AtlasPlace) => string | string[]) => { const m: Record<string, number> = {}; for (const p of all) for (const k of [f(p)].flat()) if (k) m[k] = (m[k] ?? 0) + 1; return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1])); };
  const n = (f: (p: AtlasPlace) => unknown) => all.reduce((s, p) => s + (f(p) ? 1 : 0), 0), names = Object.entries(SRC);
  return {
    lugares: all.length, estado: tally((p) => p.state), capas: tally((p) => layersOf(p.cat, p.name, p.tags ?? {})), categorias: tally((p) => appOf(p as Parameters<typeof appOf>[0])), fuentes: tally((p) => names.filter(([, b]) => p.src & b).map(([k]) => k)),
    conHorario: n((p) => p.hours), conTelefono: n((p) => p.phone), conWeb: n((p) => p.web), conDireccion: n((p) => p.addr), conImportancia: n((p) => p.imp), conFoto: n((p) => p.tags?.image), conMunicipio: n((p) => p.muni),
    antiguedad: tally((p) => (p.date ? String(Math.floor(p.date / 100)) : 'sin fecha')),
  };
}
