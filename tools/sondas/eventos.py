"""Agendas culturales abiertas: qué dan, con qué campos y cuántos actos futuros con posición."""
import json, urllib.request, urllib.parse, datetime as D
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/json'}
def get(u, n=None):
    r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60); b = r.read(n) if n else r.read()
    return r, b
hoy = D.date.today().isoformat()
def ver(nombre, u, f=None):
    print(f'\n=== {nombre}\n{u}')
    try:
        r, b = get(u); print(r.status, r.headers.get('content-type'), len(b), 'CORS:', r.headers.get('access-control-allow-origin'))
        j = json.loads(b); (f or (lambda x: print(json.dumps(x, ensure_ascii=False)[:1800])))(j)
    except Exception as e: print('ERROR', e)
ods = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
ver('JCyL: catálogo «agenda»', ods + '?' + urllib.parse.urlencode({'where': 'search("agenda cultural")', 'limit': 10}), lambda j: [print(x['dataset_id'], x['metas']['default'].get('title'), x['metas']['default'].get('license'), x['metas']['default'].get('records_count'), x['metas']['default'].get('modified')) for x in j['results']])
for ds in ('eventos-de-la-agenda-cultural-categorizados-y-geolocalizados',):
    ver('JCyL: actos', f'{ods}/{ds}/records?' + urllib.parse.urlencode({'where': f'fecha_inicio>=date\'{hoy}\'', 'limit': 3}))
    ver('JCyL: actos con posición', f'{ods}/{ds}/records?' + urllib.parse.urlencode({'where': f'fecha_inicio>=date\'{hoy}\' and latitud is not null', 'limit': 1}), lambda j: print(j.get('total_count')))
ver('Euskadi: Kulturklik próximos', 'https://api.euskadi.eus/culture/events/v1.0/events/upcoming?_elements=3&_page=1')
ver('Madrid: agenda 100 días', 'https://datos.madrid.es/egob/catalogo/206974-0-agenda-eventos-culturales-100.json', lambda j: (print(len(j['@graph'])), print(json.dumps(j['@graph'][:2], ensure_ascii=False)[:2500])))
ver('Barcelona: agenda', 'https://opendata-ajuntament.barcelona.cat/data/api/action/package_show?id=agenda-cultural', lambda j: [print(x['name'], x['format'], x['url'], x.get('datastore_active')) for x in j['result']['resources']])
ver('Cataluña: agenda cultural', 'https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json?' + urllib.parse.urlencode({'$limit': 2, '$where': f"data_inici >= '{hoy}'"}))
ver('Cataluña: total futuro', 'https://analisi.transparenciacatalunya.cat/resource/rhpv-yr4f.json?' + urllib.parse.urlencode({'$select': 'count(*)', '$where': f"data_inici >= '{hoy}' and latitud is not null"}))
ver('Francia: OpenAgenda pública', 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records?' + urllib.parse.urlencode({'where': f"firstdate_begin>=date'{hoy}' and location_coordinates is not null", 'limit': 2}))
ver('París: que faire', 'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/que-faire-a-paris-/records?' + urllib.parse.urlencode({'limit': 1}))
