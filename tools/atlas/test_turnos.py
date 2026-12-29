"""Pruebas del reparto de los países entre los días: python3 -m unittest tools/atlas/test_turnos.py"""
import datetime, os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from turnos import de_la_semana, turno

D = datetime.date
def paises(n, fecha='2026-12-24', mb=50): return {f'{chr(65 + i // 26)}{chr(65 + i % 26)}': {'v': fecha, 'size': mb * 1e6} for i in range(n)}


class Prueba(unittest.TestCase):
    def test_los_de_la_semana_solo_los_lunes(self):
        p = {'ES': {'v': '2026-12-29g', 'size': 3e8}, 'PT': {'v': '2026-12-29', 'size': 4e7}}
        self.assertEqual(turno(p, D(2027, 1, 4), ['ES', 'PT']), ['ES', 'PT'])
        self.assertEqual(turno(p, D(2027, 1, 5), ['ES', 'PT']), [])
        self.assertEqual(turno({**p, 'ES': {'v': '2027-01-02', 'size': 3e8}}, D(2027, 1, 4), ['ES', 'PT']), ['PT'], 'recién hecho a mano: no hace falta repetirlo')

    def test_si_github_se_salta_un_lunes_les_toca_el_primer_dia_que_salte(self):
        p = {'ES': {'v': '2027-01-04', 'size': 3e8}, 'PT': {'v': '2027-01-04', 'size': 4e7}}
        self.assertEqual(turno(p, D(2027, 1, 10), ['ES', 'PT']), [], 'el domingo todavía no')
        self.assertEqual(turno(p, D(2027, 1, 12), ['ES', 'PT']), ['ES', 'PT'], 'el martes, si el lunes no salió')
        self.assertEqual(turno({**p, 'ES': {'v': '2027-01-11', 'size': 3e8}}, D(2027, 1, 12), ['ES', 'PT']), ['PT'], 'el lunes solo salió uno')

    def test_doscientos_paises_se_reparten_en_el_mes(self):
        p, hoy, veces, maximo, dia = paises(200), D(2026, 12, 25), {}, 0, []
        for _ in range(150):
            l = turno(p, hoy, [])
            self.assertLessEqual(len(l), 9); dia.append(len(l))
            for c in l: p[c]['v'] = hoy.isoformat(); veces[c] = veces.get(c, 0) + 1
            maximo = max(maximo, max((hoy - D.fromisoformat(x['v'][:10])).days for x in p.values()))
            hoy += datetime.timedelta(days=1)
        self.assertEqual(len(veces), 200); self.assertGreaterEqual(min(veces.values()), 5)
        self.assertLessEqual(maximo, 37); self.assertGreaterEqual(min(dia[20:]), 8, 'la misma carga todos los días')

    def test_uno_muy_grande_va_solo_y_no_se_queda_sin_turno(self):
        p = {'US': {'v': '2026-11-01', 'size': 2.4e9}, 'LI': {'v': '2026-11-02', 'size': 1e6}}
        self.assertEqual(turno(p, D(2026, 12, 1), []), ['US'])
        p['US']['v'] = '2026-12-01'
        self.assertEqual(turno(p, D(2026, 12, 2), []), ['LI'])

    def test_los_que_siempre_fallan_no_bloquean_a_los_demas(self):
        p = {**paises(100, '2026-11-01', 1), **{c: {'v': '2026-01-01', 'size': 1e6} for c in ('X1', 'X2', 'X3', 'X4', 'X5')}}
        l = turno(p, D(2026, 12, 1), []); self.assertEqual(len(l), 5); self.assertEqual(sum(c[0] == 'X' for c in l), 3)

    def test_lista_de_la_semana(self): self.assertIn('ES', de_la_semana())


if __name__ == '__main__': unittest.main()
