#!/usr/bin/env python3
"""Cobertura mundial de Overture «places» y límites administrativos: esquema, lugares por país, estado
(abierto, cerrado), antigüedad y fuentes. Solo lee columnas (sin descargar los nombres)."""
import json, time, urllib.request
import duckdb
t0 = time.time()
import re
x = urllib.request.urlopen('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/', timeout=30).read().decode()
rels = sorted(re.findall(r'<Prefix>release/(\d{4}-\d\d-\d\d\.\d+)/</Prefix>', x)); print('versiones:', rels)
r = rels[-1]
con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET memory_limit='12GB'; SET preserve_insertion_order=false")
P = f's3://overturemaps-us-west-2/release/{r}/theme=places/type=place/*'
print('\n== esquema places'); [print('  ', a, '|', b[:300]) for a, b, *_ in con.execute(f"DESCRIBE SELECT * FROM read_parquet('{P}', hive_partitioning=1) LIMIT 0").fetchall()]
rows = con.execute(f"""SELECT coalesce(addresses[1].country,'??') c, count(*) n, count_if(CAST(operating_status AS VARCHAR)='permanently_closed') pc,
 count_if(CAST(operating_status AS VARCHAR)='temporarily_closed') tc, count_if(confidence>=0.5) c5, count_if(len(sources)>1) multi
 FROM read_parquet('{P}', hive_partitioning=1) GROUP BY 1 ORDER BY 2 DESC""").fetchall()
print('\n== países', len(rows), 'total', sum(x[1] for x in rows)); print(json.dumps(rows))
print('\n== antigüedad España', con.execute(f"""SELECT left(list_max(list_transform(sources, s -> s.update_time)),4) y, count(*) FROM read_parquet('{P}', hive_partitioning=1)
 WHERE bbox.xmin BETWEEN -9.6 AND 4.6 AND bbox.ymin BETWEEN 35 AND 44 AND addresses[1].country='ES' GROUP BY 1 ORDER BY 1""").fetchall())
print('\n== una fila de León'); print(con.execute(f"SELECT * FROM read_parquet('{P}', hive_partitioning=1) WHERE bbox.xmin BETWEEN -5.572 AND -5.566 AND bbox.ymin BETWEEN 42.597 AND 42.600 LIMIT 2").fetchall())
D = f's3://overturemaps-us-west-2/release/{r}/theme=divisions/type=division_area/*'
print('\n== esquema division_area'); [print('  ', a, '|', b[:160]) for a, b, *_ in con.execute(f"DESCRIBE SELECT * FROM read_parquet('{D}', hive_partitioning=1) LIMIT 0").fetchall()]
print('\n== divisiones por país y tipo', con.execute(f"SELECT country, subtype, count(*) FROM read_parquet('{D}', hive_partitioning=1) WHERE country IN ('ES','PT','FR','IT','DE','AD','GB','MA','US','MX','JP') GROUP BY 1,2 ORDER BY 1,3 DESC").fetchall())
try:
    print('\n== cambios entre versiones', con.execute(f"SELECT * FROM glob('s3://overturemaps-us-west-2/changelog/{r}/theme=places/**') LIMIT 6").fetchall())
except Exception as e: print('changelog', str(e)[:200])
print('\nsegundos', round(time.time() - t0))
