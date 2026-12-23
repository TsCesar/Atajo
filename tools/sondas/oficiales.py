#!/usr/bin/env python3
"""Fuentes oficiales y abiertas para Live Places y Explore: qué conjuntos hay, campos y volumen."""
import json, time, urllib.parse, urllib.request
UA = {'User-Agent': 'Atajo/3.0 (+https://github.com/TsCesar/Atajo; sonda)', 'Accept-Language': 'es'}
q = urllib.parse.quote
def get(u, timeout=90, h=None, data=None):
    return urllib.request.urlopen(urllib.request.Request(u, headers={**UA, **(h or {})}, data=data), timeout=timeout).read()
def show(name, f):
    t = time.time()
    try: r = f()
    except Exception as e: r = 'ERROR ' + str(e)[:200]
    print(f'\n### {name} ({time.time()-t:.1f} s)\n{r if isinstance(r, str) else json.dumps(r, ensure_ascii=False)}'[:3800], flush=True)
B = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
def ids():
    out, o = [], 0
    while True:
        j = json.loads(get(f'{B}?limit=100&offset={o}&select=dataset_id'))
        out += [x['dataset_id'] for x in j['results']]; o += 100
        if o >= j['total_count']: return ' '.join(out)
show('JCyL todos los conjuntos', ids)
for d in ('relacion-monumentos', 'apertura-monumentos', 'registro-de-turismo-de-castilla-y-leon'):
    show('JCyL ' + d, lambda: json.loads(get(f'{B}/{d}/records?limit=1&where={q("search(municipio,%22León%22)") if False else ""}'.replace('&where=', ''))))
show('JCyL turismo con coordenadas', lambda: json.loads(get(f'{B}/registro-de-turismo-de-castilla-y-leon/records?limit=0&where=' + q('gps_latitud is not null')))['total_count'])
show('JCyL turismo por tipo', lambda: json.loads(get(f'{B}/registro-de-turismo-de-castilla-y-leon/records?limit=40&select=establecimiento,count(*)&group_by=establecimiento')))
show('Cataluña equipamientos', lambda: get('https://analisi.transparenciacatalunya.cat/resource/8gmd-gz7i.json?$limit=1').decode())
show('Cataluña equipamientos total', lambda: get('https://analisi.transparenciacatalunya.cat/resource/8gmd-gz7i.json?$select=count(*)').decode())
show('Madrid censo de locales', lambda: [ (r['name'], r['format'], r['url'], r.get('size')) for r in json.loads(get('https://datos.madrid.es/egob/catalogo.json?_pageSize=1')).get('result', {}).get('items', [])] )
show('Madrid CKAN locales', lambda: get('https://datos.madrid.es/api/3/action/package_search?q=censo%20de%20locales&rows=3').decode()[:3000])
show('Barcelona locales', lambda: [(x['name'], [(r['name'], r['format'], r['url']) for r in x['resources']][-2:]) for x in json.loads(get('https://opendata-ajuntament.barcelona.cat/data/api/3/action/package_search?q=cens%20locals%20planta%20baixa&rows=3'))['result']['results']])
W = 'https://qlever.dev/api/wikidata'
P = 'PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wikibase: <http://wikiba.se/ontology#> PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX schema: <http://schema.org/> '
def ql(s, n=6):
    b = get(W, h={'Accept': 'text/tab-separated-values', 'Content-Type': 'application/sparql-query'}, data=(P + s).encode(), timeout=170)
    l = b.decode().split('\n'); return f'{len(l)-2} filas, {len(b)} bytes\n' + '\n'.join(l[:n])
show('QLever España: enlaces', lambda: ql('SELECT ?i ?links ?c WHERE { ?i wdt:P17 wd:Q29 . ?i wdt:P625 ?c . ?i wikibase:sitelinks ?links }'))
show('QLever España: imagen', lambda: ql('SELECT ?i ?img WHERE { ?i wdt:P17 wd:Q29 . ?i wdt:P625 ?c . ?i wdt:P18 ?img }'))
show('QLever España: nombre y descripción', lambda: ql('SELECT ?i ?n ?d WHERE { ?i wdt:P17 wd:Q29 . ?i wdt:P625 ?c . ?i rdfs:label ?n FILTER (lang(?n) = "es") OPTIONAL { ?i schema:description ?d FILTER (lang(?d) = "es") } }'))
show('QLever clases de museo', lambda: ql('SELECT (COUNT(DISTINCT ?c) AS ?n) WHERE { ?c wdt:P279* wd:Q33506 }'))
show('QLever León 10 km con protección', lambda: ql('SELECT ?i ?h WHERE { ?i wdt:P131 wd:Q15699 . ?i wdt:P1435 ?h }', 12))
show('QLever artículos en español', lambda: ql('SELECT ?i ?a WHERE { ?i wdt:P17 wd:Q29 . ?i wdt:P625 ?c . ?a schema:about ?i . ?a schema:isPartOf <https://es.wikipedia.org/> }'))
show('Géoplateforme límites', lambda: get('https://data.geopf.fr/geocodage/getCapabilities').decode()[:500])
show('OpenStreetMap notas anónimas', lambda: get('https://api.openstreetmap.org/api/0.6/capabilities.json').decode())
show('Francia turismo (DATAtourisme)', lambda: get('https://www.data.gouv.fr/api/1/datasets/?q=datatourisme&page_size=2').decode()[:1200])
