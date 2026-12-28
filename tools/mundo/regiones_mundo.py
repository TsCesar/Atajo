#!/usr/bin/env python3
"""Regiones del mundo (comunidades, provincias, estados…) con sus nombres y su recuadro: web/public/regiones.json.

  regiones_mundo.py <salida.json>

Sale de las divisiones de Overture Maps (primer nivel administrativo de cada país; geoBoundaries y OpenStreetMap, ODbL). Sirve para
entender «Restaurantes en Toscana» o «Springfield, Illinois» sin preguntar a nadie. Una fila por región: país, nombres (el que se
enseña en español, el de allí, en inglés y la abreviatura oficial de los estados que la usan) y recuadro en centésimas de grado."""
import json, re, sys, unicodedata, urllib.request
import duckdb

x = urllib.request.urlopen('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/', timeout=60).read().decode()
rel = sorted(re.findall(r'<Prefix>release/(\d{4}-\d\d-\d\d\.\d+)/</Prefix>', x))[-1]
con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'")
A = f's3://overturemaps-us-west-2/release/{rel}/theme=divisions/type=division_area/*'
q = lambda s: con.execute(s).fetchall()
rows = q(f"""SELECT country, region, names.primary, names.common['es'], names.common['en'], names.rules, bbox.xmin, bbox.ymin, bbox.xmax, bbox.ymax
  FROM read_parquet('{A}', hive_partitioning=1) WHERE subtype = 'region' AND coalesce(class, 'land') = 'land' AND names.primary IS NOT NULL ORDER BY country, region, names.primary""")
fold = lambda s: re.sub(r'[^a-z0-9ñ]+', ' ', ''.join(c for c in unicodedata.normalize('NFD', s.lower().replace('ñ', '\1')) if not unicodedata.combining(c)).replace('\1', 'ñ')).strip()
out, por = [], {}
for cc, iso, prim, es, en, rules, x0, y0, x1, y1 in rows:
    if not cc or x1 - x0 > 180: continue
    names = []
    # En los países que escriben la abreviatura en las direcciones («Austin, TX»), también sirve
    corto = iso.split('-')[1] if iso and cc in ('US', 'CA', 'AU', 'BR') and '-' in iso else None
    for n in [es, prim, en, corto]:
        n = (n or '').strip()
        if n and fold(n) and fold(n) not in map(fold, names): names.append(n[0].upper() + n[1:])
    if not names: continue
    k = (cc, fold(names[0]))
    b = [round(v * 100) for v in (x0, y0, x1, y1)]
    if k in por: o = por[k]['b']; por[k]['b'] = [min(o[0], b[0]), min(o[1], b[1]), max(o[2], b[2]), max(o[3], b[3])]; continue
    por[k] = {'c': cc, 'n': names, 'b': b}; out.append(por[k])
j = {'v': 1, 'overture': rel, 'c': ' '.join(r['c'] for r in out), 'n': ['|'.join(r['n']) for r in out], 'b': [v for r in out for v in r['b']]}
json.dump(j, open(sys.argv[1], 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'regiones de', len({r['c'] for r in out}), 'países', file=sys.stderr)
