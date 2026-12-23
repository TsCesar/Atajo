#!/usr/bin/env python3
"""Comprueba servicios reales (estado, tiempo y forma de la respuesta). Una petición por servicio."""
import json, sys, time, urllib.parse, urllib.request
UA = {'User-Agent': 'Atajo/3.0 (+https://github.com/TsCesar/Atajo; app.atajo; sonda)', 'Accept-Language': 'es'}
q = urllib.parse.quote
def ask(name, url, data=None, headers=None, n=420, timeout=40):
    t = time.time()
    try:
        r = urllib.request.urlopen(urllib.request.Request(url, data=data, headers={**UA, **(headers or {})}), timeout=timeout)
        b = r.read(); s = r.status; ct = r.headers.get('Content-Type', '')
    except urllib.error.HTTPError as e: b = e.read()[:600]; s = e.code; ct = e.headers.get('Content-Type', '')
    except Exception as e: b = str(e).encode(); s = 'ERR'; ct = ''
    print(f'\n### {name}: {s} {round(time.time()-t,2)} s {len(b)} bytes {ct}\n{b[:n].decode("utf-8","replace")}', flush=True)
    return b if s == 200 else None
truck = {"locations": [{"lat": 42.5987, "lon": -5.5671}, {"lat": 43.3614, "lon": -5.8593}], "costing": "truck", "costing_options": {"truck": {"height": 4.2, "width": 2.55, "length": 16.5, "weight": 40, "axle_load": 11.5, "axle_count": 5, "hazmat": True}}, "directions_options": {"language": "es-ES"}, "format": "osrm"}
for h in ('valhalla1.openstreetmap.de', 'valhalla.openstreetmap.de'):
    b = ask(f'Valhalla camión {h}', f'https://{h}/route?json=' + q(json.dumps(truck)), n=300)
    if b:
        j = json.loads(b); print('   ruta:', {k: j['routes'][0].get(k) for k in ('distance', 'duration')} if 'routes' in j else j.get('trip', {}).get('summary'), 'avisos', j.get('warnings'))
low = {**truck, "costing_options": {"truck": {**truck["costing_options"]["truck"], "height": 6.5}}}
ask('Valhalla camión de 6,5 m de alto', 'https://valhalla1.openstreetmap.de/route?json=' + q(json.dumps(low)), n=300)
ask('Valhalla matriz', 'https://valhalla1.openstreetmap.de/sources_to_targets?json=' + q(json.dumps({"sources": [{"lat": 42.5987, "lon": -5.5671}, {"lat": 42.6007, "lon": -5.5709}], "targets": [{"lat": 42.5945, "lon": -5.5686}, {"lat": 42.5993, "lon": -5.5815}], "costing": "pedestrian"})))
ask('Valhalla atributos', 'https://valhalla1.openstreetmap.de/trace_attributes', json.dumps({"shape": [{"lat": 42.5987, "lon": -5.5671}, {"lat": 42.5990, "lon": -5.5690}, {"lat": 42.5987, "lon": -5.5706}], "costing": "truck", "shape_match": "map_snap", "filters": {"attributes": ["edge.way_id", "edge.truck_speed", "edge.truck_route", "edge.tunnel", "edge.bridge", "edge.max_upward_grade", "edge.speed_limit"], "action": "include"}}).encode(), {'Content-Type': 'application/json'})
ask('Valhalla estado', 'https://valhalla1.openstreetmap.de/status?json=' + q('{"verbose":true}'), n=600)
ask('OSRM tabla a pie', 'https://routing.openstreetmap.de/routed-foot/table/v1/foot/-5.5671,42.5987;-5.5709,42.6007;-5.5815,42.5993?annotations=duration,distance')
ask('Photon', 'https://photon.komoot.io/api/?q=' + q('Torre Eiffel') + '&limit=2')
ask('Nominatim', 'https://nominatim.openstreetmap.org/search?q=' + q('Mezquita de Córdoba') + '&format=jsonv2&limit=2&extratags=1&namedetails=1')
ask('Overpass de', 'https://overpass-api.de/api/interpreter', b'data=' + q('[out:json][timeout:10];nwr(around:600,42.5987,-5.5671)[amenity=pharmacy];out center tags 3;').encode())
ask('Overpass mail.ru', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', b'data=' + q('[out:json][timeout:10];nwr(around:600,42.5987,-5.5671)[amenity=pharmacy];out center tags 3;').encode())
ask('Overpass private.coffee', 'https://overpass.private.coffee/api/interpreter', b'data=' + q('[out:json][timeout:10];nwr(around:600,42.5987,-5.5671)[amenity=pharmacy];out center tags 3;').encode())
ask('Francia (Géoplateforme)', 'https://data.geopf.fr/geocodage/search?q=' + q('8 boulevard du port Amiens') + '&limit=1')
ask('Países Bajos (PDOK)', 'https://api.pdok.nl/bzk/locatieserver/search/v3_1/free?q=' + q('Damrak 1 Amsterdam') + '&rows=1')
ask('Suiza (swisstopo)', 'https://api3.geo.admin.ch/rest/services/api/SearchServer?type=locations&searchText=' + q('Bahnhofstrasse 1 Zürich') + '&limit=1&sr=4326')
ask('Noruega (Kartverket)', 'https://ws.geonorge.no/adresser/v1/sok?sok=' + q('Karl Johans gate 1 Oslo') + '&treffPerSide=1')
ask('EE. UU. (Census)', 'https://geocoding.geo.census.gov/geocoder/locations/onelineaddress?address=' + q('1600 Pennsylvania Ave NW, Washington, DC') + '&benchmark=Public_AR_Current&format=json')
ask('Reino Unido (postcodes.io)', 'https://api.postcodes.io/postcodes/SW1A1AA')
ask('Wikidata SPARQL', 'https://query.wikidata.org/sparql?format=json&query=' + q('SELECT (COUNT(*) AS ?n) WHERE { SERVICE wikibase:around { ?i wdt:P625 ?c. bd:serviceParam wikibase:center "Point(-5.5706 42.5987)"^^geo:wktLiteral; wikibase:radius "10". } }'))
ask('QLever Wikidata', 'https://qlever.dev/api/wikidata?query=' + q('PREFIX wdt: <http://www.wikidata.org/prop/direct/> PREFIX wd: <http://www.wikidata.org/entity/> SELECT (COUNT(?i) AS ?n) WHERE { ?i wdt:P17 wd:Q29 . ?i wdt:P625 ?c }'), headers={'Accept': 'application/sparql-results+json'})
ask('QLever OSM', 'https://qlever.dev/api/osm-planet?query=' + q('PREFIX osmkey: <https://www.openstreetmap.org/wiki/Key:> SELECT (COUNT(?i) AS ?n) WHERE { ?i osmkey:tourism "museum" }'), headers={'Accept': 'application/sparql-results+json'})
ask('Commons cerca', 'https://commons.wikimedia.org/w/api.php?action=query&format=json&formatversion=2&generator=geosearch&ggscoord=42.5984|-5.5707&ggsradius=80&ggslimit=5&ggsnamespace=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&iiextmetadatafilter=Artist|LicenseShortName|LicenseUrl', n=700)
ask('Wikivoyage León', 'https://es.wikivoyage.org/w/api.php?action=query&format=json&formatversion=2&prop=revisions&rvprop=content&rvslots=main&titles=' + q('León (España)'), n=900)
ask('JCyL catálogo', 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets?limit=60&select=dataset_id&where=' + q('"turismo"'), n=3500)
ask('JCyL registro de turismo', 'https://analisis.datosabiertos.jcyl.es/api/explore/v2.1/catalog/datasets/registro-de-turismo-de-castilla-y-leon/records?limit=2', n=1500)
ask('Tráfico Euskadi', 'https://api.euskadi.eus/traffic/v1.0/incidences?_page=1', n=700)
ask('Autobahn (Alemania)', 'https://verkehr.autobahn.de/o/autobahn/A8/services/warning', n=500)
ask('OpenFreeMap ficheros', 'https://btrfs.openfreemap.com/files.txt', n=600)
ask('NAP DGT camiones', 'https://nap.dgt.es/api/3/action/package_search?q=camiones&rows=20', n=1500)
ask('INE municipios', 'https://servicios.ine.es/wstempus/js/ES/VALORES_VARIABLE/19?page=1', n=200)
