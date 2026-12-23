"""Texto vigente de los artículos que usa Atajo Truck, de fuentes oficiales (BOE consolidado y EUR-Lex)."""
import html, json, re, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (compatible; Atajo-datos/3.0; +https://github.com/TsCesar/Atajo)', 'Accept-Language': 'es'}
def get(u, acc='*/*'):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Accept': acc}), timeout=90); return r.read().decode('utf8', 'replace'), r.geturl()
limpio = lambda x: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip()
API = 'https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/'
for i, bl in (('BOE-A-2003-23514', ['a48', 'a39', 'a37', 'a18', 'a14', 'a12', 'a99']), ('BOE-A-1999-1826', ['a14', 'a10']), ('BOE-A-2014-2110', ['a5', 'a6', 'a1', 'a2']), ('BOE-A-2007-10557', ['a2', 'a3', 'a4']), ('BOE-A-1995-21346', ['a10bi', 'a10', 'a11', 'a8', 'a12bi', 'a12'])):
    for b in bl:
        try:
            x, _ = get(f'{API}{i}/texto/bloque/{b}', 'application/xml')
            vs = re.findall(r'<version ([^>]*)>(.*?)</version>', x, re.S)
            at, t = vs[-1] if vs else ('', x); print(f'\n@@ {i} {b} versiones={len(vs)} {at}\n{limpio(t)[:6500]}')
        except Exception as e: print('\n@@', i, b, 'ERROR', e)
for n, u in (('561/2006', 'https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:02006R0561-20241231'), ('561/2006 b', 'https://eur-lex.europa.eu/legal-content/ES/ALL/?uri=CELEX:32006R0561'), ('561 boe', 'https://www.boe.es/buscar/doc.php?id=DOUE-L-2006-80714'), ('96/53', 'https://eur-lex.europa.eu/legal-content/ES/TXT/HTML/?uri=CELEX:01996L0053-20190814'), ('2020/1054', 'https://www.boe.es/buscar/doc.php?id=DOUE-L-2020-81226')):
    try:
        x, f = get(u, 'text/html'); t = limpio(re.sub(r'(?s)<(script|style).*?</\1>', ' ', x)); print(f'\n@@ {n} {f} {len(t)}')
        for k in ('Artículo 6', 'Artículo 7', 'Artículo 8', '2,5 toneladas', '40 toneladas', '11,5 toneladas'):
            for m in list(re.finditer(k, t))[:2]: print('  --', k, ':', t[m.start():m.start() + 1100])
    except Exception as e: print('\n@@', n, 'ERROR', e)
