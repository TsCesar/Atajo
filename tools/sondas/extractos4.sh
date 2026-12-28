#!/usr/bin/env bash
# Nombres de los extractos de los países que faltan, en Geofabrik y en OpenStreetMap Francia. No descarga ningún extracto.
python3 - <<'PY'
import json, re, urllib.request
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)'}), timeout=60).read().decode('utf-8', 'replace')
try:
    j = json.loads(get('https://download.geofabrik.de/index-v1-nogeom.json'))
    for f in j['features']:
        p = f['properties']
        if re.search('virgin|helena|bissau|solomon|jamaica|mongolia|iran|yemen|palau|marshall|kiribati|micronesia|nauru|tuvalu|wallis|fiji|maldives|greenland|china|^russia|brunei|hong|macau|taiwan|palestin|antarctica', p['id']): print('Geofabrik', p['id'], p['urls'].get('pbf'), p.get('iso3166-1:alpha2'))
except Exception as e: print('Geofabrik', type(e).__name__, e)
for d in ('', 'oceania/', 'africa/', 'asia/', 'central-america/', 'north-america/', 'russia/'):
    try: print('Francia', d or '/', ' '.join(x for x in re.findall(r'href="([^"?/][^"]*?)"', get(f'https://download.openstreetmap.fr/extracts/{d}')) if not x.endswith(('.md5', '.txt', 'state.txt')))[:1800])
    except Exception as e: print('Francia', d, type(e).__name__, e)
PY
