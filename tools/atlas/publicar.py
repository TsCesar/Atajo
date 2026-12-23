#!/usr/bin/env python3
"""Publica los paquetes de lugares en la Release «lugares» y actualiza el puntero que lee la app.

  publicar.py subir <carpeta>            sube los .atl, el estado y los informes de esa carpeta y deja la
                                         ficha de cada país en <carpeta>/ficha-<cc>.json
  publicar.py puntero <carpeta>          reúne las fichas y actualiza lugares.json (la versión anterior de
                                         cada país se conserva para poder volver atrás)
  publicar.py revertir <CC>              vuelve a la versión anterior de un país

El puntero se cambia lo último: mientras tanto la app usa lo que había. Necesita gh con permiso de escritura.
"""
import datetime, glob, json, os, subprocess, sys

TAG = 'lugares'
gh = lambda *a, **k: subprocess.run(['gh', *a], check=k.get('check', True), capture_output=True, text=True)


def ensure():
    if gh('release', 'view', TAG, check=False).returncode:
        gh('release', 'create', TAG, '--prerelease', '--title', 'Live Places: lugares que se actualizan solos', '--notes',
           'Paquetes de lugares por país para Atajo (datos, no es una versión de la app). Los genera y comprueba .github/workflows/atlas.yml. '
           'Datos © colaboradores de OpenStreetMap (ODbL 1.0); Overture Maps Foundation (CDLA-Permissive-2.0; Foursquare, Apache-2.0); '
           'registros oficiales con su licencia. Detalle en docs/live-places.md.')


def pointer():
    r = gh('release', 'download', TAG, '-p', 'lugares.json', '-O', '-', check=False)
    try:
        return json.loads(r.stdout) if r.returncode == 0 else {'v': 1, 'paises': {}}
    except ValueError:
        return {'v': 1, 'paises': {}}


def save(p):
    p['actualizado'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    json.dump(p, open('lugares.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    gh('release', 'upload', TAG, 'lugares.json', '--clobber')


def main():
    cmd, a = sys.argv[1], sys.argv[2]
    ensure()
    if cmd == 'subir':
        for rep in glob.glob(f'{a}/informe-*.json'):
            i = json.load(open(rep, encoding='utf-8'))
            cc = i['cc'].lower()
            files = [f"{a}/{i['fichero']}", f'{a}/estado-{cc}.ndjson.gz', rep]
            gh('release', 'upload', TAG, *[f for f in files if os.path.exists(f)], '--clobber')
            json.dump({'cc': i['cc'], 'f': i['fichero'], 'v': i['version'], 'size': i['bytes'], 'sha256': i['sha256'], 'n': i['lugares'], 'datos': i['datos']},
                      open(f'{a}/ficha-{cc}.json', 'w', encoding='utf-8'), ensure_ascii=False)
            print('subido', i['fichero'], i['bytes'])
    elif cmd == 'puntero':
        p = pointer()
        old = []
        for f in sorted(glob.glob(f'{a}/**/ficha-*.json', recursive=True)):
            n = json.load(open(f, encoding='utf-8'))
            cc = n.pop('cc')
            cur = p['paises'].get(cc)
            if cur and cur['f'] != n['f']:
                if cur.get('antes'):
                    old.append(cur['antes']['f'])
                n['antes'] = {k: cur[k] for k in ('f', 'v', 'size', 'sha256', 'n') if k in cur}
            elif cur and cur.get('antes'):
                n['antes'] = cur['antes']
            p['paises'][cc] = n
        save(p)
        for f in old:  # solo se guardan la versión actual y la anterior
            gh('release', 'delete-asset', TAG, f, '--yes', check=False)
        print(len(p['paises']), 'países en el puntero')
    elif cmd == 'revertir':
        p = pointer(); c = p['paises'].get(a.upper())
        if not c or not c.get('antes'):
            raise SystemExit(f'No hay versión anterior de {a}')
        b = c.pop('antes'); p['paises'][a.upper()] = {**c, **b, 'revertido_de': c['v'], 'antes': {k: c[k] for k in ('f', 'v', 'size', 'sha256', 'n')}}
        save(p); print('vuelto a', b['v'])


if __name__ == '__main__':
    main()
