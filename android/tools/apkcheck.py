"""Comprobación independiente del APK: zip, alineación, manifiesto, dex, recursos y firma."""
import sys, zipfile, struct, hashlib, zlib, re, logging
logging.disable(logging.CRITICAL)
try:
    from loguru import logger; logger.remove()
except Exception: pass
from androguard.core.apk import APK
from androguard.core.dex import DEX
f = sys.argv[1]; raw = open(f, 'rb').read(); z = zipfile.ZipFile(f)
assert z.testzip() is None
names = [i.filename for i in z.infolist()]; assert len(names) == len(set(names)), 'nombres repetidos'
for i in z.infolist():
    n, e = struct.unpack('<HH', raw[i.header_offset + 26:i.header_offset + 30]); at = i.header_offset + 30 + n + e
    if i.compress_type == 0: assert at % 4 == 0, i.filename
    assert raw[i.header_offset:i.header_offset + 4] == b'PK\x03\x04'
assert z.getinfo('resources.arsc').compress_type == 0
for s in ('alert', 'speed', 'arrive'): assert z.getinfo(f'res/raw/{s}.ogg').compress_type == 0
a = APK(f); print('paquete', a.get_package(), a.get_androidversion_name(), 'min', a.get_min_sdk_version(), 'target', a.get_target_sdk_version()); print('actividad', a.get_main_activity(), '| servicios', a.get_services())
print('firmas v1/v2/v3:', a.is_signed_v1(), a.is_signed_v2(), a.is_signed_v3(), [c.sha256_fingerprint for c in a.get_certificates()])
print('permisos', [p.split('.')[-1] for p in a.get_permissions()]); print('icono', a.get_app_icon(), '| depurable', a.get_attribute_value('application', 'debuggable'))
d = z.read('classes.dex'); assert struct.unpack('<I', d[8:12])[0] == zlib.adler32(d[12:]) & 0xffffffff; assert d[12:32] == hashlib.sha1(d[32:]).digest(); assert struct.unpack('<I', d[32:36])[0] == len(d)
x = DEX(d); em = list(x.get_encoded_methods()); ins = sum(len(list(m.get_instructions())) for m in em); print('dex', d[:8], len(x.get_classes()), 'clases', len(em), "métodos", ins, 'instrucciones')
own = {c.get_name()[1:-1].replace('/', '.') for c in x.get_classes()}
for k in (a.get_main_activity(), *a.get_services()): assert k in own, k
www = [n for n in names if n.startswith('assets/www/')]; print('web', len(www), 'ficheros; app.js', z.getinfo('assets/www/app.js').file_size); assert 'assets/www/index.html' in www
print('tamaño', len(raw), 'bytes; sha256', hashlib.sha256(raw).hexdigest())
