#!/usr/bin/env python3
"""Comprueba que grafo (C++) y tools/regiones/build_region.py dan el mismo grafo para un extracto.

Uso: comparar.py <carpeta de build_region.py> <carpeta de grafo>
Los nodos salen en otro orden, así que se comparan como conjuntos: tramos (extremos, sentido, longitud, modos, vía,
nombre, límites y banderas), giros prohibidos y calles del índice.
"""
import collections, gzip, json, struct, sys
import numpy as np

T = {'node_flags': 'u1', 'edge_acc': 'u1', 'way_cls': 'u1', 'way_max_f': 'u1', 'way_max_b': 'u1', 'ban_modes': 'u1', 'way_flags': 'u2', 'way_ferry_min': 'u2', 'edge_len': 'f4', 'node_lon': 'i4', 'node_lat': 'i4', 'shape_lon': 'i4', 'shape_lat': 'i4'}


def load(d):
    try:
        b = open(d + '/routing.bin', 'rb').read()
    except FileNotFoundError:
        b = gzip.open(d + '/routing.bin.gz').read()
    hl = struct.unpack_from('<I', b, 8)[0]
    h = json.loads(b[12:12 + hl]); p = 12 + hl
    n = struct.unpack_from('<I', b, p)[0]; p += 4
    toc = [struct.unpack_from('<II', b, p + 8 * i) for i in range(n)]; body = (p + 8 * n + 7) // 8 * 8
    g = {'h': h}
    for s, (o, l) in zip(h['sections'], toc):
        raw = b[body + o:body + o + l]
        g[s] = raw.decode().split('\0') if s == 'strings' else json.loads(raw) if s == 'truck_rules' else np.frombuffer(raw, T.get(s, 'u4'))
    return g


def edges(g):
    S = g['strings']; c = collections.Counter(); key = []
    lon, lat = g['node_lon'], g['node_lat']
    for e in range(g['h']['edges']):
        w = g['edge_way'][e]; a, b = g['edge_from'][e], g['edge_to'][e]
        k = (int(lon[a]), int(lat[a]), int(lon[b]), int(lat[b]), round(float(g['edge_len'][e]), 1), int(g['edge_acc'][e]), int(g['way_cls'][w]), int(g['way_flags'][w]), int(g['way_max_f'][w]), int(g['way_max_b'][w]), S[g['way_name'][w]], S[g['way_ref'][w]], S[g['way_dest'][w]], S[g['way_lanes_f'][w]], int(g['shape_start'][e + 1] - g['shape_start'][e]))
        c[k] += 1; key.append(k)
    bans = collections.Counter((key[f], key[t], int(m)) for f, t, m in zip(g['ban_from'], g['ban_to'], g['ban_modes']))
    return c, bans


a, b = load(sys.argv[1]), load(sys.argv[2])
(ea, ba), (eb, bb) = edges(a), edges(b)
print('nodos', a['h']['nodes'], b['h']['nodes'], '| tramos', a['h']['edges'], b['h']['edges'], '| distintos', sum((ea - eb).values()), sum((eb - ea).values()))
print('giros', sum(ba.values()), sum(bb.values()), '| distintos', sum((ba - bb).values()), sum((bb - ba).values()), '| vía intermedia', len(a['complex']), len(b['complex']))
for x in list((ea - eb).items())[:4]: print('  solo A', x)
for x in list((eb - ea).items())[:4]: print('  solo B', x)
rd = lambda d: json.load(open(d + '/search.json')) if __import__('os').path.exists(d + '/search.json') else json.load(gzip.open(d + '/search.json.gz'))
sa, sb = rd(sys.argv[1]), rd(sys.argv[2])
print({k: (len(sa[k]), len(sb[k])) for k in ('places', 'streets', 'addresses', 'pois')})
na = {sa['names'][x[0]] for x in sa['streets']}; nb = {sb['names'][x[0]] for x in sb['streets']}
print('nombres de calle distintos', len(na ^ nb))
if 'truck_rules' in b: print('reglas de camión', len(b['truck_rules']) - 1, b['truck_rules'][1:8])
sys.exit(0 if ea == eb and ba == bb and na == nb else 1)
