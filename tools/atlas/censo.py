"""Censo de locales de Madrid entero (abiertos y cerrados), para medir cuánto acierta cada fuente (calibrar.ts).
  censo.py <salida.jsonl>     una línea por local con rótulo: {n, x, y, s: abierto|cerrado}
Ayuntamiento de Madrid, CC BY 4.0."""
import csv, io, json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'search-bench'))
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'search-bench', 'generar.py'), encoding='utf8').read()
exec(src[:src.index('casos, GEN = [], set(')])
NADA = re.compile(r'sin (rotulo|actividad|nombre|identificar)|^\W*$|^local|^vacio|^desconocid|^garaje|^\d+$|^portal|trastero|^s/r|no consta')
p = js('https://datos.madrid.es/api/3/action/package_show?id=200085-0-censo-locales')['result']
u = next(r['url'] for r in p['resources'] if r['format'].upper() == 'CSV' and 'locales' in r['url'])
t = get(u, 400); t = t if ';' in t[:2000] else get(u, 400, 'latin1')
n = {}
with open(sys.argv[1], 'w', encoding='utf8') as out:
    for r in csv.DictReader(io.StringIO(t.lstrip('\ufeff')), delimiter=';'):
        rot, sit = (r.get('rotulo') or '').strip(), fold(r.get('desc_situacion_local') or '')
        e, m = (float((r.get(c) or '0').replace(',', '.') or 0) for c in ('coordenada_x_local', 'coordenada_y_local'))
        n[sit] = n.get(sit, 0) + 1
        if not rot or NADA.search(fold(rot)) or e < 4e5 or m < 4e6 or sit not in ('abierto', 'cerrado'):
            continue
        x, y = utm30(e, m)
        out.write(json.dumps({'n': rot, 'x': round(x, 6), 'y': round(y, 6), 's': sit}, ensure_ascii=False) + '\n')
print('situación de los locales:', n)
