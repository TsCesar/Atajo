"""Los lectores nuevos de tools/atlas/ciudades.py contra los registros de verdad: cuántos dan, de qué y tres ejemplos. Y las licencias que faltaban por ver."""
import collections, json, os, re, sys, traceback, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'atlas'))
import ciudades as C, registros as R
def lee(u):
    try: return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', R.baja(u, n=2).decode('utf8', 'replace')))
    except Exception as e: return f'ERROR {type(e).__name__} {e}'
for f in (C.recarga_francia, C.recarga_alemania, C.paris_terrazas, C.milan, C.melbourne, C.salud_africa('NG'), C.japon):
    print(f'\n=== {f.__name__}', flush=True)
    try:
        l = list(f(None)); k = collections.Counter(p['cat'] for p in l); print(len(l), k.most_common(14), 'sin punto', sum('at' not in p for p in l), 'repetidos', len(l) - len({p['id'] for p in l})); [print('  ', json.dumps(p, ensure_ascii=False)) for p in l[len(l) // 3:len(l) // 3 + 3]]
    except Exception: print('ERROR', traceback.format_exc()[-700:])
