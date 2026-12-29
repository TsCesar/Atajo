"""Prueba del informe de cada tanda: python3 -m unittest tools/atlas/test_informe_dia.py"""
import os, sys, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from informe_dia import filas, texto


class Prueba(unittest.TestCase):
    def test_dice_lo_que_ha_cambiado_y_lo_que_no_se_ha_podido_actualizar(self):
        inf = {'ES': {'version': '2027-01-04', 'lugares': 4177211, 'bytes': 367231486, 'cambios': {'anterior': 4176000, 'porTipo': {'nuevo': 1500, 'cerrado': 240, 'horario': 0}}, 'datos': {'osm': '2027-01-03', 'overture': '2026-12-16.0'}, 'mas': {'bytes': 1840000}},
               'FR': {'version': '2026-12-24', 'lugares': 100, 'bytes': 1, 'cambios': {}, 'datos': {}}}
        t = texto(filas({'ES'}, ['ES', 'FR', 'AD'], inf.get), '2027-01-04')
        self.assertIn('1 de 3 países publicados', t); self.assertIn('| España | 4.177.211 | 4.176.000 | 1.500 nuevos, 240 cierres |', t); self.assertIn('| 1,84 MB, solo lo que cambia |', t); del inf['ES']['mas']; self.assertIn('| 367,2 MB |', texto(filas({'ES'}, ['ES'], inf.get), '2027-01-04'))
        self.assertIn('| Francia | 100 | — | **No se ha actualizado**: sigue la versión del 2026-12-24', t); self.assertIn('| Andorra | — |', t)
        self.assertNotIn('horarios', t)


if __name__ == '__main__': unittest.main()
