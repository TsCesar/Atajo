"""Qué campos traen los monumentos y los museos de Castilla y León y cuántos vienen rellenos."""
import collections, json, urllib.parse, urllib.request
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
J = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=200).read().decode('utf8')
r = json.loads(get(f'{J}?limit=60&select=dataset_id&where=' + urllib.parse.quote('search("museo") or search("monumento") or search("turismo") or search("patrimonio")')))
print([x['dataset_id'] for x in r['results']])
for d in ('relacion-monumentos', *[x['dataset_id'] for x in r['results'] if 'museo' in x['dataset_id']][:4]):
    try: l = json.loads(get(f'{J}/{d}/exports/json'))
    except Exception as e: print(d, e); continue
    c = collections.Counter(k for x in l for k, v in x.items() if v not in (None, '', [])); print('\n###', d, len(l), dict(c))
    for k in c:
        if any(w in k for w in ('horar', 'tarif', 'preci', 'web', 'url', 'telef', 'visit', 'acces')): print(k, [str(x[k])[:300] for x in l if x.get(k)][:4])
