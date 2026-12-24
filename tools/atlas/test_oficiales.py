"""Lectura de registros oficiales: python3 -m unittest tools/atlas/test_oficiales.py"""
import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import oficiales as o


class Horarios(unittest.TestCase):
    def test_formas_reales(self):
        self.assertEqual(o.horario_jcyl('<ul><li>Del 01/01 al 31/12 - De Martes a Jueves - De 10:00 a 14:00</li><li>Del 01/01 al 31/12 - Viernes y Domingo - De 10:00 a 15:00</li><li>Del 01/01 al 31/12 - Sábado - De 10:00 a 15:00 y de 16:00 a 19:00</li></ul><p>Aviso</p>'),
                         'Tu-Th 10:00-14:00; Fr,Su 10:00-15:00; Sa 10:00-15:00,16:00-19:00')
        self.assertEqual(o.horario_jcyl('<ul><li>Del 01/09 al 19/07 - De Viernes a Domingo y Festivos - De 11:00 a 14:00 y de 16:00 a 19:00</li></ul>'), 'Sep 01-Jul 19: Fr-Su,PH 11:00-14:00,16:00-19:00')
        self.assertEqual(o.horario_jcyl('<ul><li>De Sábado, Domingo y Festivos - De 10:30 a 14:00</li></ul>'), 'Sa,Su,PH 10:30-14:00')

    def test_lo_que_no_se_entiende_no_se_inventa(self):
        self.assertIsNone(o.horario_jcyl('<ul><li>De Martes a Jueves - De 10:00 a 14:00</li><li>Cita previa</li></ul>'))
        self.assertIsNone(o.horario_jcyl('<ul><li>Del 40/13 al 31/12 - Sábado - De 10:00 a 14:00</li></ul>'))
        self.assertIsNone(o.horario_jcyl(None))


if __name__ == '__main__':
    unittest.main()
