"""Texto vigente de las normas que usa Atajo Truck: última versión de cada bloque, con su fecha. BOE, datos abiertos."""
import json, re, urllib.request, datetime as D
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
def get(u, a='application/xml'): return urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Accept': a}), timeout=60).read().decode('utf8', 'replace')
API = 'https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/'
def limpio(x):
    x = re.sub(r'</t[dh]>', ' | ', x); x = re.sub(r'</(tr|p|blockquote)>', '\n', x)
    return re.sub(r'\n\s*\n+', '\n', re.sub(r'[ \t]+', ' ', re.sub('<[^>]+>', ' ', x))).strip()
def bloque(i, b, n=9000):
    try:
        x = get(f'{API}{i}/texto/bloque/{b}'); v = re.findall(r'<version\s+([^>]*)>(.*?)</version>', x, re.S)
        a, t = v[-1]; print(f'\n=== {i} {b} · versiones {len(v)} · {a}\n{limpio(t)[:n]}')
    except Exception as e: print('\n===', i, b, 'ERROR', e)
bloque('BOE-A-1999-1826', 'A2-5', 12000); bloque('BOE-A-1999-1826', 'A3-3', 9000)
def meta(i):
    try:
        x = get(f'{API}{i}/metadatos'); print('\n--- ', i, {k: (re.search(f'<{k}[^>]*>(.*?)</{k}>', x) or [0, ''])[1][:200] for k in ('titulo', 'fecha_publicacion', 'fecha_vigencia', 'fecha_actualizacion', 'estatus_derogacion', 'vigencia_agotada')})
    except Exception as e: print('---', i, 'ERROR', e)
for i in ('BOE-A-2003-23514', 'BOE-A-1999-1826', 'BOE-A-2014-2110', 'BOE-A-2007-10557', 'BOE-A-1995-21346', 'BOE-A-2022-22689', 'BOE-A-2022-3290', 'BOE-A-1987-17803', 'BOE-A-2015-11722', 'BOE-A-2025-24545', 'BOE-A-2021-6624'): meta(i)
def indice(i, pat):
    try:
        x = get(f'{API}{i}/texto/indice')
        for m in re.findall(r'<bloque>(.*?)</bloque>', x, re.S):
            t = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', m)).strip()
            if re.search(pat, t, re.I): yield t.split()[0], t
    except Exception as e: print('ERROR', i, e)
for i, pat in (('BOE-A-2014-2110', r'art[ií]culo (3|4|5|6|7|8|9|10|11)\b|itinerario|circulaci'), ('BOE-A-1995-21346', r'transportes por carretera|10|11'), ('BOE-A-2022-3290', r'carga y descarga|disposici.n adicional')):
    for b, t in list(indice(i, pat))[:14]: print('\n##', t[:140]); bloque(i, b, 2200)
print('\n=== resolución anual de la DGT')
d = D.date(2026, 1, 8); hit = []
while d < D.date(2026, 4, 1) and not hit:
    try:
        x = get(f'https://www.boe.es/datosabiertos/api/boe/sumario/{d:%Y%m%d}')
        for m in re.findall(r'<item>(.*?)</item>', x, re.S):
            if re.search(r'medidas especiales de (regulaci|ordenaci)', m, re.I): hit.append(re.search(r'BOE-A-\d+-\d+', m)[0]); print(d, limpio(m)[:400])
    except Exception as e: pass
    d += D.timedelta(1)
for i in hit[:2]:
    x = get(f'https://www.boe.es/diario_boe/xml.php?id={i}'); t = limpio(x); print(i, len(t)); print(t[:16000]); print('…'); print(t[-9000:])
