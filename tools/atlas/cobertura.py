"""Reúne registros oficiales que Atajo no usa para construir sus paquetes, para medir cuánto de lo que hay en la calle
está en ellos (cobertura.ts): censos de locales de Madrid y Barcelona (con los cerrados), restaurantes y alojamientos de
Euskadi y Andalucía, estaciones de Renfe y SNCF, inspecciones de alimentación de Francia, Reino Unido y Nueva York. Para la
guía turística: Lista del Patrimonio Mundial, museos y monumentos de Madrid, museos de Castilla y León y museos de Francia.

  cobertura.py <registros.jsonl>        una línea por local: {f, cc, n, x, y, s: abierto|cerrado, t}
"""
import csv, html, io, json, re, sys, os, random, urllib.parse, xml.etree.ElementTree as ET
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'search-bench'))
import importlib.util
# Se aprovechan las funciones de generar.py sin ejecutar sus fuentes
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'search-bench', 'generar.py'), encoding='utf8').read()
exec(src[:src.index('casos, GEN = [], set(')])
R = random.Random(20261223); out = open(sys.argv[1], 'w', encoding='utf8')
def pon(f, cc, l, n):
    l = [x for x in l if x[0] and len(x[0]) > 2 and x[1]]; R.shuffle(l)
    for nom, at, s, t in l[:n]: out.write(json.dumps({'f': f, 'cc': cc, 'n': html.unescape(nom).strip(), 'x': round(at[0], 6), 'y': round(at[1], 6), 's': s, 't': t}, ensure_ascii=False) + '\n')
    print(f'{f}: {min(n, len(l))} de {len(l)}', file=sys.stderr)
def fuente(fn):
    try: fn()
    except Exception as e: print('ERROR', fn.__name__, type(e).__name__, str(e)[:200], file=sys.stderr)
NADA = re.compile(r'sin (rotulo|actividad|nombre|identificar)|^\W*$|^local|^vacio|^desconocid|^garaje|^\d+$|^portal|trastero|^s/r|no consta')

@fuente
def madrid():
    p = js('https://datos.madrid.es/api/3/action/package_show?id=200085-0-censo-locales')['result']; u = next(r['url'] for r in p['resources'] if r['format'].upper() == 'CSV' and 'locales' in r['url'])
    t = get(u, 400); t = t if ';' in t[:2000] else get(u, 400, 'latin1'); ab, ce = [], []
    for r in csv.DictReader(io.StringIO(t.lstrip('\ufeff')), delimiter=';'):
        rot, sit = (r.get('rotulo') or '').strip(), fold(r.get('desc_situacion_local') or '')
        e, m = (float((r.get(c) or '0').replace(',', '.') or 0) for c in ('coordenada_x_local', 'coordenada_y_local'))
        if not rot or NADA.search(fold(rot)) or e < 4e5 or m < 4e6: continue
        (ab if sit == 'abierto' else ce if sit == 'cerrado' else []).append((rot, utm30(e, m), 'abierto' if sit == 'abierto' else 'cerrado', 'comercio'))
    pon('Censo de locales de Madrid', 'ES', ab, 5000); pon('Censo de locales de Madrid (cerrados)', 'ES', ce, 2500)

@fuente
def barcelona():
    l, off = [], 0
    while True:
        r = js(f'https://opendata-ajuntament.barcelona.cat/data/api/3/action/datastore_search?resource_id=38babeec-5c47-43d3-84e7-b13a4b89004f&limit=32000&offset={off}')['result']['records']; l += r; off += 32000
        if len(r) < 32000: break
    pon('Censo de locales de Barcelona', 'ES', [(str(r['Nom_Local']), (float(r['Longitud']), float(r['Latitud'])), 'abierto', 'comercio') for r in l if r.get('Nom_Local') and r.get('Longitud') and not NADA.search(fold(str(r['Nom_Local']))) and fold(str(r['Nom_Local'])) not in ('sn', 'bar', 'none')], 4000)

@fuente
def euskadi():
    for u, t in (('restaurantes_sidrerias_bodegas/opendata/restaurantes.json', 'restaurante'), ('hoteles_de_euskadi/opendata/alojamientos.json', 'alojamiento')):
        s = get('https://opendata.euskadi.eus/contenidos/ds_recursos_turisticos/' + u).strip(); l = json.loads(s[s.index('['):s.rindex(']') + 1])
        pon(f'Euskadi, {t}s', 'ES', [(r['documentName'], (float(r['lonwgs84']), float(r['latwgs84'])), 'abierto', t) for r in l if r.get('latwgs84') and r.get('lonwgs84')], 3000)

@fuente
def andalucia():
    p = js('https://www.juntadeandalucia.es/datosabiertos/portal/api/3/action/package_show?id=openrta')['result']; u = next(r['url'] for r in p['resources'] if r['format'] == 'CSV'); t = get(u, 400).lstrip('\ufeff'); d = max(';,|', key=t[:3000].count)
    k = lambda r, *n: next((v.strip() for c, v in r.items() if c and isinstance(v, str) and v and any(x in c.lower() for x in n)), ''); l = []
    for i, r in enumerate(csv.DictReader(io.StringIO(t), delimiter=d)):
        if not i: print('  columnas', {a: str(b)[:40] for a, b in r.items()}, file=sys.stderr)
        try: la, lo = float(k(r, 'latitud', 'lat').replace(',', '.')), float(k(r, 'longitud', 'lon').replace(',', '.'))
        except ValueError: continue
        if 35 < la < 39 and -8 < lo < -1: l.append((k(r, 'nombre', 'denominac', 'rotulo'), (lo, la), 'abierto', 'alojamiento'))
    pon('Andalucía, registro de turismo', 'ES', l, 4000)

@fuente
def renfe():
    l = js('https://data.renfe.com/api/3/action/datastore_search?resource_id=783e0626-6fa8-4ac7-a880-fa53144654ff&limit=3000')['result']['records']
    pon('Estaciones de Renfe', 'ES', [(x['DESCRIPCION'], (float(x['LONGITUD']), float(x['LATITUD'])), 'abierto', 'estacion') for x in l if x.get('PAIS') == 'ESPAÑA' and x['LATITUD']], 3000)

@fuente
def francia():
    l = []
    for off in range(0, 10000, 100):
        r = js(f'https://dgal.opendatasoft.com/api/explore/v2.1/catalog/datasets/export_alimconfiance/records?limit=100&offset={off}&order_by=date_inspection%20desc')['results']; l += r
        if len(r) < 100: break
    print('  campos', list(l[0]) if l else None, file=sys.stderr)
    pon("Francia, Alim'confiance (inspecciones recientes)", 'FR', [(x.get('app_libelle_etablissement') or '', (x['geores']['lon'], x['geores']['lat']), 'abierto', 'comida') for x in l if x.get('geores')], 4000)

@fuente
def sncf():
    l = [x for off in range(0, 3300, 100) for x in js(f'https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/gares-de-voyageurs/records?limit=100&offset={off}')['results'] if x.get('position_geographique')]
    pon('Estaciones de SNCF', 'FR', [(x['nom'], (x['position_geographique']['lon'], x['position_geographique']['lat']), 'abierto', 'estacion') for x in l], 3000)

@fuente
def reino_unido():
    l = []
    for c in ('FHRS506', 'FHRS413', 'FHRS555', 'FHRS773'):  # Camden, Leeds, Cardiff y otra autoridad local
        try: x = ET.fromstring(get(f'https://ratings.food.gov.uk/api/open-data-files/{c}en-GB.xml', 200).lstrip('\ufeff'))
        except Exception as e: print('  sin', c, str(e)[:80], file=sys.stderr); continue
        for e in x.iter('EstablishmentDetail'):
            g = e.find('Geocode'); t = e.findtext('BusinessType') or ''
            if g is None or not g.findtext('Longitude') or not re.search('Restaurant|Pub|Retailer|Takeaway|Hotel', t): continue
            l.append((e.findtext('BusinessName') or '', (float(g.findtext('Longitude')), float(g.findtext('Latitude'))), 'abierto', 'comida'))
    pon('Reino Unido, Food Hygiene Rating', 'GB', l, 4000)

@fuente
def nueva_york():
    l = js("https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis,dba,latitude,longitude&$group=camis,dba,latitude,longitude&$limit=30000&$where=latitude%3E40%20AND%20inspection_date%3E'2026-01-01'")
    pon('Nueva York, restaurantes inspeccionados en 2026', 'US', [(r['dba'], (float(r['longitude']), float(r['latitude'])), 'abierto', 'comida') for r in l if r.get('dba')], 4000)

@fuente
def chicago():
    k = lambda q: [(r['doing_business_as_name'], (float(r['longitude']), float(r['latitude'])), 'abierto', 'comercio') for r in js('https://data.cityofchicago.org/resource/uupf-x98q.json?$limit=5000&$where=' + urllib.parse.quote(q)) if r.get('doing_business_as_name')]
    b = "latitude IS NOT NULL AND (license_description like 'Retail%' OR license_description like 'Limited Business%')"
    pon('Chicago, licencias de actividad', 'US', k(b + " AND application_type='RENEW'"), 2500)
    pon('Chicago, aperturas desde julio de 2026', 'US', k(b + " AND application_type='ISSUE' AND license_start_date>'2026-07-01'"), 2500)


def pon_turismo(f, cc, l, n, t='turismo'):
    """Sitios que se visitan: cada uno con todos los nombres que da el registro."""
    l = [x for x in l if x[0] and x[1]]; R.shuffle(l)
    for noms, at in l[:n]:
        noms = [html.unescape(re.sub(r'<[^>]+>', '', x)).strip() for x in noms if x]
        out.write(json.dumps({'f': f, 'cc': cc, 'n': noms[0], 'nn': noms, 'x': round(at[0], 6), 'y': round(at[1], 6), 's': 'abierto', 't': t}, ensure_ascii=False) + '\n')
    print(f'{f}: {min(n, len(l))} de {len(l)}', file=sys.stderr)


geo = lambda x: next(((float(v['lon']), float(v['lat'])) for v in x.values() if isinstance(v, dict) and 'lon' in v), None)


def ods(base, ds, extra=''):
    """Un conjunto entero de un portal Opendatasoft."""
    return js(f'{base}/api/explore/v2.1/catalog/datasets/{ds}/exports/json?{extra}', 300)


@fuente
def patrimonio_mundial():
    por = {}
    for x in ods('https://data.unesco.org', 'whc001'):
        cc = re.findall(r'[A-Za-z]{2}', str(x.get('iso_codes') or ''))
        if len(cc) != 1 or not geo(x):
            continue  # los que están en varios países no tienen un solo punto
        por.setdefault(cc[0].upper(), []).append(([x.get('name_es'), x.get('name_en'), x.get('name_fr')], geo(x)))
    for cc, l in por.items():
        pon_turismo('Patrimonio Mundial (UNESCO)', cc, l, 200, 'unesco')


@fuente
def turismo_madrid():
    for i, t in (('201132-0-museos', 'Museos de Madrid (Ayuntamiento)'), ('208844-0-monumentos-edificios', 'Monumentos de Madrid (Ayuntamiento)')):
        g = [x for x in js(f'https://datos.madrid.es/egob/catalogo/{i}.json')['@graph'] if x.get('location')]
        pon_turismo(t, 'ES', [([re.sub(r'\s*\([^)]*\)', '', x['title'])], (x['location']['longitude'], x['location']['latitude'])) for x in g], 1500)


@fuente
def museos_jcyl():
    base = 'https://analisis.datosabiertos.jcyl.es'
    l = js(f'{base}/api/explore/v2.1/catalog/datasets?limit=20&where=' + urllib.parse.quote('search("museos")'))['results']
    print('  JCyL, conjuntos con «museos»:', [x['dataset_id'] for x in l], file=sys.stderr)
    ds = next(x['dataset_id'] for x in l if 'museo' in x['dataset_id'] and not re.search('visit|estad|encuesta', x['dataset_id']))
    d = ods(base, ds); print('  campos', list(d[0])[:30], file=sys.stderr)
    name = next(k for k in d[0] if re.search('nombre|denominac', k))
    pon_turismo(f'Museos de Castilla y León (Junta, {ds})', 'ES', [([x.get(name)], geo(x)) for x in d if geo(x)], 1000)


@fuente
def museos_francia():
    base = 'https://data.culture.gouv.fr'
    d = ods(base, 'musees-de-france-base-museofile'); print('  campos', list(d[0])[:30], file=sys.stderr)
    name = next(k for k in d[0] if re.search('nom_?off|^nom', k))
    pon_turismo('Musées de France (Muséofile)', 'FR', [([x.get(name), x.get('nom_usage') or x.get('autnom') or None], geo(x)) for x in d if geo(x)], 1500)
