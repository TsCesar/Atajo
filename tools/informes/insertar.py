#!/usr/bin/env python3
"""Mete unas tablas generadas en un documento, entre sus marcas, sin tocar lo escrito a mano.

  python3 tools/search-bench/informe.py pasada.json | python3 tools/informes/insertar.py docs/busqueda.md banco
"""
import re, sys
f, k = sys.argv[1:3]
s = open(f, encoding='utf8').read(); a, b = f'<!-- {k} -->', f'<!-- /{k} -->'
if s.count(a) != 1 or s.count(b) != 1: raise SystemExit(f'{f} no tiene las marcas de «{k}»')
t = re.sub(r'\n{3,}', '\n\n', sys.stdin.read().strip())
if not t: raise SystemExit('No ha llegado nada que insertar')
open(f, 'w', encoding='utf8').write(s[:s.index(a)] + a + '\n' + t + '\n' + s[s.index(b):])
