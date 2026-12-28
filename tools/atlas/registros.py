"""Registros abiertos de establecimientos de otros países, y algunos más de España, para oficiales.py. Todos permiten la descarga
masiva y la reutilización citando la fuente (la licencia va en cada función). Cada función da lugares con el formato del paquete.

Un registro que tarda en dar de baja lo que cierra (Francia, donde un comercio cerrado sigue «activo» en lo administrativo) entra
como una fuente más y no como prueba de que el sitio está abierto: `src: OTRAS`. Lo que solo conste ahí queda por confirmar."""
import csv, datetime, io, json, os, re, subprocess, sys, tempfile, time, urllib.parse, urllib.request, zipfile
from oficiales import HOY, NADA, UA, fold, limpio, oficio, tel, title

OTRAS = 64


def baja(u, headers=None, n=5, t=300):
    """Descarga con reintentos. Un «no» del servidor (403, 429) no se discute."""
    u = urllib.parse.quote(u, safe=':/?&=%$,()\'*+;@!~[]')
    for i in range(n):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers={**UA, **(headers or {})}), timeout=t) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (401, 403, 404, 429) or i == n - 1:
                raise
        except Exception:  # noqa: BLE001
            if i == n - 1:
                raise
        time.sleep(8 * (i + 1))


js = lambda u, **k: json.loads(baja(u, **k))
fila = lambda d: {k: v for k, v in d.items() if v not in (None, '', [], {})}
punto = lambda x, y: [round(float(x), 5), round(float(y), 5)]
web = lambda u: re.sub(r'^https?://', '', (u or '').strip()).rstrip('/')[:120] or None
bueno = lambda n: bool(n) and len(n) > 1 and not NADA.search(fold(n))
# Personas físicas y sociedades: es el titular, no lo que pone en el cartel
SOCIEDAD = re.compile(r'\b(inc|llc|l\.l\.c|corp|corporation|ltd|limited|sarl|sas|eurl|sci|sasu)\.?$', re.I)
sin_sociedad = lambda n: re.sub(r'[\s,]+(inc|llc|l\.l\.c|corp|corporation|ltd|limited)\.?$', '', n, flags=re.I).strip(' ,.')


# --- España ----------------------------------------------------------------------------------------------------------------
SOC = 'https://analisi.transparenciacatalunya.cat/resource/'


def cens_cataluna(out):
    """Censo de actividades de los municipios de la Diputació de Barcelona (Generalitat, CC BY 4.0, diario): 44.000 locales con su rótulo."""
    n = off = 0
    while True:
        l = js(f'{SOC}txvw-xc3g.json?$limit=20000&$offset={off}&$order=codi_ens,identificador')
        for r in l:
            nom = limpio(r.get('nom_comercial'))
            if not bueno(nom) or not r.get('longitud') or fold(nom) == fold(r.get('descripcio_activitat')):
                continue
            c = oficio(r.get('descripcio_activitat'), r.get('descripcio_ccae'), nom)
            if not c:
                continue
            pueblo = re.sub(r"^Ajuntament (de |d'|del )?", '', r.get('nom_ens') or '')
            yield fila({'id': f"gia{r['codi_ens']}-{r['identificador']}", 'name': title(nom)[:120], 'at': punto(r['longitud'], r['latitud']), 'cat': c, 'town': pueblo, 'pc': r.get('codi_postal'),
                        'addr': ', '.join(x for x in [title(limpio(f"{r.get('tipus_via') or ''} {r.get('nom_via') or ''}")), (r.get('numero_via') or '').lstrip('0')] if x), 'date': HOY})
            n += 1
        off += len(l)
        if len(l) < 20000:
            break
    print('Cataluña, censo de actividades:', n)


SALUT = [('farm', 'amenity:pharmacy', 'Farmàcia '), ('optica', 'shop:optician', ''), ('hospital', 'amenity:hospital', ''), ('ortop', 'shop:medical_supply', ''), ('primaria|cap', 'amenity:clinic', '')]


def salut_cataluna(out):
    """Farmacias, ópticas, hospitales y centros autorizados (Generalitat, CC BY 4.0). De una farmacia consta su titular."""
    n = {}
    for r in js(f'{SOC}nrmq-ytje.json?$limit=20000'):
        t, nom = fold(r.get('tipus_establiment_nom')), limpio(r.get('establiment_nom'))
        c = next(((c, p) for rx, c, p in SALUT if re.search(rx, t)), None)
        if not c or not nom or not r.get('longitud'):
            continue
        if c[1] and re.match(r'^[^,]+, [^,]+$', nom):
            a, b = nom.split(', '); nom = f'{b} {a}'
        nom = title(nom) if not c[1] or 'farmac' in fold(nom) else c[1] + title(nom)
        yield fila({'id': f"gensa{r['establiment_codi']}", 'name': nom[:120], 'at': punto(r['longitud'], r['latitud']), 'cat': c[0], 'town': title(r.get('municipi_nom')), 'pc': r.get('codi_postal'), 'phone': tel(r.get('telefon')),
                    'addr': ', '.join(x for x in [title(limpio(f"{r.get('tipus_via_nom') or ''} {r.get('via_nom') or ''}")), r.get('numero_via')] if x), 'date': HOY})
        n[c[0]] = n.get(c[0], 0) + 1
    print('Cataluña, sanidad:', n)


def aragon(out):
    """Restaurantes, cafeterías y hoteles registrados en Aragón (Gobierno de Aragón, CC BY 4.0). Sin posición: confirman los que ya se conocen."""
    n = {}
    for rid, cat in ((67, 'amenity:restaurant'), (65, 'tourism:hotel')):
        t = baja(f'https://opendata.aragon.es/GA_OD_Core/download?resource_id={rid}&formato=csv').decode('utf8', 'replace').lstrip('\ufeff')
        for r in csv.DictReader(io.StringIO(t)):
            nom = limpio(r.get('nombre_establecimiento'))
            if (r.get('estado') or 'A') != 'A' or r.get('fecha_baja') or not bueno(nom):
                continue
            pueblo = limpio(r.get('localidad_establecimiento'))
            m = re.match(r"(.+) \((el|la|los|las|l')\)$", pueblo, re.I)
            c = 'amenity:cafe' if 'taza' in (r.get('categoria') or '').lower() else cat
            yield fila({'id': 'ara' + re.sub(r'\W', '', r.get('signatura') or ''), 'name': title(nom)[:120], 'cat': c, 'town': title(f'{m[2]} {m[1]}' if m else pueblo), 'pc': r.get('codigo_postal_establecimiento'), 'phone': tel(r.get('telefono_establecimiento')),
                        'web': web(r.get('direccion_web')) if '.' in (r.get('direccion_web') or '') else None, 'addr': title(limpio(r.get('direccion_establecimiento'))), 'date': HOY})
            n[c] = n.get(c, 0) + 1
    print('Aragón:', n)


# --- Reino Unido -------------------------------------------------------------------------------------------------------------
FSA = {'1': 'amenity:restaurant', '7843': 'amenity:pub', '7844': 'amenity:fast_food', '7842': 'tourism:hotel', '7840': 'shop:supermarket', '4613': 'shop:yes', '7845': 'amenity:school'}
TIENDA_GB = [(r'pharmac|chemist|\bboots\b', 'amenity:pharmacy'), (r'baker', 'shop:bakery'), (r'butcher', 'shop:butcher'), (r'fishmonger', 'shop:seafood'), (r'green ?grocer|fruit', 'shop:greengrocer'), (r'post office', 'amenity:post_office'), (r'garden centre|nurser(y|ies)$', 'shop:garden_centre'),
             (r'petrol|service station|filling station|\b(esso|shell|bp)\b', 'amenity:fuel'), (r'off licen|wine|liquor|spirits', 'shop:alcohol'), (r'convenience|news|mini ?m|express|food store|supermarket|local|stores?$', 'shop:convenience')]


def fsa(out):
    """Establecimientos inspeccionados por la Food Standards Agency (Open Government Licence 3.0, diario): restaurantes, pubs, tiendas de alimentación."""
    pagina = baja('https://ratings.food.gov.uk/open-data').decode('utf8', 'replace')
    ficheros = sorted(set(re.findall(r'/api/open-data-files/(FH[RI]S\d+en-GB)\.xml', pagina)))
    if len(ficheros) < 300:
        raise RuntimeError(f'solo hay {len(ficheros)} ficheros')
    n, mal = {}, 0
    for i, f in enumerate(ficheros):
        try:
            l = js(f'https://ratings.food.gov.uk/api/open-data-files/{f}.json')['FHRSEstablishment']['EstablishmentCollection']
        except Exception as e:  # noqa: BLE001
            mal += 1; print(' ', f, str(e)[:120], file=sys.stderr)
            if mal > 25:
                raise RuntimeError('demasiados ficheros sin contestar')
            continue
        for r in l or []:
            c, nom, g = FSA.get(str(r.get('BusinessTypeID'))), limpio(r.get('BusinessName')), r.get('Geocode') or {}
            if not c or not bueno(nom) or not g.get('Longitude'):
                continue
            t = nom.lower()
            if c == 'shop:yes':
                c = next((k for rx, k in TIENDA_GB if re.search(rx, t)), 'shop:convenience')
            elif c == 'amenity:restaurant' and re.search(r'caf[eé]|coffee|tea ?room|costa|starbucks', t):
                c = 'amenity:cafe'
            if c == 'amenity:school' and not re.search(r'school|college|academy|universit|nurser', t):
                continue
            # Calle y pueblo, en cuatro líneas que cada ayuntamiento rellena como quiere
            lin = [limpio(r.get(f'AddressLine{k}')) for k in (1, 2, 3, 4)]; lin = [x for x in lin if x]
            calle = next((x for x in lin if re.search(r'\d', x) and x != lin[-1]), None) or (lin[0] if len(lin) > 1 else None)
            yield fila({'id': f"fsa{r['FHRSID']}", 'name': title(sin_sociedad(nom))[:120], 'at': punto(g['Longitude'], g['Latitude']), 'cat': c, 'addr': title(calle), 'pc': r.get('PostCode'), 'town': title(lin[-1]) if len(lin) > 1 else None, 'date': HOY})
            n[c] = n.get(c, 0) + 1
        time.sleep(0.4)
    print('Food Standards Agency:', sum(n.values()), n, 'ficheros sin contestar', mal)


# --- Francia -----------------------------------------------------------------------------------------------------------------
NAF = [(r'56\.10', 'amenity:restaurant'), (r'56\.30', 'amenity:bar'), (r'55\.10', 'tourism:hotel'), (r'55\.20', 'tourism:guest_house'), (r'55\.30', 'tourism:camp_site'), (r'47\.73', 'amenity:pharmacy'), (r'10\.71|47\.24', 'shop:bakery'), (r'47\.22', 'shop:butcher'), (r'47\.23', 'shop:seafood'),
       (r'47\.21', 'shop:greengrocer'), (r'47\.25', 'shop:alcohol'), (r'47\.26', 'shop:tobacco'), (r'47\.11[DEF]', 'shop:supermarket'), (r'47\.(11|29)', 'shop:convenience'), (r'47\.30', 'amenity:fuel'), (r'47\.4', 'shop:electronics'), (r'47\.52', 'shop:hardware'), (r'47\.59', 'shop:furniture'), (r'47\.61', 'shop:books'),
       (r'47\.62', 'shop:stationery'), (r'47\.64', 'shop:sports'), (r'47\.65', 'shop:toys'), (r'47\.71', 'shop:clothes'), (r'47\.72', 'shop:shoes'), (r'47\.74', 'shop:medical_supply'), (r'47\.75', 'shop:cosmetics'), (r'47\.76', 'shop:florist'), (r'47\.77', 'shop:jewelry'), (r'47\.78A', 'shop:optician'), (r'47\.7', 'shop:yes'),
       (r'96\.02A', 'shop:hairdresser'), (r'96\.0[24]', 'shop:beauty'), (r'96\.01', 'shop:laundry'), (r'45\.2', 'shop:car_repair'), (r'45\.1', 'shop:car'), (r'45\.40', 'shop:motorcycle'), (r'45\.3', 'shop:car_parts'), (r'93\.13', 'leisure:fitness_centre'), (r'93\.11', 'leisure:sports_centre'), (r'93\.2', 'tourism:attraction'),
       (r'59\.14', 'amenity:cinema'), (r'90\.0[14]', 'amenity:theatre'), (r'91\.02', 'tourism:museum'), (r'91\.0[34]', 'tourism:attraction'), (r'75\.00', 'amenity:veterinary'), (r'86\.23', 'amenity:dentist'), (r'86\.2', 'amenity:doctors'), (r'86\.10', 'amenity:hospital'), (r'86\.90', 'amenity:clinic'), (r'68\.31', 'office:estate_agent'),
       (r'79\.1', 'shop:travel_agency'), (r'77\.11', 'amenity:car_rental'), (r'95\.', 'shop:repair'), (r'85\.53', 'amenity:driving_school')]


def sirene(out):
    """Establecimientos en activo de Francia con rótulo propio (INSEE, base Sirene, Licence Ouverte 2.0, mensual) y su posición (INSEE,
    geolocalización). Solo comercio, hostelería, ocio, salud y servicios, y con el portal encontrado: los demás no se sabe dónde están."""
    import duckdb
    def url(ds, rx):
        r = js(f'https://www.data.gouv.fr/api/1/datasets/{ds}/')['resources']
        return next(x['url'] for x in r if re.search(rx, x['title'], re.I) and 'parquet' in x['title'].lower() + (x.get('format') or ''))
    e, g = url('base-sirene-des-entreprises-et-de-leurs-etablissements-siren-siret', r'StockEtablissement\b.*parquet'), url('geolocalisation-des-etablissements-du-repertoire-sirene-pour-les-etudes-statistiques', 'parquet')
    con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; SET memory_limit='9GB'; SET preserve_insertion_order=false; SET http_retries=6")
    naf = '|'.join(x for x, _ in NAF)
    q = con.execute(f"""WITH e AS (SELECT siret, enseigne1Etablissement a, denominationUsuelleEtablissement b, numeroVoieEtablissement num, indiceRepetitionEtablissement rep, typeVoieEtablissement tv, libelleVoieEtablissement via, codePostalEtablissement cp,
          libelleCommuneEtablissement com, activitePrincipaleEtablissement naf FROM read_parquet('{e}')
        WHERE etatAdministratifEtablissement = 'A' AND statutDiffusionEtablissement = 'O' AND (enseigne1Etablissement IS NOT NULL OR denominationUsuelleEtablissement IS NOT NULL) AND regexp_matches(activitePrincipaleEtablissement, '^({naf})'))
      SELECT e.*, x_longitude, y_latitude FROM e JOIN read_parquet('{g}') USING (siret) WHERE qualite_xy IN ('11', '21') AND x_longitude BETWEEN -63 AND 56""")
    n = {}
    while rows := q.fetchmany(20000):
        for siret, a, b, num, rep, tv, via, cp, com, act, x, y in rows:
            nom = limpio(a) if bueno(limpio(a)) else limpio(b)
            c = next((k for rx, k in NAF if re.match(rx, act)), None)
            if not bueno(nom) or not c or len(nom) < 3:
                continue
            com = re.sub(r'\s+\d+E?R?$', '', com or '')
            yield fila({'id': f'sir{siret}', 'name': title(nom)[:120], 'at': punto(x, y), 'cat': c, 'src': OTRAS, 'conf': 0.35, 'addr': title(' '.join(v for v in [num, rep, tv, via] if v)) if via else None, 'pc': cp, 'town': title(com), 'date': HOY})
            n[c] = n.get(c, 0) + 1
    print('Sirene:', sum(n.values()), dict(sorted(n.items(), key=lambda t: -t[1])[:12]))


# --- México ------------------------------------------------------------------------------------------------------------------
SCIAN = [(r'7225(11|12|13|14|16|18|19)', 'amenity:restaurant'), (r'722515', 'amenity:cafe'), (r'722517', 'amenity:fast_food'), (r'7224', 'amenity:bar'), (r'7211[19]', 'tourism:hotel'), (r'7212', 'tourism:camp_site'), (r'46411[12]', 'amenity:pharmacy'), (r'46411', 'shop:yes'), (r'464120', 'shop:optician'), (r'4611(10)', 'shop:convenience'), (r'461121', 'shop:butcher'),
         (r'46112[23]', 'shop:seafood'), (r'461130', 'shop:greengrocer'), (r'4611(90|50|60|70)', 'shop:convenience'), (r'46121', 'shop:alcohol'), (r'4621', 'shop:supermarket'), (r'4622', 'shop:department_store'), (r'463(1|21)', 'shop:clothes'), (r'4633', 'shop:shoes'), (r'46[45]', 'shop:yes'), (r'46531', 'shop:stationery'), (r'4661', 'shop:furniture'), (r'4662', 'shop:electronics'), (r'467', 'shop:hardware'),
         (r'4681', 'shop:car'), (r'4682', 'shop:car_parts'), (r'4684', 'amenity:fuel'), (r'3118(1[12])', 'shop:bakery'), (r'8111[1289]', 'shop:car_repair'), (r'8121(10)', 'shop:hairdresser'), (r'8122', 'shop:laundry'), (r'812410', 'amenity:parking'), (r'6211', 'amenity:doctors'), (r'6212', 'amenity:dentist'), (r'6221|6222', 'amenity:hospital'), (r'62[12]', 'amenity:clinic'),
         (r'541940|54194', 'amenity:veterinary'), (r'5411', 'office:lawyer'), (r'5221', 'amenity:bank'), (r'6111[1-7]', 'amenity:school'), (r'6113', 'amenity:university'), (r'7139[14]', 'leisure:fitness_centre'), (r'7121', 'tourism:museum'), (r'51213', 'amenity:cinema'), (r'8131', 'amenity:place_of_worship'), (r'5311|5312', 'office:estate_agent'), (r'5615', 'shop:travel_agency'), (r'5321', 'amenity:car_rental'), (r'4922|4911', 'amenity:post_office')]
SIN_NOMBRE = re.compile(r'sin nombre|^(tienda|abarrotes|miscelanea|estetica|taller|consultorio|venta|elaboracion|puesto|loncheria|cocina|papeleria|taqueria|tortilleria|lavanderia|ferreteria)( (de|y|con|en|dental|mecanico|medico|economica|abarrotes|tacos|ropa|comida|alimentos|refrescos|frituras|dulces|tortillas))*$')


def denue(out):
    """Directorio de unidades económicas de México (INEGI, términos de libre uso, noviembre de 2026): cinco millones y medio de establecimientos con su punto."""
    n, ya = {}, 0
    for z in [f'{i:02d}' for i in range(1, 33) if i != 15] + ['15_1', '15_2']:
        with zipfile.ZipFile(io.BytesIO(baja(f'https://www.inegi.org.mx/contenidos/masiva/denue/denue_{z}_csv.zip', t=600))) as zf:
            for f in [x for x in zf.namelist() if x.startswith('conjunto') and x.endswith('.csv')]:
                for r in csv.DictReader(io.TextIOWrapper(zf.open(f), encoding='latin1', newline='')):
                    nom, act = limpio(r.get('NOM_ESTAB')), r.get('CODIGO_ACT') or ''
                    c = next((k for rx, k in SCIAN if re.match(rx, act)), None)
                    if not c or not bueno(nom) or not r.get('LONGITUD') or SIN_NOMBRE.search(fold(nom)):
                        continue
                    num = r.get('NUMERO_EXT') or ''
                    # Lo que ya estaba lo repasó el censo económico de 2024
                    alta = int((r.get('FECHA_ALTA') or '2024-05').replace('-', '')[:6] or 202405)
                    yield fila({'id': f"den{r['ID']}", 'name': title(sin_sociedad(nom))[:120], 'at': punto(r['LONGITUD'], r['LATITUD']), 'cat': c, 'src': OTRAS, 'conf': 0.62, 'addr': title(' '.join(x for x in [r.get('TIPO_VIAL'), r.get('NOM_VIAL')] if x)) + (f', {num}' if num and num != '0' else ''), 'pc': r.get('COD_POSTAL'),
                                'town': title(r.get('MUNICIPIO')), 'phone': ('+52' + re.sub(r'\D', '', r['TELEFONO'])[-10:]) if len(re.sub(r'\D', '', r.get('TELEFONO') or '')) >= 10 else None, 'web': web(r.get('WWW')).lower() if web(r.get('WWW')) else None, 'date': max(alta, 202405)})
                    n[c] = n.get(c, 0) + 1
        ya += 1
    print('DENUE:', sum(n.values()), 'de', ya, 'ficheros', dict(sorted(n.items(), key=lambda t: -t[1])[:12]))


# --- Estados Unidos y Canadá ---------------------------------------------------------------------------------------------------
def snap(out):
    """Tiendas de alimentación autorizadas por el Departamento de Agricultura de Estados Unidos (USDA, dominio público): 246.000."""
    U = 'https://services1.arcgis.com/RLQu0rK7h4kbsBq5/arcgis/rest/services/snap_retailer_location_data/FeatureServer/0/query?where=ObjectId%3E{}&outFields=Record_ID,Store_Name,Store_Street_Address,City,Zip_Code,Store_Type,Latitude,Longitude,ObjectId&orderByFields=ObjectId&resultRecordCount=2000&returnGeometry=false&f=json'
    C = {'Super Store': 'shop:supermarket', 'Supermarket': 'shop:supermarket', 'Grocery Store': 'shop:convenience', 'Convenience Store': 'shop:convenience', 'Specialty Store': 'shop:deli', "Farmers and Markets": 'amenity:marketplace', "Farmers' Market": 'amenity:marketplace'}
    ult, n = 0, 0
    while True:
        l = js(U.format(ult)).get('features') or []
        for f in l:
            r = f['attributes']; ult = max(ult, r['ObjectId']); nom = sin_sociedad(limpio(r.get('Store_Name')))
            if r.get('Longitude') and bueno(nom):
                yield fila({'id': f"snap{r['Record_ID']}", 'name': re.sub(r'\s*#?\s*\d{2,}$', '', title(nom))[:120] or nom, 'at': punto(r['Longitude'], r['Latitude']), 'cat': C.get(r.get('Store_Type'), 'shop:convenience'), 'addr': limpio(r.get('Store_Street_Address')), 'town': r.get('City'), 'pc': r.get('Zip_Code'), 'date': HOY}); n += 1
        if len(l) < 2000:
            break
    print('SNAP:', n)


def nueva_york(out):
    """Restaurantes inspeccionados por la ciudad de Nueva York (NYC Open Data) y tiendas de alimentación del estado (data.ny.gov), sin condiciones de uso."""
    n, vistos = {}, set()
    for off in range(0, 60000, 20000):
        l = js(f"https://data.cityofnewyork.us/resource/43nn-pn8j.json?$select=camis,dba,boro,building,street,zipcode,phone,cuisine_description,latitude,longitude&$group=camis,dba,boro,building,street,zipcode,phone,cuisine_description,latitude,longitude&$limit=20000&$offset={off}&$order=camis&$where=latitude%3E40")
        for r in l:
            nom = sin_sociedad(limpio(r.get('dba')))
            if r['camis'] in vistos or not bueno(nom):
                continue
            vistos.add(r['camis']); k = (r.get('cuisine_description') or '').lower(); c = 'amenity:cafe' if re.search('coffee|tea', k) else 'shop:bakery' if 'bakery' in k else 'amenity:ice_cream' if 'frozen' in k else 'amenity:restaurant'
            tf = re.sub(r'\D', '', r.get('phone') or '')
            yield fila({'id': f"nyc{r['camis']}", 'name': title(nom)[:120], 'at': punto(r['longitude'], r['latitude']), 'cat': c, 'addr': limpio(f"{r.get('building') or ''} {title(r.get('street'))}"), 'town': 'Nueva York', 'pc': r.get('zipcode'), 'phone': '+1' + tf if len(tf) == 10 else None, 'tags': {'cuisine': k.split('/')[0].strip()} if k and 'not listed' not in k and 'other' not in k else None, 'date': HOY})
            n['ciudad'] = n.get('ciudad', 0) + 1
        if len(l) < 20000:
            break
    for r in js('https://data.ny.gov/resource/9a8c-vfzj.json?$limit=50000'):
        g, nom = (r.get('georeference') or {}).get('coordinates'), sin_sociedad(limpio(r.get('dba_name') or r.get('entity_name')))
        if g and bueno(nom):
            yield fila({'id': f"nys{r['license_number']}", 'name': title(nom)[:120], 'at': punto(*g), 'cat': 'shop:convenience', 'addr': limpio(f"{r.get('street_number') or ''} {title(r.get('street_name'))}"), 'town': title(r.get('city')), 'pc': r.get('zip_code'), 'date': HOY}); n['estado'] = n.get('estado', 0) + 1
    print('Nueva York:', n)


def oficio_en(t):
    """Actividad de una licencia, en inglés o francés → tipo de sitio."""
    t = fold(t)
    for rx, c in [(r'restaurant|food service|limited service food|casse-croute|restauration', 'amenity:restaurant'), (r'liquor establishment|liquor licen|bar salon|brasserie|taverne|\bpub\b|\bbars?\b', 'amenity:bar'), (r'cafe|coffee', 'amenity:cafe'), (r'liquor (retail )?store|vins|alcool', 'shop:alcohol'), (r'pharmac', 'amenity:pharmacy'), (r'boulanger|patisser|bakery', 'shop:bakery'),
                  (r'boucherie|butcher', 'shop:butcher'), (r'supermarche|supermarket|grocery', 'shop:supermarket'), (r'epicerie|depanneur|convenience', 'shop:convenience'), (r'hotel|motel|lodging', 'tourism:hotel'), (r'coiffure|hair', 'shop:hairdresser'), (r'esthetique|beauty|tattoo|nail', 'shop:beauty'), (r'massage', 'shop:massage'), (r'fitness|gym', 'leisure:fitness_centre'),
                  (r'motor vehicle repair|auto body|auto repair|mecanique|garage', 'shop:car_repair'), (r'motor vehicle dealer|auto dealer|automobiles', 'shop:car'), (r'laundry|dry clean|buanderie|nettoyeur', 'shop:laundry'), (r'financial institution|banque|caisse', 'amenity:bank'), (r'dentist|dentaire', 'amenity:dentist'), (r'health services|clinique|sante', 'amenity:clinic'), (r'veterinar', 'amenity:veterinary'),
                  (r'optic|optom', 'shop:optician'), (r'vetements|clothing', 'shop:clothes'), (r'chaussures|shoes', 'shop:shoes'), (r'meubles|furniture', 'shop:furniture'), (r'quincaill|hardware', 'shop:hardware'), (r'electron', 'shop:electronics'), (r'livres|librairie|book', 'shop:books'), (r'fleurist|florist', 'shop:florist'), (r'theatre|cinema', 'amenity:theatre'), (r'retail dealer|biens courants|biens semi', 'shop:yes'), (r'school|ecole', 'amenity:school')]:
        if re.search(rx, t):
            return c
    return None


def canada(out):
    """Comercios de Montréal (Ville de Montréal, CC BY 4.0), licencias de Vancouver (Open Government Licence – Vancouver) y de Calgary (Open Government Licence – City of Calgary)."""
    n = {}
    def ckan(i):
        return [x['url'] for x in js(f'https://donnees.montreal.ca/api/3/action/package_show?id={i}')['result']['resources'] if x['format'].upper() == 'CSV'][0]
    for r in csv.DictReader(io.StringIO(baja(ckan('locaux-commerciaux')).decode('utf-8-sig', 'replace'))):
        nom = limpio(r.get('NOM_ETAB'))
        if (r.get('VACANT_A_LOUER') or 'Non') != 'Non' or not bueno(nom) or not r.get('LONG'):
            continue
        c = oficio_en(' '.join(r.get(k) or '' for k in ('USAGE3', 'USAGE2', 'USAGE1')))
        if c:
            yield fila({'id': 'mtl' + re.sub(r'\W', '', r['ID'])[:20], 'name': title(nom)[:120], 'at': punto(r['LONG'], r['LAT']), 'cat': c, 'addr': limpio(r.get('ADRESSE')), 'town': 'Montréal', 'date': 202505, 'tags': {'wheelchair': 'yes'} if 'niveau du sol' in (r.get('ACCES_MOBILITE_REDUITE') or '') else None}); n['Montréal'] = n.get('Montréal', 0) + 1
    for r in csv.DictReader(io.StringIO(baja(ckan('etablissements-alimentaires')).decode('utf-8-sig', 'replace'))):
        nom = sin_sociedad(limpio(r.get('name')))
        if r.get('statut') != 'Ouvert' or not bueno(nom) or not r.get('longitude'):
            continue
        c = oficio_en(r.get('type'))
        if c:
            yield fila({'id': f"mta{r['business_id']}", 'name': title(nom)[:120], 'at': punto(r['longitude'], r['latitude']), 'cat': c, 'addr': limpio(r.get('address')), 'town': r.get('city'), 'date': HOY}); n['Montréal, alimentación'] = n.get('Montréal, alimentación', 0) + 1
    a = f'{datetime.date.today().year % 100}'
    for r in js(f"https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/business-licences/exports/json?where=status%3D%22Issued%22%20and%20folderyear%3D%22{a}%22%20and%20geo_point_2d%20is%20not%20null&select=licencersn,businessname,businesstradename,businesstype,businesssubtype,house,street,postalcode,geo_point_2d", t=600):
        nom, c = limpio(r.get('businesstradename')) or sin_sociedad(limpio(r.get('businessname'))), oficio_en(f"{r.get('businesssubtype') or ''} {r.get('businesstype') or ''}")
        if c and bueno(nom) and not nom.startswith('('):
            g = r['geo_point_2d']; yield fila({'id': f"van{r['licencersn']}", 'name': nom[:120], 'at': punto(g['lon'], g['lat']), 'cat': c, 'addr': limpio(f"{r.get('house') or ''} {title(r.get('street'))}"), 'town': 'Vancouver', 'pc': r.get('postalcode'), 'date': HOY}); n['Vancouver'] = n.get('Vancouver', 0) + 1
    for r in js('https://data.calgary.ca/resource/vdjc-pybd.json?$limit=50000&homeoccind=N'):
        nom, c, g = limpio(r.get('tradename')), oficio_en(r.get('licencetypes')), (r.get('point') or {}).get('coordinates')
        if c and g and bueno(nom):
            yield fila({'id': f"cal{r['getbusid']}", 'name': title(nom)[:120], 'at': punto(*g), 'cat': c, 'addr': limpio(r.get('address')), 'town': 'Calgary', 'date': HOY}); n['Calgary'] = n.get('Calgary', 0) + 1
    print('Canadá:', n)


# --- Portugal e Irlanda ----------------------------------------------------------------------------------------------------------
def lisboa(out):
    """Farmacias de Lisboa (Câmara Municipal de Lisboa, CC0)."""
    n = 0
    for f in js('https://services.arcgis.com/1dSrzEWVQn5kHHyK/arcgis/rest/services/POISaude/FeatureServer/1/query?outFields=*&where=1%3D1&f=geojson')['features']:
        r = f['properties']
        if r.get('INF_ACTIVO') == 1 and f.get('geometry') and r.get('INF_NOME'):
            yield fila({'id': f"lis{r['OBJECTID']}", 'name': re.sub(r',? (Lda|S\.?A)\.?$', '', limpio(r['INF_NOME'])), 'at': punto(*f['geometry']['coordinates'][:2]), 'cat': 'amenity:pharmacy', 'addr': limpio(r.get('INF_MORADA')), 'town': 'Lisboa', 'phone': re.sub(r'[^\d+]', '', r.get('INF_TELEFONE') or '')[:13], 'date': HOY}); n += 1
    print('Lisboa, farmacias:', n)


def irlanda(out):
    """Qué ver, dónde comer y actividades de Irlanda (Fáilte Ireland, CC BY 4.0, diario)."""
    n = {}
    for i, r in enumerate(csv.DictReader(io.StringIO(baja('https://failteireland.azure-api.net/opendata-api/v2/attractions/csv').decode('utf-8-sig', 'replace')))):
        t, nom = fold(r.get('Tags')), limpio(r.get('Name'))
        c = next((c for rx, c in [('museum', 'tourism:museum'), ('castle', 'historic:castle'), ('gallery', 'tourism:gallery'), ('beach', 'natural:beach'), ('garden', 'leisure:garden'), ('forest park|park', 'leisure:park'), ('golf', 'leisure:golf_course'), ('theatre', 'amenity:theatre'), ('distiller|brewer', 'craft:brewery'), ('zoo|aquarium', 'tourism:zoo'),
                                  ('restaurant', 'amenity:restaurant'), ('cafe', 'amenity:cafe'), (r'\bpub', 'amenity:pub'), ('church|abbey|monastic|cathedral', 'historic:church'), ('historic|heritage|ruins|monument', 'historic:monument'), ('attraction', 'tourism:attraction'), ('shopping', 'shop:yes')] if re.search(rx, t)), None)
        # Un guía o una excursión no están en un sitio
        if not c or re.search('activity operator|walking|tour\\b', t) or not nom or not r.get('Longitude'):
            continue
        ad = [x.strip() for x in (r.get('Address') or '').split(',') if x.strip()]
        yield fila({'id': 'fai' + re.sub(r'\W', '', fold(nom))[:40] + str(i % 97), 'name': nom[:120], 'at': punto(r['Longitude'], r['Latitude']), 'cat': c, 'addr': ', '.join(ad[:-1]) or None, 'town': ad[-1] if ad and not re.match(r'^[A-Z]\d\d? ?\w{4}$|^\w{3} \w{4}$', ad[-1]) else None, 'phone': re.sub(r'^00', '+', re.sub(r'[^\d+]', '', r.get('Telephone') or ''))[:15], 'web': web(r.get('Url')), 'date': HOY})
        n[c] = n.get(c, 0) + 1
    print('Fáilte Ireland:', n)


REGISTROS = {'ES': [cens_cataluna, salut_cataluna, aragon], 'GB': [fsa], 'FR': [sirene], 'MX': [denue], 'US': [snap, nueva_york], 'CA': [canada], 'PT': [lisboa], 'IE': [irlanda]}
