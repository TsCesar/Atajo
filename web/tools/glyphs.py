"""Genera los glifos SDF (formato PBF de MapLibre) de Overpass para las etiquetas del mapa.
Uso: python3 tools/glyphs.py  ->  public/glyphs/<peso>/<rango>.pbf"""
import io, os, sys, numpy as np, cv2
from fontTools.ttLib import TTFont
from fontTools.merge import Merger
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = ROOT + '/node_modules/@fontsource/overpass/files/overpass-{}-{}-{}.woff2'
EM, BUF, RAD, CUT, S = 24, 3, 8, 0.25, 8
FONTS = {'medium': (500, 'normal'), 'bold': (700, 'normal'), 'italic': (500, 'italic')}
RANGES = [0, 256, 8192, 8448]

def varint(n):
    o = bytearray()
    while True:
        b = n & 0x7F; n >>= 7
        o.append(b | (0x80 if n else 0))
        if not n: return bytes(o)
zz = lambda n: (n << 1) ^ (n >> 31)
fld = lambda i, w, b: varint(i << 3 | w) + b
num = lambda i, n: fld(i, 0, varint(n))
blob = lambda i, b: fld(i, 2, varint(len(b)) + b)

def load(weight, style):
    fonts = []
    for sub in ('latin', 'latin-ext'):
        f = TTFont(SRC.format(sub, weight, style)); f.flavor = None
        b = io.BytesIO(); f.save(b); fonts.append((set(f.getBestCmap()), b.getvalue()))
    return fonts

def glyph(font, ch, asc):
    adv = font.getlength(ch) / S
    x0, y0, x1, y1 = font.getbbox(ch, anchor='ls')
    if x1 <= x0 or y1 <= y0: return num(3, 0) + num(4, 0) + num(5, zz(0)) + num(6, zz(0)) + num(7, round(adv)), None
    l, t = int(np.floor(x0 / S)), int(np.floor(y0 / S)); r, b = int(np.ceil(x1 / S)), int(np.ceil(y1 / S))
    w, h = r - l, b - t; pad = BUF + RAD
    W, H = (w + 2 * pad) * S, (h + 2 * pad) * S
    im = Image.new('L', (W, H)); ImageDraw.Draw(im).text(((pad - l) * S, (pad - t) * S), ch, font=font, fill=255, anchor='ls')
    m = (np.asarray(im) >= 128).astype(np.uint8)
    out = cv2.distanceTransform(1 - m, cv2.DIST_L2, 5); ins = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    d = (out - ins) / S
    d = d.reshape(h + 2 * pad, S, w + 2 * pad, S)[:, S // 2 - 1:S // 2 + 1, :, S // 2 - 1:S // 2 + 1].mean((1, 3))
    d = d[RAD:-RAD, RAD:-RAD]
    v = np.clip(np.round(255 - 255 * (d / RAD + CUT)), 0, 255).astype(np.uint8)
    assert v.shape == (h + 2 * BUF, w + 2 * BUF)
    return blob(2, v.tobytes()) + num(3, w) + num(4, h) + num(5, zz(l)) + num(6, zz(round(-t - asc))) + num(7, round(adv)), None

for name, (weight, style) in FONTS.items():
    parts = [(cm, ImageFont.truetype(io.BytesIO(b), EM * S)) for cm, b in load(weight, style)]
    cap = -parts[0][1].getbbox('H', anchor='ls')[1] / S
    asc = 17 + cap / 2          # centra las mayúsculas en vertical: importante en los escudos de carretera
    os.makedirs(f'{ROOT}/public/glyphs/{name}', exist_ok=True)
    for start in RANGES:
        gs = b''; n = 0
        for cp in range(start, start + 256):
            f = next((f for cm, f in parts if cp in cm), None)
            if f is None or cp < 32: continue
            g, _ = glyph(f, chr(cp), asc); gs += blob(3, num(1, cp) + g); n += 1
        stack = blob(1, name.encode()) + blob(2, f'{start}-{start+255}'.encode()) + gs
        open(f'{ROOT}/public/glyphs/{name}/{start}-{start+255}.pbf', 'wb').write(blob(1, stack))
        print(name, start, n, 'glifos')
