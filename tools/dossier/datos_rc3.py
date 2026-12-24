#!/usr/bin/env python3
"""Reúne lo medido para el dossier de la RC3. Ninguna cifra se escribe a mano aquí.

  datos_rc3.py <mapas.json> <lugares.json> <pasada.json> <cobertura.json> <pruebas.json> > datos-rc3.json

pruebas.json: {"filas": [[conjunto, resultado, datos]], "apks": [{"file","id","sha","mb"}], "commit": "...", "leon": {...}}
"""
import collections, json, statistics, sys
from pathlib import Path

repo = Path(__file__).resolve().parents[2]
M, L, B, C, T = (json.load(open(f, encoding='utf-8')) for f in sys.argv[1:6])
lug = {c: x for c, x in L['paises'].items() if c != 'ZZ'}
cont = collections.OrderedDict()
for p in M['paises']:
    k = cont.setdefault(p['k'], {'n': 0, 'gb': 0, 'zonas': 0, 'lug': 0, 'sitios': 0}); k['n'] += 1; k['gb'] += p['t'] / 1e9; k['zonas'] += p['z']
    if p['cc'] in lug: k['lug'] += 1; k['sitios'] += lug[p['cc']]['n']
V = [c for c in B['casos'] if c['conjunto'] == 'validacion']
pct = lambda l, v, k: sum(bool(c[v][k]) for c in l) / len(l) * 100 if l else 0
med = lambda l, v, k: statistics.median([c[v][k] for c in l if c[v].get(k) is not None]) / 1000
banco = {v: {'top1': pct(V, v, 'top1'), 'top5': pct(V, v, 'top5'), 'falsos': sum(c[v]['falso'] for c in V), 'lejos': sum(c[v]['lejos'] for c in V), 'nada': sum(not c[v]['n'] for c in V), 'util': med(V, v, 'ms_util'), 'total': med(V, v, 'ms'), 'error': sum(bool(c[v].get('error')) for c in V)} for v in ('rc2', 'rc3')}
TIPO = {'comercio': 'Comercios', 'restaurante': 'Restaurantes', 'alojamiento': 'Alojamientos', 'direccion': 'Direcciones', 'estacion': 'Estaciones', 'municipio': 'Municipios', 'poligono': 'Polígonos', 'patrimonio': 'Patrimonio mundial', 'aeropuerto': 'Aeropuertos', 'monumento': 'Monumentos', 'museo': 'Museos'}
tipos = [[f'{TIPO[t]} ({n})', pct([c for c in V if c['tipo'] == t], 'rc2', 'top5'), pct([c for c in V if c['tipo'] == t], 'rc3', 'top5')] for t, n in collections.Counter(c['tipo'] for c in V).most_common() if t in TIPO]
perf = {}
for v in ('rc1', 'rc2', 'rc3'):
    f = repo / f'docs/rendimiento/rc3/{v}.json'
    if f.exists(): perf[v] = {d: x['mediana'] for d, x in json.load(open(f, encoding='utf-8'))['dispositivos'].items()}
json.dump({
    'mapas': {'paises': len(M['paises']), 'zonas': sum(p['z'] for p in M['paises']), 'gb': sum(p['t'] for p in M['paises']) / 1e9, 'redes': len(M['redes'])},
    'lugares': {'paises': len(lug), 'n': sum(x['n'] for x in lug.values()), 'gb': sum(x['size'] for x in L['paises'].values()) / 1e9, 'zz': L['paises'].get('ZZ', {}).get('n', 0), 'es': lug['ES']['n']},
    'continentes': [[k, x['n'], x['zonas'], x['gb'], x['lug'], x['sitios'] / 1e6] for k, x in cont.items()],
    'banco': {'n': len(V), 'total': len(B['casos']), 'fecha': B['generado'][:16], **banco, 'tipos': tipos}, 'cobertura': C, 'rendimiento': perf, 'pruebas': T,
}, sys.stdout, ensure_ascii=False, indent=1)
