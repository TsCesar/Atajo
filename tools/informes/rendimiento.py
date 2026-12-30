#!/usr/bin/env python3
"""Tablas de docs/historico/rendimiento-rc4.md a partir de docs/rendimiento/<carpeta>/*.json (compare.mjs, idle.mjs y gps.ts).

  rendimiento.py docs/rendimiento/rc4
"""
import glob, json, os, sys

d = sys.argv[1]
V = {k: json.load(open(f'{d}/{k}.json', encoding='utf8')) for k in ('rc1', 'rc2', 'rc3', 'rc3-gl1', 'rc4') if os.path.exists(f'{d}/{k}.json')}
N = {'rc1': 'RC1', 'rc2': 'RC2', 'rc3': 'RC3', 'rc3-gl1': 'RC3 sin WebGL 2', 'rc4': 'RC4'}
F = [('ui_ms', 'Interfaz visible (ms)', 0), ('settled_ms', 'Mapa asentado (ms)', 0), ('boot_kb', 'Datos al arrancar (KB)', 0), ('fps', 'Imágenes por segundo con gestos', 1), ('frame_p95_ms', 'Imagen p95 con gestos (ms)', 0),
     ('gesture_cpu_s', 'CPU de Chrome en los gestos (s)', 1), ('nav_map_fps', 'Imágenes por segundo navegando', 1), ('heap_live_mb', 'Memoria viva (MB)', 1)]
D = [('movil', 'Móvil (393×830, densidad 2,75; CPU frenada 4 veces)'), ('basico', 'Móvil modesto (2 GB de memoria; CPU frenada 6 veces)'), ('tablet', 'Tablet de 10" en horizontal (1280×800)'), ('tablet12', 'Tablet de 12" en horizontal (1920×1200, 4 GB)')]
es = lambda x, n: f'{x:,.{n}f}'.replace(',', '·').replace('.', ',').replace('·', '.')
for dev, t in D:
    vs = [v for v in V if dev in V[v]['dispositivos']]
    if not vs: continue
    n = V[vs[0]]['dispositivos'][dev]
    print(f'\n| {t} | ' + ' | '.join(N[v] for v in vs) + ' |\n| --- | ' + ' | '.join('---:' for _ in vs) + ' |')
    for k, name, dec in F:
        def cel(v):
            x = V[v]['dispositivos'][dev]
            return f"{es(x['mediana'][k], dec)} <small>({es(x['minimo'][k], dec)}–{es(x['maximo'][k], dec)})</small>" if 'maximo' in x else es(x['mediana'][k], dec)
        print(f'| {name} | ' + ' | '.join(cel(v) for v in vs) + ' |')
if os.path.exists(f'{d}/reposo.json'):
    r = json.load(open(f'{d}/reposo.json', encoding='utf8'))['resultados']
    print('\n| Mapa quieto, sin freno de CPU (mediana de 3) | ' + ' | '.join(x['label'] for x in r) + ' |\n| --- | ' + ' | '.join('---:' for _ in r) + ' |')
    print('| CPU de todo Chrome (% de un núcleo) | ' + ' | '.join(es(x['app_med'], 1) for x in r) + ' |')
    print('| Página en blanco de referencia | ' + ' | '.join(es(x['blank_med'], 1) for x in r) + ' |')
if os.path.exists(f'{d}/busqueda.json'):
    r = json.load(open(f'{d}/busqueda.json', encoding='utf8')); M = [('bloqueo', 'Pantalla parada por búsqueda, mediana (ms)'), ('peor', 'La parada más larga de cada búsqueda, mediana (ms)'), ('maximo', 'La parada más larga de todas (ms)'), ('primero', 'Hasta el primer resultado, sin frenar la CPU (ms)')]
    print(f"\n| Escribir una búsqueda letra a letra, con paquetes de verdad (CPU frenada {r[0]['cpu']} veces, {r[0]['runs']} vueltas) | " + ' | '.join(x['label'] for x in r) + ' |\n| --- | ' + ' | '.join('---:' for _ in r) + ' |')
    for k, name in M: print(f'| {name} | ' + ' | '.join(es(x[k], 0) for x in r) + ' |')
