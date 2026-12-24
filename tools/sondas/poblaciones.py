"""En cuántas Wikipedias está cada población que faltaba en el nomenclátor (tools/mundo/ciudades_osm.ts lista). Dos consultas y, si el
servicio no puede atenderlas, no se insiste: la fama se estima entonces por el tamaño."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'atlas'))
from wikidata import ask, qid, lit  # noqa: E402
ids = [l.strip() for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'poblaciones.txt')) if l.strip()]
try:
    for i in range(0, len(ids), 3500):
        for r in ask('SELECT ?i ?l WHERE { VALUES ?i { ' + ' '.join('wd:' + q for q in ids[i:i + 3500]) + ' } ?i wikibase:sitelinks ?l }', tries=2):
            print(qid(r[0]), lit(r[1]).split('^')[0], sep='\t')
except RuntimeError as e:
    print('#', e)
