"""Consultas a Wikidata con un servicio imitado: lo que está en Marte o en la Luna no es de la Tierra. python3 -m unittest tools/atlas/test_wikidata.py"""
import json, os, sys, tempfile, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wikidata

E, G = 'http://www.wikidata.org/entity/', '^^<http://www.opengis.net/ont/geosparql#wktLiteral>'
SITIOS = {  # entidad: enlaces, posición tal como la da el servicio, país y nombre en español
    'Q243': (200, f'"Point(2.2945 48.8584)"{G}', 'Q142', 'Torre Eiffel'),
    'Q520': (88, f'"<{E}Q111> Point(226.2 18.65)"{G}', '', 'Monte Olimpo'),
    'Q500746': (13, f'"<{E}Q405> Point(-0.92 40.72)"{G}', '', 'Mons Piton'),
    'Q80344': (90, f'"POINT(22.350000 40.083333)"{G}', 'Q41', 'Olimpo'),
}


def ask(q, tries=9):
    w = lambda i: f'<{E}{i}>'
    if 'wdt:P297' in q:
        yield from ([w('Q142'), '"Francia"@es'], [w('Q41'), '"Grecia"@es'])
    elif '?root' in q:
        yield from ([w(i), w(wikidata.CLASSES[0][0])] for i in SITIOS)
    elif 'SELECT ?i ?l ?c ?p' in q and 'P1435' not in q:
        yield from ([w(i), f'"{l}"^^<int>', c, w(p) if p else ''] for i, (l, c, p, _) in SITIOS.items())
    elif 'rdfs:label' in q and '"es"' in q and 'P238' not in q and 'P1435' not in q:
        yield from ([w(i), f'"{n}"@es'] for i, (_, _, _, n) in SITIOS.items())


class Wikidata(unittest.TestCase):
    def test_posicion(self):
        self.assertEqual(wikidata.point(SITIOS['Q243'][1]), (2.2945, 48.8584, True))
        self.assertEqual(wikidata.point(SITIOS['Q80344'][1]), (22.35, 40.08333, True))
        self.assertFalse(wikidata.point(SITIOS['Q500746'][1])[2], 'cae en Teruel, pero es de la Luna')
        self.assertFalse(wikidata.point('"Point(226.2 18.65)"')[2], 'en la Tierra no hay longitudes de más de 180 grados')
        self.assertIsNone(wikidata.point('"desconocido"'))

    def test_mundo(self):
        real, wikidata.ask = wikidata.ask, ask
        try:
            with tempfile.TemporaryDirectory() as d:
                wikidata.world(d)
                l = [json.loads(x) for x in open(f'{d}/wd-ZZ.ndjson', encoding='utf-8')]
                self.assertEqual({r['n']: r['t'] for r in l}, {'Torre Eiffel': 'Francia', 'Olimpo': 'Grecia'})
                f = json.load(open(f'{d}/fuera-ZZ.json', encoding='utf-8'))
                self.assertEqual({r['q']: r['n'] for r in f}, {'Q520': ['Monte Olimpo'], 'Q500746': ['Mons Piton']})
        finally:
            wikidata.ask = real


if __name__ == '__main__':
    unittest.main()
