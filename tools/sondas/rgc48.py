"""Texto vigente de los artículos 48 y 39 del Reglamento General de Circulación y de los de mercancías peligrosas."""
import html, re, sys, urllib.request
def limpio(x): return re.sub(r'[ \t]+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'</(tr|p)>', '\n', re.sub(r'</t[dh]>', ' | ', x)))))
for i, bl in (('BOE-A-2003-23514', ('a48', 'a39')), ('BOE-A-2014-2110', ('a5', 'a6')), ('BOE-A-2007-10557', ('a2', 'a3'))):
    for b in bl:
        try:
            x = urllib.request.urlopen(urllib.request.Request(f'https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/{i}/texto/bloque/{b}', headers={'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/xml'}), timeout=25).read().decode('utf8', 'replace')
            v = re.findall(r'<version\s+([^>]*)>(.*?)</version>', x, re.S); print(f'\n@@ {i} {b} {v[-1][0]}\n{limpio(v[-1][1])[:9000]}', flush=True)
        except Exception as e: print('\n@@', i, b, 'ERROR', e, flush=True)
