"""Registros abiertos que aún no están en los datos: con qué licencia, qué campos traen y cuántos sitios. No guarda nada."""
import collections, csv, io, json, re, sys, urllib.parse, urllib.request, zipfile
csv.field_size_limit(1 << 30)
UA = {'User-Agent': 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)'}
def get(u, t=240, n=None, h=None):
    r = urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(u, safe=':/?&=%$,()\'*+;@!~[]#'), headers={**UA, **(h or {})}), timeout=t); return r.read(n) if n else r.read()
js = lambda u, **k: json.loads(get(u, **k))
def txt(b):
    for e in ('utf-8-sig', 'cp932', 'latin1'):
        try: return b.decode(e)
        except UnicodeDecodeError: pass
def sonda(n):
    def d(f):
        print(f'\n=== {n}', flush=True)
        try: f()
        except Exception as e: print('ERROR', type(e).__name__, str(e)[:300], flush=True)
        return f
    return d
corto = lambda o, k=1500: json.dumps(o, ensure_ascii=False)[:k]
def csv_(t, n=2):
    d = max(';,\t|', key=t[:4000].count); l = list(csv.DictReader(io.StringIO(t), delimiter=d)); print('filas', len(l)); print('campos', list(l[0])[:60]); [print('  ', corto(x)) for x in l[len(l) // 2:len(l) // 2 + n]]; return l
def paquete(base, i):
    p = js(f'{base}/api/3/action/package_show?id={i}')['result']; print(p.get('title'), '| licencia:', p.get('license_id'), p.get('license_title'), p.get('license_url'), '| cambiado', p.get('metadata_modified')); return p['resources']
def soc(dom, i):
    m = js(f'https://{dom}/api/views/{i}.json'); print(m.get('name'), '| licencia:', m.get('licenseId'), (m.get('license') or {}), m.get('attribution'), '| filas al día', m.get('rowsUpdatedAt'), '| campos', [c['fieldName'] for c in m['columns']][:50])
def ods(dom, i):
    m = js(f'https://{dom}/api/explore/v2.1/catalog/datasets/{i}'); d = m['metas']['default']; print(d.get('title'), '| licencia:', d.get('license'), d.get('license_url'), '| cambiado', d.get('modified'), d.get('records_count')); print('campos', [f['name'] for f in m['fields']])

@sonda('Francia, puntos de recarga (IRVE)')
def _():
    d = js('https://www.data.gouv.fr/api/1/datasets/fichier-consolide-des-bornes-de-recharge-pour-vehicules-electriques/'); print(d['title'], '| licencia:', d['license'], d['last_modified'])
    r = [x for x in d['resources'] if (x.get('format') or '').lower() == 'csv']; [print('  ', x['title'], x['url'], x.get('filesize')) for x in r[:8]]
    l = csv_(txt(get(r[0]['url'], 600))); print('estaciones', len({x['id_station_itinerance'] or x.get('id_station_local') for x in l})); print(collections.Counter(x['nom_enseigne'] for x in l).most_common(15)); print(collections.Counter(x['puissance_nominale'] for x in l).most_common(15)); print(collections.Counter((x['condition_acces'], x['gratuit'], x['prise_type_2'], x['prise_type_combo_ccs']) for x in l).most_common(12))
@sonda('Alemania, puntos de recarga (Bundesnetzagentur)')
def _():
    p = get('https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/E-Mobilitaet/start.html').decode('utf8', 'replace'); u = [x for x in re.findall(r'href="([^"]+)"', p) if re.search('ladesaeulenregister|csv|xlsx', x, re.I)]; print(u[:12]); print(re.findall(r'.{120}(?:CC BY|Creative Commons|Lizenz).{160}', p)[:3])
    c = next((x for x in u if '.csv' in x.lower()), None)
    if c:
        c = urllib.parse.urljoin('https://www.bundesnetzagentur.de/', c.replace('&amp;', '&')); t = txt(get(c, 600)); i = next(i for i, x in enumerate(t.splitlines()) if x.count(';') > 10 and 'Betreiber' in x); print('cabecera en', i); print('\n'.join(t.splitlines()[:i])[:600]); csv_('\n'.join(t.splitlines()[i:]))
@sonda('Italia, farmacias')
def _():
    p = get('https://www.dati.salute.gov.it/it/dataset/farmacie/').decode('utf8', 'replace'); u = re.findall(r'href="([^"]+)"', p); print([x for x in u if re.search('csv|zip|json', x, re.I)][:10]); print(re.findall(r'.{0,80}(?:IODL|Licenza|CC BY).{0,120}', p)[:4])
@sonda('Italia, farmacias (otra dirección)')
def _():
    for u in ('https://www.dati.salute.gov.it/sites/default/files/opendata/FRM_FARMA_5_20261228.csv', 'https://www.dati.salute.gov.it/imgs/C_17_dataset_5_download_itemDownload0_upFile.CSV'):
        try: print(u); csv_(txt(get(u))); break
        except Exception as e: print('  ', type(e).__name__, str(e)[:120])
@sonda('Italia, gasolineras')
def _():
    t = txt(get('https://www.mimit.gov.it/images/exportCSV/anagrafica_impianti_attivi.csv')); print(t[:300]); csv_('\n'.join(t.splitlines()[1:]))
    t = txt(get('https://www.mimit.gov.it/images/exportCSV/prezzo_alle_8.csv')); print(t[:300]); csv_('\n'.join(t.splitlines()[1:]))
@sonda('Francia, precios de carburante')
def _():
    ods('data.economie.gouv.fr', 'prix-des-carburants-en-france-flux-instantane-v2'); print(corto(js('https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/records?limit=2'), 4000))
@sonda('París, terrazas')
def _(): ods('opendata.paris.fr', 'terrasses-autorisations'); print(corto(js('https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/terrasses-autorisations/records?limit=2'), 2500))
@sonda('Milán')
def _():
    for i in ('ds58_economia_pubblici_esercizi_in_piano', 'ds3043-commercio-botteghe-storiche-2026', 'ds250-economia-artigianato-settore-alimentare', 'ds252-economia-media-grande-distribuzione'):
        try:
            r = paquete('https://dati.comune.milano.it', i); u = next(x['url'] for x in r if re.search('geojson', (x.get('format') or '') + x['url'], re.I)); j = js(u); print('  ', len(j['features'])); [print('  ', corto(f, 900)) for f in j['features'][5:7]]
        except Exception as e: print('  ', i, type(e).__name__, str(e)[:120])
@sonda('València')
def _():
    for i in ('recursos-turisticos', 'monuments-turistics-monumentos-turisticos'):
        r = paquete('https://opendata.vlci.valencia.es', i); u = next(x['url'] for x in r if re.search('geojson', (x.get('format') or '') + x['url'], re.I)); j = js(u); print('  ', len(j['features'])); [print('  ', corto(f, 900)) for f in j['features'][5:7]]
@sonda('San Francisco')
def _(): soc('data.sfgov.org', 'g8m3-pdis'); print(corto(js("https://data.sfgov.org/resource/g8m3-pdis.json?$limit=2&$where=location_end_date IS NULL AND self_reported_naics_code like '722%25'"), 2500)); print(corto(js("https://data.sfgov.org/resource/g8m3-pdis.json?$select=self_reported_naics_code,naics_code_descriptions_list,count(*)&$where=location_end_date IS NULL AND dba_end_date IS NULL AND location IS NOT NULL AND city='San Francisco'&$group=self_reported_naics_code,naics_code_descriptions_list&$order=count(*) desc&$limit=60"), 6000))
@sonda('Austin')
def _(): soc('data.austintexas.gov', 'ecmv-9xxi'); print(corto(js('https://data.austintexas.gov/resource/ecmv-9xxi.json?$limit=2&$order=inspection_date desc'), 1500))
@sonda('Boston')
def _():
    d = js('https://data.boston.gov/api/3/action/package_show?id=active-food-establishment-licenses')['result']; print(d['title'], d.get('license_id'), d.get('license_title')); r = js('https://data.boston.gov/api/3/action/datastore_search?resource_id=f1e13724-284d-478c-b8bc-ef042aa5b70b&limit=32000')['result']['records']; print(len(r), corto(r[5:7], 1500)); print(collections.Counter((x.get('descript'), x.get('licstatus')) for x in r).most_common(12))
@sonda('Nueva Orleans')
def _(): soc('data.nola.gov', 'hjcd-grvu'); print(corto(js('https://data.nola.gov/resource/hjcd-grvu.json?$limit=2'), 1500)); print(corto(js('https://data.nola.gov/resource/hjcd-grvu.json?$select=businesstype,count(*)&$group=businesstype&$order=count(*) desc&$limit=90'), 7000))
@sonda('Melbourne')
def _():
    for i in ('cafes-and-restaurants-with-seating-capacity', 'business-establishments-with-address-and-industry-classification', 'bars-and-pubs-with-patron-capacity'):
        ods('data.melbourne.vic.gov.au', i); print(corto(js(f'https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/{i}/records?limit=2&order_by=census_year%20desc'), 1800)); print(corto(js(f'https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/{i}/records?select=census_year,count(*)%20as%20n&group_by=census_year&order_by=census_year%20desc&limit=3'), 500))
    print(corto(js('https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/business-establishments-with-address-and-industry-classification/records?select=industry_anzsic4_description,count(*)%20as%20n&group_by=industry_anzsic4_description&order_by=n%20desc&limit=100'), 9000))
@sonda('Buenos Aires')
def _(): r = paquete('https://data.buenosaires.gob.ar', 'oferta-establecimientos-gastronomicos'); csv_(txt(get(next(x['url'] for x in r if 'csv' in (x.get('format') or '').lower()))))
@sonda('Recife')
def _(): r = paquete('http://dados.recife.pe.gov.br', 'bares-e-restaurantes'); csv_(txt(get(next(x['url'] for x in r if 'csv' in (x.get('format') or '').lower()))))
@sonda('Ámsterdam, hostelería')
def _():
    j = js('https://api.data.amsterdam.nl/v1/horeca/exploitatievergunning?_format=json&_pageSize=1000&_crs=EPSG:4326', h={'Accept-Crs': 'EPSG:4326'}); l = j['_embedded']['exploitatievergunning']; print(len(l), corto(l[3:5], 3000)); print(collections.Counter((x.get('zaakcategorie'), x.get('statusVergunning') or x.get('zaakstatus')) for x in l).most_common(20)); s = js('https://api.data.amsterdam.nl/v1/horeca/'); print(corto(s, 800))
@sonda('Japón, permisos de alimentación (BODIK)')
def _():
    r = js('https://data.bodik.jp/api/3/action/package_search?q=' + '食品等営業許可' + '&rows=300')['result']; print('conjuntos', r['count']); print(collections.Counter(p.get('license_id') for p in r['results']).most_common()); vistos = collections.Counter()
    for p in r['results']:
        for x in p['resources']:
            if (x.get('format') or '').upper() != 'CSV': continue
            try:
                t = txt(get(x['url'], 60)); h = next(csv.reader(io.StringIO(t))); n = t.count('\n'); xy = [c for c in h if re.search('緯度|経度|latitude|longitude', c, re.I)]; vistos['con posición' if xy else 'sin posición'] += n
                if sum(vistos.values()) < 9e9 and len(vistos) and vistos['mostrados'] < 6: vistos['mostrados'] += 1; print(p.get('license_id'), p['title'], n, h[:40]); print('   ', t.splitlines()[1][:300])
            except Exception as e: vistos['error'] += 1
            break
    print(vistos)
@sonda('África, centros de salud')
def _():
    r = paquete('https://data.humdata.org', 'health-facilities-in-sub-saharan-africa'); print([(x['name'], x['url'], x.get('format')) for x in r]); import subprocess; subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'openpyxl']); import openpyxl
    w = openpyxl.load_workbook(io.BytesIO(get(next(x['url'] for x in r if re.search('xlsx?', x['url'] + (x.get('format') or ''), re.I)), 300)), read_only=True)
    for s in w.worksheets: print(s.title, s.max_row, s.max_column)
    s = max(w.worksheets, key=lambda s: s.max_row or 0); f = list(s.iter_rows(values_only=True)); print(f[0]); [print(x) for x in f[1000:1003]]; h = [str(x or '').strip().lower() for x in f[0]]; print(collections.Counter(x[h.index('country')] for x in f[1:]).most_common(60)); print(collections.Counter(x[next(i for i, q in enumerate(h) if 'facility t' in q)] for x in f[1:]).most_common(60))
@sonda('Singapur')
def _(): print(corto(js('https://api-production.data.gov.sg/v2/public/api/datasets/d_4a086da0a5553be1d89383cd90d07ecd/metadata'), 1500))
