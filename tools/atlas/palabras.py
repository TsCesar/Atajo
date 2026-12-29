#!/usr/bin/env python3
"""Mantiene lo que hace falta para encontrar un sitio en cualquier parte del mundo, a partir de los paquetes ya publicados. No pide
nada a las fuentes de datos: solo lee y escribe en las Releases del proyecto.

  palabras.py [--ya] [--parejas]

1. Con --parejas, añade el índice de parejas de palabras (parejas.ts) a los paquetes que se hicieron antes de que existiera.
2. Rehace la lista de palabras (palabras.ts) de los países cuyo paquete ha cambiado: «palabras-xx.gz», en «lugares-estado».
3. Si el índice mundial tiene una semana, le falta algún país o se pide con --ya, junta las listas (palabras-unir.ts) y lo publica
   en «lugares» como «palabras-<fecha>-<huella>.atw». El puntero (campo `palabras`) se cambia lo último, y se conserva el anterior
   unas horas porque hay teléfonos que aún leen el puntero viejo.
"""
import concurrent.futures, datetime, glob, hashlib, json, os, shutil, struct, subprocess, sys, tempfile, time, urllib.request, zlib
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import publicar as P

AQUI, DIAS, A_LA_VEZ = os.path.dirname(os.path.abspath(__file__)), 6, 3
BASE = 'https://github.com/TsCesar/Atajo/releases/download/lugares/'
hoy = lambda: datetime.datetime.now(datetime.timezone.utc)


def nodo(guion, *a, memoria=5000):
    r = subprocess.run(['node', f'--max-old-space-size={memoria}', '--experimental-strip-types', '--no-warnings', f'{AQUI}/{guion}', *a], capture_output=True, text=True)
    print(r.stdout.strip() or r.stderr.strip()[-600:], flush=True)
    return r.returncode


def huella(f):
    h = hashlib.sha256()
    with open(f, 'rb') as x:
        for b in iter(lambda: x.read(1 << 20), b''): h.update(b)
    return h.hexdigest()


def baja(f, d, tag=None):
    return not P.gh('release', 'download', tag or P.TAG, '-p', f, '-D', d, '--clobber', check=False).returncode and os.path.exists(f'{d}/{f}')


def con_parejas(f):
    """El directorio de un paquete publicado dice si ya trae las parejas; se lee solo el principio."""
    def trozo(a, b):
        with urllib.request.urlopen(urllib.request.Request(BASE + f, headers={'Range': f'bytes={a}-{b}'}), timeout=60) as r: return r.read()
    n = struct.unpack('<I', trozo(0, 11)[8:12])[0]
    return 'pairs' in json.loads(zlib.decompress(trozo(12, 11 + n), 31))


def retoca(cc, x):
    """Publica el mismo paquete con las parejas añadidas. La fecha de la versión no cambia: los datos son los mismos."""
    d = tempfile.mkdtemp()
    try:
        inf = f'informe-{cc.lower()}.json'
        if con_parejas(x['f']): return None
        if not baja(x['f'], d) or not (baja(inf, d, P.AUX) or baja(inf, d)): return f'{cc}: no se ha podido bajar'
        i, out, v = json.load(open(f'{d}/{inf}', encoding='utf-8')), tempfile.mkdtemp(dir=d), x['v'] + 'p'
        if i['version'] != x['v']: return f'{cc}: el informe es de otra versión'
        nuevo = f'lugares-{cc.lower()}-{v}.atl'
        if nodo('parejas.ts', f"{d}/{x['f']}", f'{out}/{nuevo}', v): return f'{cc}: no se han podido añadir las parejas'
        i.update(fichero=nuevo, version=v, bytes=os.path.getsize(f'{out}/{nuevo}'), sha256=huella(f'{out}/{nuevo}'))
        json.dump(i, open(f'{out}/{inf}', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        r = subprocess.run([sys.executable, f'{AQUI}/publicar.py', 'subir', out], capture_output=True, text=True)
        return f'{cc}: {r.stderr[-300:]}' if r.returncode else True
    finally:
        shutil.rmtree(d, ignore_errors=True)


def lista(cc, x):
    d = tempfile.mkdtemp()
    try:
        f = f'{d}/palabras-{cc.lower()}.gz'
        mas = x.get('mas', {}).get('f')
        if not baja(x['f'], d) or (mas and not baja(mas, d)) or nodo('palabras.ts', f"{d}/{x['f']}", f, *([f'{d}/{mas}'] if mas else [])): return f'{cc}: sin lista de palabras'
        return True if not P.gh('release', 'upload', P.AUX, f, '--clobber', check=False).returncode else f'{cc}: no se ha podido subir la lista'
    finally:
        shutil.rmtree(d, ignore_errors=True)


def a_la_vez(que, paises):
    mal, bien = [], []
    with concurrent.futures.ThreadPoolExecutor(A_LA_VEZ) as ex:
        for cc, r in zip(paises, ex.map(lambda cc: que(cc, paises[cc]), paises)):
            if r is True: bien.append(cc)
            elif r: mal.append(r)
    return bien, mal


def estado():
    r = P.gh('release', 'download', P.AUX, '-p', 'palabras.json', '-O', '-', check=False)
    try: return json.loads(r.stdout) if not r.returncode else {'paises': {}}
    except ValueError: return {'paises': {}}


def trae(cc, d):
    """La lista de un país, por la dirección pública: pedirlas todas de una vez con `gh` choca con el límite de la API."""
    f = f'palabras-{cc.lower()}.gz'
    for t in range(4):
        try:
            with urllib.request.urlopen(BASE.replace('/lugares/', f'/{P.AUX}/') + f, timeout=60) as r: b = r.read()
            zlib.decompress(b, 31)
            open(f'{d}/{f}', 'wb').write(b)
            return True
        except (OSError, zlib.error) as e:
            por = e
        time.sleep(4 * (t + 1))
    print(f'{cc}: su lista no se puede bajar ({por})', file=sys.stderr)
    return False


def une(st, p):
    d = tempfile.mkdtemp()
    # Solo los países que están en el puntero y con su lista al día
    with concurrent.futures.ThreadPoolExecutor(6) as ex: list(ex.map(lambda cc: trae(cc, d), sorted(set(st['paises']) & set(p['paises']))))
    n = len(glob.glob(f'{d}/palabras-*.gz'))
    if n < 0.9 * len(p['paises']): raise SystemExit(f"Solo hay listas de {n} países de {len(p['paises'])}: el índice se queda como estaba")
    v, tmp = hoy().strftime('%Y-%m-%d'), f'{d}/palabras.atw'
    if nodo('palabras-unir.ts', d, tmp, v, memoria=9000): raise SystemExit('No se han podido juntar las palabras')
    sha = huella(tmp); f = f'palabras-{v}-{sha[:6]}.atw'; os.rename(tmp, f'{d}/{f}')
    P.gh('release', 'upload', P.TAG, f'{d}/{f}', '--clobber')
    # El puntero puede haber cambiado mientras tanto: se vuelve a leer y solo se toca lo suyo
    p = P.pointer()
    if not p['paises']: raise SystemExit('El puntero no se puede leer: el índice nuevo queda subido y sin usar')
    antes = p.get('palabras', {}).get('f')
    p['palabras'] = {'f': f, 'v': v, 'size': os.path.getsize(f'{d}/{f}'), 'sha256': sha, 'paises': n}
    P.save(p)
    for a in P.assets():
        if a.endswith('.atw') and a not in (f, antes): P.gh('release', 'delete-asset', P.TAG, a, '--yes', check=False)
    print('índice mundial', f, p['palabras']['size'], n, 'países')


def main():
    P.ensure(P.AUX); p = P.pointer(); mal = []
    if not p['paises']: raise SystemExit('No se puede leer el puntero')
    if '--parejas' in sys.argv:
        bien, m = a_la_vez(retoca, p['paises']); mal += m
        print('con parejas nuevas:', len(bien))
        if bien:
            subprocess.run([sys.executable, f'{AQUI}/publicar.py', 'puntero', tempfile.mkdtemp()], check=True); p = P.pointer()
    st = estado(); cambia = {cc: x for cc, x in p['paises'].items() if st['paises'].get(cc) != x['f']}
    bien, m = a_la_vez(lista, cambia); mal += m
    st['paises'].update({cc: cambia[cc]['f'] for cc in bien}); st['paises'] = {cc: f for cc, f in st['paises'].items() if cc in p['paises']}
    json.dump(st, open('palabras.json', 'w')); P.gh('release', 'upload', P.AUX, 'palabras.json', '--clobber', check=False)
    if mal: print('Con problemas:\n ' + '\n '.join(map(str, mal)), file=sys.stderr, flush=True)
    x = p.get('palabras'); vieja = not x or (hoy().date() - datetime.date.fromisoformat(x['v'])).days >= DIAS
    if '--ya' in sys.argv or vieja or x.get('paises', 0) < len(p['paises']) - len(mal): une(st, p)
    # Que falle un país no estropea la tanda; que fallen muchos, sí
    if len(mal) > max(3, len(p['paises']) // 10): raise SystemExit(1)


if __name__ == '__main__':
    main()
