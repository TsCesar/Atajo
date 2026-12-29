#!/usr/bin/env python3
"""Cómo se llama cada ciudad y cada región en los demás idiomas: «Londres» es Londra, Londyn, Лондон y 伦敦.

  nombres.py <salida.tsv.gz>

Sale de las divisiones de Overture Maps (OpenStreetMap y otras, ODbL), que traen los nombres por idioma. Se cruza con lo que ya lleva la
aplicación, web/public/ciudades.json y web/public/regiones.json, por país, cercanía y nombre, y solo se apunta lo que se reconoce. Una línea
por nombre: clase (c ciudad, r región, w región según Wikidata), posición en su fichero, idioma y nombre. Con ello, empaqueta_nombres.py hace lo que va en la aplicación."""
import gzip, json, math, os, re, sys, unicodedata, urllib.request
import duckdb

LANGS = ('es en fr de it pt ca gl eu ast oc nl pl cs sk hu ro bg hr sr sl bs mk sq el tr ru uk be lt lv et fi sv da nb no nn is ga cy '
         'ar he fa ur hi bn ta te mr zh zh-Hans zh-Hant zh_pinyin ja ja-Latn ko ko-Latn th vi id ms tl sw af az ka hy kk uz mn ne si km lo my am eo la').split()
raiz = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'public')
fold = lambda s: re.sub(r'[^\w]+', ' ', ''.join(c for c in unicodedata.normalize('NFD', s.lower().replace('ñ', '\1')) if not unicodedata.combining(c)).replace('\1', 'ñ')).strip()
plain = lambda s: re.sub(r'^(provincia|provincia autonoma|region|region de|estado|state|departamento|departement|comunidad autonoma|comunidad|municipio|prefectura|oblast|gobernacion|canton|land|kraj|voivodato|condado|county) (de |del |of |d )?(la |el |los |las )?', '', fold(s))

x = urllib.request.urlopen('https://overturemaps-us-west-2.s3.amazonaws.com/?list-type=2&prefix=release/&delimiter=/', timeout=60).read().decode()
rel = sorted(re.findall(r'<Prefix>release/(\d{4}-\d\d-\d\d\.\d+)/</Prefix>', x))[-1]
con = duckdb.connect(); con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET memory_limit='10GB'")
D = f's3://overturemaps-us-west-2/release/{rel}/theme=divisions/type=division/*'
cols = ', '.join(f"names.common['{l}']" for l in LANGS)
con.execute(f"""CREATE TABLE d AS SELECT country, subtype, region iso, names.primary p, population, bbox.xmin x, bbox.ymin y, [{cols}] n
  FROM read_parquet('{D}', hive_partitioning=1) WHERE country IS NOT NULL AND names.primary IS NOT NULL AND cardinality(names.common) > 0
  AND subtype IN ('region', 'macroregion', 'dependency', 'county', 'localadmin', 'locality', 'macrohood', 'borough')""")
print(rel, con.execute('SELECT subtype, count(*) FROM d GROUP BY 1 ORDER BY 2 DESC').fetchall(), file=sys.stderr)

C = json.load(open(f'{raiz}/ciudades.json', encoding='utf8')); R = json.load(open(f'{raiz}/regiones.json', encoding='utf8'))
cc = C['c'].split(' '); rc = R['c'].split(' ')
grid = {}
for i, n in enumerate(C['n']): grid.setdefault((cc[i], C['x'][i] // 100, C['y'][i] // 100), []).append(i)
cities = [set(map(fold, n.split('|'))) for n in C['n']]
regs = {}
for i, n in enumerate(R['n']):
    for k in {f(v) for v in n.split('|') for f in (fold, plain)}: regs.setdefault((rc[i], k), []).append(i)
best = {}
def tiene(i, x, y): b = [v / 100 for v in R['b'][i * 4:i * 4 + 4]]; return b[0] - .3 <= x <= b[2] + .3 and b[1] - .3 <= y <= b[3] + .3
iso = {}
cur = con.execute('SELECT country, subtype, p, population, x, y, n, iso FROM d')
while rows := cur.fetchmany(20000):
    for c, t, p, pop, x, y, names, code in rows:
        own = {fold(v) for v in [p, *names] if v}; own.discard('')
        if t in ('region', 'macroregion', 'dependency', 'county'):
            for i in {i for v in [p, *names] if v for f in (fold, plain) for i in regs.get((c, f(v)), ())}:
                if not tiene(i, x, y): continue
                w = (t == 'region', sum(1 for v in names if v))
                if ('r', i) not in best or w > best['r', i][0]: best['r', i] = (w, p, names)
                if t == 'region' and code: iso.setdefault(code, set()).add(i)
        if t in ('locality', 'localadmin', 'borough', 'county', 'macrohood', 'region'):
            gx, gy = math.floor(x * 1000) // 100, math.floor(y * 1000) // 100
            for dx in (-2, -1, 0, 1, 2):
                for dy in (-1, 0, 1):
                    for i in grid.get((c, gx + dx, gy + dy), ()):
                        if not own & cities[i]: continue
                        d = math.hypot((C['x'][i] / 1000 - x) * math.cos(math.radians(y)), C['y'][i] / 1000 - y) * 111
                        if d > (20 if C['p'][i] > 500 else 12): continue
                        w = (t == 'locality', sum(1 for v in names if v), -d)
                        if ('c', i) not in best or w > best['c', i][0]: best['c', i] = (w, p, names)
out = 0
with gzip.open(sys.argv[1], 'wt', encoding='utf8') as f:
    f.write(f'#\t{rel}\t{len(C["n"])}\t{len(R["n"])}\n')
    for (k, i), (_, p, names) in sorted(best.items()):
        f.write(f'{k}\t{i}\t\t{p}\n')
        for l, v in zip(LANGS, names):
            v = re.sub(r'\s+', ' ', (v or '').split(';')[0]).strip()
            if v and '\t' not in v: f.write(f'{k}\t{i}\t{l}\t{v}\n'); out += 1
# De las regiones, también las etiquetas de Wikidata (CC0) por su código ISO 3166-2: las divisiones de Grecia no traen «Creta» ni «Tesalia». Es una
# consulta por idioma, con la pausa del cliente; si no contesta, se sigue con lo que hay
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'atlas'))
from wikidata import ask, lit  # noqa: E402
w = {}
try:
    for l in 'es en fr de it pt ca gl eu ar nl pl ro ru uk tr sv cs hu el zh ja ko he hi id vi'.split():
        n = 0
        for code, name in ask(f'SELECT ?c ?n WHERE {{ ?x wdt:P300 ?c . ?x rdfs:label ?n . FILTER (lang(?n) = "{l}") }}', tries=3):
            v = re.sub(r'\s*\([^)]*\)$', '', lit(name)).strip()
            for i in iso.get(lit(code), ()):
                if v and '\t' not in v and (i, l) not in w: w[i, l] = v; n += 1
        print('wikidata', l, n, file=sys.stderr)
except RuntimeError as e: print('wikidata:', e, file=sys.stderr)
with gzip.open(sys.argv[1], 'at', encoding='utf8') as f:
    for (i, l), v in sorted(w.items()): f.write(f'w\t{i}\t{l}\t{v}\n')
nc = sum(1 for k, _ in best if k == 'c'); print(f'{nc} de {len(C["n"])} ciudades, {len(best) - nc} de {len(R["n"])} regiones, {out} nombres', file=sys.stderr)
