#!/usr/bin/env python3
"""Overture: fechas por fuente en España, niveles administrativos por país y estado por fuente."""
import re, urllib.request, duckdb, json
x = urllib.request.urlopen('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/', timeout=30).read().decode()
r = sorted(re.findall(r'<Prefix>release/(\d{4}-\d\d-\d\d\.\d+)/</Prefix>', x))[-1]
con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'")
P = f's3://overturemaps-us-west-2/release/{r}/theme=places/type=place/*'
con.execute(f"CREATE TABLE es AS SELECT id, names.primary n, confidence q, CAST(operating_status AS VARCHAR) s, sources, addresses[1].locality l, bbox.xmin x, bbox.ymin y FROM read_parquet('{P}', hive_partitioning=1) WHERE bbox.xmin BETWEEN -9.6 AND 4.6 AND bbox.ymin BETWEEN 35 AND 44 AND addresses[1].country='ES'")
print('fechas por fuente', con.execute("SELECT u.dataset, left(u.update_time,10) d, count(*) FROM (SELECT unnest(sources) u FROM es) GROUP BY 1,2 ORDER BY 3 DESC LIMIT 25").fetchall())
print('propiedades', con.execute("SELECT u.property, u.dataset, count(*) FROM (SELECT unnest(sources) u FROM es) GROUP BY 1,2 ORDER BY 3 DESC LIMIT 12").fetchall())
print('cerrados por fuente', con.execute("SELECT s, sources[1].dataset, count(*), round(avg(q),2) FROM es GROUP BY 1,2 ORDER BY 3 DESC LIMIT 14").fetchall())
print('mezquita', con.execute("SELECT n, l, x, y, q, sources[1].dataset FROM es WHERE lower(n) LIKE '%mezquita%' AND lower(n) LIKE '%c_rdoba%'").fetchall())
print('burger king astorga', con.execute("SELECT n, l, x, y, q, s, sources[1].dataset FROM es WHERE lower(n) LIKE '%burger king%' AND x BETWEEN -6.3 AND -5.4 AND y BETWEEN 42.2 AND 42.8").fetchall())
print('sagrada familia', con.execute("SELECT n, l, x, y, q, sources[1].dataset FROM es WHERE lower(n) LIKE 'sagrada fam%' AND x BETWEEN 2.1 AND 2.25 AND y BETWEEN 41.35 AND 41.45").fetchall())
D = f's3://overturemaps-us-west-2/release/{r}/theme=divisions/type=division_area/*'
print('niveles', json.dumps(con.execute(f"SELECT country, subtype, admin_level, count(*) FROM read_parquet('{D}', hive_partitioning=1) WHERE subtype IN ('locality','localadmin','county','region','macrocounty') GROUP BY 1,2,3 ORDER BY 1,2,3").fetchall()))
