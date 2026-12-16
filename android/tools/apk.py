"""Mete el dex en el APK, alinea lo que va sin comprimir y firma con el esquema v2 de Android.

    python3 apk.py base.apk classes.dex keystore.properties salida.apk

Formato: https://source.android.com/docs/security/features/apksigning/v2
"""
import hashlib
import pathlib
import struct
import sys
import zipfile
import zlib

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography.hazmat.primitives.serialization import pkcs12

# Lo que Android lee directamente del fichero tiene que ir sin comprimir
STORED = ('.arsc', '.ogg', '.woff2', '.png')
DATE = (2026 - 1980) << 9 | 1 << 5 | 1
RSA_SHA256 = 0x0103


def build_zip(entries):
    """Devuelve (contenido, directorio central, nº de entradas). Lo no comprimido queda alineado a 4 bytes."""
    body, central = bytearray(), bytearray()
    for name, data in entries:
        raw = name.encode()
        crc = zlib.crc32(data)
        method, packed = 0, data
        if not name.endswith(STORED):
            z = zlib.compressobj(9, zlib.DEFLATED, -15)
            small = z.compress(data) + z.flush()
            if len(small) < len(data):
                method, packed = 8, small
        extra = b''
        if method == 0:
            start = len(body) + 30 + len(raw) + 6
            pad = -start % 4
            extra = struct.pack('<HHH', 0xD935, 2 + pad, 4) + bytes(pad)
        flags = 0 if name.isascii() else 0x800
        at = len(body)
        common = struct.pack('<HHHHHIIIHH', 20, flags, method, 0, DATE, crc, len(packed), len(data), len(raw), len(extra))
        body += struct.pack('<I', 0x04034B50) + common + raw + extra + packed
        central += struct.pack('<IH', 0x02014B50, 20) + common + struct.pack('<HHHII', 0, 0, 0, 0, at) + raw + extra
    return bytes(body), bytes(central), len(entries)


def eocd(n, size, offset):
    return struct.pack('<IHHHHIIH', 0x06054B50, 0, 0, n, n, size, offset, 0)


def lp(b):
    return struct.pack('<I', len(b)) + b


def content_digest(*sections):
    """Huella por trozos de 1 MB, como la calcula el sistema al instalar."""
    parts = [hashlib.sha256(b'\xa5' + lp(s[i:i + 1048576])).digest() for s in sections for i in range(0, len(s), 1048576)]
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(parts)) + b''.join(parts)).digest()


def signing_block(digest, key, cert):
    der = cert.public_bytes(serialization.Encoding.DER)
    signed = lp(lp(struct.pack('<I', RSA_SHA256) + lp(digest))) + lp(lp(der)) + lp(b'')
    sig = key.sign(signed, padding.PKCS1v15(), hashes.SHA256())
    pub = key.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    signer = lp(signed) + lp(lp(struct.pack('<I', RSA_SHA256) + lp(sig))) + lp(pub)
    value = lp(lp(signer))
    pairs = struct.pack('<QI', len(value) + 4, 0x7109871A) + value
    size = len(pairs) + 24
    return struct.pack('<Q', size) + pairs + struct.pack('<Q', size) + b'APK Sig Block 42'


def main(base, dex, props, out):
    props = pathlib.Path(props)
    p = dict(line.strip().split('=', 1) for line in props.read_text().splitlines() if '=' in line and not line.startswith('#'))
    key, cert, _ = pkcs12.load_key_and_certificates((props.parent / p['storeFile']).read_bytes(), p['storePassword'].encode())
    with zipfile.ZipFile(base) as z:
        entries = [(i.filename, z.read(i)) for i in z.infolist() if not i.is_dir()]
    order = {'AndroidManifest.xml': 0, 'resources.arsc': 2}
    entries.append(('classes.dex', pathlib.Path(dex).read_bytes()))
    entries.sort(key=lambda e: (1 if e[0] == 'classes.dex' else order.get(e[0], 3), e[0]))
    body, central, n = build_zip(entries)
    # Al firmar, el final del zip cuenta como si el bloque de firma no estuviera
    digest = content_digest(body, central, eocd(n, len(central), len(body)))
    block = signing_block(digest, key, cert)
    pathlib.Path(out).write_bytes(body + block + central + eocd(n, len(central), len(body) + len(block)))


if __name__ == '__main__':
    main(*sys.argv[1:5])
