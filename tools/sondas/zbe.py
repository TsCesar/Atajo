"""Zonas de bajas emisiones: qué publica la DGT (DATEX II, licencia de atribución), Francia (base nacional) y qué hay en OpenStreetMap."""
import json, re, sys, time, urllib.request, urllib.parse, collections
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Atajo-datos/4.0; +https://github.com/TsCesar/Atajo)'}
def get(u, t=120, data=None): return urllib.request.urlopen(urllib.request.Request(u, headers=UA, data=data), timeout=t).read()
def prueba(n, f):
    print('\n###', n)
    try: f()
    except Exception as e: print('ERROR', type(e).__name__, str(e)[:300])
def dgt():
    p = json.loads(get('https://nap.dgt.es/api/3/action/package_show?id=zonas-de-bajas-emisiones'))['result']
    print(p.get('title'), p.get('license_title'), p.get('metadata_modified'), len(p['resources']))
    for r in p['resources']: print(' ', r['name'], '|', r['format'], '|', r['url'], '|', r.get('last_modified') or r.get('created'))
    vistos = 0
    for r in p['resources']:
        if vistos >= 4 or not re.search(r'Madrid|Barcelona|Valladolid|Zaragoza|Sevilla|Bilbao', r['name'] + r['url']): continue
        x = get(r['url']).decode('utf-8', 'replace'); vistos += 1
        print('\n==', r['name'], len(x)); print(x[:200]); y = re.sub(r'(<[^>]*posList[^>]*>)[^<]{120,}', r'\1…', x); print(y[:7000]); time.sleep(1)
def francia():
    d = json.loads(get('https://transport.data.gouv.fr/api/datasets?q=zfe')) if False else None
    for u in ('https://transport.data.gouv.fr/api/datasets',):
        l = json.loads(get(u, 200)); l = [x for x in l if re.search(r'faibles? [ée]missions|ZFE', x.get('title', '') + ' '.join(r.get('title') or '' for r in x.get('resources', [])), re.I)]
        for x in l[:10]:
            print(x['title'], x.get('licence'), x.get('updated'), x.get('id'))
            for r in x['resources'][:6]: print('   ', r.get('title'), r.get('format'), r.get('url'), r.get('updated'))
    b = [r for x in l for r in x['resources'] if 'aires' in (r.get('title') or '').lower() or 'aires' in (r.get('url') or '')]
    if b:
        g = json.loads(get(b[0]['url'], 200)); print('aires', len(g['features'])); print(json.dumps(g['features'][0]['properties'], ensure_ascii=False)[:1500]); print(collections.Counter(str(f['properties'].get('date_fin') or f['properties'].get('fin'))[:10] for f in g['features']).most_common(8)); print([ (f['properties'].get('id'), f['properties'].get('vp_critair'), f['properties'].get('pl_critair'), f['properties'].get('date_debut')) for f in g['features']][:40])
def osm():
    q = '[out:json][timeout:170];(relation["boundary"="low_emission_zone"];way["boundary"="low_emission_zone"];);out tags bb;'
    r = json.loads(get('https://overpass-api.de/api/interpreter', 200, ('data=' + urllib.parse.quote(q)).encode()))['elements']
    print(len(r), collections.Counter(e['type'] for e in r)); keys = collections.Counter(k for e in r for k in e['tags']); print(keys.most_common(60))
    for e in r[:60]: print(e['type'][0], e['id'], [round(v, 2) for v in e.get('bounds', {}).values()], {k: v for k, v in e['tags'].items() if k not in ('boundary', 'type', 'source', 'wikidata', 'wikipedia')})
prueba('DGT', dgt); prueba('Francia', francia); prueba('OpenStreetMap', osm)
