#!/usr/bin/env python3
"""Lugares y municipios de Overture Maps para uno o varios países, en JSON por líneas.

Uso: overture.py <carpeta> <CC,CC,…|mundo> [--release AAAA-MM-DD.N] [--anterior]
  <carpeta>/ov-<CC>.ndjson    lugares (con todas las fuentes que los respaldan y su fecha)
  <carpeta>/mun-<CC>.ndjson   municipios con su contorno simplificado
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
    if cc:
        sel += ' AND addresses[1].country IN (' + ','.join(f"'{c}'" for c in cc) + ')'
    con.execute(f"COPY ({sel}) TO '{a.out}/ov' (FORMAT json, PARTITION_BY (cc), OVERWRITE_OR_IGNORE, FILENAME_PATTERN 'p{{i}}')")
    for d in sorted(os.listdir(f'{a.out}/ov')):
        c = d.split('=')[-1]
        with open(f'{a.out}/ov-{c}.ndjson', 'wb') as f:
            for x in sorted(os.listdir(f'{a.out}/ov/{d}')):
                with open(f'{a.out}/ov/{d}/{x}', 'rb') as g:
                    while b := g.read(1 << 24):
                        f.write(b)
                os.remove(f'{a.out}/ov/{d}/{x}')
    print(f'lugares: {time.time() - t0:.0f} s', flush=True)
    A = a.areas or f'{base}/theme=divisions/type=division_area/*'
    # El municipio es el nivel administrativo más fino con contorno: «localadmin» donde existe y, si no, «locality»
    q = f"""SELECT country AS cc, subtype AS k, division_id AS id, coalesce(names.common['es'][1], names.primary) AS n, names.primary AS n0, region AS r,
      ST_AsGeoJSON(ST_SimplifyPreserveTopology(geometry, 0.0006)) AS g FROM read_parquet('{A}', hive_partitioning=1)
      WHERE subtype IN ('localadmin','locality','county','region') AND class='land'"""
    if cc:
        q += ' AND country IN (' + ','.join(f"'{c}'" for c in cc) + ')'
    try:
        con.execute(f"COPY ({q}) TO '{a.out}/mun' (FORMAT json, PARTITION_BY (cc), OVERWRITE_OR_IGNORE, FILENAME_PATTERN 'p{{i}}')")
        for d in sorted(os.listdir(f'{a.out}/mun')):
            c = d.split('=')[-1]
            with open(f'{a.out}/mun-{c}.ndjson', 'wb') as f:
                for x in sorted(os.listdir(f'{a.out}/mun/{d}')):
                    f.write(open(f'{a.out}/mun/{d}/{x}', 'rb').read())
    except Exception as e:  # noqa: BLE001
        print('Municipios no disponibles:', str(e)[:300], file=sys.stderr)
    open(f'{a.out}/release.txt', 'w').write(rel)
    print(f'versión {rel}, total {time.time() - t0:.0f} s')


if __name__ == '__main__':
    main()
