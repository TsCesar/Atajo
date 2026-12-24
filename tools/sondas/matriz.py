"""Cuántos puntos admiten los servidores públicos de rutas en una matriz de tiempos, y qué contestan cuando no. Despacio."""
import json, random, time, urllib.error, urllib.parse, urllib.request
UA = {'User-Agent': 'Atajo-pruebas/3.0 (+https://github.com/TsCesar/Atajo)'}; R = random.Random(7)
def pide(u):
    t = time.time()
    try:
        r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=40); b = r.read(); return r.status, b, time.time() - t, dict(r.headers)
    except urllib.error.HTTPError as e: return e.code, e.read(), time.time() - t, dict(e.headers)
    except Exception as e: return type(e).__name__, str(e).encode(), time.time() - t, {}
def pts(n, r=0.012): return [(round(-5.5671 + R.uniform(-r, r), 6), round(42.5987 + R.uniform(-r, r), 6)) for _ in range(n)]
for modo, os in (('pedestrian', 'routed-foot/table/v1/foot'), ('auto', 'routed-car/table/v1/driving'), ('bicycle', 'routed-bike/table/v1/bike')):
    for n in (10, 25, 40, 50, 60, 80):
        p = pts(n); l = [{'lat': y, 'lon': x} for x, y in p]
        q = urllib.parse.quote(json.dumps({'sources': l, 'targets': l, 'costing': modo, 'units': 'kilometers'}, separators=(',', ':')))
        s, b, d, h = pide('https://valhalla1.openstreetmap.de/sources_to_targets?json=' + q)
        print('valhalla', modo, n, 'url', len(q), '->', s, f'{d:.2f} s', len(b), b[:220] if s != 200 else '', {k: v for k, v in h.items() if 'imit' in k or 'etry' in k}); time.sleep(2)
        s, b, d, h = pide(f"https://routing.openstreetmap.de/{os}/{';'.join(f'{x},{y}' for x, y in p)}?annotations=duration,distance")
        print('osrm    ', modo, n, '->', s, f'{d:.2f} s', len(b), b[:220] if s != 200 else '', {k: v for k, v in h.items() if 'imit' in k or 'etry' in k}); time.sleep(2)
