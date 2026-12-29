"""Más registros abiertos: ciudades que publican sus locales, puntos de recarga, farmacias y centros de salud. Se suman a los de registros.py y siguen
sus mismas reglas: descarga permitida, reutilización citando la fuente (la licencia va en cada función) y nada que obligue a pagar o a tener cuenta.

Varios sirvieron antes de verdad en los juegos precintados del buscador (docs/busqueda.md) y por eso no estaban en los datos. Se añadieron después de
la última medida: en esas ciudades se encuentra más, y aquellos juegos ya no miden nada.

Un permiso o una inspección no dice si el local sigue abierto hoy: salvo donde el registro da de baja lo que cierra, entran como una fuente más (OTRAS)."""
import collections, csv, functools, html, io, json, re, sys, unicodedata
from oficiales import HOY, fold, limpio, title
import registros as R
from registros import OTRAS, bueno, fila, js, punto, sin_sociedad, web

csv.field_size_limit(1 << 30)


def texto(b):
    """Muchos ayuntamientos publican en la codificación de su ordenador."""
    for e in ('utf-8-sig', 'cp932', 'latin1'):
        try:
            return b.decode(e)
        except UnicodeDecodeError:
            pass


def filas(t):
    return csv.DictReader(io.StringIO(t), delimiter=max(';,\t|', key=t[:4000].count))


def ckan(base, i, rx):
    """Dirección del fichero de un conjunto de datos de un portal CKAN."""
    l = js(f'{base}/api/3/action/package_show?id={i}')['result']['resources']
    return next(x['url'] for x in l if re.search(rx, (x.get('format') or '') + ' ' + x['url'], re.I))


def ods(dominio, i, donde='', campos=''):
    """Un conjunto entero de un portal Opendatasoft."""
    return js(f'https://{dominio}/api/explore/v2.1/catalog/datasets/{i}/exports/json?' + '&'.join(x for x in [donde and f'where={donde}', campos and f'select={campos}'] if x))


def rasgos(j):
    for f in j.get('features') or []:
        g = f.get('geometry') or {}
        c = g.get('coordinates')
        while c and isinstance(c[0], list):
            c = c[0]
        if c:
            yield f.get('properties') or {}, c


# Lo que dice el nombre, cuando el registro no dice qué es
NOMBRE = [(r'farmac|pharmac|apothe', 'amenity:pharmacy'), (r'\bhotel|\bhostal|\binn\b|motel', 'tourism:hotel'), (r'ristorant|trattor|osteria|pizzeria|restaurant|brasserie|bistro', 'amenity:restaurant'), (r'cafe|coffee|espresso|cafeteria|tea ?house|tea ?room', 'amenity:cafe'), (r'baker|boulang|patisser|panader|panific|pasticc|konditor|backer', 'shop:bakery'),
          (r'gelat|helader|ice cream|glacier', 'amenity:ice_cream'), (r'\bpub\b|tavern|brewpub|irish', 'amenity:pub'), (r'\bbar\b|\bbars\b|cocktail|wine bar|cervec|birr', 'amenity:bar'), (r'pizza|burger|taco|kebab|sandwich|\bdeli\b|chicken|wok|sushi to go', 'amenity:fast_food'),
          (r'supermerc|supermark|\bmarket\b|grocer|supermarche', 'shop:supermarket')]
por_nombre = lambda n, defecto: next((c for rx, c in NOMBRE if re.search(rx, fold(n))), defecto)
GENERICO = set('bar cafe caffe caffetteria cafeteria ristorante restaurant restaurante trattoria pizzeria osteria gelateria pasticceria panetteria tavola calda fredda self service pub birreria enoteca paninoteca tabacchi tabac snack e the and il la di da del con cucina hotel shop store'.split())
propio = lambda n: bueno(n) and any(w not in GENERICO for w in re.findall(r'\w+', fold(n)))


def sin_repetir(f):
    """Un mismo número de registro para dos locales (dos entradas, dos plantas): cada uno con el suyo."""
    @functools.wraps(f)
    def g(out):
        ya = collections.Counter()
        for p in f(out):
            ya[p['id']] += 1
            yield {**p, 'id': f"{p['id']}-{ya[p['id']]}"} if ya[p['id']] > 1 else p
    return g


# --- puntos de recarga y gasolineras ---------------------------------------------------------------------------------------
def kw(v):
    """Potencia en kW. Unos la dan en vatios y otros con coma."""
    try:
        x = float(str(v or '').replace(',', '.').strip())
    except ValueError:
        return None
    x = x / 1000 if x > 1000 else x
    return round(x, 1) if 1 <= x <= 1000 else None


def conectores(l):
    """[(conector, kW)] de una estación → etiquetas como las de OpenStreetMap, que son las que entiende la aplicación."""
    n, m, t = collections.Counter(c for c, _ in l), {}, {}
    for c, p in l:
        m[c] = max(m.get(c, 0), p or 0)
    for c in n:
        t[f'socket:{c}'] = str(n[c])
        if m[c]:
            t[f'socket:{c}:output'] = f'{m[c]:g} kW'
    return t


@sin_repetir
def recarga_francia(out):
    """Puntos de recarga de acceso libre de Francia (Base nationale des IRVE, data.gouv.fr, Licence Ouverte 2.0, diario), con sus conectores y su potencia."""
    d = js('https://www.data.gouv.fr/api/1/datasets/fichier-consolide-des-bornes-de-recharge-pour-vehicules-electriques/')
    u = next(x['url'] for x in d['resources'] if (x.get('format') or '').lower() == 'csv' and 'consolidation' in x['url'])
    si, est, fuera = lambda v: fold(v) in ('true', '1', 'oui', 'vrai'), {}, collections.Counter()
    for r in filas(texto(R.baja(u, t=900))):
        x, y = r.get('consolidated_longitude'), r.get('consolidated_latitude')
        if 'libre' not in fold(r.get('condition_acces')) or si(r.get('station_deux_roues')) or not x or not y or fold(r.get('consolidated_is_lon_lat_correct')) == 'false':
            fuera['reservado, de motos o sin posición'] += 1
            continue
        # Una estación es su número. Si con el mismo hay dos sitios separados, son dos
        at = punto(x, y); i = r['id_station_itinerance'] if (r.get('id_station_itinerance') or '').startswith('FR') else ''
        l = est.setdefault(i or f'{at[0]:.4f}{at[1]:.4f}', []); e = next((e for e in l if abs(e['at'][0] - at[0]) < 0.004 and abs(e['at'][1] - at[1]) < 0.003), None)
        if not e:
            e = {'r': r, 'at': at, 'l': [], 'ids': set(), 'f': ''}; l.append(e)
        p = r.get('id_pdc_itinerance') or r.get('id_pdc_local') or str(len(e['ids']))
        if p in e['ids']:
            continue
        e['ids'].add(p); e['f'] = max(e['f'], r.get('date_maj') or ''); w = kw(r.get('puissance_nominale')); rapido = si(r.get('prise_type_combo_ccs')) or si(r.get('prise_type_chademo'))
        # Una toma rápida lleva a veces también la de tipo 2, que no da esa potencia
        e['l'] += [(c, w) for k, c in (('prise_type_combo_ccs', 'type2_combo'), ('prise_type_chademo', 'chademo')) if si(r.get(k))] + ([('type2', None if rapido else w)] if si(r.get('prise_type_2')) else []) + ([('typee', None)] if si(r.get('prise_type_ef')) else [])
    n = 0
    for i, e in [(i, e) for i, l in est.items() for e in l]:
        r = e['r']; nom = limpio(r.get('nom_enseigne')) if bueno(limpio(r.get('nom_enseigne'))) else limpio(r.get('nom_station')) or limpio(r.get('nom_operateur'))
        if not bueno(nom):
            continue
        m = re.match(r'^(.*?)[\s,]+(\d{5})[\s,]+(.+)$', limpio(r.get('adresse_station'))); h = (r.get('horaires') or '').strip(); f = re.sub(r'\D', '', e['f'])[:6]
        t = {**conectores(e['l']), 'capacity': str(max(len(e['ids']), int(r['nbre_pdc']) if (r.get('nbre_pdc') or '').isdigit() and int(r['nbre_pdc']) < 200 else 0)), 'operator': title(limpio(r.get('nom_operateur')))[:60], 'fee': 'no' if si(r.get('gratuit')) else 'yes' if fold(r.get('gratuit')) in ('false', '0') else None,
             'wheelchair': 'yes' if fold(r.get('accessibilite_pmr')).startswith('reserve pmr') or 'accessible mais non' in fold(r.get('accessibilite_pmr')) else None}
        yield fila({'id': 'irve' + re.sub(r'\W', '', i)[:40], 'name': title(nom)[:80], 'at': e['at'], 'cat': 'amenity:charging_station', 'addr': title(m[1] if m else limpio(r.get('adresse_station'))) or None, 'pc': m[2] if m else r.get('consolidated_code_postal'), 'town': r.get('consolidated_commune') or (title(m[3]) if m else None),
                    'hours': h if re.match(r'^(24/7|(Mo|Tu|We|Th|Fr|Sa|Su))', h) else None, 'tags': fila(t), 'date': int(f) if f.startswith('20') else HOY, **({} if f >= str(HOY - 200) else {'src': OTRAS, 'conf': 0.5})})
        n += 1
    print('Francia, recarga:', n, dict(fuera))


BNA = [(r'combo|ccs', 'type2_combo'), (r'chademo', 'chademo'), (r'typ 2', 'type2'), (r'schuko', 'schuko')]


@sin_repetir
def recarga_alemania(out):
    """Puntos de recarga públicos de Alemania (Ladesäulenregister, Bundesnetzagentur.de, CC BY 4.0, mensual)."""
    p = R.baja('https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/E-Mobilitaet/start.html').decode('utf8', 'replace')
    u = next(x for x in re.findall(r'href="(https://[^"]+\.csv)"', p) if 'adesaeulenregister' in x)
    l = texto(R.baja(u, t=900)).splitlines(); i = next(i for i, x in enumerate(l) if 'Breitengrad' in x); est = {}
    for r in csv.DictReader(io.StringIO('\n'.join(l[i:])), delimiter=';'):
        k = {fold(a): (b or '').strip() for a, b in r.items() if a and isinstance(b, str)}
        try:
            at = punto(k['langengrad'].replace(',', '.'), k['breitengrad'].replace(',', '.'))
        except (KeyError, ValueError):
            continue
        if k.get('status') and 'betrieb' not in fold(k['status']):
            continue
        # Los postes de un mismo aparcamiento van cada uno por su cuenta: aquí son una estación
        e = est.setdefault((k.get('betreiber'), k.get('postleitzahl'), fold(k.get('strasse') or k.get('straße')) + fold(k.get('hausnummer')) or f'{at[0]:.4f} {at[1]:.4f}'), {'k': k, 'at': at, 'l': [], 'n': 0}); e['n'] += int(k.get('anzahl ladepunkte') or 0) if (k.get('anzahl ladepunkte') or '0').isdigit() else 0
        for j in range(1, 7):
            tipos, pot = fold(k.get(f'steckertypen{j}')), [kw(x) for x in re.split(r'[;/]', k.get(f'nennleistung stecker{j}') or '')]
            for q, x in enumerate(re.split(r'[;,/]\s*', tipos) if tipos else []):
                c = next((c for rx, c in BNA if re.search(rx, x)), None)
                if c:
                    e['l'].append((c, pot[q] if q < len(pot) else pot[0]))
    n = 0
    for (b, x, y), e in est.items():
        k = e['k']; nom = re.sub(r'\s+(gmbh( ?& ?co\.? ?kg)?|ag|kg|e\.?g\.?|se|mbh|ohg)\.?$', '', limpio(k.get('anzeigename (karte)') or b), flags=re.I)
        if not bueno(nom):
            continue
        h = fold(k.get('offnungszeiten'))
        yield fila({'id': 'bna' + (k.get('ladeeinrichtungs-id') or re.sub(r'\W', '', f'{x}{fold(y)}')[:30]), 'name': nom[:80], 'at': e['at'], 'cat': 'amenity:charging_station', 'addr': ' '.join(v for v in (k.get('strasse') or k.get('straße'), k.get('hausnummer')) if v), 'pc': k.get('postleitzahl'), 'town': k.get('ort'),
                    'hours': '24/7' if re.search(r'24 ?/ ?7|247', h) else None, 'tags': fila({**conectores(e['l']), 'capacity': str(e['n']) if e['n'] else None, 'operator': limpio(b)[:60]}), 'date': HOY})
        n += 1
    print('Alemania, recarga:', n)


def gasolineras_italia(out):
    """Gasolineras en activo de Italia (Ministero delle Imprese e del Made in Italy, Osservaprezzi carburanti, IODL 2.0, diario)."""
    t, n = texto(R.baja('https://www.mimit.gov.it/images/exportCSV/anagrafica_impianti_attivi.csv')), collections.Counter()
    for r in csv.DictReader(io.StringIO(t.split('\n', 1)[1]), delimiter='|', quoting=csv.QUOTE_NONE):
        m = {'Agip Eni': 'Eni', 'Api-Ip': 'IP', 'Pompe Bianche': ''}.get(r.get('Bandiera') or '', r.get('Bandiera')); nom = m or title(sin_sociedad(re.sub(r'(?i)\s+(s\.?r\.?l\.?s?|s\.?n\.?c\.?|s\.?a\.?s\.?|s\.?p\.?a\.?)(\s.*)?$', '', limpio(r.get('Gestore')))))
        try:
            at = punto(r['Longitudine'], r['Latitudine'])
        except (TypeError, ValueError, KeyError):
            continue
        if not bueno(nom) or not (6 < at[0] < 19 and 35 < at[1] < 47.5):
            continue
        d = re.match(r'^(.*?)\s+(\d{5})$', limpio(r.get('Indirizzo')))
        yield fila({'id': f"mimit{r['idImpianto']}", 'name': nom[:80], 'at': at, 'cat': 'amenity:fuel', 'brand': m or None, 'addr': title(d[1] if d else limpio(r.get('Indirizzo'))), 'pc': d[2] if d else None, 'town': title(limpio(r.get('Comune'))), 'date': HOY}); n[m or 'sin marca'] += 1
    print('Italia, gasolineras:', sum(n.values()), n.most_common(8))


# --- ciudades ----------------------------------------------------------------------------------------------------------------
@sin_repetir
def paris_terrazas(out):
    """Locales con terraza o puesto autorizado en París (Ville de Paris, ODbL, diario)."""
    v = {}
    for r in ods('opendata.paris.fr', 'terrasses-autorisations', campos='typologie,adresse,arrondissement,nom_enseigne,siret,geo_point_2d'):
        g, nom = r.get('geo_point_2d'), re.sub(r'(?i)^(sarl|sas|sasu|eurl|snc) ', '', limpio(r.get('nom_enseigne')))
        if g and bueno(nom):
            v.setdefault((fold(nom), r.get('adresse')), [nom, punto(g['lon'], g['lat']), r, False]); v[(fold(nom), r.get('adresse'))][3] |= 'terrasse' in fold(r.get('typologie'))
    for (_, _), (nom, at, r, terraza) in v.items():
        c = por_nombre(nom, 'amenity:restaurant' if terraza else 'shop:yes')
        yield fila({'id': 'par' + (r.get('siret') or re.sub(r'\W', '', fold(nom)))[:20], 'name': title(nom)[:120], 'at': at, 'cat': c, 'src': OTRAS, 'conf': 0.6, 'addr': title(limpio(r.get('adresse'))), 'pc': r.get('arrondissement'), 'town': 'Paris', 'date': HOY, 'tags': {'outdoor_seating': 'yes'} if terraza else None})
    print('París, terrazas:', len(v))


MILAN_PE = {'a': 'amenity:restaurant', 'b': 'amenity:restaurant', 'c': 'amenity:fast_food', 'd': 'amenity:restaurant', 'e': 'amenity:bar', 'f': 'amenity:cafe', 'g': 'amenity:ice_cream', 'h': 'amenity:bar', 'i': 'amenity:nightclub', 'l': 'amenity:nightclub'}
MILAN_TIENDA = [(r'caff|\bbar\b', 'amenity:cafe'), (r'ristor|trattor|osteria', 'amenity:restaurant'), (r'pastic|panett|panif', 'shop:bakery'), (r'farmac', 'amenity:pharmacy'), (r'ottic', 'shop:optician'), (r'gioiel|orolog|argent|oref', 'shop:jewelry'), (r'abbigl|sartor|camic|cappell|guant|pellic|modist|intimo|tessut|merceria|cravat', 'shop:clothes'),
                (r'calz', 'shop:shoes'), (r'libr', 'shop:books'), (r'cartol|penne', 'shop:stationery'), (r'ferrament|coltell', 'shop:hardware'), (r'fior', 'shop:florist'), (r'fotogr', 'shop:photo'), (r'parrucch|barb', 'shop:hairdresser'), (r'antiqu|restaur|cornic', 'shop:antiques'), (r'aliment|salum|gastron|drogh|formagg', 'shop:deli'),
                (r'enotec|vini|liquor', 'shop:alcohol'), (r'mobil|arred|lampad|tappez', 'shop:furniture'), (r'giocatt|model', 'shop:toys'), (r'music|strument', 'shop:musical_instrument'), (r'tabac', 'shop:tobacco'), (r'macell', 'shop:butcher'), (r'frutt', 'shop:greengrocer'), (r'gelat', 'amenity:ice_cream')]


def milan(out):
    """Bares, restaurantes y tiendas históricas de Milán (Comune di Milano, CC BY 4.0). De los primeros, solo los que dicen su rótulo."""
    B, n = 'https://dati.comune.milano.it', collections.Counter()
    for p, c in rasgos(js(ckan(B, 'ds58_economia_pubblici_esercizi_in_piano', 'geojson'))):
        nom = limpio(p.get('insegna'))
        # Casi la mitad pone «bar» o «ristorante» en el rótulo: eso no es un nombre
        if propio(nom):
            yield fila({'id': 'mil' + re.sub(r'\W', '', p.get('Codice') or ''), 'name': title(nom.upper() if nom == nom.lower() else nom)[:120], 'at': punto(*c[:2]), 'cat': MILAN_PE.get((p.get('denominazione_pe') or '')[:1]) or por_nombre(nom, 'amenity:bar'), 'addr': limpio(f"{title(re.sub(r' ?[(].*', '', p.get('DescrizioneVia') or ''))} {p.get('Civico') or ''}"), 'pc': p.get('CAP') and str(p['CAP']), 'town': 'Milano', 'date': HOY}); n['locales'] += 1
    for p, c in rasgos(js(ckan(B, 'ds3043-commercio-botteghe-storiche-2026', 'geojson'))):
        nom, k = limpio(p.get('TARGA')), next((c for rx, c in MILAN_TIENDA if re.search(rx, fold(p.get('GENERE MERCEOLOGICO')))), 'shop:yes')
        if bueno(nom) and fold(p.get('STATUS')) == 'attiva':
            yield fila({'id': f"milh{p.get('N.')}", 'name': nom[:120], 'at': punto(*c[:2]), 'cat': k, 'addr': limpio(f"{p.get('INDIRIZZO') or ''} {p.get('CIV') or ''}"), 'pc': p.get('CAP') and str(p['CAP']), 'town': 'Milano', 'date': HOY, 'tags': {'start_date': str(p['ANNO'])} if p.get('ANNO') else None}); n['botteghe storiche'] += 1
    print('Milán:', dict(n))


VLC = [(r'iglesia|esglesia|ermita|parroquia|convento|monasterio|monestir|catedral|basilica|capilla', 'historic:church'), (r'museo|museu', 'tourism:museum'), (r'torre|muralla|portal|castillo|alqueria', 'historic:castle'), (r'mercado|mercat', 'amenity:marketplace'), (r'jardin|jardi|parque|parc', 'leisure:park')]


def valencia(out):
    """Monumentos y recursos turísticos de la ciudad de València (Ajuntament de València, CC BY 4.0)."""
    n = 0
    for i in ('monuments-turistics-monumentos-turisticos', 'recursos-turisticos'):
        for p, c in rasgos(js(ckan('https://opendata.vlci.valencia.es', i, 'geojson'))):
            nom = re.sub(r'^\d+\s*-\s*', '', limpio(p.get('nombre'))); tf = re.sub(r'\D', '', str(p.get('telefono') or ''))
            if bueno(nom) and -1 < c[0] < 0:
                yield fila({'id': f"vlc{i[0]}{p.get('gid') or p.get('objectid')}", 'name': title(nom)[:120], 'at': punto(*c[:2]), 'cat': next((k for rx, k in VLC if re.search(rx, fold(nom))), 'historic:monument'), 'town': 'València', 'phone': '+34' + tf if len(tf) == 9 else None, 'date': HOY}); n += 1
    print('València:', n)


NAICS = {'441': 'shop:car', '442': 'shop:furniture', '443': 'shop:electronics', '444': 'shop:hardware', '445': 'shop:convenience', '446': 'shop:cosmetics', '447': 'amenity:fuel', '448': 'shop:clothes', '449': 'shop:furniture', '451': 'shop:sports', '452': 'shop:department_store', '453': 'shop:gift', '455': 'shop:department_store', '456': 'shop:cosmetics',
         '457': 'amenity:fuel', '458': 'shop:clothes', '459': 'shop:gift', '721': 'tourism:hotel', '722': 'amenity:restaurant'}


@sin_repetir
def san_francisco(out):
    """Comercios, hostelería y alojamiento registrados en San Francisco (City and County of San Francisco, PDDL, diario). Tarda en dar de baja lo que cierra."""
    n, off, B = collections.Counter(), 0, "https://data.sfgov.org/resource/g8m3-pdis.json?$select=certificate_number,uniqueid,dba_name,ownership_name,full_business_address,business_zip,self_reported_naics_code,location&$where=location IS NOT NULL AND city='San Francisco' AND location_end_date IS NULL AND dba_end_date IS NULL AND administratively_closed IS NULL AND (self_reported_naics_code like '44%25' OR self_reported_naics_code like '45%25' OR self_reported_naics_code like '72%25')&$order=uniqueid&$limit=20000&$offset="
    while True:
        l = js(B + str(off)); off += len(l)
        for r in l:
            nom, g, c = sin_sociedad(limpio(r.get('dba_name'))), (r.get('location') or {}).get('coordinates'), NAICS.get(str(r.get('self_reported_naics_code'))[:3])
            # Un autónomo figura con su nombre, y la calle de quien trabaja en casa no se publica
            persona = set(re.findall(r'\w+', fold(nom))) <= set(re.findall(r'\w+', fold(r.get('ownership_name')))) and not re.search(r'\b(inc|llc|corp|co|ltd|lp|company)\b', fold(r.get('ownership_name')))
            if not c or not g or not bueno(nom) or persona or 'private' in fold(r.get('full_business_address')) or re.search(r'truck|cart\b|catering|vending', fold(nom)):
                continue
            yield fila({'id': 'sf' + re.sub(r'\W', '', r['uniqueid']), 'name': title(nom)[:120], 'at': punto(*g[:2]), 'cat': por_nombre(nom, c) if c in ('amenity:restaurant', 'shop:convenience') else c, 'src': OTRAS, 'conf': 0.45 if c in ('amenity:restaurant', 'tourism:hotel', 'shop:convenience', 'amenity:fuel') else 0.35, 'addr': title(limpio(r.get('full_business_address'))), 'pc': r.get('business_zip'), 'town': 'San Francisco', 'date': HOY}); n[c] += 1
        if len(l) < 20000:
            break
    print('San Francisco:', sum(n.values()), n.most_common(6))


# Actividad (NAICS, seis cifras) → tipo de sitio: solo lo que tiene la puerta abierta al público
NAICS6 = {'722511': 'amenity:restaurant', '722110': 'amenity:restaurant', '722513': 'amenity:fast_food', '722211': 'amenity:fast_food', '722515': 'amenity:cafe', '722213': 'amenity:cafe', '722410': 'amenity:bar', '445110': 'shop:supermarket', '445120': 'shop:convenience', '445131': 'shop:convenience',
          '445210': 'shop:butcher', '445220': 'shop:seafood', '445230': 'shop:greengrocer', '445291': 'shop:bakery', '445310': 'shop:alcohol', '446110': 'amenity:pharmacy', '446130': 'shop:optician', '447110': 'amenity:fuel', '447190': 'amenity:fuel', '448210': 'shop:shoes', '448310': 'shop:jewelry',
          '451110': 'shop:sports', '451211': 'shop:books', '453110': 'shop:florist', '453910': 'shop:pet', '811111': 'shop:car_repair', '812111': 'shop:hairdresser', '812112': 'shop:hairdresser', '812113': 'shop:beauty', '812310': 'shop:laundry', '812320': 'shop:dry_cleaning', '713940': 'leisure:fitness_centre', '721110': 'tourism:hotel', '444130': 'shop:hardware'}


def los_angeles(out):
    """Negocios en activo de cara al público, con el nombre del cartel (City of Los Angeles, CC0, mensual). Tarda en dar de baja lo que cierra."""
    n, off = collections.Counter(), 0
    cond = "dba_name IS NOT NULL AND location_1 IS NOT NULL AND naics in(" + ','.join(f"'{k}'" for k in NAICS6) + ')'
    while True:
        l = js(f'https://data.lacity.org/resource/6rrh-rzua.json?$select=location_account,business_name,dba_name,street_address,city,zip_code,naics,location_1&$where={cond}&$order=location_account&$limit=20000&$offset={off}'); off += len(l)
        for r in l:
            nom, g, c = sin_sociedad(limpio(r.get('dba_name'))), r.get('location_1') or {}, NAICS6.get(str(r.get('naics')))
            # Quien trabaja en su casa figura con su nombre: eso no se publica
            persona = set(re.findall(r'\w+', fold(nom))) <= set(re.findall(r'\w+', fold(r.get('business_name')))) and not re.search(r'\b(inc|llc|corp|co|ltd|lp|company)\b', fold(r.get('business_name')))
            if not c or not g.get('longitude') or not bueno(nom) or persona or not (-118.8 < float(g['longitude']) < -118.0 and 33.6 < float(g['latitude']) < 34.5) or re.search(r'truck|cart\b|catering|vending', fold(nom)):
                continue
            yield fila({'id': 'la' + re.sub(r'\W', '', r['location_account']), 'name': title(nom)[:120], 'at': punto(g['longitude'], g['latitude']), 'cat': c, 'src': OTRAS, 'conf': 0.4, 'addr': title(limpio(r.get('street_address'))), 'pc': (r.get('zip_code') or '')[:5], 'town': title(r.get('city')), 'date': HOY})
            n[c] += 1
        if len(l) < 20000:
            break
    print('Los Ángeles:', sum(n.values()), n.most_common(6))


def austin(out):
    """Restaurantes y tiendas de comida inspeccionados en Austin en los dos últimos años (City of Austin, dominio público)."""
    v = {}
    for r in js(f"https://data.austintexas.gov/resource/ecmv-9xxi.json?$limit=50000&$order=inspection_date&$where=inspection_date > '{HOY // 100 - 2}-{HOY % 100:02d}-01T00:00:00'"):
        nom = limpio(r.get('restaurant_name'))
        if r.get('lat') and r.get('lng') and bueno(nom) and not re.search(r'\boob\b|school|elementary|academy|day ?care|child|church|\bisd\b|catering|commissary|jail|hospital|nursing|senior|concession', fold(nom)):
            v[r['facility_id']] = (nom, r)
    for i, (nom, r) in v.items():
        yield fila({'id': f'aus{i}', 'name': title(sin_sociedad(nom))[:120], 'at': punto(r['lng'], r['lat']), 'cat': por_nombre(nom, 'amenity:restaurant'), 'src': OTRAS, 'conf': 0.6, 'addr': title(re.sub(r'(?i)\s+[a-z ]+, TX.*$', '', limpio(r.get('address')))), 'pc': (r.get('zip_code') or '')[:5], 'town': 'Austin', 'date': int(r['inspection_date'][:7].replace('-', ''))})
    print('Austin:', len(v))


@sin_repetir
def boston(out):
    """Restaurantes con licencia en vigor en Boston (City of Boston, PDDL, diario)."""
    n, off = 0, 0
    while True:
        l = js(f'https://data.boston.gov/api/3/action/datastore_search?resource_id=f1e13724-284d-478c-b8bc-ef042aa5b70b&limit=5000&offset={off}')['result']['records']; off += len(l)
        for r in l:
            nom, tf = sin_sociedad(limpio(r.get('dbaname')) or limpio(r.get('businessname'))), re.sub(r'\D', '', r.get('dayphn_cleaned') or '')
            if r.get('licstatus') == 'Active' and r.get('longitude') and bueno(nom):
                yield fila({'id': 'bos' + re.sub(r'\W', '', f"{r.get('property_id')}{fold(nom)}")[:40], 'name': title(nom)[:120], 'at': punto(r['longitude'], r['latitude']), 'cat': por_nombre(nom, 'amenity:restaurant'), 'addr': title(limpio(r.get('address'))), 'pc': r.get('zip'), 'town': (r.get('city') or 'Boston').strip('/ '), 'phone': '+' + tf if len(tf) == 11 else None, 'date': HOY}); n += 1
        if len(l) < 5000:
            break
    print('Boston:', n)


ANZSIC = [(r'^cafes and rest', 'amenity:restaurant'), (r'^takeaway', 'amenity:fast_food'), (r'^pubs', 'amenity:bar'), (r'^accommodation', 'tourism:hotel'), (r'clothing ret|clothing retail', 'shop:clothes'), (r'footwear ret', 'shop:shoes'), (r'hairdress', 'shop:hairdresser'), (r'jewellery ret', 'shop:jewelry'), (r'book ret', 'shop:books'), (r'pharmac', 'amenity:pharmacy'),
          (r'supermarket', 'shop:supermarket'), (r'department store', 'shop:department_store'), (r'liquor ret', 'shop:alcohol'), (r'bakery|fresh.*ret|other specialised food ret', 'shop:deli'), (r'electrical.*ret|computer.*ret', 'shop:electronics'), (r'furniture ret', 'shop:furniture'), (r'sport.*ret', 'shop:sports'), (r'toy', 'shop:toys'), (r'flower', 'shop:florist'),
          (r'optomet|optical', 'shop:optician'), (r'dental', 'amenity:dentist'), (r'general practice', 'amenity:doctors'), (r'hospitals', 'amenity:hospital'), (r'^banking', 'amenity:bank'), (r'parking', 'amenity:parking'), (r'museum', 'tourism:museum'), (r'cinema|motion picture exhib', 'amenity:cinema'), (r'performing arts venue', 'amenity:theatre'), (r'^higher ed', 'amenity:university'),
          (r'health and fitness', 'leisure:fitness_centre'), (r'fuel ret', 'amenity:fuel'), (r'travel agency', 'shop:travel_agency'), (r'veterin', 'amenity:veterinary'), (r'laundry', 'shop:laundry'), (r'postal', 'amenity:post_office')]


@sin_repetir
def melbourne(out):
    """Locales a pie de calle del censo de usos del suelo de Melbourne (City of Melbourne, CLUE, CC BY 4.0, anual)."""
    a = js('https://data.melbourne.vic.gov.au/api/explore/v2.1/catalog/datasets/business-establishments-with-address-and-industry-classification/records?select=max(census_year)%20as%20m&limit=1')['results'][0]['m'][:4]
    n = collections.Counter()
    for r in ods('data.melbourne.vic.gov.au', 'business-establishments-with-address-and-industry-classification', f"census_year%3Ddate'{a}'", 'trading_name,business_address,industry_anzsic4_description,longitude,latitude'):
        nom, c = limpio(r.get('trading_name')), next((c for rx, c in ANZSIC if re.search(rx, fold(r.get('industry_anzsic4_description')))), None)
        nom = title(re.sub(r'(?i)[\s,]+(pty\.?)?\s*(ltd|limited)\.?$', '', nom))
        # Una tienda en un piso alto es la oficina de la empresa
        if not c or not bueno(nom) or not r.get('longitude') or 'vacant' in fold(nom) or (c.startswith('shop:') and re.search(r'(?i)\blevel ([2-9]|\d\d)', r.get('business_address') or '')):
            continue
        if c == 'amenity:restaurant':
            c = por_nombre(nom, c)
        d = re.match(r'^(.*?) ([A-Z][A-Z ]+) VIC (\d{4})$', limpio(r.get('business_address')))
        yield fila({'id': 'mel' + re.sub(r'\W', '', fold(nom))[:24] + re.sub(r'\D', '', f"{r['longitude']:.5f}{r['latitude']:.5f}")[2:], 'name': nom[:120], 'at': punto(r['longitude'], r['latitude']), 'cat': c, 'src': OTRAS, 'conf': 0.62, 'addr': d[1] if d else limpio(r.get('business_address')), 'pc': d[3] if d else None, 'town': title(d[2]) if d else 'Melbourne', 'date': int(a) * 100 + 6}); n[c] += 1
    print('Melbourne:', a, sum(n.values()), n.most_common(8))


def buenos_aires(out):
    """Oferta gastronómica de Buenos Aires (Gobierno de la Ciudad, CC BY 2.5 AR). No dice de cuándo es cada ficha: queda por confirmar."""
    C, n = {'cafe': 'amenity:cafe', 'bar': 'amenity:bar', 'pub': 'amenity:pub', 'confiteria': 'amenity:cafe', 'delivery': 'amenity:fast_food', 'sandwicheria': 'amenity:fast_food', 'vineria': 'amenity:bar'}, 0
    for r in filas(texto(R.baja(ckan('https://data.buenosaires.gob.ar', 'oferta-establecimientos-gastronomicos', 'csv')))):
        nom = limpio(r.get('nombre'))
        try:
            at = punto(r['long'].replace(',', '.'), r['lat'].replace(',', '.'))
        except (ValueError, KeyError, AttributeError):
            continue
        if bueno(nom) and -59 < at[0] < -58:
            yield fila({'id': f"bue{r['id']}", 'name': title(nom)[:120], 'at': at, 'cat': next((c for k, c in C.items() if k in fold(r.get('categoria'))), 'amenity:restaurant'), 'src': OTRAS, 'conf': 0.42, 'addr': limpio(f"{title(r.get('calle_nombre'))} {r.get('calle_altura') or ''}"), 'town': 'Buenos Aires', 'date': 202206}); n += 1
    print('Buenos Aires:', n)


def singapur(out):
    """Centros de comida públicos de Singapur (National Environment Agency, Singapore Open Data Licence)."""
    j, n = js(js('https://api-open.data.gov.sg/v1/public/api/datasets/d_4a086da0a5553be1d89383cd90d07ecd/poll-download')['data']['url']), 0
    for p, c in rasgos(j):
        nom = html.unescape(p.get('NAME') or (re.search(r'NAME</th>\s*<td>([^<]+)', p.get('Description') or '') or [None, ''])[1])
        if bueno(nom):
            yield fila({'id': f"sgh{p.get('OBJECTID') or n}", 'name': nom[:120], 'at': punto(*c[:2]), 'cat': 'amenity:food_court', 'addr': limpio(f"{p.get('ADDRESSBLOCKHOUSENUMBER') or ''} {p.get('ADDRESSSTREETNAME') or ''}") or None, 'pc': p.get('ADDRESSPOSTALCODE') and str(p['ADDRESSPOSTALCODE']), 'town': 'Singapore', 'date': HOY}); n += 1
    print('Singapur:', n)


# --- África ------------------------------------------------------------------------------------------------------------------
AFRICA = dict(zip('Angola|Benin|Botswana|Burkina Faso|Burundi|Cameroon|Cape Verde|Central African Republic|Chad|Comoros|Congo|Cote d\'Ivoire|Democratic Republic of the Congo|Djibouti|Equatorial Guinea|Eritrea|eSwatini|Ethiopia|Gabon|Gambia|Ghana|Guinea|Guinea Bissau|Kenya|Lesotho|Liberia|Madagascar|Malawi|Mali|Mauritania|Mauritius|Mozambique|Namibia|Niger|Nigeria|Rwanda|Sao Tome and Principe|Senegal|Seychelles|Sierra Leone|Somalia|South Africa|South Sudan|Sudan|Tanzania|Togo|Uganda|Zambia|Zanzibar|Zimbabwe'.split('|'),
                 'AO BJ BW BF BI CM CV CF TD KM CG CI CD DJ GQ ER SZ ET GA GM GH GN GW KE LS LR MG MW ML MR MU MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG UG ZM TZ ZW'.split()))


def hoja(b):
    """Primera hoja con filas de un .xlsx, sin instalar nada: es un zip con XML."""
    import xml.etree.ElementTree as ET, zipfile
    N = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'
    with zipfile.ZipFile(io.BytesIO(b)) as z:
        s = [''.join(t.text or '' for t in e.iter(N + 't')) for _, e in ET.iterparse(z.open('xl/sharedStrings.xml')) if e.tag == N + 'si'] if 'xl/sharedStrings.xml' in z.namelist() else []
        f = max((x for x in z.namelist() if re.match(r'xl/worksheets/sheet\d+\.xml', x)), key=lambda x: z.getinfo(x).file_size)
        for _, e in ET.iterparse(z.open(f)):
            if e.tag != N + 'row':
                continue
            d = {}
            for c in e:
                k, v = re.match(r'[A-Z]+', c.get('r') or 'A')[0], c.find(N + 'v')
                d[k] = (s[int(v.text)] if c.get('t') == 's' else v.text) if v is not None else ''.join(t.text or '' for t in c.iter(N + 't'))
            yield d
            e.clear()


def letras(s):
    """«Centro de Sa├║de»: UTF-8 leído con la codificación de MS-DOS."""
    try:
        return s.encode('cp437').decode('utf8') if re.search('[├┬┼]', s or '') else s or ''
    except UnicodeError:
        return s


def salud_africa(cc):
    """Centros públicos de salud del África subsahariana (KEMRI-Wellcome Trust, HDX, CC BY 4.0). Es de 2019: queda por confirmar."""
    def salud(out):
        l = js('https://data.humdata.org/api/3/action/package_show?id=health-facilities-in-sub-saharan-africa')['result']['resources']; u = next(x['url'] for x in l if re.search(r'\.xlsx', x['url'], re.I))
        cab, n = None, collections.Counter()
        for f in hoja(R.baja(u, t=600)):
            if cab is None:
                cab = {fold(v): k for k, v in f.items()}; continue
            g = lambda k: f.get(cab[k]) or ''
            if AFRICA.get(g('country')) != cc:
                continue
            nom, t = limpio(letras(g('facility_n'))), fold(letras(g('facility_t')))
            try:
                at = punto(g('long'), g('lat'))
            except ValueError:
                continue
            if not bueno(nom) or not any(at):
                continue
            c = 'amenity:hospital' if re.search(r'hospital|hopital|hospitalier', t) else 'amenity:clinic'
            yield fila({'id': 'kem' + re.sub(r'\D', '', f'{at[0]:.4f}{at[1]:.4f}') + re.sub(r'\W', '', fold(nom))[:12], 'name': title(nom)[:120], 'at': at, 'cat': c, 'src': OTRAS, 'conf': 0.5, 'date': 201901, 'tags': {'operator:type': 'public'}}); n[c] += 1
        print('África, salud', cc, dict(n))
    salud.__name__ = 'salud_africa'
    return salud


# --- Japón -------------------------------------------------------------------------------------------------------------------
JP_FUERA = re.compile('自動車|移動|露店|臨時|仮設|自動販売機|給食|社員食堂|学校|保育|病院|工場|製造業(?!.*(菓子|そうざい))')
JP = [('喫茶|カフェ|珈琲|コーヒー|cafe|coffee', 'amenity:cafe'), ('居酒屋|バー$|スナック|酒場|ラウンジ|クラブ|キャバレー|ナイト', 'amenity:bar'), ('弁当|仕出し|持ち帰り|テイクアウト|ピザ|バーガー', 'amenity:fast_food'), ('ベーカリー|パン屋|ブーランジェリー|パン製造', 'shop:bakery'), ('菓子', 'shop:confectionery'), ('精肉|肉店$|食肉販売', 'shop:butcher'), ('鮮魚|魚店$|魚介類販売', 'shop:seafood'),
      ('コンビニ|セブン.?イレブン|ローソン|ファミリーマート', 'shop:convenience'), ('スーパー|マーケット', 'shop:supermarket'), ('旅館|ホテル', 'tourism:hotel'), ('飲食店|食堂|レストラン|料理|寿司|すし|そば|うどん|ラーメン|焼肉', 'amenity:restaurant')]


def ancho(s):
    """Letras y cifras de ancho completo, a las de siempre."""
    return re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', s or '')).strip()


def anio_jp(s):
    """«2027-04-30», «2026/4/30» o «令和10年10月31日» → 202704."""
    s = ancho(s); m = re.match(r'(\d{4})\D(\d{1,2})', s)
    if m:
        return int(m[1]) * 100 + int(m[2])
    m = re.match(r'(令和|平成|R|H)\.?\s?(\d+|元)[年.](\d{1,2})?', s)
    return ((2018 if m[1] in ('令和', 'R') else 1988) + (1 if m[2] == '元' else int(m[2]))) * 100 + int(m[3] or 1) if m else 0


JP_TITULO, JP_LICENCIA = re.compile('(食品|飲食店|食品衛生).{0,14}(営業|許可|届出|施設)'), re.compile(r'cc-by(-(40|21|sa))?|PDL1', re.I)


def japon(out):
    """Locales con permiso de alimentación en vigor de los municipios y prefecturas de Japón que lo publican con su posición (portal BODIK, CC BY). Es el nombre con sus letras, y el
    mismo formato en todos: el que recomienda el Gobierno de Japón."""
    l = {}
    for q in ('食品営業許可', '食品等営業許可・届出一覧', '飲食店営業許可'):
        for a in range(0, 3000, 1000):
            r = js(f'https://data.bodik.jp/api/3/action/package_search?q={q}&rows=1000&start={a}', t=200)['result']['results']
            l.update({p['id']: p for p in r if JP_TITULO.search(p.get('title') or '') and JP_LICENCIA.search(p.get('license_id') or '')})
            if len(r) < 1000:
                break
    # De cada organismo, la lista más reciente de cada clase: las de otros meses repiten los mismos locales
    clases, n, mal, vistos = {}, collections.Counter(), 0, set()
    for p in sorted(l.values(), key=lambda p: p.get('metadata_modified') or '', reverse=True):
        clases.setdefault(((p.get('organization') or {}).get('title'), re.sub(r'[\d０-９]+|令和|平成|年度?|月|末|現在|時点|[（(].*?[）)]|\s', '', p['title'])), p)
    por = collections.Counter()
    for (org, _), p in clases.items():
        por[org] += 1
        if por[org] > 4:
            continue
        for x in [x for x in p['resources'] if (x.get('format') or '').upper() == 'CSV'][:16]:
            try:
                t = texto(R.baja(x['url'], n=2, t=120)); d = csv.DictReader(io.StringIO(t)); cab = [ancho(c) for c in d.fieldnames or []]
            except Exception:  # noqa: BLE001
                mal += 1; continue
            col = lambda rx, no='$^': next((o for o, c in zip(d.fieldnames, cab) if re.search(rx, c) and not re.search(no, c)), None)
            la, lo, nom_, tipo, forma, dire, cierre, fin, tf, pob = col('緯度'), col('経度'), col('(施設|営業所|店舗|屋号).*名称?|^名称$|屋号', 'カナ|英字|法人|団体|都道府県|市区町村|方書'), col('営業の種類|業種|営業種目|許可業種|種類'), col('業態|種目'), col('連結表記|施設所在地$|営業所所在地$|所在地$|住所', '法人|申請|コード|方書'), col('廃業'), col('満了|有効期限|終了'), col('電話', '法人|申請'), col('市区町村$', 'コード')
            if not la or not lo or not nom_:
                n['listas sin posición'] += 1; continue
            for r in d:
                nom, que = ancho(r.get(nom_)), ancho(f"{r.get(tipo) or ''} {r.get(forma) or ''}")
                try:
                    at = punto(ancho(r.get(lo)), ancho(r.get(la)))
                except ValueError:
                    continue
                if not nom or not (122 < at[0] < 154 and 24 < at[1] < 46) or ancho(r.get(cierre)) or 0 < anio_jp(r.get(fin)) < HOY - 100 or JP_FUERA.search(que) or JP_FUERA.search(nom):
                    continue
                c = next((c for rx, c in JP if re.search(rx, nom + ' ' + ancho(r.get(forma)), re.I)), None) or next((c for rx, c in JP if re.search(rx, que, re.I)), None)
                k = (nom, round(at[0], 4), round(at[1], 4))
                if not c or k in vistos:
                    continue
                vistos.add(k); num = re.sub(r'\D', '', ancho(r.get(tf)))
                yield fila({'id': f"jpf{print_(f'{nom}{at}')}", 'name': nom[:120], 'at': at, 'cat': c, 'src': OTRAS, 'conf': 0.6, 'addr': ancho(r.get(dire))[:120] or None, 'town': ancho(r.get(pob)) or None, 'phone': '+81' + num[1:] if num.startswith('0') and 9 < len(num) < 12 else None, 'date': HOY}); n[c] += 1; n['·' + (org or '')] += 1
    print('Japón:', len(l), 'listas,', len(clases), 'distintas,', mal, 'sin contestar;', len(vistos), 'locales', [x for x in n.most_common(60)])


def print_(s):
    """Número corto y estable a partir de un texto, para lo que no trae identificador."""
    import hashlib
    return hashlib.sha1(s.encode()).hexdigest()[:12]


MAS = {'FR': [recarga_francia, paris_terrazas], 'DE': [recarga_alemania], 'IT': [gasolineras_italia, milan], 'ES': [valencia], 'US': [san_francisco, los_angeles, austin, boston], 'AU': [melbourne], 'AR': [buenos_aires], 'SG': [singapur], 'JP': [japon],
       **{cc: [salud_africa(cc)] for cc in sorted(set(AFRICA.values()))}}
