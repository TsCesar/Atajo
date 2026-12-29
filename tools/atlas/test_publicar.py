"""Pruebas de publicar.py con una Release simulada en memoria: python3 -m unittest tools/atlas/test_publicar.py"""
import json, os, subprocess, sys, tempfile, types, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publicar as P

class Release:
    """Las dos Releases: `f` es la de los paquetes y `aux`, la del estado."""
    def __init__(self): self.f, self.aux, self.t, self.falla, self.corte, self.creada = {}, {}, {}, 0, 0, 0
    def __call__(self, *a, **k):
        r = types.SimpleNamespace(returncode=0, stdout='', stderr='')
        if self.corte: self.corte -= 1; r.returncode = 1; r.stderr = 'HTTP 502: Bad Gateway'; return r
        if a[:2] == ('release', 'create'): self.creada += 1
        q = self.aux if a[2] == 'lugares-estado' else self.f
        if a[:2] == ('release', 'upload'):
            for f in a[3:]:
                if not f.startswith('--'): q[os.path.basename(f)] = open(f, 'rb').read(); self.t.setdefault(os.path.basename(f), '2099')
        elif a[:2] == ('release', 'download'):
            p = a[a.index('-p') + 1]
            if self.falla and p == 'lugares.json': self.falla -= 1; r.returncode = 1; return r
            l = [n for n in q if n == p or ('*' in p and n.startswith(p.split('*')[0]) and n.endswith(p.split('*')[1]))]
            if not l: r.returncode = 1
            elif '-O' in a: r.stdout = q[l[0]].decode()
            else:
                for n in l: open(os.path.join(a[a.index('-D') + 1], n), 'wb').write(q[n])
        elif a[:2] == ('release', 'view'): r.stdout = json.dumps({'assets': [{'name': n, 'size': len(b), 'createdAt': self.t[n]} for n, b in q.items()]})
        elif a[:2] == ('release', 'delete-asset'): q.pop(a[3], None)
        return r

def tanda(cc, contenido, version='2026-12-23'):
    d = tempfile.mkdtemp(); n = f'lugares-{cc.lower()}-{version}.atl'; b = contenido.encode(); open(f'{d}/{n}', 'wb').write(b)
    import hashlib
    json.dump({'cc': cc, 'fichero': n, 'version': version, 'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'lugares': len(b), 'datos': {}}, open(f'{d}/informe-{cc.lower()}.json', 'w')); return d

class Prueba(unittest.TestCase):
    def setUp(self):
        self.r = Release(); P.gh = self.r; self.preguntas = []; P.pregunta = lambda f: self.preguntas.append(f) or 0; P.time.sleep = lambda s: None; self.cwd = os.getcwd(); os.chdir(tempfile.mkdtemp())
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

    def test_en_lugares_solo_van_los_paquetes_y_el_puntero(self):
        for cc in ('ES', 'FR'): d = tanda(cc, cc); open(f'{d}/estado-{cc.lower()}.ndjson.gz', 'w').write('x'); self.orden('subir', d)
        self.orden('puntero', tempfile.mkdtemp())
        self.assertEqual(sorted((n.split('-')[0], n[-4:]) for n in self.r.f), [('lugares', '.atl'), ('lugares', '.atl'), ('lugares', '.idx'), ('lugares', '.idx'), ('lugares.json', 'json')])
        self.assertEqual(sorted(self.r.aux), ['estado-es.ndjson.gz', 'estado-fr.ndjson.gz', 'informe-es.json', 'informe-fr.json'])
    def test_cada_paquete_lleva_su_indice_de_trozos_y_se_retiran_juntos(self):
        for v in ('uno', 'dos', 'tres'): d = tanda('ES', v * 20000); self.orden('subir', d); self.r.t = {n: '2026-01-01' for n in self.r.t}; self.orden('puntero', d)
        p = self.puntero()['ES']; self.assertEqual(p['x'], len(self.r.f[p['f'] + '.idx']))
        # El de la versión anterior se queda sin índice: con él se pasaría del millar de ficheros que admite una Release
        self.assertNotIn('x', p['antes']); self.assertEqual([n for n in self.r.f if n.endswith('.idx')], [p['f'] + '.idx']); self.assertEqual({n for n in self.r.f if n.endswith('.atl')}, {p['f'], p['antes']['f']})
    def test_solo_lo_que_cambia(self):
        """El entero no se vuelve a subir: el puntero lo conserva y le añade el fichero de los cambios. Cada semana se retira el de hace dos."""
        d = tanda('ES', 'entero' * 9000, '2026-12-28'); self.orden('subir', d); self.orden('puntero', d); base = self.puntero()['ES']; i = json.load(open(f'{d}/informe-es.json'))
        def cambios(texto, v):
            d = tempfile.mkdtemp(); b = texto.encode(); n = f'mas-es-{v}.atl'; open(f'{d}/{n}', 'wb').write(b); import hashlib
            json.dump({**i, 'version': v, 'lugares': 7, 'mas': {'fichero': n, 'bytes': len(b), 'sha256': hashlib.sha256(b).hexdigest(), 'nuevos': 1, 'cambiados': 2, 'fuera': 0}}, open(f'{d}/informe-es.json', 'w')); return d
        vistos = []
        for t, v in (('uno', '2027-01-04'), ('dos', '2027-01-11'), ('tres', '2027-01-18')):
            self.r.t = {n: '2026-01-01' for n in self.r.t}; d = cambios(t, v); self.orden('subir', d); self.orden('puntero', d); p = self.puntero()['ES']; vistos.append(p['mas']['f'])
            self.assertEqual([p[k] for k in ('f', 'size', 'sha256', 'x')], [base[k] for k in ('f', 'size', 'sha256', 'x')]); self.assertEqual((p['v'], p['n']), (v, 7)); self.assertEqual(self.r.f[p['mas']['f']], t.encode()); self.assertIn(p['mas']['sha256'][:6], p['mas']['f'])
        self.assertEqual(p['antes']['mas']['f'], vistos[1]); self.assertEqual(sorted(n for n in self.r.f if n != 'lugares.json'), sorted([base['f'], base['f'] + '.idx', *vistos[1:]]))
        self.orden('revertir', 'ES'); p = self.puntero()['ES']; self.assertEqual((p['v'], p['mas']['f']), ('2027-01-11', vistos[1]))
        # Cuando vuelve a salir entero, ya no hay cambios encima; volver atrás los recupera
        d = tanda('ES', 'otro' * 9000, '2027-02-01'); self.orden('subir', d); self.orden('puntero', d); p = self.puntero()['ES']; self.assertNotIn('mas', p); self.assertEqual(p['antes']['mas']['f'], vistos[1])
        self.assertIn(base['f'], self.r.f); self.orden('revertir', 'ES'); self.assertEqual(self.puntero()['ES']['f'], base['f']); self.assertEqual(self.puntero()['ES']['mas']['f'], vistos[1]); self.assertNotIn('mas', self.puntero()['ES']['antes'])
    def test_lo_que_ocupa_el_principio_va_en_el_puntero(self):
        """Con ello la app pide el directorio de una vez. De los publicados antes se averigua una sola vez, y si no se puede no pasa nada."""
        b = b'ATLS\x01\0\0\0' + (5000).to_bytes(4, 'little') + b'x' * 9000; d = tanda('ES', b.decode('latin1').encode().decode())
        n = f"{d}/{json.load(open(f'{d}/informe-es.json'))['fichero']}"; open(n, 'wb').write(b); i = json.load(open(f'{d}/informe-es.json')); i['bytes'] = len(b); json.dump(i, open(f'{d}/informe-es.json', 'w'))
        self.orden('subir', d); self.orden('puntero', d); self.assertEqual(self.puntero()['ES']['h'], 5012); self.assertEqual(self.preguntas, [])
        self.orden('subir', tanda('FR', 'viejo')); self.orden('puntero', tempfile.mkdtemp()); self.assertNotIn('h', self.puntero()['FR']); self.assertEqual(len(self.preguntas), 1)
        P.pregunta = lambda f: 777; self.orden('puntero', tempfile.mkdtemp()); self.assertEqual(self.puntero()['FR']['h'], 777); P.pregunta = lambda f: 1 / 0; self.orden('puntero', tempfile.mkdtemp()); self.assertEqual((self.puntero()['FR']['h'], self.puntero()['ES']['h']), (777, 5012))
    def test_si_falta_el_fichero_de_los_cambios_no_entra(self):
        d = tanda('ES', 'uno'); self.orden('subir', d); f = 'informe-es.json'; i = json.loads(self.r.aux[f]); i['version'] = '2027-01-04'; i['mas'] = {'fichero': 'mas-es-x.atl', 'bytes': 3, 'sha256': 'a' * 64}
        self.orden('puntero', tempfile.mkdtemp()); v = self.puntero()['ES']['v']; self.r.aux[f] = json.dumps(i).encode(); self.orden('puntero', tempfile.mkdtemp()); self.assertEqual(self.puntero()['ES']['v'], v)
    def test_lo_publicado_por_la_rc3_sigue_valiendo_y_se_retira_cuando_ya_esta_en_su_sitio(self):
        d = tanda('ES', 'vieja', '2026-12-24'); self.orden('subir', d); self.r.f.update(self.r.aux); self.r.aux.clear()
        self.orden('puntero', tempfile.mkdtemp()); self.assertEqual(self.puntero()['ES']['v'], '2026-12-24')
        self.orden('subir', tanda('ES', 'nueva', '2026-12-28')); self.r.t = {n: '2026-01-01' for n in self.r.t}
        self.orden('puntero', tempfile.mkdtemp()); self.assertEqual(self.puntero()['ES']['v'], '2026-12-28')
        self.assertNotIn('informe-es.json', self.r.f); self.assertIn('informe-es.json', self.r.aux)

if __name__ == '__main__': unittest.main()
