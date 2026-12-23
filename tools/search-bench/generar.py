"""Genera los casos del banco del buscador a partir de registros oficiales que Atajo NO usa para construir sus datos
(censos de locales de Madrid y Barcelona, Renfe, IGN, Euskadi, parques empresariales valencianos, UNESCO, aeropuertos,
SNCF, direcciones de Francia y Países Bajos, licencias de Chicago y Nueva York, metro de Londres, códigos postales).

  generar.py <casos-500.json> <casos.json de la RC2>

La semilla es fija. El 70 % va a «validacion» y no se usa para ajustar el buscador; los 55 casos conocidos de la RC2
van a «desarrollo». A uno de cada cuatro se le aplica una variante de escritura: errata, sin tildes, incompleto, frase
hablada o abreviatura. La verdad de cada caso (nombre y coordenadas) es la del registro."""
import collections, csv, html, io, json, math, random, re, sys, unicodedata, urllib.parse, urllib.request
csv.field_size_limit(1 << 30); R = random.Random(20261223); UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
MAD, BCN, BIO, VLC, SEV, LEON = (-3.7038, 40.4168), (2.1686, 41.3874), (-2.9350, 43.2630), (-0.3763, 39.4699), (-5.9845, 37.3891), (-5.5706, 42.5987)
def get(u, t=120, enc='utf8'): return urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Accept': '*/*'}), timeout=t).read().decode(enc, 'replace')
def js(u, t=120): return json.loads(get(u, t))
def fold(s): return re.sub(r'\s+', ' ', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip()
def dist(a, b): return math.hypot((a[0] - b[0]) * math.cos(math.radians((a[1] + b[1]) / 2)), a[1] - b[1]) * 111.2
def tit(s): return re.sub(r"(?<![\w'’])([a-záéíóúñçàèòüïA-ZÁÉÍÓÚÑÇ])(\w*)", lambda m: m[1].upper() + m[2].lower(), s.strip())
def utm30(e, n):
    k0, a, f = 0.9996, 6378137.0, 1 / 298.257222101; e2 = f * (2 - f); e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2)); x = e - 500000; m = n / k0; mu = m / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu) + (151 * e1 ** 3 / 96) * math.sin(6 * mu); ep = e2 / (1 - e2); c = ep * math.cos(p) ** 2; t = math.tan(p) ** 2
    n1 = a / math.sqrt(1 - e2 * math.sin(p) ** 2); r = a * (1 - e2) / (1 - e2 * math.sin(p) ** 2) ** 1.5; d = x / (n1 * k0)
    lat = p - (n1 * math.tan(p) / r) * (d * d / 2 - (5 + 3 * t + 10 * c - 4 * c * c - 9 * ep) * d ** 4 / 24); lon = (d - (1 + 2 * t + c) * d ** 3 / 6) / math.cos(p); return (math.degrees(lon) - 3, math.degrees(lat))
casos, GEN = [], set('''bar cafeteria restaurante farmacia peluqueria fruteria alimentacion panaderia ferreteria estanco locutorio bazar taller clinica dental autoescuela academia tienda moda hogar centro estetica belleza salon cafe taberna cerveceria hotel hostal pizzeria churreria carniceria pescaderia papeleria copisteria lavanderia tintoreria inmobiliaria gestoria optica joyeria relojeria zapateria floristeria mercado supermercado sin rotulo actividad local garaje parking oficina oficinas administracion loterias de del la el los las y en s r a o i e sl sa market food express restaurant cocktail lounge kebab doner wok sushi express masajes nails uñas unas mobile movil moviles phone store shop viviendas edificio casa casas colegio instituto fabrica antigua antiguo deportivo municipal polideportivo piscina publica biblioteca salud mental hospital iglesia museo palacio teatro convento'''.split())
def distinto(n):
    w = [x for x in re.findall(r'[a-z0-9]+', fold(n)) if len(x) > 2 and x not in GEN]; return len(w) >= 1 and sum(map(len, w)) >= 6
def caso(tipo, q, nombres, en, km, desde, pais, fuente, **o): casos.append({'tipo': tipo, 'q': re.sub(r'\s+', ' ', html.unescape(q)).strip(), 'nombres': nombres, 'en': [round(en[0], 6), round(en[1], 6)], 'km': km, 'desde': [round(desde[0], 4), round(desde[1], 4)], 'pais': pais, 'fuente': fuente, **o})
def fuente(n):
    def d(f):
        a = len(casos)
        try: f()
        except Exception as e: print('ERROR', n, type(e).__name__, e, file=sys.stderr)
        print(f'{n}: {len(casos) - a}', file=sys.stderr); return f
    return d
def toma(l, n): l = list(l); R.shuffle(l); return l[:n]

@fuente('Censo de locales de Madrid')
def _():
    p = js('https://datos.madrid.es/api/3/action/package_show?id=200085-0-censo-locales')['result']; u = next(r['url'] for r in p['resources'] if r['format'].upper() == 'CSV' and 'locales' in r['url'])
    t = get(u, 400); t = t if ';' in t[:2000] else get(u, 400, 'latin1'); rows = list(csv.DictReader(io.StringIO(t.lstrip('\ufeff')), delimiter=';')); print('  columnas', list(rows[0])[:60], len(rows), file=sys.stderr)
    k = lambda r, *n: next((r[c].strip() for c in r if c and c.lower() in n and r[c]), '')
    n = collections.Counter(fold(k(r, 'rotulo')) for r in rows); ok = []
    for r in rows:
        rot = k(r, 'rotulo'); x, y = k(r, 'coordenada_x_local'), k(r, 'coordenada_y_local')
        if not rot or fold(k(r, 'desc_situacion_local')) != 'abierto' or n[fold(rot)] > 2 or not distinto(rot) or len(rot) > 34 or re.search(r'sin (rotulo|actividad)|^\W|\d{4}', fold(rot)): continue
        e, m = float(x.replace(',', '.') or 0), float(y.replace(',', '.') or 0)
        if e < 4e5 or m < 4e6: continue
        ok.append((rot, utm30(e, m), k(r, 'desc_vial_acceso', 'desc_vial_edificio'), k(r, 'num_acceso', 'num_edificio'), k(r, 'clase_vial_acceso', 'clase_vial_edificio')))
    vis = set()
    for i, (rot, at, via, num, cl) in enumerate(toma(ok, 400)):
        if fold(rot) in vis or len(vis) >= 60: continue
        vis.add(fold(rot)); caso('comercio', tit(rot) + (' Madrid' if i % 2 else ''), [rot], at, 0.2, (at[0] + R.uniform(-.02, .02), at[1] + R.uniform(-.015, .015)), 'ES', 'Censo de locales y actividades, Ayuntamiento de Madrid')
    # Direcciones: calle y portal del mismo censo
    for rot, at, via, num, cl in toma([x for x in ok if x[2] and x[3].isdigit() and int(x[3]) > 0 and len(x[2]) > 4], 22): caso('direccion', f'{tit(cl)} {tit(via)} {int(num)}, Madrid', [], at, 0.12, MAD, 'ES', 'Censo de locales y actividades, Ayuntamiento de Madrid', via=cl)

@fuente('Censo comercial de Barcelona')
def _():
    l, off = [], 0
    while True:
        r = js(f'https://opendata-ajuntament.barcelona.cat/data/api/3/action/datastore_search?resource_id=38babeec-5c47-43d3-84e7-b13a4b89004f&limit=32000&offset={off}')['result']['records']
        if not l: print('  columnas', list(r[0])[:60], file=sys.stderr)
        l += r; off += 32000
        if len(r) < 32000: break
    k = lambda r, *n: next((str(r[c]).strip() for c in r if c.lower() in n and r[c]), ''); N = lambda r: k(r, 'nom_local', 'nom_local_', 'n_local'); n = collections.Counter(fold(N(r)) for r in l); ok = [r for r in l if N(r) and n[fold(N(r))] < 3 and distinto(N(r)) and len(N(r)) < 34 and not re.search(r'sense|sin activ|sn$|^sn|locals? tancat|desocupat|\d{4}', fold(N(r))) and k(r, 'latitud')]
    for i, r in enumerate(toma(ok, 40)): at = (float(k(r, 'longitud')), float(k(r, 'latitud'))); caso('comercio', tit(N(r)) + (' Barcelona' if i % 2 else ''), [N(r)], at, 0.2, (at[0] + R.uniform(-.02, .02), at[1] + R.uniform(-.012, .012)), 'ES', 'Censo de locales en planta baja, Ajuntament de Barcelona')
    for r in toma([r for r in ok if k(r, 'nom_via') and (k(r, 'num_policia_inicial') or '').isdigit()], 10): caso('direccion', f"{k(r, 'nom_via')} {int(k(r, 'num_policia_inicial'))}, Barcelona", [], (float(k(r, 'longitud')), float(k(r, 'latitud'))), 0.12, BCN, 'ES', 'Censo de locales en planta baja, Ajuntament de Barcelona')

@fuente('Euskadi, restaurantes y alojamientos')
def _():
    for u, t, n in (('restaurantes_sidrerias_bodegas/opendata/restaurantes.json', 'restaurante', 28), ('hoteles_de_euskadi/opendata/alojamientos.json', 'alojamiento', 14)):
        s = get('https://opendata.euskadi.eus/contenidos/ds_recursos_turisticos/' + u).strip(); l = json.loads(s[s.index('['):s.rindex(']') + 1])
        l = [r for r in l if r.get('latwgs84') and r.get('municipality') and len(r['documentName']) < 38 and distinto(r['documentName'])]
        for r in toma(l, n): m = r['municipality'].split('/')[-1].strip(); caso(t, f"{r['documentName']} {m}", [r['documentName']], (float(r['lonwgs84']), float(r['latwgs84'])), 0.6, BIO, 'ES', 'Open Data Euskadi, recursos turísticos')

@fuente('Madrid: museos, monumentos, deporte, salud y bibliotecas')
def _():
    for i, t, n in (('201132-0-museos', 'museo', 12), ('208844-0-monumentos-edificios', 'monumento', 18), ('200186-0-polideportivos', 'deporte', 9), ('212769-0-atencion-medica', 'salud', 10), ('201747-0-bibliobuses-bibliotecas', 'biblioteca', 5)):
        g = [x for x in js(f'https://datos.madrid.es/egob/catalogo/{i}.json')['@graph'] if x.get('location') and len(x['title']) < 60 and distinto(html.unescape(x['title']))]
        for x in toma(g, n): nom = re.sub(r'\s*\([^)]*\)', '', html.unescape(x['title'])).strip(' .'); caso(t, nom + ('' if 'madrid' in fold(nom) or R.random() < .5 else ' Madrid'), [nom], (x['location']['longitude'], x['location']['latitude']), 0.3, MAD, 'ES', 'Portal de datos abiertos del Ayuntamiento de Madrid')

@fuente('Estaciones de Renfe')
def _():
    l = js('https://data.renfe.com/api/3/action/datastore_search?resource_id=783e0626-6fa8-4ac7-a880-fa53144654ff&limit=3000')['result']['records']; l = [x for x in l if x.get('PAIS') == 'ESPAÑA' and x['LATITUD'] and len(x['DESCRIPCION']) < 34]
    for x in toma(l, 26): n = tit(x['DESCRIPCION']); at = (float(x['LONGITUD']), float(x['LATITUD'])); caso('estacion', f'estación de {n}', [n, 'Estación de ' + n], at, 1.2, R.choice([MAD, (at[0] + .1, at[1] + .08)]), 'ES', 'Renfe, listado de estaciones')

@fuente('Municipios de España')
def _():
    l, off = [], 0
    while off < 8300: r = js(f'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/georef-spain-municipio/records?limit=100&offset={off}&select=mun_name,prov_name,geo_point_2d')['results']; l += r; off += 100 * 9 if len(r) == 100 else 9999
    N = lambda x: (x['mun_name'][0] if isinstance(x['mun_name'], list) else x['mun_name']); P = lambda x: (x['prov_name'][0] if isinstance(x['prov_name'], list) else x['prov_name'])
    for i, x in enumerate(toma(l, 26)): caso('municipio', N(x) + (f', {P(x)}' if i % 2 else ''), [N(x)] + re.split(r'/', N(x)), (x['geo_point_2d']['lon'], x['geo_point_2d']['lat']), 9, R.choice([MAD, LEON]), 'ES', 'IGN, municipios (georef-spain-municipio)')

@fuente('Parques empresariales de la Comunitat Valenciana')
def _():
    t = get('https://dadesobertes.gva.es/dataset/f8fd742e-e472-493e-8a81-7c47c04d7fc6/resource/1d167a26-9137-417a-9597-b6ed860ce686/download/parques-empresariales-de-la-comunitat-valenciana_2026.csv'); d = ';' if t[:400].count(';') > t[:400].count(',') else ','; rows = list(csv.DictReader(io.StringIO(t.lstrip('\ufeff')), delimiter=d)); 
    # El fichero no trae coordenadas utilizables: la verdad es el municipio (se da por bueno a menos de 7 km de su centro)
    vis = [r for r in rows if len(r['area_industrial']) < 48 and distinto(re.sub(r'(?i)pol[ií]gono|industrial|parque|empresarial|[aá]rea', '', r['area_industrial']))]
    for r in toma(vis, 24):
        m = re.split(r'/', r['municipio'])[-1].strip(); q = urllib.parse.quote(f'mun_name like "{m}"'); g = js(f'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/georef-spain-municipio/records?limit=1&select=mun_name,geo_point_2d&where={q}')['results']
        if g and sum(c['tipo'] == 'poligono' for c in casos) < 16: n = tit(r['area_industrial']); caso('poligono', f'{n} {m}', [n, re.sub(r'(?i)pol[ií]gono industrial( de| del)? ?', '', n)], (g[0]['geo_point_2d']['lon'], g[0]['geo_point_2d']['lat']), 7, VLC, 'ES', 'Generalitat Valenciana, parques empresariales')

@fuente('Establecimientos turísticos de Andalucía')
def _():
    p = js('https://www.juntadeandalucia.es/datosabiertos/portal/api/3/action/package_show?id=openrta')['result']; u = next(r['url'] for r in p['resources'] if r['format'] == 'CSV'); t = get(u, 300).lstrip('\ufeff'); d = ';' if t[:3000].count(';') > t[:3000].count(',') else ','; rows = list(csv.DictReader(io.StringIO(t), delimiter=d)); print('  columnas', rows[0], len(rows), file=sys.stderr)
    k = lambda r, *n: next((v.strip() for c, v in r.items() if c and v and any(x in c.lower() for x in n)), '')
    ok = []
    for r in rows:
        try: la, lo = float(k(r, 'latitud', 'lat').replace(',', '.')), float(k(r, 'longitud', 'lon').replace(',', '.'))
        except ValueError: continue
        n, m = k(r, 'nombre', 'denominac', 'rotulo'), k(r, 'municipio')
        if 35 < la < 39 and -8 < lo < -1 and n and m and len(n) < 38 and distinto(n): ok.append((n, m, lo, la))
    for n, m, lo, la in toma(ok, 22): caso('alojamiento', f'{tit(n)} {tit(m)}', [n], (lo, la), 0.6, SEV, 'ES', 'Junta de Andalucía, Registro de Turismo (OpenRTA)')

@fuente('UNESCO')
def _():
    l, off = [], 0
    while True:
        r = js(f'https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/records?limit=100&offset={off}')['results']; l += r; off += 100
        if len(r) < 100: break
    print('  campos', {k: str(v)[:60] for k, v in l[0].items() if not re.search('description|justif|name_', k)}, file=sys.stderr)
    xy = lambda x: next(((v['lon'], v['lat']) for v in x.values() if isinstance(v, dict) and 'lon' in v), None)
    ok = [x for x in l if xy(x) and x.get('name_es') and len(x['name_es']) < 44 and str(x.get('transboundary', '')).lower() not in ('true', '1') and not str(x.get('components_list') or '').count('ref') > 3]
    for x in toma(ok, 60): caso('patrimonio', x['name_es'], [x['name_es'], x.get('name_en') or x['name_es'], x.get('name_fr') or x['name_es']], xy(x), 15, MAD, (re.search(r'[A-Za-z]{2}', str(x.get('iso_codes') or '')) or ['??'])[0].upper(), 'UNESCO, Lista del Patrimonio Mundial')

@fuente('Aeropuertos')
def _():
    l = [r for r in csv.DictReader(io.StringIO(get('https://davidmegginson.github.io/ourairports-data/airports.csv'))) if r['type'] in ('large_airport', 'medium_airport') and r['scheduled_service'] == 'yes' and r['municipality'] and r['iata_code']]
    n = collections.Counter((r['municipality'], r['iso_country']) for r in l); l = [r for r in l if n[(r['municipality'], r['iso_country'])] == 1 and r['type'] == 'large_airport' and '(' not in r['municipality'] and '/' not in r['municipality']]
    for i, r in enumerate(toma(l, 26)): m = r['municipality']; caso('aeropuerto', f'aeropuerto de {m}' if i % 3 else r['iata_code'] + ' airport', [r['name'], f'{m} airport', f'aeropuerto de {m}', f'aeropuerto {m}'], (float(r['longitude_deg']), float(r['latitude_deg'])), 6, MAD, r['iso_country'], 'OurAirports')

@fuente('SNCF')
def _():
    l = [x for off in (0, 700, 1400, 2100) for x in js(f'https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/gares-de-voyageurs/records?limit=100&offset={off}')['results'] if x.get('position_geographique')]
    for x in toma(l, 20): caso('estacion', f"gare de {x['nom']}", [x['nom'], 'Gare de ' + x['nom']], (x['position_geographique']['lon'], x['position_geographique']['lat']), 1.2, (2.3488, 48.8534), 'FR', 'SNCF, gares de voyageurs')

@fuente('Direcciones de Francia y Países Bajos')
def _():
    for c, (x, y) in {'Lyon': (4.8357, 45.764), 'Toulouse': (1.4442, 43.6047), 'Nantes': (-1.5536, 47.2184), 'Dijon': (5.0415, 47.322), 'Pau': (-0.3708, 43.2951), 'Metz': (6.1757, 49.1193)}.items():
        k = 0
        for _ in range(14):
            p = (x + R.uniform(-.03, .03), y + R.uniform(-.02, .02))
            try: f = js(f'https://data.geopf.fr/geocodage/reverse?lon={p[0]:.5f}&lat={p[1]:.5f}&limit=1')['features'][0]
            except Exception: continue
            if f['properties']['type'] != 'housenumber' or k >= 3: continue
            k += 1; caso('direccion', f['properties']['label'], [], f['geometry']['coordinates'], 0.12, (x, y), 'FR', 'Base Adresse Nationale')
    for x, y in ((5.1214, 52.0907), (4.8952, 52.3702), (5.4697, 51.4416), (6.5665, 53.2194)):
        k = 0
        for _ in range(8):
            p = (x + R.uniform(-.03, .03), y + R.uniform(-.02, .02)); d = js(f'https://api.pdok.nl/bzk/locatieserver/search/v3_1/reverse?lat={p[1]:.5f}&lon={p[0]:.5f}&type=adres&rows=1&fl=weergavenaam,centroide_ll')['response']['docs']
            if not d or k >= 3: continue
            m = re.search(r'POINT\(([\d.]+) ([\d.]+)\)', d[0].get('centroide_ll', '')); k += 1; caso('direccion', d[0]['weergavenaam'], [], (float(m[1]), float(m[2])), 0.12, (x, y), 'NL', 'PDOK, BAG')

@fuente('Chicago y Nueva York')
def _():
    l = js("https://data.cityofchicago.org/resource/uupf-x98q.json?$limit=3000&$where=latitude%20IS%20NOT%20NULL%20AND%20license_description%20like%20'Retail%25'"); n = collections.Counter(fold(r.get('doing_business_as_name', '')) for r in l)
    for r in toma([r for r in l if n[fold(r.get('doing_business_as_name', ''))] == 1 and distinto(r['doing_business_as_name']) and not re.search(r'\b(inc|llc|corp|ltd|co)\b', fold(r['doing_business_as_name'])) and len(r['doing_business_as_name']) < 32], 16): at = (float(r['longitude']), float(r['latitude'])); caso('comercio', tit(r['doing_business_as_name']) + ' Chicago', [r['doing_business_as_name']], at, 0.3, (-87.6298, 41.8781), 'US', 'City of Chicago, licencias de actividad')
    l = js("https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis,dba,boro,latitude,longitude&$group=camis,dba,boro,latitude,longitude&$limit=6000&$where=latitude%3E40"); n = collections.Counter(fold(r['dba']) for r in l)
    for r in toma([r for r in l if n[fold(r['dba'])] == 1 and distinto(r['dba']) and len(r['dba']) < 30 and not re.search(r'\b(inc|llc|corp)\b', fold(r['dba']))], 16): caso('restaurante', f"{tit(r['dba'])} {r['boro']}", [r['dba']], (float(r['longitude']), float(r['latitude'])), 0.3, (-73.9857, 40.7484), 'US', 'NYC Open Data, inspecciones de restaurantes')

@fuente('Reino Unido')
def _():
    l = {re.sub(r' Underground Station$', '', x['commonName']): (x['lon'], x['lat']) for x in js('https://api.tfl.gov.uk/StopPoint/Mode/tube')['stopPoints'] if x['commonName'].endswith('Underground Station')}
    for n, at in toma(sorted(l.items()), 10): caso('estacion', f'{n} station London', [n, n + ' station', n + ' Underground Station'], at, 0.6, (-0.1276, 51.5072), 'GB', 'Transport for London')
    for _ in range(10): x = js('https://api.postcodes.io/random/postcodes')['result']; caso('codigo postal', x['postcode'], [], (x['longitude'], x['latitude']), 1.2, (-0.1276, 51.5072), 'GB', 'ONS, códigos postales (postcodes.io)')

# --- variantes de escritura -----------------------------------------------------------------------------------------
def errata(s):
    w = s.split(); i = max(range(len(w)), key=lambda i: len(w[i])); x = w[i]
    if len(x) < 5: return None
    j = R.randrange(1, len(x) - 2); w[i] = R.choice([x[:j] + x[j + 1] + x[j] + x[j + 2:], x[:j] + x[j + 1:], x[:j] + x[j] + x[j:]]); return ' '.join(w) if w[i] != x else None
def sin(s): t = fold(s); return t if t != s else None
def corto(s):
    # Como quien deja de teclear: se corta la última palabra o se quita entera
    w = s.split()
    if len(w) > 3 and R.random() < .5 and distinto(' '.join(w[:-1])) and fold(w[-2]) not in GEN: return ' '.join(w[:-1])
    return ' '.join(w[:-1] + [w[-1][:max(3, len(w[-1]) * 6 // 10)]]) if len(w) > 1 and len(w[-1]) > 5 else None
def frase(s): return R.choice(['llévame a {}', 'quiero ir a {}', 'cómo llegar a {}', 'busca {}', 'dónde está {}']).format(s)
ABR = {'Calle': 'C/', 'Avenida': 'Avda.', 'Plaza': 'Pza.', 'Paseo': 'Pº', 'Carretera': 'Ctra.', 'Glorieta': 'Gta.'}
def abrev(s): w = s.split(); return ' '.join([ABR[w[0]]] + w[1:]) if w[0] in ABR else None
VAR, veces = {'errata': errata, 'sin tildes': sin, 'incompleto': corto, 'frase': frase, 'abreviatura': abrev}, collections.Counter()
for c in casos:
    c['variante'] = 'normal'
    if R.random() < .33:
        # Primero la variante menos usada hasta ahora, para que haya de todas
        for v in sorted(VAR, key=lambda v: (veces[v], v)):
            if v == 'incompleto' and c['tipo'] in ('direccion', 'codigo postal', 'municipio'): continue
            if v == 'errata' and c['tipo'] == 'codigo postal': continue
            q = VAR[v](c['q'])
            if q and q != c['q']: c['q'], c['variante'] = q, v; veces[v] += 1; break
old = json.load(open(sys.argv[2])); R.shuffle(casos); casos = casos[:500 - len(old['casos'])]; nd = round(len(casos) * .3)
for i, c in enumerate(casos): c['conjunto'] = 'desarrollo' if i < nd else 'validacion'; c['id'] = f"{c['tipo'][:9].replace(' ', '')}-{i:03d}"
prev = [{'id': c['id'], 'conjunto': 'desarrollo', 'tipo': c['tipo'], 'variante': 'normal', 'pais': c.get('pais', 'ES'), 'q': c['q'], 'desde': old['desde'][c['desde']], 'nombre': c['nombre'], 'en': c['en'], 'km': c['km'], 'fuente': 'Casos conocidos de la RC1 y la RC2'} for c in old['casos']]
json.dump({'semilla': 20261223, 'generado': '2026-12-23', 'casos': prev + casos}, open(sys.argv[1], 'w'), ensure_ascii=False, indent=0)
print(len(prev) + len(casos), collections.Counter(c['conjunto'] for c in prev + casos), collections.Counter(c['tipo'] for c in casos), collections.Counter(c['pais'] for c in casos), collections.Counter(c['variante'] for c in casos), file=sys.stderr)
