#!/usr/bin/env python3
"""Campos exactos de los registros que se van a añadir a los paquetes de lugares (tools/atlas/oficiales.py): dos filas de cada uno."""
import csv, io, json, re, sys, urllib.parse, urllib.request, zipfile
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
def get(u, h=None, n=None, t=180):
    with urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(u, safe=':/?&=%$,()\'*+;@!~[]'), headers={**UA, **(h or {})}), timeout=t) as r: return r.read(n) if n else r.read()
js = lambda u, **k: json.loads(get(u, **k))
def ver(t, f):
    try: r = f()
    except Exception as e: r = f'NO: {type(e).__name__} {str(e)[:300]}'
    print(f'== {t}:', r if isinstance(r, str) else json.dumps(r, ensure_ascii=False)[:3500], flush=True)
FSA = {'x-api-version': '2', 'Accept': 'application/json'}
ver('GB FSA por autoridad', lambda: (lambda j: {'meta': j.get('meta'), 'n': len(j['establishments']), 'uno': j['establishments'][:2]})(js('https://api.ratings.food.gov.uk/Establishments?localAuthorityId=197&pageNumber=1&pageSize=3', h=FSA)))
ver('GB FSA por autoridad, grande', lambda: (lambda j: {'meta': j.get('meta'), 'n': len(j['establishments'])})(js('https://api.ratings.food.gov.uk/Establishments?localAuthorityId=197&pageNumber=1&pageSize=5000', h=FSA)))
ver('GB FSA ficheros', lambda: [x for x in re.findall(r'href="([^"]*(?:xml|json|OpenData)[^"]*)"', get('https://ratings.food.gov.uk/open-data').decode('utf8', 'replace'))][:12])
ver('GB FSA fichero xml', lambda: get('https://ratings.food.gov.uk/api/open-data-files/FHRS760en-GB.xml', n=1500).decode('utf8', 'replace'))
ver('GB FSA fichero json', lambda: get('https://ratings.food.gov.uk/api/open-data-files/FHRS760en-GB.json', n=1500).decode('utf8', 'replace'))
S = 'https://analisi.transparenciacatalunya.cat/resource/'
for i, c in (('txvw-xc3g', 'cens municipal'), ('nrmq-ytje', 'sanitaris'), ('t2h3-cgys', 'allotjaments')):
    ver(f'ES Cataluña {c}', lambda: {'n': js(f'{S}{i}.json?$select=count(*)'), 'filas': js(f'{S}{i}.json?$limit=3&$offset=1000')})
ver('ES Cataluña cens: estados', lambda: js(f'{S}txvw-xc3g.json?$select=tipus_comercial,count(*)&$group=tipus_comercial&$limit=40'))
ver('ES Cataluña sanitaris: tipos', lambda: js(f'{S}nrmq-ytje.json?$select=establiment_tipus_nom,count(*)&$group=establiment_tipus_nom&$limit=60'))
def ckan(base, i, fmt='CSV'):
    r = js(f'{base}/api/3/action/package_show?id={i}')['result']; return [(x['format'], x['url'], x.get('last_modified') or x.get('created')) for x in r['resources']]
for i in ('establecimientos-de-restauracion-inscritos-en-el-registro-general-turistico-de-la-comunidad-autonoma-de-canarias', 'establecimientos-hoteleros-inscritos-en-el-registro-general-turistico-de-la-comunidad-autonoma-de-canarias', 'establecimientos-extrahoteleros-sin-viviendas-vacacionales-inscritos-en-el-registro-general-turistico'):
    ver('ES Canarias ' + i[:40], lambda: ckan('https://datos.canarias.es/catalogos/general', i))
ver('ES Canarias búsqueda', lambda: [(x['name'], [(r['format'], r['url']) for r in x['resources']][:4]) for x in js('https://datos.canarias.es/catalogos/general/api/3/action/package_search?q=registro+general+turistico&rows=20')['result']['results']])
for i in ('cafeterias-y-restaurantes-en-la-comunidad-autonoma-de-aragon', 'alojamientos-hoteleros-en-la-comunidad-autonoma-de-aragon', 'horarios-de-farmacias-en-aragon'):
    ver('ES Aragón ' + i[:30], lambda: ckan('https://opendata.aragon.es/ckan', i))
    ver('ES Aragón api ' + i[:30], lambda: ckan('https://opendata.aragon.es', i))
def trozo(u, n=1600): return get(u, n=n).decode('utf8', 'replace')
ver('ES Aragón csv', lambda: trozo(next(u for f, u, _ in ckan('https://opendata.aragon.es/ckan', 'cafeterias-y-restaurantes-en-la-comunidad-autonoma-de-aragon') if f.upper() == 'CSV')))
import duckdb
con = duckdb.connect(); con.execute('INSTALL httpfs; LOAD httpfs')
d = lambda i: js(f'https://www.data.gouv.fr/api/1/datasets/{i}/')['resources']
def pq(ds, rx):
    u = next(r['latest'] or r['url'] for r in d(ds) if re.search(rx, r['title'], re.I) and 'parquet' in (r.get('format') or '') + r['title'].lower())
    c = con.execute(f"DESCRIBE SELECT * FROM read_parquet('{u}')").fetchall(); f = con.execute(f"SELECT * FROM read_parquet('{u}') LIMIT 2").fetchall()
    return {'u': u, 'col': [x[0] + ' ' + x[1] for x in c], 'filas': [[str(v)[:40] for v in x] for x in f]}
ver('FR SIRENE establecimientos', lambda: pq('base-sirene-des-entreprises-et-de-leurs-etablissements-siren-siret', r'StockEtablissement\b.*parquet'))
ver('FR SIRENE posición', lambda: pq('geolocalisation-des-etablissements-du-repertoire-sirene-pour-les-etudes-statistiques', 'parquet'))
def denue():
    import tempfile
    b = get('https://www.inegi.org.mx/contenidos/masiva/denue/denue_01_csv.zip', t=300); z = zipfile.ZipFile(io.BytesIO(b)); n = [x for x in z.namelist() if x.endswith('.csv') and 'conjunto' in x][0]
    t = z.open(n).read(3000).decode('latin1'); return {'zip': len(b), 'ficheros': z.namelist(), 'csv': t[:2400]}
ver('MX DENUE Aguascalientes', denue)
ver('US SNAP', lambda: js('https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0/query?where=1%3D1&outFields=*&resultRecordCount=2&f=json'))
ver('CA Montréal locales', lambda: ckan('https://donnees.montreal.ca', 'locaux-commerciaux'))
ver('CA Montréal alimentación', lambda: ckan('https://donnees.montreal.ca', 'etablissements-alimentaires'))
for i in ('locaux-commerciaux', 'etablissements-alimentaires'): ver('CA Montréal csv ' + i, lambda: trozo(next(u for f, u, _ in ckan('https://donnees.montreal.ca', i) if f.upper() == 'CSV')))
ver('CA Vancouver', lambda: js('https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/business-licences/records?limit=2&where=status%3D%22Issued%22%20and%20geom%20is%20not%20null'))
ver('CA Calgary tipos', lambda: js('https://data.calgary.ca/resource/vdjc-pybd.json?$select=licencetypes,count(*)&$group=licencetypes&$order=count(*)%20desc&$limit=40'))
ver('PT Turismo', lambda: [(x['title'], x.get('landingPage'), [(z.get('format') or z.get('mediaType'), z.get('accessURL')) for z in x.get('distribution', [])]) for x in js('https://dadosabertos.turismodeportugal.pt/api/feed/dcat-ap/2.1.1.json').get('dcat:dataset', js('https://dadosabertos.turismodeportugal.pt/data.json').get('dataset', []))][:14])
ver('PT Turismo data.json', lambda: [(x['title'], [(z.get('mediaType'), z.get('accessURL')) for z in x.get('distribution', [])][:5]) for x in js('https://dadosabertos.turismodeportugal.pt/data.json')['dataset']][:20])
ver('PT farmacias', lambda: (lambda j: {'n': len(j['features']), 'uno': j['features'][:2]})(js('https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POISaude/FeatureServer/1/query?outFields=*&where=1%3D1&f=geojson')))
ver('IE atracciones', lambda: trozo('https://failteireland.azure-api.net/opendata-api/v2/attractions/csv'))
ver('US NYC negocios', lambda: js('https://data.cityofnewyork.us/resource/w7w3-xahh.json?$select=business_category,count(*)&$group=business_category&$order=count(*)%20desc&$limit=60'))
