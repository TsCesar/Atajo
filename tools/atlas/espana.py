"""Más registros abiertos de España, para oficiales.py. Los hay que dan la posición y los hay que solo dan la dirección: esos los sitúa después
direcciones.py con el callejero oficial. De cada uno se guarda lo que hay en el cartel; nunca el titular, ni un local que se llame como él.

Castilla y León: comercio, servicios, sanidad, farmacias y centros de enseñanza (Junta, CC BY 4.0). Navarra: guía comercial y restaurantes (Gobierno
de Navarra, IDENA, CC BY 4.0). Zaragoza: restaurantes (Ayuntamiento, CC BY 4.0). Comunitat Valenciana: casas rurales, campings, albergues, áreas de
autocaravanas y agencias (Generalitat, CC BY 4.0). Castellón: restaurantes, casas rurales y turismo activo (Diputación, CC BY). Canarias: bares,
restaurantes y alojamientos (Gobierno de Canarias, su aviso legal: se puede reutilizar citando la fuente)."""
import csv, datetime, io, json, re, struct, zipfile
from oficiales import HOY, JCYL, fold, get, limpio, oficio, tel, title, utm
from registros import OTRAS, baja, bueno, fila, js, punto, web

SIN_NUMERO = re.compile(r'\s*,?\s*(?:s\s*/\s*n|sin numero)\b.*$', re.I)
PERSONA = re.compile(r'^[^,\d]+, [^,\d]+$')
gente = lambda s: ' '.join(sorted(fold(s).split()))
vieja = lambda f, anios=2: not f or (datetime.date.today() - datetime.date.fromisoformat(str(f)[:10])).days > 365 * anios


def jsonl(i):
    for line in get(f'{JCYL}/{i}/exports/jsonl'):
        yield json.loads(line)


def dentro(g, caja=(-7.2, 40, -1.6, 43.4)):
    try:
        p = punto(g['lon'], g['lat'])
    except (KeyError, TypeError, ValueError):
        return None
    return p if caja[0] < p[0] < caja[2] and caja[1] < p[1] < caja[3] else None


CADENA = re.compile(r'supermerc|\bdia\b|mercadona|carrefour|gadis|eroski|froiz|\blupa\b|alimerka|el arbol|\baldi\b|\blidl\b|covir[a]?n|\bspar\b|leclerc|ahorramas|\bbm\b|consum\b|udaco|unide|hiper|simply|alcampo|autoservicio')
# Sector del censo → tipo de sitio; donde caben dos cosas, lo decide el nombre
SECTOR = [('supermercado', lambda n: 'shop:supermarket' if CADENA.search(n) else 'shop:convenience'), ('prendas', lambda n: 'shop:clothes'), ('farmacias y', lambda n: 'shop:optician' if re.search('optic|vision|gafas|audi', n) else 'amenity:pharmacy' if 'farmac' in n else None),
          ('carnicer', lambda n: 'shop:butcher'), ('panader', lambda n: 'shop:bakery'), ('bricolaje', lambda n: 'shop:hardware'), ('fruter', lambda n: 'shop:greengrocer'), ('bazares', lambda n: 'shop:variety_store'), ('muebles', lambda n: 'shop:furniture'),
          ('librer', lambda n: 'shop:toys' if re.search('jugue|toy', n) else 'shop:books'), ('plantas', lambda n: 'shop:florist' if re.search('flor|plant|jardin|vivero|garden', n) else 'shop:pet' if re.search('masc|anim|pet|acuari|zoo|canin', n) else None), ('tabaco', lambda n: 'shop:tobacco'),
          ('combustible', lambda n: 'amenity:fuel' if re.search('estacion|servicio|gasolin|repsol|cepsa|galp|shell|\\bbp\\b|avia|ballenoil|petro|e s ', n) else None), ('repuestos', lambda n: oficio(n) if re.search('taller|neumat|motos', n) else 'shop:car_parts'), ('electrodom', lambda n: 'shop:electronics'),
          ('cosmetic', lambda n: 'shop:chemist'), ('calzado', lambda n: 'shop:shoes'), ('informatica', lambda n: 'shop:mobile_phone' if re.search('movil|phone|telef|movistar|vodafone|orange|yoigo|telecom', n) else 'shop:computer'), ('pescader', lambda n: 'shop:seafood'),
          ('relojer', lambda n: 'shop:jewelry'), ('kiosk', lambda n: 'shop:stationery'), ('deportiv', lambda n: 'shop:sports'), ('segunda mano', lambda n: 'shop:second_hand'), ('estetica', lambda n: 'shop:beauty' if re.search('estetic|belle|laser|unas|nails|depil|spa\\b|micropig', n) else 'shop:hairdresser'),
          ('lavander', lambda n: 'shop:laundry'), ('fotograf', lambda n: 'shop:photo'), ('otros', lambda n: oficio(n))]


def _censo(i, pre, clave):
    n = {}
    for r in jsonl(i):
        nom, sec = limpio(r.get('nombre_comercial')), fold(r.get('sector_comercial'))
        # Un local que solo se llama como su dueño no es un nombre de cartel: es una persona
        if not bueno(nom) or not re.search(r'[a-z]{2}', fold(nom)) or gente(nom) == gente(r.get('titular') or ''):
            continue
        c = next((f(fold(nom)) for k, f in SECTOR if k in sec), None)
        if not c:
            continue
        f = r.get('fecha_ultima_modificacion') or r.get('fecha_modificacion')
        yield fila({'id': pre + re.sub(r'\W', '', str(r.get(clave) or '')), 'name': title(nom)[:120], 'at': dentro(r.get('localizacion') or {}), 'cat': c, 'town': title(r.get('municipio')), 'nuc': title(r.get('poblacion')), 'pc': r.get('c_p'), 'addr': title(limpio(r.get('direccion'))),
                    'phone': tel(r.get('telefono')), 'web': web(r.get('web')), 'date': int(f[:4] + f[5:7]) if f else HOY, 'src': OTRAS, 'conf': 0.35 if vieja(f) else 0.5})
        n[c] = n.get(c, 0) + 1
    print(i + ':', sum(n.values()), sorted(n.items(), key=lambda x: -x[1])[:12])


def jcyl_comercios(out):
    yield from _censo('establecimientos-comerciales', 'jcylc', 'n_reg_act')


def jcyl_servicios(out):
    yield from _censo('servicios-proximidad', 'jcyls', 'nra')


SANIDAD = [('consultorios de atencion primaria', 'amenity:doctors'), ('centros de salud', 'amenity:clinic'), ('hospital', 'amenity:hospital'), ('dental', 'amenity:dentist'), ('establecimiento de optica', 'shop:optician'), ('opticas', 'shop:optician'), ('audioprotesis', 'shop:hearing_aids'),
           ('ortopedia', 'shop:medical_supply'), ('polivalentes', 'amenity:clinic'), ('reconocimiento', 'amenity:clinic'), ('fisioterap', 'amenity:clinic'), ('urgencia', 'amenity:clinic')]


def jcyl_sanidad(out):
    """Consultorios, centros de salud, hospitales, clínicas y ópticas. Las consultas de una sola persona llevan su nombre: esas no se cogen."""
    n = {}
    for r in jsonl('registro-de-centros-sanitarios-de-castilla-y-leon'):
        t, nom, at = fold(r.get('tipo_de_centro')), limpio(r.get('nombre_del_centro')), dentro(r.get('posicion') or {})
        c = next((c for k, c in SANIDAD if k in t), None)
        if not c or not at or not bueno(nom) or 'movil' in t or 'integrados' in t or (gente(nom) == gente(r.get('titularidad') or '') and 'gerencia' not in fold(nom)):
            continue
        nom = re.sub(r'^consultorio (?:local )?(?:de )?(?:atencion primaria )?(?:de |del )?', 'Consultorio de ', nom, flags=re.I) if c == 'amenity:doctors' else nom
        yield fila({'id': 'jcylh' + re.sub(r'\W', '', r.get('no_de_registro') or ''), 'name': re.sub(r'^Consultorio de El ', 'Consultorio de El ', title(nom.upper()) if nom.upper() == nom or c == 'amenity:doctors' else nom)[:120], 'at': at, 'cat': c, 'town': title(r.get('localidad')), 'pc': r.get('codigo_postal'),
                    'addr': title(limpio(re.sub(r'^cl\. ', 'Calle ', r.get('direccion') or '', flags=re.I))), 'phone': tel(r.get('telefono')), 'date': HOY})
        n[c] = n.get(c, 0) + 1
    print('Castilla y León, sanidad:', n)


def jcyl_farmacias(out):
    n = 0
    for r in jsonl('registro-de-establecimientos-farmaceuticos-de-castilla-y-leon'):
        nom = limpio(r.get('nombre_comercial'))
        if not bueno(nom):
            continue
        # De una farmacia consta su titular, que es como se la conoce («Farmacia María López»)
        if PERSONA.match(nom):
            a, b = nom.split(', '); nom = f'{b} {a}'
        yield fila({'id': 'jcylf' + re.sub(r'\W', '', r.get('num_reg') or ''), 'name': (title(nom) if 'farmac' in fold(nom) else 'Farmacia ' + title(nom))[:120], 'cat': 'amenity:pharmacy', 'town': title(r.get('municipio')), 'nuc': title(r.get('localidad')), 'pc': r.get('codigo_postal'), 'phone': tel(r.get('telefono')),
                    'addr': ', '.join(x for x in [title(limpio(r.get('calle'))), str(r.get('numero') or '').strip()] if x), 'date': HOY})
        n += 1
    print('Castilla y León, farmacias:', n)


def jcyl_escuelas(out):
    n = 0
    for r in jsonl('directorio-de-centros-docentes'):
        b, nom = limpio(r.get('denominacion_generica_breve')), limpio(r.get('denominacion_especifica'))
        at = dentro({'lon': r.get('coord_longitud'), 'lat': r.get('coord_latitud')})
        if r.get('situacion') != 'ALTA' or not at or not bueno(nom):
            continue
        c = 'amenity:kindergarten' if re.search(r'EEI|PrEI|infantil', b + ' ' + (r.get('denominacion_generica') or ''), re.I) and 'PRIMARIA' not in (r.get('denominacion_generica') or '').upper() else 'amenity:music_school' if 'sica' in b else 'amenity:language_school' if b == 'EOI' else 'amenity:school'
        yield fila({'id': f"jcyle{r['codigo']}", 'name': f"{b} {title(nom)}"[:120] if re.match(r'^(CEIP|IES|IESO|CEO|CRA|CEE|EEI|CIFP|EOI|CEPA)$', b) else title(nom)[:120], 'at': at, 'cat': c, 'town': title(r.get('municipio')), 'nuc': title(r.get('localidad')), 'pc': str(r.get('c_postal') or '').zfill(5),
                    'addr': ', '.join(x for x in [title(limpio(f"{r.get('via') or ''} {r.get('nombre_de_la_via') or ''}")), str(r.get('numero') or '').strip()] if x), 'phone': tel(str(r.get('telefono') or '')), 'date': HOY})
        n += 1
    print('Castilla y León, enseñanza:', n)


def shp(u):
    """Puntos de un shapefile en un zip: sus campos y su posición (UTM 30)."""
    z = zipfile.ZipFile(io.BytesIO(baja(u))); n = z.namelist(); d = z.read(next(x for x in n if x.lower().endswith('.dbf'))); s = z.read(next(x for x in n if x.lower().endswith('.shp')))
    rows, hl, rl = struct.unpack('<IHH', d[4:12]); campos, o, pts = [], 32, []
    while d[o] != 13:
        campos.append((d[o:o + 11].split(b'\0')[0].decode('latin-1'), d[o + 16])); o += 32
    o = 100
    while o < len(s):
        largo = struct.unpack('>i', s[o + 4:o + 8])[0] * 2; t = struct.unpack('<i', s[o + 8:o + 12])[0]
        # punto (1, 11 y 21) o multipunto (8, 18 y 28): el primero
        pts.append(struct.unpack('<dd', s[o + 12:o + 28]) if t in (1, 11, 21) else struct.unpack('<dd', s[o + 48:o + 64]) if t in (8, 18, 28) else None); o += 8 + largo
    for i in range(rows):
        r, p, x = d[hl + i * rl + 1: hl + (i + 1) * rl], 0, {}
        for k, w in campos:
            b = r[p:p + w]; p += w
            try: x[k] = b.decode('utf-8').strip()
            except UnicodeDecodeError: x[k] = b.decode('latin-1').strip()
        yield x, pts[i] if i < len(pts) else None


def navarra(out):
    n = {}
    for u, nombre, tipo in (('https://idena.navarra.es/descargas/IDEMUN_Sym_GuiaComercial.zip', 'EMPRESA', None), ('https://idena.navarra.es/descargas/DOTACI_Sym_Restaurant.zip', 'RECTUR', 'amenity:restaurant')):
        for i, (r, p) in enumerate(shp(u)):
            nom = limpio(r.get(nombre))
            c = tipo or oficio(r.get('ACTIVIDAD'), r.get('GRUPO'), nom)
            if not p or not bueno(nom) or not c or c == 'office:company':
                continue
            at = utm(p[0], p[1], 30)
            if not (-2.6 < at[0] < -0.6 and 41.8 < at[1] < 43.4):
                continue
            yield fila({'id': f"nav{'r' if tipo else 'c'}{r.get('IDOBJECT') or fold(nom).replace(' ', '')[:18] + str(r.get('CODPOSTAL') or '')}-{i}", 'name': (title(nom) if nom == nom.upper() else nom)[:120], 'at': at, 'cat': c, 'town': r.get('MUNICIPIO') or r.get('POBLACION'), 'pc': r.get('CODPOSTAL') if len(r.get('CODPOSTAL') or '') == 5 else None,
                        'addr': title(limpio(r.get('DIRECCION'))), 'phone': tel(r.get('TELEFONO')), 'web': web(r.get('URL')), 'date': HOY, 'src': OTRAS, 'conf': 0.4})
            n[c] = n.get(c, 0) + 1
    print('Navarra:', n)


def zaragoza(out):
    n = 0
    for r in js('https://www.zaragoza.es/sede/servicio/restaurante.json?rows=3000&srsname=wgs84')['result']:
        nom, g = limpio(r.get('title')), (r.get('geometry') or {}).get('coordinates')
        if not bueno(nom) or not g or not (-1.3 < g[0] < -0.6 and 41.4 < g[1] < 41.9):
            continue
        t = r.get('tel') or {}
        yield fila({'id': f"zgz{r['id']}", 'name': title(re.sub(r'^restaurante\s+(?=\S)', '', nom, flags=re.I) if len(nom) > 14 else nom)[:120], 'at': punto(g[0], g[1]), 'cat': 'amenity:cafe' if re.search('cafeter', fold(nom)) else 'amenity:bar' if re.match(r'bar\b', fold(nom)) else 'amenity:restaurant', 'town': 'Zaragoza', 'pc': r.get('postalCode'),
                    'addr': limpio(r.get('streetAddress')), 'phone': tel(t.get('tel') if isinstance(t, dict) else str(t)), 'web': web(r.get('url')), 'date': HOY, 'src': OTRAS, 'conf': 0.5})
        n += 1
    print('Zaragoza:', n)


GVA = [('tur-gestur-cr', 'tourism:guest_house'), ('tur-gestur-ca', 'tourism:camp_site'), ('tur-gestur-alb', 'tourism:hostel'), ('tur-gestur-ap', 'tourism:caravan_site'), ('tur-gestur-agv', 'shop:travel_agency'), ('tur-gestur-ho', 'tourism:hotel'), ('tur-gestur-hot', 'tourism:hotel'), ('tur-gestur-rest', 'amenity:restaurant')]


def valenciana(out):
    n = {}
    base = 'https://dadesobertes.gva.es/api/3/action/package_show?id='
    for i, c in GVA:
        try:
            u = next(x['url'] for x in js(base + i, n=2)['result']['resources'] if (x.get('format') or '').upper() == 'CSV')
            t = baja(u, n=3).decode('utf-8-sig', 'replace')
        except Exception as e:  # noqa: BLE001
            print('Comunitat Valenciana,', i, 'no está:', str(e)[:80]); continue
        for r in csv.DictReader(io.StringIO(t), delimiter=max(';,\t|', key=t[:4000].count)):
            nom = limpio(r.get('nombre'))
            if not bueno(nom) or (r.get('cod_estado') or 'A') != 'A':
                continue
            st = re.match(r'(\d)e$', r.get('cod_categoria') or '')
            yield fila({'id': 'gva' + re.sub(r'\W', '', r.get('signatura') or ''), 'name': title(nom)[:120], 'cat': c, 'town': title(re.sub(r'/.*', '', r.get('municipio') or '')), 'pc': r.get('cp'), 'addr': title(limpio(r.get('direccion'))), 'phone': tel(re.sub(r'^\+?0*34', '', (r.get('telefono') or '').replace(' ', ''))),
                        'web': web(r.get('web')), 'tags': {'stars': st[1]} if st and c == 'tourism:camp_site' else {}, 'date': HOY})
            n[c] = n.get(c, 0) + 1
    print('Comunitat Valenciana:', n)


def castellon(out):
    n = {}
    for i, c in (('restaurantes', 'amenity:restaurant'), ('casas-rurales', 'tourism:guest_house')):
        for k, r in enumerate(js(f'https://dipcas.opendatasoft.com/api/explore/v2.1/catalog/datasets/{i}/exports/json')):
            nom = limpio(r.get('nombre'))
            if not bueno(nom):
                continue
            yield fila({'id': f"cas{c[8]}{fold(nom).replace(' ', '')[:20]}{r.get('cp') or ''}{k}", 'name': title(nom)[:120], 'cat': c, 'town': r.get('localidad') or r.get('municipio'), 'pc': r.get('cp'), 'phone': tel(str(r.get('telefono') or '')),
                        'addr': ', '.join(x for x in [title(limpio(f"{r.get('tipo_via') or ''} {r.get('via') or ''}")), str(r.get('no') or '').strip()] if x), 'date': HOY})
            n[c] = n.get(c, 0) + 1
    print('Castellón:', n)


CANARIAS = [('f7e177cd-1b8a-448e-a37d-94f53fc8205a/resource/18573636-d975-4a1a-ac77-cfa9d8b56b12/download/establecimientos-de-restauracion-inscritos-en-el-registro-general-turistico-de-canarias.csv', 'comer'),
            ('429db33d-cbce-4920-b1b6-b4dde9e5f90f/resource/87741d75-2ce2-4a45-8131-ad8263257664/download/establecimientos-hoteleros-inscritos-en-el-registro-general-turistico-de-canarias.csv', 'hotel'),
            ('1364104c-b86c-4ab9-8ef5-12fdf399aa01/resource/d98c2617-db26-4d15-8ee4-3b2da1130bd0/download/establecimientos-extrahoteleros-sin-viviendas-vacacionales-inscritos-en-el-registro-general-turi.csv', 'otros')]
ESTRELLAS = {'una': '1', 'dos': '2', 'tres': '3', 'cuatro': '4', 'cinco': '5'}


def canarias(out):
    n = {}
    for u, clase in CANARIAS:
        t = baja('https://datos.canarias.es/catalogos/general/dataset/' + u).decode('utf-8-sig', 'replace')
        for r in csv.DictReader(io.StringIO(t), delimiter=max(';,\t|', key=t[:4000].count)):
            v = lambda *k: next((r[x].strip() for x in k if (r.get(x) or '_U').strip() not in ('', '_U')), '')
            nom, g, tipo = limpio(v('establecimiento_nombre_comercial')), fold(v('establecimiento_grupo')), fold(v('establecimiento_tipologia'))
            m = re.match(r'^(.*), (El|La|Los|Las|L[oa]s?)$', nom, re.I)
            nom = f'{m[2]} {m[1]}' if m else nom
            if not bueno(nom):
                continue
            c = ('amenity:restaurant' if 'restaurant' in g else 'amenity:cafe' if re.search('cafeter|heladeria|churrer', fold(nom)) else 'amenity:bar') if clase == 'comer' else 'tourism:hotel' if clase == 'hotel' else 'tourism:guest_house' if re.search('rural|casa emblem|pension', tipo) else 'tourism:apartment'
            at = dentro({'lon': v('longitud') or None, 'lat': v('latitud') or None}, (-18.4, 27.4, -13.2, 29.6))
            st = next((s for k, s in ESTRELLAS.items() if fold(v('establecimiento_clasificacion')).startswith(k + ' estrella')), None)
            yield fila({'id': 'can' + re.sub(r'\W', '', v('establecimiento_id')), 'name': title(nom)[:120], 'at': at, 'cat': c, 'town': title(v('direccion_municipio', 'direccion_municipio_nombre')), 'nuc': title(v('direccion_localidad', 'direccion_localidad_nombre')), 'pc': v('direccion_codigo_postal'),
                        'addr': re.sub(r'\b0+(\d)', r'\1', limpio(v('direccion'))).strip(' ,'), 'tags': {'stars': st} if st and clase == 'hotel' else {}, 'date': HOY, 'src': OTRAS, 'conf': 0.5})
            n[c] = n.get(c, 0) + 1
    print('Canarias:', n)


ESPANA = [jcyl_comercios, jcyl_servicios, jcyl_sanidad, jcyl_farmacias, jcyl_escuelas, navarra, zaragoza, valenciana, castellon, canarias]
