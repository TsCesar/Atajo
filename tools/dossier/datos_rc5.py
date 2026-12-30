#!/usr/bin/env python3
"""Reúne lo medido para el dossier de la RC5. Aquí no se escribe ninguna cifra a mano.

  datos_rc5.py <mapas.json> <lugares.json> <precintado.json> <500.json> <pruebas.json> > datos-rc5.json

pruebas.json: lo que sale de ejecutar las pruebas, las medidas y las compilaciones (docs/rendimiento/rc5/ y docs/pruebas.md)."""
import collections, json, re, sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
M, L, S, Q, T = (json.load(open(f, encoding='utf-8')) for f in sys.argv[1:6])
MERCADOS = ('ES', 'PT', 'FR', 'IT', 'DE', 'GB', 'US')
lug = {c: x for c, x in L['paises'].items() if c != 'ZZ'}
pct = lambda l, v, k: sum(bool(c[v][k]) for c in l) / len(l) * 100 if l else 0


def banco(l):
    l = [c for c in l if not c.get('cerrado')]
    return {'n': len(l), **{v: {'top1': pct(l, v, 'top1'), 'top5': pct(l, v, 'top5'), 'falso': pct(l, v, 'falso'), 'nada': sum(not c[v]['n'] for c in l)} for v in ('rc4', 'rc5') if l and v in l[0]}}


sello = [c for c in S['casos'] if not c.get('cerrado')]
grupos = lambda l: {'todo': banco(l), 'mercados': banco([c for c in l if c['pais'] in MERCADOS]), 'resto': banco([c for c in l if c['pais'] not in MERCADOS])}
doc = (repo / 'docs/incidencias-rc5.md').read_text(encoding='utf-8'); nuevas, viejas = doc.split('## Las 48 originales')
limpio = lambda t: re.sub(r'\*\*|`|\[([^\]]+)\]\([^)]+\)', lambda x: x[1] or '', t).strip()
i33 = [[limpio(y) for y in re.split(r' \| ', l.strip().strip('|').strip())] for l in nuevas.split('\n') if l.startswith('| RC4-')]
i48 = [[limpio(y) for y in re.split(r' \| ', l.strip().strip('|').strip())] for l in viejas.split('\n') if re.match(r'\| \d+ \|', l)]
assert len(i33) == 33 and len(i48) == 48, (len(i33), len(i48))
corto = lambda e: 'A confirmar en un aparato' if e.startswith('Corregida, a confirmar') else 'Parcial' if e.startswith('Parcial') else 'Corregida'
json.dump({
    'mapas': {'paises': len(M['paises']), 'zonas': sum(p['z'] for p in M['paises']), 'gb': sum(p['t'] for p in M['paises']) / 1e9, 'redes': len(M['redes'])},
    'lugares': {'paises': len(lug), 'n': sum(x['n'] for x in lug.values())},
    'sellado': {**grupos(sello), 'paises': len({c['pais'] for c in sello})}, 'conocidas': grupos(Q['casos']),
    'i33': {'cuenta': collections.Counter(corto(x[-1]) for x in i33), 'lista': [[x[0], x[1], x[2], corto(x[-1])] for x in i33]},
    'i48': {'cuenta': collections.Counter(x[4] for x in i48)}, 'pruebas': T,
}, sys.stdout, ensure_ascii=False, indent=1)
