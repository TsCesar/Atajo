#!/usr/bin/env python3
"""Tabla de los emuladores de Android a partir de lo que dejó cada uno (rama datos-lugares, carpeta emuladores/).

  emuladores.py <carpeta con los .json> [--tiempos]

Sin --tiempos, la tabla por aparatos; con él, cuánto tarda cada cosa (del aparato más rápido al más lento).
"""
import glob, json, re, sys

NOMBRES = {'movil': 'Móvil', 'movil-pequeno-basico': 'Móvil pequeño y modesto', 'movil-grande': 'Móvil grande', **{f'tablet-{n}-pulgadas': f'Tablet de {n} pulgadas' for n in (7, 8, 10, 11, 13)}}
D = [json.load(open(f, encoding='utf-8')) for f in glob.glob(sys.argv[1] + '/*.json')]
tipo = lambda d: re.sub(r'-android\d+$', '', d['name'])
px = lambda d: [int(x) for x in re.findall(r'\d+', d['wm'].split('\n')[-1])][-2:]
dpi = lambda d: int(re.findall(r'\d+', d['density'].split('\n')[-1])[-1])
info = lambda d, rx: next((str(r.get('info') or '') for r in d['rows'] if r['ok'] and re.search(rx, r['title'])), '')
num = lambda s, rx: float(m[1].replace(',', '.')) if (m := re.search(rx, s)) else None
es = lambda x, n=1: f'{x:.{n}f}'.replace('.', ',')
viejo = lambda d: int(d['webview'].split('.')[0]) < 94
D.sort(key=lambda d: (not viejo(d), 'tablet' in d['name'], px(d)[0] * px(d)[1] / dpi(d) ** 2, d['sdk']))
T = [('«farmacias»', '«Farmacias», primera', 'farmacias', r'a los (\d+) ms', 1000, 's'), ('otra', 'Recién abierta', 'recién', r'a los (\d+) ms', 1000, 's'), ('nombre', 'Por su nombre', 'por su nombre', r'^(\d+) ms', 1000, 's'), ('memoria', 'Memoria propia', 'memoria', r'(\d+) MB', 1, 'MB')]
val = lambda d, t: num(info(d, t[2]), t[3])
if '--tiempos' in sys.argv:
    for t in T:
        v = sorted(x for d in D if not viejo(d) for x in [val(d, t)] if x is not None)
        if v: n = 1 if t[4] > 1 else 0; print(f'{t[1]}: {es(v[0] / t[4], n)}–{es(v[-1] / t[4], n)} {t[5]} ({len(v)} aparatos)')
    sys.exit()
print('| Aparato | Android | WebView | Pantalla | RAM | Comprobaciones |', ' | '.join(t[1] for t in T), '|\n| --- | ---: | ---: | --- | ---: | ---: |', ' | '.join('---:' for _ in T), '|')
for d in D:
    ok = sum(r['ok'] for r in d['rows']); w, h = px(d); v = [val(d, t) for t in T]
    print(f"| {NOMBRES.get(tipo(d), tipo(d))} | {d['android'].replace('.0', '')} | {d['webview'].split('.')[0]} | {w} × {h}, {dpi(d)} ppp | {es(num(d['ram'], r'(\d+) kB') / 1048576)} GB | {ok} de {len(d['rows'])} |", ' | '.join('—' if x is None else f"{es(x / t[4], 1 if t[4] > 1 else 0)} {t[5]}" for x, t in zip(v, T)), '|')
print(f"\nEn total, {sum(r['ok'] for d in D for r in d['rows'])} de {sum(len(d['rows']) for d in D)} comprobaciones en {len(D)} aparatos.")
