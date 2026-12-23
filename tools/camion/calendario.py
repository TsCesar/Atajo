"""Restricciones de tráfico a camiones por calendario: lee la resolución anual de la Dirección General de Tráfico en
el BOE y la deja en datos que la app puede cruzar con una ruta.

  calendario.py <año> <red.osm.pbf con las carreteras> <ciudades.json> <salida.json>

De cada tramo: carretera, puntos kilométricos, poblaciones, días concretos, horas, sentido, a quién afecta y su trazado,
que se saca de OpenStreetMap siguiendo la carretera entre las dos poblaciones. Si la longitud del trazado no cuadra con
los kilómetros que da la norma, el tramo se marca como no situado: la app lo enseña en texto, no como certeza.
"""
import collections, datetime as D, heapq, html, json, math, re, subprocess, sys, unicodedata, urllib.request

UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/xml'}
MES = {m: i + 1 for i, m in enumerate('enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split())}
DIA = {'lunes': 0, 'martes': 1, 'miercoles': 2, 'jueves': 3, 'viernes': 4, 'sabado': 5, 'domingo': 6}


def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=90).read().decode('utf8', 'replace')
def fold(s): return re.sub(r'\s+', ' ', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip()
def limpio(x): return re.sub(r'\s+', ' ', html.unescape(re.sub('<[^>]+>', ' ', x))).strip()


def resolucion(y):
    """Busca en los sumarios del BOE la resolución del año y, si las hay, las que la corrigen o modifican."""
    main, more, d = None, [], D.date(y, 1, 2)
    hoy = min(D.date.today(), D.date(y, 12, 31))
    while d <= hoy:
        try:
            s = get(f'https://www.boe.es/datosabiertos/api/boe/sumario/{d:%Y%m%d}')
            for m in re.findall(r'<item>(.*?)</item>', s, re.S):
                t = limpio(m)
                if re.search(rf'medidas especiales de regulaci.n de(l)? tr.fico durante el a.o {y}', t):
                    i = re.search(r'BOE-A-\d+-\d+', m)[0]
                    if main is None: main = (i, d)
                    elif i != main[0]: more.append(i)
        except Exception:  # noqa: BLE001  (domingos y festivos sin boletín)
            pass
        d += D.timedelta(1)
        if main is None and d > D.date(y, 3, 31): break
    return main, more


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
    for m in re.finditer(r'(\d{1,2})[,:.]?(\d{2})?\s*(?:-|a|hasta(?: las)?)\s*(\d{1,2})[,:.]?(\d{2})?', t): out.append([int(m[1]) * 60 + int(m[2] or 0), int(m[3]) * 60 + int(m[4] or 0)])
    return out


def tablas(x):
    """Títulos y tablas en el orden del documento, con las celdas combinadas desplegadas."""
    out = []
    for m in re.finditer(r'<p class="(?:anexo\w*|capitulo\w*|centro\w*|titulo\w*)"[^>]*>(.*?)</p>|<p[^>]*>(.*?)</p>|(<table.*?</table>)', x, re.S):
        if m[1] is not None: out.append(('t', limpio(m[1])))
        elif m[2] is not None: out.append(('p', limpio(m[2])))
        else:
            rows, span = [], {}
            for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', m[3], re.S):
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


def leer(x, y):
    """Tramos de los anexos II, V y VII."""
    out, anexo, titulo, sub = [], '', '', ''
    for k, v in tablas(x):
        if k == 't':
            if v.startswith('ANEXO'): anexo = v.split()[1]; titulo = sub = ''
            else: titulo = v; sub = '' if anexo != 'V' else sub
            if anexo == 'V' and re.match(r'\d\.º', v): sub = v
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
                    out.append({'r': r[0].replace('(*)', '').strip(), 'a': [pk(r[1]), r[2].rstrip('.')], 'b': [pk(r[3]), r[4].rstrip('.')], 'h': h2, 's': r[6].rstrip('.'), 'w': who, 'd': ds, 'm': titulo if anexo != 'VII' else 'Todos los días'})
            elif anexo == 'V' and re.match(r'Carretera Puntos', h):
                for r in v[1:]:
                    m = re.search(r'PK\.?\s*([\d,]+)\s*AL\s*([\d,]+)\s*(?:\((.*)\))?', r[1])
                    if not m: print('sin leer', r, file=sys.stderr); continue
                    road = re.sub(r'\s*\(.*', '', r[0]).strip(' .')
                    out.append({'r': road, 'a': [pk(m[1]), m[3] or r[2].strip(' .').title()], 'b': [pk(m[2]), r[2].strip(' .').title()], 'h': horas(r[4]), 's': 'CRECIENTE' if '(CREC' in r[0] else 'DECRECIENTE' if '(DECREC' in r[0] else 'Ambos sentidos', 'w': 'adr', 'd': 'laborables' if 'LABORABLES' in r[4].upper() else 'siempre', 'm': 'Días laborables' if 'LABORABLES' in r[4].upper() else 'Todos los días', 'p': r[3].strip(' .').title()})
            elif anexo == 'V' and re.match(r'Fechas Horas', h):
                who = 'adr' if 'peligrosas' in sub else 'especial'
                for r in v[1:]:
                    for d in dias(r[0], y): out.append({'r': '*', 'h': horas(r[1]), 'w': who, 'd': [d.isoformat()], 'm': r[0].rstrip('.'), 'n': (re.search(r'\((en .*)\)', r[1]) or [0, ''])[1]})
    return out


# --- situar cada tramo en el mapa ---------------------------------------------------------------------------------

def metros(a, b): return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians((a[1] + b[1]) / 2)), (a[1] - b[1]) * 110574)


def carreteras(pbf, refs):
    """Grafo de cada carretera por su número, a partir de los tramos de OpenStreetMap."""
    p = subprocess.Popen(['osmium', 'export', pbf, '-f', 'geojsonseq', '-x', 'print_record_separator=false', '--geometry-types=linestring'], stdout=subprocess.PIPE, text=True)
    g = {r: collections.defaultdict(list) for r in refs}
    for l in p.stdout:
        if '"ref"' not in l: continue
        f = json.loads(l); t = f['properties']; c = [(round(x, 6), round(y, 6)) for x, y in f['geometry']['coordinates']]
        for r in {re.sub(r'\s+', '', x).upper() for x in t.get('ref', '').split(';')}:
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
    for n in ns: grid[(int(n[0] * 200), int(n[1] * 200))].append(n)
    dist, prev, q = {}, {}, []
    for d, n in sa: dist[n] = d * 3; heapq.heappush(q, (d * 3, n))
    best = None
    while q:
        d, n = heapq.heappop(q)
        if d > dist.get(n, 1e18): continue
        if best and d >= best[0]: break
        if n in sb and (best is None or d + sb[n] * 3 < best[0]): best = (d + sb[n] * 3, n)
        nb = list(g[n])
        if len(nb) <= 0:  # final de tramo: se busca la continuación cercana
            cx, cy = int(n[0] * 200), int(n[1] * 200)
            nb += [(m, metros(n, m) * 2.5) for i in range(-1, 2) for j in range(-1, 2) for m in grid[(cx + i, cy + j)] if m != n and metros(n, m) < 450]
        for m, w in nb:
            if d + w < dist.get(m, 1e18): dist[m] = d + w; prev[m] = n; heapq.heappush(q, (d + w, m))
    if not best: return None
    n = best[1]; path = [n]
    while n in prev: n = prev[n]; path.append(n)
    return path[::-1]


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
    main_, more = resolucion(y)
    if not main_: print(f'La resolución de {y} todavía no se ha publicado'); sys.exit(3)
    i, d = main_; x = get(f'https://www.boe.es/diario_boe/xml.php?id={i}'); tr = leer(x, y)
    print(f'{i} ({d}): {len(tr)} tramos; la modifican {more}')
    J = json.load(open(ciudades)); town = collections.defaultdict(list)
    for t in lugares(J): town[fold(t[0])].append(t)
    refs = {re.sub(r'\s+', '', t['r']).upper() for t in tr if t['r'] != '*'}
    g = carreteras(pbf, refs); memo = {}

    def sitio(name, road, near=None):
        """Población o enlace citado: el homónimo más cercano a esa carretera."""
        s = fold(re.sub(r'\(.*?\)', ' ', name)); s = re.sub(r'\b(enlace|salida|limite|frontera|alto|cruce|acceso|de la|a la)\b.*', '', s).strip(' .-') or fold(name)
        s = re.sub(r'^s\. ', 'san ', s)
        for k in (s, s.split(' - ')[0], s.split('/')[0].strip(), s.split('-')[0].strip()):
            c = town.get(k)
            if c:
                ns = list(road)[::25] if road else []
                return min(c, key=lambda t: min((metros((t[1], t[2]), n) for n in ns), default=0))
        return None
    ok = 0
    for t in tr:
        if t['r'] == '*': continue
        r = re.sub(r'\s+', '', t['r']).upper(); key = (r, t['a'][1], t['b'][1], t['s'] == 'Ambos sentidos')
        if key not in memo:
            A, B = sitio(t['a'][1], g[r]), sitio(t['b'][1], g[r]); l = None
            if A and B and A[:3] != B[:3]:
                km = abs((t['a'][0] or 0) - (t['b'][0] or 0)); l = []
                for p, q in ((A, B), (B, A)) if t['s'].lower().startswith('ambos') else ((A, B),):
                    c = camino(g[r], (p[1], p[2]), (q[1], q[2]))
                    if not c: l = None; break
                    L = sum(metros(u, v) for u, v in zip(c, c[1:])) / 1000
                    if not (km * 0.7 - 4 <= L <= km * 1.35 + 6): print(f'  no cuadra {t["r"]} {t["a"]} {t["b"]}: {L:.0f} km', file=sys.stderr); l = None; break
                    l.append(polilinea(simplifica(c)))
            elif not (A and B): print(f'  sin situar {t["r"]} {t["a"][1]} ({bool(A)}) {t["b"][1]} ({bool(B)})', file=sys.stderr)
            memo[key] = l
        if memo[key]: t['g'] = memo[key]; ok += 1
    n = sum(t['r'] != '*' for t in tr)
    print(f'situados {ok} de {n}')
    json.dump({'v': 1, 'cc': 'ES', 'anio': y, 'norma': {'id': i, 'fecha': d.isoformat(), 'url': f'https://www.boe.es/buscar/doc.php?id={i}', 'modifican': more}, 'festivos': [f.isoformat() for f in sorted(festivos(y))], 'generado': D.date.today().isoformat(), 'tramos': tr}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


def lugares(J):
    """Nomenclátor de la app (web/public/ciudades.json), solo España: [nombre, lon, lat], una fila por alias."""
    for n, x, y, c in zip(J['n'], J['x'], J['y'], J['c'].split() if isinstance(J['c'], str) else J['c']):
        if c != 'ES': continue
        for k in n.split('|'):
            yield [k, x / 1000, y / 1000]
            for p in re.split(r'[/,(]', k):
                if p.strip(' )') and p != k: yield [p.strip(' )'), x / 1000, y / 1000]


if __name__ == '__main__': main()
