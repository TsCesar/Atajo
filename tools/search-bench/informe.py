#!/usr/bin/env python3
"""Tablas de docs/busqueda.md a partir de los resultados del banco (rama datos-lugares, banco-busqueda/).

Uso: python3 informe.py <pasada1.json> [<pasada2.json> ...]   (en orden; la última es la de referencia)
Escribe Markdown en la salida: pasadas, por tipo, categorías y lo que queda mal en la última.
"""
import json, sys

runs = [json.load(open(p, encoding='utf-8')) for p in sys.argv[1:]]
pct = lambda v: f'{v:.1f}'.replace('.', ',') + ' %'
sec = lambda ms: f'{ms / 1000:.2f}'.replace('.', ',') + ' s'

print('### Pasadas\n')
print('| Pasada (UTC) | Código | RC1 a la primera | RC2 a la primera | RC1 top 5 | RC2 top 5 | RC2: primer resultado (mediana) | RC2: falsos exactos | Photon sin respuesta |')
print('| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |')
for i, (p, r) in enumerate(zip(sys.argv[1:], runs)):
    s = r['resumen']
    code = p.rsplit('-', 1)[-1].replace('.json', '') if '-' in p.rsplit('/', 1)[-1] else ''
    osm = [f for c in r['casos'] for f in c['rc2'].get('fuentes', []) if f['provider'] == 'osm']
    down = sum(1 for f in osm if 'abort' in (f.get('error') or ''))
    print(f"| {i + 1}.ª, {s['fecha'][11:16]} | `{code}` | {pct(s['rc1']['top1'])} | {pct(s['rc2']['top1'])} | {pct(s['rc1']['top5'])} | {pct(s['rc2']['top5'])} | {sec(s['rc2']['ms_primero_mediana'])} | {s['rc2'].get('falsos_completos', '—')} | {down} de {len(osm)} |")

last = runs[-1]
TIPOS = [('negocio', 'Negocios'), ('errata', 'Con erratas'), ('monumento', 'Monumentos'), ('direccion', 'Direcciones'),
         ('abreviatura', 'Abreviaturas'), ('codigo-postal', 'Códigos postales'), ('rural', 'Pueblos y parajes'), ('coordenadas', 'Coordenadas')]
print('\n### Por tipo de búsqueda (última pasada)\n')
print('| Tipo | Casos | RC1 a la primera | RC2 a la primera | RC1 top 5 | RC2 top 5 |')
print('| --- | ---: | ---: | ---: | ---: | ---: |')
for k, n in TIPOS:
    t = last['resumen']['por_tipo'].get(k)
    if t:
        print(f"| {n} | {t['casos']} | {pct(t['rc1_top1'])} | {pct(t['rc2_top1'])} | {pct(t['rc1_top5'])} | {pct(t['rc2_top5'])} |")
s = last['resumen']
print(f"\nTiempo total por búsqueda (mediana, con la búsqueda a fondo): RC1 {sec(s['rc1']['ms_mediana'])}, RC2 {sec(s['rc2']['ms_mediana'])}; "
      f"el primer resultado de la RC2 llega en {sec(s['rc2']['ms_primero_mediana'])} (mediana). Duplicados en los cinco primeros: "
      f"{s['rc1']['duplicados']} y {s['rc2']['duplicados']}.")

print('\n### Todo el municipio (León)\n')
print('| Categoría | Pasada | RC1 (su búsqueda por radio) | RC2 (todo el municipio) |')
print('| --- | --- | ---: | ---: |')
NOMBRES = {'farmacias-leon': 'Farmacias', 'gasolineras-leon': 'Gasolineras', 'restaurantes-leon': 'Restaurantes'}
for c in last['categorias']:
    shown = False
    for i in range(len(runs) - 1, -1, -1):
        x = next((y for y in runs[i]['categorias'] if y['id'] == c['id']), None)
        if x and x.get('rc1_osm') is not None and x.get('rc2_osm_municipio') is not None:
            print(f"| {NOMBRES.get(c['id'], c['id'])} | {i + 1}.ª | {x['rc1_osm']} | {x['rc2_osm_municipio']} |")
            shown = True
            break
    if not shown:
        print(f"| {NOMBRES.get(c['id'], c['id'])} | — | {c.get('rc1_osm', '—')} | sin respuesta de Overpass ni del Ministerio en ninguna pasada |")

print('\n### Lo que queda mal en la última pasada\n')
bad = [c for c in last['casos'] if not c['rc2'].get('top1')]
if not bad:
    print('Nada: todos los casos salen a la primera.')
for c in bad:
    r2 = c['rc2']
    top = r2.get('cinco') or []
    first = top[0].split(' | ')[0] if top else (r2.get('error') or 'nada')
    where = 'entre los cinco primeros' if r2.get('top5') else 'fuera de los cinco primeros'
    print(f"- **{c['q']}** ({c['tipo']}): el buscado sale {where}; primero, «{first}».")
