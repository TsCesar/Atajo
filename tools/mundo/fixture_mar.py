#!/usr/bin/env python3
"""Dos zonas de PRUEBA (inventadas) separadas por el mar, con la línea de transbordador entera en las dos, como salen de recortar OpenStreetMap.
Y una carretera que las une dando un rodeo de mil kilómetros. Genera web/test/fixtures/mar/{costa,isla,rodeo}.bin.gz con grafo.cpp. No son zonas reales ni se distribuyen.

    python3 tools/mundo/fixture_mar.py
"""
import gzip, os, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '../../web/test/fixtures/mar')
# Costa: un pueblo (1-3), su carretera al muelle (4) y una calle junto a él. Isla: el muelle (20) y su pueblo (21-23)
N = {1: (-0.06, 40.0), 2: (-0.05, 40.0), 3: (-0.05, 40.005), 4: (0.0, 40.0), 5: (0.001, 40.002), 6: (-0.06, 40.005),
     10: (0.2, 39.9), 20: (0.4, 39.8), 21: (0.45, 39.8), 22: (0.45, 39.805), 23: (0.46, 39.8), 24: (0.401, 39.802),
     30: (-0.05, 40.0), 31: (-2.0, 41.5), 32: (2.5, 42.0), 33: (3.0, 40.0), 34: (0.45, 39.8),
     35: (-0.05, 40.005), 36: (-0.055, 40.005), 37: (0.45, 39.805), 38: (0.455, 39.805)}
FERRY = (90, [4, 10, 20], {'route': 'ferry', 'name': 'Costa - Isla', 'duration': '01:00', 'motor_vehicle': 'yes'})
S = lambda i, ns, name: (i, ns, {'highway': 'residential', 'name': name})
WAYS = {
    'costa': [S(1, [1, 2], 'Calle Mayor'), S(2, [2, 3], 'Calle Norte'), S(3, [3, 6, 1], 'Calle Alta'), (4, [2, 4], {'highway': 'primary', 'name': 'Carretera del Puerto'}), S(5, [4, 5], 'Calle del Faro'), FERRY],
    'isla': [(11, [20, 21], {'highway': 'primary', 'name': 'Carretera del Muelle'}), S(12, [21, 22], 'Calle Sol'), S(13, [22, 23, 21], 'Calle Luna'), S(14, [20, 24], 'Calle Mar'), FERRY],
    'rodeo': [(21, [30, 31, 32, 33, 34], {'highway': 'trunk', 'name': 'Carretera del Rodeo'}), S(22, [30, 35], 'Calle Norte'), S(23, [35, 36, 30], 'Calle Alta'), S(24, [34, 37], 'Calle Sol'), S(25, [37, 38, 34], 'Calle Luna')],
}
# Un pueblo de veinticinco esquinas: menos se toma por un trozo de calle suelto, y por él no se cruza de una red a otra
N.update({100 + i: (-0.05 - 0.001 * i, 40.0 + 0.001 * (i % 2)) for i in range(1, 26)})
WAYS['rodeo'] += [S(100 + i, [30 if i == 1 else 99 + i, 100 + i], f'Calle {i}') for i in range(1, 26)]
os.makedirs(OUT, exist_ok=True)
with tempfile.TemporaryDirectory() as d:
    subprocess.run(['g++', '-std=c++17', '-O2', '-o', f'{d}/grafo', f'{HERE}/grafo.cpp', '-lz', '-lpthread', '-lexpat', '-lbz2'], check=True)
    for name, ways in WAYS.items():
        used = {n for _, ns, _ in ways for n in ns}
        x = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6">'] + [f'<node id="{i}" version="1" lat="{N[i][1]}" lon="{N[i][0]}"/>' for i in sorted(used)]
        for i, ns, tags in sorted(ways):
            x += [f'<way id="{i}" version="1">'] + [f'<nd ref="{n}"/>' for n in ns] + [f'<tag k="{k}" v="{v}"/>' for k, v in tags.items()] + ['</way>']
        open(f'{d}/{name}.osm', 'w', encoding='utf-8').write('\n'.join(x + ['</osm>']))
        os.makedirs(f'{d}/{name}'); subprocess.run(['osmium', 'cat', f'{d}/{name}.osm', '-o', f'{d}/{name}.osm.pbf'], check=True); subprocess.run([f'{d}/grafo', f'{d}/{name}.osm.pbf', f'{d}/{name}'], check=True)
        with open(f'{OUT}/{name}.bin.gz', 'wb') as f:
            f.write(gzip.compress(open(f'{d}/{name}/routing.bin', 'rb').read(), 9, mtime=0))
        print(name, os.path.getsize(f'{OUT}/{name}.bin.gz'), 'bytes')
