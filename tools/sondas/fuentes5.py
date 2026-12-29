#!/usr/bin/env python3
"""RC5, §7.2: qué registros públicos españoles (y de otros países) se pueden leer con licencia abierta, qué campos traen y si dan posición.
Solo mira: los catálogos por su API y unas filas de cada conjunto. No guarda nada."""
import concurrent.futures as cf, json, re, sys, urllib.parse, urllib.request
sys.path.insert(0, '.')
from fuentes4 import arc, ckan, corto, crudo, fila, get, js, ods, soc  # noqa: E402
q = urllib.parse.quote
P = []
def prueba(n, f): P.append((n, f))

ODS = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
def jcyl():
    r = js(f'{ODS}/registro-de-turismo-de-castilla-y-leon/records?limit=30&where=' + q('municipio like "Curueño"'))
    l = r['results']
    return 'campos: ' + ', '.join(l[0]) + '\n    ' + '\n    '.join(' | '.join(str(x.get(k)) for k in ('nombre', 'establecimiento', 'direccion', 'localidad', 'nucleo', 'municipio', 'c_postal', 'gps_latitud', 'gps_longitud')) for x in l)
prueba('JCyL, registro de turismo en Santa Colomba de Curueño', jcyl)
def jcylcat():
    o = []
    for t in ('farmacia', 'taller', 'veterinari', 'sanitario', 'comercio', 'deporte', 'bar', 'estaciones', 'centros docentes', 'gimnasio', 'establecimiento'):
        r = js(f'{ODS}?limit=20&where=' + q(f'"{t}"'))
        for d in r['results']: o.append(f"    {t}: {d['dataset_id']} | {corto(d['metas']['default'].get('title'), 80)} | {d['metas']['default'].get('records_count')} | {corto(d['metas']['default'].get('license'), 30)} | {', '.join(f['name'] for f in d.get('fields', []))[:260]}")
    return '\n' + '\n'.join(dict.fromkeys(o))
prueba('JCyL, otros conjuntos', jcylcat)

def gob(t, n=50):
    r = js(f'https://datos.gob.es/apidata/catalog/dataset/title/{q(t)}.json?_pageSize={n}&_page=0')['result']['items']
    o = []
    for d in r:
        tt = d.get('title'); tt = next((x['_value'] for x in tt if x.get('_lang') == 'es'), tt[0]['_value']) if isinstance(tt, list) else (tt or {}).get('_value', tt) if isinstance(tt, dict) else tt
        ds = d.get('distribution') or []; ds = ds if isinstance(ds, list) else [ds]
        o.append(f"    {corto(tt, 90)} | {corto(str(d.get('publisher', '')).split('/')[-1], 12)} | {corto(str(d.get('license', '')).split('/')[-1], 30)} | {corto(d.get('modified'), 12)} | " + ' ; '.join(sorted({f"{str((x.get('format') or {}).get('value') if isinstance(x.get('format'), dict) else x.get('format')).split('/')[-1]}={corto(x.get('accessURL'), 150)}" for x in ds}))[:520])
    return f'{len(r)} conjuntos\n' + '\n'.join(o)
for t in ('restaurante', 'restaurantes', 'bares', 'cafeterías', 'hostelería', 'registro de turismo', 'empresas turísticas', 'establecimientos turísticos', 'alojamientos turísticos', 'farmacias', 'talleres', 'comercios', 'locales comerciales', 'censo de locales', 'veterinari', 'centros sanitarios', 'gimnasios', 'instalaciones deportivas', 'actividades económicas'):
    prueba(f'datos.gob.es «{t}»', lambda t=t: gob(t))

prueba('Navarra', lambda: ckan('https://datosabiertos.navarra.es', 'restaurantes bares turismo', 25))
prueba('Canarias', lambda: ckan('https://datos.canarias.es/catalogos/general', 'restauracion turismo establecimientos', 25))
prueba('Comunitat Valenciana', lambda: ckan('https://dadesobertes.gva.es', 'turismo restaurantes', 25))
prueba('Murcia', lambda: ckan('https://datosabiertos.regiondemurcia.es/carm/catalogo', 'restaurantes', 25))
prueba('Castilla-La Mancha', lambda: ckan('https://datosabiertos.castillalamancha.es', 'restaurantes', 25))
prueba('Comunidad de Madrid', lambda: ckan('https://datos.comunidad.madrid', 'empresas turisticas restaurantes', 25))
prueba('Baleares', lambda: '\n' + '\n'.join(f"    {r['resource']['id']} | {corto(r['resource']['name'], 80)} | {', '.join(r['resource'].get('columns_field_name') or [])[:240]}" for r in js('https://catalegdades.caib.cat/api/catalog/v1?q=restaurants&limit=25&domains=catalegdades.caib.cat&search_context=catalegdades.caib.cat')['results']))
prueba('Zaragoza, restaurantes', lambda: corto(js('https://www.zaragoza.es/sede/servicio/restaurante.json?rows=2&srsname=wgs84'), 900))
prueba('CartoCiudad, un portal de Barrillos', lambda: '\n    '.join(corto(x, 420) for x in js('https://www.cartociudad.es/geocoder/api/geocoder/candidates?limit=5&q=' + q('Calle Santa Justa 21, Santa Colomba de Curueño'))))
prueba('CartoCiudad, un portal de Boñar', lambda: '\n    '.join(corto(x, 420) for x in js('https://www.cartociudad.es/geocoder/api/geocoder/candidates?limit=3&q=' + q('Plaza el Negrillón 3, Boñar'))))
prueba('Catastro, direcciones de León (INSPIRE)', lambda: crudo('https://www.catastro.hacienda.gob.es/INSPIRE/Addresses/24/ES.SDGC.AD.atom_24.xml'))
prueba('Dinamarca, inspecciones de alimentación', lambda: crudo('https://www.foedevarestyrelsen.dk/Media/638210239823191854/SmileyAllData.xml'))
prueba('Noruega, Smilefjes', lambda: crudo('https://hotell.difi.no/api/json/mattilsynet/smilefjes/tilsyn?page=1'))
prueba('Taiwán, restaurantes', lambda: crudo('https://media.taiwan.net.tw/XMLReleaseALL_public/restaurant_C_f.json'))
prueba('Colombia, registro nacional de turismo', lambda: soc('www.datos.gov.co', 'thwd-ivmp'))
prueba('Chicago, licencias', lambda: soc('data.cityofchicago.org', 'uupf-x98q'))
prueba('Los Ángeles, negocios en activo', lambda: soc('data.lacity.org', '6rrh-rzua'))
prueba('Seattle, licencias', lambda: soc('data.seattle.gov', 'wnbq-64tb'))
prueba('Flandes, alojamientos', lambda: crudo('https://opendata.visitflanders.org/tourist/accommodation/base-registry.json?limit=2'))
prueba('Corea, licencias locales', lambda: crudo('https://www.localdata.go.kr/datafile/each/07_24_04_P_CSV.zip'))
prueba('Hong Kong, restaurantes', lambda: crudo('https://www.fehd.gov.hk/english/licensing/license/text/LP_Restaurants_EN.XML'))
prueba('Polonia, hoteles', lambda: crudo('https://api.turystyka.gov.pl/registers/open/cwoh?size=2'))
prueba('Brasil, turismo (Cadastur)', lambda: ckan('https://dados.gov.br', 'cadastur', 8))
prueba('Chile, turismo', lambda: ckan('https://datos.gob.cl', 'servicios turisticos', 12))
prueba('Perú, turismo', lambda: ckan('https://www.datosabiertos.gob.pe', 'restaurantes', 10))

def uno(x):
    n, f = x
    try: return n, f()
    except Exception as e: return n, f'NO: {type(e).__name__} {corto(e, 220)}'
with cf.ThreadPoolExecutor(5) as ex:
    for n, r in ex.map(uno, P): print(f'== {n}: {r}\n', flush=True)
