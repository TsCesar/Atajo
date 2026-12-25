#!/usr/bin/env python3
"""Tabla de todos los países publicados a partir del repaso de mundo.ts.

  python3 tools/informes/mundo_tabla.py mundo.json | python3 tools/informes/insertar.py docs/informe-turismo.md mundo
  python3 tools/informes/mundo_tabla.py mundo.json resumen     → una frase para docs/pruebas.md
"""
import json, re, subprocess, sys

d = json.load(open(sys.argv[1], encoding='utf8')); filas = d['filas']; ciudades = [f for f in filas if not f.get('isla')]; islas = [f for f in filas if f.get('isla')]
es = lambda n: f'{n:,}'.replace(',', '.')
# Los nombres de los países, los de la app
src = open('web/src/api/world.gen.ts', encoding='utf8').read(); nombres = dict(re.findall(r'\["([A-Z]{2})","([^"]+)",', src))
TIPOS = {'pharmacy': 'farmacia', 'fuel': 'gasolinera', 'food': 'restaurante', 'hotel': 'hotel', 'market': 'supermercado', 'atm': 'cajero', 'hospital': 'hospital'}
paises = sorted({f['cc'] for f in ciudades}, key=lambda c: nombres.get(c, c))
primera = sum(f['busca'] == 'primero' for f in ciudades if f['sitios']); con = sum(f['sitios'] > 0 for f in ciudades); completas = sum(not f['faltan'] for f in ciudades); bien = sum(bool(f['paises']) for f in filas)
if len(sys.argv) > 2:
    tipos = 'los siete tipos de sitio probados' if completas == len(ciudades) else f'en {completas}, los siete tipos de sitio probados'
    print(f'{len(paises)} países, {len(ciudades)} ciudades y {len(islas)} islas. En todas las ciudades hay guía y {tipos}; el primer sitio de la guía sale el primero al buscarlo en {primera} de {con}')
    raise SystemExit
print(f'''Las dos ciudades más conocidas de cada país, según el nomenclátor de la app: no se han elegido a mano. Son los sitios a menos de 8 km del
centro, leídos de lo publicado con el código de la app el {d['fecha'][8:10]}/{d['fecha'][5:7]}/{d['fecha'][:4]}.

- **{len(ciudades)} ciudades de {len(paises)} países**: todas tienen guía. En {completas} hay farmacia, gasolinera, restaurante, hotel, supermercado, cajero y
  hospital a menos de 15 km.
- El primer sitio de la guía sale el primero al buscarlo por su nombre en {primera} de {con}.
- También se han mirado {len(islas)} islas que los contornos de países no traían: ahora la app sabe de qué país es cada una.

| País | Ciudad | Sitios | Con foto | Los primeros |
| --- | --- | ---: | ---: | --- |''')
for c in paises:
    for i, f in enumerate([x for x in ciudades if x['cc'] == c]):
        falta = f" (sin {', '.join(TIPOS[x] for x in f['faltan'] if x in TIPOS)})" if f['faltan'] else ''
        print(f"| {nombres.get(c, c) if i == 0 else ''} | {f['ciudad']}{falta} | {es(f['sitios'])} | {round(100 * f['fotos'] / f['sitios']) if f['sitios'] else 0} % | {', '.join(x.replace('|', '/') for x in f['primeros'][:3])} |")
