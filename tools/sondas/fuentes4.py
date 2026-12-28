#!/usr/bin/env python3
"""RC4: qué registros abiertos contestan, cuántas filas y qué columnas traen. Unos servirán para ampliar los paquetes de
lugares y otros, que no se usan como fuente, para el banco independiente. Solo mira: baja como mucho unas filas de cada uno."""
import concurrent.futures as cf, csv, gzip, io, json, re, sys, urllib.parse, urllib.request
UA = {'User-Agent': 'Atajo-sondas/4.0 (+https://github.com/TsCesar/Atajo)', 'Accept': '*/*'}
q = urllib.parse.quote


def get(u, n=400000, t=60, h=None, data=None):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={**UA, **(h or {})}, data=data), timeout=t)
    return r.read(n), dict(r.headers), r.status


def js(u, t=60, h=None, n=60_000_000): return json.loads(get(u, n, t, h)[0].decode('utf-8-sig', 'replace'))
corto = lambda v, n=70: re.sub(r'\s+', ' ', json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else str(v))[:n]
fila = lambda r: ' · '.join(f'{k}={corto(v, 46)}' for k, v in r.items() if v not in (None, '', []))[:900]


def soc(dom, i, extra=''):
    """Socrata: filas y una muestra."""
    n = js(f'https://{dom}/resource/{i}.json?$select=count(*)')[0]
    r = js(f'https://{dom}/resource/{i}.json?$limit=2{extra}')
    return f'filas {list(n.values())[0]}\n    ' + '\n    '.join(fila(x) for x in r)


def ods(dom, i):
    r = js(f'https://{dom}/api/explore/v2.1/catalog/datasets/{i}/records?limit=2')
    return f"filas {r['total_count']}\n    " + '\n    '.join(fila(x) for x in r['results'])


def crudo(u, n=2500, h=None, t=90):
    b, hd, st = get(u, n, t, h)
    if u.endswith('.gz') or b[:2] == b'\x1f\x8b': b = gzip.GzipFile(fileobj=io.BytesIO(b)).read1(n)
    s = b.decode('utf8', 'replace') if b.count(b'\x00') < 3 else repr(b[:60])
    return f"{st} {hd.get('Content-Type')} {hd.get('Content-Length')} bytes, {hd.get('Last-Modified')}\n    {corto(s, 900)}"


def ckan(base, texto, n=12):
    r = js(f'{base}/api/3/action/package_search?q={q(texto)}&rows={n}')['result']
    return f"{r['count']} conjuntos\n" + '\n'.join(f"    {p['name'][:70]} | {corto(p.get('title'), 70)} | {corto(p.get('license_id') or p.get('license_title'), 24)} | " + ', '.join(sorted({(x.get('format') or '?').upper()[:8] for x in p.get('resources', [])}))[:60] for p in r['results'])


def socbusca(texto, n=60):
    r = js(f'https://api.us.socrata.com/api/catalog/v1?q={q(texto)}&only=dataset&limit={n}')
    o = []
    for x in r['results']:
        c = x['resource'].get('columns_field_name') or []
        if any(re.search(r'lat|location|geo|point|coord', y) for y in c): o.append(f"    {x['metadata']['domain']} {x['resource']['id']} | {x['resource']['name'][:60]} | {(x['resource'].get('data_updated_at') or '')[:10]} | {corto(x['metadata'].get('license') or '', 24)} | {', '.join(c)[:150]}")
    return f"{r['resultSetSize']} conjuntos, con posición {len(o)}\n" + '\n'.join(o)


def odsbusca(texto, n=40):
    r = js(f"https://data.opendatasoft.com/api/explore/v2.1/catalog/datasets?limit={n}&where={q(texto)}&select=dataset_id,metas,has_records")
    return f"{r['total_count']} conjuntos\n" + '\n'.join(f"    {x['dataset_id']} | {corto(x['metas']['default'].get('title'), 60)} | {x['metas']['default'].get('records_count')} | {corto(x['metas']['default'].get('license'), 30)} | {corto(x['metas']['default'].get('publisher'), 30)}" for x in r['results'])


def arc(u, extra=''):
    n = js(u + '/query?where=1%3D1&returnCountOnly=true&f=json')
    r = js(u + '/query?where=1%3D1&outFields=*&resultRecordCount=2&outSR=4326&f=json' + extra)
    return f"filas {n.get('count')}\n    " + '\n    '.join(fila({**x['attributes'], **(x.get('geometry') or {})}) for x in r.get('features', [])) + ('' if r.get('features') else corto(r, 300))


P = {
    # --- candidatos a fuente ---------------------------------------------------------------------------------------
    'GB FSA, autoridades': lambda: corto(js('https://api.ratings.food.gov.uk/Authorities/basic', h={'x-api-version': '2', 'Accept': 'application/json'}), 300),
    'GB FSA, una página': lambda: (lambda d: f"total {d['meta']}\n    " + fila(d['establishments'][0]))(js('https://api.ratings.food.gov.uk/Establishments?pageNumber=1&pageSize=5000', 120, {'x-api-version': '2', 'Accept': 'application/json'})),
    'GB FSA, por nombre': lambda: (lambda d: f"{len(d['establishments'])}\n    " + fila(d['establishments'][0]))(js('https://api.ratings.food.gov.uk/Establishments?name=dishoom&pageSize=20', 60, {'x-api-version': '2', 'Accept': 'application/json'})),
    'FR SIRENE, recursos': lambda: '\n'.join(f"    {r['title'][:90]} | {r['format']} | {r.get('filesize')} | {r['url'][:150]}" for r in js('https://www.data.gouv.fr/api/1/datasets/base-sirene-des-entreprises-et-de-leurs-etablissements-siren-siret/')['resources']),
    'FR SIRENE geolocalizado': lambda: '\n'.join(f"    {r['title'][:90]} | {r['format']} | {r.get('filesize')} | {r['url'][:150]}" for r in js('https://www.data.gouv.fr/api/1/datasets/geolocalisation-des-etablissements-du-repertoire-sirene-pour-les-etudes-statistiques/')['resources']),
    'FR API empresas': lambda: corto(js('https://recherche-entreprises.api.gouv.fr/search?q=lion%20crep&per_page=3'), 1500),
    'MX DENUE CDMX': lambda: crudo('https://www.inegi.org.mx/contenidos/masiva/denue/denue_09_csv.zip', 200),
    'KR LOCALDATA restaurantes': lambda: crudo('https://www.localdata.go.kr/datafile/each/07_24_04_P_CSV.zip', 200),
    'KR LOCALDATA nuevo': lambda: crudo('https://file.localdata.go.kr/file/download/general_restaurants/info', 400),
    'US SNAP (tiendas de alimentación)': lambda: arc('https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0'),
    'US Nueva York restaurantes': lambda: soc('data.cityofnewyork.us', '43nn-pn8j'), 'US Nueva York negocios': lambda: soc('data.cityofnewyork.us', 'w7w3-xahh'),
    'US Chicago': lambda: soc('data.cityofchicago.org', 'uupf-x98q'), 'US San Francisco': lambda: soc('data.sfgov.org', 'g8m3-pdis'), 'US Los Ángeles': lambda: soc('data.lacity.org', '6rrh-rzua'),
    'US King County': lambda: soc('data.kingcounty.gov', 'f29f-zza5'), 'US Nueva York estado, alimentación': lambda: soc('data.ny.gov', '9a8c-vfzj'), 'US Nueva York estado, licores': lambda: soc('data.ny.gov', '9s3h-dpkz'),
    'US Delaware': lambda: soc('data.delaware.gov', '5zy2-grhr'), 'US Nueva Orleans': lambda: soc('data.nola.gov', 'hjcd-grvu'), 'US Austin': lambda: soc('data.austintexas.gov', 'ecmv-9xxi'),
    'US Boston': lambda: corto(js('https://data.boston.gov/api/3/action/datastore_search?resource_id=f1e13724-284d-478c-b8bc-ef042aa5b70b&limit=2')['result'], 1200),
    'US Filadelfia': lambda: corto(js('https://phl.carto.com/api/v2/sql?q=' + q('SELECT * FROM business_licenses LIMIT 1')), 1200),
    'Socrata: licencias de negocio': lambda: socbusca('business licenses'), 'Socrata: restaurantes': lambda: socbusca('restaurant inspections'), 'Socrata: comercios activos': lambda: socbusca('active businesses location'),
    'CA Montréal comercios': lambda: ckan('https://donnees.montreal.ca', 'commerces établissements alimentaires'), 'CA Vancouver': lambda: ods('opendata.vancouver.ca', 'business-licences'), 'CA Calgary': lambda: soc('data.calgary.ca', 'vdjc-pybd'), 'CA Edmonton': lambda: soc('data.edmonton.ca', 'qhi4-bdpu'),
    'CA Toronto': lambda: ckan('https://ckan0.cf.opendata.inter.prod-toronto.ca', 'dinesafe business licences'),
    'PT dados.gov.pt restaurantes': lambda: '\n'.join(f"    {d['title'][:80]} | {d.get('license')} | {(d.get('organization') or {}).get('name')} | " + ', '.join(r['format'] or '?' for r in d['resources'])[:50] + ' | ' + (d['resources'][0]['url'][:120] if d['resources'] else '') for d in js('https://dados.gov.pt/api/1/datasets/?page_size=30&q=restaurantes')['data']),
    'PT dados.gov.pt alojamento': lambda: '\n'.join(f"    {d['title'][:80]} | {d.get('license')} | {(d.get('organization') or {}).get('name')} | " + ', '.join(r['format'] or '?' for r in d['resources'])[:50] + ' | ' + (d['resources'][0]['url'][:120] if d['resources'] else '') for d in js('https://dados.gov.pt/api/1/datasets/?page_size=30&q=empreendimentos%20tur%C3%ADsticos')['data']),
    'PT farmacias': lambda: '\n'.join(f"    {d['title'][:80]} | {d.get('license')} | " + (d['resources'][0]['url'][:140] if d['resources'] else '') for d in js('https://dados.gov.pt/api/1/datasets/?page_size=20&q=farmacias')['data']),
    'PT Lisboa Aberta': lambda: ckan('https://dados.cm-lisboa.pt', 'restaurantes comércio lojas'), 'PT Porto': lambda: ckan('https://opendata.porto.digital', 'comércio restaurantes alojamento'),
    'IT farmacias': lambda: crudo('https://www.dati.salute.gov.it/sites/default/files/opendata/FRM_FARMA_5_20240101.csv', 900), 'IT farmacias (catálogo)': lambda: ckan('https://www.dati.gov.it/opendata', 'farmacie Ministero della Salute'),
    'IT Milán': lambda: ckan('https://dati.comune.milano.it', 'pubblici esercizi economia', 25), 'IT nacional: pubblici esercizi': lambda: ckan('https://www.dati.gov.it/opendata', 'pubblici esercizi ristoranti coordinate', 30), 'IT nacional: strutture ricettive': lambda: ckan('https://www.dati.gov.it/opendata', 'strutture ricettive regione', 25),
    'IE Fáilte, atracciones': lambda: crudo('https://failteireland.azure-api.net/opendata-api/v2/attractions/csv', 1500), 'IE Fáilte, alojamientos': lambda: crudo('https://failteireland.azure-api.net/opendata-api/v2/accommodation/csv', 1500), 'IE Fáilte, actividades': lambda: crudo('https://failteireland.azure-api.net/opendata-api/v2/activities/csv', 1500),
    'TW restaurantes': lambda: crudo('https://media.taiwan.net.tw/XMLReleaseALL_public/Restaurant_C_f.json', 1800), 'TW hoteles': lambda: crudo('https://media.taiwan.net.tw/XMLReleaseALL_public/Hotel_C_f.json', 1800),
    'CL farmacias': lambda: crudo('https://midas.minsal.cl/farmacia_v2/WS/getLocales.php', 900), 'NO Brreg': lambda: corto(js('https://data.brreg.no/enhetsregisteret/api/underenheter?navn=kaffebrenneriet&size=2'), 1200),
    # --- España --------------------------------------------------------------------------------------------------------
    'ES Valencia (Generalitat)': lambda: ckan('https://dadesobertes.gva.es', 'establecimientos turísticos restaurantes farmacias comercio', 30), 'ES Galicia': lambda: ckan('https://abertos.xunta.gal/catalogo', 'establecementos turísticos restaurantes'),
    'ES Aragón': lambda: ckan('https://opendata.aragon.es/ckan', 'restaurantes alojamientos farmacias', 30), 'ES Navarra': lambda: ckan('https://datosabiertos.navarra.es', 'turismo restaurantes farmacias comercio', 30), 'ES Canarias': lambda: ckan('https://datos.canarias.es/catalogos/general', 'establecimientos turísticos', 30),
    'ES Murcia': lambda: ckan('https://datosabiertos.regiondemurcia.es/catalogo', 'turismo restaurantes alojamientos', 30), 'ES La Rioja': lambda: ckan('https://web.larioja.org/dato-abierto', 'restaurantes', 10), 'ES Asturias': lambda: ckan('https://descargas.asturias.es', 'restaurantes'),
    'ES Baleares (Socrata)': lambda: '\n'.join(f"    {x['resource']['id']} | {x['resource']['name'][:80]} | {', '.join(x['resource'].get('columns_field_name') or [])[:140]}" for x in js('https://api.us.socrata.com/api/catalog/v1?domains=catalegdades.caib.cat&only=dataset&limit=100')['results'] if re.search('(?i)tur|allotj|restaur|farm|comer|establ', x['resource']['name'])),
    'ES Cataluña (Socrata)': lambda: '\n'.join(f"    {x['resource']['id']} | {x['resource']['name'][:80]} | {(x['resource'].get('data_updated_at') or '')[:10]} | {', '.join(x['resource'].get('columns_field_name') or [])[:140]}" for x in js('https://api.eu.socrata.com/api/catalog/v1?domains=analisi.transparenciacatalunya.cat&only=dataset&limit=300&q=establiments')['results'] if re.search('(?i)tur|allotj|restaur|farm|comer|establ', x['resource']['name'])),
    'ES datos.gob.es restaurantes': lambda: '\n'.join('    ' + corto([t if isinstance(t, str) else t.get('_value') for t in (d['title'] if isinstance(d['title'], list) else [d['title']])][:1], 100) + ' | ' + corto(d.get('_about', ''), 110) for d in js('https://datos.gob.es/apidata/catalog/dataset/title/restaurantes.json?_pageSize=50')['result']['items']),
    'ES datos.gob.es comercios': lambda: '\n'.join('    ' + corto([t if isinstance(t, str) else t.get('_value') for t in (d['title'] if isinstance(d['title'], list) else [d['title']])][:1], 100) + ' | ' + corto(d.get('_about', ''), 110) for d in js('https://datos.gob.es/apidata/catalog/dataset/title/comercio.json?_pageSize=50')['result']['items']),
    'ES datos.gob.es locales': lambda: '\n'.join('    ' + corto([t if isinstance(t, str) else t.get('_value') for t in (d['title'] if isinstance(d['title'], list) else [d['title']])][:1], 100) + ' | ' + corto(d.get('_about', ''), 110) for d in js('https://datos.gob.es/apidata/catalog/dataset/title/locales.json?_pageSize=50')['result']['items']),
    'ES datos.gob.es farmacias': lambda: '\n'.join('    ' + corto([t if isinstance(t, str) else t.get('_value') for t in (d['title'] if isinstance(d['title'], list) else [d['title']])][:1], 100) + ' | ' + corto(d.get('_about', ''), 110) for d in js('https://datos.gob.es/apidata/catalog/dataset/title/farmacias.json?_pageSize=50')['result']['items']),
    # --- candidatos solo para el banco -----------------------------------------------------------------------------------
    'ES Zaragoza restaurantes': lambda: corto(js('https://www.zaragoza.es/sede/servicio/turismo/restaurante.json?rows=2&srsname=wgs84'), 900), 'ES Zaragoza comercios': lambda: corto(js('https://www.zaragoza.es/sede/servicio/urbanismo-infraestructuras/comercio.json?rows=2&srsname=wgs84'), 900),
    'ES Málaga': lambda: ckan('https://datosabiertos.malaga.eu', 'comercio restaurantes locales', 20), 'ES Gijón': lambda: crudo('https://opendata.gijon.es/descargar.php?id=728&tipo=JSON', 900), 'ES Cáceres': lambda: ckan('https://opendata.caceres.es', 'restaurantes comercio'), 'ES Santander': lambda: corto(js('http://datos.santander.es/api/rest/datasets/comercio.json?items=2'), 900),
    'ES Valencia ciudad': lambda: ckan('https://opendata.vlci.valencia.es', 'comercio hostelería locales', 20), 'ES Bilbao': lambda: ckan('https://www.bilbao.eus/opendata/catalogo', 'comercio'), 'ES Las Palmas': lambda: ckan('https://datos.gob.es', 'x', 1),
    'FR París terrazas': lambda: ods('opendata.paris.fr', 'terrasses-autorisations'), 'FR París comercios': lambda: ods('opendata.paris.fr', 'coronavirus-commercants-parisiens-livraison-a-domicile'), 'FR ODS comercios': lambda: odsbusca('"commerces"'), 'FR ODS restaurantes': lambda: odsbusca('"restaurants"'),
    'DE GovData Gaststätten': lambda: ckan('https://ckan.govdata.de', 'Gaststätten', 25), 'DE GovData Gastronomie': lambda: ckan('https://ckan.govdata.de', 'Gastronomie Standorte', 25), 'DE GovData Apotheken': lambda: ckan('https://ckan.govdata.de', 'Apotheken', 25), 'DE GovData Einzelhandel': lambda: ckan('https://ckan.govdata.de', 'Einzelhandel Geschäfte Standorte', 25),
    'GB Camden licencias': lambda: '\n'.join(f"    {x['resource']['id']} | {x['resource']['name'][:80]} | {', '.join(x['resource'].get('columns_field_name') or [])[:140]}" for x in js('https://api.eu.socrata.com/api/catalog/v1?domains=opendata.camden.gov.uk&only=dataset&limit=100&q=licens')['results']), 'GB data.gov.uk licensed premises': lambda: ckan('https://data.gov.uk', 'licensed premises', 25), 'GB NHS farmacias': lambda: crudo('https://files.digital.nhs.uk/assets/ods/current/edispensary.zip', 100),
    'NL Ámsterdam horeca': lambda: corto(js('https://api.data.amsterdam.nl/v1/horeca/exploitatievergunning/?_pageSize=2&_format=json'), 1200), 'BE alojamientos Flandes': lambda: odsbusca('"horeca"'), 'BE Bruselas': lambda: odsbusca('"Bruxelles" and "restaurants"'), 'CH Zúrich restaurantes': lambda: corto(js('https://www.zuerich.com/en/data/gastronomy/restaurant'), 700),
    'AR Buenos Aires gastronomía': lambda: ckan('https://data.buenosaires.gob.ar', 'oferta gastronómica', 8), 'BR Recife': lambda: ckan('http://dados.recife.pe.gov.br', 'bares restaurantes', 8), 'BR São Paulo': lambda: ckan('https://dados.gov.br', 'restaurantes', 8), 'CO datos.gov.co': lambda: '\n'.join(f"    {x['resource']['id']} | {x['resource']['name'][:80]} | {', '.join(x['resource'].get('columns_field_name') or [])[:140]}" for x in js('https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&only=dataset&limit=60&q=establecimientos%20comerciales%20latitud')['results']),
    'AU Melbourne cafés': lambda: ods('data.melbourne.vic.gov.au', 'cafes-and-restaurants-with-seating-capacity'), 'AU Melbourne negocios': lambda: ods('data.melbourne.vic.gov.au', 'business-establishments-with-address-and-industry-classification'), 'NZ escuelas': lambda: ckan('https://catalogue.data.govt.nz', 'schools directory', 5),
    'SG establecimientos': lambda: corto(js('https://api-open.data.gov.sg/v1/public/api/datasets/d_227473e811b09731e64725f140b77697/poll-download'), 400), 'SG hawker': lambda: corto(js('https://api-open.data.gov.sg/v1/public/api/datasets/d_4a086da0a5553be1d89383cd90d07ecd/poll-download'), 400), 'HK restaurantes': lambda: crudo('https://www.fehd.gov.hk/english/licensing/license/text/LP_Restaurants_EN.XML', 900),
    'JP Osaka/Kioto': lambda: ckan('https://www.geospatial.jp/ckan', '飲食店', 15), 'JP catálogo de datos (BODIK)': lambda: ckan('https://data.bodik.jp', '食品営業許可', 15), 'ZA Ciudad del Cabo': lambda: crudo('https://odp-cctegis.opendata.arcgis.com/api/search/v1/collections/dataset/items?q=libraries&limit=3', 900), 'KE salud': lambda: corto(js('https://api.kmhfr.health.go.ke/api/facilities/facilities/?format=json&page_size=2'), 700),
    'Mundo: healthsites': lambda: crudo('https://data.humdata.org/api/3/action/package_search?q=healthsites&rows=3', 700), 'Mundo: GeoNames': lambda: crudo('https://download.geonames.org/export/dump/cities500.zip', 60), 'Mundo: UNESCO': lambda: ods('data.unesco.org', 'whc001'), 'Mundo: AllThePlaces': lambda: corto(js('https://data.alltheplaces.xyz/runs/latest.json'), 700),
    'Mundo: Overture, versiones': lambda: ' '.join(re.findall(r'<Prefix>release/([^<]+)/</Prefix>', get('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/')[0].decode())),
}


def uno(k):
    try: return k, P[k]()
    except Exception as e: return k, f'NO: {type(e).__name__} {str(e)[:160]}'


if __name__ == '__main__':
    pide = sys.argv[1:]
    with cf.ThreadPoolExecutor(8) as ex:
        r = dict(ex.map(uno, [k for k in P if not pide or any(p in k for p in pide)]))
    for k in P:
        if k in r: print(f'== {k}: {r[k]}', flush=True)
