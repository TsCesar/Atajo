"""Pruebas de palabras.py con Releases simuladas en memoria: python3 -m unittest tools/atlas/test_palabras.py"""
import datetime, json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import palabras as W, publicar as P
from test_publicar import Release, tanda


class Prueba(unittest.TestCase):
    def setUp(self):
        self.r = Release(); P.gh = self.r; P.time.sleep = lambda s: None; self.cwd = os.getcwd(); os.chdir(tempfile.mkdtemp()); self.hechas, self.dia = [], datetime.datetime(2026, 12, 28, tzinfo=datetime.timezone.utc)
        W.hoy = lambda: self.dia
        def nodo(guion, *a, memoria=0):
            self.hechas.append((guion, os.path.basename(a[0]) if guion == 'palabras.ts' else ''))
            open(a[1], 'wb').write(b'lista' if guion == 'palabras.ts' else ('indice' + '+'.join(sorted(os.listdir(a[0]))) + str(self.dia)).encode()); return 0
        self.nodo = W.nodo; W.nodo = nodo
        for cc in ('ES', 'FR', 'PT'): self.publica(tanda(cc, cc * 3))
    def tearDown(self): os.chdir(self.cwd); W.nodo = self.nodo
    def publica(self, d): sys.argv = ['publicar.py', 'subir', d]; P.main(); sys.argv = ['publicar.py', 'puntero', d]; P.main()
    def orden(self, *a): sys.argv = ['palabras.py', *a]; self.hechas.clear(); W.main()
    def puntero(self): return json.loads(self.r.f['lugares.json'])

    def test_primera_vez_hace_todas_y_publica_el_indice(self):
        self.orden(); p = self.puntero()
        self.assertEqual(sorted(k for k in self.r.aux if k.endswith('.gz') and k.startswith('palabras-')), ['palabras-es.gz', 'palabras-fr.gz', 'palabras-pt.gz'])
        self.assertIn(p['palabras']['f'], self.r.f); self.assertEqual(p['palabras']['paises'], 3); self.assertEqual(set(p['paises']), {'ES', 'FR', 'PT'})
    def test_solo_rehace_lo_que_cambia_y_el_indice_una_vez_por_semana(self):
        self.orden(); f = self.puntero()['palabras']['f']; self.orden(); self.assertEqual(self.hechas, [])
        self.publica(tanda('FR', 'otra cosa', '2026-12-29')); self.dia += datetime.timedelta(days=1); self.orden()
        self.assertEqual([h[0] for h in self.hechas], ['palabras.ts']); self.assertEqual(self.puntero()['palabras']['f'], f, 'el puntero de lugares conserva el índice')
        self.dia += datetime.timedelta(days=6); self.orden(); p = self.puntero()['palabras']['f']
        self.assertNotEqual(p, f); self.assertIn(f, self.r.f, 'el anterior se queda para quien tenga el puntero viejo')
        self.dia += datetime.timedelta(days=7); self.orden(); self.assertNotIn(f, self.r.f); self.assertIn(p, self.r.f)
    def test_un_pais_nuevo_entra_sin_esperar_a_la_semana(self):
        self.orden(); self.publica(tanda('IT', 'ciao')); self.dia += datetime.timedelta(days=1); self.orden(); self.assertEqual(self.puntero()['palabras']['paises'], 4)
    def test_un_pais_que_falla_no_estropea_los_demas_ni_se_da_por_hecho(self):
        bueno = W.nodo; W.nodo = lambda g, *a, **k: 1 if 'lugares-pt' in a[0] else bueno(g, *a, **k)
        with self.assertRaises(SystemExit): self.orden()  # dos de tres no llegan para un índice mundial
        self.assertNotIn('palabras', self.puntero()); W.nodo = bueno; self.orden(); self.assertEqual([h[1][:10] for h in self.hechas if h[0] == 'palabras.ts'], ['lugares-pt']); self.assertEqual(self.puntero()['palabras']['paises'], 3)


if __name__ == '__main__':
    unittest.main()
