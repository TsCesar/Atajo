"""
Qué tiene el callejero oficial (CartoCiudad, IGN) de cada tipo de sitio en seis municipios y en su provincia, en bruto, para ver de cuáles sabe algo que no esté
ya en los paquetes. Una petición por segundo, una sola vez.
"""
import json, time, urllib.parse, urllib.request

B = 'https://www.cartociudad.es/geocoder/api/geocoder/candidates?'
UA = {'User-Agent': 'Atajo/2.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/json'}
QUE = 'karting piscina polideportivo golf estadio bolera hipica futbol padel camping zoo cementerio iglesia monasterio castillo faro museo biblioteca hospital bomberos mirador albergue puerto parque cueva'.split()
DONDE = [('Villaturiel', 'León'), ('Ponferrada', 'León'), ('Martos', 'Jaén'), ('Sallent', 'Barcelona'), ('Benidorm', 'Alacant/Alicante'), ('Laredo', 'Cantabria')]


def pide(**q):
    u = B + urllib.parse.urlencode({**q, 'limit': 15})
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=20) as r: d = json.loads(r.read() or b'null')
    except Exception as e: return f'{type(e).__name__} {e}'
    finally: time.sleep(1)
    return [{k: c.get(k) for k in ('id', 'type', 'address', 'muni', 'poblacion', 'province', 'postalCode', 'lat', 'lng', 'tip_via')} for c in d or [] if c.get('type') == 'toponimo'] if isinstance(d, list) else d


out = []
for w in QUE:
    vistas = set()
    for m, p in DONDE:
        out.append({'q': w, 'muni': m, 'prov': p, 'r': pide(q=w, municipio_filter=m)})
        if p not in vistas: vistas.add(p); out.append({'q': w, 'prov': p, 'r': pide(q=w, provincia_filter=p)})
print(json.dumps(out, ensure_ascii=False))
