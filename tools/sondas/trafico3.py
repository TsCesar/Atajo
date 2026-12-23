import json, urllib.request, collections
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
import gzip, io
def get(u, h={}):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Accept-Encoding': 'gzip', **h}), timeout=60); b = r.read()
    if b[:2] == b'\x1f\x8b' and not u.endswith('.gz'): b = gzip.decompress(b)
    x = io.BytesIO(b); x.status = r.status; x.headers = r.headers; return x
for u in ('https://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml', 'https://opendata.ndw.nu/actueel_beeld.xml.gz'):
    try: r = get(u); b = r.read(); print(u, r.status, len(b), dict(r.headers))
    except Exception as e: print('ERROR', u, e)
j = json.loads(get('https://tie.digitraffic.fi/api/traffic-message/v1/messages?inactiveHours=0&includeAreaGeometry=false&situationType=TRAFFIC_ANNOUNCEMENT').read())
print(len(j['features'])); print(json.dumps(j['features'][0]['properties'], ensure_ascii=False)[:2500]); print(collections.Counter(f['properties'].get('trafficAnnouncementType') for f in j['features']))
j = json.loads(get('https://api.euskadi.eus/traffic/v1.0/incidences/byDate/2026/12/23?_page=1').read())
keys = collections.Counter(k for i in j['incidences'] for k in i); print(keys)
for p in (2, 8, 14):
    j = json.loads(get(f'https://api.euskadi.eus/traffic/v1.0/incidences/byDate/2026/12/23?_page={p}').read()); print(p, json.dumps(j['incidences'][:3], ensure_ascii=False))
j = json.loads(get('https://data.transport.gouv.fr/api/datasets?q=bison').read()) if False else None
try:
    j = json.loads(get('https://transport.data.gouv.fr/api/datasets').read())
    for d in j:
        if 'vénement' in d.get('title', '') and 'rout' in d.get('title', '').lower(): print(d['title'], d.get('licence'), d.get('page_url'))
except Exception as e: print('ERROR', e)
x = get('https://informo.madrid.es/informo/tmadrid/incid_aytomadrid.xml').read().decode('utf8'); import re
print(collections.Counter(re.findall(r'<nom_tipo_incidencia>([^<]*)', x)), collections.Counter(re.findall(r'<incid_estado>([^<]*)', x)))
