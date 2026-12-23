#!/usr/bin/env python3
"""Países y regiones que publica Geofabrik, con el tamaño de cada extracto (de sus páginas, sin descargar los datos)."""
import json, re, time, urllib.request
UA = {'User-Agent': 'Atajo-sondas/3.0 (+https://github.com/TsCesar/Atajo)'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read().decode('utf-8', 'replace')
idx = json.loads(get('https://download.geofabrik.de/index-v1-nogeom.json'))
feats = [f['properties'] for f in idx['features']]
print('entradas', len(feats))
sizes = {}
for c in ['africa', 'antarctica', 'asia', 'australia-oceania', 'central-america', 'europe', 'north-america', 'south-america', 'europe/france', 'europe/germany', 'europe/italy', 'europe/spain', 'europe/great-britain', 'europe/united-kingdom', 'europe/poland', 'europe/netherlands', 'north-america/us', 'north-america/canada', 'south-america/brazil', 'asia/india', 'asia/japan', 'asia/china', 'russia']:
    try:
        h = get(f'https://download.geofabrik.de/{c}.html')
        for m in re.finditer(r'href="([^"]+-latest\.osm\.pbf)".*?\(([\d.]+)&nbsp;(MB|GB|KB)\)', h, re.S):
            sizes[m[1].split('/')[-1].replace('-latest.osm.pbf', '')] = float(m[2]) * {'GB': 1000, 'MB': 1, 'KB': .001}[m[3]]
    except Exception as e: print(c, str(e)[:80])
    time.sleep(0.5)
out = [[f['id'], f.get('parent', ''), f['name'], ','.join(f.get('iso3166-1:alpha2', [])), round(sizes.get(f['id'].split('/')[-1], 0), 1)] for f in feats]
print(json.dumps(out, ensure_ascii=False))
