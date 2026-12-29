#!/usr/bin/env python3
"""Sitúa lo que los registros oficiales dan solo con su dirección, con el callejero abierto de cada país (Overture, tema «addresses»: en España, los
portales del Instituto Geográfico Nacional). Ni una consulta a ningún servicio: se lee el fichero.

Uso: direcciones.py <registros.ndjson> <CC>   (lo reescribe)
Cada línea sin posición a la que se le encuentra gana `cerca`: {at, p}, con p = «portal» (ese número) o «calle» (esa calle, u otro número a un paso).
No pasa a ser su posición: primero se mira si el sitio ya se conoce, y si no, se publica diciendo que la ubicación es aproximada (construir.ts).
"""
import json, os, re, sys, time
import duckdb

# Lo que dice qué clase de vía es, y las palabras de enlace: unos registros las ponen y otros no
VIAS = 'c cl calle avda avd av avenida avinguda pza pz pl plz plaza placa ctra cr crta cra carretera pso pº paseo passeig ps cmno cno camino cami trva travesia trav tr ronda rda urb urbanizacion bo barrio glorieta gta poligono pg pol cuesta plazuela pj pje pasaje carrer rua de del d la las el los les els y e n no num numero a al en the street st road rd avenue ave'.split()
SIN_NOMBRE = set(VIAS)
NORMA = "trim(regexp_replace(regexp_replace(regexp_replace(' ' || lower(strip_accents(coalesce({}, ''))) || ' ', '[^a-z0-9]+', ' ', 'g'), ' (?:(?:" + '|'.join(VIAS) + ")(?: |$))+', ' ', 'g'), ' +', ' ', 'g'))"


def partes(d):
    """«C/ Santa Justa, Nº 21, bajo» → («C/ Santa Justa», 21). Sin número, None. Un punto kilométrico no es un portal."""
    d = re.sub(r'\s+', ' ', d or '').strip()
    if not d or re.search(r'\bkm\b|\bkm\.|kilometro|pk\b', d, re.I):
        return (re.sub(r'(?i)[,\s]*\b(km|pk|kilometro).*$', '', d) or None, None)
    d = re.sub(r'(?i)[,\s]*\bs\s*/\s*n\b.*$', '', d)
    # El primer número que va detrás del nombre de la calle; el de «Calle 25 de Mayo» es su nombre
    for m in re.finditer(r'(?<!\d)(\d{1,4})(?!\d|[º°ª])', d):
        via = re.sub(r'(?i)[\s,]*\b(?:n[º°o]?|num)\.?\s*$', '', d[:m.start()]).strip(' ,.')
        if any(w not in SIN_NOMBRE and len(w) > 1 for w in re.findall(r'[^\W\d_]+', via.lower())):
            return (via, int(m[1]))
    return (re.sub(r',.*$', '', d).strip(' ,.') or None, None)


def situar(fichero, cc, origen=None):
    filas = [json.loads(l) for l in open(fichero, encoding='utf-8')]
    # Sin código postal no se sabe de qué pueblo es la calle Mayor
    faltan = [(i, *partes(p.get('addr')), re.sub(r'\D', '', str(p.get('pc') or ''))) for i, p in enumerate(filas) if not p.get('at') and not p.get('ghost') and p.get('addr') and p.get('pc')]
    faltan = [x for x in faltan if x[1] and x[3]]
    if not faltan:
        return {'sin': 0}
    con = duckdb.connect(); t0 = time.time()
    if not origen:
        from overture import releases
        con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET memory_limit='10GB'; SET preserve_insertion_order=false")
        origen = f"read_parquet('s3://overturemaps-us-west-2/release/{releases()[-1]}/theme=addresses/type=address/*', hive_partitioning=1)"
    con.execute('CREATE TABLE f (i INTEGER, via VARCHAR, n INTEGER, pc VARCHAR)'); con.executemany('INSERT INTO f VALUES (?, ?, ?, ?)', faltan)
    con.execute(f"CREATE TABLE g AS SELECT i, n, pc, {NORMA.format('via')} AS k FROM f"); con.execute("DELETE FROM g WHERE k = ''")
    con.execute(f"""CREATE TABLE d AS SELECT round(bbox.xmin, 5) AS x, round(bbox.ymin, 5) AS y, {NORMA.format('street')} AS k, try_cast(regexp_extract(number, '^\\d+') AS INTEGER) AS n, regexp_replace(postcode, '\\D', '', 'g') AS pc
      FROM {origen} WHERE country = '{cc}' AND postcode IS NOT NULL AND regexp_replace(postcode, '\\D', '', 'g') IN (SELECT DISTINCT pc FROM g)""")
    print(f"direcciones de {cc}: {con.execute('SELECT count(*) FROM d').fetchone()[0]} en los códigos postales que hacen falta, {time.time() - t0:.0f} s", flush=True)
    # El número, o el más cercano de la misma calle si no pasa de diez: la mediana de lo que haya (varios portales con letra). Una calle larguísima no sitúa nada
    r = con.execute("""WITH v AS (SELECT g.i, g.n AS q, d.x, d.y, abs(d.n - g.n) AS lejos FROM g JOIN d USING (pc, k)),
      c AS (SELECT i, median(x) AS x, median(y) AS y, max(x) - min(x) AS dx, max(y) - min(y) AS dy FROM v GROUP BY i),
      p AS (SELECT i, min(lejos) AS l FROM v WHERE q IS NOT NULL AND lejos IS NOT NULL GROUP BY i),
      m AS (SELECT v.i, median(v.x) AS x, median(v.y) AS y, max(v.x) - min(v.x) AS dx, max(v.y) - min(v.y) AS dy FROM v JOIN p ON p.i = v.i AND v.lejos = p.l WHERE p.l <= 10 GROUP BY v.i)
      SELECT c.i, coalesce(m.x, c.x), coalesce(m.y, c.y), CASE WHEN m.i IS NOT NULL AND p.l = 0 THEN 'portal' ELSE 'calle' END, greatest(coalesce(m.dx, c.dx), coalesce(m.dy, c.dy)) FROM c LEFT JOIN m USING (i) LEFT JOIN p USING (i)""").fetchall()
    n = {'sin': len(faltan), 'portal': 0, 'calle': 0, 'larga': 0}
    for i, x, y, p, ancho in r:
        if ancho > (0.004 if p == 'portal' else 0.012):
            n['larga'] += 1; continue
        filas[i]['cerca'] = {'at': [round(x, 5), round(y, 5)], 'p': p}; n[p] += 1
    with open(fichero + '.n', 'w', encoding='utf-8') as g:
        for p in filas:
            g.write(json.dumps(p, ensure_ascii=False) + '\n')
    os.replace(fichero + '.n', fichero)
    return n


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    try:
        print('situados por su dirección:', situar(sys.argv[1], sys.argv[2].upper()))
    except Exception as e:  # noqa: BLE001  (sin callejero se sigue como antes: esos registros solo confirman)
        print('No se han podido situar las direcciones:', str(e)[:300], file=sys.stderr)
