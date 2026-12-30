"""
Certificados raíz que trae un Android de ahora y no traían los anteriores.

Hasta Android 13 los certificados raíz solo cambian con el sistema, y un teléfono de hace tres años no sabe comprobar servidores que han cambiado de autoridad después. El callejero
oficial y la foto aérea del IGN firman desde 2025 con una autoridad griega (HARICA) que llegó a Android con la versión 14: en un Android 13 no contestaban nunca. Y en un Android 7.0 no
contesta nada que firme Let's Encrypt, que es casi todo.

Atajo lleva dentro los que faltan de las autoridades con las que firman sus servidores (tools/sondas/certificados.py dice cuáles son), y solo en los Android que los necesitan
(res/xml y res/xml-v34). No se fía de ninguno del que no se fíe ya un Android actual: la lista sale de AOSP. Con todos los de esas autoridades, y no solo con el que usan hoy, un cambio
al certificado siguiente no los deja otra vez sin servicio.

  generar.py <salida.pem> [resumen.txt]     necesita llegar a android.googlesource.com: se ejecuta en GitHub (tools/sondas/raices.sh)
"""
import datetime, io, sys, tarfile, time, urllib.request

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization

B = 'https://android.googlesource.com/platform/'
ANTES = [('7.0', 'android-7.0.0_r1'), ('7.1', 'android-7.1.1_r1'), ('8.0', 'android-8.0.0_r1'), ('8.1', 'android-8.1.0_r1'), ('9', 'android-9.0.0_r1'), ('10', 'android-10.0.0_r1'), ('11', 'android-11.0.0_r1'), ('12', 'android-12.0.0_r1'), ('12L', 'android-12.1.0_r1'), ('13', 'android-13.0.0_r1')]
AUTORIDADES = {
    'Hellenic Academic': 'CartoCiudad, foto aérea del IGN, datos.gob.es', 'Internet Security Research Group': "Let's Encrypt: GitHub, Wikipedia, OpenStreetMap, Photon, rutas, DGT, Junta de Castilla y León, Francia",
    'FNMT-RCM': 'administración española', 'GlobalSign': 'Generalitat de Catalunya', 'Sectigo': 'Euskadi, Generalitat, Géoplateforme', 'DigiCert': 'Ministerio (gasolineras), Madrid, Países Bajos, Noruega, Estados Unidos',
    'Google Trust Services': 'mapa (OpenFreeMap), Londres, códigos postales', 'Amazon': 'Suiza, Finlandia, IDEE', 'Deutsche Telekom': 'Autobahn',
}
AHORA = ['external/conscrypt/+archive/refs/heads/main/apex/ca-certificates/files.tar.gz', 'system/ca-certificates/+archive/refs/heads/main/files.tar.gz', 'system/ca-certificates/+archive/refs/tags/android-16.0.0_r1/files.tar.gz', 'system/ca-certificates/+archive/refs/tags/android-15.0.0_r1/files.tar.gz']
huella = lambda c: c.fingerprint(hashes.SHA256()).hex()


def lee(ruta):
    for i in range(4):
        try:
            with urllib.request.urlopen(B + ruta, timeout=60) as r: t = tarfile.open(fileobj=io.BytesIO(r.read()))
            break
        except Exception as e:
            if getattr(e, 'code', 0) == 404: return {}
            if i == 3: raise
            time.sleep(5 * (i + 1))
    out = {}
    for m in t.getmembers():
        if m.isfile():
            b = t.extractfile(m).read(); i = b.find(b'-----BEGIN')
            if i >= 0: c = x509.load_pem_x509_certificate(b[i:]); out[huella(c)] = c
    time.sleep(1)
    return out


def nombre(c):
    v = {a.oid: a.value for a in c.subject}
    return ', '.join(x for x in (v.get(x509.NameOID.COMMON_NAME) or v.get(x509.NameOID.ORGANIZATIONAL_UNIT_NAME), v.get(x509.NameOID.ORGANIZATION_NAME)) if x)


if __name__ == '__main__':
    ahora, de = {}, ''
    for r in AHORA:
        ahora = lee(r)
        if ahora: de = r; break
    antes = {v: lee(f'system/ca-certificates/+archive/refs/tags/{t}/files.tar.gz') for v, t in ANTES}
    if len(ahora) < 100 or any(len(x) < 100 for x in antes.values()): sys.exit(f'listas incompletas: {len(ahora)}, { {v: len(x) for v, x in antes.items()} }')
    hoy = datetime.datetime.now(datetime.timezone.utc); l = []
    for h, c in ahora.items():
        no = [v for v, x in antes.items() if h not in x]
        if no and c.not_valid_after_utc > hoy and any(a in nombre(c) for a in AUTORIDADES): l.append((nombre(c), h, c, no))
    l.sort(key=lambda x: (x[0].lower(), x[1]))
    # Solo las líneas del certificado: Android no lee comentarios en medio de un PEM con varios
    open(sys.argv[1], 'wb').write(b''.join(c.public_bytes(serialization.Encoding.PEM) for _, _, c, _ in l))
    s = [f'{len(l)} certificados raíz, de los {len(ahora)} que trae un Android de ahora ({de.split("/+archive/")[0]}, {de.split("/+archive/")[1].split("/apex")[0].split("/files")[0]}, {hoy:%d/%m/%Y})', f'Los que ya traían: { {v: len(set(x) & set(ahora)) for v, x in antes.items()} }']
    s += [f"{n} · {h[:16]}… · hasta {c.not_valid_after_utc:%Y} · falta en Android {', '.join(no)}" for n, h, c, no in l]
    t = '\n'.join(s); print(t)
    if len(sys.argv) > 2: open(sys.argv[2], 'w', encoding='utf-8').write(t + '\n')
