"""Qué ofrece el IGN por API, sin registro: colecciones de su OGC API Features y si hay en ellas instalaciones con nombre (BTN) que se puedan pedir por zona. Una petición por segundo."""
import json, time, urllib.parse, urllib.request

UA = {'User-Agent': 'Atajo/2.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/json'}


def pide(u, n=400000):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40) as r: b, k = r.read(n), r.headers.get('content-type')
    except Exception as e: b, k = f'FALLO {type(e).__name__} {e} {getattr(e, "read", lambda *_: b"")(300)}'.encode(), '-'
    print(f'\n== {u[:200]} · {int((time.time() - t) * 1000)} ms · {k} · {len(b)}'); time.sleep(1)
    try: return json.loads(b)
    except Exception: print('  ', b[:400]); return None


d = pide('https://api-features.ign.es/collections?f=json')
cs = (d or {}).get('collections', [])
for c in cs: print('  ', c.get('id'), '|', c.get('title'), '|', str(c.get('description'))[:120])
hay = [c['id'] for c in cs if any(w in (c['id'] + str(c.get('title')) + str(c.get('description'))).lower() for w in ('btn', 'topon', 'nombre', 'namedplace', 'name', 'poi', 'servicio', 'instala', 'equip', 'building', 'edific', 'lugar'))]
print('\ncandidatas', hay)
for c in hay[:8]:
    q = pide(f'https://api-features.ign.es/collections/{c}/queryables?f=json')
    print('  ', list((q or {}).get('properties', {}))[:40])
    f = pide(f'https://api-features.ign.es/collections/{c}/items?f=json&limit=3&bbox=-5.53,42.54,-5.50,42.56')
    print('  ', (f or {}).get('numberMatched'), json.dumps((f or {}).get('features', [])[:3], ensure_ascii=False)[:1500])
for u in ('https://www.ign.es/web/ign/portal/cbg-area-cartografia', 'https://centrodedescargas.cnig.es/CentroDescargas/base-topografica-nacional-btn', 'https://centrodedescargas.cnig.es/CentroDescargas/atom', 'https://www.cartociudad.es/geocoder/api/geocoder/entitiesExternal'):
    x = pide(u, 3000); print('  ', type(x).__name__)
