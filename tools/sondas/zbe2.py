"""Zonas de bajas emisiones de la DGT (https://nap.dgt.es/en/dataset/zonas-de-bajas-emisiones, CC BY 4.0): formato de los ficheros publicados. Y las de OpenStreetMap."""
import collections, json, re, time, urllib.parse, urllib.request
UA = {'User-Agent': 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)', 'Accept': '*/*'}
def get(u, t=120, data=None): return urllib.request.urlopen(urllib.request.Request(u, headers=UA, data=data), timeout=t).read()
B = 'https://infocar.dgt.es/datex2/v3/dgt/zbe/ControledZonePublication/'
def prueba(n, f):
    print('\n###', n)
    try: f()
    except Exception as e: print('ERROR', type(e).__name__, str(e)[:300])
def lista(): print(get(B).decode('utf-8', 'replace')[:6000])
def uno(n):
    x = get(B + n + '.xml').decode('utf-8', 'replace'); print(n, len(x))
    y = re.sub(r'(<[^>]*(?:posList|coordinates)[^>]*>)[^<]{160,}', r'\1…', x); print(y[:9000] if n == 'Madrid' else y[:2500])
def osm():
    q = '[out:json][timeout:170];(relation["boundary"="low_emission_zone"];way["boundary"="low_emission_zone"];);out tags bb;'
    r = json.loads(get('https://overpass-api.de/api/interpreter', 200, ('data=' + urllib.parse.quote(q)).encode()))['elements']
    print(len(r), collections.Counter(e['type'] for e in r)); keys = collections.Counter(k for e in r for k in e['tags']); print(keys.most_common(70))
    for e in [x for x in r if x['type'] == 'relation'] + [x for x in r if x['type'] == 'way' and 'highway' not in x['tags']][:40]: print(e['type'][0], e['id'], [round(v, 2) for v in e.get('bounds', {}).values()], {k: v[:80] for k, v in e['tags'].items() if k not in ('boundary', 'type', 'source', 'wikidata', 'wikipedia')})
prueba('Lista', lista)
for n in ('Madrid', 'Avila', 'Valladolid'): prueba(n, lambda: uno(n)); time.sleep(2)
prueba('OpenStreetMap', osm)
