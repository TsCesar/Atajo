"""Restricciones de tráfico a camiones por calendario: lee en el BOE las resoluciones anuales de la Dirección General de
Tráfico, del País Vasco y de Navarra, con sus modificaciones, y las deja en datos que la app cruza con una ruta.

  calendario.py <año> <red.osm.pbf con las carreteras> <ciudades.json> <salida.json> [hitos.geojsonl]

De cada tramo: carretera, puntos kilométricos, poblaciones, días concretos, horas, sentido, a quién afecta y su trazado.
Los puntos kilométricos se sitúan con los hitos de OpenStreetMap y con los radares y cámaras de la DGT (que llevan su
kilómetro); si faltan, con la población citada. El trazado sigue la carretera entre los dos puntos. Si su longitud no
cuadra con los kilómetros de la norma, el tramo queda sin situar: la app lo enseña en texto, no como certeza.
Cataluña publica su resolución en el DOGC y no está incluida.
"""
import collections, concurrent.futures as futures, datetime as D, heapq, html, json, math, os, re, subprocess, sys, unicodedata, urllib.request

UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/xml'}
MES = {m: i + 1 for i, m in enumerate('enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split())}
CRUDO = os.environ.get('BOE_CRUDO')  # carpeta con los XML ya bajados, para probar sin red
DIA = {'lunes': 0, 'martes': 1, 'miercoles': 2, 'jueves': 3, 'viernes': 4, 'sabado': 5, 'domingo': 6}


def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read().decode('utf8', 'replace')
def fold(s): return re.sub(r'\s+', ' ', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip()
def limpio(x): return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', x))).strip()


def resolucion(y):
    """Busca en los sumarios del BOE las resoluciones del año: la de la DGT con las que la modifican, y las del País Vasco y Navarra."""
    hoy = min(D.date.today(), D.date(y, 12, 31)); ds = [D.date(y, 1, 2) + D.timedelta(i) for i in range(max(0, (hoy - D.date(y, 1, 2)).days + 1))]

    def dia(d):
        try: s = get(f'https://www.boe.es/datosabiertos/api/boe/sumario/{d:%Y%m%d}')
        except Exception: return []  # noqa: BLE001  (domingos y festivos sin boletín)
        out = []
        for m in re.findall(r'<item>(.*?)</item>', s, re.S):
            t = limpio(m)
            if re.search(rf'medidas especiales de regulaci.n de(l)? tr.fico durante el a.o {y}', t): out.append((re.search(r'BOE-A-\d+-\d+', m)[0], d, t))
        return out
    with futures.ThreadPoolExecutor(6) as ex: todas = [x for l in ex.map(dia, ds) for x in l]
    dgt = [x for x in todas if 'Dirección General de Tráfico' in x[2]]
    return dgt[0][:2] if dgt else None, [x[0] for x in dgt[1:]], [x[:2] for x in todas if x not in dgt]


def pascua(y):
    a, b, c = y % 19, y // 100, y % 100; d, e = divmod(b, 4); f = (b + 8) // 25; g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30; i, k = divmod(c, 4); l = (32 + 2 * e + 2 * i - h - k) % 7; m = (a + 11 * h + 22 * l) // 451
    n = h + l - 7 * m + 114; return D.date(y, n // 31, n % 31 + 1)


def festivos(y):
    p = pascua(y)
    return {D.date(y, 1, 1), D.date(y, 1, 6), p - D.timedelta(2), D.date(y, 5, 1), D.date(y, 8, 15), D.date(y, 10, 12), D.date(y, 11, 1), D.date(y, 12, 6), D.date(y, 12, 8), D.date(y, 12, 25)}


def dias(t, y):
    """«Todos los viernes comprendidos entre enero y marzo, y entre el 4 y 18 de diciembre» → días concretos."""
    s = fold(re.sub(r'\([^)]*\)', ' ', t)); out = set(); todo = [D.date(y, 1, 1) + D.timedelta(i) for i in range(366 if y % 4 == 0 else 365)]
    meses = '|'.join(MES)
    if s.startswith('todos los'):
        w = {n for k, n in DIA.items() if re.search(k + r's?\b', s)}; fest = 'festivos' in s; ok = set()
        for m in re.finditer(rf'entre el (\d+)(?: de ({meses}))? y (?:el )?(\d+) de ({meses})', s):
            b = D.date(y, MES[m[4]], int(m[3])); a = D.date(y, MES[m[2] or m[4]], int(m[1])); ok |= {x for x in todo if a <= x <= b}
        r = re.sub(rf'entre el \d+(?: de (?:{meses}))? y (?:el )?\d+ de (?:{meses})', ' ', s)
        for m in re.finditer(rf'entre ({meses}) y ({meses})', r): ok |= {x for x in todo if MES[m[1]] <= x.month <= MES[m[2]]}
        r = re.sub(rf'entre (?:{meses}) y (?:{meses})', ' ', r)
        if re.search(r'mes(es)? de', r): ok |= {x for x in todo if x.month in {MES[m] for m in re.findall(meses, r)}}
        f = festivos(y); return sorted(x for x in ok if x.weekday() in w or (fest and x in f)) if ok else [x for x in todo if x.weekday() in w or (fest and x in f)]
    m = re.search(rf'del (?:\w+ )?(\d+)(?: de ({meses}))? al (?:\w+ )?(\d+) de ({meses})', s)
    if m:
        a = D.date(y, MES[m[2] or m[4]], int(m[1])); b = D.date(y, MES[m[4]], int(m[3])); return [x for x in todo if a <= x <= b]
    # «Domingos: 5, 12, 19, 26 de julio y 9, 30 de agosto», «Viernes 14 y domingo 16 de agosto, viernes 30 de octubre»
    for m in re.finditer(rf'((?:(?:{"|".join(DIA)})?s?:?\s*\d+(?:\s*,\s*|\s+y\s+)?)+) de ({meses})', s):
        for n in re.findall(r'\d+', m[1]):
            try: out.add(D.date(y, MES[m[2]], int(n)))
            except ValueError: pass
    return sorted(out)


def horas(t):
    out = []
    for m in re.finditer(r'(\d{1,2})[,:.]?(\d{2})?\s*(?:-|a|hasta(?: las)?)\s*(\d{1,2})[,:.]?(\d{2})?', t, re.I): out.append([int(m[1]) * 60 + int(m[2] or 0), int(m[3]) * 60 + int(m[4] or 0)])
    return out


def tablas(x):
    """Títulos y tablas en el orden del documento, con las celdas combinadas desplegadas."""
    out = []
    for m in re.finditer(r'<p class="(?:anexo\w*|capitulo\w*|centro\w*|titulo\w*)"[^>]*>(.*?)</p>|<p[^>]*>(.*?)</p>|(<table.*?</table>)', x, re.S):
        if m[1] is not None: out.append(('t', limpio(m[1])))
        elif m[2] is not None: out.append(('p', limpio(m[2])))
        else:
            cap = re.search(r'<caption>(.*?)</caption>', m[3], re.S)
            if cap: out.append(('c', limpio(cap[1])))
            rows, span = [], {}
            for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', re.sub(r'<tfoot>.*?</tfoot>', '', m[3], flags=re.S), re.S):
                cells, c = [], 0
                it = iter(re.findall(r'<t[dh]([^>]*)>(.*?)</t[dh]>', tr, re.S)); more = True
                while more or c in span:
                    if c in span and span[c][0] > 0:
                        cells.append(span[c][1]); span[c][0] -= 1
                        if not span[c][0]: del span[c]
                        c += 1; continue
                    n = next(it, None)
                    if n is None: more = False; continue
                    v = limpio(n[1]); rs = int((re.search(r'rowspan="(\d+)"', n[0]) or [0, 1])[1]); cs = int((re.search(r'colspan="(\d+)"', n[0]) or [0, 1])[1])
                    for _ in range(cs):
                        cells.append(v)
                        if rs > 1: span[c] = [rs - 1, v]
                        c += 1
                rows.append(cells)
            out.append(('T', rows))
    return out


def pk(s):
    m = re.search(r'\d+(?:[.,]\d+)?', s); return float(m[0].replace(',', '.')) if m else None


def cambios(xs, y):
    """Fechas que una resolución posterior cambia a un acto («Viernes 27 de noviembre (Gran Premio…)»): (día de la semana, acto) → título nuevo."""
    out = {}
    for x in xs:
        dentro = False
        for k, v in tablas(x):
            if k != 'p': continue
            if 'anexo II.' in v and 'fechas' in v: dentro = True; continue
            if dentro and re.match(r'(Tres|Cuatro|Dos|Cinco)\.', v): dentro = False
            m = re.match(r'[«"]?\s*(\w+) \d+ de \w+ \((.+?)\)', v)
            if dentro and m and dias(v, y): out[(fold(m[1]), fold(m[2]))] = v.strip('«»". ')
    return out


def generales(y):
    """Regla común a mercancías peligrosas y transportes especiales (anexo V, 1.º): domingos y festivos nacionales de 8 a 24;
    vísperas de 16 a 24; si se juntan varios, el primero de 8 a 15, los de en medio libres y el último de 8 a 24."""
    # El 1 de enero siguiente cuenta para la víspera del 31 de diciembre
    f = festivos(y) | {D.date(y + 1, 1, 1)}; no = sorted(f | {D.date(y, 1, 1) + D.timedelta(i) for i in range(366) if (D.date(y, 1, 1) + D.timedelta(i)).weekday() == 6 and (D.date(y, 1, 1) + D.timedelta(i)).year == y})
    full, half, eve, run = set(), set(), set(), []
    for d in no + [None]:
        if run and (d is None or (d - run[-1]).days > 1):
            if len(run) == 1:
                full.add(run[0]); v = run[0] - D.timedelta(1)
                if run[0] in f and v.weekday() in (2, 3): eve.add(v)
            else:
                half.add(run[0]); full.add(run[-1]); v = run[0] - D.timedelta(1)
                if v.weekday() != 5: eve.add(v)
            run = []
        if d: run.append(d)
    out = []
    for w in ('adr', 'especial'):
        for ds, h, m in ((full, [480, 1440], 'Domingos y festivos nacionales'), (half, [480, 900], 'Primer día de varios festivos seguidos'), (eve, [960, 1440], 'Víspera de festivo nacional')):
            if ds: out.append({'r': '*', 'h': [h], 'w': w, 'd': [d.isoformat() for d in sorted(ds) if d.year == y], 'm': m, 'n': '(más los festivos de cada comunidad autónoma)'})
    return out


def cuando(t, y):
    """Días de una celda de horario: «(DÍAS LABORABLES)», «(días 30 mayo, 6 y 25 junio)», «SÁBADOS … (MESES DE NOVIEMBRE Y DICIEMBRE)»."""
    s = fold(t); meses = '|'.join(MES)
    if 'laborables' in s: return 'laborables', 'Días laborables'
    m = re.search(r'\(dias ([^)]*)\)', s)
    if m:
        out = set()
        for g in re.finditer(rf'((?:\d+\s*(?:,|y)?\s*)+)(?:de )?({meses})', m[1]): out |= {D.date(y, MES[g[2]], int(n)) for n in re.findall(r'\d+', g[1])}
        return [d.isoformat() for d in sorted(out)], limpio(m[1]).capitalize()
    w = {n for k, n in DIA.items() if re.search(rf'\b{k}s?\b', s)}
    if w:
        ms = {MES[m] for m in re.findall(rf'\b({meses})\b', s)} or set(range(1, 13))
        return [d.isoformat() for d in (D.date(y, 1, 1) + D.timedelta(i) for i in range(366)) if d.year == y and d.weekday() in w and d.month in ms], limpio(t).capitalize()
    return 'siempre', 'Todos los días'


def leer(x, y, camb=None):
    """Tramos de los anexos II, V y VII de la resolución de la DGT."""
    out, anexo, titulo, sub, camb = generales(y), '', '', '', camb or {}
    for k, v in tablas(x):
        if k == 't':
            if v.startswith('ANEXO'): anexo = v.split()[1]; titulo = sub = ''
            elif anexo == 'V' and re.match(r'\d\.º', v): sub = v
        elif k == 'c':
            m = re.match(r'(\w+) .*?\((.+?)\)', v); titulo = camb.get((fold(m[1]), fold(m[2])), v) if m else v
        elif k == 'p':
            if anexo == 'V' and re.match(r'(–|A\)|B\)|\d\.º)', v): sub = (sub + ' ' + v) if not re.match(r'(A\)|B\)|\d\.º)', v) else v
        elif anexo in ('II', 'V', 'VII'):
            h = ' '.join(v[0]) if v else ''
            if re.match(r'Ctra', h) and len(v[0]) >= 7:
                quien = {'II': 'mma7.5', 'VII': ''}.get(anexo, 'adelantar')
                for r in v[2:]:
                    if len(r) < 7 or r[0].startswith('('): continue
                    who, h2 = quien, [[0, 1440]]
                    if anexo == 'VII': who = 'mma7.5' if '7.5' in r[5] or '7,5' in r[5] else 'ejes4' if re.search(r'4 o m.s ejes', r[5]) else ''; ds = 'siempre'
                    else: h2 = horas(r[5]); ds = [d.isoformat() for d in dias(titulo, y)]
                    if not who or not ds or not h2: print('sin leer', anexo, titulo, r, file=sys.stderr); continue
                    out.append({'r': r[0].replace('(*)', '').replace(' ', ''), 'a': [pk(r[1]), r[2].rstrip('.')], 'b': [pk(r[3]), r[4].rstrip('.')], 'h': h2, 's': r[6].rstrip('.'), 'w': who, 'd': ds, 'm': titulo if anexo != 'VII' else 'Todos los días'})
            elif anexo == 'V' and re.match(r'Carretera Puntos', h):
                for r in v[1:]:
                    m = re.search(r'PK\.?\s*([\d,]+)\s*AL\s*([\d,]+)\s*(?:\((.*)\))?', r[1])
                    if not m: print('sin leer', r, file=sys.stderr); continue
                    ds, tx = cuando(r[4], y); h2 = horas(r[4]) if re.match(r'(?i)de \d|s[áa]bados|domingos', r[4]) else [[0, 1440]]
                    out.append({'r': re.sub(r'\s*\(.*', '', r[0]).strip(' .'), 'a': [pk(m[1]), m[3] or r[2].strip(' .').title()], 'b': [pk(m[2]), r[2].strip(' .').title()], 'h': h2, 's': 'Creciente' if '(CREC' in r[0] else 'Decreciente' if '(DECREC' in r[0] else 'Ambos sentidos', 'w': 'adr', 'd': ds, 'm': tx, 'p': r[3].strip(' .').title(), **({} if horas(r[4]) and h2 != [[0, 1440]] or 'TODOS' in r[4] else {'n': limpio(r[4])[:180]})})
            elif anexo == 'V' and re.match(r'Provincia Carretera Puntos', h):
                for r in v[1:]:
                    m = re.search(r'([\d,]+)\s*AL\s*([\d,]+)', r[2])
                    if not m or not horas(r[4]): print('sin leer', r, file=sys.stderr); continue
                    a, b, sen = pk(m[1]), pk(m[2]), fold(r[3])
                    if (a < b) == sen.startswith('decrec'): a, b = b, a
                    p = re.sub(r'\(.*', '', r[0]).strip(' .').title(); ds, tx = cuando(r[4], y) if '(' in r[4] else ('laborables', 'Días laborables')
                    out.append({'r': r[1].strip(' .'), 'a': [a, ''], 'b': [b, ''], 'h': horas(r[4]), 's': 'Ambos sentidos' if 'ambos' in sen else r[3].strip(' .').capitalize(), 'w': 'especial', 'd': ds, 'm': tx, 'p': p})
            elif anexo == 'V' and re.match(r'Fechas Horas', h):
                who = 'adr' if 'peligrosas' in sub else 'especial'
                for r in v[1:]:
                    n = (re.search(r'\((en .*)\)', r[1]) or [0, ''])[1]
                    # Lo que vale para todo el país ya está en la regla general
                    for d in dias(r[0], y):
                        if n or not any(o['r'] == '*' and o['w'] == who and d.isoformat() in o['d'] and o['h'] == horas(r[1]) for o in out): out.append({'r': '*', 'h': horas(r[1]), 'w': who, 'd': [d.isoformat()], 'm': r[0].rstrip('.'), 'n': n})
    return out


def rimp(xs):
    """Red de itinerarios para mercancías peligrosas: carretera → recorridos. De la DGT (anexo IV y lo que se añade después),
    del País Vasco y de Navarra (anexo V)."""
    out = collections.defaultdict(list)
    for x in xs:
        dentro = False
        for k, v in tablas(x):
            if k == 't': dentro = 'mercancías peligrosas (RIMP)' in v or (dentro and not v.startswith('ANEXO'))
            elif k == 'p' and 'RIMP' in v and 'añaden' in v: dentro = True
            elif k == 'T' and dentro and v:
                h = [fold(c.strip('«»"')) for c in v[0]]
                c, i = (h.index('carretera'), h.index('itinerario')) if 'carretera' in h and 'itinerario' in h else (h.index('via'), h.index('recorrido')) if 'via' in h and 'recorrido' in h else (None, None)
                if c is None: continue
                for r in v[1:]:
                    for q in re.split(r'[/,;]| y ', re.sub(r'\(.*?\)', '', r[c])):
                        q = ref(q.strip(' .«»"')); t = r[i].strip(' .«»"')
                        if re.match(r'^[A-Z]{1,3}-?\d', q) and t not in out[q]: out[q].append(t)
    return {k: v for k, v in sorted(out.items())}


def fechas(t, y):
    """«18 de marzo, 26 de junio y 2 de enero de 2027» → días."""
    s = fold(t); out = []
    for m in re.finditer(rf'((?:\d+\s*(?:,|y)?\s*)+)de ({"|".join(MES)})(?: de (\d{{4}}))?', s): out += [D.date(int(m[3] or y), MES[m[2]], int(n)) for n in re.findall(r'\d+', m[1])]
    return out


def euskadi(x, y):
    """Anexo II de la resolución del País Vasco: camiones de más de 7.500 kg por fechas y tramos."""
    out, dentro, pend, per, nota = [], False, [], None, ''
    uno = lambda c: (pk(c), re.sub(r'^[\d.,\s]+', '', c).strip(' .'))  # noqa: E731
    for k, v in tablas(x):
        if k == 't' and v.startswith('ANEXO'): dentro = v == 'ANEXO II'
        if not dentro: continue
        if k == 'p':
            s = fold(v); m = re.search(rf'entre el (\d+) de ({"|".join(MES)}) al (\d+) de ({"|".join(MES)})', s)
            if m: per = (D.date(y, MES[m[2]], int(m[1])), D.date(y, MES[m[4]], int(m[3]))); continue
            if 'transfronterizo' in s: nota = 'solo transporte transfronterizo'; continue
            h = re.search(r'(\d{1,2}):(\d{2})(?: horas)?(?: de la vispera)? hasta(?: las)? (\d{1,2}):(\d{2})', s); a = [int(h[1]) * 60 + int(h[2]), int(h[3]) * 60 + int(h[4])] if h else None
            if per and re.match(r'[ab]\)', s):
                w = {n for d, n in DIA.items() if d in s}; f = festivos(y); ds = [per[0] + D.timedelta(i) for i in range((per[1] - per[0]).days + 1)]
                pend.append((a, [d for d in ds if d.weekday() in w or d in f], 'Verano: ' + ('sábados, ' if 5 in w else '') + 'domingos y festivos'))
            elif h:
                ds = fechas(v.split('siguientes', 1)[-1], y)
                if 'de la vispera' in s: pend += [([a[0], 1440], [d - D.timedelta(1) for d in ds], ''), ([0, a[1]], ds, '')]
                else: pend.append((a, ds, ''))
        elif k == 'T' and pend and v[0][0].startswith('Vía'):
            ho = next((i for i, c in enumerate(v[0]) if c.startswith('Horario')), None)
            for r in v[1:]:
                for a, ds, m in pend:
                    h2 = horas(r[ho]) if ho is not None else [a]
                    if ds and h2 and h2[0]: out.append({'r': r[0].replace(' ', ''), 'a': list(uno(r[2])), 'b': list(uno(r[3])), 'h': h2, 's': r[4].rstrip('.'), 'w': 'mma7.5', 'd': [d.isoformat() for d in ds], 'm': m or 'Fechas señaladas', **({'n': nota} if nota else {})})
            pend, nota = [], ''
    return out


def navarra(x, y):
    """Prohibición permanente de tránsito a camiones de cuatro o más ejes en la N-121-C (apartado C.2)."""
    for k, v in tablas(x):
        m = re.search(r'en tránsito.*?(\d) o más ejes.*?carretera ([A-Z]+-[\w-]+), entre los P\.K\. ([\d,]+) y ([\d,]+), sentido (\w+)', v) if k == 'p' else None
        if m: return [{'r': m[2], 'a': [pk(m[3]), ''], 'b': [pk(m[4]), ''], 'h': [[0, 1440]], 's': m[5], 'w': 'ejes4', 'd': 'siempre', 'm': 'Todos los días', 'n': 'solo en tránsito hacia La Rioja por la AP-68'}]
    return []


# --- situar cada tramo en el mapa ---------------------------------------------------------------------------------

def metros(a, b): return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians((a[1] + b[1]) / 2)), (a[1] - b[1]) * 110574)


ROMANOS = {'N-I': 'N-1', 'N-II': 'N-2', 'N-III': 'N-3', 'N-IV': 'N-4', 'N-V': 'N-5', 'N-VI': 'N-6'}
def ref(r):
    """«N-I» y «N-1» son la misma carretera; «N-121A» y «N-121-A», también."""
    r = re.sub(r'\s+', '', r).upper(); r = ROMANOS.get(r, r); return re.sub(r'(?<=\d)(?=[A-Z]$)', '-', r)


def carreteras(pbf, refs):
    """Grafo de cada carretera por su número, a partir de los tramos de OpenStreetMap."""
    p = subprocess.Popen(['osmium', 'export', pbf, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--geometry-types=linestring'], stdout=subprocess.PIPE, text=True)
    g = {r: collections.defaultdict(list) for r in refs}
    for l in p.stdout:
        if '"ref"' not in l: continue
        f = json.loads(l); t = f['properties']; c = [(round(x, 6), round(y, 6)) for x, y in f['geometry']['coordinates']]
        for r in {ref(x) for x in t.get('ref', '').split(';') if x.strip()}:
            if r not in g: continue
            one = t.get('oneway') in ('yes', '1', 'true') or t.get('highway', '').startswith('motorway') or t.get('junction') == 'roundabout'
            for a, b in zip(c, c[1:]):
                w = metros(a, b); g[r][a].append((b, w))
                if not one: g[r][b].append((a, w))
                elif b not in g[r]: g[r][b] = g[r][b]
    return g


def camino(g, a, b, cerca=9000):
    """Recorrido por una carretera de cerca de `a` a cerca de `b`. Los huecos cortos (enlaces con otro número) se saltan."""
    if not g: return None
    ns = list(g); sa = sorted(((metros(n, a), n) for n in ns))[:60]; sb = {n: d for d, n in sorted(((metros(n, b), n) for n in ns))[:60]}
    if sa[0][0] > cerca or min(sb.values()) > cerca: return None
    grid = collections.defaultdict(list)
    for n in ns: grid[(int(n[0] * 90), int(n[1] * 90))].append(n)
    dist, prev, q = {}, {}, []
    for d, n in sa: dist[n] = d * 3; heapq.heappush(q, (d * 3, n))
    best = None
    while q:
        d, n = heapq.heappop(q)
        if d > dist.get(n, 1e18): continue
        if best and d >= best[0]: break
        if n in sb and (best is None or d + sb[n] * 3 < best[0]): best = (d + sb[n] * 3, n)
        nb = list(g[n])
        if len({m for m, _ in nb}) <= 1:  # final de tramo (glorieta o travesía con otro número): se busca la continuación cercana
            cx, cy = int(n[0] * 90), int(n[1] * 90); lejos = [(metros(n, m), m) for i in range(-1, 2) for j in range(-1, 2) for m in grid[(cx + i, cy + j)] if m != n]
            nb += [(m, w * 2.5) for w, m in sorted(x for x in lejos if x[0] < 1300)[:40]]
        for m, w in nb:
            if d + w < dist.get(m, 1e18): dist[m] = d + w; prev[m] = n; heapq.heappush(q, (d + w, m))
    if not best: return None
    n = best[1]; path = [n]
    while n in prev: n = prev[n]; path.append(n)
    return path[::-1]


def hitos(fichero, g):
    """Puntos kilométricos conocidos de cada carretera: hitos de OpenStreetMap y radares y cámaras de la DGT, que llevan su kilómetro."""
    out, grid = collections.defaultdict(list), {}
    for r, n in g.items():
        m = grid[r] = collections.defaultdict(list)
        for p in n: m[(int(p[0] * 500), int(p[1] * 500))].append(p)

    def cerca(r, p, tol):
        k = (int(p[0] * 500), int(p[1] * 500)); c = [(metros(p, q), q) for i in range(-1, 2) for j in range(-1, 2) for q in grid[r].get((k[0] + i, k[1] + j), ())]
        return min(c)[1] if c and min(c)[0] < tol else None
    por = collections.defaultdict(list)
    for r in grid:
        for k in grid[r]: por[k].append(r)
    n, eq = 0, []
    if fichero:
        for l in open(fichero, encoding='utf8'):
            f = json.loads(l); t = f['properties']; p = tuple(f['geometry']['coordinates'][:2]); d = t.get('distance') or t.get('pk') or t.get('milestone') or t.get('name') or ''
            m = re.match(r'(?:km|p\.?k\.?)?\s*(\d{1,4})(?:[.,+](\d{1,3}))?(?:\s*km)?$', d.strip(), re.I)
            if not m: continue
            km = int(m[1]) + (int(m[2]) / 10 ** len(m[2]) if m[2] else 0); rf = t.get('ref') or t.get('road_ref') or t.get('highway:ref') or ''; rf = ref(rf.split(';')[0]) if rf else ''
            k = (int(p[0] * 500), int(p[1] * 500))
            for r in [rf] if rf in g else {r for i in range(-1, 2) for j in range(-1, 2) for r in por.get((k[0] + i, k[1] + j), ())} if not rf else ():
                q = cerca(r, p, 260 if rf else 50)
                if q: out[r].append((km, q)); n += 1
    for u in () if CRUDO else ('https://nap.dgt.es/datex2/v3/dgt/DevicePublication/camaras_datex2_v37.xml', 'https://nap.dgt.es/datex2/dgt/PredefinedLocationsPublication/radares/content.xml'):
        try: x = get(u)
        except Exception as e: print('  sin', u, e, file=sys.stderr); continue  # noqa: BLE001
        v = lambda b, t: (re.search(rf'<(?:\w+:)?{t}(?:\s[^>]*)?>([^<]*)<', b) or [0, ''])[1].strip()  # noqa: E731
        for b in re.findall(r'<(?:\w+:)?(?:device|predefinedLocation)\s.*?</(?:\w+:)?(?:device|predefinedLocation)>', x, re.S):
            r = ref(v(b, 'roadName') or v(b, 'roadNumber') or '?'); km = v(b, 'kilometerPoint') or (float(v(b, 'referencePointDistance') or 0) / 1000)
            if r in g and v(b, 'latitude') and km:
                q = cerca(r, (float(v(b, 'longitude')), float(v(b, 'latitude'))), 150)
                if q: out[r].append((float(km), q)); eq.append([r, float(km), *q]); n += 1
    if CRUDO and os.path.exists(f'{CRUDO}/equipos.json'):
        for r, km, a, b in json.load(open(f'{CRUDO}/equipos.json')):
            q = cerca(r, (a, b), 150) if r in g else None
            if q: out[r].append((km, q)); n += 1
    if eq: json.dump(eq, open('equipos.json', 'w'))
    # Fuera los que contradicen a la mayoría: su distancia a los vecinos no puede superar los kilómetros que los separan
    for r, l in out.items():
        l.sort(); bien = []
        for i, (km, p) in enumerate(l):
            v = [x for x in l[max(0, i - 6):i] + l[i + 1:i + 7] if abs(x[0] - km) < 40]
            if not v or sum(metros(p, q) / 1000 <= abs(k - km) * 1.15 + 1.5 for k, q in v) >= len(v) / 2: bien.append((km, p))
        out[r] = bien
    print(f'hitos y equipos situados: {n} en {len(out)} carreteras')
    return out


def en_pk(g, h, km):
    """Lugar del kilómetro `km`: el hito más cercano, o entre dos, siguiendo la carretera. None si no hay ninguno a menos de 6 km."""
    if km is None or not h: return None
    a = max((x for x in h if x[0] <= km), default=None, key=lambda x: x[0]); b = min((x for x in h if x[0] >= km), default=None, key=lambda x: x[0])
    d = [x for x in (a, b) if x and abs(x[0] - km) <= 6]
    if not d: return None
    best = min(d, key=lambda x: abs(x[0] - km))
    if abs(best[0] - km) <= 0.6 or not (a and b) or b[0] - a[0] > 25: return best[1] if abs(best[0] - km) <= 3 else None
    c = camino(g, a[1], b[1], 500) or camino(g, b[1], a[1], 500)
    if not c: return best[1] if abs(best[0] - km) <= 3 else None
    if metros(c[0], a[1]) > metros(c[-1], a[1]): c = c[::-1]
    L = [0]
    for u, v in zip(c, c[1:]): L.append(L[-1] + metros(u, v))
    if not (b[0] - a[0]) * 0.6 - 1 <= L[-1] / 1000 <= (b[0] - a[0]) * 1.5 + 1: return best[1] if abs(best[0] - km) <= 3 else None
    t = L[-1] * (km - a[0]) / (b[0] - a[0]); i = min(range(len(L)), key=lambda i: abs(L[i] - t)); return c[i]


def trazado(g, h, a, b, p, q, cerca):
    """De `p` a `q` pasando por los puntos kilométricos intermedios que se conocen: así una ronda no se cierra por el lado corto."""
    pts = [p]
    if a is not None and b is not None and h and abs(b - a) > 12:
        n = int(abs(b - a) // 9)
        for i in range(1, n):
            x = en_pk(g, h, a + (b - a) * i / n)
            if x and metros(x, pts[-1]) > 1500 and metros(x, q) > 1500: pts.append(x)
    pts.append(q); out = []
    for u, v in zip(pts, pts[1:]):
        c = camino(g, u, v, cerca)
        if not c: return camino(g, p, q, cerca) if len(pts) > 2 else None
        out += c if not out else c[1:] if c[0] == out[-1] else c
    return out


def entera(g, km):
    """Carretera corta citada de su kilómetro 0 al final: se toma entera si su longitud coincide."""
    fin = [n for n in g if len({m for m, _ in g[n]}) <= 1]
    if not 2 <= len(fin) <= 14: return None
    for i, u in enumerate(fin):
        for v in fin[i + 1:]:
            if metros(u, v) / 1000 > km * 1.1 + 0.3: continue
            c = camino(g, u, v, 50)
            if c and abs(sum(metros(x, y) for x, y in zip(c, c[1:])) / 1000 - km) <= km * 0.12 + 0.25: return c
    return None


def simplifica(c, tol=8):
    if len(c) < 3: return c
    keep = {0, len(c) - 1}; st = [(0, len(c) - 1)]
    while st:
        i, j = st.pop(); a, b = c[i], c[j]; kx = 111320 * math.cos(math.radians(a[1])); vx, vy = (b[0] - a[0]) * kx, (b[1] - a[1]) * 110574; L = math.hypot(vx, vy) or 1; w, m = 0, None
        for k in range(i + 1, j):
            px, py = (c[k][0] - a[0]) * kx, (c[k][1] - a[1]) * 110574; d = abs(px * vy - py * vx) / L if L > 1 else math.hypot(px, py)
            if d > w: w, m = d, k
        if w > tol: keep.add(m); st += [(i, m), (m, j)]
    return [c[i] for i in sorted(keep)]


def polilinea(c):
    o, py, px = [], 0, 0
    for x, y in c:
        for v, p in ((round(y * 1e5), py), (round(x * 1e5), px)):
            d = v - p; d = ~(d << 1) if d < 0 else d << 1
            while d >= 0x20: o.append(chr((0x20 | (d & 0x1f)) + 63)); d >>= 5
            o.append(chr(d + 63))
        py, px = round(y * 1e5), round(x * 1e5)
    return ''.join(o)


def main():
    y, pbf, ciudades, out = int(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
    fich = sys.argv[5] if len(sys.argv) > 5 else None
    xml = lambda i: open(f'{CRUDO}/{i}.xml', encoding='utf8').read() if CRUDO else get(f'https://www.boe.es/diario_boe/xml.php?id={i}')  # noqa: E731
    main_, more, otras = (('BOE-A-2026-1255', D.date(2026, 1, 20)), ['BOE-A-2026-4377', 'BOE-A-2026-7127', 'BOE-A-2026-13892'], [('BOE-A-2026-2147', D.date(2026, 1, 30)), ('BOE-A-2026-2625', D.date(2026, 2, 5))]) if CRUDO else resolucion(y)
    if not main_: print(f'La resolución de {y} todavía no se ha publicado'); sys.exit(3)
    i, d = main_; tr = leer(xml(i), y, cambios([xml(m) for m in more], y)); ids = [i] + more; red = rimp([xml(j) for j in ids] + [xml(o) for o, _ in otras]); print(f'RIMP: {len(red)} carreteras')
    print(f'{i} ({d}): {len(tr)} filas; aplicadas las que la modifican: {more}')
    for o, _ in otras:
        x = xml(o); l = euskadi(x, y) if 'Vasco' in x[:9000] else navarra(x, y) if 'Navarra' in x[:9000] else []
        print(f'{o}: {len(l)} filas'); tr += l; ids.append(o)
    J = [json.loads(l) for l in open(ciudades, encoding='utf8')] if ciudades.endswith('l') else json.load(open(ciudades)); town = collections.defaultdict(list)
    for t in lugares(J): town[fold(t[0])].append(t)
    norm = lambda r: [ref(x) for x in re.sub(r'\(.*', '', r).split('/')]  # noqa: E731
    refs = {x for t in tr if t['r'] != '*' for x in norm(t['r'])}
    g = carreteras(pbf, refs)
    # «A-6/AP-6»: la carretera cambia de nombre dentro del tramo
    for t in tr:
        n = norm(t['r'])
        if len(n) > 1 and '/'.join(n) not in g:
            u = collections.defaultdict(list)
            for r in n:
                for k, v in g[r].items(): u[k] += v
            g['/'.join(n)] = u
    hh = hitos(fich, g); memo = {}

    def sitio(name, road, near=None):
        """Población o enlace citado: el homónimo más cercano a esa carretera."""
        s = fold(re.sub(r'\(.*?\)', ' ', name)); s = re.sub(r'\b(enlace|salida|limite|cruce|acceso)\b.*', '', s).strip(' .-') or fold(name)
        s = re.sub(r'\b(sant\. )?ntra\. sra\. ', 'nuestra senora ', re.sub(r'^s\. ', 'san ', s)); s = re.sub(r'^(frontera|alto|puerto|pto\.) (de |del )?', '', s)
        for k in (s, s.split(' - ')[0], s.split('/')[0].strip(), s.split('-')[0].strip()):
            c = town.get(k)
            if c:
                ns = list(road)[::25] if road else []
                return min(c, key=lambda t: min((metros((t[1], t[2]), n) for n in ns), default=0))
        return None
    ok, como = 0, collections.Counter()
    for t in tr:
        if t['r'] == '*': continue
        r = '/'.join(norm(t['r'])); key = (r, tuple(t['a']), tuple(t['b']), t['s'].lower().startswith('ambos'))
        if key not in memo:
            memo[key] = None; km = abs((t['a'][0] or 0) - (t['b'][0] or 0)); G = g[r]
            P = [en_pk(G, hh.get(r), t[k][0]) if t[k][0] is not None else None for k in 'ab']; T = [sitio(t[k][1], G) if t[k][1] else None for k in 'ab']; T = [x and (x[1], x[2]) for x in T]
            for modo, (A, B) in (('hitos', P), ('hito y población', (P[0] or T[0], P[1] or T[1])), ('poblaciones', T)):
                if not G or not A or not B or (metros(A, B) < 300 and (modo != 'hitos' or km < 20)): continue
                l = []
                for p, q in ((A, B), (B, A)) if t['s'].lower().startswith('ambos') else ((A, B),):
                    ida = p == A; c = trazado(G, hh.get(r), t['a' if ida else 'b'][0], t['b' if ida else 'a'][0], p, q, 2500 if modo == 'hitos' else 9000)
                    if not c: l = None; break
                    L = sum(metros(u, v) for u, v in zip(c, c[1:])) / 1000; f = 1 if modo == 'hitos' else 2
                    if not (km * (1 - 0.15 * f) - 2 * f <= L <= km * (1 + 0.15 * f) + 3 * f): print(f'  no cuadra {t["r"]} {t["a"]} {t["b"]} por {modo}: {L:.0f} km', file=sys.stderr); l = None; break
                    l.append(polilinea(simplifica(c)))
                if l: memo[key] = l; como[modo] += 1; break
            c = entera(G, km) if not memo[key] and G and t['s'].lower().startswith('ambos') and min(t['a'][0] or 0, t['b'][0] or 0) == 0 and km < 45 else None
            if c: memo[key] = [polilinea(simplifica(c)), polilinea(simplifica(c[::-1]))]; como['carretera entera'] += 1
            if not memo[key]: print(f'  sin situar {t["r"]} {t["a"]} ({"PK" if P[0] else ""} {"pob" if T[0] else ""}) {t["b"]} ({"PK" if P[1] else ""} {"pob" if T[1] else ""})', file=sys.stderr)
        if memo[key]: t['g'] = memo[key]; ok += 1
    n = sum(t['r'] != '*' for t in tr); u = sum(v is not None for v in memo.values())
    print(f'situadas {ok} de {n} filas; tramos distintos: {u} de {len(memo)} ({dict(como)})')
    json.dump({'v': 1, 'cc': 'ES', 'anio': y, 'norma': {'id': i, 'fecha': d.isoformat(), 'url': f'https://www.boe.es/buscar/doc.php?id={i}', 'modifican': more, 'otras': [o for o, _ in otras]}, 'festivos': [f.isoformat() for f in sorted(festivos(y))], 'generado': D.date.today().isoformat(), 'rimp': red, 'tramos': tr}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


def lugares(J):
    """Poblaciones: [nombre, lon, lat], una fila por alias. De OpenStreetMap (geojsonl) o, si no, del nomenclátor de la app."""
    if isinstance(J, list):
        for f in J:
            t = f['properties']; x, y = f['geometry']['coordinates'][:2]
            for k in {t.get(n) for n in ('name', 'name:es', 'alt_name', 'official_name', 'short_name')} - {None}:
                for p in {k, *re.split(r'[/;,(]| - ', k)}:
                    if len(p.strip(' )')) > 2: yield [p.strip(' )'), x, y]
        return
    for n, x, y, c in zip(J['n'], J['x'], J['y'], J['c'].split() if isinstance(J['c'], str) else J['c']):
        if c != 'ES': continue
        for k in n.split('|'):
            yield [k, x / 1000, y / 1000]
            for p in re.split(r'[/,(]', k):
                if p.strip(' )') and p != k: yield [p.strip(' )'), x / 1000, y / 1000]


if __name__ == '__main__': main()
