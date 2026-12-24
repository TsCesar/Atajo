#!/usr/bin/env python3
"""Prepara una región de Atajo para usar sin conexión a partir de un extracto de OpenStreetMap.

    python3 tools/regiones/build_region.py extracto.osm.pbf salida/ --id madrid --name "Madrid"

Genera en la carpeta de salida:
  routing.bin.gz  grafo de calles para calcular rutas en el teléfono (sentidos, giros prohibidos,
                  accesos, barreras, semáforos, límites de velocidad, nombres y carriles)
  search.json.gz  calles, portales, lugares y establecimientos para buscar sin conexión
  region.json     descripción, versión, recuentos y SHA-256 de cada fichero

El formato de routing.bin está descrito en docs/historico/regiones.md y lo lee web/src/offline/graph.ts.
Necesita: pip install osmium numpy
"""
import argparse, datetime, gzip, hashlib, json, math, os, re, struct, sys, unicodedata
from array import array

import osmium

FORMAT = 1
CAR, MOTO, BIKE, FOOT = 1, 2, 4, 8
ALL = CAR | MOTO | BIKE | FOOT

# Clases de vía: el orden importa (el motor usa el número para los giros y las prioridades)
CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
           'service', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link', 'tertiary_link', 'track',
           'pedestrian', 'footway', 'path', 'cycleway', 'steps', 'bridleway', 'road', 'ferry']
CLS = {c: i for i, c in enumerate(CLASSES)}
# Velocidad típica en coche (km/h) cuando no hay límite señalizado
CAR_KMH = {'motorway': 110, 'trunk': 90, 'primary': 70, 'secondary': 60, 'tertiary': 50, 'unclassified': 40,
           'residential': 25, 'living_street': 10, 'service': 15, 'motorway_link': 60, 'trunk_link': 50,
           'primary_link': 45, 'secondary_link': 40, 'tertiary_link': 35, 'track': 15, 'road': 30, 'ferry': 20}
# Límites genéricos de España (Reglamento General de Circulación)
MAXSPEED_ZONES = {'es:urban': 50, 'es:rural': 90, 'es:motorway': 120, 'es:trunk': 100, 'es:living_street': 20,
                  'es:zone30': 30, 'es:zone20': 20, 'de:urban': 50, 'de:rural': 100, 'de:living_street': 7,
                  'de:motorway': 130, 'ad:urban': 50, 'ad:rural': 90}

# Banderas de la vía (u16)
F_TOLL, F_TUNNEL, F_BRIDGE, F_ROUNDABOUT, F_LINK, F_FERRY, F_UNPAVED, F_MOTORROAD, F_DESTINATION = (1 << i for i in range(9))
# Banderas del nodo (u8)
N_SIGNALS, N_BLOCK_MOTOR, N_BLOCK_BIKE, N_JUNCTION, N_STOP, N_CROSSING = (1 << i for i in range(6))

NO_ACCESS = {'no', 'private', 'agricultural', 'forestry', 'delivery', 'emergency', 'military', 'use_sidepath', 'discouraged_no'}
YES_ACCESS = {'yes', 'designated', 'permissive', 'official', 'public', 'destination', 'customers'}
UNPAVED = {'unpaved', 'gravel', 'dirt', 'earth', 'ground', 'grass', 'sand', 'mud', 'fine_gravel', 'compacted', 'pebblestone', 'woodchips'}


def norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9ñç ]+', ' ', s).split()


def hav(a, b):
    """Distancia en metros entre (lon, lat)."""
    R = 6371008.8
    la1, la2 = math.radians(a[1]), math.radians(b[1])
    dla, dlo = la2 - la1, math.radians(b[0] - a[0])
    h = math.sin(dla / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dlo / 2) ** 2
    return 2 * R * math.asin(min(1, math.sqrt(h)))


def access_for(tags, hw):
    """Modos permitidos en la vía (sin tener en cuenta el sentido)."""
    def val(*keys):
        for k in keys:
            v = tags.get(k)
            if v is not None:
                v = v.split(';')[0].strip()
                if v in NO_ACCESS:
                    return False
                if v in YES_ACCESS:
                    return True
        return None

    default = {
        'motorway': CAR | MOTO, 'motorway_link': CAR | MOTO, 'trunk': ALL, 'trunk_link': ALL,
        'pedestrian': FOOT, 'footway': FOOT, 'steps': FOOT, 'path': FOOT | BIKE, 'cycleway': BIKE | FOOT,
        'bridleway': FOOT, 'track': BIKE | FOOT, 'ferry': FOOT | BIKE,
    }.get(hw, ALL)
    if tags.get('motorroad') == 'yes':
        default &= CAR | MOTO
    out = 0
    for mode, keys in ((CAR, ('motorcar', 'motor_vehicle', 'vehicle', 'access')),
                       (MOTO, ('motorcycle', 'motor_vehicle', 'vehicle', 'access')),
                       (BIKE, ('bicycle', 'vehicle', 'access')),
                       (FOOT, ('foot', 'access'))):
        v = val(*keys)
        # Las pistas y los ferris solo admiten coches si se dice expresamente
        if mode in (CAR, MOTO) and hw in ('track', 'ferry') and val(keys[0], 'motor_vehicle') is not True:
            continue
        if v is True or (v is None and default & mode):
            out |= mode
    return out


def oneway_of(tags, hw):
    """1: solo en el sentido del dibujo, -1: solo al revés, 0: los dos. Para vehículos."""
    o = tags.get('oneway')
    if o in ('yes', 'true', '1'):
        return 1
    if o in ('-1', 'reverse'):
        return -1
    if o in ('no', 'false', '0'):
        return 0
    if o == 'reversible' or o == 'alternating':
        return 2  # cambia según la hora: no se usa en coche
    if tags.get('junction') in ('roundabout', 'circular') or hw in ('motorway', 'motorway_link'):
        return 1  # implícito (una salida de autopista sin etiqueta se trata como de sentido único: es lo prudente)
    return 0


def maxspeed_of(tags):
    v = tags.get('maxspeed')
    if not v:
        return 0
    v = v.strip().lower()
    if v in ('none', 'signals', 'variable'):
        return 0
    if v in MAXSPEED_ZONES:
        return MAXSPEED_ZONES[v]
    m = re.match(r'^(\d+)\s*(mph)?$', v)
    if not m:
        return 0
    n = int(m.group(1))
    return min(250, round(n * 1.609344) if m.group(2) else n)


POI_CATEGORY = [
    # (clave, valores, categoría de la app)
    ('amenity', {'fuel'}, 'fuel'), ('amenity', {'charging_station'}, 'charge'), ('amenity', {'parking'}, 'parking'),
    ('amenity', {'restaurant'}, 'restaurant'), ('amenity', {'fast_food'}, 'fastfood'), ('amenity', {'cafe'}, 'cafe'),
    ('amenity', {'bar', 'pub'}, 'bar'), ('amenity', {'pharmacy'}, 'pharmacy'), ('amenity', {'hospital'}, 'er'),
    ('amenity', {'clinic', 'doctors'}, 'clinic'), ('amenity', {'police'}, 'police'), ('amenity', {'fire_station'}, 'fire'),
    ('amenity', {'post_office'}, 'post'), ('amenity', {'atm', 'bank'}, 'atm'), ('amenity', {'toilets'}, 'wc'),
    ('shop', {'supermarket'}, 'supermarket'), ('shop', {'convenience'}, 'supermarket'), ('shop', {'bakery'}, 'bakery'),
    ('shop', {'mall'}, 'mall'), ('shop', {'car_repair', 'tyres'}, 'repair'), ('amenity', {'car_wash'}, 'carwash'),
    ('tourism', {'hotel', 'motel', 'hostel', 'guest_house', 'apartment'}, 'hotel'), ('tourism', {'camp_site'}, 'camping'),
    ('tourism', {'museum'}, 'museum'), ('tourism', {'viewpoint'}, 'viewpoint'), ('tourism', {'attraction'}, 'sight'),
    ('historic', {'monument', 'castle', 'memorial', 'ruins', 'archaeological_site'}, 'sight'),
    ('leisure', {'park'}, 'park'), ('railway', {'station'}, 'train'), ('amenity', {'bus_station'}, 'bus'),
    ('aeroway', {'aerodrome'}, 'airport'), ('highway', {'services', 'rest_area'}, 'services'),
]
PLACES = {'city': 0, 'town': 1, 'village': 2, 'suburb': 3, 'neighbourhood': 4, 'quarter': 4, 'hamlet': 5, 'locality': 6}


def poi_cat(tags):
    for k, vals, cat in POI_CATEGORY:
        if tags.get(k) in vals:
            return cat
    return None


class Reader(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.ways = []          # (way_id, [node ids], [(lon, lat)], attrs)
        self.restrictions = []  # (type, modes, from_way, via_kind, via_ref, to_way)
        self.node_flags = {}    # osm node -> flags
        self.junction_ref = {}  # osm node -> salida («12A»)
        self.places, self.addresses, self.pois = [], [], []
        self.newest = None
        self.bbox = [180, 90, -180, -90]

    def seen(self, t):
        if t and t.year > 1971 and (self.newest is None or t > self.newest):
            self.newest = t

    def node(self, n):
        self.seen(n.timestamp)
        t = n.tags
        if not len(t):
            return
        loc = n.location
        if not loc.valid():
            return
        p = (loc.lon, loc.lat)
        f = 0
        hw = t.get('highway')
        if hw == 'traffic_signals' or t.get('crossing') == 'traffic_signals':
            f |= N_SIGNALS
        if hw == 'stop':
            f |= N_STOP
        if hw == 'motorway_junction':
            f |= N_JUNCTION
            if t.get('ref'):
                self.junction_ref[n.id] = t.get('ref')
        b = t.get('barrier')
        if b:
            motor_ok = b in ('cattle_grid', 'toll_booth', 'border_control', 'entrance', 'height_restrictor', 'yes_not')
            if b in ('gate', 'lift_gate', 'swing_gate', 'sliding_gate'):
                motor_ok = t.get('access') not in NO_ACCESS and t.get('motor_vehicle') not in NO_ACCESS
            if t.get('motor_vehicle') in YES_ACCESS or t.get('motorcar') in YES_ACCESS:
                motor_ok = True
            if not motor_ok:
                f |= N_BLOCK_MOTOR
            if b in ('stile', 'turnstile', 'full-height_turnstile', 'kissing_gate', 'wall', 'fence') and t.get('bicycle') not in YES_ACCESS:
                f |= N_BLOCK_BIKE
        if f:
            self.node_flags[n.id] = f
        self.extra(t, p, n.id, 'n')

    def extra(self, t, p, oid, kind):
        name = t.get('name')
        if kind == 'n' and t.get('place') in PLACES and name:
            self.places.append((name, PLACES[t.get('place')], p, int(t.get('population', '0') or 0) if (t.get('population') or '').isdigit() else 0))
        hn = t.get('addr:housenumber')
        st = t.get('addr:street') or t.get('addr:place')
        if hn and st:
            self.addresses.append((st, hn, p, t.get('addr:city') or t.get('addr:postcode') or ''))
        cat = poi_cat(t)
        if cat and (name or t.get('brand') or cat in ('fuel', 'charge', 'parking', 'wc')):
            info = {k: t.get(k) for k in ('opening_hours', 'phone', 'contact:phone', 'website', 'contact:website', 'brand',
                                         'wheelchair', 'addr:street', 'addr:housenumber', 'fee', 'cuisine', 'operator',
                                         'socket:type2', 'socket:ccs', 'socket:chademo', 'capacity', 'check_date') if t.get(k)}
            self.pois.append((name or t.get('brand') or '', cat, p, info, f'{kind}{oid}'))

    def way(self, w):
        self.seen(w.timestamp)
        t = w.tags
        hw = t.get('highway')
        if t.get('route') == 'ferry':
            hw = 'ferry'
        if hw == 'construction' or t.get('area') == 'yes' and hw in ('pedestrian', 'footway', 'service'):
            hw = None
        if hw in CLS:
            try:
                coords = [(n.location.lon, n.location.lat) for n in w.nodes]
            except osmium.InvalidLocationError:
                coords = None
            if coords and len(coords) > 1:
                acc = access_for(t, hw)
                if acc:
                    ids = [n.ref for n in w.nodes]
                    for x, y in coords:
                        b = self.bbox
                        b[0], b[1], b[2], b[3] = min(b[0], x), min(b[1], y), max(b[2], x), max(b[3], y)
                    self.ways.append((w.id, ids, coords, self.attrs(t, hw, acc)))
        # Portales y establecimientos dibujados como edificios o recintos: su centro
        if (t.get('addr:housenumber') or poi_cat(t)) and len(w.nodes) > 2:
            try:
                xs = [n.location.lon for n in w.nodes]
                ys = [n.location.lat for n in w.nodes]
                self.extra(t, (sum(xs) / len(xs), sum(ys) / len(ys)), w.id, 'w')
            except osmium.InvalidLocationError:
                pass

    def attrs(self, t, hw, acc):
        f = 0
        if t.get('toll') == 'yes' or t.get('toll:motorcar') == 'yes':
            f |= F_TOLL
        if t.get('tunnel') in ('yes', 'building_passage', 'avalanche_protector', 'culvert'):
            f |= F_TUNNEL
        if t.get('bridge') and t.get('bridge') != 'no':
            f |= F_BRIDGE
        if t.get('junction') in ('roundabout', 'circular'):
            f |= F_ROUNDABOUT
        if hw.endswith('_link'):
            f |= F_LINK
        if hw == 'ferry':
            f |= F_FERRY
        if t.get('surface') in UNPAVED or hw == 'track':
            f |= F_UNPAVED
        if t.get('motorroad') == 'yes':
            f |= F_MOTORROAD
        for k in ('access', 'motor_vehicle', 'motorcar', 'vehicle'):
            if t.get(k) in ('destination', 'customers'):
                f |= F_DESTINATION
        one = oneway_of(t, hw)
        bike_both = t.get('oneway:bicycle') == 'no' or str(t.get('cycleway', '')).startswith('opposite') or hw in ('cycleway', 'path') and one == 0
        dest = t.get('destination') or t.get('destination:forward')
        dref = t.get('destination:ref') or t.get('destination:ref:forward')
        dest_b = t.get('destination:backward') or (t.get('destination') if one == -1 else None)
        dref_b = t.get('destination:ref:backward') or (t.get('destination:ref') if one == -1 else None)
        return {
            'cls': CLS[hw], 'flags': f, 'acc': acc, 'oneway': one, 'bike_both': bike_both,
            'max': maxspeed_of(t), 'max_f': maxspeed_of({'maxspeed': t.get('maxspeed:forward')}) if t.get('maxspeed:forward') else 0,
            'max_b': maxspeed_of({'maxspeed': t.get('maxspeed:backward')}) if t.get('maxspeed:backward') else 0,
            'name': t.get('name') or '', 'ref': t.get('ref') or '',
            'dest': (dref + ': ' if dref else '') + (dest or '') if (dest or dref) and one != -1 else '',
            'dest_b': (dref_b + ': ' if dref_b else '') + (dest_b or '') if (dest_b or dref_b) else '',
            'lanes_f': t.get('turn:lanes:forward') or (t.get('turn:lanes') if one == 1 else '') or '',
            'lanes_b': t.get('turn:lanes:backward') or (t.get('turn:lanes') if one == -1 else '') or '',
            'duration': t.get('duration') if hw == 'ferry' else None,
        }

    def relation(self, r):
        t = r.tags
        typ = t.get('type')
        if typ != 'restriction':
            return
        kind = None
        modes = CAR | MOTO | BIKE
        for k in ('restriction', 'restriction:motorcar', 'restriction:motor_vehicle', 'restriction:vehicle', 'restriction:bicycle'):
            if t.get(k):
                kind = t.get(k)
                if k == 'restriction:motorcar':
                    modes = CAR
                elif k == 'restriction:motor_vehicle':
                    modes = CAR | MOTO
                elif k == 'restriction:bicycle':
                    modes = BIKE
                break
        if not kind or not (kind.startswith('no_') or kind.startswith('only_')):
            return
        ex = t.get('except', '')
        if 'bicycle' in ex:
            modes &= ~BIKE
        if 'motorcar' in ex or 'motor_vehicle' in ex:
            modes &= ~CAR
        if 'motorcycle' in ex or 'motor_vehicle' in ex:
            modes &= ~MOTO
        if not modes:
            return
        frm = [m.ref for m in r.members if m.role == 'from' and m.type == 'w']
        to = [m.ref for m in r.members if m.role == 'to' and m.type == 'w']
        via = [(m.type, m.ref) for m in r.members if m.role == 'via']
        if len(frm) != 1 or len(to) != 1 or not via:
            return
        if via[0][0] == 'n' and len(via) == 1:
            self.restrictions.append(('only' if kind.startswith('only_') else 'no', modes, frm[0], 'n', via[0][1], to[0]))
        elif all(v[0] == 'w' for v in via) and len(via) == 1:
            self.restrictions.append(('only' if kind.startswith('only_') else 'no', modes, frm[0], 'w', via[0][1], to[0]))
        else:
            self.restrictions.append(('skip', 0, 0, '', 0, 0))


class Strings:
    def __init__(self):
        self.ix = {'': 0}
        self.items = ['']

    def __call__(self, s):
        s = s or ''
        if s not in self.ix:
            self.ix[s] = len(self.items)
            self.items.append(s)
        return self.ix[s]


def build(src, out, rid, name, kind, grid_deg=0.005):
    rd = Reader()
    rd.apply_file(src, locations=True, idx='flex_mem')
    print(f'leído: {len(rd.ways)} vías, {len(rd.restrictions)} restricciones, {len(rd.addresses)} portales, {len(rd.pois)} sitios', file=sys.stderr)

    # 1. Nodos del grafo: cruces, extremos y nodos con algo que hacer (semáforos, barreras, salidas, giros)
    use = {}
    for _, ids, _, _ in rd.ways:
        for i, n in enumerate(ids):
            use[n] = use.get(n, 0) + (2 if i in (0, len(ids) - 1) else 1)
    special = set(rd.node_flags) | set(rd.junction_ref)
    for typ, _, _, vk, vr, _ in rd.restrictions:
        if vk == 'n':
            special.add(vr)
    gid, lon, lat, nflags = {}, array('i'), array('i'), array('B')

    def node_of(osm, p):
        g = gid.get(osm)
        if g is None:
            g = gid[osm] = len(lon)
            lon.append(round(p[0] * 1e6))
            lat.append(round(p[1] * 1e6))
            nflags.append(rd.node_flags.get(osm, 0))
        return g

    # 2. Tramos entre nodos del grafo, en los sentidos permitidos
    strings = Strings()
    way_attr = []      # por vía: (name, ref, cls, flags, dest, lanes_f, lanes_b, max_f, max_b)
    E = []             # aristas: [from, to, len, way, access, shape(list), fwd]
    by_way = {}        # osm way -> [(from osm node, to osm node, edge fwd id or -1, edge bwd id or -1)]
    for wid, ids, coords, a in rd.ways:
        wi = len(way_attr)
        way_attr.append((strings(a['name']), strings(a['ref']), a['cls'], a['flags'], strings(a['dest']),
                         strings(a['lanes_f']), strings(a['lanes_b']),
                         a['max_f'] or a['max'], a['max_b'] or a['max'], a['duration'], strings(a['dest_b'])))
        acc, one = a['acc'], a['oneway']
        fwd_acc = acc if one in (0, 1) else acc & FOOT
        bwd_acc = acc if one in (0, -1) else acc & FOOT
        if one == 2:
            fwd_acc = bwd_acc = acc & (FOOT | BIKE)
        if a['bike_both'] and acc & BIKE:
            fwd_acc |= BIKE
            bwd_acc |= BIKE
        segs = by_way.setdefault(wid, [])
        start = 0
        for i in range(1, len(ids)):
            if i < len(ids) - 1 and use.get(ids[i], 0) < 2 and ids[i] not in special:
                continue
            seg = coords[start:i + 1]
            length = sum(hav(seg[k - 1], seg[k]) for k in range(1, len(seg)))
            u, v = node_of(ids[start], coords[start]), node_of(ids[i], coords[i])
            f = b = -1
            if u != v or length > 0:
                if fwd_acc:
                    f = len(E)
                    E.append([u, v, length, wi, fwd_acc, seg[1:-1], 1])
                if bwd_acc:
                    b = len(E)
                    E.append([v, u, length, wi, bwd_acc, seg[1:-1][::-1], 0])
            segs.append((ids[start], ids[i], f, b))
            start = i

    # Orden por nodo de salida: así el primer tramo que sale de cada nodo está en first_out[nodo]
    order = sorted(range(len(E)), key=lambda e: (E[e][0], E[e][1]))
    newid = [0] * len(E)
    for k, e in enumerate(order):
        newid[e] = k
    E = [E[e] for e in order]
    for wid in by_way:
        by_way[wid] = [(a, b, newid[f] if f >= 0 else -1, newid[g] if g >= 0 else -1) for a, b, f, g in by_way[wid]]
    N = len(lon)
    first = array('I', [0] * (N + 1))
    for e in E:
        first[e[0] + 1] += 1
    for i in range(N):
        first[i + 1] += first[i]
    # Gemela (el mismo tramo al revés): para no dar media vuelta en mitad de una calle
    twin = array('I', [0xFFFFFFFF] * len(E))
    for wid, segs in by_way.items():
        for _, _, f, b in segs:
            if f >= 0 and b >= 0:
                twin[f], twin[b] = b, f

    # 2b. Islas: trozos de red desde los que no se puede salir (o a los que no se puede llegar) con un
    # modo, como el interior de una urbanización privada. Una salida o un destino no se ajustan a ellas
    # si hay otra calle cerca.
    island = [0] * len(E)
    for mode, flag in ((CAR, 0x10), (BIKE, 0x20), (FOOT, 0x40)):
        adj = [[] for _ in range(N)]
        radj = [[] for _ in range(N)]
        for e in E:
            # Con una barrera (pivote, puerta cerrada) los coches no pasan por ese nodo
            if e[4] & mode and not (mode == CAR and nflags[e[0]] & N_BLOCK_MOTOR):
                adj[e[0]].append(e[1])
                radj[e[1]].append(e[0])
        order_k, seen = [], [False] * N
        for root in range(N):
            if seen[root] or not adj[root]:
                continue
            stack = [(root, 0)]
            seen[root] = True
            while stack:
                v, i = stack[-1]
                if i < len(adj[v]):
                    stack[-1] = (v, i + 1)
                    w = adj[v][i]
                    if not seen[w]:
                        seen[w] = True
                        stack.append((w, 0))
                else:
                    stack.pop()
                    order_k.append(v)
        comp = [-1] * N
        sizes = []
        for root in reversed(order_k):
            if comp[root] >= 0:
                continue
            c = len(sizes)
            comp[root] = c
            stack, size = [root], 0
            while stack:
                v = stack.pop()
                size += 1
                for w in radj[v]:
                    if comp[w] < 0:
                        comp[w] = c
                        stack.append(w)
            sizes.append(size)
        big = max(sizes) if sizes else 0
        limit = min(200, max(20, big // 200))
        for k, e in enumerate(E):
            if e[4] & mode and (comp[e[0]] < 0 or comp[e[1]] < 0 or comp[e[0]] != comp[e[1]] or sizes[comp[e[0]]] < limit):
                island[k] |= flag
        del adj, radj

    # 3. Giros prohibidos
    def entering(way, node):
        """Tramos de la vía que llegan al nodo."""
        out = []
        for a, b, f, g in by_way.get(way, []):
            if b == node and f >= 0:
                out.append(f)
            if a == node and g >= 0:
                out.append(g)
        return out

    def leaving(way, node):
        out = []
        for a, b, f, g in by_way.get(way, []):
            if a == node and f >= 0:
                out.append(f)
            if b == node and g >= 0:
                out.append(g)
        return out

    bans = {}  # (from_edge, to_edge) -> modos
    complex_r = []  # vía intermedia: (tipo, modos, [from edges], way index de la vía, nodo final, [to edges])
    stats = {'restrictions': 0, 'via_way': 0, 'skipped': 0, 'not_routable': 0, 'malformed': 0}
    way_index = {}
    for wi, (wid, _, _, _) in enumerate(rd.ways):
        way_index[wid] = wi

    def ban(f, t, m):
        bans[(f, t)] = bans.get((f, t), 0) | m

    for typ, modes, frm, vk, vr, to in rd.restrictions:
        if typ == 'skip':
            stats['malformed'] += 1
            continue
        if frm not in by_way or to not in by_way or (vk == 'w' and vr not in by_way):
            stats['not_routable'] += 1  # afecta a vías por las que no se calculan rutas en coche
            continue
        if vk == 'n':
            if vr not in gid:
                stats['skipped'] += 1
                continue
            g = gid[vr]
            fe, te = entering(frm, vr), leaving(to, vr)
            if not fe or not te:
                stats['skipped'] += 1
                continue
            for f in fe:
                if typ == 'no':
                    for t in te:
                        ban(f, t, modes)
                else:
                    for t in range(first[g], first[g + 1]):
                        if t not in te:
                            ban(f, t, modes)
            stats['restrictions'] += 1
        else:
            if vr not in by_way:
                stats['skipped'] += 1
                continue
            vsegs = by_way[vr]
            ends = {vsegs[0][0], vsegs[-1][1]}
            fsegs = by_way[frm]
            tsegs = by_way[to]
            fn = {fsegs[0][0], fsegs[-1][1]}
            tn = {tsegs[0][0], tsegs[-1][1]}
            j1 = (ends & fn) or set()
            j2 = (ends & tn) or set()
            if len(j1) != 1 or len(j2) != 1 or j1 == j2:
                stats['skipped'] += 1
                continue
            j1, j2 = j1.pop(), j2.pop()
            fe, ve, te = entering(frm, j1), leaving(vr, j1), leaving(to, j2)
            if not fe or not ve or not te or j2 not in gid:
                stats['skipped'] += 1
                continue
            if typ == 'only':
                g = gid[j1]
                for f in fe:
                    for t in range(first[g], first[g + 1]):
                        if t not in ve:
                            ban(f, t, modes)
            complex_r.append((1 if typ == 'only' else 0, modes, fe, way_index[vr], gid[j2], te))
            stats['restrictions'] += 1
            stats['via_way'] += 1

    # 4. Rejilla para encontrar la calle más cercana a un punto
    gx0, gy0 = min(lon) if N else 0, min(lat) if N else 0
    cell = round(grid_deg * 1e6)
    gw = (max(lon) - gx0) // cell + 1 if N else 1
    gh = (max(lat) - gy0) // cell + 1 if N else 1
    cells = {}
    for k, e in enumerate(E):
        if twin[k] != 0xFFFFFFFF and twin[k] < k:
            continue  # basta una de las dos gemelas
        pts = [(lon[e[0]], lat[e[0]])] + [(round(x * 1e6), round(y * 1e6)) for x, y in e[5]] + [(lon[e[1]], lat[e[1]])]
        seen = set()
        for i in range(len(pts)):
            a = pts[i]
            b = pts[i + 1] if i + 1 < len(pts) else a
            steps = max(1, int(max(abs(b[0] - a[0]), abs(b[1] - a[1])) / (cell / 2)))
            for s in range(steps + 1):
                x = a[0] + (b[0] - a[0]) * s / steps
                y = a[1] + (b[1] - a[1]) * s / steps
                c = int((y - gy0) // cell) * gw + int((x - gx0) // cell)
                if c not in seen:
                    seen.add(c)
                    cells.setdefault(c, []).append(k)
    cell_start = array('I', [0] * (gw * gh + 1))
    cell_edges = array('I')
    for c in range(gw * gh):
        lst = cells.get(c, [])
        cell_edges.extend(lst)
        cell_start[c + 1] = len(cell_edges)

    # 5. Escribir routing.bin
    W = len(way_attr)
    shape_start = array('I', [0])
    shape_lon, shape_lat = array('i'), array('i')
    e_from, e_to, e_len, e_way, e_acc = array('I'), array('I'), array('f'), array('I'), array('B')
    for k, e in enumerate(E):
        e_from.append(e[0])
        e_to.append(e[1])
        e_len.append(e[2])
        e_way.append(e[3])
        e_acc.append(e[4] | (0x80 if e[6] else 0) | island[k])
        for x, y in e[5]:
            shape_lon.append(round(x * 1e6))
            shape_lat.append(round(y * 1e6))
        shape_start.append(len(shape_lon))
    w_name, w_ref, w_dest, w_dest_b, w_lf, w_lb = array('I'), array('I'), array('I'), array('I'), array('I'), array('I')
    w_cls, w_maxf, w_maxb, w_flags, w_dur = array('B'), array('B'), array('B'), array('H'), array('H')
    for a in way_attr:
        w_name.append(a[0]); w_ref.append(a[1]); w_cls.append(a[2]); w_flags.append(a[3]); w_dest.append(a[4])
        w_lf.append(a[5]); w_lb.append(a[6]); w_maxf.append(min(255, a[7])); w_maxb.append(min(255, a[8])); w_dest_b.append(a[10])
        d = 0
        if a[9]:
            m = re.match(r'^(\d+):(\d+)', a[9])
            d = int(m.group(1)) * 60 + int(m.group(2)) if m else 0
        w_dur.append(min(65535, d))  # minutos de un ferri
    jn_node, jn_ref = array('I'), array('I')
    for osm, ref in rd.junction_ref.items():
        if osm in gid:
            jn_node.append(gid[osm]); jn_ref.append(strings(ref))
    ban_list = sorted(bans.items())
    b_from, b_to, b_modes = array('I'), array('I'), array('B')
    for (f, t), m in ban_list:
        b_from.append(f); b_to.append(t); b_modes.append(m)
    # Restricciones con vía intermedia: [tipo, modos, nFrom, nTo, way, nodo final, from..., to...]
    cx = array('I')
    for typ, m, fe, wv, j2, te in complex_r:
        cx.extend([typ, m, len(fe), len(te), wv, j2] + fe + te)
    blob = '\0'.join(strings.items).encode('utf-8')

    sections = [
        ('node_lon', lon), ('node_lat', lat), ('node_flags', nflags), ('first_out', first),
        ('edge_to', e_to), ('edge_from', e_from), ('edge_len', e_len), ('edge_way', e_way), ('edge_acc', e_acc),
        ('edge_twin', twin), ('shape_start', shape_start), ('shape_lon', shape_lon), ('shape_lat', shape_lat),
        ('way_name', w_name), ('way_ref', w_ref), ('way_dest', w_dest), ('way_dest_b', w_dest_b), ('way_lanes_f', w_lf), ('way_lanes_b', w_lb),
        ('way_cls', w_cls), ('way_max_f', w_maxf), ('way_max_b', w_maxb), ('way_flags', w_flags), ('way_ferry_min', w_dur),
        ('junction_node', jn_node), ('junction_ref', jn_ref), ('ban_from', b_from), ('ban_to', b_to), ('ban_modes', b_modes),
        ('complex', cx), ('cell_start', cell_start), ('cell_edges', cell_edges), ('strings', blob),
    ]
    head = json.dumps({'format': FORMAT, 'nodes': N, 'edges': len(E), 'ways': W, 'grid': [gx0, gy0, cell, gw, gh],
                       'classes': CLASSES, 'sections': [s for s, _ in sections]}).encode()
    body, toc = bytearray(), []
    for nm, data in sections:
        raw = data if isinstance(data, (bytes, bytearray)) else data.tobytes()
        while len(body) % 8:
            body.append(0)
        toc.append((len(body), len(raw)))
        body += raw
    headpad = head + b' ' * ((-len(head)) % 8)
    out_bin = bytearray(b'ATJR') + struct.pack('<II', FORMAT, len(headpad)) + headpad
    out_bin += struct.pack('<I', len(toc)) + b''.join(struct.pack('<II', o, l) for o, l in toc)
    while len(out_bin) % 8:
        out_bin.append(0)
    # Las posiciones de la tabla son relativas al inicio del cuerpo, que empieza alineado a 8 bytes
    out_bin += body

    # 6. Índice de búsqueda
    names = Strings()
    places = [[names(n), k, round(p[0] * 1e5), round(p[1] * 1e5), pop] for n, k, p, pop in rd.places]

    def near_place(p):
        best, bd = '', 1e18
        for n, k, q, _ in rd.places:
            if k > 4:
                continue
            d = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2
            if d < bd:
                best, bd = n, d
        return best

    streets = {}
    for wid, ids, coords, a in rd.ways:
        if not a['name'] or a['cls'] in (CLS['ferry'],):
            continue
        key = a['name']
        mid = coords[len(coords) // 2]
        lst = streets.setdefault(key, [])
        for s in lst:  # mismo nombre a menos de 1,5 km: la misma calle
            if hav(s['p'], mid) < 1500:
                s['n'] += 1
                s['len'] += len(coords)
                if len(coords) > s['best']:
                    s['p'], s['best'] = mid, len(coords)
                break
        else:
            lst.append({'p': mid, 'n': 1, 'len': len(coords), 'best': len(coords)})
    street_rows = []
    for nm, lst in streets.items():
        for s in lst:
            street_rows.append([names(nm), round(s['p'][0] * 1e5), round(s['p'][1] * 1e5), names(near_place(s['p']))])
    addr_rows = [[names(st), hn, round(p[0] * 1e5), round(p[1] * 1e5), names(city)] for st, hn, p, city in rd.addresses]
    poi_rows = [[names(n), cat, round(p[0] * 1e5), round(p[1] * 1e5), info, oid] for n, cat, p, info, oid in rd.pois]
    search = {'v': 1, 'names': names.items, 'places': places, 'streets': street_rows, 'addresses': addr_rows, 'pois': poi_rows}

    os.makedirs(out, exist_ok=True)
    files = {}
    for fname, data in (('routing.bin.gz', bytes(out_bin)), ('search.json.gz', json.dumps(search, ensure_ascii=False, separators=(',', ':')).encode())):
        path = os.path.join(out, fname)
        with open(path, 'wb') as fh:
            fh.write(gzip.compress(data, 9, mtime=0))
        files[fname] = {'size': os.path.getsize(path), 'raw': len(data), 'sha256': hashlib.sha256(open(path, 'rb').read()).hexdigest()}
    b = rd.bbox
    region = {
        'format': FORMAT, 'id': rid, 'name': name, 'kind': kind,
        'version': (rd.newest or datetime.datetime.now(datetime.timezone.utc)).strftime('%Y-%m-%d') if rd.newest else None,
        'built': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d'),
        'bbox': [round(b[0], 5), round(b[1], 5), round(b[2], 5), round(b[3], 5)],
        'modes': ['car', 'moto', 'bike', 'foot'],
        'counts': {'nodes': N, 'edges': len(E), 'ways': W, 'bans': len(ban_list), 'viaWay': len(complex_r), 'restrictionsNotRoutable': stats['not_routable'], 'restrictionsMalformed': stats['malformed'], 'restrictionsUnresolved': stats['skipped'],
                   'streets': len(street_rows), 'addresses': len(addr_rows), 'pois': len(poi_rows), 'places': len(places)},
        'files': files,
        'attribution': '© colaboradores de OpenStreetMap (ODbL)',
        'source': os.path.basename(src),
    }
    with open(os.path.join(out, 'region.json'), 'w') as fh:
        json.dump(region, fh, ensure_ascii=False, indent=1)
    print(json.dumps(region['counts']), file=sys.stderr)
    return region


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('pbf')
    ap.add_argument('out')
    ap.add_argument('--id', required=True)
    ap.add_argument('--name', required=True)
    ap.add_argument('--kind', default='region')
    a = ap.parse_args()
    build(a.pbf, a.out, a.id, a.name, a.kind)
