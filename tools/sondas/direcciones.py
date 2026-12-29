#!/usr/bin/env python3
"""RC5, §7.2: ¿sirven las direcciones de Overture (tema «addresses», cada país con su catastro o su callejero oficial) para situar lo que los registros dan sin posición?"""
import collections, json, re, sys, time, unicodedata
import duckdb
sys.path.insert(0, '../atlas')
from overture import releases  # noqa: E402
from oficiales import jcyl  # noqa: E402
con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET memory_limit='10GB'")
A = f"s3://overturemaps-us-west-2/release/{releases()[-1]}/theme=addresses/type=address/*"
t = time.time()
print(A); print(con.execute(f"DESCRIBE SELECT * FROM read_parquet('{A}', hive_partitioning=1) LIMIT 0").fetchall())
print('por país:', con.execute(f"SELECT country, count(*) n FROM read_parquet('{A}', hive_partitioning=1) GROUP BY 1 ORDER BY 2 DESC").fetchall(), f'{time.time() - t:.0f} s', flush=True)
t = time.time()
con.execute(f"""CREATE TABLE d AS SELECT round(bbox.xmin,6) x, round(bbox.ymin,6) y, street, number, unit, postcode, postal_city, list_transform(address_levels, l -> l.value) lv, sources[1].dataset ds
  FROM read_parquet('{A}', hive_partitioning=1) WHERE country = 'ES' AND bbox.xmin BETWEEN -7.2 AND -1.6 AND bbox.ymin BETWEEN 40.0 AND 43.4""")
print('Castilla y León y alrededores:', con.execute('SELECT count(*) FROM d').fetchone(), f'{time.time() - t:.0f} s', flush=True)
print(con.execute('SELECT ds, count(*) FROM d GROUP BY 1').fetchall()); print(con.execute("SELECT * FROM d WHERE x BETWEEN -5.45 AND -5.3 AND y BETWEEN 42.7 AND 42.8 USING SAMPLE 12").fetchall())
fold = lambda s: re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', (s or '').lower()).encode('ascii', 'ignore').decode()).strip()
VIA = {'c', 'cl', 'calle', 'avda', 'avd', 'av', 'avenida', 'pza', 'pz', 'plaza', 'plz', 'pl', 'ctra', 'cr', 'carretera', 'pso', 'paseo', 'ps', 'cmno', 'cno', 'camino', 'trva', 'travesia', 'tr', 'ronda', 'rda', 'urb', 'urbanizacion', 'bo', 'barrio', 'de', 'del', 'la', 'las', 'el', 'los', 'y', 'n', 'no', 'num', 'numero', 's', 'glorieta', 'poligono', 'pg', 'cuesta', 'plazuela', 'pj', 'pasaje'}
calle = lambda s: ' '.join(w for w in fold(s).split() if w not in VIA)
dirs = collections.defaultdict(dict)
for x, y, st, nu, un, pc, pci, lv, ds in con.execute('SELECT * FROM d').fetchall():
    dirs[(pc or '', calle(st))].setdefault(re.sub(r'\D.*', '', nu or ''), (x, y))
print('calles:', len(dirs), 'con código postal', sum(bool(k[0]) for k in dirs), flush=True)
sin = [p for p in jcyl('.') if 'at' not in p and not p['id'].startswith('jcylm')]
c = collections.Counter(); ej = collections.defaultdict(list)
for p in sin:
    m = re.match(r'(.*?)[,\s]+(?:n[º°o.]*\s*)?(\d+)(?:\D.*)?$', p.get('addr') or ''); st, nu = (calle(m[1]), m[2]) if m else (calle(p.get('addr')), '')
    d = dirs.get((p.get('pc') or '', st)); k = 'portal' if d and nu in d else 'calle' if d else 'sin calle'
    c[k] += 1
    if len(ej[k]) < 12: ej[k].append((p.get('addr'), p.get('town'), p.get('pc'), d.get(nu) if d else None))
print('registro de turismo sin posición:', len(sin), dict(c)); [print(' ', k, v) for k, v in ej.items()]
