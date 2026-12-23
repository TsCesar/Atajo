import re, json, urllib.request, gzip, collections
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept-Encoding': 'gzip'}
def get(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90); b = r.read()
    while b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
    return r, b.decode('utf8', 'replace')
r, t = get('https://opendata.ndw.nu/'); print(re.findall(r'href="([^"]+\.(?:gz|xml|csv|zip|json))"', t)); print(re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', t))[-2500:])
for f in ('actueel_beeld.xml.gz', 'planningsfeed_wegwerkzaamheden_en_evenementen.xml.gz', 'veiligheidsgerelateerde_berichten_srti.xml.gz', 'tijdelijke_verkeersmaatregelen_afsluitingen.xml.gz'):
    try:
        r, x = get('https://opendata.ndw.nu/' + f); print('\n===', f, len(x), r.headers.get('last-modified'), r.headers.get('access-control-allow-origin'), dict(collections.Counter(re.findall(r'xsi:type="(?:\w+:)?(\w+)"', x)).most_common(14)))
        i = x.find('situationRecord '); print(x[max(0, i - 300):i + 2600])
    except Exception as e: print('ERROR', f, e)
def ej(u, k):
    try:
        r, x = get(u); j = json.loads(x); l = j.get(k, []); print('\n===', u, len(l)); print(json.dumps({**l[0], 'geometry': None}, ensure_ascii=False)[:1500] if l else '')
    except Exception as e: print('ERROR', u, e)
for s in ('closure', 'roadworks', 'warning', 'electric_charging_station'): ej(f'https://verkehr.autobahn.de/o/autobahn/A3/services/{s}', s)
for u in ('https://api.euskadi.eus/traffic/v1.0/incidences/byDate/2026/12/23?_page=1', 'https://api.euskadi.eus/traffic/v1.0/incidences/byDate/2026/12/23/byRegion/1?_page=1', 'https://api.euskadi.eus/traffic/v1.0/cameras?_page=1'):
    try: r, x = get(u); print('\n===', u, len(x), x[:900])
    except Exception as e: print('ERROR', u, e)
r, x = get('http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml')
recs = re.findall(r'<ns2:situationRecord .*?</ns2:situationRecord>', x, re.S); print('\n=== Francia', len(recs))
for k in ('Accident', 'AbnormalTraffic', 'RoadOrCarriagewayOrLaneManagement', 'VehicleObstruction'):
    m = next((q for q in recs if f'ns2:{k}"' in q[:200]), ''); print('\n--', k, m[:3300])
r, x = get('https://www.verkeerscentrum.be/uitwisseling/datex2v3full')
recs = re.findall(r'<ns2:situationRecord .*?</ns2:situationRecord>', x, re.S); print('\n=== Flandes', len(recs))
for k in ('AbnormalTraffic', 'RoadOrCarriagewayOrLaneManagement'):
    m = next((q for q in recs if f'ns2:{k}"' in q[:200]), ''); print('\n--', k, m[:3300])
