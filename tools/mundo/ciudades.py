#!/usr/bin/env python3
"""Nomenclátor de ciudades del mundo para reconocer sin red «… de Córdoba», «Burger King Astorga» o «hoteles en Lisboa».

Uso: ciudades.py <salida.json>
Wikidata (CC0) por QLever: poblaciones con 15.000 habitantes o más de todo el mundo y todos los municipios de
España, con su nombre en español, en inglés y en la lengua del país. Por columnas, para que ocupe poco.
"""
import collections, json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'atlas'))
from wikidata import ask, lit, qid  # noqa: E402

MIN = 15000
it = {}
num = lambda s: float(lit(s).split('^')[0] or 0)


def rows(where):
    for r in ask('SELECT ?i ?c ?pop ?cc ?l WHERE { ' + where + ' ?i wdt:P625 ?c . ?i wdt:P17 ?p . ?p wdt:P297 ?cc . ?i wikibase:sitelinks ?l . OPTIONAL { ?i wdt:P1082 ?pop } }'):
        m = re.search(r'\(([-\d.]+) ([-\d.]+)\)', r[1])
        if not m:
            continue
        q = qid(r[0]); pop = int(num(r[2])) if r[2] else 0
        o = it.setdefault(q, {'x': float(m[1]), 'y': float(m[2]), 'p': 0, 'cc': lit(r[3]), 'l': int(num(r[4])), 'n': []})
        o['p'] = max(o['p'], pop)


rows(f'?i wdt:P31/wdt:P279* wd:Q486972 . ?i wdt:P1082 ?po . FILTER (?po >= {MIN})')
print('ciudades', len(it), file=sys.stderr)
rows('?i wdt:P31/wdt:P279* wd:Q2074737 .')
print('con municipios de España', len(it), file=sys.stderr)
LANG = {'ES': 'ca gl eu', 'PT': 'pt', 'BR': 'pt', 'FR': 'fr', 'IT': 'it', 'DE': 'de', 'AT': 'de', 'CH': 'de fr it', 'BE': 'fr nl', 'NL': 'nl', 'PL': 'pl', 'CZ': 'cs', 'SK': 'sk', 'HU': 'hu', 'RO': 'ro', 'SE': 'sv', 'DK': 'da', 'NO': 'nb', 'FI': 'fi', 'HR': 'hr', 'SI': 'sl', 'TR': 'tr', 'LU': 'fr de'}
for lang in 'es en ca gl eu pt fr it de nl pl cs sk hu ro sv da nb fi hr sl tr'.split():
    n = 0
    for w in (f'?i wdt:P31/wdt:P279* wd:Q486972 . ?i wdt:P1082 ?po . FILTER (?po >= {MIN})', '?i wdt:P31/wdt:P279* wd:Q2074737 .'):
        for r in ask(f'SELECT DISTINCT ?i ?n WHERE {{ {w} ?i rdfs:label ?n . FILTER (lang(?n) = "{lang}") }}'):
            o = it.get(qid(r[0]))
            if not o or (lang not in ('es', 'en') and lang not in LANG.get(o['cc'], '')):
                continue
            t = re.sub(r'\s*\(.*\)$', '', lit(r[1]))
            if t and t not in o['n']:
                o['n'].append(t); n += 1
    print(lang, n, file=sys.stderr)
# Mismo nombre, país y sitio (ciudad y municipio con ficha propia): se queda la más conocida
out, seen = [], collections.defaultdict(list)
for q, o in sorted(it.items(), key=lambda kv: (-kv[1]['l'], -kv[1]['p'])):
    if not o['n'] or not re.fullmatch(r'[A-Z]{2}', o['cc']):
        continue
    k = (o['n'][0].lower(), o['cc'])
    if any(abs(s['x'] - o['x']) < 0.15 and abs(s['y'] - o['y']) < 0.15 for s in seen[k]):
        continue
    seen[k].append(o); out.append(o)
cols = {'n': ['|'.join(o['n'][:4]) for o in out], 'x': [round(o['x'] * 1000) for o in out], 'y': [round(o['y'] * 1000) for o in out], 'c': ' '.join(o['cc'] for o in out), 'p': [round(o['p'] / 1000) for o in out], 'l': [min(o['l'], 400) for o in out]}
json.dump(cols, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'poblaciones', os.path.getsize(sys.argv[1]), 'bytes', file=sys.stderr)
