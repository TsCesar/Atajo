#!/usr/bin/env python3
"""Reparte un país en zonas que un móvil pueda cargar y prepara el recorte con osmium.

Uso: zonas.py <CC> <nombre> <mun-CC.ndjson> <densidad.json> <salida>
  <salida>/zonas.json      zonas: identificador, nombre, región a la que pertenecen y recuadro
  <salida>/osmium.json     configuración de `osmium extract`
  <salida>/z-<id>.geojson  contorno con margen, para recortar el mapa

Un país pequeño es una zona. Uno grande se divide por sus regiones; si una región es demasiado grande se parte por
donde se reparte la mitad de sus cruces, y si son muchas y pequeñas se juntan las vecinas. En España, provincias.
"""
import json, math, re, sys, unicodedata
from shapely.geometry import shape, mapping, box, MultiPolygon, Point
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely import make_valid, STRtree

MAX = 560_000   # cruces por zona: unos 1,5 millones de tramos, 100-130 MB en memoria
KM2 = 450_000   # y, en el norte, superficie: allí pesan los lagos, no las calles (Nunavut entero pasaba de los 2 GB de un fichero publicado)
MARGIN = 0.03   # unos 3 km: las vías de la frontera quedan enteras en las dos zonas
PROVINCES = {'ES'}  # el nivel habitual es la provincia


def slug(s):
    s = unicodedata.normalize('NFD', s.lower())
    return re.sub(r'[^a-z0-9]+', '-', ''.join(c for c in s if unicodedata.category(c) != 'Mn')).strip('-')[:40]


def outline(g):
    """Contorno a grandes rasgos (1 km), para saber en qué zona está un punto sin cargar su mapa."""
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
    g = g.simplify(0.01)
    ps = sorted([g] if g.geom_type == 'Polygon' else list(g.geoms), key=lambda p: -p.area)
    return [enc(p.exterior.coords) for p in ps[:25] if p.area > 0.0004 or p is ps[0]]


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
        res.append({'id': i, 'nombre': z['name'], 'region': z['parent'], 'bbox': [round(v, 4) for v in (x0, y0, x1, y1)], 'cruces': z['w'], 'contorno': outline(polys(z['g']))})
    json.dump({'extracts': ext}, open(f'{out}/osmium.json', 'w'))
    json.dump({'cc': cc, 'nombre': name, 'cruces': total, 'zonas': res}, open(f'{out}/zonas.json', 'w'), ensure_ascii=False, indent=1)
    print(f'{cc}: {total} cruces en {len(res)} zonas; la mayor, {max(r["cruces"] for r in res)}')


main()
