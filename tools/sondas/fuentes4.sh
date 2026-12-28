#!/usr/bin/env bash
# Qué campos tienen unas fuentes candidatas para el juego precintado. Solo nombres de campos y cuántos registros hay: ningún caso.
python3 - <<'PY'
import json, urllib.request, urllib.parse, re, io, gzip, zipfile
def get(u, t=90, h=None): return urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(u, safe=':/?&=%$,()\'*+;@!~[]#'), headers={'User-Agent': 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)', **(h or {})}), timeout=t).read()
def prueba(n, f):
    try: print(n, '→', f(), flush=True)
    except Exception as e: print(n, 'ERROR', type(e).__name__, str(e)[:160], flush=True)
j = lambda u, **k: json.loads(get(u, **k).decode('utf-8-sig'))
prueba('San Francisco', lambda: [c['fieldName'] for c in j('https://data.sfgov.org/api/views/g8m3-pdis.json')['columns']])
prueba('San Francisco, un registro', lambda: list(j('https://data.sfgov.org/resource/g8m3-pdis.json?$limit=1')[0]))
prueba('San Francisco, actividades', lambda: j('https://data.sfgov.org/resource/g8m3-pdis.json?$select=naic_code_description,count(1)&$group=naic_code_description&$order=count(1) DESC&$limit=12'))
def tw(k):
    b = get(f'https://media.taiwan.net.tw/XMLReleaseALL_public/{k}_C_f.json'); x = json.loads(b.decode('utf-8-sig')); l = x['XML_Head']['Infos']['Info']; return len(l), list(l[0])
prueba('Taiwán, restaurantes', lambda: tw('restaurant')); prueba('Taiwán, lugares', lambda: tw('scenic_spot'))
def cl(): l = j('https://midas.minsal.cl/farmacia_v2/WS/getLocales.php'); return len(l), list(l[0])
prueba('Chile, farmacias', cl)
prueba('Japón, BODIK', lambda: [(x['title'][:40], x['organization']['title'][:20] if x.get('organization') else '', [r.get('format') for r in x['resources']][:3], x['resources'][0]['url'][:140] if x['resources'] else '') for x in j('https://data.bodik.jp/api/3/action/package_search?q=食品営業許可&rows=12')['result']['results']])
prueba('Recife', lambda: [(x['name'], [r.get('format') for r in x['resources']][:4]) for x in j('http://dados.recife.pe.gov.br/api/3/action/package_search?q=turismo&rows=20')['result']['results']])
prueba('Ámsterdam', lambda: list(j('https://api.data.amsterdam.nl/v1/horeca/exploitatievergunning?_format=json&_pageSize=2')['_embedded']['exploitatievergunning'][0]))
prueba('Ciudad del Cabo', lambda: [(x['attributes']['name'], x['attributes'].get('url')) for x in j('https://hub.arcgis.com/api/v3/datasets?q=city%20of%20cape%20town%20facilities&page[size]=12')['data']])
prueba('Corea, tiendas históricas', lambda: j('https://www.data.go.kr/catalog/15083033/openapi.json').get('name'))
prueba('Kenia, centros de salud', lambda: j('https://kmhfr.health.go.ke/api/facilities/material/?format=json&page_size=1').get('count'))
prueba('Uruguay, farmacias', lambda: [(x['name'], [r.get('format') for r in x['resources']][:4]) for x in j('https://catalogodatos.gub.uy/api/3/action/package_search?q=farmacias&rows=8')['result']['results']])
prueba('Buenos Aires, oferta gastronómica', lambda: [(x['name'], [r.get('format') for r in x['resources']][:4]) for x in j('https://data.buenosaires.gob.ar/api/3/action/package_search?q=gastronomica&rows=5')['result']['results']])
prueba('Colombia, turismo', lambda: [(r['resource']['name'][:60], r['resource']['id'], [c for c in r['resource']['columns_field_name'] if re.search('lat|lon|geo|punto', c)][:4]) for r in j('https://api.us.socrata.com/api/catalog/v1?domains=www.datos.gov.co&q=establecimientos%20comerciales%20latitud&limit=14')['results']])
prueba('Nueva Zelanda, locales de comida', lambda: [(x['attributes']['name'], x['attributes'].get('url')) for x in j('https://hub.arcgis.com/api/v3/datasets?q=food%20premises%20new%20zealand&page[size]=10')['data']])
prueba('India, Tamil Nadu', lambda: [(x['attributes']['name'], x['attributes'].get('source')) for x in j('https://hub.arcgis.com/api/v3/datasets?q=hospitals%20india&page[size]=10')['data']])
PY
