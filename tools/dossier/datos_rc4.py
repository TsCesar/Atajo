#!/usr/bin/env python3
"""Reúne lo medido para el dossier de la RC4. Aquí no se escribe ninguna cifra a mano.

  datos_rc4.py <mapas.json> <lugares.json> <precintado.json> <500.json> <pruebas.json> > datos-rc4.json

pruebas.json: lo que sale de ejecutar las pruebas y las compilaciones: {"filas": [[conjunto, resultado, qué es]], "apks": [{"file","id","sha","mb"}],
"commit", "fecha", "capturas", "costes": [[usuarios, qué, coste]], "emus": [...]}
"""
import collections, json, re, sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
M, L, S, Q, T = (json.load(open(f, encoding='utf-8')) for f in sys.argv[1:6])
MERCADOS = ('ES', 'PT', 'FR', 'IT', 'DE', 'GB', 'US')
lug = {c: x for c, x in L['paises'].items() if c != 'ZZ'}
cont = collections.OrderedDict()
for p in M['paises']:
    k = cont.setdefault(p['k'], {'n': 0, 'gb': 0, 'zonas': 0, 'sitios': 0}); k['n'] += 1; k['gb'] += p['t'] / 1e9; k['zonas'] += p['z']; k['sitios'] += lug.get(p['cc'], {}).get('n', 0)
pct = lambda l, v, k: sum(bool(c[v][k]) for c in l) / len(l) * 100 if l else 0
def banco(l):
    l = [c for c in l if not c.get('cerrado')]
    return {'n': len(l), **{v: {'top1': pct(l, v, 'top1'), 'top5': pct(l, v, 'top5'), 'falso': pct(l, v, 'falso'), 'falsos': sum(bool(c[v]['falso']) for c in l), 'nada': sum(not c[v]['n'] for c in l)} for v in ('rc3', 'rc4') if l and v in l[0]}}
sello = [c for c in S['casos'] if not c.get('cerrado')]; vieja = [c for c in Q['casos'] if c['conjunto'] == 'validacion']
grupos = lambda l: {'todo': banco(l), 'mercados': banco([c for c in l if c['pais'] in MERCADOS]), 'resto': banco([c for c in l if c['pais'] not in MERCADOS])}
tipos = [[t, sum(c['tipo'] == t for c in sello), banco([c for c in sello if c['tipo'] == t])] for t, _ in collections.Counter(c['tipo'] for c in sello).most_common()]
perf = {}
for v in ('rc3', 'rc4'):
    f = repo / f'docs/rendimiento/rc4/{v}.json'
    if f.exists(): perf[v] = {d: x['mediana'] for d, x in json.load(open(f, encoding='utf-8'))['dispositivos'].items()}
inc = []
for l in (repo / 'docs/incidencias-rc4.md').read_text(encoding='utf-8').split('\n'):
    m = re.match(r'\| (\d+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \| (.+) \|$', l)
    if m: inc.append([int(m[1]), m[2].strip(), m[3].strip(), re.sub(r'\*\*|\[([^\]]+)\]\([^)]+\)', lambda x: x[1] or '', m[6]).strip()])
assert sorted(x[0] for x in inc) == list(range(1, 49)), 'faltan incidencias'
json.dump({
    'mapas': {'paises': len(M['paises']), 'zonas': sum(p['z'] for p in M['paises']), 'gb': sum(p['t'] for p in M['paises']) / 1e9, 'redes': len(M['redes'])},
    'lugares': {'paises': len(lug), 'n': sum(x['n'] for x in lug.values())},
    'continentes': [[k, x['n'], x['zonas'], x['gb'], x['sitios'] / 1e6] for k, x in cont.items()],
    'sellado': {**grupos(sello), 'tipos': tipos, 'paises': len({c['pais'] for c in sello})}, 'vieja': grupos(vieja),
    'incidencias': {'cuenta': collections.Counter(x[2] for x in inc), 'lista': sorted(inc)}, 'rendimiento': perf, 'pruebas': T,
}, sys.stdout, ensure_ascii=False, indent=1)
