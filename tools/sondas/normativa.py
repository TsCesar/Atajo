"""Localiza en el BOE las normas de transporte por carretera que cita el estudio de camiones, con fecha y vigencia."""
import json, re, urllib.request, urllib.parse
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)'}
def get(u, a='application/json'):
    return urllib.request.urlopen(urllib.request.Request(u, headers={**UA, 'Accept': a}), timeout=60).read().decode('utf8', 'replace')
def busca(q):
    print('\n=== buscar', q)
    try:
        j = json.loads(get('https://www.boe.es/datosabiertos/api/legislacion-consolidada?limit=8&query=' + urllib.parse.quote(json.dumps({'query': {'query_string': {'query': q}}, 'sort': [{'fecha_publicacion': 'desc'}]}))))
        for x in j.get('data') or []: print(x['identificador'], x.get('fecha_disposicion'), x.get('fecha_vigencia'), x.get('estatus_derogacion'), x['titulo'][:220])
    except Exception as e: print('ERROR', e)
for q in ('titulo:(mercancias and peligrosas and carretera)', 'titulo:(vehiculos and pesados and mercancias)', 'titulo:(tacografo)', 'titulo:(ordenacion and transportes and terrestres)', 'titulo:(movilidad and sostenible)', 'titulo:(bajas and emisiones)', 'titulo:(transporte and jornada and carretera)', 'titulo:("Reglamento General de Vehiculos")'): busca(q)
def boe(q):
    print('\n=== boletines', q)
    try:
        h = get('https://www.boe.es/buscar/boe.php?' + urllib.parse.urlencode({'campo[0]': 'TIT', 'dato[0]': q, 'sort_field[0]': 'FPU', 'sort_order[0]': 'desc', 'accion': 'Buscar', 'page_hits': '20'}), 'text/html')
        for m in re.findall(r'<li class="resultado-busqueda">(.*?)</li>', h, re.S)[:10]:
            i = re.search(r'id=(BOE-A-[\d-]+)', m); print(i[1] if i else '', re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', m)).strip()[:420])
    except Exception as e: print('ERROR', e)
for q in ('medidas especiales de regulación del tráfico durante el año 2026', 'medidas especiales de regulación del tráfico', 'masas y dimensiones vehículos'): boe(q)
def texto(i):
    print('\n=== texto', i)
    try:
        x = get(f'https://www.boe.es/diario_boe/xml.php?id={i}', 'application/xml'); t = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', x)); print(len(t)); return t
    except Exception as e: print('ERROR', e); return ''
import sys
# Resolución anual de la DGT: su texto completo, para leer horarios, mercancías y tramos
h = get('https://www.boe.es/buscar/boe.php?' + urllib.parse.urlencode({'campo[0]': 'TIT', 'dato[0]': 'medidas especiales de regulación del tráfico durante el año 2026', 'accion': 'Buscar'}), 'text/html')
ids = re.findall(r'id=(BOE-A-2026-\d+)', h); print('ids', ids[:5])
if ids:
    t = texto(ids[0]); print(t[:14000])
    for k in ('Anexo', 'ANEXO'): print(k, [m.start() for m in re.finditer(k, t)][:20])
# Reglamento General de Vehículos, anexo IX: masas y dimensiones
try:
    ix = get('https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/BOE-A-1999-1826/texto/indice', 'application/xml')
    for m in re.findall(r'<bloque>(.*?)</bloque>', ix, re.S):
        if re.search('IX|masas|dimensiones', m, re.I): print(re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', m)).strip()[:160])
    full = get('https://www.boe.es/datosabiertos/api/legislacion-consolidada/id/BOE-A-1999-1826/texto', 'application/xml'); t = re.sub(r'\s+', ' ', re.sub('<[^>]+>', ' ', full))
    for m in list(re.finditer(r'ANEXO IX', t))[-3:]: print(m.start(), t[m.start():m.start() + 200])
    i = [m.start() for m in re.finditer(r'ANEXO IX', t)]; 
    if i: print(t[i[-1]:i[-1] + 16000])
except Exception as e: print('ERROR', e)
