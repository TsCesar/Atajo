import json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from direcciones import NORMA, partes, situar


class Direcciones(unittest.TestCase):
    def test_partes(self):
        for d, v in [('C/ Santa Justa, Nº 21', ('C/ Santa Justa', 21)), ('Calle HOSPITAL 1 1', ('Calle HOSPITAL', 1)), ('Plaza de España, S/N', ('Plaza de España', None)), ('Calle 25 de Mayo 7', ('Calle 25 de Mayo', 7)), ('Carrer Major 14, baixos', ('Carrer Major', 14)),
                     ('Ctra. de Logroño Km. 1,500', ('Ctra. de Logroño', None)), ('Avda. 1º de Mayo', ('Avda. 1º de Mayo', None)), ('Finca el Pradillo', ('Finca el Pradillo', None)), ('', (None, None)), ('Calle Mayor nº3', ('Calle Mayor', 3))]:
            self.assertEqual(partes(d), v, d)

    def test_situar(self):
        import duckdb
        con = duckdb.connect(); d = tempfile.mkdtemp(); q = f'{d}/d.parquet'
        l = [('CALLE SANTA JUSTA', '21', '24848', -5.4001, 42.7301), ('CALLE SANTA JUSTA', '1', '24848', -5.4012, 42.7304), ('CALLE MAYOR', '3', '24848', -5.4051, 42.7311), ('CALLE MAYOR', '3', '24850', -5.3, 42.8), ('CALLE LARGA', '1', '24848', -5.40, 42.73), ('CALLE LARGA', '900', '24848', -5.36, 42.76)]
        con.execute('CREATE TABLE d (street VARCHAR, number VARCHAR, postcode VARCHAR, x DOUBLE, y DOUBLE)'); con.executemany('INSERT INTO d VALUES (?, ?, ?, ?, ?)', l)
        con.execute(f"COPY (SELECT street, number, postcode, 'ES' AS country, {{'xmin': x, 'ymin': y}} AS bbox FROM d) TO '{q}' (FORMAT parquet)")
        f = f'{d}/of.ndjson'
        regs = [{'id': 'a', 'name': 'Bar Acari', 'addr': 'C/ Santa Justa, 21', 'pc': '24848'}, {'id': 'b', 'name': 'Bar B', 'addr': 'Mayor, 3', 'pc': '24848'}, {'id': 'c', 'name': 'Bar C', 'addr': 'C/ Santa Justa, 25', 'pc': '24848'}, {'id': 'd', 'name': 'Bar D', 'addr': 'Calle Larga S/N', 'pc': '24848'},
                {'id': 'e', 'name': 'Bar E', 'addr': 'Calle Inventada 2', 'pc': '24848'}, {'id': 'f', 'name': 'Bar F', 'addr': 'Mayor, 3', 'pc': '24848', 'at': [1, 2]}, {'id': 'g', 'name': 'Bar G', 'addr': 'Mayor, 3'}]
        open(f, 'w').write('\n'.join(json.dumps(x) for x in regs)); n = situar(f, 'ES', f"read_parquet('{q}')")
        r = {x['id']: x.get('cerca') for x in map(json.loads, open(f))}
        self.assertEqual(r['a'], {'at': [-5.4001, 42.7301], 'p': 'portal'}); self.assertEqual(r['b'], {'at': [-5.4051, 42.7311], 'p': 'portal'}, 'la de su código postal, y no la de otro pueblo')
        self.assertEqual(r['c'], {'at': [-5.4001, 42.7301], 'p': 'calle'}, 'el número más cercano de la calle')
        self.assertIsNone(r['d'], 'una calle de tres kilómetros sin número no sitúa nada'); self.assertIsNone(r['e']); self.assertIsNone(r['f']); self.assertIsNone(r['g'])
        self.assertEqual((n['portal'], n['calle'], n['larga']), (2, 1, 1))


if __name__ == '__main__':
    unittest.main()
