#!/usr/bin/env python3
"""Registros oficiales con licencia abierta → lugares en el formato del paquete (JSON por líneas).

Uso: oficiales.py <carpeta> <CC>   →  <carpeta>/of-<CC>.ndjson
España: Registro de Turismo y monumentos de Castilla y León (Junta, CC BY 4.0), equipamientos de Cataluña
(Generalitat, CC BY 4.0), censo de locales de Madrid (Ayuntamiento, CC BY 4.0, diario), censo comercial de Barcelona
(Ayuntamiento, CC BY 4.0), restaurantes y alojamientos de Euskadi (Gobierno Vasco, CC BY 4.0) y Registro de Turismo de
Andalucía (Junta, CC BY 4.0). Un registro sin coordenadas sirve para confirmar un sitio que ya se conoce por otra
fuente; nunca se le inventa una posición. Un local que el censo da por cerrado sale como prueba de cierre («ghost»).
"""
import csv, datetime, html, io, json, math, os, re, shutil, subprocess, sys, time, unicodedata, urllib.request

UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=300)
JCYL = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
SMALL = {'de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a', 'al', 'i', 'd', 'l', 'da', 'do', 'das', 'dos'}


def title(s):
    s = re.sub(r'\s+', ' ', (s or '').strip())
    if not s or s != s.upper():
        return s
    w = s.lower().split(' ')
    t = ' '.join(x if i and x in SMALL else x[:1].upper() + x[1:] for i, x in enumerate(w))
    # «L'Euro-Marché», «D'Angelo», «(El Patio)»; pero «Mario's»
    return re.sub(r"((?:^|[\s(-])[LlDd]['’]|[-(/&.])([^\W\d_])", lambda m: m[1] + m[2].upper(), t)


def tel(*xs):
    for x in xs:
        d = re.sub(r'\D', '', x or '')
        if len(d) >= 9:
            return '+34' + d[-9:]
    return None


JCYL_KIND = {'Bares': 'amenity:bar', 'Restaurantes': 'amenity:restaurant', 'Cafeterías': 'amenity:cafe', 'Alojamientos Hoteleros': 'tourism:hotel', 'Alojam. Turismo Rural': 'tourism:guest_house',
             'Albergues': 'tourism:hostel', 'Apartamentos Turísticos': 'tourism:apartment', 'Campings': 'tourism:camp_site', 'Agencias de Viajes': 'shop:travel_agency', 'Turismo Activo': 'leisure:sports_centre', 'Salones de banquetes': 'amenity:events_venue'}
MON = [('iglesia|ermita|santuario|catedral|colegiata|monasterio|convento|sinagoga', 'historic:church'), ('castillo|muralla|torre|fortaleza', 'historic:castle'), ('museo', 'tourism:museum'), ('arqueol|yacimiento|castro', 'historic:archaeological_site')]


def jcyl(out):
    n = {}
    for line in get(f'{JCYL}/registro-de-turismo-de-castilla-y-leon/exports/jsonl'):
        r = json.loads(line)
        cat = JCYL_KIND.get(r.get('establecimiento'))
        if not cat or not r.get('nombre'):
            continue
        x, y = r.get('gps_longitud'), r.get('gps_latitud')
        try:
            at = [round(float(str(x).replace(',', '.')), 5), round(float(str(y).replace(',', '.')), 5)]
        except ValueError:
            at = None
        if at and not (-7.2 < at[0] < -1.6 and 40 < at[1] < 43.4):
            at = None
        p = {'id': 'jcyl' + re.sub(r'\W', '', r.get('n_registro') or ''), 'name': title(r['nombre']), 'cat': cat, 'addr': title(r.get('direccion')), 'town': title(r.get('municipio')), 'nuc': title(r.get('nucleo') or r.get('localidad')), 'pc': r.get('c_postal'),
             'phone': tel(r.get('telefono_1'), r.get('telefono_2')), 'web': re.sub(r'^https?://', '', (r.get('web') or '').strip()).rstrip('/') or None, 'tags': {}}
        if str(r.get('accesible_a_personas_con_discapacidad') or '').lower().startswith('s'):
            p['tags']['wheelchair'] = 'yes'
        st = re.match(r'(\d) ?Estrella', r.get('categoria') or '')
        if st:
            p['tags']['stars'] = st[1]
        if at:
            p['at'] = at
        yield {k: v for k, v in p.items() if v}
        n[cat] = n.get(cat, 0) + 1
    m = 0
    for line in get(f'{JCYL}/relacion-monumentos/exports/jsonl'):
        r = json.loads(line)
        g = r.get('pto_geolocalizado') or {}
        if not r.get('nombre') or not g.get('lon'):
            continue
        t = f"{r.get('nombre')} {r.get('tipomonumento')} {' '.join(r.get('tipoconstruccion') or [])}".lower()
        cat = next((c for rx, c in MON if re.search(rx, t)), 'historic:monument')
        d = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', r.get('descripcion') or '')).strip()
        tags = {'description': d[:600]} if d else {}
        if r.get('identificadorbieninterescultural'):
            tags['ref:bic'] = str(r['identificadorbieninterescultural'])
        if r.get('periodohistorico'):
            tags['periodo'] = ', '.join(r['periodohistorico'])
        yield {'id': f"jcylm{r['identificador']}", 'name': r['nombre'].strip(), 'at': [round(g['lon'], 5), round(g['lat'], 5)], 'cat': cat, 'town': r.get('poblacion_municipio'), 'tags': tags}
        m += 1
    print('Castilla y León:', n, 'monumentos', m)


CAT_KIND = [('Oficines de turisme', 'tourism:information'), ('Museus', 'tourism:museum'), ('Biblioteques', 'amenity:library'), ('Farmàcies', 'amenity:pharmacy'), ('Hospitals', 'amenity:hospital'), ('CAP|Centres d.atenció primària', 'amenity:clinic'), ('Ajuntaments', 'amenity:townhall'),
            ('Mossos|Policia', 'amenity:police'), ('Bombers', 'amenity:fire_station'), ('Teatres', 'amenity:theatre'), ('Cinemes', 'amenity:cinema'), ('Mercats', 'amenity:marketplace'), ('Piscines|Esports|esportives', 'leisure:sports_centre'), ('Monuments|Castells|Patrimoni', 'historic:monument')]


def catalunya(out):
    n, off = 0, 0
    while True:
        l = json.load(get(f'https://analisi.transparenciacatalunya.cat/resource/8gmd-gz7i.json?$limit=20000&$offset={off}&$order=idequipament'))
        for r in l:
            cat = next((c for rx, c in CAT_KIND if re.search(rx, r.get('categoria') or '')), None)
            if not cat or not r.get('longitud'):
                continue
            addr = ', '.join(x for x in [r.get('via'), r.get('num')] if x)
            yield {k: v for k, v in {'id': f"gencat{r['idequipament']}", 'name': (r.get('nom') or r.get('alies') or '')[:120], 'at': [round(float(r['longitud']), 5), round(float(r['latitud']), 5)], 'cat': cat, 'addr': addr, 'town': r.get('poblacio'), 'pc': (r.get('cpostal') or '').zfill(5), 'phone': tel(r.get('telefon1'), r.get('telefon2'))}.items() if v}
            n += 1
        off += len(l)
        if len(l) < 20000:
            break
    print('Cataluña:', n)


HOY = int(datetime.date.today().strftime('%Y%m'))
fold = lambda t: ''.join(c for c in unicodedata.normalize('NFD', (t or '').lower()) if unicodedata.category(c) != 'Mn')
limpio = lambda t: re.sub(r'\s+', ' ', html.unescape(t or '')).strip(' .-,')
# Rótulos que no son un nombre
NADA = re.compile(r"^(sin (rotulo|actividad|nombre|identificar|datos)|rotulo no|local( |$)|vacio|desconocid|no consta|s/?r$|s/?n$|n/?c$|\W*$|\d+$|portal|trastero|garaje$|almacen$|oficinas?$|nave( |$)|en obras|cerrado|disponible|se (vende|alquila|traspasa)|bajo( |$)|x+$|none$|sn$)")


def utm(e, n, huso=30):
    """ETRS89 / UTM → longitud y latitud (Karney abreviado: error menor de un metro)."""
    k0, a, f = 0.9996, 6378137.0, 1 / 298.257222101
    e2 = f * (2 - f); e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2)); x = e - 500000; mu = n / k0 / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256))
    p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * math.sin(4 * mu) + (151 * e1 ** 3 / 96) * math.sin(6 * mu)
    ep = e2 / (1 - e2); c = ep * math.cos(p) ** 2; t = math.tan(p) ** 2; n1 = a / math.sqrt(1 - e2 * math.sin(p) ** 2); r = a * (1 - e2) / (1 - e2 * math.sin(p) ** 2) ** 1.5; d = x / (n1 * k0)
    lat = p - (n1 * math.tan(p) / r) * (d * d / 2 - (5 + 3 * t + 10 * c - 4 * c * c - 9 * ep) * d ** 4 / 24); lon = (d - (1 + 2 * t + c) * d ** 3 / 6) / math.cos(p)
    return [round(math.degrees(lon) + huso * 6 - 183, 5), round(math.degrees(lat), 5)]


# Epígrafe de actividad (castellano o catalán, sin tildes) → tipo de sitio
OFICIO = [(re.compile(rx), c) for rx, c in [
    (r'farmaci', 'amenity:pharmacy'), (r'odontolog|dental|dentist', 'amenity:dentist'), (r'veterinar', 'amenity:veterinary'), (r'optic|gafas|ulleres|audifon', 'shop:optician'), (r'peluquer|perruquer|barber', 'shop:hairdresser'),
    (r'estetic|belleza|bellesa|depilac|unas|bronceado|masaj', 'shop:beauty'), (r'restaurant', 'amenity:restaurant'), (r'cafeteria|salon de te|chocolat|churrer|xurrer', 'amenity:cafe'), (r'comida rapida|hamburgues|pizz|para llevar|menjar per emportar|freidur', 'amenity:fast_food'),
    (r'helad|gelat', 'amenity:ice_cream'), (r'(^|\W)bars?(\W|$)|taberna|cervec|bodega|coctel|discotec|sala de fiestas|pub', 'amenity:bar'), (r'fruta|verdura|fruit', 'shop:greengrocer'), (r'carnicer|carniss|charcut|xarcut|casquer|polleri|avicol', 'shop:butcher'),
    (r'pescad|peix|marisc', 'shop:seafood'), (r'\bpan\b|panader|pasteler|pastisser|forn|fleca|boller', 'shop:bakery'), (r'supermer|autoservici|hipermer', 'shop:supermarket'), (r'alimenta|ultramarin|queviures|herbolar|herborist|diet', 'shop:convenience'),
    (r'zapat|calzado|calcat|sabater', 'shop:shoes'), (r'prendas de vestir|vestir|moda|lencer|llencer|merceri|textil|confecc', 'shop:clothes'), (r'joyer|joier|relojer|rellotger|bisuter', 'shop:jewelry'), (r'ferreter', 'shop:hardware'), (r'librer|llibre|libros', 'shop:books'),
    (r'papeler|prensa|premsa|quiosc|copister|reprograf', 'shop:stationery'), (r'tabac|estanco', 'shop:tobacco'), (r'loter|apuest', 'shop:lottery'), (r'mueble|moble|colchon|matalass|cocinas', 'shop:furniture'), (r'telefon|movil', 'shop:mobile_phone'), (r'informatic|ordenador|ordinador', 'shop:computer'),
    (r'electrodomes|electronic|iluminac', 'shop:electronics'), (r'floris|flores|flors|plantas', 'shop:florist'), (r'juguet|joguin', 'shop:toys'), (r'drogueri|perfum|cosmetic', 'shop:chemist'), (r'bazar|basar|regal|souvenir', 'shop:gift'), (r'bicicle', 'shop:bicycle'),
    (r'taller|reparacion de vehiculos|reparacio de vehicles|mecanic|neumatic|pneumatic', 'shop:car_repair'), (r'concesionari|venta de (vehiculos|automoviles)|motos|motocicl', 'shop:car'), (r'lavander|tintorer|bugader', 'shop:laundry'), (r'viaj|viatg', 'shop:travel_agency'), (r'animal|mascot', 'shop:pet'),
    (r'gimnas|fitness|deportiv|esport', 'leisure:fitness_centre'), (r'hotel|hostal|pension|pensio|alojam|allotjament', 'tourism:hotel'), (r'garaj|aparcam|parking', 'amenity:parking'), (r'gasoliner|benziner|combustible', 'amenity:fuel'),
    (r'banc(o|a|s)?(\W|$)|intermediacion monetaria|caja de ahorro|caixa', 'amenity:bank'), (r'clinic|medic|sanitar|fisioter|podolog|psicolog|consult', 'amenity:clinic'), (r'infantil|guarder|bressol', 'amenity:kindergarten'), (r'escuela|escola|colegio|instituto|ensenan|educac|academi|autoescuel|idiomas', 'amenity:school'),
    (r'inmobiliar|immobiliar', 'office:estate_agent'), (r'segur', 'office:insurance'), (r'abogad|advocat|juridic|notari', 'office:lawyer'), (r'museo|museu', 'tourism:museum'), (r'galeri(a|es) d.?.?art|\bart\b', 'tourism:gallery'), (r'teatr', 'amenity:theatre'), (r'\bcine(s|ma|mes)?\b', 'amenity:cinema'), (r'iglesia|esglesia|culto|religios', 'amenity:place_of_worship'),
    (r'comerc|venta|detall|minorista|equipament', 'shop:yes'), (r'oficin|empres|servici|servei|profesional|gestor|asesor', 'office:company')]]


def oficio(*textos):
    for t in textos:
        t = fold(t)
        c = next((c for rx, c in OFICIO if t and rx.search(t)), None)
        if c:
            return c
    return None


def madrid(out):
    p = json.load(get('https://datos.madrid.es/api/3/action/package_show?id=200085-0-censo-locales'))['result']
    loc, act = None, {}
    for r in p['resources']:
        if r['format'].upper() != 'CSV':
            continue
        b = get(r['url']).read()
        t = b.decode('utf-8-sig', 'replace')
        if t.count('\ufffd') > 50:
            t = b.decode('latin1')
        d = csv.DictReader(io.StringIO(t), delimiter=';')
        c = d.fieldnames or []
        if 'desc_epigrafe' in c and 'id_local' in c:
            for x in d:
                act.setdefault(x['id_local'], x.get('desc_epigrafe') or '')
        elif 'rotulo' in c and 'coordenada_x_local' in c and not any('terraza' in y or 'licencia' in y for y in c):
            loc = list(d)
    n = {'abierto': 0, 'cerrado': 0}
    seen = set()
    for r in loc or []:
        name, sit, i = limpio(r.get('rotulo')), fold(r.get('desc_situacion_local')).strip(), r.get('id_local')
        if i in seen or sit not in n:
            continue
        seen.add(i)
        try:
            e, m = (float((r.get(k) or '0').replace(',', '.')) for k in ('coordenada_x_local', 'coordenada_y_local'))
        except ValueError:
            continue
        if e < 4e5 or m < 4.4e6 or not name or NADA.search(fold(name)):
            continue
        at = utm(e, m)
        n[sit] += 1
        if sit == 'cerrado':
            yield {'ghost': True, 'name': title(name), 'at': at, 'date': HOY}
            continue
        via = title(' '.join(x for x in [limpio(r.get('clase_vial_acceso') or r.get('clase_vial_edificio')), limpio(r.get('desc_vial_acceso') or r.get('desc_vial_edificio'))] if x))
        num = re.sub(r'\D.*$', '', (r.get('num_acceso') or r.get('num_edificio') or '').strip()).lstrip('0')
        yield {k: v for k, v in {'id': f'mad{i}', 'name': title(name)[:120], 'at': at, 'cat': oficio(act.get(i), name) or 'shop:yes', 'addr': ', '.join(x for x in [via, num] if x), 'town': 'Madrid', 'pc': limpio(r.get('cod_postal'))[:5] or None, 'date': HOY, 'tags': {}}.items() if v}
    print('Madrid, censo de locales:', n, 'con actividad', len(act))


def barcelona(out):
    n, off = 0, 0
    while True:
        for t in range(6):
            try:
                l = json.load(get(f'https://opendata-ajuntament.barcelona.cat/data/api/3/action/datastore_search?resource_id=38babeec-5c47-43d3-84e7-b13a4b89004f&limit=32000&offset={off}'))['result']['records']
                break
            except Exception:  # noqa: BLE001  (corta si se le pregunta muy seguido)
                time.sleep(20 * (t + 1))
        else:
            raise RuntimeError('no responde')
        for r in l:
            name = limpio(str(r.get('Nom_Local') or ''))
            if not r.get('Longitud') or not name or NADA.search(fold(name)) or not re.search('activ|actiu', fold(str(r.get('Nom_Principal_Activitat') or 'actiu'))):
                continue
            yield {k: v for k, v in {'id': f"bcn{r.get('ID_Global') or r.get('_id')}", 'name': title(name)[:120], 'at': [round(float(r['Longitud']), 5), round(float(r['Latitud']), 5)], 'cat': oficio(r.get('Nom_Activitat'), r.get('Nom_Grup_Activitat'), name) or 'shop:yes',
                                     'addr': ', '.join(x for x in [title(limpio(str(r.get('Nom_Via') or ''))), re.sub(r'\.0$', '', str(r.get('Num_Policia_Inicial') or r.get('Numero_Policia_Inicial') or ''))] if x), 'town': 'Barcelona', 'date': 202406, 'tags': {}}.items() if v}
            n += 1
        off += len(l)
        if len(l) < 32000:
            break
        time.sleep(8)
    print('Barcelona, censo comercial de 2024:', n)


def euskadi(out):
    n = {}
    for u, cat in (('restaurantes_sidrerias_bodegas/opendata/restaurantes.json', 'amenity:restaurant'), ('hoteles_de_euskadi/opendata/alojamientos.json', 'tourism:hotel')):
        s = get('https://opendata.euskadi.eus/contenidos/ds_recursos_turisticos/' + u).read().decode('utf-8', 'replace').strip()
        for i, r in enumerate(json.loads(s[s.index('['):s.rindex(']') + 1])):
            try:
                at = [round(float(r['lonwgs84']), 5), round(float(r['latwgs84']), 5)]
            except (KeyError, TypeError, ValueError):
                continue
            if not (-3.6 < at[0] < -1.6 and 42.4 < at[1] < 43.6) or not r.get('documentName'):
                continue
            t = fold(f"{r.get('restorationType') or ''} {r.get('lodgingType') or ''} {r.get('templateType') or ''}")
            c = 'tourism:camp_site' if 'camping' in t else 'tourism:hostel' if 'albergue' in t else 'tourism:guest_house' if 'agroturismo' in t or 'rural' in t else 'tourism:apartment' if 'apartament' in t else cat
            yield {k: v for k, v in {'id': f"eus{cat[0]}{r.get('signatura') or i}", 'name': limpio(r['documentName'])[:120], 'at': at, 'cat': c, 'addr': limpio(r.get('address')) or None, 'town': limpio(r.get('municipality')) or None, 'pc': limpio(r.get('postalCode'))[:5] or None,
                                     'phone': tel(r.get('phone')), 'web': re.sub(r'^https?://', '', (r.get('web') or '').strip()).rstrip('/')[:120] or None, 'date': HOY, 'tags': {}}.items() if v}
            n[c] = n.get(c, 0) + 1
    print('Euskadi:', n)


def andalucia(out):
    """Registro de Turismo de Andalucía. Sin las viviendas turísticas: son más de cien mil pisos particulares."""
    d = json.load(get('https://datos.juntadeandalucia.es/api/v0/openrta/all?format=json'))
    l = d if isinstance(d, list) else next((v for v in d.values() if isinstance(v, list)), [])
    n = {}
    for r in l:
        t = fold(f"{r.get('group') or ''} {r.get('objects_type_id') or r.get('object_type') or ''}")
        if 'vivienda' in t or not limpio(r.get('name')):
            continue
        c = 'tourism:camp_site' if 'camp' in t else 'tourism:hostel' if 'albergue' in t else 'tourism:guest_house' if re.search('rural|pension|hostal', t) else 'tourism:apartment' if 'apartament' in t else 'tourism:hotel' if 'hotel' in t else 'amenity:restaurant' if 'restaur' in t else 'amenity:cafe' if 'cafeter' in t else 'shop:travel_agency' if 'agencia' in t else 'leisure:sports_centre' if 'activo' in t else 'tourism:information' if 'oficina' in t else None
        if not c:
            continue
        try:
            at = utm(float(r['coord_x']), float(r['coord_y'])) if str(r.get('srid') or '25830') == '25830' else None
        except (KeyError, TypeError, ValueError):
            at = None
        if at and not (-7.6 < at[0] < -1.6 and 35.9 < at[1] < 38.8):
            at = None
        tags = {}
        st = re.match(r'(\d) ?Estrella', str(r.get('categories') or ''))
        if st:
            tags['stars'] = st[1]
        yield {k: v for k, v in {'id': 'rta' + re.sub(r'\W', '', str(r.get('registration_code') or r.get('id'))), 'name': title(limpio(r['name']))[:120], 'at': at, 'cat': c, 'addr': title(limpio(r.get('establishment_address')))[:100] or None, 'town': title(limpio(str(r.get('municipalities') or ''))) or None,
                                 'pc': limpio(str(r.get('postal_code') or ''))[:5] or None, 'phone': tel(str(r.get('phone') or ''), str(r.get('mobile') or '')), 'web': re.sub(r'^https?://', '', str(r.get('url') or '').strip()).rstrip('/')[:120] or None, 'date': HOY, 'tags': tags}.items() if v}
        n[c] = n.get(c, 0) + 1
    print('Andalucía:', n)


MESES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
DIAS = {'lunes': 'Mo', 'martes': 'Tu', 'miercoles': 'We', 'jueves': 'Th', 'viernes': 'Fr', 'sabado': 'Sa', 'sabados': 'Sa', 'domingo': 'Su', 'domingos': 'Su', 'festivo': 'PH', 'festivos': 'PH'}


def horario_jcyl(h):
    """«<li>Del 01/09 al 19/07 - De Viernes a Domingo y Festivos - De 11:00 a 14:00 y de 16:00 a 19:00</li>» → formato de
    OpenStreetMap. Si alguna línea no se entiende, nada: medio horario es peor que ninguno."""
    out = []
    for li in re.findall(r'<li>(.*?)</li>', h or '', re.S):
        t = fold(html.unescape(re.sub(r'<[^>]+>', ' ', li)))
        p = [x.strip() for x in re.split(r'\s+-\s+', t) if x.strip()]
        fechas = ''
        if p and (m := re.fullmatch(r'del (\d\d)/(\d\d) al (\d\d)/(\d\d)', p[0])):
            a, b, c, d = map(int, m.groups())
            if not (1 <= b <= 12 and 1 <= d <= 12 and 1 <= a <= 31 and 1 <= c <= 31):
                return None
            fechas = '' if (a, b, c, d) == (1, 1, 31, 12) else f'{MESES[b - 1]} {a:02d}-{MESES[d - 1]} {c:02d}: '
            p = p[1:]
        if len(p) != 2:
            return None
        dias = []
        for x in re.split(r'\s*,\s*|\s+y\s+', re.sub(r'^de (?!.* a )', '', p[0])):
            r = re.fullmatch(r'(?:de )?(\w+) a (\w+)', x)
            if r and r[1] in DIAS and r[2] in DIAS:
                dias.append(f'{DIAS[r[1]]}-{DIAS[r[2]]}')
            elif x in DIAS:
                dias.append(DIAS[x])
            else:
                return None
        horas = re.findall(r'de (\d\d?:\d\d) a (\d\d?:\d\d)', p[1])
        if not horas or re.sub(r'de \d\d?:\d\d a \d\d?:\d\d|\s|y|,', '', p[1]):
            return None
        out.append(f"{fechas}{','.join(dias)} " + ','.join(f'{a.zfill(5)}-{b.zfill(5)}' for a, b in horas))
    return '; '.join(out) or None


def jcyl_museos(out):
    """Museos y centros de interpretación de Castilla y León, con su horario oficial."""
    n = m = 0
    for line in get(f'{JCYL}/museos/exports/jsonl'):
        r = json.loads(line)
        g, name = r.get('posicion') or {}, limpio(r.get('nombre_entidad'))
        if isinstance(g, str) and re.match(r'-?\d+\.\d+, ?-?\d+\.\d+$', g):
            g = dict(zip(('lat', 'lon'), map(float, g.split(','))))
        if not name or not isinstance(g, dict) or not g.get('lon'):
            continue
        h = horario_jcyl(r.get('horario_de_apertura'))
        yield {k: v for k, v in {'id': 'jcylu' + re.sub(r'\W', '', str(r.get('identificador'))), 'name': name[:120], 'at': [round(float(g['lon']), 5), round(float(g['lat']), 5)], 'cat': 'tourism:museum', 'hours': h, 'date': HOY, 'tags': {}}.items() if v}
        n += 1; m += bool(h)
    print('Castilla y León, museos:', n, 'con horario', m)


SOURCES = {'ES': [jcyl, jcyl_museos, catalunya, madrid, barcelona, euskadi, andalucia]}
AQUI = os.path.dirname(os.path.abspath(__file__))


def guardado(cmd, nombre, fichero, x, reglas=0):
    """Registro ya leído en la Release «fuentes» (guardado.sh). Fuera de Actions no hay nada guardado."""
    return bool(os.environ.get('GH_TOKEN')) and subprocess.run([f'{AQUI}/guardado.sh', cmd, nombre, fichero, str(x), str(reglas)]).returncode == 0


# Sube cuando de un registro se lee algo que antes no: lo guardado con las reglas de antes no lo tiene. 2 en jcyl: el pueblo, además del municipio
# (con lo guardado de la RC4, 2.000 bares y casas rurales salían en el centro de su ayuntamiento)
REGLAS_DE = {'jcyl': 2}


# Los que se publican una vez al mes o al semestre no se vuelven a bajar cada semana
DIAS_DE = {'sirene': 27, 'denue': 60, 'aragon': 25, 'los_angeles': 27, 'canarias': 25, 'jcyl_escuelas': 60, 'jcyl_sanidad': 25, 'navarra': 60, 'castellon': 60}


def leer(s, cc, f, out):
    """Un registro: el guardado si es de esta semana; si no, el de origen; y si no contesta, el último que dio."""
    n = f'of-{cc.lower()}-{s.__name__}'
    reglas = REGLAS_DE.get(s.__name__, 0)
    if guardado('baja', n, f, DIAS_DE.get(s.__name__, 6), reglas):
        return
    try:
        with open(f, 'w', encoding='utf-8') as g:
            k = 0
            for p in s(out):
                g.write(json.dumps(p, ensure_ascii=False) + '\n'); k += 1
        if not k:
            raise RuntimeError('ha venido vacío')
        guardado('sube', n, f, datetime.date.today().isoformat(), reglas)
    except Exception as e:  # noqa: BLE001
        print(s.__name__, 'no disponible:', str(e)[:200], file=sys.stderr)
        if not guardado('baja', n, f, 200):
            open(f, 'w').close()


if __name__ == '__main__':
    out, cc = sys.argv[1], sys.argv[2].upper()
    os.makedirs(out, exist_ok=True)
    sys.path.insert(0, AQUI)
    from ciudades import MAS
    from registros import REGISTROS
    from espana import ESPANA
    with open(f'{out}/of-{cc}.ndjson', 'w', encoding='utf-8') as f:
        for s in SOURCES.get(cc, []) + REGISTROS.get(cc, []) + MAS.get(cc, []) + (ESPANA if cc == 'ES' else []):
            leer(s, cc, f'{out}/{s.__name__}.ndjson', out)
            with open(f'{out}/{s.__name__}.ndjson', encoding='utf-8') as g:
                shutil.copyfileobj(g, f)
