#!/usr/bin/env python3
"""Publica los paquetes de lugares en la Release «lugares» y actualiza el puntero que lee la app.

  publicar.py subir <carpeta>            sube los .atl, el estado y los informes de esa carpeta y deja la
                                         ficha de cada país en <carpeta>/ficha-<cc>.json
  publicar.py puntero <carpeta>          reúne las fichas y actualiza lugares.json (la versión anterior de
                                         cada país se conserva para poder volver atrás)
  publicar.py revertir <CC>              vuelve a la versión anterior de un país

El puntero se cambia lo último: mientras tanto la app usa lo que había. Se rehace siempre con los informes de TODOS los
países que hay en la Release, no solo con los de esta tanda: si dos tandas acaban a la vez, ninguna borra lo de la otra.
Cada fichero lleva en el nombre una huella de su contenido: la app guarda trozos por nombre, y dos generaciones del mismo
día no se pueden mezclar. Necesita gh con permiso de escritura.

GitHub admite 1.000 ficheros por Release. En «lugares» van solo los paquetes y el puntero, que es lo que lee la app; lo que hace
falta para la generación siguiente (estado, cambios e informe de cada país), en «lugares-estado».
"""
import concurrent.futures, datetime, glob, json, os, subprocess, sys, tempfile, time, urllib.request

TAG, AUX = 'lugares', 'lugares-estado'
# De la versión anterior no se guarda el índice de trozos: con él serían cinco ficheros por país y GitHub no admite más de mil por Release
VERSION = ('f', 'v', 'size', 'sha256', 'n', 'h', 'mas')
TITULO = {TAG: 'Live Places: lugares que se actualizan solos', AUX: 'Live Places: estado de cada generación'}
gh = lambda *a, **k: subprocess.run(['gh', *a], check=k.get('check', True), capture_output=True, text=True)


def ensure(tag=TAG):
    """Crea la Release si no existe. Que GitHub no conteste un momento no es que no exista: por no distinguirlo se perdió una
    generación entera de España ya construida y comprobada."""
    for t in range(8):
        r = gh('release', 'view', tag, check=False)
        if not r.returncode:
            return
        if 'not found' in r.stderr.lower():
            break
        print('GitHub no contesta:', r.stderr.strip()[:200], file=sys.stderr)
        time.sleep(15 * (t + 1))
    r = gh('release', 'create', tag, '--prerelease', '--title', TITULO[tag], '--notes',
           'Paquetes de lugares por país para Atajo (datos, no es una versión de la app). Los genera y comprueba .github/workflows/atlas.yml. '
           'Datos © colaboradores de OpenStreetMap (ODbL 1.0); Overture Maps Foundation (CDLA-Permissive-2.0; Foursquare, Apache-2.0); '
           'registros oficiales con su licencia. Detalle en docs/live-places.md.', check=False)
    if r.returncode:
        print('No se ha creado la Release (quizá ya estaba):', r.stderr.strip()[:200], file=sys.stderr)


def pointer():
    """El puntero publicado. Al sustituir un fichero, GitHub lo borra y lo vuelve a subir: unos segundos no está."""
    for t in range(6):
        r = gh('release', 'download', TAG, '-p', 'lugares.json', '-O', '-', check=False)
        if r.returncode == 0 and r.stdout.strip():
            try:
                return json.loads(r.stdout)
            except ValueError:
                pass
        time.sleep(8)
    return {'v': 1, 'paises': {}}


def assets(tag=TAG):
    for t in range(8):
        r = gh('release', 'view', tag, '--json', 'assets', check=False)
        if not r.returncode and r.stdout.strip():
            return {a['name']: a for a in json.loads(r.stdout)['assets']}
        time.sleep(15 * (t + 1))
    raise SystemExit('GitHub no da la lista de ficheros: el puntero se queda como estaba')


# `mas`: lo que ha cambiado desde el paquete entero (tools/atlas/mas.ts); el entero sigue siendo el de antes
mas_de = lambda i: {'mas': {'f': i['mas']['fichero'], 'size': i['mas']['bytes'], 'sha256': i['mas']['sha256'], **h_de(i['mas'])}} if i.get('mas') else {}
# `h`: lo que ocupa el principio del fichero, con su directorio: la app lo pide de una vez
h_de = lambda x: {'h': x['cabecera']} if x.get('cabecera') else {}
ficha = lambda i: {**mas_de(i), 'cc': i['cc'], 'f': i['fichero'], 'v': i['version'], 'size': i['bytes'], 'sha256': i['sha256'], 'n': i['lugares'], **h_de(i), 'datos': i['datos'], **({'x': i['trozos']} if i.get('trozos') else {})}


def cabecera(b):
    """Bytes del principio de un paquete (web/src/atlas/format.ts): cabecera de 12 y directorio."""
    return 12 + int.from_bytes(b[8:12], 'little') if b[:4] == b'ATLS' and len(b) >= 12 else 0


def pregunta(f):
    """Lo mismo de un fichero ya publicado, leyendo solo sus doce primeros bytes. Si no contesta, la app se apaña sin saberlo."""
    try:
        r = urllib.request.Request(f'https://github.com/TsCesar/Atajo/releases/download/{TAG}/{f}', headers={'Range': 'bytes=0-11', 'User-Agent': 'Atajo-datos/4.0 (+https://github.com/TsCesar/Atajo)'})
        with urllib.request.urlopen(r, timeout=20) as x:
            return cabecera(x.read(12))
    except OSError:
        return 0


def trozos(f):
    """Índice de trozos (tools/mundo/trozos.cpp) junto al paquete, para que un teléfono baje solo lo que ha cambiado. Sin compilador, se queda sin él."""
    exe = os.path.join(tempfile.gettempdir(), 'atajo-trozos')
    if not os.path.exists(exe) and subprocess.run(['g++', '-std=c++17', '-O2', '-o', exe, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../mundo/trozos.cpp')]).returncode:
        return 0
    return 0 if subprocess.run([exe, f, f + '.idx'], capture_output=True).returncode else os.path.getsize(f + '.idx')


def published():
    """Una ficha por país, de los informes publicados, siempre que su paquete esté y pese lo que dice."""
    have, out = assets(), {}
    # Hasta la RC3 los informes estaban con los paquetes: si un país tiene los dos, vale el más nuevo
    for tag in (TAG, AUX):
        d = tempfile.mkdtemp()
        gh('release', 'download', tag, '-p', 'informe-*.json', '-D', d, check=False)
        for f in glob.glob(f'{d}/informe-*.json'):
            n = ficha(json.load(open(f, encoding='utf-8')))
            if have.get(n['f'], {}).get('size') != n['size'] or (n.get('mas') and have.get(n['mas']['f'], {}).get('size') != n['mas']['size']):
                print('  falta el paquete de', n['cc'], n['f'], file=sys.stderr)
            elif n['cc'] not in out or n['v'] >= out[n['cc']]['v']:
                out[n['cc']] = n
    return out


def save(p):
    p['actualizado'] = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    json.dump(p, open('lugares.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    for t in range(5):
        gh('release', 'upload', TAG, 'lugares.json', '--clobber', check=False)
        time.sleep(4)
        if set(pointer().get('paises', {})) >= set(p['paises']):
            return
    raise SystemExit('El puntero no se ha podido publicar entero')



def main():
    cmd, a = sys.argv[1], sys.argv[2]
    ensure()
    if cmd == 'subir':
        ensure(AUX)
        for rep in glob.glob(f'{a}/informe-*.json'):
            i = json.load(open(rep, encoding='utf-8'))
            cc, name, mas = i['cc'].lower(), i['fichero'], i.get('mas')
            if mas and mas['sha256'][:6] not in mas['fichero']:
                nuevo = f"{mas['fichero'][:-4]}-{mas['sha256'][:6]}.atl"
                os.rename(f"{a}/{mas['fichero']}", f'{a}/{nuevo}')
                mas['fichero'] = nuevo
            if not mas and i['sha256'][:6] not in name:
                name = f"{name[:-4]}-{i['sha256'][:6]}.atl"
                os.rename(f"{a}/{i['fichero']}", f'{a}/{name}')
                i['fichero'] = name
                # Media letra suelta en un nombre («𝐁» partida) no puede dejar sin publicar un país entero
                json.dump(i, open(rep, 'w', encoding='utf-8', errors='replace'), ensure_ascii=False, indent=1)
            for x in (mas, None if mas else i):
                if x:
                    with open(f"{a}/{x['fichero']}", 'rb') as b:
                        x['cabecera'] = cabecera(b.read(12))
            # Con solo lo que cambia, el entero y su índice de trozos ya están publicados
            if not mas:
                i['trozos'] = trozos(f'{a}/{name}')
            json.dump(i, open(rep, 'w', encoding='utf-8', errors='replace'), ensure_ascii=False, indent=1)
            # El informe, el último: es el que da el país por publicado
            for f in [*([f"{a}/{mas['fichero']}"] if mas else [f'{a}/{name}.idx', f'{a}/{name}']), f'{a}/estado-{cc}.ndjson.gz', f'{a}/cambios-{cc}.ndjson', rep]:
                # GitHub no admite ficheros vacíos: en la primera generación no hay cambios que contar
                if os.path.exists(f) and os.path.getsize(f):
                    for t in range(9):
                        r = gh('release', 'upload', TAG if f.endswith(('.atl', '.idx')) else AUX, f, '--clobber', check=False)
                        if not r.returncode:
                            break
                        print('Reintento de', os.path.basename(f), r.stderr.strip()[:200], file=sys.stderr)
                        time.sleep(20 * (t + 1))
                    else:
                        raise SystemExit(f'No se ha podido subir {f}')
            json.dump(ficha(i), open(f'{a}/ficha-{cc}.json', 'w', encoding='utf-8'), ensure_ascii=False)
            print('subido', mas['fichero'] if mas else name, mas['bytes'] if mas else i['bytes'])
    elif cmd == 'puntero':
        p, now = pointer(), published()
        for f in sorted(glob.glob(f'{a}/**/ficha-*.json', recursive=True)):
            n = json.load(open(f, encoding='utf-8'))
            now.setdefault(n['cc'], n)
        for cc, n in sorted(now.items()):
            n = {k: v for k, v in n.items() if k != 'cc'}
            cur = p['paises'].get(cc)
            if cur and cur.get('revertido_de') == n['v']:
                continue  # se volvió atrás a propósito: hasta que haya una versión nueva
            if cur and cur['f'] == n['f'] and cur.get('h'):
                n.setdefault('h', cur['h'])
            if cur and (cur['f'], (cur.get('mas') or {}).get('f')) != (n['f'], (n.get('mas') or {}).get('f')):
                n['antes'] = {k: cur[k] for k in VERSION if k in cur}
            elif cur and cur.get('antes'):
                n['antes'] = cur['antes']
            p['paises'][cc] = n
        # Los publicados antes de que se apuntara lo que ocupa su principio: se les pregunta una vez
        faltan = [x for x in p['paises'].values() if not x.get('h')]
        with concurrent.futures.ThreadPoolExecutor(8) as t:
            for x, h in zip(faltan, t.map(lambda x: pregunta(x['f']), faltan)):
                if h:
                    x['h'] = h
        save(p)
        # Solo se guardan la versión actual y la anterior de cada país
        keep = {y[k] if k == 'f' else y['mas']['f'] for x in p['paises'].values() for y in (x, x.get('antes') or {}) for k in ('f', 'mas') if y.get(k)}
        # (los recién subidos pueden ser de otra tanda que aún no ha llegado a su puntero)
        viejo = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=8)).strftime('%Y-%m-%dT%H:%M:%SZ')
        lista, otra, indices = assets(), assets(AUX), {x['f'] for x in p['paises'].values()}
        for f, x in lista.items():
            sobra = f not in keep if f.endswith('.atl') else f.removesuffix('.idx') not in indices if f.endswith('.idx') else f != 'lugares.json' and f in otra
            if sobra and x.get('createdAt', '9') < viejo:
                gh('release', 'delete-asset', TAG, f, '--yes', check=False)
        print(len(p['paises']), 'países en el puntero;', sum(x['n'] for x in p['paises'].values()), 'lugares')
    elif cmd == 'revertir':
        p = pointer(); c = p['paises'].get(a.upper())
        if not c or not c.get('antes'):
            raise SystemExit(f'No hay versión anterior de {a}')
        b = c.pop('antes'); p['paises'][a.upper()] = {**{k: v for k, v in c.items() if k != 'mas'}, **b, 'revertido_de': c['v'], 'antes': {k: c[k] for k in VERSION if k in c}}
        save(p); print('vuelto a', b['v'])


if __name__ == '__main__':
    main()
