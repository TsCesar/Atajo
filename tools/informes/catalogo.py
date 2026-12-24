#!/usr/bin/env python3
"""Catálogo real de mapas sin conexión, escrito desde lo publicado (no a mano).

  catalogo.py <mapas.json> <lugares.json> [paises.json] > docs/catalogo-mapas.md
"""
import json, sys

M, L = (json.load(open(f, encoding='utf-8')) for f in sys.argv[1:3])
P = {p['cc']: p for p in json.load(open(sys.argv[3] if len(sys.argv) > 3 else 'tools/mundo/paises.json', encoding='utf-8'))}
esp = lambda x, d=0: f'{x:,.{d}f}'.replace(',', '§').replace('.', ',').replace('§', '.')
mb = lambda b: f'{esp(b / 1e9, 2)} GB' if b >= 1e9 else f'{esp(b / 1e6)} MB'
paises, lug = M['paises'], L['paises']
orden = ['Europa', 'América Central', 'Centroamérica y Caribe', 'Norteamérica', 'Sudamérica', 'Asia', 'África', 'Oceanía']
cont = sorted({p['k'] for p in paises}, key=lambda k: (orden.index(k) if k in orden else 99, k))
tot = sum(p['t'] for p in paises)
print('# Catálogo de mapas sin conexión publicados\n')
print(f"Generado desde lo publicado con `tools/informes/catalogo.py`. Catálogo del {M['generado'][:10].split('-')[2]}/{M['generado'][5:7]}/{M['generado'][:4]}.\n")
print(f"**{len(paises)} países y territorios, {sum(p['z'] for p in paises)} zonas, {mb(tot)}** de mapas y rutas; {len([c for c in lug if c != 'ZZ'])} países con lugares ({esp(sum(x['n'] for c, x in lug.items() if c != 'ZZ') / 1e6, 1)} millones, {mb(sum(x['size'] for x in lug.values()))}).\n")
print('«Zonas» es en cuántas partes se divide el país por dentro; se descarga entero o por regiones. «Restricciones» son las de vehículos grandes registradas en el mapa.\n')
for k in cont:
    l = sorted((p for p in paises if p['k'] == k), key=lambda p: p['n'])
    print(f'## {k}\n\n| País | Mapas y rutas | Zonas | Datos del mapa | Restricciones | Lugares |\n| --- | ---: | ---: | --- | ---: | ---: |')
    for p in l:
        x = lug.get(p['cc'])
        v = p['v'].split('-')
        print(f"| {p['n']} | {mb(p['t'])} | {p['z']} | {v[2]}/{v[1]}/{v[0]} | {esp((p.get('camion') or {}).get('n', 0))} | {esp(x['n']) + ' (' + mb(x['size']) + ')' if x else '—'} |")
    print(f"\n{k}: {len(l)} países, {mb(sum(p['t'] for p in l))}.\n")
print('## Redes internacionales\n\nUnen las zonas de países vecinos para rutas largas. La app elige la más pequeña que tenga la salida y la llegada.\n\n| Red | Países | Tamaño |\n| --- | --- | ---: |')
nom = {p['cc']: p['n'] for p in paises}
for r in sorted(M.get('redes', []), key=lambda r: r['n']):
    n = [nom.get(c, P.get(c, {}).get('nombre', c)) for c in r['ccs']]
    print(f"| {r['n']} | {len(n)}: {', '.join(n[:12])}{'…' if len(n) > 12 else ''} | {mb(sum(f[1] for f in r['files'].values()))} |")
falta = sorted((p for c, p in P.items() if c not in nom), key=lambda p: p['nombre'])
print(f"\n## Sin publicar\n\nEn la app salen como no disponibles. {len(falta)} países y territorios preparados en `tools/mundo/paises.json`:\n\n{', '.join(p['nombre'] for p in falta)}.\n")
con = [(p['t'], P[p['cc']].get('mb')) for p in paises if P.get(p['cc'], {}).get('mb')]
if con:
    r = sum(a for a, _ in con) / sum(b for _, b in con) / 1e6
    print(f"**Estimación del resto.** En los {len(con)} países publicados con tamaño de extracto conocido, los mapas y rutas ocupan {esp(r, 2)} veces el extracto de OpenStreetMap. Con esa proporción, lo que falta y tiene tamaño conocido ({esp(sum(p.get('mb') or 0 for p in falta) / 1000, 1)} GB de extractos) ocuparía unos {esp(sum(p.get('mb') or 0 for p in falta) * r / 1000)} GB.")
