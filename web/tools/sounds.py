"""Sonidos de aviso, sintetizados: android/app/src/main/res/raw/*.ogg  (necesita numpy y ffmpeg)"""
import pathlib, subprocess
import numpy as np
R = 44100
OUT = pathlib.Path(__file__).resolve().parents[2] / 'android/app/src/main/res/raw'

def note(f, dur, decay, harm=(1, .28, .1, .04)):
    t = np.arange(int(dur * R)) / R
    y = sum(a * np.sin(2 * np.pi * f * (k + 1) * t) * np.exp(-t * decay * (1 + k * .7)) for k, a in enumerate(harm))
    n = int(.004 * R)
    y[:n] *= np.linspace(0, 1, n)
    m = int(.02 * R)
    y[-m:] *= np.linspace(1, 0, m)
    return y

def mix(*parts, length):
    y = np.zeros(int(length * R))
    for at, s in parts:
        i = int(at * R)
        y[i:i + len(s)] += s[:len(y) - i]
    return y / np.abs(y).max() * .82

SOUNDS = {
    # dos notas que suben: "ojo"
    'alert': mix((0, note(784, .30, 9)), (.15, note(1175, .37, 8)), length=.52),
    # dos golpes cortos: vas deprisa
    'speed': mix((0, note(1047, .10, 14, (1, .1, .34, .05))), (.16, note(1047, .12, 14, (1, .1, .34, .05))), length=.30),
    # acorde que se abre: has llegado
    'arrive': mix((0, note(523, .9, 4)), (.13, note(659, .8, 4)), (.26, note(784, .7, 4)), (.39, note(1047, .6, 4)), length=1.0),
}
OUT.mkdir(parents=True, exist_ok=True)
for name, y in SOUNDS.items():
    pcm = (y * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libvorbis', '-q:a', '4', str(OUT / f'{name}.ogg')], input=pcm, check=True)
    print(name, len(y) / R, (OUT / f'{name}.ogg').stat().st_size)
