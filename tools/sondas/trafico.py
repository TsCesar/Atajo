"""Tráfico oficial y abierto fuera de la DGT: formatos, tamaño, número de incidencias y condiciones."""
import json, urllib.request, gzip, re, collections
UA = {'User-Agent': 'Atajo-datos/3.0 (+https://github.com/TsCesar/Atajo)', 'Accept-Encoding': 'gzip'}
def get(u, h={}):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={**UA, **h}), timeout=90); b = r.read()
    if b[:2] == b'\x1f\x8b': b = gzip.decompress(b)
    return r, b
def ver(nombre, u, ver_xml=True, h={}):
    print(f'\n=== {nombre}\n{u}')
    try:
        r, b = get(u, h); t = b.decode('utf8', 'replace')
        print(r.status, r.headers.get('content-type'), len(b), 'CORS:', r.headers.get('access-control-allow-origin'), 'modificado', r.headers.get('last-modified'))
        if ver_xml:
            print(t[:700]); tipos = collections.Counter(re.findall(r'xsi:type="(?:\w+:)?(\w+)"', t)); print(dict(tipos.most_common(25)))
            i = t.find('<situationRecord'); i = i if i >= 0 else t.find(':situationRecord'); print(t[max(0, i - 600):i + 3200])
        else: print(t[:2600])
    except Exception as e: print('ERROR', e)
ver('Francia · red nacional (DIR)', 'http://tipi.bison-fute.gouv.fr/bison-fute-ouvert/publicationsDIR/Evenementiel-DIR/grt/RRN/content.xml')
ver('Países Bajos · NDW incidentes', 'https://opendata.ndw.nu/incidents.xml.gz')
ver('Países Bajos · NDW índice', 'https://opendata.ndw.nu/', False)
ver('Flandes · Verkeerscentrum', 'https://www.verkeerscentrum.be/uitwisseling/datex2v3full')
ver('Finlandia · Digitraffic', 'https://tie.digitraffic.fi/api/traffic-message/v1/messages?inactiveHours=0&includeAreaGeometry=false&situationType=TRAFFIC_ANNOUNCEMENT', False, {'Digitraffic-User': 'Atajo'})
ver('Euskadi · incidencias', 'https://api.euskadi.eus/traffic/v1.0/incidences?_page=1', False)
ver('Alemania · Autobahn GmbH, carreteras', 'https://verkehr.autobahn.de/o/autobahn/', False)
ver('Alemania · A3 avisos', 'https://verkehr.autobahn.de/o/autobahn/A3/services/warning', False)
ver('Alemania · A3 aparcamientos de camión', 'https://verkehr.autobahn.de/o/autobahn/A3/services/parking_lorry', False)
ver('Luxemburgo · CITA', 'https://www.cita.lu/info_trafic/datex/situationrecord.xml')
ver('Madrid · incidencias en la vía pública', 'https://informo.madrid.es/informo/tmadrid/incid_aytomadrid.xml', False)
ver('Portugal · IP', 'https://servicos.infraestruturasdeportugal.pt/pt-pt/transito', False)
ver('Reino Unido · TfL', 'https://api.tfl.gov.uk/Road/all/Disruption', False)
