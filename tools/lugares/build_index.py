#!/usr/bin/env python3
"""Índice abierto de lugares de España para Universal Search.

Fuente: el tema «places» de Overture Maps Foundation (copia pública en S3, sin cuenta ni clave). Reúne
datos de Meta, Microsoft, Foursquare, AllThePlaces y otros; no contiene datos de OpenStreetMap, así que
completa lo que falta en OSM (comercios pequeños, negocios rurales). Licencias: CDLA-Permissive-2.0 y,
para lo que viene de Foursquare, Apache-2.0 (se publican ambas junto a los datos).

Salida (carpeta --out/es):
  index.json            celdas con su recuadro y número de lugares, versión de Overture y licencias
  c/<celda>.json        lugares de una celda: [nombre, lon, lat, categoría, confianza, dirección,
                        localidad, código postal, teléfono, web, marca, fuente, estado]
  categorias.json       recuento por categoría (para traducirlas en la app)
  muestras.json         comprobaciones de cobertura (p. ej. kartings cerca de León)
  resumen.json          totales, fuentes, confianza y tiempos

La app descarga index.json una vez y, al buscar, solo las celdas de alrededor (unos cientos de KB).
"""
import argparse
import json
import math
import os
import sys
import time
import urllib.request
from collections import Counter

DEFAULT_RELEASE = '2026-12-16.0'
# Península, Baleares, Ceuta y Melilla; Canarias aparte. Se filtra además por país = ES.
ROOTS = {
    'p': (-9.6, 35.1, 4.6, 44.0),
    'c': (-18.4, 27.4, -13.1, 29.6),
}
MAX_PER_CELL = 2500
MAX_DEPTH = 18


def latest_release():
    try:
        with urllib.request.urlopen('https://labs.overturemaps.org/data/releases.json', timeout=30) as r:
            return json.load(r)['latest']
    except Exception as e:  # noqa: BLE001
        print(f'No se pudo leer la última versión ({e}); se usa {DEFAULT_RELEASE}', file=sys.stderr)
        return DEFAULT_RELEASE


def columns(con, src):
    """Nombres de columnas disponibles (el esquema de Overture cambia entre versiones)."""
    rows = con.execute(f"DESCRIBE SELECT * FROM read_parquet('{src}', hive_partitioning=1) LIMIT 0").fetchall()
    return {r[0]: r[1] for r in rows}


def select_list(cols):
    has = lambda c: c in cols  # noqa: E731
    sel = ["names.primary AS name", "bbox.xmin AS lon", "bbox.ymin AS lat"]
    if has('taxonomy'):
        sel.append("taxonomy.primary AS cat")
    elif has('categories'):
        sel.append("categories.primary AS cat")
    else:
        sel.append("NULL AS cat")
    sel.append("basic_category AS basic" if has('basic_category') else "NULL AS basic")
    sel.append("confidence AS conf" if has('confidence') else "NULL AS conf")
    sel.append("CAST(operating_status AS VARCHAR) AS status" if has('operating_status') else "NULL AS status")
    if has('addresses'):
        sel += ["addresses[1].freeform AS addr", "addresses[1].locality AS loc", "addresses[1].postcode AS pc",
                "addresses[1].country AS country"]
    else:
        sel += ["NULL AS addr", "NULL AS loc", "NULL AS pc", "NULL AS country"]
    sel.append("phones[1] AS phone" if has('phones') else "NULL AS phone")
    sel.append("websites[1] AS web" if has('websites') else "NULL AS web")
    sel.append("brand.names.primary AS brand" if has('brand') else "NULL AS brand")
    sel.append("sources[1].dataset AS src" if has('sources') else "NULL AS src")
    return ', '.join(sel)


def r5(x):
    return round(float(x), 5)


def clean_web(w):
    if not w:
        return None
    w = w.strip()
    for p in ('https://', 'http://'):
        if w.lower().startswith(p):
            w = w[len(p):]
    w = w.rstrip('/')
    return w[:120] or None


def split(items, box, depth, key, out):
    if len(items) <= MAX_PER_CELL or depth >= MAX_DEPTH:
        out.append((key, box, items))
        return
    x0, y0, x1, y1 = box
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    quads = [[], [], [], []]
    for it in items:
        q = (1 if it[1] >= mx else 0) + (2 if it[2] < my else 0)
        quads[q].append(it)
    boxes = [(x0, my, mx, y1), (mx, my, x1, y1), (x0, y0, mx, my), (mx, y0, x1, my)]
    for q in range(4):
        if quads[q]:
            split(quads[q], boxes[q], depth + 1, key + str(q), out)


def haversine(a, b):
    la1, lo1, la2, lo2 = map(math.radians, (a[1], a[0], b[1], b[0]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='out')
    ap.add_argument('--release', default='')
    ap.add_argument('--min-conf', type=float, default=0.3)
    ap.add_argument('--parquet', default='', help='fichero local ya descargado (pruebas)')
    args = ap.parse_args()

    import duckdb  # noqa: PLC0415

    t0 = time.time()
    release = args.release.strip() or latest_release()
    con = duckdb.connect()
    src = args.parquet or f's3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*'
    if src.startswith('s3://'):
        con.execute('INSTALL httpfs; LOAD httpfs;')
        con.execute("SET s3_region='us-west-2';")
    cols = columns(con, src)
    print('Columnas:', ', '.join(f'{k}:{v[:40]}' for k, v in cols.items()))
    sel = select_list(cols)
    boxes = ' OR '.join(
        f'(bbox.xmin BETWEEN {b[0]} AND {b[2]} AND bbox.ymin BETWEEN {b[1]} AND {b[3]})' for b in ROOTS.values())
    q = (f"SELECT {sel} FROM read_parquet('{src}', hive_partitioning=1) WHERE ({boxes}) "
         f"AND names.primary IS NOT NULL")
    if 'confidence' in cols:
        q += f' AND confidence >= {args.min_conf}'
    con.execute(f"COPY ({q}) TO 'es.parquet' (FORMAT parquet)")
    t1 = time.time()
    print(f'Descargado en {t1 - t0:.0f} s')

    rows = con.execute("SELECT * FROM 'es.parquet' WHERE country = 'ES'").fetchall()
    names = [d[0] for d in con.execute("DESCRIBE SELECT * FROM 'es.parquet'").fetchall()]
    ix = {n: i for i, n in enumerate(names)}
    total_box = con.execute("SELECT count(*) FROM 'es.parquet'").fetchone()[0]
    print(f'{len(rows)} lugares en España (de {total_box} en los recuadros)')

    cats = Counter()
    srcs = Counter()
    status = Counter()
    conf_hist = Counter()
    items = {k: [] for k in ROOTS}
    closed = 0
    for r in rows:
        st = (r[ix['status']] or '').lower()
        status[st or '(sin dato)'] += 1
        if st in ('permanently_closed', 'closed'):
            closed += 1
            continue
        lon, lat = r[ix['lon']], r[ix['lat']]
        root = next((k for k, b in ROOTS.items() if b[0] <= lon <= b[2] and b[1] <= lat <= b[3]), None)
        if not root:
            continue
        cat = r[ix['cat']] or r[ix['basic']] or ''
        cats[cat] += 1
        srcs[r[ix['src']] or '(sin dato)'] += 1
        conf = float(r[ix['conf']]) if r[ix['conf']] is not None else None
        conf_hist[f'{math.floor((conf or 0) * 10) / 10:.1f}'] += 1
        items[root].append((
            r[ix['name']].strip()[:120], r5(lon), r5(lat), cat, round(conf, 2) if conf is not None else None,
            (r[ix['addr']] or None), (r[ix['loc']] or None), (r[ix['pc']] or None), (r[ix['phone']] or None),
            clean_web(r[ix['web']]), (r[ix['brand']] or None), (r[ix['src']] or None), st or None,
        ))

    cells = []
    for k, b in ROOTS.items():
        split(items[k], b, 0, k, cells)

    base = os.path.join(args.out, 'es')
    os.makedirs(os.path.join(base, 'c'), exist_ok=True)
    index = []
    for key, box, its in cells:
        its.sort(key=lambda it: (it[0].lower(), it[1], it[2]))
        local = sorted({it[3] for it in its})
        cix = {c: i for i, c in enumerate(local)}
        rows_out = []
        for it in its:
            row = list(it)
            row[3] = cix[it[3]]
            while row and row[-1] is None:
                row.pop()
            rows_out.append(row)
        with open(os.path.join(base, 'c', f'{key}.json'), 'w', encoding='utf-8') as f:
            json.dump({'v': 1, 'id': key, 'bbox': [r5(x) for x in box], 'cats': local, 'p': rows_out}, f,
                      ensure_ascii=False, separators=(',', ':'))
        index.append([key, *[r5(x) for x in box], len(its)])

    built = time.strftime('%Y-%m-%d', time.gmtime())
    meta = {
        'v': 1, 'release': release, 'built': built, 'fields': [
            'nombre', 'lon', 'lat', 'categoria', 'confianza', 'direccion', 'localidad', 'cp', 'telefono', 'web', 'marca',
            'fuente', 'estado'],
        'license': 'CDLA-Permissive-2.0; Apache-2.0 (Foursquare)',
        'attribution': 'Overture Maps Foundation (overturemaps.org): Meta, Microsoft, Foursquare, AllThePlaces y otras fuentes',
        'minConfidence': args.min_conf, 'cells': index,
    }
    with open(os.path.join(base, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    with open(os.path.join(base, 'categorias.json'), 'w', encoding='utf-8') as f:
        json.dump(cats.most_common(), f, ensure_ascii=False, indent=0)

    # Muestras de cobertura: nombres que contienen ciertas palabras cerca de un punto
    checks = [
        ('kart', (-5.5706, 42.5987), 40000),  # León
        ('karting', (-3.7038, 40.4168), 40000),  # Madrid
        ('mercadona', (-5.5706, 42.5987), 15000),
        ('hospital', (-5.5706, 42.5987), 15000),
    ]
    samples = []
    allit = [it for k in items for it in items[k]]
    for word, at, radius in checks:
        hits = [it for it in allit if word in it[0].lower() and haversine(at, (it[1], it[2])) <= radius]
        hits.sort(key=lambda it: haversine(at, (it[1], it[2])))
        samples.append({'palabra': word, 'cerca_de': at, 'radio_m': radius, 'total': len(hits),
                        'lugares': [{'nombre': it[0], 'lon': it[1], 'lat': it[2], 'categoria': it[3], 'confianza': it[4],
                                     'direccion': it[5], 'localidad': it[6], 'fuente': it[11],
                                     'distancia_m': round(haversine(at, (it[1], it[2])))} for it in hits[:25]]})
    with open(os.path.join(base, 'muestras.json'), 'w', encoding='utf-8') as f:
        json.dump(samples, f, ensure_ascii=False, indent=1)

    sizes = [os.path.getsize(os.path.join(base, 'c', f'{c[0]}.json')) for c in index]
    summary = {
        'release': release, 'built': built, 'segundos_descarga': round(t1 - t0), 'segundos_total': round(time.time() - t0),
        'lugares_recuadros': total_box, 'lugares_es': len(rows), 'cerrados_descartados': closed,
        'lugares_indice': sum(c[-1] for c in index), 'celdas': len(index),
        'bytes_celdas': sum(sizes), 'bytes_celda_max': max(sizes) if sizes else 0,
        'fuentes': srcs.most_common(), 'estado': status.most_common(), 'confianza': sorted(conf_hist.items()),
        'categorias_distintas': len(cats), 'columnas': list(cols),
    }
    with open(os.path.join(base, 'resumen.json'), 'w', encoding='utf-8') as f:
        json.dump(summary, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: v for k, v in summary.items() if k not in ('fuentes', 'estado', 'confianza', 'columnas')}))


if __name__ == '__main__':
    main()
