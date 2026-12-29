#!/usr/bin/env python3
"""Lugares y municipios de Overture Maps para uno o varios países, en JSON por líneas.

Uso: overture.py <carpeta> <CC,CC,…|mundo> [--release AAAA-MM-DD.N] [--anterior]
  <carpeta>/ov-<CC>.ndjson    lugares (con todas las fuentes que los respaldan y su fecha)
  <carpeta>/mun-<CC>.ndjson   municipios con su contorno simplificado
  <carpeta>/pais-<CC>.ndjson  el país entero con sus aguas (y los territorios de --tambien), a grandes rasgos: para zonas.py
  <carpeta>/release.txt       versión usada
La copia pública está en S3, sin cuenta ni clave. `--anterior` usa la penúltima versión (para probar la
detección de cambios con datos reales).
"""
import argparse, os, re, sys, time, urllib.request
import duckdb


def releases():
    u = 'https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/'
    x = urllib.request.urlopen(u, timeout=60).read().decode()
    r = sorted(re.findall(r'<Prefix>release/(\d{4}-\d\d-\d\d\.\d+)/</Prefix>', x))
    if not r:
        raise SystemExit('No se han podido listar las versiones de Overture')
    return r


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('out'); ap.add_argument('paises')
    ap.add_argument('--release', default=''); ap.add_argument('--anterior', action='store_true')
    ap.add_argument('--places', default='', help='parquet local (pruebas)'); ap.add_argument('--areas', default='')
    ap.add_argument('--bbox', default='', help='oeste,sur,este,norte: solo se leen los trozos de S3 de esa zona')
    ap.add_argument('--solo-contornos', action='store_true', help='solo municipios y regiones')
    ap.add_argument('--tambien', default=os.environ.get('TAMBIEN', ''), help='territorios con código propio que van en los datos del país: FI con AX')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    rel = a.release or ('local' if a.places else releases()[-2 if a.anterior else -1])
    con = duckdb.connect()
    if not a.places:
        con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'")
    con.execute("INSTALL spatial; LOAD spatial; SET preserve_insertion_order=false; SET memory_limit='11GB'")
    base = f's3://overturemaps-us-west-2/release/{rel}'
    P = a.places or f'{base}/theme=places/type=place/*'
    cols = {r[0]: r[1] for r in con.execute(f"DESCRIBE SELECT * FROM read_parquet('{P}', hive_partitioning=1) LIMIT 0").fetchall()}
    has = lambda c: c in cols
    cc = [] if a.paises == 'mundo' else [c.strip().upper() for c in a.paises.split(',') if re.fullmatch(r'[A-Za-z]{2}', c.strip())]
    cat = 'taxonomy.primary' if has('taxonomy') else 'categories.primary' if has('categories') else 'NULL'
    st = 'CAST(operating_status AS VARCHAR)' if has('operating_status') else 'NULL'
    basic = 'basic_category' if has('basic_category') else 'NULL'
    t0 = time.time()
    sel = f"""SELECT id, names.primary AS n, round(bbox.xmin,5) AS x, round(bbox.ymin,5) AS y, coalesce({cat}, {basic}) AS c, round(confidence,2) AS q, {st} AS s,
      addresses[1].freeform AS a, addresses[1].locality AS l, addresses[1].postcode AS pc, addresses[1].country AS cc, phones[1] AS p, websites[1] AS w,
      brand.names.primary AS b, list_distinct(list_transform(list_filter(sources, s -> coalesce(s.property, '') = ''), s -> s.dataset)) AS f,
      left(list_max(list_transform(list_filter(sources, s -> coalesce(s.property, '') = ''), s -> s.update_time)),7) AS d,
      CASE WHEN {st} IS NULL OR {st} = 'open' THEN NULL ELSE coalesce(list_filter(sources, s -> s.property = '/properties/operating_status')[1].dataset, sources[1].dataset) END AS sd
      FROM read_parquet('{P}', hive_partitioning=1) WHERE names.primary IS NOT NULL"""
    box = [float(x) for x in a.bbox.split(',')] if a.bbox else None
    if box:
        near = f" AND bbox.xmin BETWEEN {box[0] - .2} AND {box[2] + .2} AND bbox.ymin BETWEEN {box[1] - .2} AND {box[3] + .2}"
        sel += near
    if not cc:
        cc = [r[0] for r in con.execute(f"SELECT DISTINCT addresses[1].country FROM read_parquet('{P}', hive_partitioning=1)").fetchall() if r[0] and re.fullmatch('[A-Z]{2}', r[0])]
    if a.solo_contornos:
        pass
    elif len(cc) == 1:
        con.execute(f"COPY ({sel} AND addresses[1].country = '{cc[0]}') TO '{a.out}/ov-{cc[0]}.ndjson' (FORMAT json)")
    else:
        # Varios países: una sola lectura de S3 y un fichero por país
        lista = ','.join(f"'{c}'" for c in cc)
        con.execute(f"CREATE TEMP TABLE t AS {sel} AND addresses[1].country IN ({lista})")
        for c in cc:
            con.execute(f"COPY (SELECT * FROM t WHERE cc = '{c}') TO '{a.out}/ov-{c}.ndjson' (FORMAT json)")
        con.execute('DROP TABLE t')
    print(f'lugares: {time.time() - t0:.0f} s', flush=True)
    A = a.areas or f'{base}/theme=divisions/type=division_area/*'
    # Todos los niveles con contorno; cuál es «el municipio» de cada sitio lo decide municipios.ts. A algunos de la costa
    # (Málaga, Mataró) solo les ponen el contorno con su mar: se usa ese cuando no hay el de tierra
    dentro = f" AND bbox.xmin <= {box[2] + .2} AND bbox.xmax >= {box[0] - .2} AND bbox.ymin <= {box[3] + .2} AND bbox.ymax >= {box[1] - .2}" if box else ''
    src = f"read_parquet('{A}', hive_partitioning=1) WHERE subtype IN ('localadmin','locality','county','region'){dentro}"
    q = f"""SELECT country AS cc, subtype AS k, division_id AS id, coalesce(map_extract(names.common, 'es')[1], names.primary) AS n, names.primary AS n0, region AS r,
      ST_AsGeoJSON(ST_SimplifyPreserveTopology(geometry, 0.0006)) AS g FROM {src}
      AND (class = 'land' OR division_id NOT IN (SELECT division_id FROM {src} AND class = 'land' AND division_id IS NOT NULL))"""
    try:
        con.execute(f"CREATE TEMP TABLE m AS {q} AND country IN ({','.join(repr(c) for c in cc)})")
        for c in cc:
            con.execute(f"COPY (SELECT * FROM m WHERE cc = '{c}') TO '{a.out}/mun-{c}.ndjson' (FORMAT json)")
    except Exception as e:  # noqa: BLE001
        print('Municipios no disponibles:', str(e)[:300], file=sys.stderr)
    if a.solo_contornos or os.environ.get('CONSERVAR'):
        # El país entero, con sus aguas: dice si es suyo lo que no cae en ninguna de sus divisiones
        also = [c for c in a.tambien.upper().split(',') if re.fullmatch('[A-Z]{2}', c)]
        for c in cc:
            con.execute(f"""COPY (SELECT country AS cc, subtype AS k, class AS c, coalesce(map_extract(names.common, 'es')[1], names.primary) AS n,
              ST_AsGeoJSON(ST_SimplifyPreserveTopology(geometry, 0.002)) AS g FROM read_parquet('{A}', hive_partitioning=1)
              WHERE subtype IN ('country','dependency') AND country IN ({','.join(repr(x) for x in [c, *also])})) TO '{a.out}/pais-{c}.ndjson' (FORMAT json)""")
    open(f'{a.out}/release.txt', 'w').write(rel)
    print(f'versión {rel}, total {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
