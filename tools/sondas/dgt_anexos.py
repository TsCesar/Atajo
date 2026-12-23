"""Anexos de la resolución anual de la DGT (BOE): estructura de sus tablas, para poder leerlas con un programa."""
import re, urllib.request
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=60).read().decode('utf8', 'replace')
x = get('https://www.boe.es/diario_boe/xml.php?id=BOE-A-2026-1255')
cab = [(m.start(), re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', m[0])).strip()) for m in re.finditer(r'<p class="(?:anexo\w*|capitulo\w*|centro\w*|titulo\w*)"[^>]*>.*?</p>', x, re.S)]
for p, t in cab: print(p, t[:200])
print('tablas', len(re.findall('<table', x)))
def tabla(h):
    out = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', h, re.S):
        out.append(' | '.join((re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', c[1])).strip() + (('{' + c[0].strip() + '}') if 'span' in c[0] else '')) for c in re.findall(r'<t[dh]([^>]*)>(.*?)</t[dh]>', tr, re.S)))
    return out
fin = 0
for i, m in enumerate(re.finditer(r'<table.*?</table>', x, re.S)):
    antes = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', x[max(fin, m.start() - 700):m.start()])).strip(); fin = m.end()
    t = tabla(m[0]); print(f'\n##### tabla {i} · {len(t)} filas · en {m.start()} · antes: {antes[-420:]}')
    for r in (t if len(t) < 40 else t[:26] + ['…'] + t[-6:]): print('  ', r[:300])
for i in ('Resolución de 16 de junio de 2026', 'Resolución de 23 de marzo de 2026', 'Resolución de 19 de febrero de 2026'): print(i, re.findall(r'BOE-A-2026-\d+', x)[:12])
import datetime as D
for d0, d1 in ((D.date(2026, 2, 19), D.date(2026, 3, 5)), (D.date(2026, 3, 23), D.date(2026, 4, 5)), (D.date(2026, 6, 16), D.date(2026, 6, 30))):
    d = d0
    while d <= d1:
        try:
            for m in re.findall(r'<item>(.*?)</item>', get(f'https://www.boe.es/datosabiertos/api/boe/sumario/{d:%Y%m%d}'), re.S):
                if re.search('regulaci.n de tr.fico durante el a.o 2026', m): print(d, re.search(r'BOE-A-\d+-\d+', m)[0], re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', m))[:300])
        except Exception: pass
        d += D.timedelta(1)
