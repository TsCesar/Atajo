#!/usr/bin/env python3
"""Textos oficiales de la normativa de camiones (API de datos abiertos del BOE y EUR-Lex): para citar artículo, valor y vigencia."""
import json, re, urllib.request, urllib.parse, html
UA = {'User-Agent': 'Atajo-sondas/3.0 (+https://github.com/TsCesar/Atajo)'}
def get(u, acc='application/xml'):
    return urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Accept': acc}), timeout=90).read().decode('utf-8', 'replace')
B = 'https://www.boe.es/datosabiertos/api/legislacion-consolidada'
txt = lambda x: re.sub(r'\n\s*\n+', '\n', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'</(p|tr|td|th)>', '\n', x))))
def bloque(i, want, n=9000):
    try:
        ix = get(f'{B}/id/{i}/texto/indice')
        bl = re.findall(r'<bloque>\s*<id>([^<]*)</id>\s*<titulo>([^<]*)</titulo>\s*<fecha_actualizacion>([^<]*)', ix)
        print(i, len(bl), 'bloques')
        for b, t, f in bl:
            if re.search(want, t, re.I):
                s = get(f'{B}/id/{i}/texto/bloque/{b}')
                # La última versión del bloque es la vigente
                v = re.findall(r'<version[^>]*fecha_publicacion="(\d+)"[^>]*fecha_vigencia="(\d+)"[^>]*>(.*?)</version>', s, re.S) or [('', '', s)]
                print(f'--- {i} · {t} · bloque {b} · publicado {v[-1][0]} · vigente {v[-1][1]}'); print(txt(v[-1][2])[:n])
    except Exception as e: print(i, 'ERROR', str(e)[:200])
for i in ['BOE-A-1999-1826', 'BOE-A-2003-23514', 'BOE-A-2014-1727', 'BOE-A-2015-11722']:
    try: print(i, re.sub(r'\s+', ' ', txt(get(f'{B}/id/{i}/metadatos')))[:700])
    except Exception as e: print(i, str(e)[:100])
bloque('BOE-A-1999-1826', r'ANEXO IX', 26000)
bloque('BOE-A-2003-23514', r'Art[ií]culo (48|39|14|57)\b', 5000)
bloque('BOE-A-2014-1727', r'Art[ií]culo (3|4|5|6|7|8|37)\b', 3500)
# Resoluciones anuales de la DGT con las restricciones a camiones (buscador del BOE)
for q in ['medidas especiales de regulación de tráfico 2026', 'medidas especiales de regulación de tráfico durante el año']:
    try:
        s = get('https://www.boe.es/buscar/boe.php?' + urllib.parse.urlencode({'campo[0]': 'TITULOS', 'dato[0]': q, 'accion': 'Buscar', 'sort_field[0]': 'fpu', 'sort_order[0]': 'desc'}), 'text/html')
        for m in re.findall(r'(BOE-A-20\d\d-\d+)', s)[:12]: print(m)
        print(txt(s)[1500:5000])
    except Exception as e: print('buscador', str(e)[:150])
for celex in ['02006R0561-20240522', '01996L0053-20190814', '32006R0561']:
    try:
        s = get(f'https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:{celex}', 'text/html')
        t = txt(s); print('EUR-Lex', celex, len(t)); print(t[:300])
        for k in ['Artículo 6', 'Artículo 7', 'Artículo 8', 'ANEXO I']:
            j = t.find(k + '\n'); print('---', celex, k); print(t[j:j + 3000] if j > 0 else 'no está')
    except Exception as e: print(celex, 'ERROR', str(e)[:150])
