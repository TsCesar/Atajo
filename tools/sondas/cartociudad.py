"""Qué contesta el callejero oficial (CartoCiudad, IGN) a un tipo de sitio y un pueblo, y no solo a un nombre. Una petición por segundo."""
import json, time, urllib.parse, urllib.request

B = 'https://www.cartociudad.es/geocoder/api/geocoder/'
UA = {'User-Agent': 'Atajo/2.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/json'}


def pide(ruta, **q):
    u = B + ruta + '?' + urllib.parse.urlencode(q)
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=20) as r: d = json.loads(r.read() or b'null')
    except Exception as e: d = f'FALLO {type(e).__name__} {e}'
    print(f'\n== {ruta} {q} · {int((time.time() - t) * 1000)} ms')
    time.sleep(1)
    return d


def corto(c): return ' | '.join(str(c.get(k)) for k in ('type', 'address', 'poblacion', 'muni', 'province', 'postalCode', 'lat', 'lng', 'id', 'state', 'stateMsg', 'tip_via', 'refCatastral'))


Q = [dict(q=q) for q in ('karting gp león', 'karting gp de león', 'karting gp', 'karting león', 'karting valdesogo', 'karting de valdesogo', 'karting villaturiel', 'karting', 'circuito de karting', 'bar el gato negro', 'el gato negro barrillos', 'gato negro santa colomba de curueño', 'bar barrillos')]
Q += [dict(q=q, provincia_filter='León') for q in ('karting', 'karting gp', 'kart', 'bar', 'el gato negro', 'bolera', 'piscina')]
Q += [dict(q='karting', municipio_filter='Villaturiel'), dict(q='karting', cod_postal_filter='24226'), dict(q='karting', provincia_filter='Madrid'), dict(q='karting', provincia_filter='Barcelona'), dict(q='karting', no_process='municipio,poblacion,provincia,comunidad autonoma,codigo postal,callejero,portal,carretera')]
for q in Q:
    d = pide('candidates', limit=15, **q)
    if isinstance(d, str): print('  ', d); continue
    for c in (d or [])[:15]: print('  ', corto(c))
d = pide('candidates', q='karting gp león', limit=1)
if isinstance(d, list) and d:
    print(json.dumps(d[0], ensure_ascii=False)[:1500])
    f = pide('find', q=d[0].get('address'), type=d[0].get('type'), id=d[0].get('id')); print(json.dumps(f, ensure_ascii=False)[:1500])
