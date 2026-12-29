#!/usr/bin/env python3
"""RC5, §7.2, tercera vuelta: lo que falta para escribir los lectores (sectores, geometría, licencias) y si CartoCiudad sitúa las direcciones del registro."""
import collections, json, re, sys, time, urllib.parse, urllib.request
sys.path.insert(0, '.')
from fuentes5b import J, corto, fila, filas, geo, get, q, tabla, texto  # noqa: E402
def prueba(n, f):
    try: print(f'== {n}: {f()}\n', flush=True)
    except Exception as e: print(f'== {n}: NO: {type(e).__name__} {corto(e, 200)}\n', flush=True)
def jc(i): return [json.loads(x) for x in get(J.format(i)).splitlines()]
def sectores(i):
    l = jc(i); c = collections.Counter((r.get('sector_comercial') or '-', bool(r.get('localizacion'))) for r in l)
    n = collections.Counter(str(r.get('fecha_ultima_modificacion') or r.get('fecha_modificacion'))[:4] for r in l)
    return f"{len(l)} con nombre {sum(bool(r.get('nombre_comercial')) for r in l)}\n   " + ' | '.join(f'{k[0]}{"" if k[1] else " (sin pos)"} {v}' for k, v in c.most_common(90)) + f'\n   años {dict(n)}\n   dudosos ' + ' ; '.join(str(r.get('nombre_comercial')) for r in l[::900])
prueba('comercios', lambda: sectores('establecimientos-comerciales')); prueba('proximidad', lambda: sectores('servicios-proximidad'))
prueba('sanitarios', lambda: (lambda l: f"{len(l)} con pos {sum(bool(r.get('posicion')) for r in l)}\n   " + ' | '.join(f'{k} {v}' for k, v in collections.Counter(r.get('tipo_de_centro') for r in l).most_common(60)) + '\n   ' + ' ; '.join(str(r['nombre_del_centro']) for r in l[::500]))(jc('registro-de-centros-sanitarios-de-castilla-y-leon')))
def ck(base, i):
    r = json.loads(get(f'{base}/api/3/action/package_show?id={i}'))['result']; return corto(r.get('license_title') or r.get('license_id')) + '\n   ' + '\n   '.join(f"{x.get('format')} {x.get('url')}" for x in r['resources'][:8])
for i in ('establecimientos-de-restauracion-inscritos-en-el-registro-general-turistico-de-c', 'establecimientos-hoteleros-inscritos-en-el-registro-general-turistico-de-canaria', 'establecimientos-extrahoteleros-sin-viviendas-vacacionales-inscritos-en-el-regis'):
    def can(i=i):
        r = json.loads(get('https://datos.canarias.es/catalogos/general/api/3/action/package_search?q=' + urllib.parse.quote('registro general turistico establecimientos') + '&rows=30'))['result']['results']; p = next(x for x in r if x['name'].startswith(i[:60])); u = next(x['url'] for x in p['resources'] if x['format'].upper() == 'CSV'); return corto(p.get('license_title'), 80) + ' ' + p['name'] + ' ' + u + '\n    ' + filas(tabla(get(u)))
    prueba('Canarias ' + i[:40], can)
def gva():
    r = json.loads(get('https://dadesobertes.gva.es/api/3/action/package_search?q=gestur&rows=40'))['result']['results']; return '\n   ' + '\n   '.join(f"{p['name']} | {corto(p['title'], 80)} | {next((x['url'] for x in p['resources'] if x['format'].upper() == 'CSV'), '')[:150]}" for p in r)
prueba('Valencia, conjuntos', gva)
def gva1():
    r = json.loads(get('https://dadesobertes.gva.es/api/3/action/package_search?q=gestur&rows=40'))['result']['results']; o = ''
    for p in r:
        if re.search('restaura|hotel|camping|rural', p['title'], re.I):
            u = next((x['url'] for x in p['resources'] if x['format'].upper() == 'CSV'), None)
            if u: o += f"\n   {p['name']}: " + filas(tabla(get(u)))[:900]
    return o
prueba('Valencia, filas', gva1)
prueba('Castellón', lambda: (lambda r: f"{r['total_count']}\n   " + '\n   '.join(fila(x) for x in r['results']))(json.loads(get('https://dipcas.opendatasoft.com/api/explore/v2.1/catalog/datasets/restaurantes/records?limit=2'))))
prueba('Gijón, conjuntos', lambda: ' | '.join(f'{a} {b}' for a, b in re.findall(r'descargar\.php\?id=(\d+)&(?:amp;)?tipo=JSON.{0,300}?title="([^"]{4,80})', texto(get('https://opendata.gijon.es/')), re.S)[:40]) or corto(re.sub('<[^>]+>', ' ', texto(get('https://opendata.gijon.es/'))), 900))
prueba('Gijón 810', lambda: (lambda l: f'{len(l)} ' + corto(l[0].get('localizacion'), 200))(json.loads(texto(get('https://opendata.gijon.es/descargar.php?id=810&tipo=JSON')))))
prueba('Zaragoza', lambda: (lambda r: f"{r['totalCount']} " + corto({k: v for k, v in r['result'][0].items() if k not in ('accesibilidad', 'description')}, 900))(json.loads(texto(get('https://www.zaragoza.es/sede/servicio/restaurante.json?rows=2&srsname=wgs84')))))
prueba('Vigo, capas', lambda: ' '.join(f"{n}:{len(geo(get(f'https://datos.vigo.org/data/turismo/poi-{n}-es.geojson')))}" for n in ('restaurantes', 'artesanos', 'hoteles', 'museos', 'ocio')))
B = 'https://www.cartociudad.es/geocoder/api/geocoder/candidates?limit=3&'
def carto(d, muni, prov, extra=''):
    t = time.time(); r = json.loads(get(B + urllib.parse.urlencode({'q': d, 'municipio_filter': muni, 'provincia_filter': prov}) + extra)); return f"{time.time() - t:.2f} s " + ' // '.join(f"{x.get('type')} {x.get('address')} {x.get('poblacion')} {x.get('postalCode')} n={x.get('portalNumber')} {x.get('lat'):.5f},{x.get('lng'):.5f} {x.get('stateMsg')}" for x in r)
for a in (('Calle Santa Justa 21', 'Santa Colomba de Curueño', 'León'), ('Calle La Iglesia 1', 'Santa Colomba de Curueño', 'León'), ('Barrillos', 'Santa Colomba de Curueño', 'León'), ('Plaza Mayor 3', 'Boñar', 'León'), ('Calle Real 12', 'Tiemblo (El)', 'Ávila'), ('Calle Real 12', 'El Tiemblo', 'Ávila'), ('Carretera S/N', 'Riaño', 'León'), ('Cl. Mayor 8, Barrio de Nuestra Señora', 'Santa Colomba de Curueño', 'León')):
    prueba('CartoCiudad ' + ' | '.join(a), lambda a=a: carto(*a))
