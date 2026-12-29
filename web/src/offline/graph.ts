/**
 * Grafo de calles de una región descargada (routing.bin, generado por tools/regiones/build_region.py).
 * Todo va en arrays tipados que apuntan al mismo búfer: cargar una provincia no crea millones de objetos.
 */
import { msg } from '../i18n/index.ts';
import type { Mode } from '../types.ts';
import type { Rule } from '../truck/rules.ts';

export const CAR = 1, MOTO = 2, BIKE = 4, FOOT = 8;
/** El camión usa los accesos y los giros del coche, y además sus propias restricciones (`truck`). */
export const MODE_BIT: Record<Mode, number> = { car: CAR, moto: MOTO, bike: BIKE, foot: FOOT, truck: CAR };
export const ACC_FWD = 0x80;

// Banderas de la vía y del nodo (mismo orden que en el generador)
export const F_TOLL = 1, F_TUNNEL = 2, F_BRIDGE = 4, F_ROUNDABOUT = 8, F_LINK = 16, F_FERRY = 32, F_UNPAVED = 64, F_MOTORROAD = 128, F_DESTINATION = 256;
export const N_SIGNALS = 1, N_BLOCK_MOTOR = 2, N_BLOCK_BIKE = 4, N_JUNCTION = 8, N_STOP = 16;

export interface Complex {
  /** 1: solo se puede seguir hacia `to`; 0: prohibido ir hacia `to` */
  only: boolean;
  modes: number;
  from: number[];
  /** vía intermedia (índice de vía) y nodo donde se sale de ella */
  way: number;
  end: number;
  to: number[];
}

export interface Graph {
  nodes: number;
  edges: number;
  ways: number;
  classes: string[];
  nodeLon: Int32Array;
  nodeLat: Int32Array;
  nodeFlags: Uint8Array;
  firstOut: Uint32Array;
  edgeTo: Uint32Array;
  edgeFrom: Uint32Array;
  edgeLen: Float32Array;
  edgeWay: Uint32Array;
  edgeAcc: Uint8Array;
  edgeTwin: Uint32Array;
  shapeStart: Uint32Array;
  shapeLon: Int32Array;
  shapeLat: Int32Array;
  wayName: Uint32Array;
  wayRef: Uint32Array;
  wayDest: Uint32Array;
  wayDestB: Uint32Array;
  wayLanesF: Uint32Array;
  wayLanesB: Uint32Array;
  wayCls: Uint8Array;
  wayMaxF: Uint8Array;
  wayMaxB: Uint8Array;
  wayFlags: Uint16Array;
  wayFerryMin: Uint16Array;
  junction: Map<number, string>;
  banFrom: Uint32Array;
  banTo: Uint32Array;
  banModes: Uint8Array;
  complex: Complex[];
  /** restricciones con vía intermedia por tramo de origen */
  complexFrom: Map<number, number[]>;
  grid: { x0: number; y0: number; cell: number; w: number; h: number };
  cellStart: Uint32Array;
  cellEdges: Uint32Array;
  strings: string[];
  /** restricciones de vehículos pesados: regla de cada vía (0: ninguna), de cada nodo con gálibo y la tabla */
  truck: { way: Uint32Array; node: Map<number, number>; rules: Rule[] } | null;
}

export class GraphError extends Error {}

const NONE = 0xffffffff;
export const isNone = (x: number) => x === NONE;

export function parseGraph(buf: ArrayBuffer): Graph {
  const dv = new DataView(buf);
  if (buf.byteLength < 16 || String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'ATJR') throw new GraphError(msg('mapas.no_es_un_grafo_de_atajo'));
  const format = dv.getUint32(4, true);
  if (format !== 1) throw new GraphError(msg('mapas.formato_de_region_no_admitido', { v: format }));
  const headLen = dv.getUint32(8, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, headLen)));
  let p = 12 + headLen;
  const n = dv.getUint32(p, true);
  p += 4;
  const toc: [number, number][] = [];
  for (let i = 0; i < n; i++, p += 8) toc.push([dv.getUint32(p, true), dv.getUint32(p + 4, true)]);
  const body = Math.ceil(p / 8) * 8;
  const names: string[] = head.sections;
  const sec = (name: string) => {
    const i = names.indexOf(name);
    if (i < 0) throw new GraphError(`Falta la sección ${name}`);
    const [off, len] = toc[i];
    if (body + off + len > buf.byteLength) throw new GraphError(msg('mapas.region_danada_el_fichero_esta'));
    return [body + off, len] as const;
  };
  const u32 = (s: string) => { const [o, l] = sec(s); return new Uint32Array(buf, o, l / 4); };
  const i32 = (s: string) => { const [o, l] = sec(s); return new Int32Array(buf, o, l / 4); };
  const u16 = (s: string) => { const [o, l] = sec(s); return new Uint16Array(buf, o, l / 2); };
  const u8 = (s: string) => { const [o, l] = sec(s); return new Uint8Array(buf, o, l); };
  const f32 = (s: string) => { const [o, l] = sec(s); return new Float32Array(buf, o, l / 4); };
  const [so, sl] = sec('strings');
  const strings = new TextDecoder().decode(new Uint8Array(buf, so, sl)).split('\0');

  const jn = u32('junction_node'), jr = u32('junction_ref'), junction = new Map<number, string>();
  jn.forEach((x, i) => junction.set(x, strings[jr[i]]));
  const cx = u32('complex'), complex: Complex[] = [], complexFrom = new Map<number, number[]>();
  for (let i = 0; i < cx.length; ) {
    const only = cx[i] === 1, modes = cx[i + 1], nf = cx[i + 2], nt = cx[i + 3], way = cx[i + 4], end = cx[i + 5];
    const from = Array.from(cx.subarray(i + 6, i + 6 + nf)), to = Array.from(cx.subarray(i + 6 + nf, i + 6 + nf + nt));
    const k = complex.push({ only, modes, from, way, end, to }) - 1;
    for (const f of from) complexFrom.set(f, [...(complexFrom.get(f) ?? []), k]);
    i += 6 + nf + nt;
  }
  const [x0, y0, cell, w, h] = head.grid;
  // Los mapas anteriores a la 2.0.0-RC3 no la llevan: sirven para todo menos para camiones
  let truck: Graph['truck'] = null;
  if (names.includes('truck_rules')) {
    const [ro, rl] = sec('truck_rules'), tn = u32('truck_node'), node = new Map<number, number>();
    for (let i = 0; i + 1 < tn.length; i += 2) node.set(tn[i], tn[i + 1]);
    truck = { way: u32('truck_way'), node, rules: JSON.parse(new TextDecoder().decode(new Uint8Array(buf, ro, rl))) };
  }
  return {
    nodes: head.nodes, edges: head.edges, ways: head.ways, classes: head.classes,
    nodeLon: i32('node_lon'), nodeLat: i32('node_lat'), nodeFlags: u8('node_flags'), firstOut: u32('first_out'),
    edgeTo: u32('edge_to'), edgeFrom: u32('edge_from'), edgeLen: f32('edge_len'), edgeWay: u32('edge_way'), edgeAcc: u8('edge_acc'),
    edgeTwin: u32('edge_twin'), shapeStart: u32('shape_start'), shapeLon: i32('shape_lon'), shapeLat: i32('shape_lat'),
    wayName: u32('way_name'), wayRef: u32('way_ref'), wayDest: u32('way_dest'), wayDestB: u32('way_dest_b'),
    wayLanesF: u32('way_lanes_f'), wayLanesB: u32('way_lanes_b'), wayCls: u8('way_cls'), wayMaxF: u8('way_max_f'), wayMaxB: u8('way_max_b'),
    wayFlags: u16('way_flags'), wayFerryMin: u16('way_ferry_min'), junction,
    banFrom: u32('ban_from'), banTo: u32('ban_to'), banModes: u8('ban_modes'), complex, complexFrom,
    grid: { x0, y0, cell, w, h }, cellStart: u32('cell_start'), cellEdges: u32('cell_edges'), strings, truck,
  };
}

/** ¿Está prohibido pasar del tramo `a` al `b` con este modo? Búsqueda binaria en la lista ordenada. */
export function banned(g: Graph, a: number, b: number, bit: number): boolean {
  let lo = 0, hi = g.banFrom.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1, f = g.banFrom[mid];
    if (f < a || (f === a && g.banTo[mid] < b)) lo = mid + 1;
    else if (f > a || g.banTo[mid] > b) hi = mid - 1;
    else return (g.banModes[mid] & bit) !== 0;
  }
  return false;
}

/** Puntos de un tramo, del nodo de salida al de llegada, en grados. */
export function edgePoints(g: Graph, e: number): [number, number][] {
  const out: [number, number][] = [[g.nodeLon[g.edgeFrom[e]] / 1e6, g.nodeLat[g.edgeFrom[e]] / 1e6]];
  for (let i = g.shapeStart[e]; i < g.shapeStart[e + 1]; i++) out.push([g.shapeLon[i] / 1e6, g.shapeLat[i] / 1e6]);
  out.push([g.nodeLon[g.edgeTo[e]] / 1e6, g.nodeLat[g.edgeTo[e]] / 1e6]);
  return out;
}

export const cls = (g: Graph, e: number) => g.classes[g.wayCls[g.edgeWay[e]]];
export const wayFlags = (g: Graph, e: number) => g.wayFlags[g.edgeWay[e]];
export const fwd = (g: Graph, e: number) => (g.edgeAcc[e] & ACC_FWD) !== 0;
export const nameOf = (g: Graph, e: number) => g.strings[g.wayName[g.edgeWay[e]]];
export const refOf = (g: Graph, e: number) => g.strings[g.wayRef[g.edgeWay[e]]];
/** Límite de velocidad en el sentido del tramo (0: no consta). */
export const maxOf = (g: Graph, e: number) => (fwd(g, e) ? g.wayMaxF : g.wayMaxB)[g.edgeWay[e]];
export const destOf = (g: Graph, e: number) => g.strings[(fwd(g, e) ? g.wayDest : g.wayDestB)[g.edgeWay[e]]];
export const lanesOf = (g: Graph, e: number) => g.strings[(fwd(g, e) ? g.wayLanesF : g.wayLanesB)[g.edgeWay[e]]];
