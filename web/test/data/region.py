"""Región sin conexión de PRUEBA que encaja con los datos de prueba de las pruebas de navegador:
el mismo extracto de Leipzig, trasladado a Madrid y con los mismos nombres inventados que build.py.
Conserva sentidos, accesos y giros prohibidos del original. No forma parte de la app.

    python3 web/test/data/region.py leipzig_germany.osm.pbf web/test/data
"""
import os, sys, tempfile
import osmium

SRC = sys.argv[1] if len(sys.argv) > 1 else 'leipzig_germany.osm.pbf'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.dirname(os.path.abspath(__file__))
HERE = os.path.dirname(os.path.abspath(__file__))
# Las mismas funciones de traslado y nombres que build.py (todo lo que va antes de leer el extracto)
code = open(os.path.join(HERE, 'build.py'), encoding='utf-8').read().split('t0=time.time()')[0]
env = {'__name__': 'datos', 'sys': type(sys)('sys')}
env['sys'].argv = ['x', SRC, OUT]
exec(compile(code, 'build.py', 'exec'), env)
sys.path.insert(0, os.path.join(HERE, '../../../tools/regiones'))
import build_region  # noqa: E402

merc, unmerc, DX, DY = env['merc'], env['unmerc'], env['DX'], env['DY']
street, ref, dest, pname, poi_of, BAR, h = env['street'], env['ref'], env['dest'], env['pname'], env['poi_of'], env['BAR'], env['h']


def sh(lon, lat):
    x, y = merc(lon, lat)
    return unmerc(x + DX, y + DY)


class T(osmium.SimpleHandler):
    def __init__(self, w):
        super().__init__()
        self.w = w

    def node(self, n):
        t = dict(n.tags)
        if 'place' in t and 'name' in t:
            t['name'] = 'Madrid' if t['name'] == 'Leipzig' else BAR[h(t['name'], len(BAR))]
        k = poi_of(t)
        if k:
            t['name'] = pname(t, k[1], n.id) or t.get('name', '')
        if 'addr:street' in t:
            t['addr:street'] = street(t['addr:street']) or t['addr:street']
        for key in ('addr:city', 'addr:postcode'):
            t.pop(key, None)
        lon, lat = sh(n.location.lon, n.location.lat)
        self.w.add_node(n.replace(location=osmium.osm.Location(lon, lat), tags=t))

    def way(self, w):
        t = dict(w.tags)
        hw = t.get('highway', '')
        if hw:
            if t.get('name'):
                t['name'] = street(t['name']) or t['name']
            if t.get('ref'):
                r = ref(t['ref'], hw)
                if r:
                    t['ref'] = r
                else:
                    t.pop('ref')
            for key in ('destination', 'destination:forward', 'destination:backward'):
                if t.get(key):
                    t[key] = dest(t[key])
        elif t.get('addr:street'):
            t['addr:street'] = street(t['addr:street']) or t['addr:street']
        if poi_of(t):
            t['name'] = pname(t, poi_of(t)[1], w.id) or t.get('name', '')
        self.w.add_way(w.replace(tags=t))

    def relation(self, r):
        self.w.add_relation(r)


tmp = os.path.join(tempfile.mkdtemp(), 'madrid-prueba.osm.pbf')
wr = osmium.SimpleWriter(tmp)
T(wr).apply_file(SRC)
wr.close()
build_region.build(tmp, os.path.join(OUT, 'region'), 'madrid-prueba', 'Madrid (datos de prueba)', 'prueba')
print('→', os.path.join(OUT, 'region'))
