#!/usr/bin/env python3
"""Registros oficiales con licencia abierta → lugares en el formato del paquete (JSON por líneas).

Uso: oficiales.py <carpeta> <CC>   →  <carpeta>/of-<CC>.ndjson
España: Registro de Turismo y monumentos de Castilla y León (datos abiertos de la Junta, CC BY 4.0) y
equipamientos de Cataluña (Generalitat, CC BY 4.0). Un registro sin coordenadas sirve para confirmar un
sitio que ya se conoce por otra fuente; nunca se le inventa una posición.
"""
import json, os, re, sys, urllib.request

UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=300)
JCYL = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets'
SMALL = {'de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a', 'al', 'i', 'd', 'l', 'da', 'do', 'das', 'dos'}


def title(s):
    s = re.sub(r'\s+', ' ', (s or '').strip())
    if not s or s != s.upper():
        return s
    w = s.lower().split(' ')
    return ' '.join(x if i and x in SMALL else x[:1].upper() + x[1:] for i, x in enumerate(w))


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
        p = {'id': 'jcyl' + re.sub(r'\W', '', r.get('n_registro') or ''), 'name': title(r['nombre']), 'cat': cat, 'addr': title(r.get('direccion')), 'town': title(r.get('municipio')), 'pc': r.get('c_postal'),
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


SOURCES = {'ES': [jcyl, catalunya]}
if __name__ == '__main__':
    out, cc = sys.argv[1], sys.argv[2].upper()
    os.makedirs(out, exist_ok=True)
    with open(f'{out}/of-{cc}.ndjson', 'w', encoding='utf-8') as f:
        for s in SOURCES.get(cc, []):
            try:
                for p in s(out):
                    f.write(json.dumps(p, ensure_ascii=False) + '\n')
            except Exception as e:  # noqa: BLE001
                print(s.__name__, 'no disponible:', str(e)[:200], file=sys.stderr)
