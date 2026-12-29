#!/usr/bin/env python3
"""Reparte un país en zonas que un móvil pueda cargar y prepara el recorte con osmium.

Uso: zonas.py <CC> <nombre> <mun-CC.ndjson> <densidad.json> <salida>
  <salida>/zonas.json      zonas: identificador, nombre, región a la que pertenecen y recuadro
  <salida>/osmium.json     configuración de `osmium extract`
  <salida>/z-<id>.geojson  contorno con margen, para recortar el mapa

Un país pequeño es una zona. Uno grande se divide por sus regiones; si una región es demasiado grande se parte por
donde se reparte la mitad de sus cruces, y si son muchas y pequeñas se juntan las vecinas. En España, provincias.

Las divisiones no siempre cubren el país: Ceuta y Melilla no son provincias, y de Maldivas solo constaban unos atolones, sin la capital. Por eso
lo que tiene calles y no cae en ninguna se añade después, si es del país (pais-CC.ndjson, junto a los municipios): véase `rescue`.
"""
import json, math, os, re, sys, unicodedata
from shapely.geometry import shape, mapping, box, MultiPolygon, Point
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely import make_valid, STRtree

MAX = 560_000   # cruces por zona: unos 1,5 millones de tramos, 100-130 MB en memoria
KM2 = 450_000   # y, en el norte, superficie: allí pesan los lagos, no las calles (Nunavut entero pasaba de los 2 GB de un fichero publicado)
MARGIN = 0.03   # unos 3 km: las vías de la frontera quedan enteras en las dos zonas
PROVINCES = {'ES'}  # el nivel habitual es la provincia
FAR = 0.35      # más allá de unos 35 km, lo que no cae en ninguna división va en su propia zona y no estira la más cercana
CELL = 0.025    # media celda de densidad.json
TOWNS = None


def slug(s):
    s = unicodedata.normalize('NFD', s.lower())
    return re.sub(r'[^a-z0-9]+', '-', ''.join(c for c in s if unicodedata.category(c) != 'Mn')).strip('-')[:40]


def outline(g, cells=()):
    """Contorno a grandes rasgos (1 km), para saber en qué zona está un punto sin cargar su mapa. De un archipiélago van las islas con calles,
    primero las que más tienen: por superficie se perdían Miami Beach o Patmos detrás de islotes vacíos."""
    def enc(ring):
        o, pa, pb = '', 0, 0
        for x, y in ring:
            for v, p in ((round(y * 100), pa), (round(x * 100), pb)):
                d = v - p; d = ~(d << 1) if d < 0 else d << 1
                while d >= 32:
                    o += chr((32 | (d & 31)) + 63); d >>= 5
                o += chr(d + 63)
            pa, pb = round(y * 100), round(x * 100)
        return o
    ps = [g] if g.geom_type == 'Polygon' else list(g.geoms)
    if len(ps) > 1 and cells:
        w = [0] * len(ps); t = STRtree(ps); c = [Point(x, y) for x, y, _ in cells]
        a, b = t.query_nearest(c, max_distance=0.05, all_matches=False)
        for k, i in zip(a, b):
            w[i] += cells[k][2]
        top = max(range(len(ps)), key=lambda i: ps[i].area)
        ps = [ps[i] for i in sorted(range(len(ps)), key=lambda i: (i != top, -w[i], -ps[i].area)) if w[i] or ps[i].area > 0.0004][:80]
    else:
        ps = sorted(ps, key=lambda p: -p.area)[:80]
    out = []
    for p in ps:
        q = p.simplify(0.01)
        if q.geom_type != 'Polygon' or q.area < 0.0002:  # un islote: su recuadro, que un triángulo de 1 km no lo recoge
            x0, y0, x1, y1 = p.bounds; q = box(x0 - .005, y0 - .005, x1 + .005, y1 + .005)
        out.append(enc(q.exterior.coords))
    return out


def biggest(g):
    """La mayor población que hay ahí, del nomenclátor de la aplicación."""
    global TOWNS
    if TOWNS is None:
        c = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../web/public/ciudades.json'), encoding='utf-8')); TOWNS = sorted(zip(c['p'], c['x'], c['y'], c['n']), key=lambda t: -t[0])
    x0, y0, x1, y1 = g.bounds
    return next((n.split('|')[0] for _, x, y, n in TOWNS if x0 - .03 <= x / 1000 <= x1 + .03 and y0 - .03 <= y / 1000 <= y1 + .03 and g.distance(Point(x / 1000, y / 1000)) < 0.03), '')


def rescue(zones, cells, lev, own):
    """Lo que tiene calles y no cae en ninguna zona. Si es una región entera (Ceuta), zona propia con su nombre; si queda cerca de una zona, o el
    país es una sola, se le suma; si no (San Andrés, a 700 km de Colombia), zona propia con el nombre de lo que haya allí."""
    tree = STRtree([z['g'] for z in zones]); pts = [Point(x, y) for x, y, _ in cells]
    inside = set(tree.query(pts, predicate='intersects')[0].tolist())
    out = [k for k in range(len(cells)) if k not in inside]
    if not out:
        return []
    a, d = tree.query_nearest([pts[k] for k in out], return_distance=True, all_matches=False)
    # El margen de cada zona ya recoge lo que asoma en la costa
    out = [out[i] for i, x in zip(a[0].tolist(), d.tolist()) if x > 0.02]
    if own is not None:
        own = prep(own); out = [k for k in out if own.intersects(pts[k])]
    left = {(round(cells[k][0] / 0.05 - .5), round(cells[k][1] / 0.05 - .5)): k for k in out}
    square = lambda k: box(cells[k][0] - CELL - .002, cells[k][1] - CELL - .002, cells[k][0] + CELL + .002, cells[k][1] + CELL + .002)
    said = []
    # 1. Regiones enteras que el reparto no tiene
    for r in lev['region'] + lev.get('country', []):
        if len(zones) < 2:
            break
        hit = tree.query(r['g'], predicate='intersects')
        if sum(zones[i]['g'].intersection(r['g']).area for i in hit) > 0.2 * r['g'].area:
            continue
        pr = prep(r['g'].buffer(0.02)); mine = [c for c, k in left.items() if pr.intersects(pts[k])]
        w = sum(cells[left[c]][2] for c in mine)
        if w >= 20:
            zones.append({'name': r['name'], 'parent': '', 'g': unary_union([r['g'], *[square(left[c]) for c in mine]]), 'w': w}); said.append((r['name'], w, 'zona propia'))
            for c in mine:
                del left[c]
    # 2. Lo demás, por grupos de celdas vecinas
    n0 = len(zones)
    while left:
        todo = [next(iter(left))]; g = []
        while todo:
            c = todo.pop()
            if c not in left:
                continue
            g.append(left.pop(c)); todo += [(c[0] + i, c[1] + j) for i in (-2, -1, 0, 1, 2) for j in (-2, -1, 0, 1, 2)]
        w = sum(cells[k][2] for k in g); shape_ = unary_union([square(k) for k in g])
        if w < 3:
            continue
        i = min(range(len(zones)), key=lambda i: zones[i]['g'].distance(shape_)); far = zones[i]['g'].distance(shape_); z = zones[i]
        name = next((x['name'] for l in ('region', 'county') for x in lev[l] if x['g'].distance(shape_) < 0.02 and sum(cells[k][2] for k in g if x['g'].distance(pts[k]) < 0.02) > w / 2), '') or biggest(shape_)
        if n0 == 1 or far <= FAR or w < 20 or not name:
            z['g'] = unary_union([z['g'], shape_]); z['w'] += w; said.append((name or 'sin nombre', w, f"a {far * 111:.0f} km, con {z['name']}"))
        else:
            zones.append({'name': name, 'parent': '', 'g': shape_, 'w': w}); said.append((name, w, 'zona propia'))
    return said


def km2(g):
    return g.area * 12_365 * math.cos(math.radians((g.bounds[1] + g.bounds[3]) / 2))


def polys(g):
    g = make_valid(g)
    if g.geom_type in ('Polygon', 'MultiPolygon'):
        return g
    p = [x for x in getattr(g, 'geoms', []) if x.geom_type in ('Polygon', 'MultiPolygon')]
    return unary_union(p) if p else MultiPolygon()


def main():
    cc, name, mun, dens, out = sys.argv[1:6]
    rows = [json.loads(l) for l in open(mun, encoding='utf-8')] if mun != '-' else []
    lev = {k: [] for k in ('region', 'county')}
    for r in rows:
        if r['k'] in lev and r.get('g'):
            g = polys(shape(json.loads(r['g']) if isinstance(r['g'], str) else r['g']))
            if not g.is_empty:
                lev[r['k']].append({'name': r['n'], 'code': r.get('r') or '', 'g': g})
    # Varias piezas de la misma división
    for k in lev:
        by = {}
        for x in lev[k]:
            by.setdefault((x['name'], x['code']), []).append(x['g'])
        lev[k] = [{'name': n, 'code': c, 'g': unary_union(g)} for (n, c), g in by.items()]
    cells = [(x / 20 + 0.025, y / 20 + 0.025, n) for x, y, n in json.load(open(dens))]
    total = sum(c[2] for c in cells)
    regions = {r['code']: r['name'] for r in lev['region']}
    base = lev['county'] if cc in PROVINCES and lev['county'] else lev['region']

    def weigh(items):
        t = STRtree([i['g'] for i in items]); pts = [Point(x, y) for x, y, _ in cells]
        for i in items:
            i['w'] = 0; i['c'] = []
        left = []
        for k, p in enumerate(pts):
            hit = [i for i in t.query(p, predicate='intersects')]
            if hit:
                items[hit[0]]['w'] += cells[k][2]; items[hit[0]]['c'].append(cells[k])
            else:
                left.append(k)
        # Lo que cae justo fuera (costa, frontera) va a la zona más cercana
        for k in left:
            i = items[t.nearest(pts[k])]
            if i['g'].distance(pts[k]) < 0.2:
                i['w'] += cells[k][2]; i['c'].append(cells[k])

    zones = []

    def split(g, c, label, parent, depth=0, tag=''):
        w = sum(x[2] for x in c)
        vast = total > MAX and g.bounds[1] > 48 and km2(g) > KM2
        if (w <= MAX and not vast) or depth > 6 or len(c) < 4:
            zones.append({'name': f'{label}{" " + tag if tag else ""}', 'parent': parent, 'g': g, 'w': w}); return
        x0, y0, x1, y1 = g.bounds
        k = math.cos(math.radians((y0 + y1) / 2)); ax = 0 if (x1 - x0) * k >= y1 - y0 else 1
        s = sorted(c, key=lambda p: p[ax]); acc = 0; cut = s[0][ax]
        for p in s:
            acc += p[2]
            if acc >= w / 2:
                cut = round(p[ax] * 20) / 20; break
        if w <= MAX:  # se parte por tamaño, no por calles
            cut = round((x0 + x1 if ax == 0 else y0 + y1) * 10) / 20
        a = g.intersection(box(x0 - 1, y0 - 1, cut, y1 + 1) if ax == 0 else box(x0 - 1, y0 - 1, x1 + 1, cut))
        b = g.intersection(box(cut, y0 - 1, x1 + 1, y1 + 1) if ax == 0 else box(x0 - 1, cut, x1 + 1, y1 + 1))
        n = ('oeste', 'este') if ax == 0 else ('sur', 'norte')
        for h, lbl in ((polys(a), n[0]), (polys(b), n[1])):
            if h.is_empty:
                continue
            side = [p for p in c if (p[ax] < cut) == (lbl in ('oeste', 'sur'))]
            split(h, side, label, parent, depth + 1, (tag + ' ' + lbl).strip())

    whole = unary_union([i['g'] for i in base]) if base else None
    if whole is None or whole.is_empty:
        xs, ys = [c[0] for c in cells], [c[1] for c in cells]; whole = box(min(xs) - .1, min(ys) - .1, max(xs) + .1, max(ys) + .1)
    if total <= MAX * 0.9 or len(base) < 2:
        split(whole, cells, name, '')
    else:
        weigh(base)
        small = [b for b in base if b['w'] > 0]
        if cc not in PROVINCES and len(small) > 24 and total / len(small) < MAX / 5:
            # Muchas regiones pequeñas: se juntan vecinas (siempre la más ligera con la vecina más ligera)
            groups = [{'m': [b], 'w': b['w'], 'g': b['g'], 'c': b['c']} for b in small]
            goal = max(3, math.ceil(total / (MAX * 0.6)))
            while len(groups) > goal:
                groups.sort(key=lambda g: g['w']); g = groups.pop(0)
                near = sorted(groups, key=lambda h: (round(h['g'].distance(g['g']), 2), h['w']))
                h = next((h for h in near[:8] if h['w'] + g['w'] <= MAX), None)
                if h is None:
                    groups.append(g); break
                h['m'] += g['m']; h['w'] += g['w']; h['c'] += g['c']; h['g'] = unary_union([h['g'], g['g']])
            for g in groups:
                top = sorted(g['m'], key=lambda b: -b['w'])[:2]
                split(g['g'], g['c'], ' y '.join(b['name'] for b in top) + (' y alrededores' if len(g['m']) > 2 else ''), '')
        else:
            for b in base:
                parent = regions.get(b['code'], '') if base is lev['county'] else ''
                split(b['g'], b['c'], b['name'], parent)
    zones = [z for z in zones if z['w'] >= 20 or len(zones) == 1]
    f = os.path.join(os.path.dirname(mun), os.path.basename(mun).replace('mun-', 'pais-'))
    if os.path.exists(f):
        P = [json.loads(l) for l in open(f, encoding='utf-8')]; own = unary_union([polys(shape(json.loads(r['g']) if isinstance(r['g'], str) else r['g'])) for r in P if r.get('g')])
        # Un territorio con código propio que viene en los datos del país (Åland en los de Finlandia) cuenta como una región más
        lev['country'] = [{'name': r['n'], 'g': polys(shape(json.loads(r['g']) if isinstance(r['g'], str) else r['g']))} for r in P if r['cc'] != cc and r['c'] == 'land' and r.get('g')]
        for n, w, how in rescue(zones, cells, lev, own if not own.is_empty else None):
            print(f'{cc}: fuera de las divisiones, {n}: {w} cruces, {how}')
    else:
        print(f'{cc}: sin el contorno del país no se busca lo que queda fuera de sus divisiones')
    seen = {}; ext = []; res = []
    for z in sorted(zones, key=lambda z: (z['parent'], z['name'])):
        i = f'{cc.lower()}-{slug(z["name"]) or "zona"}'; seen[i] = seen.get(i, 0) + 1
        if seen[i] > 1:
            i += f'-{seen[i]}'
        # Con el margen, lo que toca el meridiano 180 (Fiyi, Chukotka) se saldría del mapa
        g = polys(z['g'].simplify(0.002).buffer(MARGIN, quad_segs=2).intersection(box(-180, -90, 180, 90))); x0, y0, x1, y1 = g.bounds
        ps = [g] if g.geom_type == 'Polygon' else list(g.geoms)
        ext.append({'output': f'{i}.osm.pbf', 'output_format': 'pbf', 'multipolygon': [[[[round(x, 5), round(y, 5)] for x, y in r.coords] for r in [p.exterior, *p.interiors]] for p in ps]})
        json.dump({'type': 'FeatureCollection', 'features': [{'type': 'Feature', 'properties': {}, 'geometry': mapping(g)}]}, open(f'{out}/z-{i}.geojson', 'w'))
        res.append({'id': i, 'nombre': z['name'], 'region': z['parent'], 'bbox': [round(v, 4) for v in (x0, y0, x1, y1)], 'cruces': z['w'], 'contorno': outline(polys(z['g']), [c for c in cells if x0 <= c[0] <= x1 and y0 <= c[1] <= y1])})
    json.dump({'extracts': ext}, open(f'{out}/osmium.json', 'w'))
    json.dump({'cc': cc, 'nombre': name, 'cruces': total, 'zonas': res}, open(f'{out}/zonas.json', 'w'), ensure_ascii=False, indent=1)
    print(f'{cc}: {total} cruces en {len(res)} zonas; la mayor, {max(r["cruces"] for r in res)}')


main()
