#!/usr/bin/env python3
"""Publica los mapas sin conexión y el catálogo que lee la app.

  publicar.py subir <salida>     sube los .atz a la Release de su continente y la ficha del país a «mapas»
  publicar.py catalogo <fichas>  añade o actualiza esos países en mapas.json; lo que no está publicado no sale

Los ficheros llevan la fecha en el nombre: mientras se publica una versión nueva, la anterior sigue disponible.
Necesita gh con permiso de escritura. No publica versiones de la app.
"""
import datetime, glob, json, os, subprocess, sys, time, unicodedata

CAT = 'mapas'
gh = lambda *a, check=True: subprocess.run(['gh', *a], check=check, capture_output=True, text=True)
REL = {'Europa': 'mapas-europa', 'Asia': 'mapas-asia', 'África': 'mapas-africa', 'Oceanía': 'mapas-oceania', 'Antártida': 'mapas-antartida', 'Norteamérica': 'mapas-norteamerica', 'Sudamérica': 'mapas-sudamerica', 'América Central y Caribe': 'mapas-centroamerica'}
NOTE = 'Datos para usar Atajo sin conexión (no es una versión de la app). Los genera .github/workflows/mundo.yml. © colaboradores de OpenStreetMap (ODbL 1.0); mapa © OpenMapTiles (CC BY 4.0). Detalle en docs/mapas-mundiales.md.'


def ensure(tag, title):
    if gh('release', 'view', tag, check=False).returncode:
        r = gh('release', 'create', tag, '--prerelease', '--title', title, '--notes', NOTE, check=False)
        if r.returncode and 'already exists' not in r.stderr:
            time.sleep(5)
            gh('release', 'view', tag)


def upload(tag, files):
    for f in files:
        for t in range(5):
            r = gh('release', 'upload', tag, f, '--clobber', check=False)
            if not r.returncode:
                break
            print('  reintento', os.path.basename(f), r.stderr[-200:])
            time.sleep(20 * (t + 1))
        else:
            print(f'::error title=Registro::No se ha podido subir {os.path.basename(f)} ({os.path.getsize(f) / 1e6:.0f} MB): {r.stderr[-300:]}')
            raise SystemExit(f'No se ha podido subir {f}')


def main():
    cmd, d = sys.argv[1:3]
    ensure(CAT, 'Mapas sin conexión: catálogo')
    repo = os.environ.get('GITHUB_REPOSITORY', 'TsCesar/Atajo')
    if cmd == 'subir':
        for f in glob.glob(f'{d}/zonas-??.json'):
            j = json.load(open(f, encoding='utf-8'))
            tag = REL[j['k']]
            ensure(tag, f"Mapas sin conexión: {j['k']}")
            upload(tag, [f"{d}/{z['f']}" for z in j['zonas'] + ([j['red']] if j.get('red') else [])])
            j['base'] = f'https://github.com/{repo}/releases/download/{tag}/'
            v = f"zonas-{j['cc'].lower()}-{j['datos'].replace('-', '')[2:]}.json"
            json.dump(j, open(f'{d}/{v}', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
            upload(CAT, [f'{d}/{v}'] + glob.glob(f'{d}/red-*.osm.pbf') + glob.glob(f'{d}/camion-*.atl'))
            cam = [json.load(open(x, encoding='utf-8')) for x in glob.glob(f'{d}/camion-*.json')]
            os.makedirs(f'{d}/ficha', exist_ok=True)
            json.dump({'cc': j['cc'], 'n': j['n'], 'k': j['k'], 'v': j['datos'], 't': j['t'], 'z': len(j['zonas']), 'b': j['b'], 'f': v, **({'red': True} if j.get('red') else {}), **({'camion': cam[0]} if cam else {})}, open(f"{d}/ficha/mapa-{j['cc'].lower()}.json", 'w', encoding='utf-8'), ensure_ascii=False)
            print('publicado', j['cc'], len(j['zonas']), 'zonas')
        return
    c = None
    for t in range(6):  # al sustituirlo, GitHub lo borra y lo vuelve a subir: unos segundos no está
        r = gh('release', 'download', CAT, '-p', 'mapas.json', '-O', '-', check=False)
        if r.returncode == 0 and r.stdout.strip():
            c = json.loads(r.stdout)
            break
        time.sleep(8)
    if c is None:
        if 'zonas-' in gh('release', 'view', CAT, '--json', 'assets').stdout:
            raise SystemExit('No se puede leer el catálogo publicado: no se toca, para no borrar países')
        c = {'v': 2, 'paises': [], 'redes': []}
    old = {p['cc']: p for p in c['paises']}
    for f in glob.glob(f'{d}/**/mapa-??.json', recursive=True):
        p = json.load(open(f, encoding='utf-8'))
        old[p['cc']] = p
    for f in glob.glob(f'{d}/**/red-continente-*.json', recursive=True):
        n = json.load(open(f, encoding='utf-8'))
        c['redes'] = [x for x in c.get('redes', []) if x['id'] != n['id']] + [n]
    c['paises'] = sorted(old.values(), key=lambda p: ''.join(x for x in unicodedata.normalize('NFD', p['n']) if unicodedata.category(x) != 'Mn'))
    c['generado'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    json.dump(c, open('mapas.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    upload(CAT, ['mapas.json'])
    print(len(c['paises']), 'países en el catálogo;', len(c.get('redes', [])), 'redes internacionales')


if __name__ == '__main__':
    main()
