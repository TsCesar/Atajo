#!/usr/bin/env python3
"""Lugares de Wikidata de un país (CC0): importancia, tipo, imagen de Commons, descripción, protección y artículo.

Uso: wikidata.py <carpeta> <CC,CC,…>   →  <carpeta>/wd-<CC>.ndjson
Consulta QLever (copia de Wikidata de la Universidad de Friburgo, https://qlever.dev), una petición por dato
y país, con identificación. Si falla, el flujo sigue con lo que tenga: es información complementaria.
"""
import json, os, random, re, sys, time, urllib.request, urllib.parse

URL = 'https://qlever.dev/api/wikidata'
PRE = ('PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wikibase: <http://wikiba.se/ontology#> '
       'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX schema: <http://schema.org/> ')
HERE = os.path.dirname(os.path.abspath(__file__))
# [clase, tipo de visita, categoría], de lo más concreto a lo más general: manda la primera que tenga
CLASSES = json.load(open(f'{HERE}/clases.json'))
LOCAL = {'ES': ['ca', 'gl', 'eu'], 'PT': ['pt'], 'FR': ['fr'], 'IT': ['it'], 'DE': ['de'], 'AT': ['de'], 'CH': ['de', 'fr', 'it'], 'BE': ['fr', 'nl'], 'NL': ['nl'], 'PL': ['pl'], 'CZ': ['cs'], 'GR': ['el'], 'HR': ['hr'], 'SI': ['sl'], 'HU': ['hu'], 'RO': ['ro'], 'SE': ['sv'], 'DK': ['da'], 'NO': ['nb'], 'FI': ['fi'], 'TR': ['tr'], 'BR': ['pt'], 'AD': ['ca'], 'MA': ['fr', 'ar'], 'JP': ['ja'], 'LU': ['fr', 'de'], 'IS': ['is'], 'EE': ['et'], 'LV': ['lv'], 'LT': ['lt'], 'SK': ['sk'], 'BG': ['bg'], 'RS': ['sr'], 'UA': ['uk']}


def ask(sparql, tries=8):
    for t in range(tries):
        try:
            r = urllib.request.Request(URL, data=(PRE + sparql).encode(), headers={'Accept': 'text/tab-separated-values', 'Content-Type': 'application/sparql-query', 'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'})
            with urllib.request.urlopen(r, timeout=300) as f:
                next(f)
                for line in f:
                    yield line.decode('utf-8').rstrip('\n').split('\t')
            return
        except Exception as e:  # noqa: BLE001
            print('  reintento', t + 1, str(e)[:120], file=sys.stderr)
            time.sleep(min(150, 15 * (t + 1)) + 25 * random.random())
    raise RuntimeError('QLever no responde')


qid = lambda s: s[s.rfind('/') + 1:-1]
lit = lambda s: re.sub(r'\\(.)', lambda m: {'n': ' ', 't': ' '}.get(m[1], m[1]), s[1:s.rfind('"')]) if s.startswith('"') else s


HISTORIC = re.compile(r'conjunto hist|casco (antiguo|hist|viejo)|centro hist|sitio hist|zona arqueol|yacimiento|old town|historic (district|cent)|centre ancien|centro storico|altstadt')
NOWHERE = re.compile(r'(ruta|itinerario|camino|sendero|red|v[ií]a verde|carretera|l[ií]nea|canal|r[ií]o)\b(?!.*\b(puente|museo|edificio)\b)', re.I)


def country(cc, out):
    t0 = time.time()
    c = next((r[0] for r in ask(f'SELECT ?c WHERE {{ ?c wdt:P297 "{cc}" }}')), None)
    if not c:
        return print(cc, 'sin entidad en Wikidata')
    c = 'wd:' + qid(c)
    base = f'?i wdt:P17 {c} . ?i wdt:P625 ?c .'
    it = {}
    roots = ' '.join('wd:' + q for q, _, _ in CLASSES)
    kinds = {}
    for r in ask(f'SELECT DISTINCT ?i ?root WHERE {{ VALUES ?root {{ {roots} }} ?k wdt:P279* ?root . ?i wdt:P31 ?k . ?i wdt:P17 {c} }}'):
        kinds.setdefault(qid(r[0]), set()).add(qid(r[1]))
    her = {}
    for r in ask(f'SELECT ?i ?h WHERE {{ {base} ?i wdt:P1435 ?h }}'):
        her.setdefault(qid(r[0]), set()).add(qid(r[1]))
    for r in ask(f'SELECT ?i ?l ?c WHERE {{ {base} ?i wikibase:sitelinks ?l }}'):
        q = qid(r[0])
        if q in it or (q not in kinds and q not in her):
            continue
        m = re.search(r'\(([-\d.]+) ([-\d.]+)\)', r[2])
        if m:
            it[q] = {'q': q, 'l': int(lit(r[1]).split('^')[0] or 0), 'x': round(float(m[1]), 5), 'y': round(float(m[2]), 5)}
    for r in ask(f'SELECT ?i ?m WHERE {{ {base} ?i wdt:P18 ?m }}'):
        q = qid(r[0])
        if q in it and 'img' not in it[q]:
            it[q]['img'] = urllib.parse.unquote(r[1][r[1].rfind('/') + 1:-1])
    for lang in ['es', *LOCAL.get(cc, []), 'en', 'fr']:
        for r in ask(f'SELECT ?i ?n WHERE {{ {base} ?i rdfs:label ?n FILTER (lang(?n) = "{lang}") }}'):
            q = qid(r[0])
            if q in it:
                it[q].setdefault('n', lit(r[1])[:120])
                if lang != 'es' and lit(r[1]) != it[q]['n']:
                    a = it[q].setdefault('alt', [])
                    if len(a) < 3 and lit(r[1]) not in a:
                        a.append(lit(r[1])[:80])
    for r in ask(f'SELECT ?i ?d WHERE {{ {base} ?i schema:description ?d FILTER (lang(?d) = "es") }}'):
        q = qid(r[0])
        if q in it:
            it[q].setdefault('d', lit(r[1])[:140])
    for r in ask(f'SELECT ?i ?w WHERE {{ {base} ?i wdt:P856 ?w }}'):
        q = qid(r[0])
        if q in it:
            it[q].setdefault('w', r[1].strip('<>')[:120])
    for wiki in ['es', *LOCAL.get(cc, []), 'en']:
        for r in ask(f'SELECT ?i ?a WHERE {{ {base} ?a schema:about ?i . ?a schema:isPartOf <https://{wiki}.wikipedia.org/> }}'):
            q = qid(r[0])
            if q in it:
                it[q].setdefault('a', f'{wiki}:' + urllib.parse.unquote(r[1].strip('<>').split('/wiki/')[-1]).replace('_', ' '))
    n = 0
    with open(f'{out}/wd-{cc}.ndjson', 'w', encoding='utf-8') as f:
        for q, v in it.items():
            if not v.get('n') or re.fullmatch(r'Q\d+', v['n']):
                continue
            v['k'], v['c'] = next(((k, c) for x, k, c in CLASSES if x in kinds.get(q, ())), ('otro', 'historic:heritage'))
            if q in her:
                v['h'] = sorted(her[q])[:4]
            # «castillo de León» → «Castillo de León»
            if v['n'][:1].islower() and v['n'][1:2].islower():
                v['n'] = v['n'][0].upper() + v['n'][1:]
            t = f"{v['n']} {v.get('d', '')}".lower()
            # Un casco histórico está protegido como espacio, pero no es naturaleza
            if v['k'] == 'naturaleza' and HISTORIC.search(t):
                v['k'], v['c'] = 'historia', 'historic:district'
            # Nombres de boletín oficial («Determinadas zonas de la ciudad»): vale más la descripción
            if re.match(r'determinad[ao]s ', v['n'], re.I) and re.match(r'(conjunto|sitio|zona|casco)', v.get('d', ''), re.I):
                v['n'] = v['d']
            # Ni las rutas, que no están en un punto, ni las marcas de los topógrafos
            if NOWHERE.match(v.get('d', '')) or 'vértice geodésico' in t:
                continue
            # Sin artículo, imagen ni protección no aporta nada a una guía
            if not v['l'] and 'img' not in v and 'h' not in v:
                continue
            f.write(json.dumps(v, ensure_ascii=False) + '\n')
            n += 1
    print(f'{cc}: {n} lugares de Wikidata en {time.time() - t0:.0f} s', flush=True)


LINKS = 12  # en cuántas Wikipedias como mínimo para salir en el paquete del mundo


def world(out):
    """Lo más conocido de todo el mundo (paquete ZZ): monumentos y parajes que están en muchas Wikipedias, el Patrimonio
    Mundial entero y los aeropuertos con su código. Sirve para buscar «Parque nacional Sangay» o «SVG» desde cualquier
    sitio, también donde no hay paquete del país."""
    t0 = time.time()
    names = {}
    for r in ask('SELECT ?c ?n WHERE { ?c wdt:P297 ?x . ?c rdfs:label ?n FILTER (lang(?n) = "es") }'):
        names.setdefault(qid(r[0]), lit(r[1]))
    it, kinds, her = {}, {}, {}
    roots = ' '.join('wd:' + q for q, _, _ in CLASSES)
    big = f'?i wikibase:sitelinks ?l . FILTER (?l >= {LINKS})'
    for r in ask(f'SELECT DISTINCT ?i ?root WHERE {{ VALUES ?root {{ {roots} }} ?k wdt:P279* ?root . ?i wdt:P31 ?k . {big} }}'):
        kinds.setdefault(qid(r[0]), set()).add(qid(r[1]))
    for r in ask('SELECT ?i WHERE { ?i wdt:P1435 wd:Q9259 }'):
        her.setdefault(qid(r[0]), set()).add('Q9259')
    print(f'  {len(kinds)} con clase, {len(her)} del Patrimonio Mundial, {time.time() - t0:.0f} s', flush=True)
    point = lambda s: re.search(r'\(([-\d.]+) ([-\d.]+)\)', s)
    for cond in (big, '?i wdt:P1435 wd:Q9259 . ?i wikibase:sitelinks ?l .'):
        for r in ask(f'SELECT ?i ?l ?c ?p WHERE {{ {cond} ?i wdt:P625 ?c . OPTIONAL {{ ?i wdt:P17 ?p }} }}'):
            q = qid(r[0])
            m = point(r[2])
            if q in it or not m or (q not in kinds and q not in her):
                continue
            it[q] = {'q': q, 'l': int(lit(r[1]).split('^')[0] or 0), 'x': round(float(m[1]), 5), 'y': round(float(m[2]), 5), 't': names.get(qid(r[3]) if len(r) > 3 and r[3] else '', '')}
    air = {}
    for r in ask('SELECT ?i ?a ?c ?l ?p WHERE { ?i wdt:P238 ?a . ?i wdt:P625 ?c . ?i wikibase:sitelinks ?l . OPTIONAL { ?i wdt:P17 ?p } }'):
        q = qid(r[0])
        m = point(r[2])
        if m and q not in air and re.fullmatch(r'[A-Z]{3}', lit(r[1])):
            air[q] = {'q': q, 'l': int(lit(r[3]).split('^')[0] or 0), 'x': round(float(m[1]), 5), 'y': round(float(m[2]), 5), 't': names.get(qid(r[4]) if len(r) > 4 and r[4] else '', ''), 'iata': lit(r[1])}
    for r in ask('SELECT ?i ?n WHERE { ?i wdt:P238 ?a . ?i wdt:P931 ?s . ?s rdfs:label ?n FILTER (lang(?n) = "es") }'):
        q = qid(r[0])
        if q in air:
            air[q].setdefault('ciudad', lit(r[1]))
    it.update(air)
    print(f'  {len(it)} con posición, {len(air)} aeropuertos, {time.time() - t0:.0f} s', flush=True)
    for cond in (big, '?i wdt:P1435 wd:Q9259 .', '?i wdt:P238 ?a .'):
        for lang in ('es', 'en', 'fr', 'de', 'pt', 'it'):
            for r in ask(f'SELECT ?i ?n WHERE {{ {cond} ?i wdt:P625 ?c . ?i rdfs:label ?n FILTER (lang(?n) = "{lang}") }}'):
                q = qid(r[0])
                if q in it:
                    n = lit(r[1])[:120]
                    if 'n' not in it[q]:
                        it[q]['n'] = n
                    elif n != it[q]['n']:
                        a = it[q].setdefault('alt', [])
                        if len(a) < 4 and n not in a:
                            a.append(n[:80])
        for r in ask(f'PREFIX skos: <http://www.w3.org/2004/02/skos/core#> SELECT ?i ?n WHERE {{ {cond} ?i wdt:P625 ?c . ?i skos:altLabel ?n FILTER (lang(?n) = "es") }}'):
            q = qid(r[0])
            if q in it:
                a = it[q].setdefault('alt', [])
                if len(a) < 6 and lit(r[1]) not in a and lit(r[1]) != it[q].get('n'):
                    a.insert(0, lit(r[1])[:80])
        for r in ask(f'SELECT ?i ?d WHERE {{ {cond} ?i wdt:P625 ?c . ?i schema:description ?d FILTER (lang(?d) = "es") }}'):
            q = qid(r[0])
            if q in it:
                it[q].setdefault('d', lit(r[1])[:140])
        for r in ask(f'SELECT ?i ?m WHERE {{ {cond} ?i wdt:P625 ?c . ?i wdt:P18 ?m }}'):
            q = qid(r[0])
            if q in it and 'img' not in it[q]:
                it[q]['img'] = urllib.parse.unquote(r[1][r[1].rfind('/') + 1:-1])
        for r in ask(f'SELECT ?i ?a WHERE {{ {cond} ?i wdt:P625 ?c . ?a schema:about ?i . ?a schema:isPartOf <https://es.wikipedia.org/> }}'):
            q = qid(r[0])
            if q in it:
                it[q].setdefault('a', 'es:' + urllib.parse.unquote(r[1].strip('<>').split('/wiki/')[-1]).replace('_', ' '))
    n = 0
    with open(f'{out}/wd-ZZ.ndjson', 'w', encoding='utf-8') as f:
        for q, v in it.items():
            if not v.get('n') or re.fullmatch(r'Q\d+', v['n']):
                continue
            t = f"{v['n']} {v.get('d', '')}".lower()
            if 'iata' in v:
                v['k'], v['c'] = 'transporte', 'aeroway:aerodrome'
                x = v.pop('iata')
                city = v.pop('ciudad', '')
                v['alt'] = [f'{x} airport', f'Aeropuerto {x}'] + ([f'Aeropuerto de {city}', f'{city} Airport'] if city else []) + v.get('alt', [])[:3]
                v['iata'] = x
            else:
                v['k'], v['c'] = next(((k, c) for y, k, c in CLASSES if y in kinds.get(q, ())), ('historia', 'historic:heritage'))
                if v['k'] == 'naturaleza' and HISTORIC.search(t):
                    v['k'], v['c'] = 'historia', 'historic:district'
                if NOWHERE.match(v.get('d', '')) or 'vértice geodésico' in t:
                    continue
            if v['n'][:1].islower() and v['n'][1:2].islower():
                v['n'] = v['n'][0].upper() + v['n'][1:]
            if q in her:
                v['h'] = ['Q9259']
            f.write(json.dumps(v, ensure_ascii=False) + '\n')
            n += 1
    print(f'ZZ: {n} lugares del mundo en {time.time() - t0:.0f} s', flush=True)


if __name__ == '__main__':
    os.makedirs(sys.argv[1], exist_ok=True)
    for x in sys.argv[2].split(','):
        try:
            world(sys.argv[1]) if x.upper() == 'ZZ' else country(x.upper(), sys.argv[1])
        except Exception as e:  # noqa: BLE001
            print(x, 'Wikidata no disponible:', str(e)[:200], file=sys.stderr)
