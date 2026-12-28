"""Horarios de apertura de monumentos de la Junta de Castilla y León (CC BY 4.0): campos y ejemplos, y museos de León."""
import collections, json, urllib.parse, urllib.request
B = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
def js(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Atajo (https://github.com/TsCesar/Atajo)'}), timeout=180) as r: return json.load(r)
def todo(ds):
    with urllib.request.urlopen(urllib.request.Request(f'{B}/{ds}/exports/jsonl', headers={'User-Agent': 'Atajo (https://github.com/TsCesar/Atajo)'}), timeout=300) as r: return [json.loads(l) for l in r]
for ds in ('apertura-monumentos', 'registro-de-infraestructuras-culturales', 'museos'):
    l = todo(ds); m = js(f'{B}/{ds}')['metas']['default']
    print('CONJUNTO', ds, len(l), m.get('license'), m.get('modified'), str(m.get('description'))[:600])
    c = collections.Counter(k for r in l for k, v in r.items() if v not in (None, '', [])); print('CAMPOS', dict(c))
    for r in l[:6] + [r for r in l if 'León' in json.dumps(r, ensure_ascii=False)][:6]: print('FILA', json.dumps(r, ensure_ascii=False)[:1500])
