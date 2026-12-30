"""
Con qué certificado raíz firma cada servidor que usa Atajo, y desde qué Android viene ese raíz de fábrica (los que trae AOSP en cada versión).

En las pasadas de los emuladores, el callejero oficial no contestaba nunca en los de Android 13 y sí en los de Android 14 en adelante: hasta el 14 los certificados raíz solo cambian
con el sistema. Una conexión por servidor, sin pedir nada.
"""
import io, socket, ssl, subprocess, sys, tarfile, time, urllib.request

subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'cryptography>=42', 'certifi'], check=True)
import certifi
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization

SERVIDORES = """routing.openstreetmap.de valhalla1.openstreetmap.de valhalla.openstreetmap.de nominatim.openstreetmap.org www.openstreetmap.org overpass-api.de overpass.private.coffee photon.komoot.io tiles.openfreemap.org
github.com raw.githubusercontent.com release-assets.githubusercontent.com objects.githubusercontent.com es.wikipedia.org www.wikidata.org commons.wikimedia.org upload.wikimedia.org api.open-meteo.com
www.cartociudad.es pnoa.ign.es www.ign.es tms-pnoa-ma.idee.es sedeaplicaciones.minetur.gob.es energia.serviciosmin.gob.es nap.dgt.es infocar.dgt.es www.boe.es datos.gob.es informo.madrid.es datos.madrid.es api.euskadi.eus opendata.euskadi.eus
analisis.datosabiertos.jcyl.es analisi.transparenciacatalunya.cat public.opendatasoft.com www.gencat.cat www.bison-fute.gouv.fr tipi.bison-fute.gouv.fr transport.data.gouv.fr www.data.gouv.fr static.data.gouv.fr recherche-entreprises.api.gouv.fr data.geopf.fr
verkehr.autobahn.de tie.digitraffic.fi opendata.ndw.nu api.tfl.gov.uk api.ratings.food.gov.uk api.postcodes.io api.pdok.nl api3.geo.admin.ch ws.geonorge.no geocoding.geo.census.gov api.tomtom.com server.arcgisonline.com""".split()
ANDROID = [('7.0', 'android-7.0.0_r1'), ('7.1', 'android-7.1.1_r1'), ('8.0', 'android-8.0.0_r1'), ('9', 'android-9.0.0_r1'), ('10', 'android-10.0.0_r1'), ('11', 'android-11.0.0_r1'), ('12', 'android-12.0.0_r1'), ('13', 'android-13.0.0_r1'), ('14', 'android-14.0.0_r1')]
huella = lambda c: c.fingerprint(hashes.SHA256()).hex()
quien = lambda n: next((a.value for a in n if a.oid == x509.NameOID.COMMON_NAME), None) or next((a.value for a in n if a.oid == x509.NameOID.ORGANIZATIONAL_UNIT_NAME), n.rfc4514_string())


def almacen(tag):
    for ruta in (f'refs/tags/{tag}', f'refs/heads/{tag}'):
        try:
            with urllib.request.urlopen(f'https://android.googlesource.com/platform/system/ca-certificates/+archive/{ruta}/files.tar.gz', timeout=60) as r: t = tarfile.open(fileobj=io.BytesIO(r.read()))
            out = []
            for m in t.getmembers():
                if m.isfile():
                    b = t.extractfile(m).read(); i = b.find(b'-----BEGIN')
                    if i >= 0: out.append(x509.load_pem_x509_certificate(b[i:]))
            return out
        except Exception as e: print('  ', tag, type(e).__name__, e)
        time.sleep(1)
    return []


def cadena(h):
    c = ssl.create_default_context(cafile=certifi.where()); err = ''
    for verifica in (True, False):
        if not verifica: c.check_hostname = False; c.verify_mode = ssl.CERT_NONE
        try:
            with socket.create_connection((h, 443), timeout=15) as s, c.wrap_socket(s, server_hostname=h) as t:
                return [x509.load_der_x509_certificate(ssl.PEM_cert_to_DER_cert(x.public_bytes())) for x in t._sslobj.get_unverified_chain()], err
        except Exception as e: err = f'{type(e).__name__} {e}'[:160]
    return [], err


def firma(a, c):
    try: c.verify_directly_issued_by(a); return True
    except Exception: return False


def vale(ch, raices):
    """La raíz de esas con la que se cierra la cadena, o None. Como Android: vale cualquiera de los que manda el servidor si está en el almacén o lo firma uno que está."""
    clave = lambda c: (c.subject, c.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo))
    por = {}
    for r in raices: por.setdefault(r.subject, []).append(r)
    actual, vistos = ch[0], set()
    while actual is not None and huella(actual) not in vistos:
        vistos.add(huella(actual))
        for r in por.get(actual.subject, []):
            if clave(r) == clave(actual): return r
        for r in por.get(actual.issuer, []):
            if firma(r, actual): return r
        actual = next((x for x in ch if x.subject == actual.issuer and huella(x) not in vistos and firma(x, actual)), None)
    return None


A = {v: almacen(t) for v, t in ANDROID}
print({v: len(x) for v, x in A.items()})
# Los que lleva la aplicación para los Android de antes del 14
PROPIAS = x509.load_pem_x509_certificates(open('../../android/app/src/main/res/raw/raices.pem', 'rb').read())
print(f'{len(PROPIAS)} en la aplicación'); con = {}
moz = x509.load_pem_x509_certificates(open(certifi.where(), 'rb').read())
falta = {}
for h in SERVIDORES:
    ch, err = cadena(h); time.sleep(0.3)
    if not ch: print(f'{h:46} SIN CADENA {err}'); continue
    r, no = vale(ch, moz), [v for v, x in A.items() if x and not vale(ch, x)]
    aun = [v for v, x in A.items() if x and not vale(ch, x + (PROPIAS if v != '14' else []))]; con[h] = aun
    print(f"{h:46} {('raíz: ' + quien(r.subject)) if r else 'sin raíz conocida'} · manda {' < '.join(quien(c.subject) for c in ch)} · {'sin los de la aplicación FALLA en Android ' + ', '.join(no) if no else 'bien en todos'}{' · AUN CON ELLOS FALLA en ' + ', '.join(aun) if aun else ' · con ellos, bien en todos' if no else ''}{' · ' + err if err else ''}")
    if no and r: falta.setdefault(huella(r), [quien(r.subject), set(), []]); falta[huella(r)][1].update(no); falta[huella(r)][2].append(h)
print(f"\nCON LOS DE LA APLICACIÓN: {sum(not x for x in con.values())} de {len(con)} servidores, bien en todos los Android")
print('\nRAÍCES QUE FALTAN')
for f, (n, v, l) in falta.items():
    print(f, n, sorted(v), l); r = next(c for c in moz if huella(c) == f); print(r.public_bytes(serialization.Encoding.PEM).decode())
