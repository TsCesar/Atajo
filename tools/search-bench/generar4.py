"""Juego de pruebas PRECINTADO del buscador para la RC4: unas 600 búsquedas de los cinco continentes.

  generar4.py <salida.json>

La verdad de cada caso (nombre y posición) sale de registros que Atajo NO usa para construir sus datos: recursos turísticos de València,
Renfe, IGN y entidades sociales y comercios centenarios de Cataluña; terrazas de París y SNCF; comercios de Milán; farmacias y
restauración de ciudades alemanas; licencias de ciudades británicas; San Francisco, Nueva Orleans, Austin y Boston; horeca de Ámsterdam;
Buenos Aires, Recife, Melbourne, Singapur, Oita y Ciudad del Cabo; centros de salud de África; GeoNames, UNESCO y aeropuertos.
Las direcciones y los códigos postales, de los callejeros oficiales, que son la única verdad posible de un portal.

Hay dos. El primero (semilla 20261228) se pasó una vez, el 29/12/2026, con el buscador de 5682ca5; después se abrió para ver las causas y sirvió para
corregirlo. El segundo (SEMILLA=20261229) se saca con la misma receta y las mismas proporciones, y solo quita lo que en el primero no eran
búsquedas que haga nadie (`LIMPIO`): direcciones de Milán con el texto interno del registro, centros de salud con las letras rotas, el número de ficha
delante de los monumentos de València, locales de Austin marcados «OOB» (cerrados) y nombres de personas físicas (autónomos de San Francisco y
granjas de Cataluña), que además no pintan nada en un banco de pruebas.

El tercero (SEMILLA=20261230) es para la RC5: igual que el segundo, sin los sitios que ya salían en los otros. Se pasó una vez el 30/12/2026 y se abrió, porque la RC5
iba peor que la RC4 en estaciones y aeropuertos. El cuarto (SEMILLA=20261231) es la medida final, con el buscador ya corregido.

Precintado quiere decir que quien programa el buscador no mira los casos ni sus resultados uno a uno: solo los totales. El juego de
500 de la RC3 (casos-500.json) ya se ha mirado y sirve para ajustar. La semilla es fija y no se quita ningún caso porque salga mal.
A uno de cada tres se le cambia la escritura: errata, sin tildes, a medio escribir, frase hablada, abreviatura o en otro idioma."""
import collections, csv, html, io, json, math, os, random, re, sys, unicodedata, urllib.parse, urllib.request, zipfile
SEMILLA = int(os.environ.get('SEMILLA') or 20261228); LIMPIO = SEMILLA != 20261228
csv.field_size_limit(1 << 30); R = random.Random(SEMILLA); UA = {'User-Agent': 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)'}
MAD, LEON, VLC, BCN, SEV = (-3.7038, 40.4168), (-5.5706, 42.5987), (-0.3763, 39.4699), (2.1686, 41.3874), (-5.9845, 37.3891)
def get(u, t=180, h=None): return urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(u, safe=':/?&=%$,()\'*+;@!~[]#'), headers={**UA, **(h or {})}), timeout=t).read()
def txt(u, **k):
    b = get(u, **k)
    for e in ('utf-8-sig', 'cp932', 'latin1'):
        try: return b.decode(e)
        except UnicodeDecodeError: pass
js = lambda u, **k: json.loads(get(u, **k)); fold = lambda s: re.sub(r'\s+', ' ', ''.join(c for c in unicodedata.normalize('NFD', (s or '').lower()) if unicodedata.category(c) != 'Mn')).strip()
def tit(s): return re.sub(r"(?<![\w'’])([^\W\d_])(\w*)", lambda m: m[1].upper() + m[2].lower(), s.strip()) if s == s.upper() else s.strip()
GEN = set('bar cafeteria restaurante farmacia peluqueria tienda hotel centro cafe restaurant shop store the and pub bistro salon market deli food pizza grill kitchen house club la le les el los las de di da del of ristorante trattoria pizzeria farmacia apotheke gaststatte boulangerie tabac brasserie sarl'.split())
def distinto(n): w = [x for x in re.findall(r'\w+', fold(n)) if len(x) > 2 and x not in GEN]; return len(w) >= 1 and sum(map(len, w)) >= 5 and not re.search(r'\b(inc|llc|corp|ltd|gmbh|s\.?r\.?l|spa|sas|trust|estate|dba|association|foundation)\b|\d{4}|[<>|/\\@#]', fold(n))
casos = []
def caso(tipo, q, nombres, en, km, desde, pais, fuente, **o): casos.append({'tipo': tipo, 'q': re.sub(r'\s+', ' ', html.unescape(q)).strip(), 'nombres': [n for n in nombres if n], 'en': [round(float(en[0]), 6), round(float(en[1]), 6)], 'km': km, 'desde': [round(desde[0], 4), round(desde[1], 4)], 'pais': pais, 'fuente': fuente, **o})
def fuente(n):
    def d(f):
        a = len(casos)
        try: f()
        except Exception as e: print('ERROR', n, type(e).__name__, str(e)[:200])
        print(f'{n}: {len(casos) - a}', flush=True); return f
    return d
def toma(l, n): l = list(l); R.shuffle(l); return l[:n]
cerca = lambda at, k=.02: (at[0] + R.uniform(-k, k), at[1] + R.uniform(-k, k) * .75)
def unicos(l, nombre):
    """Sin cadenas: si un nombre se repite, no se sabría de qué local se habla."""
    n = collections.Counter(fold(nombre(x)) for x in l); return [x for x in l if n[fold(nombre(x))] == 1 and distinto(nombre(x)) and 3 < len(nombre(x)) < 36]
def negocios(l, n, ciudad, pais, fuente_, tipo='comercio', km=.25, lejos=MAD):
    """`l`: (nombre, posición). La mitad se busca con la ciudad detrás; uno de cada cuatro, desde España."""
    for i, (nom, at) in enumerate(toma(unicos(l, lambda x: x[0]), n)): fuera = i % 4 == 3 and pais != 'ES'; caso(tipo, tit(nom) + (f' {ciudad}' if i % 2 or fuera else ''), [nom], at, km, lejos if fuera else cerca(at), pais, fuente_)
def rasgos(j, *campos):
    """GeoJSON → (nombre, punto, propiedades)."""
    for f in j.get('features') or []:
        p, g = f.get('properties') or {}, f.get('geometry') or {}
        c = g.get('coordinates')
        while c and isinstance(c[0], list): c = c[0]
        nom = next((str(p[k]).strip() for c_ in campos for k in p if k.lower() == c_ and p[k]), None)
        if nom and c: yield nom, (c[0], c[1]), p
def ckan(base, i): return js(f'{base}/api/3/action/package_show?id={i}')['result']['resources']
rec = lambda l, rx: next(x['url'] for x in l if re.search(rx, (x.get('format') or '') + ' ' + x['url'], re.I))

# --- España ------------------------------------------------------------------------------------------------------------------
@fuente('València, recursos y monumentos turísticos')
def _():
    l = []
    for i in ('recursos-turisticos', 'monuments-turistics-monumentos-turisticos'):
        try: l += [(n, at) for n, at, _ in rasgos(js(rec(ckan('https://opendata.vlci.valencia.es', i), 'geojson')), 'nombre', 'nom', 'name', 'denominacion', 'titulo')]
        except Exception as e: print('  ', i, str(e)[:120])
    if LIMPIO: l = [(re.sub(r'^\d+\s*-\s*', '', n), at) for n, at in l]
    vis = {fold(n): (n, at) for n, at in l if -1 < at[0] < 0 and 39 < at[1] < 40}
    for i, (n, at) in enumerate(toma([v for v in vis.values() if 5 < len(v[0]) < 46], 28)): caso('monumento', n + (' Valencia' if i % 2 and 'valencia' not in fold(n) else ''), [n], at, .4, VLC, 'ES', 'Ajuntament de València, recursos turísticos')
S = 'https://analisi.transparenciacatalunya.cat/resource/'
def pueblo(n):
    q = urllib.parse.quote(f'mun_name like "{n}"'); g = js(f'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/georef-spain-municipio/records?limit=1&select=mun_name,geo_point_2d&where={q}')['results']; return g and (g[0]['geo_point_2d']['lon'], g[0]['geo_point_2d']['lat'])
@fuente('Cataluña, servicios sociales')
def _():
    l = js(S + 'ivft-vegh.json?$limit=20000'); ok = [r for r in l if r.get('nom') and r.get('municipi') and distinto(r['nom']) and 5 < len(r['nom']) < 40]
    k = 0
    for r in toma(ok, 60):
        m = re.sub(r'^(.*), (el|la|els|les|l\')$', r'\2 \1', r['municipi'], flags=re.I); at = pueblo(m)
        # El registro da la dirección, no el punto: la verdad es el municipio
        if at and k < 24: k += 1; caso('servicio', f"{tit(r['nom'])} {tit(m)}", [r['nom']], at, 8, cerca(at, .2), 'ES', 'Generalitat de Catalunya, registro de servicios sociales')
@fuente('Cataluña, establecimientos rurales')
def _():
    k = 0
    if LIMPIO: return  # casi todos son explotaciones con el nombre de su dueño
    for r in toma(js(S + 'm48e-zdz9.json?$limit=20000'), 200):
        n, m = r.get('nom_establiment') or r.get('empresa'), r.get('municipi')
        if not n or not m or k >= 16 or not distinto(re.sub(r'(?i),? s\.?[la]\.?[u]?\.?$', '', n)): continue
        n = re.sub(r'(?i),? s\.?[la]\.?[u]?\.?$', '', n).strip(); at = pueblo(m)
        if at and 4 < len(n) < 34: k += 1; caso('rural', f'{tit(n)} {tit(m)}', [n], at, 8, cerca(at, .1), 'ES', "Generalitat de Catalunya, registro d'alimentació animal")
@fuente('Estaciones de Renfe')
def _():
    l = js('https://data.renfe.com/api/3/action/datastore_search?resource_id=783e0626-6fa8-4ac7-a880-fa53144654ff&limit=3000')['result']['records']; l = [x for x in l if x.get('PAIS') == 'ESPAÑA' and x['LATITUD'] and len(x['DESCRIPCION']) < 30]
    for i, x in enumerate(toma(l, 22)): n = tit(x['DESCRIPCION']); at = (float(x['LONGITUD']), float(x['LATITUD'])); caso('estacion', ('estación de tren de ' if i % 3 == 0 else 'estación ') + n, [n, 'Estación de ' + n], at, 1.2, R.choice([MAD, cerca(at, .1)]), 'ES', 'Renfe, estaciones')
@fuente('Municipios y aldeas de España')
def _():
    l = []
    for off in R.sample(range(0, 8000, 100), 9): l += js(f'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/georef-spain-municipio/records?limit=100&offset={off}&select=mun_name,prov_name,geo_point_2d')['results']
    u = lambda v: v[0] if isinstance(v, list) else v
    for i, x in enumerate(toma(l, 24)): n = u(x['mun_name']); caso('municipio', n + (f", {u(x['prov_name'])}" if i % 2 else ''), [n] + n.split('/'), (x['geo_point_2d']['lon'], x['geo_point_2d']['lat']), 9, R.choice([MAD, SEV, LEON]), 'ES', 'IGN, municipios')
@fuente('Portales de España')
def _():
    k = 0
    for c, (x, y) in toma({'Zaragoza': (-.881, 41.649), 'Bilbao': (-2.935, 43.263), 'Sevilla': (-5.984, 37.389), 'Málaga': (-4.421, 36.72), 'Gijón': (-5.661, 43.532), 'Vigo': (-8.72, 42.232), 'Murcia': (-1.13, 37.987), 'Valladolid': (-4.728, 41.652), 'Palma': (2.65, 39.57), 'Badajoz': (-6.97, 38.879), 'Albacete': (-1.857, 38.995), 'Lugo': (-7.556, 43.012), 'Jaén': (-3.79, 37.77), 'Huesca': (-.409, 42.136), 'Cáceres': (-6.372, 39.476), 'Teruel': (-1.107, 40.345)}.items(), 16):
        for _ in range(5):
            p = (x + R.uniform(-.018, .018), y + R.uniform(-.013, .013))
            try: r = js(f'https://www.cartociudad.es/geocoder/api/geocoder/reverseGeocode?lon={p[0]:.5f}&lat={p[1]:.5f}')
            except Exception: continue
            if not r or not r.get('portalNumber') or not r.get('address'): continue
            k += 1; via = f"{tit(r.get('tip_via') or '')} {tit(r['address'])}".strip(); caso('direccion', f"{via} {r['portalNumber']}, {c}", [], (r['lng'], r['lat']), .12, (x, y), 'ES', 'CartoCiudad (IGN), portales'); break

# --- Europa --------------------------------------------------------------------------------------------------------------------
@fuente('París, terrazas')
def _():
    l = [];
    for off in range(0, 9900, 100): l += js(f'https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/terrasses-autorisations/records?limit=100&offset={off}&select=nom_enseigne,adresse,arrondissement,geo_point_2d')['results']
    v = {}
    for r in l:
        if r.get('nom_enseigne') and r.get('geo_point_2d'): v.setdefault((fold(r['nom_enseigne']), r.get('adresse')), (r['nom_enseigne'], (r['geo_point_2d']['lon'], r['geo_point_2d']['lat'])))
    negocios(v.values(), 38, 'París', 'FR', 'Ville de Paris, autorisations de terrasses', 'restaurante')
    for r in toma([r for r in l if r.get('adresse') and r.get('geo_point_2d') and re.match(r'\d+ ', r['adresse'])], 8): caso('direccion', f"{tit(r['adresse'])}, {r['arrondissement']} Paris", [], (r['geo_point_2d']['lon'], r['geo_point_2d']['lat']), .12, (2.3488, 48.8534), 'FR', 'Ville de Paris, autorisations de terrasses')
@fuente('SNCF')
def _():
    l = [x for off in range(0, 2800, 400) for x in js(f'https://ressources.data.sncf.com/api/explore/v2.1/catalog/datasets/gares-de-voyageurs/records?limit=100&offset={off}')['results'] if x.get('position_geographique')]
    for i, x in enumerate(toma(l, 14)): caso('estacion', (f"gare {x['nom']}" if i % 2 else f"estación de {x['nom']}"), [x['nom'], 'Gare de ' + x['nom']], (x['position_geographique']['lon'], x['position_geographique']['lat']), 1.2, R.choice([MAD, (2.3488, 48.8534)]), 'FR', 'SNCF, gares de voyageurs')
@fuente('Portales de Francia')
def _():
    for c, (x, y) in toma({'Bordeaux': (-.579, 44.838), 'Strasbourg': (7.752, 48.573), 'Rennes': (-1.678, 48.117), 'Montpellier': (3.877, 43.611), 'Grenoble': (5.724, 45.188), 'Bayonne': (-1.475, 43.493), 'Perpignan': (2.895, 42.699), 'Lille': (3.057, 50.629)}.items(), 8):
        for _ in range(5):
            f = (js(f'https://data.geopf.fr/geocodage/reverse?lon={x + R.uniform(-.02, .02):.5f}&lat={y + R.uniform(-.015, .015):.5f}&limit=1').get('features') or [None])[0]
            if f and f['properties']['type'] == 'housenumber': caso('direccion', f['properties']['label'], [], f['geometry']['coordinates'], .12, (x, y), 'FR', 'Base Adresse Nationale'); break
@fuente('Milán, comercios y bares')
def _():
    n0 = len(casos)
    for i, n in (('ds58_economia_pubblici_esercizi_in_piano', 16), ('ds3043-commercio-botteghe-storiche-2026', 14), ('ds250-economia-artigianato-settore-alimentare', 8)):
        try: negocios([(a, at) for a, at, _ in rasgos(js(rec(ckan('https://dati.comune.milano.it', i), 'geojson')), 'insegna', 'nome', 'denominazione', 'nome_bottega', 'bottega', 'ragione_sociale', 'denominazi')], n, 'Milano', 'IT', 'Comune di Milano, attività commerciali')
        except Exception as e: print('  ', i, type(e).__name__, str(e)[:120])
    j = js(rec(ckan('https://dati.comune.milano.it', 'ds58_economia_pubblici_esercizi_in_piano'), 'geojson')); print('   campos', list((j['features'][0]['properties']))[:20])
    for f in toma([f for f in j['features'] if f.get('geometry')], 60):
        p = {k.lower(): v for k, v in f['properties'].items()}; via, num = p.get('descrizione_via') or p.get('ubicazione') or p.get('nome_via'), p.get('civico')
        if LIMPIO and via:
            # «VIA ASTESANI ALESSANDRO N. 16 (z.d. 9)» → «Via Astesani Alessandro»
            m = re.match(r'(?i)(via|viale|piazza|piazzale|corso|largo|vicolo|foro|ripa|alzaia)\s+(.+?)\s+N\.', str(via)); p['tipo_via'], via = (m[1], m[2]) if m else ('', None)
        if via and num and str(num).split('.')[0].isdigit() and sum(c['tipo'] == 'direccion' and c['pais'] == 'IT' for c in casos) < 8: caso('direccion', f"{tit(str(p.get('tipo_via') or 'Via'))} {tit(str(via))} {str(num).split('.')[0]}, Milano", [], f['geometry']['coordinates'][:2], .15, (9.19, 45.464), 'IT', 'Comune di Milano, attività commerciali')
@fuente('Ciudades alemanas')
def _():
    for i, n, ciudad in (('apotheken-in-kiel', 8, 'Kiel'), ('gastronomie-in-geldernf06ac', 8, 'Geldern'), ('apotheken-saarland', 8, ''), ('apotheken-erkrathc4cb2', 3, 'Erkrath'), ('poi-gastronomie8a4bd', 14, ''), ('gewerbe-gastronomie-der-stadt-gelsenkirchen', 10, 'Gelsenkirchen'), ('rhein-kreis-neuss-biergarten', 5, 'Neuss')):
        try:
            l = []
            for r in ckan('https://ckan.govdata.de', i):
                try:
                    if not re.search('json|csv', (r.get('format') or '') + r['url'], re.I) or l: continue
                    t = txt(r['url'])
                    if t.lstrip().startswith('{'): l = [(a, at) for a, at, _ in rasgos(json.loads(t), 'name', 'bezeichnung', 'titel', 'betrieb', 'apotheke', 'name_1', 'objektname')]
                    else:
                        d = max(';,\t', key=t[:3000].count)
                        for x in csv.DictReader(io.StringIO(t), delimiter=d):
                            k = {(a or '').lower().strip(): (b or '') for a, b in x.items() if isinstance(b, str)}; nom = next((k[a] for a in k if re.match('name|bezeichnung|betrieb|titel|objektname', a) and k[a]), None); lo = next((k[a] for a in k if re.match('lon|lng|laenge|längengrad|x_wgs|geo_x', a)), ''); la = next((k[a] for a in k if re.match('lat|breite|breitengrad|y_wgs|geo_y', a)), '')
                            try: at = (float(lo.replace(',', '.')), float(la.replace(',', '.')))
                            except ValueError: continue
                            if nom: l.append((nom, at))
                except Exception as e: print('    ', i, r.get('format'), type(e).__name__, str(e)[:80])
            l = [(a, at) for a, at in l if 5 < at[0] < 16 and 47 < at[1] < 56]; print('  ', i, len(l)); negocios(l, n, ciudad, 'DE', 'GovData, ' + i, 'farmacia' if 'apothek' in i else 'restaurante')
        except Exception as e: print('  ', i, type(e).__name__, str(e)[:120])
@fuente('Reino Unido, locales con licencia')
def _():
    for i, n, ciudad in (('lambeth-licensing', 14, 'London'), ('licensed-premises-in-plymouth', 14, 'Plymouth'), ('licensed-premises1', 8, ''), ('premises-licences3', 8, '')):
        try:
            l = []
            for r in ckan('https://data.gov.uk', i) if 'lambeth' != i else []:
                if l or not re.search('csv|geojson', (r.get('format') or '') + r['url'], re.I): continue
                try:
                    t = txt(r['url'])
                    if t.lstrip().startswith('{'): l = [(a, at) for a, at, _ in rasgos(json.loads(t), 'premises_name', 'premises', 'name', 'trading_name', 'premisesname', 'tradingname')]
                    else:
                        for x in csv.DictReader(io.StringIO(t)):
                            k = {(a or '').lower().strip(): (b or '') for a, b in x.items() if isinstance(b, str)}; nom = next((k[a] for a in k if re.search('premises.?name|trading.?name|^name|^premises$', a) and k[a]), None); lo, la = next((k[a] for a in k if 'longitude' in a or a == 'lng'), ''), next((k[a] for a in k if 'latitude' in a or a == 'lat'), '')
                            try: l.append((nom, (float(lo), float(la)))) if nom else None
                            except ValueError: pass
                except Exception as e: print('    ', i, type(e).__name__, str(e)[:80])
            l = [(a, at) for a, at in l if -8 < at[0] < 2 and 49 < at[1] < 61]; print('  ', i, len(l)); negocios(l, n, ciudad, 'GB', 'data.gov.uk, ' + i, 'restaurante')
        except Exception as e: print('  ', i, type(e).__name__, str(e)[:120])
    for _ in range(12): x = js('https://api.postcodes.io/random/postcodes')['result']; caso('codigo postal', x['postcode'], [], (x['longitude'], x['latitude']), 1.2, (-.1276, 51.5072), 'GB', 'ONS, códigos postales (postcodes.io)')
@fuente('Ámsterdam, horeca')
def _():
    l, u = [], 'https://api.data.amsterdam.nl/v1/horeca/exploitatievergunning?_format=json&_pageSize=1000&_crs=EPSG:4326'
    while u and len(l) < 4000: j = js(u, h={'Accept-Crs': 'EPSG:4326'}); l += j['_embedded']['exploitatievergunning']; u = (j['_links'].get('next') or {}).get('href')
    def p(r):
        g = r.get('locatie') or r.get('geometry') or r.get('geometrie') or {}; c = g.get('coordinates')
        while c and isinstance(c[0], list): c = c[0]
        return c and (c[0], c[1])
    if l: print('   campos', list(l[0])[:22])
    def rd(c):
        """Coordenadas nacionales (RD) a grados, con la fórmula aproximada del Kadaster: menos de un metro de error."""
        if not c or c[0] < 1000: return c
        x, y = (c[0] - 155000) * 1e-5, (c[1] - 463000) * 1e-5
        la = 3235.65389 * y - 32.58297 * x * x - .2475 * y * y - .84978 * x * x * y - .0655 * y ** 3 - .01709 * x * x * y * y - .00738 * x + .0053 * x ** 4 - .00039 * x * x * y ** 3 + .00033 * x ** 4 * y - .00012 * x * y
        lo = 5260.52916 * x + 105.94684 * x * y + 2.45656 * x * y * y - .81885 * x ** 3 + .05594 * x * y ** 3 - .05607 * x ** 3 * y + .01199 * y - .00256 * x ** 3 * y * y + .00128 * x * y ** 4 + .00022 * y * y - .00022 * x * x + .00026 * x ** 5
        return 5.38720621 + lo / 3600, 52.15517440 + la / 3600
    q = p; p = lambda r: rd(q(r))
    negocios([(r['zaaknaam'], p(r)) for r in l if r.get('zaaknaam') and p(r) and 4 < p(r)[0] < 6], 20, 'Ámsterdam', 'NL', 'Gemeente Amsterdam, exploitatievergunningen', 'restaurante')
@fuente('Portales de Países Bajos, Noruega y Dinamarca')
def _():
    for x, y in ((5.1214, 52.0907), (4.4777, 51.9244), (6.89, 52.2215), (5.6909, 50.8514)):
        d = js(f'https://api.pdok.nl/bzk/locatieserver/search/v3_1/reverse?lat={y + R.uniform(-.01, .01):.5f}&lon={x + R.uniform(-.015, .015):.5f}&type=adres&rows=1&fl=weergavenaam,centroide_ll')['response']['docs']
        if d: m = re.search(r'POINT\(([\d.]+) ([\d.]+)\)', d[0].get('centroide_ll', '')); caso('direccion', d[0]['weergavenaam'], [], (m[1], m[2]), .12, (x, y), 'NL', 'PDOK, BAG')
    for x, y in ((10.7522, 59.9139), (5.3221, 60.3913), (10.3951, 63.4305)):
        a = js(f'https://ws.geonorge.no/adresser/v1/punktsok?lon={x + R.uniform(-.02, .02):.5f}&lat={y + R.uniform(-.01, .01):.5f}&radius=300&treffPerSide=1')['adresser']
        if a: a = a[0]; caso('direccion', f"{a['adressetekst']}, {a['postnummer']} {tit(a['poststed'])}", [], (a['representasjonspunkt']['lon'], a['representasjonspunkt']['lat']), .12, (x, y), 'NO', 'Kartverket, adresser')
    for x, y in ((12.5683, 55.6761), (10.2039, 56.1629), (10.4024, 55.4038)):
        a = js(f'https://api.dataforsyningen.dk/adgangsadresser/reverse?x={x + R.uniform(-.02, .02):.5f}&y={y + R.uniform(-.01, .01):.5f}&struktur=mini'); caso('direccion', f"{a['vejnavn']} {a['husnr']}, {a['postnr']} {a['postnrnavn']}", [], (a['x'], a['y']), .12, (x, y), 'DK', 'Danmarks Adresser')

# --- América ---------------------------------------------------------------------------------------------------------------------
SF = "https://data.sfgov.org/resource/g8m3-pdis.json?$limit=%d&$select=dba_name,ownership_name,full_business_address,location,self_reported_naics_code&$where=location IS NOT NULL AND city='San Francisco' AND self_reported_naics_code IS NOT NULL AND %s"
def sf(n, cuando, sectores):
    l = js(SF % (n, cuando)); p = lambda r: (r['location'].get('coordinates') or (r['location'].get('longitude'), r['location'].get('latitude')))
    # Un autónomo figura con su nombre: el del dueño es el mismo que el del negocio
    return [(r, p(r)) for r in l if r.get('dba_name') and r.get('location') and str(r['self_reported_naics_code']).startswith(sectores) and not (LIMPIO and set(fold(r['dba_name']).split()) <= set(re.findall(r'\w+', fold(r.get('ownership_name') or ''))))]
@fuente('San Francisco')
def _():
    l = sf(40000, 'location_end_date IS NULL AND dba_end_date IS NULL', ('722', '44', '45', '721', '71')); print('   abiertos', len(l))
    negocios([(r['dba_name'], at) for r, at in l], 34, 'San Francisco', 'US', 'City of San Francisco, registered businesses')
    for r, at in toma([x for x in l if re.match(r'\d+ ', x[0].get('full_business_address') or '')], 8): caso('direccion', f"{tit(r['full_business_address'])}, San Francisco", [], at, .12, (-122.4194, 37.7749), 'US', 'City of San Francisco, registered businesses')
@fuente('San Francisco, cerrados')
def _():
    l = sf(8000, "location_end_date > '2024-03-01'", ('722', '44', '45')); print('   cerrados', len(l))
    for n, at in toma(unicos([(r['dba_name'], at) for r, at in l], lambda x: x[0]), 18): caso('cerrado', f'{tit(n)} San Francisco', [n], at, .25, cerca(at), 'US', 'City of San Francisco, registered businesses', cerrado=True)
@fuente('Austin')
def _():
    l = js('https://data.austintexas.gov/resource/ecmv-9xxi.json?$limit=20000&$select=restaurant_name,address,lat,lng'); v = {fold(r['restaurant_name']) + r.get('address', ''): (r['restaurant_name'], (float(r['lng']), float(r['lat']))) for r in l if r.get('lat') and r.get('restaurant_name') and not (LIMPIO and re.match(r'(?i)oob\b|cota\b|pf - ', r['restaurant_name']))}; negocios(v.values(), 18, 'Austin', 'US', 'City of Austin, food inspections', 'restaurante')
@fuente('Boston')
def _():
    l = js('https://data.boston.gov/api/3/action/datastore_search?resource_id=f1e13724-284d-478c-b8bc-ef042aa5b70b&limit=5000')['result']['records']; negocios([(r['businessname'], (float(r['longitude']), float(r['latitude']))) for r in l if r.get('licstatus') == 'Active' and r.get('longitude')], 18, 'Boston', 'US', 'City of Boston, active food licenses', 'restaurante')
@fuente('Nueva Orleans')
def _():
    l = js("https://data.nola.gov/resource/hjcd-grvu.json?$limit=40000"); l = [r for r in l if re.search('restaurant|bar|cafe|retail|hotel|bakery|grocery|clothing|gallery', (r.get('businesstype') or '').lower()) and float(r.get('longitude') or 0)]; negocios([(r['businessname'], (float(r['longitude']), float(r['latitude']))) for r in l if r.get('businessname')], 14, 'New Orleans', 'US', 'City of New Orleans, business licenses')
@fuente('Buenos Aires')
def _():
    t = txt(rec(ckan('https://data.buenosaires.gob.ar', 'oferta-establecimientos-gastronomicos'), 'csv')); d = ';' if t[:600].count(';') > t[:600].count(',') else ','; l = []
    for r in csv.DictReader(io.StringIO(t), delimiter=d):
        k = {(a or '').lower(): b for a, b in r.items()}; lo, la = k.get('long') or k.get('longitud') or k.get('lng') or '', k.get('lat') or k.get('latitud') or ''
        try: l.append((k.get('nombre') or '', (float(lo.replace(',', '.')), float(la.replace(',', '.')))))
        except ValueError: pass
    negocios([x for x in l if x[0] and -59 < x[1][0] < -58], 24, 'Buenos Aires', 'AR', 'Gobierno de la Ciudad de Buenos Aires, oferta gastronómica', 'restaurante')
@fuente('Recife')
def _():
    t = txt(rec(ckan('http://dados.recife.pe.gov.br', 'bares-e-restaurantes'), 'csv')); d = ';' if t[:600].count(';') > t[:600].count(',') else ','; l = []
    for r in csv.DictReader(io.StringIO(t), delimiter=d):
        k = {(a or '').lower(): b or '' for a, b in r.items()}
        try: l.append((k.get('nome') or '', (float(k.get('longitude', '').replace(',', '.')), float(k.get('latitude', '').replace(',', '.')))))
        except ValueError: pass
    print('   campos', t.splitlines()[0][:200], len(l))
    negocios([x for x in l if x[0] and -35.2 < x[1][0] < -34.7], 14, 'Recife', 'BR', 'Prefeitura do Recife, bares e restaurantes', 'restaurante')

# --- Oceanía, Asia y África ----------------------------------------------------------------------------------------------------
@fuente('Melbourne')
def _():
    l = []
    for off in range(0, 3000, 100): l += js(f'https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/cafes-and-restaurants-with-seating-capacity/records?limit=100&offset={off}&where=census_year%3Ddate%272024%27%20or%20census_year%3Ddate%272023%27&select=trading_name,longitude,latitude')['results']
    v = {fold(r['trading_name']): (r['trading_name'], (float(r['longitude']), float(r['latitude']))) for r in l if r.get('trading_name') and r.get('longitude')}; negocios(v.values(), 22, 'Melbourne', 'AU', 'City of Melbourne, cafés and restaurants', 'restaurante')
@fuente('Singapur')
def _():
    u = js('https://api-open.data.gov.sg/v1/public/api/datasets/d_4a086da0a5553be1d89383cd90d07ecd/poll-download')['data']['url']; j = json.loads(get(u)); l = []
    for f in j['features']:
        n = f['properties'].get('NAME') or (re.search(r'NAME</th>\s*<td>([^<]+)', f['properties'].get('Description') or '') or [None, None])[1]
        if n: l.append((html.unescape(n), f['geometry']['coordinates'][:2]))
    for n, at in toma([x for x in l if len(x[0]) < 50], 12): caso('mercado', n + ' Singapore', [n], at, .3, R.choice([MAD, (103.85, 1.29)]), 'SG', 'NEA, hawker centres')
@fuente('Oita (Japón), establecimientos de comida')
def _():
    r = js('https://data.bodik.jp/api/3/action/package_show?id=1b0a322a-6355-4b47-8fe7-478ec1b7d5e9')['result']['resources']; t = txt(rec(r, 'csv')); l = []; vistas = None
    for x in csv.DictReader(io.StringIO(t)):
        k = {(a or '').strip(): (b or '').strip() for a, b in x.items() if isinstance(b, str)}; vistas = vistas or list(k); n = next((v for a, v in k.items() if ('名称' in a or '屋号' in a or '店舗名' in a or '施設名' in a) and 'カナ' not in a and '法人' not in a and v), None); lo, la = next((v for a, v in k.items() if '経度' in a), ''), next((v for a, v in k.items() if '緯度' in a), '')
        try: l.append((n, (float(lo), float(la)))) if n else None
        except ValueError: pass
    print('   campos', (vistas or [])[:18], 'con posición', len(l)); c = collections.Counter(n for n, _ in l)
    for n, at in toma([x for x in l if c[x[0]] == 1 and 3 < len(x[0]) < 20 and 130 < x[1][0] < 133], 18): caso('restaurante', n, [n], at, .25, cerca(at), 'JP', 'Prefectura de Oita, establecimientos de alimentación')
@fuente('Ciudad del Cabo')
def _():
    p = js('https://odp-cctegis.opendata.arcgis.com/api/search/v1/collections/dataset/items?q=libraries%20museums%20sport&limit=40'); u = [f"https://odp-cctegis.opendata.arcgis.com/api/download/v1/items/{x['id'].split('_')[0]}/geojson?layers={x['id'].split('_')[1] if '_' in x['id'] else 0}" for x in p['features'] if re.search('librar|museum|clinic|heritage', x['properties'].get('title', ''), re.I)][:4]; l = []
    for x in u:
        try: l += [(n, at) for n, at, _ in rasgos(js(x), 'name', 'nam', 'lbry_name', 'site_name', 'facility_name', 'museum') if 18 < at[0] < 19.2]
        except Exception as e: print('  ', str(e)[:80])
    negocios(l, 10, 'Cape Town', 'ZA', 'City of Cape Town, open data', 'servicio', .5)
@fuente('Centros de salud de África')
def _():
    r = js('https://data.humdata.org/api/3/action/package_show?id=health-facilities-in-sub-saharan-africa')['result']['resources']; u = next(x['url'] for x in r if re.search('xlsx?', x['url'] + (x.get('format') or ''), re.I)); import openpyxl
    w = openpyxl.load_workbook(io.BytesIO(get(u, 300)), read_only=True); s = max(w.worksheets, key=lambda s: s.max_row or 0); f = s.iter_rows(values_only=True); h = [str(x or '').strip().lower() for x in next(f)]; ix = lambda *n: next(i for i, x in enumerate(h) if x in n)
    c, n, la, lo = ix('country'), ix('facility n', 'facility name', 'facility_n'), ix('lat'), ix('long', 'lon'); CC = {'Kenya': 'KE', 'Ghana': 'GH', 'Senegal': 'SN', 'Nigeria': 'NG', 'Tanzania': 'TZ', 'Uganda': 'UG', 'Cameroon': 'CM', 'Mozambique': 'MZ', "Cote d'Ivoire": 'CI', 'Madagascar': 'MG'}
    def letras(s):
        try: return s.encode('cp437').decode('utf8') if LIMPIO and re.search('[├┬]', s) else s
        except UnicodeError: return s
    l = [(x[c], re.sub(r'\s+', ' ', letras(str(x[n]))), float(x[lo]), float(x[la])) for x in f if x[c] in CC and x[n] and x[lo] and x[la]]; v = collections.Counter(fold(x[1]) for x in l)
    for p, nom, x, y in toma([x for x in l if v[fold(x[1])] == 1 and distinto(x[1]) and len(x[1]) < 40], 26): caso('salud', nom, [nom], (x, y), 3, cerca((x, y), .3), CC[p], 'KEMRI-Wellcome, centros públicos de salud')

# --- Todo el mundo ---------------------------------------------------------------------------------------------------------------
@fuente('GeoNames: pueblos, cumbres y lagos')
def _():
    for cc, n in (('ES', 8), ('PT', 8), ('FR', 6), ('IT', 6), ('DE', 6), ('GB', 6), ('MX', 5), ('CO', 4), ('AR', 4), ('CL', 3), ('MA', 4), ('KE', 3), ('ZA', 3), ('IN', 4), ('ID', 3), ('TH', 3), ('VN', 3), ('PH', 3), ('NZ', 4), ('AU', 4), ('TR', 3), ('GR', 4), ('PL', 4), ('RO', 3)):
        with zipfile.ZipFile(io.BytesIO(get(f'https://download.geonames.org/export/dump/{cc}.zip', 300))) as z: l = [x.split('\t') for x in z.read(f'{cc}.txt').decode('utf8').splitlines()]
        v = collections.Counter(fold(x[1]) for x in l); ok = [x for x in l if x[7] in ('PPL', 'PPLA3', 'PPLA4', 'PPLL', 'MT', 'PK', 'LK', 'BCH', 'ISL', 'CAPE') and v[fold(x[1])] == 1 and 3 < len(x[1]) < 28 and (x[7][:3] != 'PPL' or int(x[14] or 0) > (150 if cc in ('ES', 'PT') else 800)) and (x[7][:3] == 'PPL' or len(x[3]) > 20)]
        for x in toma(ok, n): at = (float(x[5]), float(x[4])); caso('lugar', x[2 if cc in ('TH', 'GR', 'VN') and R.random() < .5 else 1], [x[1], x[2]] + x[3].split(',')[:12], at, 6 if x[7][:3] == 'PPL' else 5, R.choice([MAD, cerca(at, .5)]), cc, 'GeoNames')
@fuente('UNESCO')
def _():
    l, off = [], 0
    while True:
        r = js(f'https://data.unesco.org/api/explore/v2.1/catalog/datasets/whc001/records?limit=100&offset={off}')['results']; l += r; off += 100
        if len(r) < 100: break
    xy = lambda x: next(((v['lon'], v['lat']) for v in x.values() if isinstance(v, dict) and 'lon' in v), None)
    ok = [x for x in l if xy(x) and x.get('name_es') and len(x['name_es']) < 48 and str(x.get('transboundary', '')).lower() not in ('true', '1') and not str(x.get('components_list') or '').count('ref') > 3]
    for i, x in enumerate(toma(ok, 40)):
        # Un parque nacional mide decenas de kilómetros y cada cual pone el punto donde quiere: se da por bueno dentro de su tamaño
        ha = float(x.get('area_hectares') or 0); km = round(max(5, min(90, math.sqrt(ha / 100 / math.pi) * 1.5 + 3)), 1)
        caso('patrimonio', x['name_es'] if i % 3 else x.get('name_en') or x['name_es'], [x['name_es'], x.get('name_en'), x.get('name_fr')], xy(x), km, MAD, (re.search(r'[A-Za-z]{2}', str(x.get('iso_codes') or '')) or ['??'])[0].upper(), 'UNESCO, lista del patrimonio mundial')
@fuente('Aeropuertos')
def _():
    l = [r for r in csv.DictReader(io.StringIO(txt('https://davidmegginson.github.io/ourairports-data/airports.csv'))) if r['type'] in ('large_airport', 'medium_airport') and r['scheduled_service'] == 'yes' and r['municipality'] and '(' not in r['municipality'] and '/' not in r['municipality']]
    n = collections.Counter((r['municipality'], r['iso_country']) for r in l); l = [r for r in l if n[(r['municipality'], r['iso_country'])] == 1]
    for i, r in enumerate(toma(l, 24)): m = r['municipality']; caso('aeropuerto', [f'aeropuerto de {m}', f'{m} airport', r['name']][i % 3], [r['name'], f'{m} airport', f'aeropuerto de {m}'], (r['longitude_deg'], r['latitude_deg']), 6, MAD, r['iso_country'], 'OurAirports')
@fuente('Coordenadas')
def _():
    for i in range(10):
        x, y = R.uniform(-120, 140), R.uniform(-45, 60); g = lambda v, a, b: f"{int(abs(v))}°{int(abs(v) * 60 % 60)}'{abs(v) * 3600 % 60:.1f}\"{a if v >= 0 else b}"
        q = [f'{y:.5f}, {x:.5f}', f"{g(y, 'N', 'S')} {g(x, 'E', 'W')}", f'{y:.4f} {x:.4f}', f"{abs(y):.5f}{'N' if y >= 0 else 'S'} {abs(x):.5f}{'E' if x >= 0 else 'W'}", f'geo:{y:.5f},{x:.5f}'][i % 5]; caso('coordenadas', q, [], (x, y), .1, MAD, '--', 'Punto al azar')

# --- variantes de escritura ------------------------------------------------------------------------------------------------------
def errata(s):
    w = s.split(); i = max(range(len(w)), key=lambda i: len(w[i])); x = w[i]
    if len(x) < 5 or re.search(r'[^\x00-\u024f]', s): return None
    j = R.randrange(1, len(x) - 2); w[i] = R.choice([x[:j] + x[j + 1] + x[j] + x[j + 2:], x[:j] + x[j + 1:], x[:j] + x[j] + x[j:]]); return ' '.join(w) if w[i] != x else None
def sin(s): t = fold(s); return t if t != s and not re.search(r'[^\x00-\u024f]', s) else None
def corto(s): w = s.split(); return ' '.join(w[:-1] + [w[-1][:max(3, len(w[-1]) * 6 // 10)]]) if len(w) > 1 and len(w[-1]) > 5 else None
def frase(s): return None if re.search(r'[^\x00-\u024f]', s) else R.choice(['llévame a {}', 'quiero ir a {}', 'cómo llegar a {}', 'busca {}', 'dónde está {}']).format(s)
ABR = {'Calle': 'C/', 'Avenida': 'Avda.', 'Plaza': 'Pza.', 'Paseo': 'Pº', 'Carretera': 'Ctra.', 'Rue': 'R.', 'Avenue': 'Av.', 'Via': 'V.'}
def abrev(s): w = s.split(); return ' '.join([ABR[w[0]]] + w[1:]) if w[0] in ABR else None
IDI = [('estación de tren de ', 'train station '), ('estación ', 'railway station '), ('aeropuerto de ', 'airport '), ('gare ', 'estación ')]
def idioma(s): return next((b + s[len(a):] for a, b in IDI if s.startswith(a)), None)
VAR, veces = {'errata': errata, 'sin tildes': sin, 'incompleto': corto, 'frase': frase, 'abreviatura': abrev, 'otro idioma': idioma}, collections.Counter()
for c in casos:
    c['variante'] = 'normal'
    if c['tipo'] != 'coordenadas' and R.random() < .36:
        for v in sorted(VAR, key=lambda v: (veces[v], v)):
            if v == 'incompleto' and c['tipo'] in ('direccion', 'codigo postal', 'municipio', 'lugar', 'cerrado'): continue
            if v == 'errata' and c['tipo'] == 'codigo postal': continue
            q = VAR[v](c['q'])
            if q and q != c['q']: c['q'], c['variante'] = q, v; veces[v] += 1; break
R.shuffle(casos)
for i, c in enumerate(casos): c['conjunto'] = 'precintado'; c['id'] = f"{c['tipo'][:9].replace(' ', '')}-{i:03d}"
json.dump({'semilla': SEMILLA, 'generado': f'{str(SEMILLA)[:4]}-{str(SEMILLA)[4:6]}-{str(SEMILLA)[6:]}', 'casos': casos}, open(sys.argv[1], 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(casos), dict(collections.Counter(c['tipo'] for c in casos))); print(dict(collections.Counter(c['pais'] for c in casos))); print(dict(collections.Counter(c['variante'] for c in casos)))
