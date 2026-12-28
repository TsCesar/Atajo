"""Catálogo turístico oficial de la provincia de León en los datos abiertos de la Junta (CC BY 4.0), para contrastar la guía:
monumentos, museos y los demás conjuntos de turismo que haya. Una línea JSON por sitio."""
import json, urllib.parse, urllib.request
B = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
def js(u):
    with urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Atajo (https://github.com/TsCesar/Atajo)'}), timeout=120) as r: return json.load(r)
vistos = {}
for q in ('turismo', 'monumento', 'museo', 'sendero', 'senda', 'mirador', 'espacio natural', 'ruta', 'camino de santiago', 'yacimiento', 'castillo', 'fiesta'):
    for x in js(f"{B}?limit=50&where={urllib.parse.quote(f'search(\"{q}\")')}")['results']:
        m = x['metas']['default']; vistos[x['dataset_id']] = (m.get('title'), m.get('records_count'), m.get('license'), str(m.get('modified'))[:10])
for k, v in sorted(vistos.items()): print('CONJUNTO', k, v)
def filas(ds, where):
    off = 0
    while True:
        r = js(f'{B}/{ds}/records?limit=100&offset={off}&where={urllib.parse.quote(where)}')
        yield from r['results']; off += 100
        if off >= r['total_count'] or off >= 9900: return
for ds in ('relacion-monumentos', 'museos'):
    c = [f['name'] for f in js(f'{B}/{ds}')['fields']]; print('CAMPOS', ds, c)
    prov = next((x for x in c if 'provincia' in x), None)
    n = 0
    for r in filas(ds, f'{prov} like "León" or {prov} like "LEÓN" or {prov} like "LEON"'):
        n += 1; g = next((v for v in r.values() if isinstance(v, dict) and v.get('lon')), {})
        print('SITIO', json.dumps({'c': ds, 'n': r.get('nombre') or r.get('nombre_entidad') or r.get('denominacion'), 't': r.get('tipomonumento') or r.get('tipo_monumento') or r.get('tipo'), 'cl': r.get('clasificacion'), 'm': r.get('poblacion_municipio') or r.get('municipio') or r.get('localidad'), 'x': g.get('lon'), 'y': g.get('lat')}, ensure_ascii=False))
    print('TOTAL', ds, n)
