#!/usr/bin/env python3
"""Lugares de Wikidata (CC0): importancia, tipo, imagen de Commons, descripción, protección y artículo.

  wikidata.py <carpeta> <CC,CC,…>        →  <carpeta>/wd-<CC>.ndjson
  wikidata.py --publicar [días] [CC,…]   →  todos los países, por grupos, a la Release «fuentes» (wd-<cc>.ndjson.gz)

Consulta QLever (copia de Wikidata de la Universidad de Friburgo, https://qlever.dev). Es un servicio público y
gratuito: se pregunta por grupos de países, de una en una, con pausa y con identificación, y el resultado se guarda para
que los trabajos de cada país no tengan que volver a preguntar.
"""
import datetime, gzip, json, os, random, re, subprocess, sys, time, urllib.error, urllib.request, urllib.parse

URL = 'https://qlever.dev/api/wikidata'
PRE = ('PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wikibase: <http://wikiba.se/ontology#> '
       'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> PREFIX schema: <http://schema.org/> ')
HERE = os.path.dirname(os.path.abspath(__file__))
# [clase, tipo de visita, categoría], de lo más concreto a lo más general: manda la primera que tenga
CLASSES = json.load(open(f'{HERE}/clases.json'))
LOCAL = {'ES': ['ca', 'gl', 'eu'], 'PT': ['pt'], 'FR': ['fr'], 'IT': ['it'], 'DE': ['de'], 'AT': ['de'], 'CH': ['de', 'fr', 'it'], 'BE': ['fr', 'nl'], 'NL': ['nl'], 'PL': ['pl'], 'CZ': ['cs'], 'GR': ['el'], 'HR': ['hr'], 'SI': ['sl'], 'HU': ['hu'], 'RO': ['ro'], 'SE': ['sv'], 'DK': ['da'], 'NO': ['nb'], 'FI': ['fi'], 'TR': ['tr'], 'BR': ['pt'], 'AD': ['ca'], 'MA': ['fr', 'ar'], 'JP': ['ja'], 'LU': ['fr', 'de'], 'IS': ['is'], 'EE': ['et'], 'LV': ['lv'], 'LT': ['lt'], 'SK': ['sk'], 'BG': ['bg'], 'RS': ['sr'], 'UA': ['uk']}


PAUSE = 2.5
last = [0.0]


def ask(sparql, tries=9):
    for t in range(tries):
        time.sleep(max(0, last[0] + PAUSE - time.time()))
        wait = min(240, 20 * (t + 1)) + 20 * random.random()
        try:
            r = urllib.request.Request(URL, data=(PRE + sparql).encode(), headers={'Accept': 'text/tab-separated-values', 'Content-Type': 'application/sparql-query', 'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'})
            n = 0
            with urllib.request.urlopen(r, timeout=600) as f:
                next(f)
                for line in f:
                    n += 1
                    yield line.decode('utf-8').rstrip('\n').split('\t')
            last[0] = time.time()
            return
        except urllib.error.HTTPError as e:
            if (e.headers.get('Retry-After') or '').isdigit():
                wait = max(wait, min(900, int(e.headers['Retry-After']) + 5))
            print('  reintento', t + 1, e.code, e.headers.get('Retry-After'), e.read(160), file=sys.stderr, flush=True)
        except Exception as e:  # noqa: BLE001
            print('  reintento', t + 1, str(e)[:120], file=sys.stderr, flush=True)
        last[0] = time.time()
        time.sleep(wait)
    raise RuntimeError('QLever no responde')


qid = lambda s: s[s.rfind('/') + 1:-1]
# Los montes de Marte y los cráteres de la Luna también tienen posición. En Wikidata lleva delante el astro: «<…/entity/Q111> Point(226.2 18.65)»
POINT = re.compile(r'(.*?)\bpoint\s*\(\s*(-?[\d.]+)\s+(-?[\d.]+)\s*\)', re.I)


def point(s):
    """[longitud, latitud, ¿es de la Tierra?], o None si no es un punto."""
    m = POINT.match(s)
    if not m:
        return None
    x, y = round(float(m[2]), 5), round(float(m[3]), 5)
    return x, y, '<' not in m[1] and abs(x) <= 180 and abs(y) <= 90


lit = lambda s: re.sub(r'\\(.)', lambda m: {'n': ' ', 't': ' '}.get(m[1], m[1]), s[1:s.rfind('"')]) if s.startswith('"') else s


HISTORIC = re.compile(r'conjunto hist|casco (antiguo|hist|viejo)|centro hist|sitio hist|zona arqueol|yacimiento|old town|historic (district|cent)|centre ancien|centro storico|altstadt')
NOWHERE = re.compile(r'(ruta|itinerario|camino|sendero|red|v[ií]a verde|carretera|l[ií]nea|canal|r[ií]o)\b(?!.*\b(puente|museo|edificio)\b)', re.I)


def entities():
    """Código ISO → entidades de Wikidata que lo llevan."""
    out = {}
    for r in ask('SELECT ?x ?c WHERE { ?c wdt:P297 ?x }'):
        out.setdefault(lit(r[0]), []).append(qid(r[1]))
    return out


def countries(ccs, out, ent):
    """Un grupo de países con las mismas consultas que haría uno solo."""
    t0 = time.time()
    of = {q: cc for cc in ccs for q in ent.get(cc, [])}
    if not of:
        return print(ccs, 'sin entidad en Wikidata')
    P = f'VALUES ?p {{ {" ".join("wd:" + q for q in of)} }} ?i wdt:P17 ?p .'
    base = P + ' ?i wdt:P625 ?c .'
    roots = ' '.join('wd:' + q for q, _, _ in CLASSES)
    kinds, her, it, where, lab = {}, {}, {}, {}, {}
    for r in ask(f'SELECT DISTINCT ?i ?root WHERE {{ {P} VALUES ?root {{ {roots} }} ?i wdt:P31 ?k . ?k wdt:P279* ?root }}'):
        kinds.setdefault(qid(r[0]), set()).add(qid(r[1]))
    for r in ask(f'SELECT ?i ?h WHERE {{ {base} ?i wdt:P1435 ?h }}'):
        her.setdefault(qid(r[0]), set()).add(qid(r[1]))
    for r in ask(f'SELECT ?i ?l ?c ?p WHERE {{ {base} ?i wikibase:sitelinks ?l }}'):
        q = qid(r[0])
        if q not in kinds and q not in her:
            continue
        m = point(r[2])
        if m and m[2]:
            where.setdefault(q, set()).add(of[qid(r[3])])
            it.setdefault(q, {'q': q, 'l': int(lit(r[1]).split('^')[0] or 0), 'x': m[0], 'y': m[1]})
    for r in ask(f'SELECT ?i ?m WHERE {{ {base} ?i wdt:P18 ?m }}'):
        q = qid(r[0])
        if q in it and 'img' not in it[q]:
            it[q]['img'] = urllib.parse.unquote(r[1][r[1].rfind('/') + 1:-1])
    order = {cc: ['es', *LOCAL.get(cc, []), 'en', 'fr'] for cc in ccs}
    for lang in dict.fromkeys(x for cc in ccs for x in order[cc]):
        for r in ask(f'SELECT ?i ?n WHERE {{ {base} ?i rdfs:label ?n FILTER (lang(?n) = "{lang}") }}'):
            q = qid(r[0])
            if q in it:
                lab.setdefault(q, {}).setdefault(lang, lit(r[1]))
    for r in ask(f'SELECT ?i ?d WHERE {{ {base} ?i schema:description ?d FILTER (lang(?d) = "es") }}'):
        q = qid(r[0])
        if q in it:
            it[q].setdefault('d', lit(r[1])[:140])
    for r in ask(f'SELECT ?i ?w WHERE {{ {base} ?i wdt:P856 ?w }}'):
        q = qid(r[0])
        if q in it:
            it[q].setdefault('w', r[1].strip('<>')[:120])
    art = {}
    for wiki in dict.fromkeys(x for cc in ccs for x in ['es', *LOCAL.get(cc, []), 'en']):
        for r in ask(f'SELECT ?i ?a WHERE {{ {base} ?a schema:about ?i . ?a schema:isPartOf <https://{"no" if wiki == "nb" else wiki}.wikipedia.org/> }}'):
            q = qid(r[0])
            if q in it:
                art.setdefault(q, {}).setdefault(wiki, urllib.parse.unquote(r[1].strip('<>').split('/wiki/')[-1]).replace('_', ' '))
    print(f'  {" ".join(ccs)}: consultado en {time.time() - t0:.0f} s', flush=True)
    for cc in ccs:
        n = 0
        with open(f'{out}/wd-{cc}.ndjson', 'w', encoding='utf-8') as f:
            for q, w in where.items():
                if cc not in w:
                    continue
                v, names = dict(it[q]), lab.get(q, {})
                for lang in order[cc]:
                    x = names.get(lang)
                    if x and v.setdefault('n', x[:120]) != x and lang != 'es':
                        a = v.setdefault('alt', [])
                        if len(a) < 3 and x[:80] not in a:
                            a.append(x[:80])
                if not v.get('n') or re.fullmatch(r'Q\d+', v['n']):
                    continue
                v['k'], v['c'] = next(((k, c) for x, k, c in CLASSES if x in kinds.get(q, ())), ('otro', 'historic:heritage'))
                if q in her:
                    v['h'] = sorted(her[q])[:4]
                x = next((x for x in ['es', *LOCAL.get(cc, []), 'en'] if x in art.get(q, {})), None)
                if x:
                    v['a'] = f'{"no" if x == "nb" else x}:{art[q][x]}'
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
        print(f'{cc}: {n} lugares de Wikidata', flush=True)


LINKS = 12  # en cuántas Wikipedias como mínimo para salir en el paquete del mundo


def world(out):
    """Lo más conocido de todo el mundo (paquete ZZ): monumentos y parajes que están en muchas Wikipedias, el Patrimonio
    Mundial entero y los aeropuertos con su código. Sirve para buscar «Parque nacional Sangay» o «SVG» desde cualquier
    sitio, también donde no hay paquete del país."""
    t0 = time.time()
    names = {}
    for r in ask('SELECT ?c ?n WHERE { ?c wdt:P297 ?x . ?c rdfs:label ?n FILTER (lang(?n) = "es") }'):
        names.setdefault(qid(r[0]), lit(r[1]))
    it, kinds, her, fuera = {}, {}, {}, {}
    roots = ' '.join('wd:' + q for q, _, _ in CLASSES)
    big = f'?i wikibase:sitelinks ?l . FILTER (?l >= {LINKS})'
    for r in ask(f'SELECT DISTINCT ?i ?root WHERE {{ VALUES ?root {{ {roots} }} ?k wdt:P279* ?root . ?i wdt:P31 ?k . {big} }}'):
        kinds.setdefault(qid(r[0]), set()).add(qid(r[1]))
    for r in ask('SELECT ?i WHERE { ?i wdt:P1435 wd:Q9259 }'):
        her.setdefault(qid(r[0]), set()).add('Q9259')
    print(f'  {len(kinds)} con clase, {len(her)} del Patrimonio Mundial, {time.time() - t0:.0f} s', flush=True)
    for cond in (big, '?i wdt:P1435 wd:Q9259 . ?i wikibase:sitelinks ?l .'):
        for r in ask(f'SELECT ?i ?l ?c ?p WHERE {{ {cond} ?i wdt:P625 ?c . OPTIONAL {{ ?i wdt:P17 ?p }} }}'):
            q = qid(r[0])
            m = point(r[2])
            if m and not m[2]:
                fuera.setdefault(q, {'q': q, 'x': m[0], 'y': m[1], 'n': []})
                continue
            if q in it or not m or (q not in kinds and q not in her):
                continue
            it[q] = {'q': q, 'l': int(lit(r[1]).split('^')[0] or 0), 'x': m[0], 'y': m[1], 't': names.get(qid(r[3]) if len(r) > 3 and r[3] else '', '')}
    air = {}
    for r in ask('SELECT ?i ?a ?c ?l ?p WHERE { ?i wdt:P238 ?a . ?i wdt:P625 ?c . ?i wikibase:sitelinks ?l . OPTIONAL { ?i wdt:P17 ?p } }'):
        q = qid(r[0])
        m = point(r[2])
        if m and m[2] and q not in air and re.fullmatch(r'[A-Z]{3}', lit(r[1])):
            air[q] = {'q': q, 'l': int(lit(r[3]).split('^')[0] or 0), 'x': m[0], 'y': m[1], 't': names.get(qid(r[4]) if len(r) > 4 and r[4] else '', ''), 'iata': lit(r[1])}
    for r in ask('SELECT ?i ?n WHERE { ?i wdt:P238 ?a . ?i wdt:P931 ?s . ?s rdfs:label ?n FILTER (lang(?n) = "es") }'):
        q = qid(r[0])
        if q in air:
            air[q].setdefault('ciudad', lit(r[1]))
    it.update(air)
    # El monte Olimpo de Marte y el Hadley de la Luna: si están entre los de la Tierra, el servicio ya no dice de qué astro es cada posición
    if 'Q520' in it or 'Q499521' in it:
        raise RuntimeError('hay sitios de otros mundos')
    print(f'  {len(it)} con posición, {len(air)} aeropuertos, {len(fuera)} de otros mundos, {time.time() - t0:.0f} s', flush=True)
    for cond in (big, '?i wdt:P1435 wd:Q9259 .', '?i wdt:P238 ?a .'):
        for lang in ('es', 'en', 'fr', 'de', 'pt', 'it'):
            for r in ask(f'SELECT ?i ?n WHERE {{ {cond} ?i wdt:P625 ?c . ?i rdfs:label ?n FILTER (lang(?n) = "{lang}") }}'):
                q = qid(r[0])
                if q in fuera and lit(r[1]) not in fuera[q]['n']:
                    fuera[q]['n'].append(lit(r[1])[:80])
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
    # Los que ya se publicaron por error se quitan con esta lista (fusion.ts, offEarth)
    json.dump([v for q, v in fuera.items() if q not in it], open(f'{out}/fuera-ZZ.json', 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'ZZ: {n} lugares del mundo en {time.time() - t0:.0f} s', flush=True)


BIG = ['DE', 'FR', 'GB', 'IT', 'ES', 'US', 'PL', 'CH', 'AT', 'JP', 'NL', 'SE', 'CZ', 'CA', 'BR', 'RU', 'IN']


def grupos(todo):
    """Los grandes, de uno en uno; los pequeños, de siete en siete. Manda el orden de la lista: si el tiempo no da para todos, primero lo que más falta."""
    out, buf = [], None
    for c in todo:
        if c in BIG or c == 'ZZ':
            out.append([c])
        elif buf is None or len(buf) == 7:
            buf = [c]
            out.append(buf)
        else:
            buf.append(c)
    return out


def publish(days, only):
    """Todo a la Release «fuentes». Lo que tiene menos de `days` días se deja como está."""
    gh = lambda *a, check=True: subprocess.run(['gh', *a], check=check, capture_output=True, text=True)
    if gh('release', 'view', 'fuentes', check=False).returncode:
        gh('release', 'create', 'fuentes', '--prerelease', '--title', 'Datos intermedios de Atajo', '--notes', 'Consultas a Wikidata (CC0) guardadas para generar los paquetes de lugares. No es una versión de la app.')
    have = {a['name']: a['updatedAt'][:10] for a in json.loads(gh('release', 'view', 'fuentes', '--json', 'assets').stdout)['assets']}
    limit = (datetime.date.today() - datetime.timedelta(days=days)).isoformat()
    todo = [c for c in only if have.get(f'wd-{c.lower()}.ndjson.gz', '') < limit]
    print('Por hacer:', len(todo), flush=True)
    ent, bad = entities(), []
    for g in grupos(todo):
        try:
            world('fuentes') if g == ['ZZ'] else countries(g, 'fuentes', ent)
        except Exception as e:  # noqa: BLE001
            bad += g
            print(g, 'Wikidata no disponible:', str(e)[:200], file=sys.stderr, flush=True)
            continue
        for cc in g:
            src, dst = f'fuentes/wd-{cc}.ndjson', f'fuentes/wd-{cc.lower()}.ndjson.gz'
            if not os.path.exists(src) or os.path.getsize(src) < 50:
                continue
            with gzip.open(dst, 'wt', encoding='utf-8') as f:
                fuera = {'fuera': json.load(open('fuentes/fuera-ZZ.json', encoding='utf-8'))} if cc == 'ZZ' else {}
                f.write(json.dumps({'fecha': datetime.date.today().isoformat(), 'cc': cc, **fuera}, ensure_ascii=False) + '\n')
                f.write(open(src, encoding='utf-8').read())
            r = gh('release', 'upload', 'fuentes', dst, '--clobber', check=False)
            print(cc, 'subido' if r.returncode == 0 else r.stderr[:200], flush=True)
            os.remove(src)
    if bad:
        sys.exit(f'Sin datos: {" ".join(bad)}')


if __name__ == '__main__':
    if sys.argv[1] == '--publicar':
        os.makedirs('fuentes', exist_ok=True)
        publish(int(sys.argv[2]), sys.argv[3].upper().split(','))
        sys.exit()
    os.makedirs(sys.argv[1], exist_ok=True)
    ent = None
    for x in sys.argv[2].upper().split(','):
        try:
            if x == 'ZZ':
                world(sys.argv[1])
            else:
                ent = ent or entities()
                countries([x], sys.argv[1], ent)
        except Exception as e:  # noqa: BLE001
            print(x, 'Wikidata no disponible:', str(e)[:200], file=sys.stderr)
