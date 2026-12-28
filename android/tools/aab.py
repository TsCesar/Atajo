"""Ordena la salida de «aapt2 link --proto-format» como el módulo «base» de un Android App Bundle.

    python3 aab.py proto.apk classes.dex base.zip

Formato: https://developer.android.com/guide/app-bundle/app-bundle-format
"""
import sys
import zipfile

src, dex, out = sys.argv[1:]
with zipfile.ZipFile(src) as a, zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for n in a.namelist():
        z.writestr('manifest/AndroidManifest.xml' if n == 'AndroidManifest.xml' else n, a.read(n))
    z.write(dex, 'dex/classes.dex')
