"""Qué campos traen los registros oficiales de locales y turismo con licencia abierta, antes de escribir su lector."""
import csv, io, json, sys, urllib.request, urllib.parse, collections
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Atajo-datos/3.0; +https://github.com/TsCesar/Atajo)'}
def get(u, t=300, enc='utf-8'): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t).read().decode(enc, 'replace')
def prueba(n, f):
    print('\n###', n)
    try: f()
    except Exception as e: print('ERROR', type(e).__name__, str(e)[:300])
def madrid():
    p = json.loads(get('https://datos.madrid.es/api/3/action/package_show?id=200085-0-censo-locales'))['result']
    print(p.get('license_title'), p.get('metadata_modified'))
    for r in p['resources']: print(' ', r['format'], r['name'][:80], r['url'][:160], r.get('last_modified'))
    for r in p['resources']:
        if r['format'].upper() == 'CSV' and 'activ' in (r['url'] + r['name']).lower():
            t = get(r['url'], 500).lstrip('\ufeff'); d = csv.DictReader(io.StringIO(t), delimiter=';'); l = list(d); print(len(l), 'filas'); print(l[0]); print(l[5000])
            print(collections.Counter(x.get('desc_situacion_local') for x in l).most_common(12)); print(collections.Counter(x.get('desc_epigrafe') for x in l if (x.get('desc_situacion_local') or '').strip() == 'Abierto').most_common(170)); break
def barcelona():
    for q in ('cens-locals-planta-baixa-act-economica', 'cens-activitats-comercials'):
        p = json.loads(get(f'https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_show?id={q}'))['result']; print(p.get('license_title'), p.get('metadata_modified'))
        for r in p['resources']: print(' ', r['format'], r['name'][:80], r['id'], r.get('last_modified'))
    r = json.loads(get('https://opendata-ajuntament.barcelona.cat/data/api/3/action/datastore_search?resource_id=38babeec-5c47-43d3-84e7-b13a4b89004f&limit=20000'))['result']['records']; print(r[0]); print(collections.Counter(x.get('Nom_Activitat') for x in r).most_common(80)); print(collections.Counter(x.get('Nom_Principal_Activitat') for x in r))
def andalucia():
    p = json.loads(get('https://www.juntadeandalucia.es/datosabiertos/portal/api/3/action/package_show?id=openrta'))['result']; print(p.get('license_title'), p.get('metadata_modified'))
    for r in p['resources']: print(' ', r['format'], r['name'][:80], r['url'][:160])
    u = next(r['url'] for r in p['resources'] if r['format'] == 'CSV'); csv.field_size_limit(1 << 30); d = csv.DictReader(io.StringIO(get(u, 400).lstrip('\ufeff')), delimiter='|'); l = list(d); print(len(l)); print({k: str(v)[:80] for k, v in l[0].items()}); print({k: str(v)[:80] for k, v in l[2000].items()})
    print(collections.Counter(str(x.get('object_type_id'))[:60] for x in l).most_common(30)); print(sum(bool(x.get('coord_x')) for x in l), 'con coordenadas', collections.Counter(x.get('srid') for x in l).most_common(5))
def valencia():
    for q in ('turisme establiments', 'registro turismo comunitat valenciana', 'restaurantes comunitat valenciana'):
        r = json.loads(get('https://dadesobertes.gva.es/api/3/action/package_search?rows=8&q=' + urllib.parse.quote(q)))['result']['results']
        for x in r: print(' ', x['name'], '·', x['title'][:80], '·', [(y['format'], y['url'][:110]) for y in x['resources']][:3])
def otros():
    for n, u in (('Canarias', 'https://datos.canarias.es/catalogos/general/api/3/action/package_search?rows=8&q=establecimientos+turisticos'), ('Aragón', 'https://opendata.aragon.es/ckan/api/3/action/package_search?rows=8&q=alojamientos+turisticos'), ('Navarra', 'https://datosabiertos.navarra.es/api/3/action/package_search?rows=8&q=turismo+establecimientos'), ('Zaragoza', 'https://www.zaragoza.es/sede/servicio/catalogo.json?q=comercio&rows=8'), ('Galicia', 'https://abertos.xunta.gal/api/3/action/package_search?rows=8&q=turismo'), ('Málaga', 'https://datosabiertos.malaga.eu/api/3/action/package_search?rows=8&q=locales+comerciales'), ('datos.gob.es', 'https://datos.gob.es/apidata/catalog/dataset/title/censo%20de%20locales.json?_pageSize=20'), ('datos.gob.es turismo', 'https://datos.gob.es/apidata/catalog/dataset/title/registro%20de%20turismo.json?_pageSize=20')):
        try:
            j = json.loads(get(u, 60)); r = j.get('result', {}); l = r.get('results') or r.get('items') or r.get('result') or []
            print(' ', n, [(str(x.get('name') or x.get('_about') or x.get('title'))[-90:], [(y.get('format'), str(y.get('url') or y.get('accessURL'))[:100]) for y in (x.get('resources') or x.get('distribution') or []) if isinstance(y, dict)][:3]) for x in l][:8])
        except Exception as e: print(' ', n, 'ERROR', str(e)[:160])
def reino_unido():
    r = urllib.request.Request('https://api.ratings.food.gov.uk/Authorities', headers={**UA, 'x-api-version': '2', 'accept': 'application/json'}); j = json.load(urllib.request.urlopen(r, timeout=60)); a = j['authorities']; print(len(a), a[0]); print(sum(x.get('EstablishmentCount', 0) for x in a), 'establecimientos')
for n, f in (('Madrid', madrid), ('Barcelona', barcelona), ('Andalucía', andalucia), ('Comunitat Valenciana', valencia), ('Otros', otros), ('Reino Unido', reino_unido)): prueba(n, f)
