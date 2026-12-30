"""Turno de los mapas, comprobaciones antes de anunciarlos y limpieza de lo que ya no se usa. python3 -m unittest tools/mundo/test_turno.py"""
import datetime, os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publicar as P, turno as T

D = datetime.date.fromisoformat
HOY = D('2027-03-15')


def pais(cc, dias, mb=100, z=1, k='Europa', **o):
    return {'cc': cc, 'n': cc, 'k': k, 'v': str(HOY - datetime.timedelta(days=dias)), 't': mb * 1e6, 'z': z, 'f': f'zonas-{cc.lower()}-270101.json', **o}


class Turno(unittest.TestCase):
    def test_solo_los_que_se_han_pasado_de_su_plazo_y_primero_el_mas_atrasado(self):
        cat = {'paises': [pais('FR', 50), pais('DE', 44), pais('ES', 25), pais('PT', 20), pais('IT', 80)]}
        self.assertEqual(T.mapas(cat, {}, HOY, ['ES', 'PT']), ['IT', 'ES', 'FR'])

    def test_uno_enorme_va_solo_y_los_demas_hasta_el_peso_del_dia(self):
        cat = {'paises': [pais('US', 90, 19500), pais('FR', 60, 6000), pais('AD', 50, 5)]}
        self.assertEqual(T.mapas(cat, {}, HOY), ['US'])
        cat['paises'][0]['v'] = str(HOY); self.assertEqual(T.mapas(cat, {}, HOY), ['FR'])
        cat['paises'][1]['v'] = str(HOY); self.assertEqual(T.mapas(cat, {}, HOY), ['AD'])

    def test_los_que_llevan_mucho_fallando_no_se_quedan_con_todo(self):
        cat = {'paises': [pais(c, 200 + i) for i, c in enumerate(['BO', 'BR', 'CL', 'CO'])] + [pais('PE', 46), pais('PY', 47)]}
        self.assertEqual(T.mapas(cat, {}, HOY), ['CO', 'CL', 'PY', 'PE', 'BR', 'BO'])

    def test_donde_no_cabe_se_espera(self):
        cat = {'paises': [pais('DE', 60, 100, 67, red=True), pais('AD', 50)]}; lleno = {'mapas-europa': {str(i): '2027-01-01' for i in range(930)}}
        self.assertEqual(T.mapas(cat, lleno, HOY), ['AD'])

    def test_en_dos_meses_se_rehace_todo_y_ningun_dia_se_pasa(self):
        ps = [pais(f'{a}{b}', (i * 7) % 40, 300 if i % 9 else 3000) for i, (a, b) in enumerate((a, b) for a in 'ABCDEFGHIJKLMNO' for b in 'ABCDEFGHIJKLMNOP')][:239]; cat = {'paises': ps}
        for n in range(75):
            hoy = HOY + datetime.timedelta(days=n); l = T.mapas(cat, {}, hoy)
            self.assertLessEqual(len(l), T.CUANTOS)
            for p in ps:
                if p['cc'] in l: p['v'] = str(hoy)
        self.assertLessEqual(max((hoy - D(p['v'])).days for p in ps), 60)

    def test_redes_camiones_y_palabras_por_su_edad(self):
        self.assertTrue(T.redes({'redes': [{'v': '2027-02-01'}, {'v': '2027-03-10'}]}, HOY)); self.assertFalse(T.redes({'redes': [{'v': '2027-03-10'}]}, HOY)); self.assertFalse(T.redes({}, HOY))
        f = lambda s: {'mapas': {'camion-calendario-registro.txt': s}}
        self.assertFalse(T.camiones(f('2027-03-01T04:00:00Z'), HOY)); self.assertTrue(T.camiones(f('2027-02-10T04:00:00Z'), HOY)); self.assertTrue(T.camiones(f('2027-01-10T04:00:00Z'), D('2027-01-17'))); self.assertTrue(T.camiones({}, HOY))
        self.assertTrue(T.palabras({'palabras': {'v': '2027-01-01'}}, HOY)); self.assertFalse(T.palabras({'palabras': {'v': '2027-03-01'}}, HOY)); self.assertFalse(T.palabras({}, HOY))


class Publicar(unittest.TestCase):
    def test_lo_que_encoge_o_retrocede_no_se_anuncia(self):
        v = {'v': '2027-01-01', 't': 1000, 'z': 10}
        self.assertEqual(P.revisa({'v': '2027-02-01', 't': 950, 'z': 9}, v), ''); self.assertEqual(P.revisa({'v': '2027-02-01', 't': 5, 'z': 1}, None), '')
        self.assertIn('MB', P.revisa({'v': '2027-02-01', 't': 600, 'z': 10}, v)); self.assertIn('zonas', P.revisa({'v': '2027-02-01', 't': 990, 'z': 5}, v)); self.assertIn('publicados', P.revisa({'v': '2026-12-01', 't': 1000, 'z': 10}, v))

    def test_a_medio_subir_tampoco(self):
        f = {'zonas': [{'f': 'a.atz', 'files': {'map': [0, 100, 'x'], 'red': [100, 50, 'y']}}]}; n = {'v': '2027-02-01', 't': 150, 'z': 1}
        self.assertEqual(P.revisa(n, None, f, {'a.atz': 150}), ''); self.assertIn('entero', P.revisa(n, None, f, {'a.atz': 120})); self.assertIn('entero', P.revisa(n, None, f, {}))

    def test_se_limpia_solo_lo_generado_que_ya_no_usa_nadie(self):
        hoy = datetime.datetime(2027, 3, 15, tzinfo=datetime.timezone.utc); a = lambda n, d: {'name': n, 'created': f'2027-03-{d:02}T00:00:00Z', 'size': 1, 'id': 1}
        l = [a('es-leon-261222.atz', 1), a('es-leon-270301.atz', 1), a('es-soria-261222.atz', 14), a('zonas-es-261222.json', 1), a('camion-es-2026-12-22.atl', 1), a('camion-calendario-es-2027.json', 1), a('mapas.json', 1), a('LEEME.txt', 1)]
        self.assertEqual([x['name'] for x in P.sobran(l, {'es-leon-270301.atz', 'mapas.json'}, hoy)], ['es-leon-261222.atz', 'zonas-es-261222.json', 'camion-es-2026-12-22.atl'])

    def test_la_generacion_retirada_hace_poco_sigue_en_uso(self):
        hoy = datetime.datetime(2027, 3, 15, tzinfo=datetime.timezone.utc); fichas = {'n.json': {'zonas': [{'f': 'n.atz'}]}, 'v.json': {'zonas': [{'f': 'v.atz'}], 'red': {'f': 'v-red.atz'}}, 'x.json': {'zonas': [{'f': 'x.atz'}]}}
        c = {'paises': [{'cc': 'ES', 'f': 'n.json', 'camion': {'f': 'c.atl'}}], 'redes': [{'f': 'red.atz'}]}
        h = {'ES': [{'cc': 'ES', 'f': 'v.json', 'hasta': '2027-03-10'}, {'cc': 'ES', 'f': 'x.json', 'hasta': '2027-02-01'}]}; u = P.usados(c, h, lambda p: fichas.get(p['f']), hoy)
        self.assertTrue({'n.atz', 'v.atz', 'v-red.atz', 'c.atl', 'red.atz', 'red-es.osm.pbf', 'n.json', 'v.json'} <= u); self.assertNotIn('x.atz', u)
        with self.assertRaises(SystemExit): P.usados({'paises': [{'cc': 'FR', 'f': 'nada.json'}]}, {}, lambda p: None, hoy)


if __name__ == '__main__':
    unittest.main()
