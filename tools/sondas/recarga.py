"""Puntos de recarga del Punto de Acceso Nacional (DGT y MITERD, DATEX II v3) y gasolineras del Ministerio: ¿se pueden leer, cuánto ocupan y qué traen?"""
import collections, io, json, re, urllib.request, xml.etree.ElementTree as ET
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept': '*/*'}
def baja(u, t=240):
    r = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=t); b = r.read(); print(u, r.status, len(b), dict(list(r.headers.items())[:8])); return b
for u in ('https://infocar.dgt.es/datex2/v3/miterd/EnergyInfrastructureTablePublication/electrolineras.xml', 'https://infocar.dgt.es/datex2/v3/miterd/EnergyInfrastructureTablePublication/'):
    try:
        b = baja(u); print(b[:3500].decode('utf8', 'replace')); 
        if b[:5] == b'<?xml' or b'<d2' in b[:400] or b'payload' in b[:2000]:
            tag = lambda e: e.tag.split('}')[-1]; n = collections.Counter(); con = collections.Counter(); pot = collections.Counter(); ej = []
            for _, e in ET.iterparse(io.BytesIO(b)):
                n[tag(e)] += 1
                if tag(e) == 'connectorType': con[e.text] += 1
                if tag(e) == 'maxPowerAtSocket': pot[int(float(e.text or 0) / 1000)] += 1
                if tag(e) == 'energyInfrastructureSite' and len(ej) < 2: ej.append(ET.tostring(e, encoding='unicode')[:5000])
            print(n.most_common(70)); print(con.most_common()); print(sorted(pot.items())[:60]); print('\n----\n'.join(ej))
            break
    except Exception as e: print(u, type(e).__name__, str(e)[:200])
try:
    b = baja('https://sedeaplicaciones.minetur.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/'); d = json.loads(b.decode('utf-8-sig')); print(d['Fecha'], len(d['ListaEESSPrecio']), json.dumps(d['ListaEESSPrecio'][0], ensure_ascii=False)[:1200])
except Exception as e: print('MITECO', type(e).__name__, str(e)[:200])
