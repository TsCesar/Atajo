#!/usr/bin/env python3
"""Red de calles de PRUEBA (inventada) con un caso de cada regla que debe respetar el motor sin conexión.
Genera web/test/fixtures/region-mini/ con build_region.py. No es una región real ni se distribuye.

    python3 tools/regiones/fixture.py

Cuadrícula de 4×4 cruces (nodos 1RC: fila R, columna C), más una autovía con salida y una rotonda al norte:
  - «Calle Fila 1»: sentido único hacia el este.
  - Giro prohibido a la izquierda: de «Avenida Columna 1» (sur, hacia el norte) en el cruce 121 hacia «Calle Fila 2» (oeste).
  - Solo recto: de «Calle Fila 2» (121→122) en el cruce 122, solo hacia 123.
  - Restricción con vía intermedia: de «Calle Fila 0» (100→101) por el tramo 101→102, prohibido seguir recto a 102→103.
  - «Calle Privada» (acceso privado) en diagonal de 120 a 133.
  - Pivote en «Avenida Columna 0» entre 110 y 120: los coches no pasan; bicis y peatones sí.
  - Autovía A-99 (oeste→este) con salida 12 en el nodo 201 hacia una rotonda; de la rotonda sale «Avenida Columna 2».
    Entra desde 130 y sale al final hacia 133.
"""
import os, sys, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_region  # noqa: E402

X0, Y0, D = -3.700, 40.410, 0.001
nodes = {}
for r in range(4):
    for c in range(4):
        nodes[100 + r * 10 + c] = (X0 + c * D, Y0 + r * D, {})
nodes[115] = (X0, Y0 + 1.5 * D, {'barrier': 'bollard'})
nodes.update({
    200: (-3.701, 40.415, {}), 201: (-3.699, 40.415, {'highway': 'motorway_junction', 'ref': '12'}), 202: (-3.697, 40.415, {}), 203: (-3.695, 40.415, {}),
    150: (-3.698, 40.4143, {}), 151: (-3.6976, 40.4140, {}), 152: (-3.698, 40.4137, {}), 153: (-3.6984, 40.4140, {}),
    300: (-3.6985, 40.4131, {'addr:street': 'Calle Mayor', 'addr:housenumber': '5'}),
    301: (-3.6968, 40.4121, {'amenity': 'fuel', 'name': 'Gasolinera Prueba', 'opening_hours': '24/7'}),
    302: (-3.6995, 40.4111, {'amenity': 'cafe', 'name': 'Café Central'}),
    303: (-3.6985, 40.4115, {'place': 'village', 'name': 'Pueblo de Prueba'}),
})
R = lambda r: [100 + r * 10 + c for c in range(4)]
ways = [
    (1, R(0)[0:2], {'highway': 'residential', 'name': 'Calle Fila 0'}),
    (2, R(0)[1:3], {'highway': 'residential', 'name': 'Calle Fila 0'}),
    (3, R(0)[2:4], {'highway': 'residential', 'name': 'Calle Fila 0'}),
    (4, R(1), {'highway': 'residential', 'name': 'Calle Fila 1', 'oneway': 'yes'}),
    (5, R(2)[0:2], {'highway': 'residential', 'name': 'Calle Fila 2'}),
    (6, R(2)[1:3], {'highway': 'residential', 'name': 'Calle Fila 2'}),
    (7, R(2)[2:4], {'highway': 'residential', 'name': 'Calle Fila 2'}),
    (8, R(3), {'highway': 'residential', 'name': 'Calle Mayor'}),
    (10, [100, 110, 115, 120, 130], {'highway': 'residential', 'name': 'Avenida Columna 0'}),
    (11, [101, 111, 121], {'highway': 'residential', 'name': 'Avenida Columna 1'}),
    (12, [121, 131], {'highway': 'residential', 'name': 'Avenida Columna 1'}),
    (13, [102, 112, 122, 132, 152], {'highway': 'residential', 'name': 'Avenida Columna 2'}),
    (14, [103, 113, 123, 133], {'highway': 'residential', 'name': 'Avenida Columna 3'}),
    (20, [120, 133], {'highway': 'residential', 'name': 'Calle Privada', 'access': 'private'}),
    (30, [200, 201, 202, 203], {'highway': 'motorway', 'ref': 'A-99', 'maxspeed': '120'}),
    (31, [201, 150], {'highway': 'motorway_link'}),
    (32, [150, 153, 152, 151, 150], {'highway': 'tertiary', 'junction': 'roundabout'}),
    (33, [153, 131], {'highway': 'residential', 'name': 'Calle Oeste'}),
    (34, [151, 133], {'highway': 'residential', 'name': 'Calle Este'}),
    # Entrada y salida al final, para que la autovía forme parte de la red (sin ellas sería una isla)
    (35, [130, 200], {'highway': 'motorway_link'}),
    (36, [203, 133], {'highway': 'motorway_link'}),
]
relations = [
    (1, [('w', 11, 'from'), ('n', 121, 'via'), ('w', 5, 'to')], {'type': 'restriction', 'restriction': 'no_left_turn'}),
    (2, [('w', 6, 'from'), ('n', 122, 'via'), ('w', 7, 'to')], {'type': 'restriction', 'restriction': 'only_straight_on'}),
    (3, [('w', 1, 'from'), ('w', 2, 'via'), ('w', 3, 'to')], {'type': 'restriction', 'restriction': 'no_straight_on'}),
]


def xml():
    e = lambda s: str(s).replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;')
    out = ['<?xml version="1.0" encoding="UTF-8"?>', '<osm version="0.6" generator="atajo-fixture">']
    for i, (x, y, t) in sorted(nodes.items()):
        tags = ''.join(f'<tag k="{e(k)}" v="{e(v)}"/>' for k, v in t.items())
        out.append(f'<node id="{i}" version="1" timestamp="2026-12-01T00:00:00Z" lat="{y:.7f}" lon="{x:.7f}">{tags}</node>')
    for i, nd, t in ways:
        out.append(f'<way id="{i}" version="1" timestamp="2026-12-01T00:00:00Z">' + ''.join(f'<nd ref="{n}"/>' for n in nd) + ''.join(f'<tag k="{e(k)}" v="{e(v)}"/>' for k, v in t.items()) + '</way>')
    for i, mem, t in relations:
        out.append(f'<relation id="{i}" version="1" timestamp="2026-12-01T00:00:00Z">' + ''.join(f'<member type="{ {"n": "node", "w": "way"}[k]}" ref="{r}" role="{ro}"/>' for k, r, ro in mem) + ''.join(f'<tag k="{e(k)}" v="{e(v)}"/>' for k, v in t.items()) + '</relation>')
    out.append('</osm>')
    return '\n'.join(out)


if __name__ == '__main__':
    dst = os.path.join(HERE, '../../web/test/fixtures/region-mini')
    with tempfile.NamedTemporaryFile('w', suffix='.osm', delete=False) as fh:
        fh.write(xml())
    build_region.build(fh.name, dst, 'mini', 'Región de prueba mínima', 'prueba')
    os.unlink(fh.name)
    print('→', os.path.normpath(dst))
