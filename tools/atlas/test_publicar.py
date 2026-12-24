"""Pruebas de publicar.py con una Release simulada en memoria: python3 -m unittest tools/atlas/test_publicar.py"""
import json, os, subprocess, sys, tempfile, types, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publicar as P

class Release:
    def __init__(self): self.f, self.t, self.falla, self.corte, self.creada = {}, {}, 0, 0, 0
    def __call__(self, *a, **k):
        r = types.SimpleNamespace(returncode=0, stdout='', stderr='')
        if self.corte: self.corte -= 1; r.returncode = 1; r.stderr = 'HTTP 502: Bad Gateway'; return r
        if a[:2] == ('release', 'create'): self.creada += 1
        if a[:2] == ('release', 'upload'):
            for f in a[3:]:
                if not f.startswith('--'): self.f[os.path.basename(f)] = open(f, 'rb').read(); self.t.setdefault(os.path.basename(f), '2099')
        elif a[:2] == ('release', 'download'):
            p = a[a.index('-p') + 1]
            if self.falla and p == 'lugares.json': self.falla -= 1; r.returncode = 1; return r
            l = [n for n in self.f if n == p or ('*' in p and n.startswith(p.split('*')[0]) and n.endswith(p.split('*')[1]))]
            if not l: r.returncode = 1
            elif '-O' in a: r.stdout = self.f[l[0]].decode()
            else:
                for n in l: open(os.path.join(a[a.index('-D') + 1], n), 'wb').write(self.f[n])
        elif a[:2] == ('release', 'view'): r.stdout = json.dumps({'assets': [{'name': n, 'size': len(b), 'createdAt': self.t[n]} for n, b in self.f.items()]})
        elif a[:2] == ('release', 'delete-asset'): self.f.pop(a[3], None)
        return r

def tanda(cc, contenido, version='2026-12-23'):
    d = tempfile.mkdtemp(); n = f'lugares-{cc.lower()}-{version}.atl'; b = contenido.encode(); open(f'{d}/{n}', 'wb').write(b)
    import hashlib
    json.dump({'cc': cc, 'fichero': n, 'version': version, 'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'lugares': len(b), 'datos': {}}, open(f'{d}/informe-{cc.lower()}.json', 'w')); return d

class Prueba(unittest.TestCase):
    def setUp(self):
        self.r = Release(); P.gh = self.r; P.time.sleep = lambda s: None; self.cwd = os.getcwd(); os.chdir(tempfile.mkdtemp())
    def tearDown(self): os.chdir(self.cwd)
    def orden(self, *a): sys.argv = ['publicar.py', *a]; P.main()
    def puntero(self): return json.loads(self.r.f['lugares.json'])['paises']

    def test_dos_tandas_a_la_vez_no_se_borran(self):
        a, b = tanda('ES', 'uno'), tanda('FR', 'dos')
        self.orden('subir', a); self.orden('subir', b); self.orden('puntero', a)
        self.assertEqual(set(self.puntero()), {'ES', 'FR'})
    def test_puntero_ilegible_un_momento_no_pierde_paises(self):
        for cc in ('ES', 'FR', 'PT'): self.orden('subir', tanda(cc, cc * 3))
        self.orden('puntero', tempfile.mkdtemp()); self.r.falla = 99
        d = tanda('IT', 'x'); self.orden('subir', d)
        with self.assertRaises(SystemExit): self.orden('puntero', d)
        self.r.falla = 0; self.orden('puntero', d); self.assertEqual(set(self.puntero()), {'ES', 'FR', 'PT', 'IT'})
    def test_dos_generaciones_del_mismo_dia_tienen_nombres_distintos_y_se_puede_volver(self):
        a = tanda('ES', 'primera'); self.orden('subir', a); self.orden('puntero', a); f1 = self.puntero()['ES']['f']
        b = tanda('ES', 'segunda'); self.orden('subir', b); self.orden('puntero', b); p = self.puntero()['ES']
        self.assertNotEqual(p['f'], f1); self.assertEqual(p['antes']['f'], f1); self.assertIn(f1, self.r.f)
        self.orden('revertir', 'ES'); self.assertEqual(self.puntero()['ES']['f'], f1)
    def test_un_corte_de_github_no_pierde_lo_construido(self):
        d = tanda('ES', 'uno'); self.r.corte = 3; self.orden('subir', d); self.r.corte = 2; self.orden('puntero', d)
        self.assertEqual(set(self.puntero()), {'ES'}); self.assertEqual(self.r.creada, 0, 'no se intenta crear lo que ya existe')
    def test_media_letra_suelta_en_un_ejemplo_no_impide_publicar(self):
        d = tanda('BO', 'uno'); f = f'{d}/informe-bo.json'; i = json.load(open(f)); i['muestra'] = 'Pizzer\ud835'; json.dump(i, open(f, 'w'))
        self.orden('subir', d); self.orden('puntero', d); self.assertEqual(set(self.puntero()), {'BO'})
    def test_un_informe_sin_su_paquete_no_entra(self):
        d = tanda('ES', 'uno'); self.orden('subir', d); self.r.f = {n: b for n, b in self.r.f.items() if not n.endswith('.atl')}
        self.orden('puntero', tempfile.mkdtemp()); self.assertEqual(self.puntero(), {})

if __name__ == '__main__': unittest.main()
