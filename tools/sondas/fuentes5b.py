#!/usr/bin/env python3
"""RC5, §7.2, segunda vuelta: campos, número de filas y posición de los registros públicos que han contestado con licencia abierta."""
import collections, concurrent.futures as cf, csv, io, json, re, sys, urllib.parse, urllib.request, zipfile
UA = {'User-Agent': 'Atajo-sondas/5.0 (+https://github.com/TsCesar/Atajo)', 'Accept': '*/*'}
q = lambda u: urllib.parse.quote(u, safe=':/?&=%$,()\'*+;@!~[]#')
def get(u, t=150): return urllib.request.urlopen(urllib.request.Request(q(u), headers=UA), timeout=t).read()
corto = lambda v, n=60: re.sub(r'\s+', ' ', json.dumps(v, ensure_ascii=False) if isinstance(v, (dict, list)) else str(v))[:n]
fila = lambda r: ' · '.join(f'{k}={corto(v)}' for k, v in r.items() if v not in (None, '', []))[:1100]
def texto(b):
    for c in ('utf-8-sig', 'cp1252'):
        try: return b.decode(c)
        except UnicodeDecodeError: pass
    return b.decode('latin-1')
def tabla(b):
    s = texto(b); d = max(';,\t|', key=lambda c: s[:4000].count(c)); l = list(csv.DictReader(io.StringIO(s), delimiter=d))
    return l
def filas(l, k=None):
    o = f'filas {len(l)}\n    ' + '\n    '.join(fila(x) for x in l[:2])
    if k: o += f'\n    {k}: ' + ', '.join(f'{a} {n}' for a, n in collections.Counter(str(x.get(k)) for x in l).most_common(45))
    return o
def geo(b):
    j = json.loads(texto(b)); l = [{**(f.get('properties') or {}), 'geom': (f.get('geometry') or {}).get('coordinates')} for f in j['features']]
    return l
J = 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets/{}/exports/jsonl'
def jc(i, k=None): return filas([json.loads(x) for x in get(J.format(i)).splitlines()], k)
def rss(u):
    s = texto(get(u)); l = re.findall(r'<item>(.*?)</item>', s, re.S)
    return f'filas {len(l)}\n    ' + '\n    '.join(corto(x, 900) for x in l[:2])
def xunta(n):
    return rss(f'https://abertos.xunta.gal/catalogo/cultura-ocio-deporte/-/dataset/{n}/acceso-aos-datos.georss')
def shp(u):
    z = zipfile.ZipFile(io.BytesIO(get(u))); n = z.namelist(); d = next(x for x in n if x.lower().endswith('.dbf')); b = z.read(d)
    import struct
    rows, hl, rl = struct.unpack('<IHH', b[4:12]); f, o = [], 32
    while b[o] != 13: f.append((b[o:o + 11].split(b'\0')[0].decode('latin-1'), b[o + 16])); o += 32
    out = []
    for i in range(rows):
        r = b[hl + i * rl + 1: hl + (i + 1) * rl]; p, x = 0, {}
        for k, w in f: x[k] = r[p:p + w].decode('utf-8', 'replace').strip(); p += w
        out.append(x)
    return n, out
def shpf(u, k=None): n, l = shp(u); return f'{n[:6]} ' + filas(l, k)
def ckan(base, i):
    r = json.loads(get(f'{base}/api/3/action/package_show?id={i}'))['result']; return corto(r.get('license_id') or r.get('license_title')) + ' | ' + ' ; '.join(f"{x.get('format')}={x.get('url')}" for x in r['resources'])[:900]
def busca(base, t, n=40):
    r = json.loads(get(f'{base}/api/3/action/package_search?q={urllib.parse.quote(t)}&rows={n}'))['result']
    return f"{r['count']}\n" + '\n'.join(f"    {p['name'][:80]} | {corto(p.get('title'), 80)} | {corto(p.get('license_id'), 20)} | {','.join(sorted({str(x.get('format')) for x in p['resources']}))}" for p in r['results'])
P = [
  ('JCyL comercios', lambda: jc('establecimientos-comerciales', 'sector_comercial')),
  ('JCyL servicios de proximidad', lambda: jc('servicios-proximidad', 'sector_comercial')),
  ('JCyL centros sanitarios', lambda: jc('registro-de-centros-sanitarios-de-castilla-y-leon', 'tipo_de_centro')),
  ('JCyL farmacias', lambda: jc('registro-de-establecimientos-farmaceuticos-de-castilla-y-leon')),
  ('JCyL centros docentes', lambda: jc('directorio-de-centros-docentes', 'denominacion_generica_breve')),
  ('JCyL estaciones de autobuses', lambda: jc('estaciones-de-autobuses')),
  ('JCyL zonas de baño', lambda: jc('zonas-de-bano')),
  ('Galicia restaurantes', lambda: xunta('0169/restaurantes/101')),
  ('Galicia, catálogo', lambda: ' '.join(sorted(set(re.findall(r'/dataset/(\d+/[a-z0-9-]+)', texto(get('https://abertos.xunta.gal/catalogo/cultura-ocio-deporte')))))[:60])),
  ('Murcia restaurantes', lambda: filas(tabla(get('https://nexo.carm.es/nexo/archivos/recursos/opendata/csv/Restaurantes.csv')))),
  ('Murcia restaurantes json', lambda: corto(json.loads(texto(get('https://nexo.carm.es/nexo/archivos/recursos/opendata/json/Restaurantes.json'))), 700)),
  ('Murcia cafeterías', lambda: filas(tabla(get('https://nexo.carm.es/nexo/archivos/recursos/opendata/csv/Cafeterias.csv')))),
  ('Mallorca restauración', lambda: filas(tabla(get('https://intranet.caib.es/opendatacataleg/files/dataset/empreses_restauracio_mallorca')))),
  ('Baleares, catálogo', lambda: busca('https://intranet.caib.es/opendatacataleg', 'turisme')),
  ('Baleares, comercio', lambda: busca('https://intranet.caib.es/opendatacataleg', 'comerç farmàcies')),
  ('Navarra guía comercial', lambda: shpf('https://idena.navarra.es/descargas/IDEMUN_Sym_GuiaComercial.zip', None)),
  ('Navarra restaurantes', lambda: shpf('https://idena.navarra.es/descargas/DOTACI_Sym_Restaurant.zip')),
  ('Navarra registro', lambda: filas(tabla(get('https://datosabiertos.navarra.es/datastore/dump/0a197290-2e3b-4b0c-b383-4f1ec46d9468?format=csv&bom=True')))),
  ('Navarra centros sanitarios', lambda: filas(tabla(get('https://datosabiertos.navarra.es/datastore/dump/f1fc5b52-be72-4088-8cb1-772076e2071c?format=csv&bom=True')))),
  ('Tenerife, catálogo', lambda: busca('https://datos.tenerife.es/ckan', 'tenerife locales establecimientos', 60)),
  ('Tenerife locales', lambda: ckan('https://datos.tenerife.es/ckan', '2fedd81a-bad0-4ca7-a79d-f9dad6556214')),
  ('Canarias registro turístico', lambda: ckan('https://datos.canarias.es/catalogos/general', 'establecimientos-de-restauracion-inscritos-en-el-registro-general-turi')),
  ('Canarias, turismo', lambda: busca('https://datos.canarias.es/catalogos/general', 'registro general turistico establecimientos', 25)),
  ('Cáceres restaurantes', lambda: corto(json.loads(texto(get('http://opendata.caceres.es/GetData/GetData?dataset=om%3ARestaurante&format=json'))), 900)),
  ('Gijón', lambda: corto(json.loads(texto(get('https://opendata.gijon.es/descargar.php?id=810&tipo=JSON'))), 900)),
  ('Castellón, diputación', lambda: '\n    '.join(f"{d['dataset_id']} | {corto(d['metas']['default'].get('title'))} | {d['metas']['default'].get('records_count')} | {corto(d['metas']['default'].get('license'))}" for d in json.loads(get('https://dipcas.opendatasoft.com/api/explore/v2.1/catalog/datasets?limit=60'))['results'])),
  ('Vigo restaurantes', lambda: filas(geo(get('https://datos.vigo.org/data/turismo/poi-restaurantes-es.geojson')))),
  ('Villanueva de la Serena', lambda: filas(tabla(get('http://geoserver.villanuevadelaserena.es/geoserver/wms/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=LG3_WS_MapPublish_public%3Avva_comercio&outputFormat=csv')))),
  ('Alcobendas comercios', lambda: ckan('https://datos.alcobendas.org', 'c076759b-ad89-440b-8612-e4a3b370c515')),
  ('Alicante, diputación', lambda: filas(tabla(get('https://datosabiertos.diputacionalicante.es/resource/csv/centros-sanitarios')))),
  ('La Rioja', lambda: ' '.join(sorted(set(re.findall(r'dato-abierto/([a-z0-9_-]+)', texto(get('https://web.larioja.org/dato-abierto')))))[:120])),
  ('Extremadura', lambda: busca('https://gobiernoabierto.juntaex.es', 'turismo restaurantes')),
  ('Asturias, turismo', lambda: ' '.join(sorted(set(re.findall(r'href="([^"]*(?:turis|hostel|restaur|comerci)[^"]*)"', texto(get('https://miprincipado.asturias.es/catalogo-de-datos')))))[:40])),
  ('Cantabria', lambda: ' '.join(sorted(set(re.findall(r'href="([^"]*(?:turis|hostel|restaur|comerci|sanit)[^"]*)"', texto(get('https://datos.cantabria.es')))))[:40])),
  ('Comunitat Valenciana', lambda: busca('https://dadesobertes.gva.es', 'turisme')),
  ('Comunitat Valenciana, salud', lambda: busca('https://dadesobertes.gva.es', 'farmacias sanitarios')),
  ('Madrid, comunidad', lambda: busca('https://datos.comunidad.madrid', 'farmacias OR sanitarios OR hosteleria OR comercio')),
  ('Los Ángeles, por actividad', lambda: corto(json.loads(get('https://data.lacity.org/resource/6rrh-rzua.json?$select=primary_naics_description,count(1)&$group=primary_naics_description&$order=count(1) DESC&$limit=60')), 3500)),
  ('Los Ángeles, licencia', lambda: corto(json.loads(get('https://data.lacity.org/api/views/6rrh-rzua.json')).get('license'))),
  ('Chicago, licencia', lambda: corto(json.loads(get('https://data.cityofchicago.org/api/views/uupf-x98q.json')).get('license'))),
]
def uno(x):
    try: return x[0], x[1]()
    except Exception as e: return x[0], f'NO: {type(e).__name__} {corto(e, 200)}'
if __name__ == '__main__':
    with cf.ThreadPoolExecutor(5) as ex:
        for n, r in ex.map(uno, P): print(f'== {n}: {r}\n', flush=True)
