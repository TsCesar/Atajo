"""Baja el XML del BOE de la resolución anual de la DGT y de las que la modifican, para probar el lector con el texto real."""
import gzip, base64, urllib.request
H = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept': 'application/xml'}
for i in ('BOE-A-2026-1255', 'BOE-A-2026-2147', 'BOE-A-2026-2625', 'BOE-A-2026-4377', 'BOE-A-2026-7127', 'BOE-A-2026-13892'):
    try:
        b = urllib.request.urlopen(urllib.request.Request(f'https://www.boe.es/diario_boe/xml.php?id={i}', headers=H), timeout=90).read()
        print('@@', i, len(b), base64.b64encode(gzip.compress(b)).decode())
    except Exception as e: print('ERROR', i, e)
