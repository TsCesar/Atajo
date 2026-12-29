"""Reparto de un país en zonas con datos inventados: lo que ninguna división recoge también tiene mapa. python3 -m unittest tools/mundo/test_zonas.py"""
import json, os, subprocess, sys, tempfile, unittest
from shapely.geometry import box, mapping, Point, shape

HERE = os.path.dirname(os.path.abspath(__file__))


def dec(s):
    """Contorno codificado → anillo."""
    out, i, x, y = [], 0, 0, 0
    def n():
        nonlocal i
        r = b = 0
        while True:
            v = ord(s[i]) - 63; i += 1; r |= (v & 31) << b; b += 5
            if v < 32:
                return ~(r >> 1) if r & 1 else r >> 1
    while i < len(s):
        y += n(); x += n(); out.append((x / 100, y / 100))
    return out


def run(cc, rows, cells, country=None, max_=None):
    with tempfile.TemporaryDirectory() as d:
        J = lambda f, l: open(f'{d}/{f}', 'w', encoding='utf-8').write('\n'.join(json.dumps(x) for x in l))
        J(f'mun-{cc}.ndjson', [{'cc': cc, 'k': k, 'n': n, 'r': r, 'g': mapping(g)} for k, n, r, g in rows])
        if country:
            J(f'pais-{cc}.ndjson', [{'cc': c, 'k': 'country', 'c': cl, 'n': n, 'g': mapping(g)} for c, cl, n, g in country])
        json.dump([[round(x / .05 - .5), round(y / .05 - .5), n] for x, y, n in cells], open(f'{d}/densidad.json', 'w'))
        code = f"import sys; sys.argv = ['zonas.py', '{cc}', 'País', '{d}/mun-{cc}.ndjson', '{d}/densidad.json', '{d}']; src = open('{HERE}/zonas.py').read()" + (f".replace('MAX = 560_000', 'MAX = {max_}')" if max_ else '') + f"; exec(compile(src, '{HERE}/zonas.py', 'exec'), {{'__name__': '__main__', '__file__': '{HERE}/zonas.py'}})"
        p = subprocess.run([sys.executable, '-c', code], capture_output=True, text=True)
        if p.returncode:
            raise AssertionError(p.stderr[-1500:])
        z = json.load(open(f'{d}/zonas.json'))['zonas']; cut = {e['output'][:-8]: e['multipolygon'] for e in json.load(open(f'{d}/osmium.json'))['extracts']}
        return z, {i: shape({'type': 'MultiPolygon', 'coordinates': m}) for i, m in cut.items()}, p.stdout


def grid(x0, y0, x1, y1, n):
    xs = [round(x0 + .025 + i * .05, 3) for i in range(int(round((x1 - x0) / .05)))]; ys = [round(y0 + .025 + i * .05, 3) for i in range(int(round((y1 - y0) / .05)))]
    return [(x, y, n) for x in xs for y in ys]


class Zonas(unittest.TestCase):
    def test_ciudad_autonoma_y_lo_de_fuera(self):
        """Dos provincias, una ciudad autónoma que no es provincia, un islote sin división y calles del país vecino."""
        a, b, city = box(0, 40, 1, 41), box(1, 40, 2, 41), box(-5.4, 35.85, -5.25, 35.95)
        rows = [('region', 'Norte', 'N', box(0, 40, 2, 41)), ('region', 'Ceuta', 'CE', city), ('county', 'Primera', 'N', a), ('county', 'Segunda', 'N', b)]
        cells = grid(0, 40, 2, 41, 100) + grid(-5.4, 35.85, -5.25, 35.95, 90) + [(2.225, 40.525, 30)] + grid(0, 41, 1, 41.2, 50)
        country = [('ES', 'land', 'España', box(0, 40, 2, 41).union(city)), ('ES', 'maritime', 'España', box(1.9, 39.8, 2.5, 41).union(box(-5.6, 35.8, -5.2, 36)))]
        z, cut, said = run('ES', rows, cells, country, max_=45000)
        self.assertEqual(sorted(x['nombre'] for x in z), ['Ceuta', 'Primera', 'Segunda'], said)
        self.assertTrue(cut['es-ceuta'].contains(Point(-5.316, 35.889))); self.assertTrue(cut['es-segunda'].contains(Point(2.225, 40.525)), 'el islote va con la provincia más cercana')
        self.assertFalse(cut['es-primera'].contains(Point(0.5, 41.15)), 'las calles del vecino no son del país')
        two = next(x for x in z if x['nombre'] == 'Segunda'); self.assertGreaterEqual(len(two['contorno']), 2, 'el contorno recoge el islote')

    def test_archipielago_con_una_sola_division(self):
        """Como Maldivas: solo consta un atolón, y la capital está en otro."""
        far = box(73.08, -0.7, 73.2, -0.55); male = box(73.49, 4.16, 73.53, 4.19)
        z, cut, said = run('MV', [('region', 'Addu', '', far)], grid(73.05, -0.7, 73.2, -0.55, 40) + [(73.525, 4.175, 900)], [('MV', 'maritime', 'Maldivas', box(72, -1, 74, 8))])
        self.assertEqual(len(z), 1); self.assertTrue(cut['mv-pais'].contains(Point(73.509, 4.175)), said); self.assertLess(z[0]['bbox'][1], -0.6); self.assertGreater(z[0]['bbox'][3], 4.1)
        self.assertTrue(any(shape({'type': 'Polygon', 'coordinates': [dec(p)]}).contains(Point(73.509, 4.175)) for p in z[0]['contorno']), 'el contorno recoge la capital')
        self.assertTrue(male.within(cut['mv-pais']))

    def test_isla_lejana_y_territorio_con_codigo_propio(self):
        main = box(10, 60, 11, 61); own = [('FI', 'land', 'Finlandia', main), ('AX', 'land', 'Åland', box(5, 60, 5.3, 60.2)), ('FI', 'maritime', 'Finlandia', box(3, 57, 12, 62))]
        rows = [('region', 'Oeste', '1', box(10, 60, 10.5, 61)), ('region', 'Este', '2', box(10.5, 60, 11, 61))]
        z, cut, said = run('FI', rows, grid(10, 60, 11, 61, 100) + grid(5, 60, 5.3, 60.2, 50) + [(4.025, 58.025, 2)], own, max_=45000)
        self.assertEqual(sorted(x['nombre'] for x in z), ['Este', 'Oeste', 'Åland'], said)

    def test_sin_contorno_del_pais(self):
        """Sin saber dónde acaba el país no se añade nada: se reparte como hasta ahora."""
        z, cut, said = run('ES', [('county', 'Primera', '', box(0, 40, 1, 41)), ('county', 'Segunda', '', box(1, 40, 2, 41))], grid(0, 40, 2, 41, 100) + [(5.025, 40.025, 500)], max_=45000)
        self.assertEqual(len(z), 2); self.assertIn('sin el contorno', said)


if __name__ == '__main__':
    unittest.main()
