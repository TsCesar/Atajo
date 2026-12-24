"""Avisar de radares al conducir: lo que dice el texto oficial de España, Francia, Alemania y Suiza (y lo que se pueda de otros)."""
import html, json, re, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Atajo-datos/3.0; +https://github.com/TsCesar/Atajo)', 'Accept-Language': 'es,fr;q=0.8,de;q=0.7,en;q=0.5'}
def get(u, acc='*/*'):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Accept': acc}), timeout=60); return r.read().decode('utf8', 'replace'), r.geturl()
limpio = lambda x: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?s)<(script|style).*?</\1>', ' ', x)))).strip()
def busca(n, u, claves, ancho=700, acc='text/html'):
    try:
        x, f = get(u, acc); t = limpio(x); print(f'\n@@ {n} · {f} · {len(t)}')
        for k in claves:
            for m in list(re.finditer(k, t, re.I))[:2]: print('  --', k, ':', t[max(0, m.start() - 200):m.start() + ancho])
    except Exception as e: print('\n@@', n, u, 'ERROR', str(e)[:200])
try:
    x, _ = get('https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/BOE-A-2015-11722/texto/bloque/a13', 'application/xml')
    vs = re.findall(r'<version ([^>]*)>(.*?)</version>', x, re.S); print('@@ España, RDL 6/2015 art. 13', vs[-1][0] if vs else '', '\n', (lambda t: t[t.find('6. Se prohíbe'):][:900] if '6. Se prohíbe' in t else t[2600:6000])(limpio(vs[-1][1] if vs else x)))
except Exception as e: print('España ERROR', e)
busca('Alemania, StVO § 23', 'https://www.gesetze-im-internet.de/stvo_2013/__23.html', ['Verkehrsüberwachungsmaßnahmen'], 1100)
busca('Alemania, ministerio', 'https://www.bmv.de/SharedDocs/DE/Artikel/StV/Strassenverkehr/stvo-novelle-sachinformationen.html', ['Blitzer', 'Verkehrsüberwachung'], 700)
busca('Alemania, policía', 'https://www.bussgeldkatalog.org/blitzer-app/', ['23', 'Blitzer-App'], 500)
busca('Francia, sécurité routière', 'https://www.securite-routiere.gouv.fr/radars', ['avertisseur', 'zones? de danger'])
busca('Francia, Cerema/legislación abierta', 'https://www.legifrance.gouv.fr/loda/id/JORFTEXT000025088143', ['localisation'])
q = 'PREFIX jolux: <http://data.legilux.public.lu/resource/ontology/jolux#> PREFIX skos: <http://www.w3.org/2004/02/skos/core#> SELECT ?exp ?url WHERE { <https://fedlex.data.admin.ch/eli/cc/1959/679_705_685> ^jolux:isMemberOf ?c . ?c jolux:isRealizedBy ?exp . ?exp jolux:language <http://publications.europa.eu/resource/authority/language/DEU> . ?exp jolux:isEmbodiedBy ?m . ?m jolux:isExemplifiedBy ?url . FILTER(CONTAINS(STR(?url), "html")) } ORDER BY DESC(?exp) LIMIT 3'
try:
    r = json.loads(get('https://fedlex.data.admin.ch/sparqlendpoint?format=json&query=' + urllib.request.quote(q), 'application/sparql-results+json')[0]); l = [b['url']['value'] for b in r['results']['bindings']]; print('\n@@ Fedlex', l)
    for u in l[:1]: busca('Suiza, texto', u, [r'98\s*a\b', 'behördliche Kontrolle des Strassenverkehrs', 'Verkehrskontrollen'], 1700)
except Exception as e: print('Fedlex ERROR', str(e)[:200])
